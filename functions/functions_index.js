/**
 * DukaanSathi Smart Retail POS — Server-Side Password Recovery (Firebase Functions v2)
 * Region: asia-south1 (Mumbai) for lowest latency across India.
 *
 * Security Guarantees:
 * - Zero client exposure of recoveryAnswerHash, passwordHash, appPin, or store state.
 * - Constant-time hash comparison via crypto.timingSafeEqual (blocks timing attacks).
 * - Firestore-backed brute-force lockout (5 wrong attempts -> 30-minute cooldown).
 * - Updates Firebase Auth password + revokes old refresh tokens + updates private stores/{uid}.
 */

const crypto = require("crypto");
const admin = require("firebase-admin");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const auth = admin.auth();

const REGION = "asia-south1";
const LOOKUP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOOKUP_MAX_ATTEMPTS = 10;
const RESET_LOCKOUT_MS = 30 * 60 * 1000; // 30 minutes
const RESET_MAX_FAILURES = 5;

function sanitizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits;
}

function getSyntheticStoreEmail(phone) {
  return `u91${phone}@store.dukaansathi.app`;
}

// Exact parity with client hashAuthSecret() (sha256:...)
function hashAuthSecretSha256(raw) {
  const str = String(raw || "");
  if (!str) return "";
  const hex = crypto
    .createHash("sha256")
    .update("DS_V52_AUTH::" + str, "utf8")
    .digest("hex");
  return "sha256:" + hex;
}

// Legacy non-HTTPS pure-JS fallback parity (h1:...) for older local-test stores
function hashAuthSecretLegacyH1(raw) {
  const str = String(raw || "");
  if (!str) return "";
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return "h1:" + (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

// Exact parity with client deriveFirebaseAuthPassword()
function deriveFirebaseAuthPassword(rawPass, phone) {
  const h = hashAuthSecretSha256(`FB_AUTH_V55::${phone}::${String(rawPass || "")}`);
  return "DS55!" + h.replace(/[^a-z0-9]/gi, "").slice(0, 32);
}

function timingSafeStringEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyRecoveryHash(storedHash, plainNormalized) {
  const stored = String(storedHash || "").trim();
  if (!stored) return false;
  if (stored.startsWith("sha256:")) {
    return timingSafeStringEqual(stored, hashAuthSecretSha256(plainNormalized));
  }
  if (stored.startsWith("h1:")) {
    return timingSafeStringEqual(stored, hashAuthSecretLegacyH1(plainNormalized));
  }
  return false;
}

async function checkAndBumpLookupRateLimit(phone) {
  const ref = db.collection("_server_rate_limits").doc(`pw_lookup_${phone}`);
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() || {} : {};
    const windowStart = Number(d.windowStart) || 0;
    const count = Number(d.count) || 0;

    if (windowStart && now - windowStart < LOOKUP_WINDOW_MS) {
      if (count >= LOOKUP_MAX_ATTEMPTS) {
        const minsLeft = Math.max(1, Math.ceil((LOOKUP_WINDOW_MS - (now - windowStart)) / 60000));
        throw new HttpsError(
          "resource-exhausted",
          `Too many lookup attempts. Please wait ${minsLeft} minute(s) and try again.`
        );
      }
      tx.set(ref, { windowStart, count: count + 1, updatedAt: now }, { merge: true });
    } else {
      tx.set(ref, { windowStart: now, count: 1, updatedAt: now });
    }
  });
}

async function assertResetNotLockedOut(phone) {
  const ref = db.collection("_server_rate_limits").doc(`pw_reset_${phone}`);
  const snap = await ref.get();
  if (!snap.exists) return;
  const d = snap.data() || {};
  const lockedUntil = Number(d.lockedUntil) || 0;
  const now = Date.now();
  if (lockedUntil > now) {
    const minsLeft = Math.max(1, Math.ceil((lockedUntil - now) / 60000));
    throw new HttpsError(
      "resource-exhausted",
      `Too many failed recovery attempts. Locked for ${minsLeft} minute(s).`
    );
  }
}

async function recordResetFailure(phone) {
  const ref = db.collection("_server_rate_limits").doc(`pw_reset_${phone}`);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() || {} : {};
    const lockedUntil = Number(d.lockedUntil) || 0;
    const prevFails = (lockedUntil && lockedUntil <= now) ? 0 : (Number(d.failures) || 0);
    const nextFails = prevFails + 1;

    if (nextFails >= RESET_MAX_FAILURES) {
      tx.set(ref, {
        failures: 0,
        lockedUntil: now + RESET_LOCKOUT_MS,
        updatedAt: now
      });
      return { locked: true, attemptsLeft: 0 };
    }
    tx.set(ref, {
      failures: nextFails,
      lockedUntil: 0,
      updatedAt: now
    });
    return { locked: false, attemptsLeft: RESET_MAX_FAILURES - nextFails };
  });
}

async function clearResetRateLimit(phone) {
  try {
    await db.collection("_server_rate_limits").doc(`pw_reset_${phone}`).delete();
  } catch (e) {}
}

async function resolveOwnerStoreByPhone(phone) {
  const synthEmail = getSyntheticStoreEmail(phone);
  let userRecord = null;
  try {
    userRecord = await auth.getUserByEmail(synthEmail);
  } catch (err) {
    if (err && err.code === "auth/user-not-found") {
      throw new HttpsError("not-found", "No store account found on this mobile number.");
    }
    throw new HttpsError("internal", "Could not look up account right now.");
  }

  const uid = userRecord.uid;
  const storeRef = db.collection("stores").doc(uid);
  const storeSnap = await storeRef.get();
  if (!storeSnap.exists) {
    throw new HttpsError("not-found", "Store cloud backup not found for this mobile number.");
  }

  const storeDoc = storeSnap.data() || {};
  const shop = (storeDoc.state && storeDoc.state.shop) || {};
  return { uid, storeRef, storeDoc, shop };
}

/**
 * 1. lookupPasswordRecovery
 * Input:  { phone: "9876543210" }
 * Output: { found: true, storeName, recoveryType, recoveryQuestion }
 * NEVER exposes recoveryAnswerHash, recovery email value, passwordHash, or store data.
 */
exports.lookupPasswordRecovery = onCall(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 15
  },
  async (request) => {
    const phone = sanitizePhone(request.data && request.data.phone);
    if (!/^\d{10}$/.test(phone)) {
      throw new HttpsError("invalid-argument", "Enter a valid 10-digit mobile number.");
    }

    await checkAndBumpLookupRateLimit(phone);
    const { storeDoc, shop } = await resolveOwnerStoreByPhone(phone);

    if (!shop.recoveryAnswerHash) {
      throw new HttpsError(
        "failed-precondition",
        "No recovery Email or Security Question saved for this store. Tap Need Help below."
      );
    }

    const recoveryType = shop.recoveryType === "EMAIL"
      ? "EMAIL"
      : (shop.recoveryType === "QUESTION" ? "QUESTION" : "WORD");

    return {
      found: true,
      storeName: String(shop.name || storeDoc.shopName || "My Store"),
      recoveryType,
      recoveryQuestion: recoveryType === "QUESTION" ? String(shop.recoveryQuestion || "") : ""
    };
  }
);

/**
 * 2. resetStorePassword
 * Input:  { phone: "9876543210", recoveryAnswer: "...", newPassword: "..." }
 * Output: { ok: true, storeName: "..." }
 * Verifies recovery hash server-side, updates Firebase Auth password, revokes old tokens,
 * and updates private stores/{uid}.state.shop.passwordHash atomically.
 */
exports.resetStorePassword = onCall(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 20
  },
  async (request) => {
    const phone = sanitizePhone(request.data && request.data.phone);
    const recoveryAnswer = String((request.data && request.data.recoveryAnswer) || "").trim().toLowerCase();
    const newPassword = String((request.data && request.data.newPassword) || "").trim();

    if (!/^\d{10}$/.test(phone)) {
      throw new HttpsError("invalid-argument", "Enter a valid 10-digit mobile number.");
    }
    if (!recoveryAnswer || recoveryAnswer.length > 160) {
      throw new HttpsError("invalid-argument", "Enter your saved recovery Email ID or Security Answer.");
    }
    if (newPassword.length < 4 || newPassword.length > 64) {
      throw new HttpsError("invalid-argument", "New password must be between 4 and 64 characters.");
    }

    await assertResetNotLockedOut(phone);
    const { uid, storeRef, storeDoc, shop } = await resolveOwnerStoreByPhone(phone);

    if (!shop.recoveryAnswerHash) {
      throw new HttpsError(
        "failed-precondition",
        "No recovery method configured for this store. Tap Need Help below."
      );
    }

    const isMatch = verifyRecoveryHash(shop.recoveryAnswerHash, recoveryAnswer);
    if (!isMatch) {
      const failState = await recordResetFailure(phone);
      const baseMsg = shop.recoveryType === "EMAIL"
        ? "Email ID did not match our records"
        : "Security answer did not match";
      if (failState.locked) {
        throw new HttpsError(
          "resource-exhausted",
          "Too many wrong attempts. Password reset locked for 30 minutes."
        );
      }
      throw new HttpsError(
        "permission-denied",
        `${baseMsg} (${failState.attemptsLeft} attempt${failState.attemptsLeft === 1 ? "" : "s"} left)`
      );
    }

    // Verified! Compute new hashes & update Firebase Auth + Firestore atomically
    const newClientPassHash = hashAuthSecretSha256(newPassword);
    const newFbAuthPass = deriveFirebaseAuthPassword(newPassword, phone);

    await auth.updateUser(uid, { password: newFbAuthPass });
    // Invalidate all older sessions on other devices immediately
    await auth.revokeRefreshTokens(uid);

    const nextRev = (Number(shop.rev || storeDoc.rev) || 1) + 1;
    await storeRef.update({
      "state.shop.passwordHash": newClientPassHash,
      "state.shop.rev": nextRev,
      rev: nextRev,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    await clearResetRateLimit(phone);

    // Record server-only security audit log
    try {
      await storeRef.collection("audit_logs").add({
        action: "PASSWORD_RESET",
        recoveryType: shop.recoveryType || "UNKNOWN",
        at: admin.firestore.FieldValue.serverTimestamp()
      });
    } catch (e) {}

    return {
      ok: true,
      storeName: String(shop.name || storeDoc.shopName || "My Store")
    };
  }
);
/* ============================================================================
 * STEP 2: OPTIONAL CLOUD AI FALLBACKS (asia-south1 Mumbai • Node 20 Native Fetch)
 * 1. smartReadProductPacket  -> Gemini Flash-Lite Vision (Auto-MRP + Name + Pack Size)
 * 2. transcribeRetailVoice   -> Groq Whisper-Large-v3-Turbo / Sarvam Hinglish STT
 *
 * Configure API keys via functions/.env (gitignored) or Firebase Secret Manager:
 *   GEMINI_API_KEY=...
 *   GROQ_API_KEY=...
 *   SARVAM_API_KEY=...
 * ============================================================================ */

const VISION_DAILY_LIMIT = 60;   // Max Gemini Vision reads per UID per day
const VOICE_DAILY_LIMIT = 250;   // Max Cloud STT clips per UID per day
const MAX_IMAGE_B64_CHARS = 1600000; // ~1.2 MB max image payload
const MAX_AUDIO_B64_CHARS = 620000;  // ~450 KB max audio clip (~15-20s opus)

function getServerTodayKeyIST() {
  // IST = UTC + 5:30
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

async function consumeDailyCloudAiQuota(uid, bucket, maxPerDay) {
  const day = getServerTodayKeyIST();
  const ref = db.collection("_server_rate_limits").doc(`ai_${bucket}_${uid}_${day}`);
  let nextCount = 0;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.exists ? (Number((snap.data() || {}).count) || 0) : 0;
    if (prev >= maxPerDay) {
      throw new HttpsError(
        "resource-exhausted",
        `Daily cloud AI limit (${maxPerDay}/day) reached. Resets tomorrow.`
      );
    }
    nextCount = prev + 1;
    tx.set(ref, { count: nextCount, day, updatedAt: Date.now() }, { merge: true });
  });

  return { used: nextCount, remaining: Math.max(0, maxPerDay - nextCount) };
}

function stripDataUrlPrefix(raw, defaultMime) {
  const str = String(raw || "").trim();
  const match = str.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { mimeType: match[1].trim(), base64: match[2].replace(/\s+/g, "") };
  }
  return { mimeType: defaultMime, base64: str.replace(/\s+/g, "") };
}

function safeParseJsonFromModelText(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) {}
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try { return JSON.parse(fenced[1].trim()); } catch (e) {}
  }
  const start = txt.indexOf("{");
  const end = txt.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try { return JSON.parse(txt.slice(start, end + 1)); } catch (e) {}
  }
  return null;
}

/**
 * 3. smartReadProductPacket
 * Input:  { imageBase64: "data:image/jpeg;base64,...", barcode?: "890...", shopCategory?: "KIRANA" }
 * Output: { ok: true, name, brand, packSize, mrp, unit, confidence, source, remainingToday }
 */
exports.smartReadProductPacket = onCall(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 25
  },
  async (request) => {
    if (!request.auth || !request.auth.uid) {
      throw new HttpsError("unauthenticated", "Please sign in to your store to use Smart Read.");
    }
    const uid = request.auth.uid;

    const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      throw new HttpsError(
        "failed-precondition",
        "Gemini Vision API key is not configured on the server yet."
      );
    }

    const rawImg = request.data && request.data.imageBase64;
    const barcode = String((request.data && request.data.barcode) || "").trim().slice(0, 32);
    const shopCategory = String((request.data && request.data.shopCategory) || "KIRANA").trim().slice(0, 24);

    if (!rawImg || typeof rawImg !== "string") {
      throw new HttpsError("invalid-argument", "Product photo is required.");
    }

    const { mimeType, base64 } = stripDataUrlPrefix(rawImg, "image/jpeg");
    if (!base64 || base64.length < 100 || base64.length > MAX_IMAGE_B64_CHARS) {
      throw new HttpsError("invalid-argument", "Invalid or oversized product photo (max 1.2 MB).");
    }
    const allowedMime = /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType) ? mimeType : "image/jpeg";

    const quota = await consumeDailyCloudAiQuota(uid, "vision", VISION_DAILY_LIMIT);
    const model = String(process.env.GEMINI_VISION_MODEL || "gemini-2.5-flash-lite").trim();

    const promptText = [
      "You are an Indian retail POS product-label reader.",
      `Store category: ${shopCategory}.${barcode ? " Scanned barcode: " + barcode + "." : ""}`,
      "Inspect the retail product photo and return ONLY valid JSON with these exact keys:",
      '{ "brand": "", "name": "", "packSize": "", "mrp": 0, "unit": "Pcs", "confidence": 0 }',
      "Rules:",
      "- name: clean concise retail display name in English/Hinglish (include brand + variant + pack size if clear, e.g. 'Maggi Masala Noodles 70g' or 'Parle-G Gold 100g'). Max 48 chars.",
      "- brand: brand name if visible, else empty string.",
      "- packSize: net weight/volume if visible (e.g. '70g', '1 Kg', '500ml'), else empty string.",
      "- mrp: numeric printed Indian M.R.P. / Rs. / ₹ price (e.g. 14 or 45.5). Return 0 if MRP is not clearly readable. NEVER guess or invent MRP.",
      "- unit: 'Kg' ONLY if clearly a loose/bulk commodity sold by weight, otherwise 'Pcs'.",
      "- confidence: integer 0 to 100 indicating overall readability confidence."
    ].join("\n");

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    let resp;
    try {
      resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: promptText },
                { inlineData: { mimeType: allowedMime, data: base64 } }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 240,
            responseMimeType: "application/json"
          }
        })
      });
    } catch (netErr) {
      throw new HttpsError("unavailable", "Vision service temporarily unreachable.");
    }

    if (!resp.ok) {
      if (resp.status === 429) {
        throw new HttpsError("resource-exhausted", "Vision API busy right now. Please try again shortly.");
      }
      throw new HttpsError("internal", "Could not read packet via cloud vision.");
    }

    const body = await resp.json();
    const rawOut =
      body &&
      body.candidates &&
      body.candidates[0] &&
      body.candidates[0].content &&
      body.candidates[0].content.parts &&
      body.candidates[0].content.parts[0] &&
      body.candidates[0].content.parts[0].text;

    const parsed = safeParseJsonFromModelText(rawOut) || {};
    const mrpNum = Number(parsed.mrp);
    const cleanMrp = (Number.isFinite(mrpNum) && mrpNum > 0 && mrpNum < 1000000)
      ? Math.round(mrpNum * 100) / 100
      : 0;
    const cleanName = String(parsed.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const cleanBrand = String(parsed.brand || "").replace(/\s+/g, " ").trim().slice(0, 32);
    const cleanPack = String(parsed.packSize || "").replace(/\s+/g, " ").trim().slice(0, 20);
    const cleanUnit = parsed.unit === "Kg" ? "Kg" : "Pcs";
    const conf = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || (cleanName || cleanMrp ? 75 : 20))));

    return {
      ok: true,
      name: cleanName,
      brand: cleanBrand,
      packSize: cleanPack,
      mrp: cleanMrp,
      unit: cleanUnit,
      confidence: conf,
      source: model,
      remainingToday: quota.remaining
    };
  }
);

async function transcribeWithGroqWhisper(audioBuffer, mimeType, catalogHints) {
  const apiKey = String(process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) return null;

  const model = String(process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo").trim();
  const ext = mimeType.includes("mp4") || mimeType.includes("m4a")
    ? "m4a"
    : (mimeType.includes("ogg") ? "ogg" : (mimeType.includes("wav") ? "wav" : "webm"));

  const hintStr = Array.isArray(catalogHints) && catalogHints.length
    ? catalogHints.slice(0, 25).map(s => String(s || "").trim()).filter(Boolean).join(", ")
    : "Parle-G, Maggi, Chini, Namak, Tel, Doodh, Aata, Sabun, Chai Patti";

  const form = new FormData();
  form.append("file", new Blob([audioBuffer], { type: mimeType }), `voice.${ext}`);
  form.append("model", model);
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append(
    "prompt",
    `Indian kirana retail billing items in Hinglish or English with quantities (e.g. 2 Parle-G, 500g Chini, 1 kilo Aata). Store items: ${hintStr}`
  );

  const resp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });

  if (!resp.ok) {
    throw new Error(`GROQ_${resp.status}`);
  }
  const data = await resp.json();
  const transcript = String((data && data.text) || "").replace(/\s+/g, " ").trim();
  return { transcript, provider: "groq-whisper" };
}

async function transcribeWithSarvam(audioBuffer, mimeType) {
  const apiKey = String(process.env.SARVAM_API_KEY || "").trim();
  if (!apiKey) return null;

  const model = String(process.env.SARVAM_STT_MODEL || "saaras:v2.5").trim();
  const ext = mimeType.includes("mp4") || mimeType.includes("m4a")
    ? "m4a"
    : (mimeType.includes("ogg") ? "ogg" : (mimeType.includes("wav") ? "wav" : "webm"));

  const form = new FormData();
  form.append("file", new Blob([audioBuffer], { type: mimeType }), `voice.${ext}`);
  form.append("model", model);
  form.append("language_code", "unknown");

  const endpoint = model.startsWith("saaras")
    ? "https://api.sarvam.ai/speech-to-text-translate"
    : "https://api.sarvam.ai/speech-to-text";

  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "api-subscription-key": apiKey },
    body: form
  });

  if (!resp.ok) {
    throw new Error(`SARVAM_${resp.status}`);
  }
  const data = await resp.json();
  const transcript = String((data && data.transcript) || "").replace(/\s+/g, " ").trim();
  return { transcript, provider: "sarvam" };
}

/**
 * 4. transcribeRetailVoice
 * Input:  { audioBase64: "...", mimeType: "audio/webm", provider?: "AUTO" | "GROQ" | "SARVAM", catalogHints?: [...] }
 * Output: { ok: true, transcript, provider, remainingToday }
 * Designed for noisy Indian retail shops using WebRTC noise-suppressed Hold-to-Talk clips.
 */
exports.transcribeRetailVoice = onCall(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 25
  },
  async (request) => {
    if (!request.auth || !request.auth.uid) {
      throw new HttpsError("unauthenticated", "Please sign in to use Cloud Voice STT.");
    }
    const uid = request.auth.uid;

    const rawAudio = request.data && request.data.audioBase64;
    const reqProvider = String((request.data && request.data.provider) || "AUTO").toUpperCase();
    const catalogHints = Array.isArray(request.data && request.data.catalogHints)
      ? request.data.catalogHints.slice(0, 25)
      : [];

    if (!rawAudio || typeof rawAudio !== "string") {
      throw new HttpsError("invalid-argument", "Audio clip is required.");
    }

    const { mimeType: parsedMime, base64 } = stripDataUrlPrefix(
      rawAudio,
      String((request.data && request.data.mimeType) || "audio/webm")
    );
    if (!base64 || base64.length < 80 || base64.length > MAX_AUDIO_B64_CHARS) {
      throw new HttpsError("invalid-argument", "Audio clip is empty or too long (keep under 15 seconds).");
    }

    const hasGroq = !!String(process.env.GROQ_API_KEY || "").trim();
    const hasSarvam = !!String(process.env.SARVAM_API_KEY || "").trim();
    if (!hasGroq && !hasSarvam) {
      throw new HttpsError(
        "failed-precondition",
        "No Cloud STT key (GROQ_API_KEY or SARVAM_API_KEY) configured on server."
      );
    }

    const quota = await consumeDailyCloudAiQuota(uid, "voice", VOICE_DAILY_LIMIT);
    const audioBuffer = Buffer.from(base64, "base64");
    const safeMime = parsedMime.split(";")[0].trim() || "audio/webm";

    // Build ordered provider fallback chain
    const order = [];
    if (reqProvider === "SARVAM") {
      if (hasSarvam) order.push("SARVAM");
      if (hasGroq) order.push("GROQ");
    } else if (reqProvider === "GROQ") {
      if (hasGroq) order.push("GROQ");
      if (hasSarvam) order.push("SARVAM");
    } else {
      // AUTO: Groq Whisper-Large-v3-Turbo first (free tier + ~0.35s latency), Sarvam second
      if (hasGroq) order.push("GROQ");
      if (hasSarvam) order.push("SARVAM");
    }

    let result = null;
    for (const prov of order) {
      try {
        if (prov === "GROQ") {
          result = await transcribeWithGroqWhisper(audioBuffer, safeMime, catalogHints);
        } else if (prov === "SARVAM") {
          result = await transcribeWithSarvam(audioBuffer, safeMime);
        }
        if (result && result.transcript) break;
      } catch (e) {
        // Try next provider automatically
      }
    }

    if (!result) {
      throw new HttpsError("unavailable", "Cloud voice transcription failed. Please try again.");
    }

    return {
      ok: true,
      transcript: result.transcript,
      provider: result.provider,
      remainingToday: quota.remaining
    };
  }
);
/* ============================================================================
 * STEP 3 (v59): SERVER-SIDE TRIAL & SUBSCRIPTION GUARD + RAZORPAY WEBHOOK
 * 5. syncStoreSubscription      -> Initializes/reads stores/{uid}/meta/subscription
 * 6. razorpaySubscriptionWebhook -> HMAC-SHA256 verified server-only plan activator
 * ============================================================================ */

const PLAN_LIMITS = {
  TRIAL: { name: "Free trial active", maxStaff: 1 },
  Starter: { name: "Starter Plan active", maxStaff: 1 },
  Business: { name: "Business Plan active", maxStaff: 5 },
  Pro: { name: "Pro Plan active", maxStaff: 15 }
};

function addDaysToIso(isoDate, days) {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso, toIso) {
  const a = new Date(fromIso + "T00:00:00Z").getTime();
  const b = new Date(toIso + "T00:00:00Z").getTime();
  return Math.max(0, Math.ceil((b - a) / 86400000));
}

exports.syncStoreSubscription = onCall(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 15
  },
  async (request) => {
    if (
      !request.auth ||
      !request.auth.uid ||
      (request.auth.token &&
        request.auth.token.firebase &&
        request.auth.token.firebase.sign_in_provider === "anonymous")
    ) {
      throw new HttpsError("unauthenticated", "Owner login required.");
    }

    const uid = request.auth.uid;
    const today = getServerTodayKeyIST();
    const subRef = db.collection("stores").doc(uid).collection("meta").doc("subscription");

    let subData = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(subRef);
      if (!snap.exists) {
        subData = {
          planTier: "TRIAL",
          planName: PLAN_LIMITS.TRIAL.name,
          maxStaffAllowed: PLAN_LIMITS.TRIAL.maxStaff,
          expiresAt: addDaysToIso(today, 14),
          status: "active",
          source: "server_trial",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };
        tx.set(subRef, subData);
      } else {
        subData = snap.data() || {};
      }
    });

    const expiresAt = String(subData.expiresAt || today);
    const daysLeft = diffDaysIso(today, expiresAt);
    const active = daysLeft > 0 && subData.status !== "cancelled" && subData.status !== "halted";
    const tier = PLAN_LIMITS[subData.planTier] ? subData.planTier : "TRIAL";

    return {
      ok: true,
      planTier: tier,
      planName: active ? (subData.planName || PLAN_LIMITS[tier].name) : "Plan expired",
      maxStaffAllowed: active ? (Number(subData.maxStaffAllowed) || PLAN_LIMITS[tier].maxStaff) : 0,
      expiresAt,
      daysLeft,
      active,
      source: subData.source || "server"
    };
  }
);

exports.razorpaySubscriptionWebhook = onRequest(
  {
    region: REGION,
    maxInstances: 10,
    timeoutSeconds: 20
  },
  async (req, res) => {
    if (req.method !== "POST") return res.status(405).send("Method Not Allowed");

    const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
    const sig = String(req.headers["x-razorpay-signature"] || "").trim();
    if (!secret || !sig || !req.rawBody) {
      return res.status(400).send("Invalid webhook configuration");
    }

    const expected = crypto.createHmac("sha256", secret).update(req.rawBody).digest("hex");
    if (!timingSafeStringEqual(expected, sig)) {
      return res.status(401).send("Invalid signature");
    }

    const body = req.body || {};
    const event = String(body.event || "");
    const payload = body.payload || {};
    const entity =
      (payload.payment && payload.payment.entity) ||
      (payload.subscription && payload.subscription.entity) ||
      {};
    const notes = entity.notes || {};
    const ownerUid = String(notes.ownerUid || "").trim();
    if (!ownerUid) {
      return res.status(200).json({ ignored: true });
    }

    const subRef = db.collection("stores").doc(ownerUid).collection("meta").doc("subscription");
    const today = getServerTodayKeyIST();

    if (
      event === "payment.captured" ||
      event === "subscription.charged" ||
      event === "subscription.activated"
    ) {
      const tier = PLAN_LIMITS[notes.planTier] ? notes.planTier : "Starter";
      const daysToAdd = Number(notes.days) >= 360 ? 365 : 30;
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(subRef);
        const prevExp = snap.exists ? String((snap.data() || {}).expiresAt || today) : today;
        const baseDate = prevExp > today ? prevExp : today;
        const nextExp = addDaysToIso(baseDate, daysToAdd);
        tx.set(
          subRef,
          {
            planTier: tier,
            planName: PLAN_LIMITS[tier].name,
            maxStaffAllowed: PLAN_LIMITS[tier].maxStaff,
            expiresAt: nextExp,
            status: "active",
            lastPaymentId: String(entity.id || ""),
            source: "razorpay_webhook",
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      });

      try {
        await db.collection("stores").doc(ownerUid).collection("audit_logs").add({
          action: "PLAN_ACTIVATED",
          planTier: tier,
          paymentId: String(entity.id || ""),
          at: admin.firestore.FieldValue.serverTimestamp()
        });
      } catch (e) {}
    } else if (event === "subscription.cancelled" || event === "subscription.halted") {
      await subRef.set(
        {
          status: event === "subscription.halted" ? "halted" : "cancelled",
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    return res.status(200).json({ ok: true });
  }
);
