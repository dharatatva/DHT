/* ==================== 0. FIREBASE CLOUD SYNC, LAZY LOADER & DEVICE IDENTITY ==================== */
// YAHAN_APNA_FIREBASE_CONFIG_DAALEIN
const firebaseConfig = {
  apiKey: "AIzaSyAstiYKLzuxMRrXlwdpj4jr7ooMrqNmwyY",
  authDomain: "dukaansathi-trial.firebaseapp.com",
  projectId: "dukaansathi-trial",
  storageBucket: "dukaansathi-trial.firebasestorage.app",
  messagingSenderId: "381595168245",
  appId: "1:381595168245:web:2430df859224f5d9f704bc"
};

const CLOUD_FUNCTIONS_REGION = "asia-south1";
let db = null;
let auth = null;
let cloudFn = null;
if (firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YAHAN_APNA") && typeof firebase !== "undefined") {
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    if (typeof firebase.auth === "function") {
      auth = firebase.auth();
    }
    if (typeof firebase.functions === "function") {
      cloudFn = firebase.app().functions(CLOUD_FUNCTIONS_REGION);
    }
  } catch (e) {}
}

let OWNER_PHONE = localStorage.getItem("dukaanOwnerPhone") || "";
let OWNER_UID = localStorage.getItem("dukaanOwnerUid") || "";
let STAFF_OWNER_UID = localStorage.getItem("dukaanStaffOwnerUid") || "";

function getSyntheticStoreEmail(phone) {
  const clean = String(phone || "").replace(/\D/g, "").slice(-10);
  return clean.length === 10 ? `u91${clean}@store.dukaansathi.app` : "";
}

async function deriveFirebaseAuthPassword(rawPass, phone) {
  const cleanPh = String(phone || "").replace(/\D/g, "").slice(-10);
  const h = await hashAuthSecret(`FB_AUTH_V55::${cleanPh}::${String(rawPass || "")}`);
  // Always >= 32 chars with mixed case + symbol so Firebase Auth accepts even 4-char owner passwords securely
  return "DS55!" + h.replace(/[^a-z0-9]/gi, "").slice(0, 32);
}

function isOwnerFirebaseAuthed() {
  return !!(auth && auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.uid);
}

function getActiveOwnerUid() {
  if (isOwnerFirebaseAuthed()) return auth.currentUser.uid;
  return OWNER_UID || "";
}
let isStaffMode = localStorage.getItem("dukaanIsStaffMode") === "true";
let isAudioMuted = localStorage.getItem("dukaanAudioMuted") === "true";
let syncTimer = null;
let lastSyncFingerprint = "";
let parentModalStack = [];
let welcomeAuthTab = "SIGNUP";

function safeOpenExternal(url) {
  const safe = String(url || "").trim();
  if (!safe || !/^https?:\/\//i.test(safe)) return;
  try {
    const win = window.open(safe, "_blank", "noopener,noreferrer");
    if (win) win.opener = null;
  } catch (e) {}
}

function safeImageUrl(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  if (/^blob:/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}
let appConfirmCallback = null;
let isStaffCodeRevealed = false;
let isUpiPinEditorOpen = false;
let isCloudBackupEditorOpen = false;
let isBillChargesEditorOpen = false;
let expressBarcodeContext = "BILL";
let pinLockMode = "OWNER"; // "OWNER" (4-digit PIN) | "STAFF" (6-digit Daily Code)
let hybridScannerContext = "SHOP"; // "SHOP" | "BILL"
let hybridScannerMode = "BARCODE"; // "BARCODE" | "VISUAL"
let productAddOrigin = "MANUAL"; // "MANUAL" | "BARCODE" | "VISUAL"

let DEVICE_ID = localStorage.getItem("dukaanDeviceId");
if (!DEVICE_ID) {
  DEVICE_ID = "dev_" + Math.random().toString(36).slice(2, 8).toUpperCase();
  localStorage.setItem("dukaanDeviceId", DEVICE_ID);
}

const getTodayKey = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

function formatDateDDMMYYYY(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "";
  const parts = isoStr.slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

const loadedExternalScripts = {};
function loadExternalLibrary(key, src) {
  if (loadedExternalScripts[key]) return Promise.resolve(true);
  if (loadedExternalScripts["_pending_" + key]) return loadedExternalScripts["_pending_" + key];

  const p = new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      loadedExternalScripts[key] = true;
      resolve(true);
      return;
    }
    const sc = document.createElement("script");
    sc.src = src;
    sc.async = true;
    sc.onload = () => {
      loadedExternalScripts[key] = true;
      resolve(true);
    };
    sc.onerror = () => resolve(false);
    document.body.appendChild(sc);
  });

  loadedExternalScripts["_pending_" + key] = p;
  return p;
}

const ensureQrScannerLoaded = () =>
  loadExternalLibrary("html5Qr", "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js");
const ensureBarcodeGeneratorLoaded = () =>
  loadExternalLibrary("jsBarcode", "https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js");
const ensureOcrLoaded = () =>
  loadExternalLibrary("tesseract", "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");

let aiVisionModel = null;
let aiVisionModelPromise = null;
async function ensureAiVisionModelLoaded() {
  if (aiVisionModel) return aiVisionModel;
  if (aiVisionModelPromise) return aiVisionModelPromise;
  aiVisionModelPromise = (async () => {
    if (!navigator.onLine) return null;
    const tfOk = await loadExternalLibrary("tfjs", "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js");
    if (!tfOk || typeof tf === "undefined") return null;
    const mnOk = await loadExternalLibrary("mobilenet", "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js");
    if (!mnOk || typeof mobilenet === "undefined") return null;
    try {
      aiVisionModel = await mobilenet.load({ version: 2, alpha: 0.5 });
      // Silently warm up WebGL/WASM inference pipeline once on a tiny canvas so first live camera frame never freezes
      if (typeof tf !== "undefined") {
        const warmCanvas = document.createElement("canvas");
        warmCanvas.width = 64;
        warmCanvas.height = 64;
        const wEmb = aiVisionModel.infer(warmCanvas, true);
        await wEmb.data();
        wEmb.dispose();
      }
      return aiVisionModel;
    } catch (e) {
      return null;
    }
  })();
  return aiVisionModelPromise;
}

function setSyncDot(status) {
  const dot = document.getElementById("syncDot");
  if (dot) dot.className = "sync-dot " + status;
}

function tapHaptic(ms = 8) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}
function microHaptic(ms = 6) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}
function deleteConfirmHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([14, 24, 10]); } catch (e) {}
}
function successHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([12, 20, 16]); } catch (e) {}
}
function errorHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([22, 32, 22]); } catch (e) {}
}

// Always place caret at the right-most end of numeric/text inputs on tap/focus (fixes mid-number tap friction on mobile)
function placeCaretAtEnd(inp) {
  if (!inp || typeof inp.setSelectionRange !== "function") return;
  const apply = () => {
    try {
      const len = String(inp.value || "").length;
      inp.setSelectionRange(len, len);
    } catch (e) {}
  };
  apply();
  requestAnimationFrame(apply);
  setTimeout(apply, 25);
}

function sanitizeDecimalInput(inp) {
  if (!inp) return;
  const raw = String(inp.value || "");
  let clean = raw.replace(/[^0-9.]/g, "");
  const dotIdx = clean.indexOf(".");
  if (dotIdx !== -1) {
    clean = clean.slice(0, dotIdx + 1) + clean.slice(dotIdx + 1).replace(/\./g, "");
  }
  if (clean !== raw) {
    inp.value = clean;
    placeCaretAtEnd(inp);
  }
}

/* ==================== 1. SOOTHING MARIMBA & BELL WEB AUDIO ENGINE ==================== */
let audioCtx = null;
function playTone(freq, dur = 0.14, vol = 0.08, delay = 0, wave = "sine") {
  if (isAudioMuted) return;
  try {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(vol, audioCtx.currentTime + delay + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + delay);
    osc.stop(audioCtx.currentTime + delay + dur + 0.02);
  } catch (e) {}
}

const playUiTick = () => {
  playTone(740, 0.038, 0.032, 0, "sine");
  playTone(600, 0.03, 0.018, 0.012, "sine");
};
const playSliderRatchetTick = (step = 1) => {
  const freqs = [500, 620, 760];
  const f = freqs[Math.max(0, Math.min(2, step - 1))] || 620;
  playTone(f, 0.032, 0.03, 0, "triangle");
};
function playDeleteSweepSound() {
  if (isAudioMuted) return;
  try {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.21);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch (e) {}
}
const playLockLatchSound = (isLocking = true) => {
  if (isLocking) {
    playTone(680, 0.045, 0.045, 0, "triangle");
    playTone(430, 0.07, 0.055, 0.048, "sine");
  } else {
    playTone(480, 0.05, 0.045, 0, "sine");
    playTone(780, 0.09, 0.055, 0.052, "sine");
  }
};
const playErrorThump = () => {
  playTone(215, 0.09, 0.07, 0, "sine");
  playTone(165, 0.12, 0.065, 0.085, "sine");
};
// Crisp, soothing retail POS scanner ping (warm supermarket beep without harshness)
const playRetailScanBeep = (freq = 2180, dur = 0.095, vol = 0.085) => {
  playTone(freq, dur, vol, 0, "sine");
  playTone(freq * 1.5, dur * 0.65, vol * 0.18, 0.008, "sine");
};
const playAddChime = () => {
  playRetailScanBeep(1960, 0.085, 0.075);
};
const playMarimbaScanMatch = () => {
  playRetailScanBeep(2240, 0.095, 0.09);
};
const playRepeatScanChime = () => {
  playRetailScanBeep(2420, 0.085, 0.085);
};
const playAttentionBell = () => {
  playTone(783.99, 0.15, 0.085, 0, "sine");
  playTone(587.33, 0.22, 0.085, 0.11, "sine");
};
const playSuccessChord = () => {
  successHaptic();
  playTone(523.25, 0.2, 0.08, 0, "sine");
  playTone(659.25, 0.22, 0.08, 0.08, "sine");
  playTone(783.99, 0.28, 0.09, 0.16, "sine");
};
const playUndoTone = () => {
  playTone(520, 0.13, 0.065, 0, "sine");
  playTone(390, 0.16, 0.065, 0.08, "sine");
};

/* ==================== 2. PHONETIC HINGLISH ENGINE & VISUAL AI FINGERPRINT ENGINE ==================== */
const DEVANAGARI_TO_HINGLISH = {
  "आलू": "Aalu", "प्याज": "Pyaz", "टमाटर": "Tamatar", "चीनी": "Chini", "तेल": "Tel",
  "नमक": "Namak", "पारले": "Parle", "आटा": "Aata", "दूध": "Doodh", "साबुन": "Sabun",
  "चाय": "Chai", "चावल": "Chawal", "दाल": "Daal", "गुड़": "Gur", "घी": "Ghee",
  "मसाला": "Masala", "बिस्कुट": "Biscuit", "हल्दी": "Haldi", "मिर्च": "Mirch",
  "धनिया": "Dhaniya", "जीरा": "Jeera", "अदरक": "Adrak", "लहसुन": "Lahsun",
  "केला": "Kela", "सेब": "Seb", "संतरा": "Santra", "आम": "Aam", "पनीर": "Paneer",
  "दही": "Dahi", "मक्खन": "Makhan", "अंडा": "Anda", "ब्रेड": "Bread", "पानी": "Pani",
  "हींग": "Hing", "बोतल": "Bottle"
};

const CHAR_MAP = {
  "अ":"a","आ":"aa","इ":"i","ई":"ee","उ":"u","ऊ":"oo","ऋ":"ri","ए":"e","ऐ":"ai","ओ":"o","औ":"au",
  "क":"k","ख":"kh","ग":"g","घ":"gh","ङ":"ng",
  "च":"ch","छ":"chh","ज":"j","झ":"jh","ञ":"ny",
  "ट":"t","ठ":"th","ड":"d","ढ":"dh","ण":"n",
  "त":"t","थ":"th","द":"d","ध":"dh","न":"n",
  "प":"p","फ":"ph","ब":"b","भ":"bh","म":"m",
  "य":"y","र":"r","ल":"l","व":"v","श":"sh","ष":"sh","स":"s","ह":"h",
  "ा":"a","ि":"i","ी":"ee","ु":"u","ू":"oo","ृ":"ri","े":"e","ै":"ai","ो":"o","ौ":"au",
  "ं":"n","ँ":"n","ः":"h","़":"","्":""
};

function toHinglishText(raw) {
  const clean = (raw || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  // Pure English / Latin text: keep exact English spelling untouched, just neat title-start casing
  if (!/[\u0900-\u097F]/.test(clean)) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  // Mixed or Devanagari text: map word-by-word so English words stay English & Hindi becomes clean Hinglish
  const words = clean.split(" ").map(word => {
    if (!/[\u0900-\u097F]/.test(word)) return word;
    if (DEVANAGARI_TO_HINGLISH[word]) return DEVANAGARI_TO_HINGLISH[word];
    let out = "";
    for (const ch of word) {
      if (CHAR_MAP[ch] !== undefined) out += CHAR_MAP[ch];
      else out += ch;
    }
    return out;
  });
  const normalized = words.join(" ").replace(/\s+/g, " ").trim();
  return normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : clean;
}

function toPhoneticKey(raw) {
  const base = toHinglishText(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");
  return base
    .split(/\s+/)
    .filter(Boolean)
    .map(tok =>
      tok
        .replace(/ph/g, "f")
        .replace(/oo/g, "u")
        .replace(/ee/g, "i")
        .replace(/aa/g, "a")
        .replace(/([a-z])\1+/g, "$1")
    )
    .join(" ");
}

function isFuzzyProductMatch(productName, rawQuery) {
  const qRaw = (rawQuery || "").trim().toLowerCase();
  if (!qRaw) return true;
  const pLow = (productName || "").toLowerCase();
  if (pLow.includes(qRaw)) return true;

  const qNorm = normalizeHindiVoice(qRaw).toLowerCase();
  if (qNorm && pLow.includes(qNorm)) return true;

  const pPhon = toPhoneticKey(productName);
  const qPhon = toPhoneticKey(qNorm || qRaw);
  if (!qPhon) return true;
  if (pPhon.includes(qPhon)) return true;

  const qTokens = qPhon.split(/\s+/).filter(Boolean);
  const pTokens = pPhon.split(/\s+/).filter(Boolean);
  return qTokens.every(qt => pTokens.some(pt => pt.startsWith(qt) || pt.includes(qt)));
}

// Color + spatial grid visual signature (instant offline fallback)
function computeVisualSignatureFromSource(sourceEl) {
  const canvas = document.createElement("canvas");
  canvas.width = 6;
  canvas.height = 6;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(sourceEl, 0, 0, 6, 6);
  const data = ctx.getImageData(0, 0, 6, 6).data;
  const sig = [];
  // Normalize brightness slightly by centering around mean luminance
  let lumSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    lumSum += (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  const avgLum = Math.max(1, lumSum / (data.length / 4));
  const scale = 128 / avgLum;
  for (let i = 0; i < data.length; i += 4) {
    sig.push(
      Math.min(100, Math.round((Math.min(255, data[i] * scale) / 255) * 100)),
      Math.min(100, Math.round((Math.min(255, data[i + 1] * scale) / 255) * 100)),
      Math.min(100, Math.round((Math.min(255, data[i + 2] * scale) / 255) * 100))
    );
  }
  return sig;
}

function compareVisualSignatures(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
  return Math.max(0, Math.round((1 - diff / (a.length * 100)) * 100));
}

// Compact 160-dim quantized MobileNet v2 AI embedding (~450 bytes) — Non-blocking async GPU read (zero UI lag!)
function quantizeEmbeddingRaw(raw) {
  const targetDim = 160;
  const bucketSize = Math.max(1, Math.floor(raw.length / targetDim));
  const pooled = new Array(targetDim);
  let normSq = 0;
  for (let i = 0; i < targetDim; i++) {
    let sum = 0;
    const start = i * bucketSize;
    const end = Math.min(raw.length, start + bucketSize);
    for (let j = start; j < end; j++) sum += raw[j];
    const v = sum / Math.max(1, end - start);
    pooled[i] = v;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq) || 1;
  return pooled.map(v => Math.round((v / norm) * 1000));
}

async function extractAiEmbeddingAsync(sourceEl) {
  if (!aiVisionModel || typeof tf === "undefined") return null;
  let emb = null;
  try {
    emb = aiVisionModel.infer(sourceEl, true);
    const raw = await emb.data();
    return quantizeEmbeddingRaw(raw);
  } catch (e) {
    return null;
  } finally {
    if (emb && typeof emb.dispose === "function") {
      try { emb.dispose(); } catch (e2) {}
    }
  }
}

function extractAiEmbeddingFromElement(sourceEl) {
  if (!aiVisionModel || typeof tf === "undefined") return null;
  try {
    return tf.tidy(() => {
      const emb = aiVisionModel.infer(sourceEl, true);
      return quantizeEmbeddingRaw(emb.dataSync());
    });
  } catch (e) {
    return null;
  }
}

function cosineSimilarityIntVec(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (!denom) return 0;
  return Math.max(0, Math.min(100, Math.round((dot / denom) * 100)));
}

function loadImageElementFromUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function computeAiEmbeddingFromDataUrl(dataUrl) {
  if (!dataUrl || !aiVisionModel) return null;
  const img = await loadImageElementFromUrl(dataUrl);
  if (!img) return null;
  return await extractAiEmbeddingAsync(img);
}

const MAX_PRODUCT_AI_ANGLES = 5;

function getProductAiEmbeddings(p) {
  if (!p) return [];
  const list = [];
  if (Array.isArray(p.aiEmbs)) {
    for (const v of p.aiEmbs) {
      if (Array.isArray(v) && v.length === 160) list.push(v);
    }
  }
  if (!list.length && Array.isArray(p.aiEmb) && p.aiEmb.length === 160) {
    list.push(p.aiEmb);
  }
  return list;
}

function getProductVisSigs(p) {
  if (!p) return [];
  const list = [];
  if (Array.isArray(p.visSigs)) {
    for (const v of p.visSigs) {
      if (Array.isArray(v) && v.length === 108) list.push(v);
    }
  }
  if (!list.length && Array.isArray(p.visSig) && p.visSig.length === 108) {
    list.push(p.visSig);
  }
  return list;
}

function getProductAngleCount(p) {
  if (!p) return 0;
  const aiCount = getProductAiEmbeddings(p).length;
  const visCount = getProductVisSigs(p).length;
  const base = Math.max(aiCount, visCount);
  if (base > 0) return Math.min(MAX_PRODUCT_AI_ANGLES, base);
  return (p.photo && typeof p.photo === "string" && p.photo.length > 0) ? 1 : 0;
}

// Merge a newly captured or auto-learned product angle (deduplicates near-identical frames >= 95%, caps at 5 angles)
function mergeProductAngleSample(p, visSig, aiEmb, opts = {}) {
  if (!p) return false;
  const forceAdd = !!opts.forceAdd;
  let added = false;

  if (Array.isArray(aiEmb) && aiEmb.length === 160) {
    const existing = getProductAiEmbeddings(p);
    let maxSim = 0;
    for (const prev of existing) {
      const sim = cosineSimilarityIntVec(prev, aiEmb);
      if (sim > maxSim) maxSim = sim;
    }
    if (!existing.length || forceAdd || maxSim < 95) {
      const next = [...existing];
      if (next.length >= MAX_PRODUCT_AI_ANGLES) {
        // Keep index 0 (primary catalog photo) intact; replace oldest learned angle (index 1)
        next.splice(1, 1);
      }
      next.push(aiEmb);
      p.aiEmbs = next;
      p.aiEmb = next[0];
      added = true;
    }
  }

  if (Array.isArray(visSig) && visSig.length === 108) {
    const existingVis = getProductVisSigs(p);
    let maxVisSim = 0;
    for (const prev of existingVis) {
      const sim = compareVisualSignatures(prev, visSig);
      if (sim > maxVisSim) maxVisSim = sim;
    }
    if (!existingVis.length || forceAdd || maxVisSim < 94) {
      const nextVis = [...existingVis];
      if (nextVis.length >= MAX_PRODUCT_AI_ANGLES) {
        nextVis.splice(1, 1);
      }
      nextVis.push(visSig);
      p.visSigs = nextVis;
      p.visSig = nextVis[0];
      added = true;
    }
  }

  if (added) {
    markProductMediaDirty(p.id);
  }
  return added;
}

// Multi-Angle Max-Similarity Matcher (checks up to 5 angles per product -> 92%+ accuracy across front/back/side/tilt!)
function scoreProductMultiAngle(p, frameVisSig, frameAiEmb) {
  const visList = getProductVisSigs(p);
  let bestColor = 0;
  if (frameVisSig && frameVisSig.length === 108) {
    for (const vs of visList) {
      const sc = compareVisualSignatures(vs, frameVisSig);
      if (sc > bestColor) bestColor = sc;
    }
  }

  let bestAi = 0;
  let usedAi = false;
  if (frameAiEmb && frameAiEmb.length === 160) {
    const aiList = getProductAiEmbeddings(p);
    for (const ae of aiList) {
      const sc = cosineSimilarityIntVec(ae, frameAiEmb);
      if (sc > bestAi) bestAi = sc;
      usedAi = true;
    }
  }

  const rawScore = usedAi ? Math.round(bestAi * 0.80 + bestColor * 0.20) : bestColor;
  return { rawScore, aiScore: bestAi, colorScore: bestColor, usedAi };
}

let isBackfillingEmbeddings = false;
async function backfillProductVisualEmbeddings() {
  if (isBackfillingEmbeddings) return;
  isBackfillingEmbeddings = true;
  try {
    const shop = getShop();
    let changed = false;
    for (const p of shop.products) {
      if (!p.photo) continue;
      const existingVis = getProductVisSigs(p);
      const existingAi = getProductAiEmbeddings(p);
      const needsVis = existingVis.length === 0;
      const needsAi = aiVisionModel && existingAi.length === 0;
      if (!needsVis && !needsAi) {
        if (!Array.isArray(p.aiEmbs) && existingAi.length) p.aiEmbs = existingAi;
        if (!Array.isArray(p.visSigs) && existingVis.length) p.visSigs = existingVis;
        continue;
      }
      const img = await loadImageElementFromUrl(p.photo);
      if (!img) continue;
      if (needsVis) {
        const vs = computeVisualSignatureFromSource(img);
        p.visSig = vs;
        p.visSigs = [vs];
        changed = true;
      }
      if (needsAi) {
        const emb = await extractAiEmbeddingAsync(img);
        if (emb) {
          p.aiEmb = emb;
          p.aiEmbs = [emb];
          markProductMediaDirty(p.id);
          changed = true;
        }
        // Yield briefly to keep UI & camera preview 60fps smooth during background backfill
        await new Promise(r => setTimeout(r, 35));
      }
    }
    if (changed) saveState();
  } finally {
    isBackfillingEmbeddings = false;
  }
}

function escapeHtml(raw) {
  return String(raw === undefined || raw === null ? "" : raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function encodeCanvasSmartWebp(canvas, quality = 0.72) {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp && webp.startsWith("data:image/webp")) return webp;
  } catch (e) {}
  return canvas.toDataURL("image/jpeg", Math.min(0.76, quality));
}

function compressImageFile(file, maxSize, cb) {
  const targetMax = Math.max(maxSize || 320, 320);
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      let w = img.width, h = img.height;
      if (w > h) { if (w > targetMax) { h = Math.round((h * targetMax) / w); w = targetMax; } }
      else { if (h > targetMax) { w = Math.round((w * targetMax) / h); h = targetMax; } }
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = encodeCanvasSmartWebp(canvas, 0.72);

      // High-clarity 640px JPEG snapshot kept ONLY in memory for Smart Read OCR / Gemini MRP reading
      let smartReadUrl = dataUrl;
      try {
        const srMax = 640;
        let sw = img.width, sh = img.height;
        if (sw > sh) { if (sw > srMax) { sh = Math.round((sh * srMax) / sw); sw = srMax; } }
        else { if (sh > srMax) { sw = Math.round((sw * srMax) / sh); sh = srMax; } }
        const srCanvas = document.createElement("canvas");
        srCanvas.width = Math.max(1, sw);
        srCanvas.height = Math.max(1, sh);
        srCanvas.getContext("2d").drawImage(img, 0, 0, srCanvas.width, srCanvas.height);
        smartReadUrl = srCanvas.toDataURL("image/jpeg", 0.84);
      } catch (e2) {}

      const visSig = computeVisualSignatureFromSource(img);
      const aiEmb = aiVisionModel ? await extractAiEmbeddingAsync(img) : null;
      cb(dataUrl, visSig, aiEmb, smartReadUrl);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

/* ==================== INDEXEDDB MEDIA VAULT (10,000+ PRODUCT PHOTO SCALABILITY) ==================== */
let dsMediaDbPromise = null;
let dsStorageWarnShown = false;

function openMediaVaultDb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (dsMediaDbPromise) return dsMediaDbPromise;
  dsMediaDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open("DukaanSathiMediaDB", 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains("media")) {
          idb.createObjectStore("media", { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
  return dsMediaDbPromise;
}

let mediaHydrationDone = false;
const dirtyMediaProdIds = new Set();
const deletedMediaProdIds = new Set();
let forceFullMediaSync = false;

function markProductMediaDirty(prodId) {
  if (!prodId) return;
  deletedMediaProdIds.delete(prodId);
  dirtyMediaProdIds.add(prodId);
}

function markProductMediaDeleted(prodId) {
  if (!prodId) return;
  dirtyMediaProdIds.delete(prodId);
  deletedMediaProdIds.add(prodId);
}

function markAllProductMediaDirty() {
  forceFullMediaSync = true;
}

async function persistProductMediaToIdb(shop) {
  if (!shop || !Array.isArray(shop.products)) return;
  const doFull = forceFullMediaSync;
  if (!doFull && dirtyMediaProdIds.size === 0 && deletedMediaProdIds.size === 0) {
    // O(1) fast path: ZERO IndexedDB writes during normal billing, qty, customer, or settings updates!
    return;
  }

  const idb = await openMediaVaultDb();
  if (!idb) return;

  const toWrite = doFull ? null : Array.from(dirtyMediaProdIds);
  const toDelete = doFull ? [] : Array.from(deletedMediaProdIds);
  forceFullMediaSync = false;
  dirtyMediaProdIds.clear();
  deletedMediaProdIds.clear();

  try {
    const tx = idb.transaction("media", "readwrite");
    const store = tx.objectStore("media");

    if (doFull) {
      const keepIds = new Set();
      shop.products.forEach(p => {
        if (!p || !p.id) return;
        const isIdbRef = typeof p.photo === "string" && p.photo.startsWith("idb:");
        const hasRealPhoto = typeof p.photo === "string" && p.photo.length > 0 && !isIdbRef;
        const aiList = getProductAiEmbeddings(p);
        const visList = getProductVisSigs(p);
        const hasAi = aiList.length > 0;
        if (isIdbRef) {
          keepIds.add(p.id);
          if (hasAi || visList.length > 1) {
            const existingReq = store.get(p.id);
            existingReq.onsuccess = () => {
              const prev = existingReq.result || {};
              store.put({
                id: p.id,
                photo: prev.photo || "",
                aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
                aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
                visSigs: visList.length ? visList : (prev.visSigs || null)
              });
            };
          }
          return;
        }
        if (hasRealPhoto) {
          keepIds.add(p.id);
          store.put({
            id: p.id,
            photo: p.photo,
            aiEmb: hasAi ? aiList[0] : null,
            aiEmbs: hasAi ? aiList : null,
            visSigs: visList.length ? visList : null
          });
        } else if (hasAi) {
          keepIds.add(p.id);
          const existingReq = store.get(p.id);
          existingReq.onsuccess = () => {
            const prev = existingReq.result || {};
            store.put({
              id: p.id,
              photo: prev.photo || "",
              aiEmb: aiList[0],
              aiEmbs: aiList,
              visSigs: visList.length ? visList : (prev.visSigs || null)
            });
          };
        }
      });
      if (mediaHydrationDone) {
        const keysReq = store.getAllKeys();
        keysReq.onsuccess = () => {
          (keysReq.result || []).forEach(k => {
            if (!keepIds.has(k)) store.delete(k);
          });
        };
      }
      return;
    }

    // Incremental single-item writes & deletes only
    const prodById = {};
    shop.products.forEach(p => { if (p && p.id) prodById[p.id] = p; });

    toWrite.forEach(pid => {
      const p = prodById[pid];
      if (!p) {
        store.delete(pid);
        return;
      }
      const isIdbRef = typeof p.photo === "string" && p.photo.startsWith("idb:");
      const aiList = getProductAiEmbeddings(p);
      const visList = getProductVisSigs(p);
      const hasAi = aiList.length > 0;
      if (isIdbRef) {
        if (hasAi || visList.length) {
          const existingReq = store.get(p.id);
          existingReq.onsuccess = () => {
            const prev = existingReq.result || {};
            store.put({
              id: p.id,
              photo: prev.photo || "",
              aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
              aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
              visSigs: visList.length ? visList : (prev.visSigs || null)
            });
          };
        }
        return;
      }
      const hasRealPhoto = typeof p.photo === "string" && p.photo.length > 0;
      if (hasRealPhoto) {
        store.put({
          id: p.id,
          photo: p.photo,
          aiEmb: hasAi ? aiList[0] : null,
          aiEmbs: hasAi ? aiList : null,
          visSigs: visList.length ? visList : null
        });
      } else if (hasAi) {
        const existingReq = store.get(p.id);
        existingReq.onsuccess = () => {
          const prev = existingReq.result || {};
          store.put({
            id: p.id,
            photo: prev.photo || "",
            aiEmb: aiList[0],
            aiEmbs: aiList,
            visSigs: visList.length ? visList : (prev.visSigs || null)
          });
        };
      } else {
        store.delete(p.id);
      }
    });

    toDelete.forEach(pid => {
      store.delete(pid);
    });
  } catch (e) {}
}

const IDB_RAM_PHOTO_LIMIT = 180;
const idbPhotoLruOrder = [];
const idbInflightLoads = new Map();
let lazyImgObserver = null;

function trackLruPhotoInRam(prodId) {
  if (!prodId) return;
  const idx = idbPhotoLruOrder.indexOf(prodId);
  if (idx !== -1) idbPhotoLruOrder.splice(idx, 1);
  idbPhotoLruOrder.push(prodId);
  while (idbPhotoLruOrder.length > IDB_RAM_PHOTO_LIMIT) {
    const evictId = idbPhotoLruOrder.shift();
    if (!evictId || evictId === editingProdId || evictId === activeQuickItemId) continue;
    const inCart = (cart || []).some(c => c && c.id === evictId);
    if (inCart) continue;
    const prod = (getShop().products || []).find(x => x.id === evictId);
    if (prod && typeof prod.photo === "string" && prod.photo.startsWith("data:image")) {
      prod.photo = "idb:" + prod.id;
    }
  }
}

async function idbGetMediaRecord(prodId) {
  if (!prodId) return null;
  const idb = await openMediaVaultDb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction("media", "readonly");
      const req = tx.objectStore("media").get(prodId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

async function ensureProductMediaLoaded(prodId) {
  if (!prodId) return null;
  const shop = getShop();
  const p = (shop.products || []).find(x => x.id === prodId);
  if (!p) return null;
  if (p.photo && !p.photo.startsWith("idb:")) {
    trackLruPhotoInRam(prodId);
    return p.photo;
  }
  if (idbInflightLoads.has(prodId)) return idbInflightLoads.get(prodId);

  const prom = (async () => {
    const rec = await idbGetMediaRecord(prodId);
    if (!rec) return "";
    if (rec.photo) {
      p.photo = rec.photo;
      trackLruPhotoInRam(prodId);
    }
    if (Array.isArray(rec.aiEmbs) && rec.aiEmbs.length && (!Array.isArray(p.aiEmbs) || !p.aiEmbs.length)) {
      p.aiEmbs = rec.aiEmbs;
      p.aiEmb = rec.aiEmbs[0];
    } else if (rec.aiEmb && (!p.aiEmb || !p.aiEmb.length)) {
      p.aiEmb = rec.aiEmb;
      p.aiEmbs = [rec.aiEmb];
    }
    if (Array.isArray(rec.visSigs) && rec.visSigs.length && (!Array.isArray(p.visSigs) || !p.visSigs.length)) {
      p.visSigs = rec.visSigs;
      if (!p.visSig) p.visSig = rec.visSigs[0];
    }
    return rec.photo || "";
  })().finally(() => {
    idbInflightLoads.delete(prodId);
  });

  idbInflightLoads.set(prodId, prom);
  return prom;
}

function hydrateLazyPhotoSlot(slotEl) {
  if (!slotEl || slotEl.dataset.idbLoading === "1") return;
  const prodId = slotEl.getAttribute("data-idb-prod-id");
  if (!prodId) return;
  slotEl.dataset.idbLoading = "1";
  const isGrid = slotEl.getAttribute("data-idb-grid") === "1";

  ensureProductMediaLoaded(prodId).then((url) => {
    if (!url || !slotEl.isConnected) return;
    const img = document.createElement("img");
    img.src = url;
    if (isGrid) img.className = "prod-thumb";
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    slotEl.replaceWith(img);
  }).catch(() => {});
}

function observeLazyIdbImages(containerEl = document) {
  const slots = containerEl ? containerEl.querySelectorAll("[data-idb-prod-id]") : [];
  if (!slots.length) return;
  if (typeof IntersectionObserver === "undefined") {
    slots.forEach(hydrateLazyPhotoSlot);
    return;
  }
  if (!lazyImgObserver) {
    lazyImgObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          lazyImgObserver.unobserve(el);
          hydrateLazyPhotoSlot(el);
        }
      });
    }, { rootMargin: "220px 0px" });
  }
  slots.forEach(s => lazyImgObserver.observe(s));
}

// Boot-safe Lazy Hydration: loads ONLY first 60 visible items + active cart items (zero 5,000-photo OOM crash!)
async function hydrateMediaFromIdb() {
  const idb = await openMediaVaultDb();
  if (!idb) {
    mediaHydrationDone = true;
    return;
  }
  try {
    const shop = getShop();
    const prods = Array.isArray(shop.products) ? shop.products : [];
    const targetIds = new Set();

    (cart || []).forEach(c => {
      if (c && c.id && (!c.photo || String(c.photo).startsWith("idb:"))) targetIds.add(c.id);
    });
    const sortedTop = [...prods]
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }))
      .slice(0, 60);
    sortedTop.forEach(p => {
      if (p && p.id && typeof p.photo === "string" && p.photo.startsWith("idb:")) {
        targetIds.add(p.id);
      }
    });

    if (targetIds.size > 0) {
      let hydrated = false;
      const promises = Array.from(targetIds).map(async (pid) => {
        const url = await ensureProductMediaLoaded(pid);
        if (url) hydrated = true;
      });
      await Promise.all(promises);

      (cart || []).forEach(c => {
        if (c && c.id && (!c.photo || String(c.photo).startsWith("idb:"))) {
          const p = prods.find(x => x.id === c.id);
          if (p && p.photo && !p.photo.startsWith("idb:")) c.photo = p.photo;
        }
      });

      if (hydrated) {
        if (activeViewName === "shop") renderMyShopCatalog();
        else if (activeViewName === "billing") renderBilling();
      }
    }
  } catch (e) {
  } finally {
    mediaHydrationDone = true;
  }
}

/* ==================== 3. 8 MULTI-BUSINESS PRESETS (WITH isDemo FLAG) & SINGLE-STORE MODEL ==================== */
const BUSINESS_CATEGORY_PRESETS = {
  KIRANA: {
    label: "🛒 Kirana",
    defaultGst: 5,
    items: [
      { id: "p1", name: "Chini (1 Kg)", emoji: "🍚", buy: 40, sell: 45, stock: 25, unit: "Kg", tag: "NONE", gstRate: 5, barcode: "890101", isDemo: true },
      { id: "p2", name: "Tel (1 Ltr)", emoji: "🛢️", buy: 118, sell: 130, stock: 3, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890102", isDemo: true },
      { id: "p3", name: "Tata Namak", emoji: "🧂", buy: 22, sell: 28, stock: 0, unit: "Pcs", tag: "NONE", gstRate: 0, barcode: "890103", isDemo: true },
      { id: "p4", name: "Parle-G", emoji: "🍪", buy: 8, sell: 10, stock: 40, unit: "Pcs", tag: "NONE", gstRate: 12, barcode: "890104", isDemo: true },
      { id: "p5", name: "Aata (5 Kg)", emoji: "🌾", buy: 195, sell: 220, stock: 4, unit: "Pcs", tag: "NEW", gstRate: 0, barcode: "890105", isDemo: true },
      { id: "p6", name: "Doodh", emoji: "🥛", buy: 28, sell: 32, stock: 12, unit: "Pcs", tag: "NONE", gstRate: 0, barcode: "890106", isDemo: true },
      { id: "p7", name: "Sabun", emoji: "🧼", buy: 30, sell: 36, stock: 18, unit: "Pcs", tag: "CLEARANCE", gstRate: 18, barcode: "890107", isDemo: true },
      { id: "p8", name: "Chai Patti", emoji: "🍵", buy: 105, sell: 125, stock: 2, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890108", isDemo: true }
    ]
  },
  MEDICAL: {
    label: "💊 Medical",
    defaultGst: 12,
    items: [
      { id: "m1", name: "Dolo 650 Strip", emoji: "💊", buy: 24, sell: 32, stock: 30, unit: "Pcs", tag: "NONE", gstRate: 12, barcode: "890201", isDemo: true },
      { id: "m2", name: "Cough Syrup", emoji: "🧴", buy: 78, sell: 105, stock: 12, unit: "Pcs", tag: "NONE", gstRate: 12, barcode: "890202", isDemo: true },
      { id: "m3", name: "Band-Aid Box", emoji: "🩹", buy: 45, sell: 60, stock: 3, unit: "Pcs", tag: "NEW", gstRate: 12, barcode: "890203", isDemo: true },
      { id: "m4", name: "ORS Powder", emoji: "🧪", buy: 16, sell: 22, stock: 25, unit: "Pcs", tag: "NONE", gstRate: 12, barcode: "890204", isDemo: true }
    ]
  },
  FOOTWEAR: {
    label: "👟 Footwear",
    defaultGst: 12,
    items: [
      { id: "f1", name: "Sports Shoe (Size 8)", emoji: "👟", buy: 650, sell: 899, stock: 8, unit: "Pcs", tag: "NEW", gstRate: 12, barcode: "890301", isDemo: true },
      { id: "f2", name: "Daily Chappal (Size 7)", emoji: "🩴", buy: 120, sell: 180, stock: 15, unit: "Pcs", tag: "CLEARANCE", gstRate: 5, barcode: "890302", isDemo: true },
      { id: "f3", name: "Cotton Socks Pair", emoji: "🧦", buy: 35, sell: 60, stock: 3, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890303", isDemo: true },
      { id: "f4", name: "Formal Loafer (Size 9)", emoji: "👞", buy: 850, sell: 1199, stock: 5, unit: "Pcs", tag: "NONE", gstRate: 12, barcode: "890304", isDemo: true }
    ]
  },
  CLOTH: {
    label: "👕 Kapda",
    defaultGst: 5,
    items: [
      { id: "cl1", name: "Cotton Shirt (L)", emoji: "👔", buy: 380, sell: 599, stock: 14, unit: "Pcs", tag: "NEW", gstRate: 5, barcode: "890401", isDemo: true },
      { id: "cl2", name: "Kurti Set (M)", emoji: "👗", buy: 450, sell: 699, stock: 9, unit: "Pcs", tag: "NEW", gstRate: 5, barcode: "890402", isDemo: true },
      { id: "cl3", name: "Denim Jeans (32)", emoji: "👖", buy: 620, sell: 950, stock: 3, unit: "Pcs", tag: "CLEARANCE", gstRate: 12, barcode: "890403", isDemo: true },
      { id: "cl4", name: "Stole / Dupatta", emoji: "🧣", buy: 110, sell: 199, stock: 20, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890404", isDemo: true }
    ]
  },
  HARDWARE: {
    label: "🔧 Hardware",
    defaultGst: 18,
    items: [
      { id: "h1", name: "PVC Pipe (10ft)", emoji: "🔩", buy: 140, sell: 190, stock: 18, unit: "Pcs", tag: "NONE", gstRate: 18, barcode: "890501", isDemo: true },
      { id: "h2", name: "Brass Tap / Nal", emoji: "🚿", buy: 190, sell: 260, stock: 4, unit: "Pcs", tag: "NEW", gstRate: 18, barcode: "890502", isDemo: true },
      { id: "h3", name: "Wire Roll (90m)", emoji: "🔌", buy: 980, sell: 1250, stock: 6, unit: "Pcs", tag: "NONE", gstRate: 18, barcode: "890503", isDemo: true },
      { id: "h4", name: "Paint Bucket (1L)", emoji: "🪣", buy: 210, sell: 285, stock: 2, unit: "Pcs", tag: "CLEARANCE", gstRate: 18, barcode: "890504", isDemo: true }
    ]
  },
  SALON: {
    label: "✂️ Salon",
    defaultGst: 18,
    items: [
      { id: "sa1", name: "Haircut Service", emoji: "✂️", buy: 20, sell: 120, stock: 99, unit: "Pcs", tag: "NONE", gstRate: 18, barcode: "890601", isDemo: true },
      { id: "sa2", name: "Beard Trim & Styling", emoji: "🧔", buy: 15, sell: 80, stock: 99, unit: "Pcs", tag: "NONE", gstRate: 18, barcode: "890602", isDemo: true },
      { id: "sa3", name: "Facial / Glow Pack", emoji: "✨", buy: 180, sell: 650, stock: 25, unit: "Pcs", tag: "NEW", gstRate: 18, barcode: "890603", isDemo: true },
      { id: "sa4", name: "Hair Spa", emoji: "💆", buy: 150, sell: 550, stock: 20, unit: "Pcs", tag: "NONE", gstRate: 18, barcode: "890604", isDemo: true }
    ]
  },
  RESTAURANT: {
    label: "🍽️ Restaurant",
    defaultGst: 5,
    items: [
      { id: "r1", name: "Veg Thali", emoji: "🍱", buy: 65, sell: 120, stock: 50, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890701", isDemo: true },
      { id: "r2", name: "Paneer Butter Masala", emoji: "🍛", buy: 95, sell: 180, stock: 40, unit: "Pcs", tag: "NEW", gstRate: 5, barcode: "890702", isDemo: true },
      { id: "r3", name: "Masala Chai", emoji: "☕", buy: 6, sell: 15, stock: 99, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890703", isDemo: true },
      { id: "r4", name: "Tandoori Roti", emoji: "🫓", buy: 4, sell: 12, stock: 99, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890704", isDemo: true }
    ]
  },
  OTHER: {
    label: "🏪 Other",
    defaultGst: 5,
    items: [
      { id: "o1", name: "Popular Item 1", emoji: "📦", buy: 50, sell: 75, stock: 20, unit: "Pcs", tag: "NEW", gstRate: 5, barcode: "890801", isDemo: true },
      { id: "o2", name: "Popular Item 2", emoji: "🛍️", buy: 100, sell: 140, stock: 15, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890802", isDemo: true },
      { id: "o3", name: "Clearance Deal", emoji: "🏷️", buy: 80, sell: 99, stock: 4, unit: "Pcs", tag: "CLEARANCE", gstRate: 5, barcode: "890803", isDemo: true },
      { id: "o4", name: "Daily Pack", emoji: "⭐", buy: 30, sell: 45, stock: 25, unit: "Pcs", tag: "NONE", gstRate: 5, barcode: "890804", isDemo: true }
    ]
  }
};

const ALL_PRESET_DEMO_IDS = new Set(
  Object.values(BUSINESS_CATEGORY_PRESETS).flatMap(cat => cat.items.map(it => it.id))
);

function isDemoSampleProduct(prod) {
  if (!prod) return false;
  return prod.isDemo === true || ALL_PRESET_DEMO_IDS.has(prod.id);
}

const DEFAULT_SINGLE_STATE = {
  hideProfit: false,
  shop: {
    isRegistered: false,
    rev: 1,
    name: "My Store",
    category: "KIRANA",
    city: "",
    appPin: "",
    passwordHash: "",
    recoveryType: "",
    recoveryQuestion: "",
    recoveryAnswerHash: "",
    logo: "",
    upiId: "",
    staffCode: "",
    staffCodeDate: "",
    maxStaffAllowed: 1,
    activeStaffDevices: [],
    planTier: "TRIAL",
    planName: "Free trial active",
    daysLeft: 14,
    planExpiresAt: "",
    demoCleared: true,
    billSerial: 1,
    gstSerial: 1,
    billingTypeMode: "KACHCHA",
    gstEnabled: false,
    gstin: "",
    defaultGstRate: 5,
    currentBillMode: "KACHCHA",
    loyaltyEnabled: false,
    loyaltySpendPerPoint: 100,
    loyaltyEarnPts: 2,
    onlineOrdersEnabled: false,
    deliveryOption: "BOTH",
    onlineOrdersCount: 0,
    onlineOrdersList: [],
    businessDate: getTodayKey(),
    openingCashToday: 0,
    salesToday: 0,
    profitToday: 0,
    cashToday: 0,
    onlineToday: 0,
    udhaarToday: 0,
    cashVasooliToday: 0,
    onlineVasooliToday: 0,
    wholesalerCashPaidToday: 0,
    expensesToday: [],
    dailyHistory: [],
    sevenDaySales: [],
    billsToday: [],
    heldBills: [],
    customBillCharges: [],
    billQrMode: "UDHAAR",
    calcVoiceMode: "SIMPLE",
    calcVoiceOrder: "RATE_QTY",
    cloudVisionEnabled: true,
    cloudVoiceMode: "OFF",
    usesSubcollections: false,
    subscriptionActive: true,
    subscriptionVerifiedAt: "",
    auditLog: [],
    products: [],
    customers: [],
    suppliers: []
  }
};

function loadAndMigrateState() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem("dukaanSathiState")); } catch (e) { raw = null; }
  if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
  const s = raw.shop || (Array.isArray(raw.shops) && raw.shops[0]) || DEFAULT_SINGLE_STATE.shop;
  const base = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE.shop));
  const merged = { ...base, ...s };

  // Preserve existing users who already saved data before v22 without forcing re-signup
  if (s.isRegistered === undefined) {
    merged.isRegistered = true;
  }

  if (!Array.isArray(merged.heldBills)) merged.heldBills = [];
  if (!Array.isArray(merged.customBillCharges)) merged.customBillCharges = [];
  if (!["OFF", "UDHAAR", "ONLINE_UDHAAR", "ALL"].includes(merged.billQrMode)) merged.billQrMode = "UDHAAR";
  if (!["SIMPLE", "MULTI_ITEM", "LOCK_BURST"].includes(merged.calcVoiceMode)) merged.calcVoiceMode = "SIMPLE";
  if (!["RATE_QTY", "QTY_RATE"].includes(merged.calcVoiceOrder)) merged.calcVoiceOrder = "RATE_QTY";
  if (merged.cloudVisionEnabled === undefined) merged.cloudVisionEnabled = true;
  if (!["OFF", "AUTO", "GROQ", "SARVAM"].includes(merged.cloudVoiceMode)) merged.cloudVoiceMode = "OFF";
  if (!Array.isArray(merged.auditLog)) merged.auditLog = [];
  if (merged.usesSubcollections === undefined) merged.usesSubcollections = false;
  if (merged.subscriptionActive === undefined) merged.subscriptionActive = true;
  if (!Array.isArray(merged.suppliers)) merged.suppliers = [];
  if (!Array.isArray(merged.customers)) merged.customers = [];
  if (!Array.isArray(merged.products)) merged.products = [];
  if (!Array.isArray(merged.billsToday)) merged.billsToday = [];
  if (!Array.isArray(merged.sevenDaySales)) merged.sevenDaySales = [];
  if (!Array.isArray(merged.expensesToday)) merged.expensesToday = [];
  if (!Array.isArray(merged.dailyHistory)) merged.dailyHistory = [];
  if (!merged.businessDate) merged.businessDate = getTodayKey();
  merged.openingCashToday = Number(merged.openingCashToday) || 0;
  merged.cashVasooliToday = Number(merged.cashVasooliToday) || 0;
  merged.onlineVasooliToday = Number(merged.onlineVasooliToday) || 0;
  merged.wholesalerCashPaidToday = Number(merged.wholesalerCashPaidToday) || 0;
  if (!Array.isArray(merged.activeStaffDevices)) merged.activeStaffDevices = [];
  if (!merged.maxStaffAllowed) merged.maxStaffAllowed = 1;
  if (!merged.planTier) merged.planTier = "TRIAL";
  if (!merged.planExpiresAt) {
    const exp = new Date();
    exp.setDate(exp.getDate() + Math.max(0, Number(merged.daysLeft) || 14));
    merged.planExpiresAt = exp.toISOString().slice(0, 10);
    merged._needsExpiryPersist = true;
  }

  if (!merged.billingTypeMode) {
    merged.billingTypeMode = merged.gstEnabled ? "BOTH" : "KACHCHA";
  }
  merged.gstEnabled = merged.billingTypeMode !== "KACHCHA";
  if (merged.billingTypeMode === "ONLY_GST") {
    merged.currentBillMode = "GST";
  } else if (merged.billingTypeMode === "KACHCHA") {
    merged.currentBillMode = "KACHCHA";
  }

  const today = getTodayKey();
  if (merged.staffCodeDate && merged.staffCodeDate !== today) {
    merged.staffCode = "";
    merged.activeStaffDevices = [];
  }

  // Mark legacy preset demo items cleanly & honor demoCleared flag
  if (merged.demoCleared) {
    merged.products = merged.products.filter(p => !isDemoSampleProduct(p));
  } else {
    merged.products.forEach(p => {
      if (ALL_PRESET_DEMO_IDS.has(p.id) && p.isDemo === undefined) p.isDemo = true;
    });
  }

  merged.customers.forEach(c => {
    if (c.points === undefined) c.points = 0;
    if (!c.pastItems) c.pastItems = [];
    if (!Array.isArray(c.ledger)) c.ledger = [];
    if (!c.totalSpend) c.totalSpend = 0;
    if (!c.visits) c.visits = 1;
  });
  merged.suppliers.forEach(sp => {
    if (!Array.isArray(sp.ledger)) sp.ledger = [];
  });
  return { hideProfit: !!raw.hideProfit, shop: merged };
}

let appState = loadAndMigrateState();
const getShop = () => appState.shop;

let cart = [];
let cartDiscount = 0;
let cartBuyerGstin = "";
let cartChargeValues = {};
let draftChargeValues = {};
let draftBargainDiscount = 0;
let isLoyaltyRedeemed = false;
let isLoyaltyDrawerOpen = false;
let activeLoyaltyPhone = "";
let billStockWarnTimer = null;

const CART_DRAFT_STORAGE_KEY = "dukaanCartDraft_v43";

function saveCartDraft() {
  try {
    if (!cart || cart.length === 0) {
      localStorage.removeItem(CART_DRAFT_STORAGE_KEY);
      return;
    }
    const payload = {
      shopPhone: OWNER_PHONE || "",
      savedAt: Date.now(),
      cart,
      cartDiscount: Number(cartDiscount) || 0,
      cartChargeValues: cartChargeValues || {},
      activeLoyaltyPhone: activeLoyaltyPhone || "",
      isLoyaltyRedeemed: !!isLoyaltyRedeemed
    };
    localStorage.setItem(CART_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

function clearCartDraft() {
  try { localStorage.removeItem(CART_DRAFT_STORAGE_KEY); } catch (e) {}
}

function restoreCartDraft() {
  try {
    const raw = localStorage.getItem(CART_DRAFT_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.cart) || !data.cart.length) return;
    // Discard stale drafts older than 24 hours or from a different store
    if (data.savedAt && (Date.now() - data.savedAt) > 24 * 60 * 60 * 1000) {
      clearCartDraft();
      return;
    }
    if (OWNER_PHONE && data.shopPhone && data.shopPhone !== OWNER_PHONE) return;
    cart = data.cart;
    cartDiscount = Number(data.cartDiscount) || 0;
    cartChargeValues = (data.cartChargeValues && typeof data.cartChargeValues === "object") ? data.cartChargeValues : {};
    activeLoyaltyPhone = data.activeLoyaltyPhone || "";
    isLoyaltyRedeemed = !!data.isLoyaltyRedeemed;
    const loyInp = document.getElementById("billingLoyaltyPhone");
    if (loyInp && activeLoyaltyPhone) loyInp.value = activeLoyaltyPhone;
  } catch (e) {}
}

function hideLooseWeightQuickBar() {
  const bar = document.getElementById("looseWeightQuickBar");
  if (bar) bar.style.display = "none";
  selectedLooseQuickProd = null;
}

function showBillStockWarning(prodName, stockLeft, unit) {
  const pill = document.getElementById("billStockWarnPill");
  if (!pill) return;
  clearTimeout(billStockWarnTimer);
  const stTxt = stockLeft <= 0 ? "Out of Stock" : `Only ${stockLeft} ${unit || "Pcs"} in stock`;
  pill.innerHTML = `<span>⚠️ ${escapeHtml(prodName)} • ${stTxt}</span><span style="opacity:0.75; font-size:10.5px;">${t("warn_low_stock", "Low / Out of Stock")}</span>`;
  pill.style.display = "flex";
  billStockWarnTimer = setTimeout(() => {
    pill.style.display = "none";
  }, 2600);
}
let newlyAddedUid = null;
let activeViewName = "shop";
let lowStockOnlyFilter = false;
let shopTagFilter = "ALL";
let unifiedCustomerFilter = "ALL";
let selectedLooseQuickProd = null;
let calcStr = "";
let calcMultiplier = null;
let calcDirectCheckout = false;
let activeJamaCustId = null;
let activeSuppId = null;
let selectedVaadaOffsetDays = 1;
let lastCreatedBill = null;
let receiptShareStatusTimer = null;
let isGeneratingBillImage = false;
let samplePreviewActiveMode = "UDHAAR";
let samplePreviewLastBlob = null;
let samplePreviewObjectUrl = "";
let undoTimeout = null;
let cashToastTimeout = null;
let pinBuffer = "";
let selectedOnboardCategory = "KIRANA";

function applyCategoryThemeAttribute() {
  document.body.setAttribute("data-category", getShop().category || "KIRANA");
}

function buildLightweightStorageCopy() {
  const copy = JSON.parse(JSON.stringify(appState));
  if ("indexedDB" in window && copy && copy.shop && Array.isArray(copy.shop.products)) {
    copy.shop.products.forEach(p => {
      if (p.photo && typeof p.photo === "string" && p.photo.startsWith("data:image")) {
        p.photo = "idb:" + p.id;
      }
      if (Array.isArray(p.aiEmb) && p.aiEmb.length > 0) {
        p.aiEmb = null;
      }
      if (Array.isArray(p.aiEmbs) && p.aiEmbs.length > 0) {
        p.aiEmbs = null;
      }
      if (Array.isArray(p.visSigs) && p.visSigs.length > 1) {
        p.visSigs = null;
      }
    });
  }
  return copy;
}

const SUBCOLL_THRESHOLD = 250;
const dirtySubcollProdIds = new Set();
const deletedSubcollProdIds = new Set();
const dirtySubcollCustIds = new Set();
const deletedSubcollCustIds = new Set();
let forceFullSubcollSync = false;

function markProductCloudDirty(prodId) {
  if (!prodId) return;
  deletedSubcollProdIds.delete(prodId);
  dirtySubcollProdIds.add(prodId);
}
function markProductCloudDeleted(prodId) {
  if (!prodId) return;
  dirtySubcollProdIds.delete(prodId);
  deletedSubcollProdIds.add(prodId);
}
function markCustomerCloudDirty(custId) {
  if (!custId) return;
  deletedSubcollCustIds.delete(custId);
  dirtySubcollCustIds.add(custId);
}
function markCustomerCloudDeleted(custId) {
  if (!custId) return;
  dirtySubcollCustIds.delete(custId);
  deletedSubcollCustIds.add(custId);
}

function sanitizeProductForSubcoll(p) {
  const c = { ...p };
  if (c.photo && typeof c.photo === "string" && c.photo.startsWith("data:image")) c.photo = "idb:" + c.id;
  c.aiEmb = null;
  c.aiEmbs = null;
  c.visSigs = null;
  return c;
}

function sanitizeCustomerForSubcoll(c) {
  const copy = { ...c };
  if (copy.photo && typeof copy.photo === "string" && copy.photo.startsWith("data:image")) copy.photo = "";
  if (Array.isArray(copy.ledger) && copy.ledger.length > 60) copy.ledger = copy.ledger.slice(0, 60);
  return copy;
}

async function commitBatchedOps(ops) {
  if (!db || !ops.length) return;
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = db.batch();
    const slice = ops.slice(i, i + CHUNK);
    slice.forEach(op => {
      if (op.type === "delete") batch.delete(op.ref);
      else batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }
}

async function syncLargeStoreSubcollections(uid, shop) {
  if (!db || !uid || !shop) return;
  const storeRef = db.collection("stores").doc(uid);
  const ops = [];

  if (forceFullSubcollSync) {
    (shop.products || []).forEach(p => {
      if (p && p.id) ops.push({ type: "set", ref: storeRef.collection("products").doc(p.id), data: sanitizeProductForSubcoll(p) });
    });
    (shop.customers || []).forEach(c => {
      if (c && c.id) ops.push({ type: "set", ref: storeRef.collection("customers").doc(c.id), data: sanitizeCustomerForSubcoll(c) });
    });
    forceFullSubcollSync = false;
    dirtySubcollProdIds.clear();
    deletedSubcollProdIds.clear();
    dirtySubcollCustIds.clear();
    deletedSubcollCustIds.clear();
  } else {
    const prodMap = {};
    (shop.products || []).forEach(p => { if (p && p.id) prodMap[p.id] = p; });
    const custMap = {};
    (shop.customers || []).forEach(c => { if (c && c.id) custMap[c.id] = c; });

    dirtySubcollProdIds.forEach(pid => {
      const p = prodMap[pid];
      if (p) ops.push({ type: "set", ref: storeRef.collection("products").doc(pid), data: sanitizeProductForSubcoll(p) });
    });
    deletedSubcollProdIds.forEach(pid => {
      ops.push({ type: "delete", ref: storeRef.collection("products").doc(pid) });
    });
    dirtySubcollCustIds.forEach(cid => {
      const c = custMap[cid];
      if (c) ops.push({ type: "set", ref: storeRef.collection("customers").doc(cid), data: sanitizeCustomerForSubcoll(c) });
    });
    deletedSubcollCustIds.forEach(cid => {
      ops.push({ type: "delete", ref: storeRef.collection("customers").doc(cid) });
    });

    dirtySubcollProdIds.clear();
    deletedSubcollProdIds.clear();
    dirtySubcollCustIds.clear();
    deletedSubcollCustIds.clear();
  }

  if (ops.length > 0) {
    await commitBatchedOps(ops);
  }
}

async function loadLargeStoreSubcollections(uid, stateObj) {
  if (!db || !uid || !stateObj || !stateObj.shop) return stateObj;
  const shop = stateObj.shop;
  if (!shop.usesSubcollections) return stateObj;
  try {
    const storeRef = db.collection("stores").doc(uid);
    const [pSnap, cSnap] = await Promise.all([
      storeRef.collection("products").get(),
      storeRef.collection("customers").get()
    ]);
    if (!pSnap.empty) {
      shop.products = pSnap.docs.map(d => d.data()).filter(Boolean);
    }
    if (!cSnap.empty) {
      shop.customers = cSnap.docs.map(d => d.data()).filter(Boolean);
    }
  } catch (e) {}
  return stateObj;
}

// Immutable GST & Bill Audit Trail (local + append-only stores/{uid}/audit_logs)
function recordStoreAuditLog(action, details = {}) {
  const shop = getShop();
  if (!Array.isArray(shop.auditLog)) shop.auditLog = [];
  const entry = {
    id: "aud_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    action: String(action || "EVENT").slice(0, 40),
    actor: isStaffMode ? "STAFF" : "OWNER",
    deviceId: DEVICE_ID || "",
    atIso: new Date().toISOString(),
    date: getTodayKey(),
    ...details
  };
  shop.auditLog.unshift(entry);
  if (shop.auditLog.length > 200) shop.auditLog = shop.auditLog.slice(0, 200);

  if (db && isOwnerFirebaseAuthed() && navigator.onLine) {
    try {
      db.collection("stores").doc(auth.currentUser.uid)
        .collection("audit_logs").add({
          ...entry,
          at: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    } catch (e) {}
  }
}

// Server-Side Trial & Paid Subscription Guard (reads authoritative stores/{uid}/meta/subscription)
let subscriptionSyncInFlight = false;
async function syncSubscriptionFromServer(force = false) {
  if (subscriptionSyncInFlight || isStaffMode) return null;
  if (!navigator.onLine || !isOwnerFirebaseAuthed()) return null;
  const shop = getShop();
  if (!shop || !shop.isRegistered) return null;
  if (!force && shop.subscriptionVerifiedAt === getTodayKey()) return null;

  subscriptionSyncInFlight = true;
  try {
    let sub = null;
    if (cloudFn) {
      try {
        const fn = cloudFn.httpsCallable("syncStoreSubscription");
        const res = await fn({});
        if (res && res.data && res.data.ok) sub = res.data;
      } catch (e) {}
    }
    if (!sub && db) {
      try {
        const snap = await db.collection("stores").doc(auth.currentUser.uid)
          .collection("meta").doc("subscription").get();
        if (snap.exists) {
          const d = snap.data() || {};
          const todayMs = new Date(getTodayKey() + "T00:00:00").getTime();
          const expMs = new Date(String(d.expiresAt || getTodayKey()) + "T00:00:00").getTime();
          const daysLeft = Math.max(0, Math.ceil((expMs - todayMs) / 86400000));
          const active = daysLeft > 0 && d.status !== "cancelled" && d.status !== "halted";
          sub = {
            planTier: d.planTier || "TRIAL",
            planName: active ? (d.planName || "Free trial active") : "Plan expired",
            maxStaffAllowed: active ? (Number(d.maxStaffAllowed) || 1) : 0,
            expiresAt: String(d.expiresAt || getTodayKey()),
            daysLeft,
            active
          };
        }
      } catch (e) {}
    }

    if (sub) {
      shop.planTier = sub.planTier || "TRIAL";
      shop.planName = sub.planName || (sub.active ? "Free trial active" : "Plan expired");
      shop.maxStaffAllowed = Number(sub.maxStaffAllowed) || 0;
      shop.planExpiresAt = sub.expiresAt || shop.planExpiresAt;
      shop.daysLeft = Number(sub.daysLeft) || 0;
      shop.subscriptionActive = !!sub.active;
      shop.subscriptionVerifiedAt = getTodayKey();
      saveState();
      if (document.getElementById("profileModal")?.classList.contains("open")) {
        renderProfileModal();
      }
    }
    return sub;
  } finally {
    subscriptionSyncInFlight = false;
  }
}

function buildCloudLightweightCopy() {
  const copy = JSON.parse(JSON.stringify(appState));
  if (copy && copy.shop) {
    const prodLen = Array.isArray(copy.shop.products) ? copy.shop.products.length : 0;
    const custLen = Array.isArray(copy.shop.customers) ? copy.shop.customers.length : 0;
    if (prodLen > SUBCOLL_THRESHOLD || custLen > SUBCOLL_THRESHOLD || copy.shop.usesSubcollections) {
      if (!appState.shop.usesSubcollections) {
        appState.shop.usesSubcollections = true;
        forceFullSubcollSync = true;
      }
      copy.shop.usesSubcollections = true;
      copy.shop.productsCount = prodLen;
      copy.shop.customersCount = custLen;
      copy.shop.products = [];
      copy.shop.customers = [];
    } else if (Array.isArray(copy.shop.products)) {
      copy.shop.products.forEach(p => {
        if (p.photo && typeof p.photo === "string" && p.photo.startsWith("data:image")) {
          p.photo = "idb:" + p.id;
        }
        if (Array.isArray(p.aiEmb) && p.aiEmb.length > 0) p.aiEmb = null;
        if (Array.isArray(p.aiEmbs) && p.aiEmbs.length > 0) p.aiEmbs = null;
        if (Array.isArray(p.visSigs) && p.visSigs.length > 0) p.visSigs = null;
      });
    }
    if (copy.shop.logo && typeof copy.shop.logo === "string" && copy.shop.logo.length > 45000) {
      copy.shop.logo = "";
    }
    let serialized = JSON.stringify(copy);
    if (serialized.length > 780000 && Array.isArray(copy.shop.customers)) {
      copy.shop.customers.forEach(c => {
        if (c.photo && typeof c.photo === "string" && c.photo.startsWith("data:image")) c.photo = "";
      });
      serialized = JSON.stringify(copy);
    }
    if (serialized.length > 860000 && Array.isArray(copy.shop.billsToday) && copy.shop.billsToday.length > 200) {
      copy.shop.billsToday = copy.shop.billsToday.slice(0, 200);
    }
  }
  return copy;
}

function saveState() {
  applyCategoryThemeAttribute();
  const shop = getShop();
  shop.rev = (Number(shop.rev) || 0) + 1;
  // Incremental O(1) IndexedDB media sync (writes ONLY dirty/deleted items, keeping localStorage tiny)
  persistProductMediaToIdb(shop);
  try {
    localStorage.setItem("dukaanSathiState", JSON.stringify(buildLightweightStorageCopy()));
  } catch (e) {
    try {
      const trimmed = buildLightweightStorageCopy();
      if (trimmed.shop && Array.isArray(trimmed.shop.billsToday) && trimmed.shop.billsToday.length > 120) {
        trimmed.shop.billsToday = trimmed.shop.billsToday.slice(0, 120);
      }
      localStorage.setItem("dukaanSathiState", JSON.stringify(trimmed));
    } catch (e2) {
      if (!dsStorageWarnShown) {
        dsStorageWarnShown = true;
        speak("Device storage is nearly full. Please export a JSON backup from Settings.");
      }
    }
  }
  if (!db) { setSyncDot(""); return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncToCloud(); }, 1000);
}

function buildPublicCatalogDoc(shop, ownerUid, storeCode) {
  const isOpen = !!shop.onlineOrdersEnabled;
  const safeLogo = (shop.logo && typeof shop.logo === "string" && shop.logo.length <= 32000) ? shop.logo : "";
  // ZERO private data: NEVER include buy price, appPin, passwordHash, recoveryAnswerHash, customers, suppliers, or profit!
  const publicProducts = isOpen
    ? (shop.products || [])
        .filter(p => p && (Number(p.stock) || 0) > 0)
        .slice(0, 600)
        .map(p => ({
          id: String(p.id || ""),
          name: String(p.name || ""),
          emoji: String(p.emoji || "📦"),
          sell: round2Money(p.sell || 0),
          unit: String(p.unit || "Pcs"),
          tag: String(p.tag || "NONE"),
          stock: Math.max(0, Number(p.stock) || 0)
        }))
    : [];

  return {
    ownerUid,
    storeCode,
    name: String(shop.name || "Online Store"),
    category: String(shop.category || "KIRANA"),
    city: String(shop.city || ""),
    logo: safeLogo,
    onlineOrdersEnabled: isOpen,
    deliveryOption: String(shop.deliveryOption || "BOTH"),
    whatsappPhone: isOpen ? OWNER_PHONE : "",
    products: publicProducts,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
}

function buildStaffWorkspaceDoc(shop, ownerUid, storeCode) {
  const safeLogo = (shop.logo && typeof shop.logo === "string" && shop.logo.length <= 32000) ? shop.logo : "";
  // Sanitized Staff-safe copy: ZERO buy price, ZERO profit, ZERO appPin, ZERO password/recovery hashes, ZERO suppliers!
  const staffProducts = (shop.products || []).slice(0, 1200).map(p => ({
    id: String(p.id || ""),
    name: String(p.name || ""),
    emoji: String(p.emoji || "📦"),
    photo: (p.photo && typeof p.photo === "string" && p.photo.startsWith("https://")) ? p.photo : "",
    buy: 0,
    sell: round2Money(p.sell || 0),
    stock: Math.max(0, Number(p.stock) || 0),
    unit: String(p.unit || "Pcs"),
    tag: String(p.tag || "NONE"),
    gstRate: Number(p.gstRate) || 0,
    alertLimit: Number(p.alertLimit) || 5,
    barcode: String(p.barcode || "")
  }));

  const staffCustomers = (shop.customers || []).slice(0, 800).map(c => ({
    id: String(c.id || ""),
    name: String(c.name || ""),
    phone: String(c.phone || ""),
    emoji: String(c.emoji || "🧑"),
    balance: round2Money(c.balance || 0),
    vaadaDate: String(c.vaadaDate || ""),
    points: Number(c.points) || 0
  }));

  return {
    ownerUid,
    storeCode,
    name: String(shop.name || "My Store"),
    category: String(shop.category || "KIRANA"),
    city: String(shop.city || ""),
    logo: safeLogo,
    upiId: String(shop.upiId || ""),
    staffCodeDate: String(shop.staffCodeDate || ""),
    maxStaffAllowed: Number(shop.maxStaffAllowed) || 1,
    activeStaffDevices: Array.isArray(shop.activeStaffDevices) ? shop.activeStaffDevices : [],
    billingTypeMode: String(shop.billingTypeMode || "KACHCHA"),
    gstEnabled: !!shop.gstEnabled,
    gstin: String(shop.gstin || ""),
    defaultGstRate: Number(shop.defaultGstRate) || 5,
    currentBillMode: String(shop.currentBillMode || "KACHCHA"),
    loyaltyEnabled: !!shop.loyaltyEnabled,
    loyaltySpendPerPoint: Number(shop.loyaltySpendPerPoint) || 100,
    loyaltyEarnPts: Number(shop.loyaltyEarnPts) || 2,
    billQrMode: String(shop.billQrMode || "UDHAAR"),
    calcVoiceMode: String(shop.calcVoiceMode || "SIMPLE"),
    calcVoiceOrder: String(shop.calcVoiceOrder || "RATE_QTY"),
    cloudVoiceMode: String(shop.cloudVoiceMode || "OFF"),
    customBillCharges: Array.isArray(shop.customBillCharges) ? shop.customBillCharges : [],
    products: staffProducts,
    customers: staffCustomers,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
}

async function pullPendingStaffBillsAndPublicOrders(uid, storeCode) {
  if (!db || !isOwnerFirebaseAuthed() || isStaffMode) return false;
  const shop = getShop();
  let changed = false;

  // 1. Pull & merge append-only bills created on Staff devices
  try {
    const snap = await db.collection("staff_workspaces").doc(uid).collection("staff_bills").limit(40).get();
    if (!snap.empty) {
      const existingIds = new Set((shop.billsToday || []).map(b => b.id));
      for (const doc of snap.docs) {
        const b = doc.data() || {};
        if (b.id && !existingIds.has(b.id)) {
          const total = round2Money(b.total || 0);
          const billItems = Array.isArray(b.items) ? b.items : [];
          // Compute true owner profit from owner's private buy prices
          let calcProfit = 0;
          billItems.forEach(it => {
            const p = (shop.products || []).find(x => x.id === it.id);
            if (p) {
              p.stock = Math.max(0, round2Money((Number(p.stock) || 0) - (it.isExchange ? -it.qty : it.qty)));
              if (!it.isExchange) {
                p.soldCount = (p.soldCount || 0) + (Number(it.qty) || 0);
                if (p.buy > 0) {
                  const m = Math.round((Math.abs(it.sell) - p.buy) * it.qty);
                  calcProfit += m;
                  p.totalProfitEarned = (p.totalProfitEarned || 0) + m;
                }
              }
            }
          });
          b.profit = Math.max(0, Math.round(calcProfit - Math.max(0, Number(b.discount) || 0) - (Number(b.pointsRedeemed) || 0)));
          shop.salesToday = round2Money((shop.salesToday || 0) + total);
          shop.profitToday = Math.round((shop.profitToday || 0) + b.profit);
          if (b.mode === "CASH") shop.cashToday = round2Money((shop.cashToday || 0) + total);
          else if (b.mode === "ONLINE") shop.onlineToday = round2Money((shop.onlineToday || 0) + total);
          else if (b.mode === "UDHAAR") {
            shop.udhaarToday = round2Money((shop.udhaarToday || 0) + total);
            const uCust = (shop.customers || []).find(c => c.id === b.customerId);
            if (uCust) {
              uCust.balance = round2Money((uCust.balance || 0) + total);
              pushCustomerLedgerEntry(uCust, { type: "UDHAAR", mode: "UDHAAR", amount: total, note: `Staff Bill ${b.billNo || ""}`, billId: b.id });
            }
          }
          shop.billsToday.unshift(b);
          existingIds.add(b.id);
          changed = true;
        }
        try { await doc.ref.delete(); } catch (e) {}
      }
    }
  } catch (e) {}

  // 2. Pull incoming customer orders placed on public_catalogs
  if (storeCode) {
    try {
      const osnap = await db.collection("public_orders").doc(storeCode).collection("orders").limit(30).get();
      if (!osnap.empty) {
        if (!Array.isArray(shop.onlineOrdersList)) shop.onlineOrdersList = [];
        for (const doc of osnap.docs) {
          const od = doc.data() || {};
          shop.onlineOrdersList.unshift({
            customer: String(od.customer || "Customer"),
            address: String(od.address || ""),
            total: round2Money(od.total || 0),
            mode: String(od.mode || "HOME"),
            time: String(od.time || ""),
            items: Array.isArray(od.items) ? od.items : []
          });
          changed = true;
          try { await doc.ref.delete(); } catch (e) {}
        }
        shop.onlineOrdersCount = shop.onlineOrdersList.length;
      }
    } catch (e) {}
  }

  if (changed) {
    saveState();
    renderAll();
  }
  return changed;
}

async function syncToCloud() {
  if (!db || !navigator.onLine || OWNER_PHONE.length < 10) return;
  if (isStaffMode) {
    // Staff devices NEVER overwrite Owner's private store doc — staff bills push atomically in finalizeSale()
    setSyncDot(auth && auth.currentUser ? "ok" : "");
    return;
  }
  if (!isOwnerFirebaseAuthed()) {
    setSyncDot("off");
    return;
  }
  try {
    const uid = auth.currentUser.uid;
    OWNER_UID = uid;
    localStorage.setItem("dukaanOwnerUid", uid);

    const clean = buildCloudLightweightCopy();
    const shop = clean.shop;
    const storeCode = encodeStoreCode(OWNER_PHONE);
    const today = getTodayKey();
    const fp = `${uid}|${shop.rev || 0}|${shop.name}|${shop.salesToday}|${shop.products.length}|${shop.customers.length}|${shop.onlineOrdersEnabled}|${shop.staffCodeDate}|${shop.staffCode}`;
    if (fp === lastSyncFingerprint) {
      setSyncDot("ok");
      return;
    }

    // 1. Private UID-Locked Store Document (strictly owner-only via Firestore Security Rules)
    await db.collection("stores").doc(uid).set({
      ownerUid: uid,
      ownerPhone: OWNER_PHONE,
      storeCode,
      shopName: shop.name,
      category: shop.category || "KIRANA",
      planName: shop.planName,
      maxStaffAllowed: shop.maxStaffAllowed || 1,
      activeStaffDevices: shop.activeStaffDevices || [],
      totalSalesToday: shop.salesToday || 0,
      usesSubcollections: !!shop.usesSubcollections,
      rev: shop.rev || 1,
      state: clean,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // 1B. Large-Store Sub-Collections Sync (scales smoothly past 5,000 items / 10,000 customers)
    if (appState.shop && appState.shop.usesSubcollections) {
      await syncLargeStoreSubcollections(uid, appState.shop);
    }

    // 2. Separate Zero-Leak Public Online Catalog + Minimal Counter Preview
    if (storeCode) {
      await db.collection("public_catalogs").doc(storeCode).set(
        buildPublicCatalogDoc(shop, uid, storeCode)
      );
      const safeLogo = (shop.logo && typeof shop.logo === "string" && shop.logo.length <= 32000) ? shop.logo : "";
      await db.collection("counter_previews").doc(storeCode).set({
        ownerUid: uid,
        storeCode,
        shopName: String(shop.name || "My Store"),
        logo: safeLogo,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    // 3. Sanitized Staff Workspace (synced whenever today's Staff Code is active)
    if (shop.staffCode && shop.staffCodeDate === today) {
      await db.collection("staff_workspaces").doc(uid).set(
        buildStaffWorkspaceDoc(shop, uid, storeCode)
      );
    }

    lastSyncFingerprint = fp;
    setSyncDot("ok");

    // 4. Merge any queued Staff bills or incoming Online Orders
    await pullPendingStaffBillsAndPublicOrders(uid, storeCode);
  } catch (e) { setSyncDot("off"); }
}

function exportStoreJsonBackup() {
  const shop = getShop();
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), version: 59, ownerPhone: OWNER_PHONE, state: appState }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(shop.name || "DukaanSathi").replace(/[^a-zA-Z0-9]+/g, "_")}_Backup_${getTodayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  playSuccessChord();
  speak("Store JSON backup downloaded.");
}

function triggerImportStoreJsonBackup() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can restore a backup.");
    return;
  }
  const inp = document.getElementById("jsonBackupFileInput");
  if (!inp) return;
  inp.value = "";
  inp.click();
}

function handleImportStoreJsonFile(ev) {
  const file = ev.target && ev.target.files ? ev.target.files[0] : null;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      const candidateState = parsed && parsed.state && parsed.state.shop
        ? parsed.state
        : (parsed && parsed.shop ? parsed : null);
      if (!candidateState || !candidateState.shop || !Array.isArray(candidateState.shop.products)) {
        playUndoTone();
        speak("Invalid backup file. Please choose a valid DukaanSathi JSON backup.");
        return;
      }
      const restoredName = candidateState.shop.name || "Restored Store";
      const prodCount = candidateState.shop.products.length;
      const custCount = Array.isArray(candidateState.shop.customers) ? candidateState.shop.customers.length : 0;

      const doRestore = () => {
        if (parsed.ownerPhone && String(parsed.ownerPhone).replace(/\D/g, "").length === 10) {
          OWNER_PHONE = String(parsed.ownerPhone).replace(/\D/g, "");
          localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
        }
        const tempCopy = JSON.parse(JSON.stringify(candidateState));
        tempCopy.shop.isRegistered = true;
        try {
          localStorage.setItem("dukaanSathiState", JSON.stringify({ hideProfit: !!tempCopy.hideProfit, shop: { ...tempCopy.shop, products: [] } }));
        } catch (e) {}
        appState = { ...loadAndMigrateState(), hideProfit: !!tempCopy.hideProfit };
        appState.shop = { ...appState.shop, ...tempCopy.shop, isRegistered: true };
        markAllProductMediaDirty();
        cart = [];
        clearCartDraft();
        saveState();
        renderAll();
        renderProfileModal();
        playSuccessChord();
        speak(`${restoredName} backup restored (${prodCount} items, ${custCount} customers).`);
      };

      const shop = getShop();
      const askConfirm = () => openAppConfirmModal({
        title: "Restore JSON Backup?",
        message: `Restore "${restoredName}" (${prodCount} items, ${custCount} customers)? Current store data on this device will be replaced.`,
        confirmText: "Restore",
        danger: true,
        onConfirm: doRestore
      });

      if (shop.appPin && shop.appPin.length === 4) {
        openOwnerPinVerifyModal("Verify Owner PIN", "Enter 4-Digit Owner PIN to restore JSON backup", askConfirm);
      } else {
        askConfirm();
      }
    } catch (err) {
      playUndoTone();
      speak("Could not read backup file. Please select a valid JSON file.");
    }
  };
  reader.readAsText(file);
}

async function linkAndRestorePhone() {
  const val = document.getElementById("ownerPhoneInput").value.replace(/\D/g, "");
  if (val.length < 10) { speak("10-digit mobile number daalein."); return; }
  OWNER_PHONE = val;
  localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
  renderProfileModal();
  if (!db || !auth) { speak("Mobile number saved locally."); return; }
  if (!isOwnerFirebaseAuthed()) {
    speak("Please log in with your password to sync with cloud.");
    return;
  }
  try {
    const uid = auth.currentUser.uid;
    const snap = await db.collection("stores").doc(uid).get();
    if (snap.exists && snap.data().state && (Number(snap.data().rev) || 0) > (Number(getShop().rev) || 0)) {
      const restoredObj = await loadLargeStoreSubcollections(uid, snap.data().state);
      localStorage.setItem("dukaanSathiState", JSON.stringify(restoredObj));
      appState = loadAndMigrateState();
      setSyncDot("ok");
      renderAll();
      renderProfileModal();
      speak("Latest store backup restored from cloud.");
    } else {
      lastSyncFingerprint = "";
      await syncToCloud();
      speak("Store backup synced securely to cloud.");
    }
  } catch (e) { setSyncDot("off"); }
}

/* ==================== 4. REUSABLE IN-APP CONFIRM MODAL + ZERO-PANIC WELCOME AUTH + UNIFIED PIN/STAFF LOCK ==================== */
function openAppConfirmModal(opts = {}) {
  const titleEl = document.getElementById("appConfirmTitle");
  const msgEl = document.getElementById("appConfirmMessage");
  const inpWrap = document.getElementById("appConfirmInputWrap");
  const inpEl = document.getElementById("appConfirmInput");
  const inlineBtn = document.getElementById("appConfirmInlineBtn");
  const okBtn = document.getElementById("appConfirmOkBtn");
  const cancelBtn = document.getElementById("appConfirmCancelBtn");
  const actsRow = document.getElementById("appConfirmActionsRow");
  const slideWrap = document.getElementById("appConfirmSlideWrap");
  const slideTrack = document.getElementById("appConfirmSlideTrack");

  if (titleEl) titleEl.innerText = opts.title || "Please Confirm";
  if (msgEl) msgEl.innerText = opts.message || "Are you sure you want to continue?";
  if (cancelBtn) cancelBtn.innerText = opts.cancelText || "Cancel";

  appConfirmCallback = typeof opts.onConfirm === "function" ? opts.onConfirm : null;

  if (opts.inputMode && inpWrap && inpEl) {
    const isNum = opts.inputType === "number";
    inpWrap.classList.remove("v51-hidden");
    inpWrap.style.display = "flex";
    inpWrap.classList.toggle("is-text-mode", !isNum);
    if (actsRow) actsRow.classList.add("v46-hidden");
    if (slideWrap) slideWrap.style.display = "none";
    inpEl.type = "text";
    inpEl.setAttribute("inputmode", isNum ? "decimal" : "text");
    inpEl.placeholder = opts.placeholder || "";
    inpEl.value = opts.defaultValue !== undefined ? String(opts.defaultValue) : "";
    inpEl.oninput = isNum ? () => sanitizeDecimalInput(inpEl) : null;
    inpEl.onkeydown = (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        runAppConfirmAction();
      }
    };
    if (inlineBtn) {
      inlineBtn.innerText = opts.confirmText || "Confirm";
    }
  } else if (opts.danger && slideWrap && slideTrack) {
    if (inpWrap) {
      inpWrap.classList.add("v51-hidden");
      inpWrap.style.display = "none";
      inpWrap.classList.remove("is-text-mode");
    }
    if (inpEl) {
      inpEl.value = "";
      inpEl.oninput = null;
      inpEl.onkeydown = null;
    }
    if (actsRow) actsRow.classList.add("v46-hidden");
    slideWrap.style.display = "block";
    const actionWord = (opts.confirmText || "Delete").trim();
    const slideText = opts.slideLabel || `Slide to ${actionWord} →`;
    bindLiquidSlideTrack(slideTrack, {
      danger: true,
      label: slideText,
      doneLabel: `✓ ${actionWord}...`,
      onConfirm: () => runAppConfirmAction()
    });
  } else {
    if (inpWrap) {
      inpWrap.classList.add("v51-hidden");
      inpWrap.style.display = "none";
      inpWrap.classList.remove("is-text-mode");
    }
    if (inpEl) {
      inpEl.value = "";
      inpEl.oninput = null;
      inpEl.onkeydown = null;
    }
    if (slideWrap) slideWrap.style.display = "none";
    if (actsRow) actsRow.classList.remove("v46-hidden");
    if (okBtn) configureAppConfirmOkButton(okBtn, opts);
  }

  openModal("appConfirmModal");

  if (opts.inputMode && inpEl) {
    setTimeout(() => {
      inpEl.focus();
      placeCaretAtEnd(inpEl);
    }, 140);
  }
}

function runAppConfirmAction() {
  const inpWrap = document.getElementById("appConfirmInputWrap");
  const inpEl = document.getElementById("appConfirmInput");
  const isInputOpen = !!(inpWrap && !inpWrap.classList.contains("v51-hidden") && inpWrap.style.display !== "none");
  const val = (isInputOpen && inpEl) ? inpEl.value : true;
  const cb = appConfirmCallback;
  appConfirmCallback = null;
  closeModal("appConfirmModal");
  if (cb) cb(val);
}

function setWelcomeInlineMsg(id, text, isOk = false) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!text) {
    el.style.display = "none";
    el.innerText = "";
    el.className = "welcome-inline-err";
    return;
  }
  el.style.display = "block";
  el.innerText = text;
  el.className = "welcome-inline-err" + (isOk ? " is-ok" : "");
}

let welcomeOpenedFromPinLock = false;
let onboardRecoveryMode = "EMAIL"; // "EMAIL" | "QUESTION"
let activeResetRecord = null;
let pendingCounterOwnerPhone = "";
let pendingCounterShopName = "";
let pendingCounterShopLogo = "";

function cleanStaffUrlParams() {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has("staff") || u.searchParams.has("counter") || u.searchParams.has("sn")) {
      u.searchParams.delete("staff");
      u.searchParams.delete("counter");
      u.searchParams.delete("sn");
      const nextUrl = u.pathname + (u.searchParams.toString() ? "?" + u.searchParams.toString() : "") + u.hash;
      window.history.replaceState({}, "", nextUrl);
    }
  } catch (e) {}
}

async function hashAuthSecret(raw) {
  const str = String(raw || "");
  if (!str) return "";
  try {
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== "undefined") {
      const data = new TextEncoder().encode("DS_V52_AUTH::" + str);
      const buf = await window.crypto.subtle.digest("SHA-256", data);
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
      return "sha256:" + hex;
    }
  } catch (e) {}
  // Deterministic pure-JS fallback hash (works on local IP / non-HTTPS testing)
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

function toggleAuthPasswordVis(inputId, btnEl) {
  tapHaptic();
  playUiTick();
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  if (btnEl) {
    btnEl.classList.toggle("is-visible", show);
    btnEl.innerHTML = show ? MINI_EYE_OFF_SVG : MINI_EYE_OPEN_SVG;
  }
}

function setOnboardRecoveryMode(mode, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  onboardRecoveryMode = mode === "QUESTION" ? "QUESTION" : "EMAIL";
  const emailBtn = document.getElementById("recModeEmailBtn");
  const qBtn = document.getElementById("recModeQuestionBtn");
  const emailWrap = document.getElementById("onboardRecEmailWrap");
  const qWrap = document.getElementById("onboardRecQuestionWrap");
  if (emailBtn) emailBtn.classList.toggle("active", onboardRecoveryMode === "EMAIL");
  if (qBtn) qBtn.classList.toggle("active", onboardRecoveryMode === "QUESTION");
  if (emailWrap) emailWrap.style.display = onboardRecoveryMode === "EMAIL" ? "flex" : "none";
  if (qWrap) qWrap.style.display = onboardRecoveryMode === "QUESTION" ? "flex" : "none";
  setWelcomeInlineMsg("onboardStep2Err", "");
}

function openWelcomeAuth(tab = "SIGNUP", allowClose = false) {
  const overlay = document.getElementById("welcomeAuthOverlay");
  const pinOv = document.getElementById("pinLockOverlay");
  welcomeOpenedFromPinLock = !!(pinOv && pinOv.style.display === "flex");
  if (pinOv) pinOv.style.display = "none";

  const canClose = !!(allowClose && (getShop().isRegistered || welcomeOpenedFromPinLock));
  const closeBtn = document.getElementById("welcomeAuthCloseBtn");
  if (closeBtn) closeBtn.style.display = canClose ? "inline-flex" : "none";

  // Reset signup, login & password recovery states cleanly
  prevOnboardStep(true);
  closeForgotPasswordBox(true);
  setOnboardRecoveryMode("EMAIL", true);

  ["onboardShopNameInput", "onboardPhoneInput", "onboardPassInput",
   "onboardRecoveryEmailInput", "onboardRecoveryAnswerInput",
   "loginPhoneInput", "loginPassInput",
   "resetPhoneInput", "resetRecoveryInput", "resetNewPassInput"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.value = "";
      if (id.includes("Pass")) el.type = "password";
    }
  });
  const qSel = document.getElementById("onboardRecoveryQuestionSelect");
  if (qSel) qSel.selectedIndex = 0;

  document.querySelectorAll("#welcomeAuthOverlay .welcome-pass-eye").forEach(b => {
    b.classList.remove("is-visible");
    b.innerHTML = MINI_EYE_OPEN_SVG;
  });

  setWelcomeInlineMsg("onboardStep1Err", "");
  setWelcomeInlineMsg("onboardStep2Err", "");
  setWelcomeInlineMsg("loginStatusHint", "");
  setWelcomeInlineMsg("resetPhoneHint", "");
  setWelcomeInlineMsg("resetStatusHint", "");

  selectedOnboardCategory = "KIRANA";
  selectBusinessCategory("KIRANA", true);
  const sampleChk = document.getElementById("onboardLoadSampleCheck");
  if (sampleChk) sampleChk.checked = false;

  if (overlay) overlay.style.display = "flex";
  clearBootShield();
  switchWelcomeAuthTab(tab, true);
  requestAnimationFrame(() => syncLiquidGlidingTabs(overlay));
}

function closeWelcomeAuth() {
  const canReturnToLock = welcomeOpenedFromPinLock && (getShop().isRegistered || !!pendingCounterOwnerPhone || !!pendingCounterShopName);
  if (!getShop().isRegistered && !canReturnToLock) return;
  const overlay = document.getElementById("welcomeAuthOverlay");
  if (overlay) overlay.style.display = "none";
  const shop = getShop();
  if (welcomeOpenedFromPinLock) {
    welcomeOpenedFromPinLock = false;
    if (pendingCounterOwnerPhone || pendingCounterShopName) {
      showPinOverlay(
        `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`,
        "STAFF",
        { name: pendingCounterShopName, logo: pendingCounterShopLogo }
      );
      return;
    }
    if (isStaffMode) {
      showPinOverlay("Enter 4-Digit Owner PIN to unlock Owner Mode", "OWNER");
      return;
    }
    if (localStorage.getItem("dukaanManualLocked") === "true" || (shop.appPin && shop.appPin.length === 4)) {
      showPinOverlay("Enter 4-Digit Owner PIN to unlock", "OWNER");
      return;
    }
  }
  if (localStorage.getItem("dukaanManualLocked") === "true" || (shop.appPin && shop.appPin.length === 4 && !isStaffMode)) {
    showPinOverlay("Enter 4-Digit Owner PIN to unlock", "OWNER");
  }
}

function switchWelcomeAuthTab(tab, silent = false) {
  if (!silent) playUiTick();
  welcomeAuthTab = tab === "LOGIN" ? "LOGIN" : "SIGNUP";

  if (welcomeAuthTab === "LOGIN") closeForgotPasswordBox(true);

  const tabs = [
    { key: "SIGNUP", btn: "authTabSignup", pane: "authPaneSignup" },
    { key: "LOGIN", btn: "authTabLogin", pane: "authPaneLogin" }
  ];
  tabs.forEach(t => {
    const b = document.getElementById(t.btn);
    const p = document.getElementById(t.pane);
    if (b) b.classList.toggle("active", t.key === welcomeAuthTab);
    if (p) p.style.display = t.key === welcomeAuthTab ? "flex" : "none";
  });

  setWelcomeInlineMsg("onboardStep1Err", "");
  setWelcomeInlineMsg("onboardStep2Err", "");
  setWelcomeInlineMsg("loginStatusHint", "");
  setWelcomeInlineMsg("resetPhoneHint", "");
  setWelcomeInlineMsg("resetStatusHint", "");
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("welcomeAuthOverlay")));
}

function nextOnboardStep() {
  tapHaptic();
  playUiTick();
  const nameRaw = (document.getElementById("onboardShopNameInput")?.value || "").trim();
  const phRaw = (document.getElementById("onboardPhoneInput")?.value || "").replace(/\D/g, "");
  const passRaw = (document.getElementById("onboardPassInput")?.value || "").trim();

  if (nameRaw.length < 2) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("onboardStep1Err", "Please enter your store name");
    document.getElementById("onboardShopNameInput")?.focus();
    return;
  }
  if (phRaw.length !== 10) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("onboardStep1Err", "Please enter a valid 10-digit mobile number");
    document.getElementById("onboardPhoneInput")?.focus();
    return;
  }
  if (passRaw.length < 4) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("onboardStep1Err", "Please create a password (minimum 4 characters)");
    document.getElementById("onboardPassInput")?.focus();
    return;
  }

  setWelcomeInlineMsg("onboardStep1Err", "");
  const cleanName = toHinglishText(nameRaw);
  document.getElementById("onboardShopNameInput").value = cleanName;
  document.getElementById("onboardPhoneInput").value = phRaw;

  const s1 = document.getElementById("authSignupStep1");
  const s2 = document.getElementById("authSignupStep2");
  const lbl = document.getElementById("authStepLabel");
  const d2 = document.getElementById("authStep2Dot");
  const sum = document.getElementById("onboardStep2Summary");

  if (s1) s1.style.display = "none";
  if (s2) s2.style.display = "flex";
  if (lbl) lbl.innerText = "Step 2 of 2";
  if (d2) d2.classList.add("active");
  if (sum) sum.innerText = `${cleanName} • ${phRaw}`;
}

function prevOnboardStep(silent = false) {
  if (!silent) playUiTick();
  const s1 = document.getElementById("authSignupStep1");
  const s2 = document.getElementById("authSignupStep2");
  const lbl = document.getElementById("authStepLabel");
  const d2 = document.getElementById("authStep2Dot");
  if (s1) s1.style.display = "flex";
  if (s2) s2.style.display = "none";
  if (lbl) lbl.innerText = "Step 1 of 2";
  if (d2) d2.classList.remove("active");
  setWelcomeInlineMsg("onboardStep2Err", "");
}

function selectBusinessCategory(catKey, silent = false) {
  if (!silent) playUiTick();
  selectedOnboardCategory = catKey;
  document.querySelectorAll("#businessCategoryGrid .cat-choice-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-cat") === catKey);
  });
}

async function completeStoreOnboarding() {
  const ph = (document.getElementById("onboardPhoneInput")?.value || "").replace(/\D/g, "");
  const name = toHinglishText((document.getElementById("onboardShopNameInput")?.value || "").trim());
  const passRaw = (document.getElementById("onboardPassInput")?.value || "").trim();
  const loadSample = !!document.getElementById("onboardLoadSampleCheck")?.checked;

  if (ph.length !== 10 || !name || passRaw.length < 4) {
    prevOnboardStep(true);
    setWelcomeInlineMsg("onboardStep1Err", "Store name, 10-digit mobile and password (4+ chars) are required");
    return;
  }

  // Compulsory Recovery Validation: Email ID OR Security Question + Answer
  let recType = onboardRecoveryMode === "QUESTION" ? "QUESTION" : "EMAIL";
  let recQuestion = "";
  let recSecretNormalized = "";

  if (recType === "EMAIL") {
    const emailRaw = (document.getElementById("onboardRecoveryEmailInput")?.value || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailRaw)) {
      playErrorThump();
      errorHaptic();
      setWelcomeInlineMsg("onboardStep2Err", "Please enter a valid recovery Email ID (or switch to Security Question)");
      document.getElementById("onboardRecoveryEmailInput")?.focus();
      return;
    }
    recSecretNormalized = emailRaw;
  } else {
    recQuestion = (document.getElementById("onboardRecoveryQuestionSelect")?.value || "").trim();
    const ansRaw = (document.getElementById("onboardRecoveryAnswerInput")?.value || "").trim().toLowerCase();
    if (!recQuestion || ansRaw.length < 1) {
      playErrorThump();
      errorHaptic();
      setWelcomeInlineMsg("onboardStep2Err", "Please enter your answer for the selected security question");
      document.getElementById("onboardRecoveryAnswerInput")?.focus();
      return;
    }
    recSecretNormalized = ansRaw;
  }

  setWelcomeInlineMsg("onboardStep2Err", "");
  const passHash = await hashAuthSecret(passRaw);
  const recHash = await hashAuthSecret(recSecretNormalized);

  // Phase 2: Create real Firebase Auth account (UID-protected private Firestore rules)
  let createdUid = "";
  if (auth && navigator.onLine) {
    setWelcomeInlineMsg("onboardStep2Err", "Creating secure store account...", true);
    try {
      const synthEmail = getSyntheticStoreEmail(ph);
      const fbPass = await deriveFirebaseAuthPassword(passRaw, ph);
      const cred = await auth.createUserWithEmailAndPassword(synthEmail, fbPass);
      createdUid = cred && cred.user ? cred.user.uid : "";
      if (createdUid) {
        OWNER_UID = createdUid;
        localStorage.setItem("dukaanOwnerUid", createdUid);
      }
      setWelcomeInlineMsg("onboardStep2Err", "");
    } catch (err) {
      const code = err && err.code ? err.code : "";
      if (code === "auth/email-already-in-use") {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("onboardStep2Err", "This mobile number already has a store • Please use the Login tab");
        return;
      }
      if (code === "auth/network-request-failed") {
        setWelcomeInlineMsg("onboardStep2Err", "");
      } else {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("onboardStep2Err", "Could not create cloud account • Check Firebase Auth settings");
        return;
      }
    }
  }

  const preset = BUSINESS_CATEGORY_PRESETS[selectedOnboardCategory] || BUSINESS_CATEGORY_PRESETS.KIRANA;
  OWNER_PHONE = ph;
  STAFF_OWNER_UID = "";
  localStorage.removeItem("dukaanStaffOwnerUid");
  isStaffMode = false;
  welcomeOpenedFromPinLock = false;
  pendingCounterOwnerPhone = "";
  pendingCounterShopName = "";
  pendingCounterShopLogo = "";
  parentModalStack = [];
  localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
  localStorage.setItem("dukaanIsStaffMode", "false");
  localStorage.removeItem("dukaanStaffSessionDate");
  localStorage.removeItem("dukaanManualLocked");
  cleanStaffUrlParams();

  const fresh = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
  fresh.shop.isRegistered = true;
  fresh.shop.name = name;
  fresh.shop.category = selectedOnboardCategory;
  fresh.shop.city = "";
  fresh.shop.appPin = "";
  fresh.shop.passwordHash = passHash;
  fresh.shop.recoveryType = recType;
  fresh.shop.recoveryQuestion = recQuestion;
  fresh.shop.recoveryAnswerHash = recHash;
  fresh.shop.upiId = "";
  fresh.shop.defaultGstRate = preset.defaultGst;
  fresh.shop.planTier = "TRIAL";
  fresh.shop.planName = "Free trial active";
  fresh.shop.daysLeft = 14;
  {
    const expD = new Date();
    expD.setDate(expD.getDate() + 14);
    fresh.shop.planExpiresAt = expD.toISOString().slice(0, 10);
  }
  fresh.shop.demoCleared = !loadSample;
  fresh.shop.maxStaffAllowed = 1;
  fresh.shop.activeStaffDevices = [];
  fresh.shop.products = loadSample ? JSON.parse(JSON.stringify(preset.items)) : [];
  fresh.shop.billsToday = [];
  fresh.shop.customers = [];
  fresh.shop.suppliers = [];
  fresh.shop.sevenDaySales = [];
  fresh.shop.billSerial = 1;
  fresh.shop.gstSerial = 1;
  fresh.shop.salesToday = 0;
  fresh.shop.profitToday = 0;
  fresh.shop.cashToday = 0;
  fresh.shop.onlineToday = 0;
  fresh.shop.udhaarToday = 0;

  appState = fresh;
  markAllProductMediaDirty();
  cart = [];
  cartDiscount = 0;
  cartChargeValues = {};
  clearCartDraft();
  lastSyncFingerprint = "";
  saveState();

  const overlay = document.getElementById("welcomeAuthOverlay");
  if (overlay) overlay.style.display = "none";

  switchBottomTab("shop");
  renderAll();
  playSuccessChord();
  speak(`${name} is ready! Your 14-day free trial has started.`);
}

async function fetchStoredStateForPhone(ph) {
  // Security Phase 2: Cloud private store is ONLY readable via authenticated stores/{uid} (never by unauthenticated phone lookup!)
  if (db && isOwnerFirebaseAuthed() && navigator.onLine && OWNER_PHONE === ph) {
    try {
      const snap = await db.collection("stores").doc(auth.currentUser.uid).get();
      if (snap.exists && snap.data().state) {
        return { source: "cloud", rawJson: JSON.stringify(snap.data().state), stateObj: snap.data().state };
      }
    } catch (e) {}
  }
  // 2. Active same-device store
  if (OWNER_PHONE && ph === OWNER_PHONE && getShop().isRegistered) {
    return { source: "active", rawJson: JSON.stringify(appState), stateObj: appState };
  }
  // 3. Local device per-phone snapshot (saved automatically on Logout)
  try {
    const cachedRaw = localStorage.getItem("dukaanStoreCache_" + ph);
    if (cachedRaw) {
      return { source: "local", rawJson: cachedRaw, stateObj: JSON.parse(cachedRaw) };
    }
  } catch (e) {}
  return null;
}

async function handleLoginPrimaryAction() {
  const ph = (document.getElementById("loginPhoneInput")?.value || "").replace(/\D/g, "");
  const passRaw = (document.getElementById("loginPassInput")?.value || "").trim();

  if (ph.length !== 10) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("loginStatusHint", "Enter your registered 10-digit mobile number");
    document.getElementById("loginPhoneInput")?.focus();
    return;
  }
  if (passRaw.length < 4) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("loginStatusHint", "Enter your store password (minimum 4 characters)");
    document.getElementById("loginPassInput")?.focus();
    return;
  }

  setWelcomeInlineMsg("loginStatusHint", "Signing in securely...", true);
  const enteredHash = await hashAuthSecret(passRaw);
  let found = null;
  let upgradedLegacyPassword = false;

  // 1. Primary Cloud Path: Real Firebase Authentication -> UID-locked stores/{uid}
  if (auth && db && navigator.onLine) {
    const synthEmail = getSyntheticStoreEmail(ph);
    const fbPass = await deriveFirebaseAuthPassword(passRaw, ph);
    try {
      const cred = await auth.signInWithEmailAndPassword(synthEmail, fbPass);
      const uid = cred && cred.user ? cred.user.uid : "";
      if (uid) {
        OWNER_UID = uid;
        localStorage.setItem("dukaanOwnerUid", uid);
        const snap = await db.collection("stores").doc(uid).get();
        if (snap.exists && snap.data().state) {
          const loadedState = await loadLargeStoreSubcollections(uid, snap.data().state);
          found = { source: "cloud", rawJson: JSON.stringify(loadedState), stateObj: loadedState };
        }
      }
    } catch (err) {
      const code = err && err.code ? err.code : "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") {
        // Also check if this device has a local pre-v55 store that hasn't migrated to Firebase Auth yet
        const localHit = await fetchStoredStateForPhone(ph);
        if (localHit && localHit.stateObj) {
          const ls = localHit.stateObj.shop || {};
          if (!ls.passwordHash || ls.passwordHash === enteredHash) {
            try {
              const migCred = await auth.createUserWithEmailAndPassword(synthEmail, fbPass);
              if (migCred && migCred.user) {
                OWNER_UID = migCred.user.uid;
                localStorage.setItem("dukaanOwnerUid", OWNER_UID);
              }
              found = localHit;
              if (!ls.passwordHash) upgradedLegacyPassword = true;
            } catch (e2) {
              // Account already exists in Firebase Auth with a different password -> reject!
              playErrorThump();
              errorHaptic();
              setWelcomeInlineMsg("loginStatusHint", "Incorrect password — try again or tap Forgot Password");
              document.getElementById("loginPassInput")?.focus();
              return;
            }
          } else {
            playErrorThump();
            errorHaptic();
            setWelcomeInlineMsg("loginStatusHint", "Incorrect password — try again or tap Forgot Password");
            document.getElementById("loginPassInput")?.focus();
            return;
          }
        } else {
          playErrorThump();
          errorHaptic();
          setWelcomeInlineMsg("loginStatusHint", "Incorrect mobile number or password — try again or tap Forgot Password");
          document.getElementById("loginPassInput")?.focus();
          return;
        }
      } else if (code === "auth/user-not-found") {
        // Auto-migrate local pre-v55 device store into Firebase Auth if password verifies locally
        const localHit = await fetchStoredStateForPhone(ph);
        if (localHit && localHit.stateObj) {
          const ls = localHit.stateObj.shop || {};
          if (!ls.passwordHash || ls.passwordHash === enteredHash) {
            try {
              const migCred = await auth.createUserWithEmailAndPassword(synthEmail, fbPass);
              if (migCred && migCred.user) {
                OWNER_UID = migCred.user.uid;
                localStorage.setItem("dukaanOwnerUid", OWNER_UID);
              }
            } catch (e2) {}
            found = localHit;
            if (!ls.passwordHash) upgradedLegacyPassword = true;
          } else {
            playErrorThump();
            errorHaptic();
            setWelcomeInlineMsg("loginStatusHint", "Incorrect password — try again or tap Forgot Password");
            document.getElementById("loginPassInput")?.focus();
            return;
          }
        } else {
          playErrorThump();
          errorHaptic();
          setWelcomeInlineMsg("loginStatusHint", "No store found on this number • Use New Store tab");
          return;
        }
      } else if (code === "auth/too-many-requests") {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("loginStatusHint", "Too many failed attempts • Please wait a minute and try again");
        return;
      }
    }
  }

  // 2. Offline / Local-Only Fallback (when Firebase is not configured or device is offline)
  if (!found) {
    found = await fetchStoredStateForPhone(ph);
    if (!found || !found.stateObj) {
      playErrorThump();
      errorHaptic();
      setWelcomeInlineMsg("loginStatusHint", "No saved store found on this number • Use New Store tab");
      return;
    }
    const targetShop = found.stateObj.shop || (Array.isArray(found.stateObj.shops) && found.stateObj.shops[0]) || {};
    const storedHash = targetShop.passwordHash || "";
    if (storedHash) {
      if (enteredHash !== storedHash) {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("loginStatusHint", "Incorrect password — try again or tap Forgot Password");
        document.getElementById("loginPassInput")?.focus();
        return;
      }
    } else {
      upgradedLegacyPassword = true;
    }
  }

  OWNER_PHONE = ph;
  isStaffMode = false;
  STAFF_OWNER_UID = "";
  welcomeOpenedFromPinLock = false;
  pendingCounterOwnerPhone = "";
  pendingCounterShopName = "";
  pendingCounterShopLogo = "";
  localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
  localStorage.setItem("dukaanIsStaffMode", "false");
  localStorage.removeItem("dukaanStaffOwnerUid");
  localStorage.removeItem("dukaanStaffSessionDate");
  localStorage.removeItem("dukaanManualLocked");
  cleanStaffUrlParams();

  if (found.source !== "active") {
    localStorage.setItem("dukaanSathiState", found.rawJson);
    appState = loadAndMigrateState();
  }
  appState.shop.isRegistered = true;
  appState.shop.passwordHash = enteredHash;
  cart = [];
  cartDiscount = 0;
  cartChargeValues = {};
  clearCartDraft();
  lastSyncFingerprint = "";
  saveState();

  document.getElementById("welcomeAuthOverlay").style.display = "none";
  renderAll();
  await hydrateMediaFromIdb();
  playSuccessChord();
  speak(
    upgradedLegacyPassword
      ? `Password saved and logged into ${getShop().name}.`
      : (found.source === "cloud" ? `Logged into ${getShop().name}.` : `Welcome back to ${getShop().name}.`)
  );
}

function showResetStep(step) {
  const sPhone = document.getElementById("resetStepPhone");
  const sVerify = document.getElementById("resetStepVerify");
  const backTxt = document.getElementById("resetBackBtnText");
  const badge = document.getElementById("resetStoreMetaBadge");
  if (sPhone) sPhone.style.display = step === "VERIFY" ? "none" : "flex";
  if (sVerify) sVerify.style.display = step === "VERIFY" ? "flex" : "none";
  if (backTxt) backTxt.innerText = step === "VERIFY" ? "Change Number" : "Back to Login";
  if (badge && step !== "VERIFY") badge.innerText = "Reset Password";
  setWelcomeInlineMsg("resetPhoneHint", "");
  setWelcomeInlineMsg("resetStatusHint", "");
}

function onResetBackTap() {
  tapHaptic();
  playUiTick();
  const sVerify = document.getElementById("resetStepVerify");
  if (sVerify && sVerify.style.display !== "none") {
    activeResetRecord = null;
    showResetStep("PHONE");
    document.getElementById("resetPhoneInput")?.focus();
  } else {
    closeForgotPasswordBox(true);
  }
}

function openForgotPasswordBox() {
  tapHaptic();
  playUiTick();
  activeResetRecord = null;
  const norm = document.getElementById("loginNormalBox");
  const rst = document.getElementById("loginResetBox");
  if (norm) norm.style.display = "none";
  if (rst) rst.style.display = "flex";
  showResetStep("PHONE");
  const curPh = (document.getElementById("loginPhoneInput")?.value || "").replace(/\D/g, "");
  const rPh = document.getElementById("resetPhoneInput");
  if (rPh && curPh) rPh.value = curPh;
  const rRec = document.getElementById("resetRecoveryInput");
  const rNew = document.getElementById("resetNewPassInput");
  if (rRec) rRec.value = "";
  if (rNew) rNew.value = "";
  setTimeout(() => rPh?.focus(), 80);
}

function closeForgotPasswordBox(silent = false) {
  if (!silent) playUiTick();
  activeResetRecord = null;
  const norm = document.getElementById("loginNormalBox");
  const rst = document.getElementById("loginResetBox");
  if (norm) norm.style.display = "flex";
  if (rst) rst.style.display = "none";
  showResetStep("PHONE");
}

let isPasswordResetBusy = false;

function renderPasswordResetVerifyStep(ph, targetShop) {
  showResetStep("VERIFY");

  const badge = document.getElementById("resetStoreMetaBadge");
  if (badge) badge.innerText = `${targetShop.name || "Store"} • ${ph}`;

  const qBox = document.getElementById("resetQuestionDisplay");
  const lbl = document.getElementById("resetRecoveryPromptLabel");
  const inp = document.getElementById("resetRecoveryInput");
  const newPassInp = document.getElementById("resetNewPassInput");
  if (inp) inp.value = "";
  if (newPassInp) newPassInp.value = "";

  const rType = targetShop.recoveryType || "";
  if (rType === "EMAIL") {
    if (qBox) { qBox.style.display = "none"; qBox.innerText = ""; }
    if (lbl) lbl.innerText = "Registered Recovery Email ID";
    if (inp) { inp.type = "email"; inp.placeholder = "Enter your saved email ID"; }
  } else if (rType === "QUESTION" && targetShop.recoveryQuestion) {
    if (qBox) { qBox.style.display = "block"; qBox.innerText = `Question: ${targetShop.recoveryQuestion}`; }
    if (lbl) lbl.innerText = "Your Security Answer";
    if (inp) { inp.type = "text"; inp.placeholder = "Enter your saved answer"; }
  } else {
    // Legacy v52 Recovery Word fallback
    if (qBox) { qBox.style.display = "none"; qBox.innerText = ""; }
    if (lbl) lbl.innerText = "Your Recovery Word";
    if (inp) { inp.type = "text"; inp.placeholder = "Enter the recovery word you saved"; }
  }

  playUiTick();
  setTimeout(() => inp?.focus(), 80);
}

async function findAccountForPasswordReset() {
  if (isPasswordResetBusy) return;
  tapHaptic();
  const ph = (document.getElementById("resetPhoneInput")?.value || "").replace(/\D/g, "");
  if (ph.length !== 10) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("resetPhoneHint", "Enter your registered 10-digit mobile number");
    document.getElementById("resetPhoneInput")?.focus();
    return;
  }

  isPasswordResetBusy = true;
  setWelcomeInlineMsg("resetPhoneHint", "Checking store recovery securely...", true);

  try {
    // 1. Primary Cloud Path: Server-Side Cloud Function (works logged-out on ANY new phone — zero private data leaked!)
    if (cloudFn && navigator.onLine) {
      try {
        const lookupCall = cloudFn.httpsCallable("lookupPasswordRecovery");
        const res = await lookupCall({ phone: ph });
        const d = (res && res.data) || {};
        if (d.found) {
          const serverShop = {
            name: d.storeName || "My Store",
            recoveryType: d.recoveryType || "EMAIL",
            recoveryQuestion: d.recoveryQuestion || ""
          };
          activeResetRecord = { ph, mode: "cloud", found: null, targetShop: serverShop };
          renderPasswordResetVerifyStep(ph, serverShop);
          return;
        }
      } catch (err) {
        const code = String((err && err.code) || "");
        const msg = (err && err.message) ? String(err.message) : "";
        if (code.includes("resource-exhausted") || code.includes("failed-precondition") || code.includes("invalid-argument")) {
          playErrorThump();
          errorHaptic();
          setWelcomeInlineMsg("resetPhoneHint", msg || "Recovery is currently unavailable for this number");
          return;
        }
        // If not-found on cloud or function not yet deployed, fall through cleanly to check local same-device cache
        if (code.includes("not-found")) {
          const localOnly = await fetchStoredStateForPhone(ph);
          if (!localOnly || !localOnly.stateObj) {
            playErrorThump();
            errorHaptic();
            setWelcomeInlineMsg("resetPhoneHint", msg || "No store found on this mobile number");
            return;
          }
        }
      }
    }

    // 2. Offline / Local-Only Fallback (same device without cloud functions deployed)
    const found = await fetchStoredStateForPhone(ph);
    if (!found || !found.stateObj) {
      playErrorThump();
      errorHaptic();
      setWelcomeInlineMsg("resetPhoneHint", "No store found on this mobile number");
      return;
    }

    const targetShop = found.stateObj.shop || (Array.isArray(found.stateObj.shops) && found.stateObj.shops[0]) || {};
    if (!targetShop.recoveryAnswerHash) {
      playErrorThump();
      errorHaptic();
      setWelcomeInlineMsg("resetPhoneHint", "No recovery Email or Question saved for this store • Tap Need Help below");
      return;
    }

    activeResetRecord = { ph, mode: "local", found, targetShop };
    renderPasswordResetVerifyStep(ph, targetShop);
  } finally {
    isPasswordResetBusy = false;
  }
}

async function submitPasswordReset() {
  if (isPasswordResetBusy) return;
  if (!activeResetRecord) {
    showResetStep("PHONE");
    return;
  }
  const { ph, mode, found, targetShop } = activeResetRecord;
  const recRaw = (document.getElementById("resetRecoveryInput")?.value || "").trim().toLowerCase();
  const newPass = (document.getElementById("resetNewPassInput")?.value || "").trim();

  if (!recRaw) {
    playErrorThump();
    errorHaptic();
    const promptMsg = targetShop.recoveryType === "EMAIL"
      ? "Enter your registered recovery Email ID"
      : "Enter your saved security answer";
    setWelcomeInlineMsg("resetStatusHint", promptMsg);
    document.getElementById("resetRecoveryInput")?.focus();
    return;
  }
  if (newPass.length < 4 || newPass.length > 64) {
    playErrorThump();
    errorHaptic();
    setWelcomeInlineMsg("resetStatusHint", "New password must be between 4 and 64 characters");
    document.getElementById("resetNewPassInput")?.focus();
    return;
  }

  isPasswordResetBusy = true;
  try {
    // 1. Primary Cloud Path: Server-side hash verification + Admin Auth password update + token revocation
    if (mode === "cloud" && cloudFn) {
      if (!navigator.onLine) {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("resetStatusHint", "Internet connection required to reset cloud store password");
        return;
      }
      setWelcomeInlineMsg("resetStatusHint", "Verifying & updating password securely...", true);
      try {
        const resetCall = cloudFn.httpsCallable("resetStorePassword");
        await resetCall({ phone: ph, recoveryAnswer: recRaw, newPassword: newPass });

        // Also update local same-device cache if present for seamless instant login
        const newPassHash = await hashAuthSecret(newPass);
        if (OWNER_PHONE === ph && getShop().isRegistered) {
          appState.shop.passwordHash = newPassHash;
          saveState();
        }
        try {
          const cachedRaw = localStorage.getItem("dukaanStoreCache_" + ph);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && parsed.shop) {
              parsed.shop.passwordHash = newPassHash;
              localStorage.setItem("dukaanStoreCache_" + ph, JSON.stringify(parsed));
            }
          }
        } catch (e) {}

        playSuccessChord();
        closeForgotPasswordBox(true);
        const lPh = document.getElementById("loginPhoneInput");
        const lPass = document.getElementById("loginPassInput");
        if (lPh) lPh.value = ph;
        if (lPass) lPass.value = newPass;
        setWelcomeInlineMsg("loginStatusHint", "Password updated securely! Tap Login to continue.", true);
        return;
      } catch (err) {
        playErrorThump();
        errorHaptic();
        const msg = (err && err.message) ? String(err.message) : "Could not verify recovery details. Please try again.";
        setWelcomeInlineMsg("resetStatusHint", msg);
        document.getElementById("resetRecoveryInput")?.focus();
        return;
      }
    }

    // 2. Local / Offline Fallback Path
    const recHash = await hashAuthSecret(recRaw);
    if (recHash !== targetShop.recoveryAnswerHash) {
      playErrorThump();
      errorHaptic();
      const mismatchMsg = targetShop.recoveryType === "EMAIL"
        ? "Email ID did not match our records"
        : "Security answer did not match • Check spelling";
      setWelcomeInlineMsg("resetStatusHint", mismatchMsg);
      document.getElementById("resetRecoveryInput")?.focus();
      return;
    }

    const newPassHash = await hashAuthSecret(newPass);
    targetShop.passwordHash = newPassHash;
    if (found && found.source === "active") {
      appState.shop.passwordHash = newPassHash;
      if (auth && isOwnerFirebaseAuthed() && OWNER_PHONE === ph) {
        try {
          const fbPass = await deriveFirebaseAuthPassword(newPass, ph);
          await auth.currentUser.updatePassword(fbPass);
        } catch (e) {}
      }
      saveState();
    } else if (found && found.stateObj) {
      try {
        localStorage.setItem("dukaanStoreCache_" + ph, JSON.stringify(found.stateObj));
      } catch (e) {}
      if (auth && isOwnerFirebaseAuthed() && OWNER_PHONE === ph) {
        try {
          const fbPass = await deriveFirebaseAuthPassword(newPass, ph);
          await auth.currentUser.updatePassword(fbPass);
          if (db && navigator.onLine) {
            await db.collection("stores").doc(auth.currentUser.uid).set({ state: found.stateObj }, { merge: true });
          }
        } catch (e) {}
      }
    }

    playSuccessChord();
    closeForgotPasswordBox(true);
    const lPh = document.getElementById("loginPhoneInput");
    const lPass = document.getElementById("loginPassInput");
    if (lPh) lPh.value = ph;
    if (lPass) lPass.value = newPass;
    setWelcomeInlineMsg("loginStatusHint", "Password updated! Tap Login to continue.", true);
  } finally {
    isPasswordResetBusy = false;
  }
}

function openPasswordSupportWhatsApp() {
  tapHaptic();
  playUiTick();
  const ph = (document.getElementById("resetPhoneInput")?.value || document.getElementById("loginPhoneInput")?.value || "").replace(/\D/g, "");
  const msg = `Hello DukaanSathi Support, I need help resetting my store password.${ph ? " Registered mobile: " + ph : ""}`;
  safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(msg)}`);
}

function clearBootShield() {
  document.documentElement.classList.remove("v51-boot-shield", "v51-boot-lock", "v51-boot-auth", "v51-boot-lunar");
}

async function openStaffCounterFromLink(counterParam, snParam = "", isLegacyStaffParam = false) {
  // Security: NEVER auto-login from URL! Always require 6-digit Staff Code or 4-digit Owner PIN on Lock Screen.
  if (isLegacyStaffParam) {
    cleanStaffUrlParams();
  }
  localStorage.setItem("dukaanManualLocked", "true");

  const resolvedPhone = decodeStoreCode(counterParam);
  pendingCounterOwnerPhone = resolvedPhone || "";
  pendingCounterShopName = (snParam || "").trim();
  pendingCounterShopLogo = "";

  const shop = getShop();
  let previewName = pendingCounterShopName || (shop.isRegistered ? shop.name : "Staff Counter");
  let previewLogo = (shop.isRegistered && (!resolvedPhone || OWNER_PHONE === resolvedPhone)) ? (shop.logo || "") : "";

  // Check local same-device cache for instant logo/name
  if (resolvedPhone && resolvedPhone !== OWNER_PHONE) {
    try {
      const cachedRaw = localStorage.getItem("dukaanStoreCache_" + resolvedPhone);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        const cs = parsed && (parsed.shop || (Array.isArray(parsed.shops) && parsed.shops[0]));
        if (cs) {
          if (cs.name) previewName = cs.name;
          if (cs.logo) previewLogo = cs.logo;
        }
      }
    } catch (e) {}
  }

  pendingCounterShopName = previewName;
  pendingCounterShopLogo = previewLogo;

  showPinOverlay(
    `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`,
    "STAFF",
    { name: previewName, logo: previewLogo }
  );

  // Quietly fetch ONLY safe store name & logo from counter_previews/{storeCode} (ZERO private data exposed!)
  const sc = resolvedPhone ? encodeStoreCode(resolvedPhone) : "";
  if (sc && db && navigator.onLine) {
    try {
      const snap = await db.collection("counter_previews").doc(sc).get();
      if (snap.exists) {
        const d = snap.data() || {};
        const cName = d.shopName || previewName;
        const cLogo = d.logo || previewLogo;
        pendingCounterShopName = cName;
        pendingCounterShopLogo = cLogo;
        const pinOv = document.getElementById("pinLockOverlay");
        if (pinOv && pinOv.style.display === "flex") {
          document.getElementById("pinLockLogo").innerHTML = renderStoreLogoHtml({ name: cName, logo: cLogo });
          document.getElementById("pinLockShopName").innerText = cName;
        }
      }
    } catch (e) {}
  }
}

function checkPinLockOnBoot() {
  const shop = getShop();
  const today = getTodayKey();
  const staffSessionDate = localStorage.getItem("dukaanStaffSessionDate") || "";
  const isManualLocked = localStorage.getItem("dukaanManualLocked") === "true";

  if (!shop.isRegistered && !isStaffMode) {
    localStorage.removeItem("dukaanManualLocked");
    openWelcomeAuth("SIGNUP", false);
    clearBootShield();
    return;
  }

  if (isStaffMode && staffSessionDate !== today) {
    isStaffMode = false;
    localStorage.setItem("dukaanIsStaffMode", "false");
    localStorage.setItem("dukaanManualLocked", "true");
    showPinOverlay("Yesterday's staff session expired — enter today's 6-digit code", "STAFF");
    clearBootShield();
    return;
  }

  if (isManualLocked) {
    const startMode = (shop.appPin && shop.appPin.length === 4) ? "OWNER" : (isStaffMode ? "OWNER" : "STAFF");
    const subMsg = startMode === "OWNER"
      ? (isStaffMode ? "Enter 4-Digit Owner PIN or switch to Staff Code" : "Counter Locked • Owner (4-PIN) or Staff (6-Code)")
      : `Enter today's (${formatDateDDMMYYYY(today)}) 6-digit staff code`;
    showPinOverlay(subMsg, startMode);
    clearBootShield();
    return;
  }

  if (!isStaffMode && shop.appPin && shop.appPin.length === 4) {
    showPinOverlay("Enter 4-Digit Owner PIN to unlock", "OWNER");
    clearBootShield();
    return;
  }

  clearBootShield();
}

function setPinLockMode(mode) {
  playUiTick();
  pinLockMode = mode === "STAFF" ? "STAFF" : "OWNER";
  pinBuffer = "";
  const ownerBtn = document.getElementById("lockModeOwnerBtn");
  const staffBtn = document.getElementById("lockModeStaffBtn");
  if (ownerBtn) ownerBtn.classList.toggle("active", pinLockMode === "OWNER");
  if (staffBtn) staffBtn.classList.toggle("active", pinLockMode === "STAFF");

  const dotsWrap = document.getElementById("pinDotsDisplay");
  if (dotsWrap) {
    const count = pinLockMode === "STAFF" ? 6 : 4;
    dotsWrap.className = "pin-dots-row" + (count === 6 ? " six-dots" : "");
    dotsWrap.innerHTML = "<span></span>".repeat(count);
  }

  const sub = document.getElementById("pinLockSubtitle");
  if (sub) {
    sub.innerText = pinLockMode === "STAFF"
      ? `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`
      : "Enter Owner 4-Digit PIN";
  }
  syncLiquidGlidingTabs();
}

function showPinOverlay(subtitle = "Enter 4-Digit Owner PIN to unlock", mode = "OWNER", brandOverride = null) {
  const shop = getShop();
  const displayShop = {
    name: (brandOverride && brandOverride.name) ? brandOverride.name : (pendingCounterShopName || shop.name),
    logo: (brandOverride && brandOverride.logo !== undefined) ? brandOverride.logo : (pendingCounterShopLogo || shop.logo)
  };
  document.getElementById("pinLockLogo").innerHTML = renderStoreLogoHtml(displayShop);
  document.getElementById("pinLockShopName").innerText = displayShop.name;
  document.getElementById("pinLockOverlay").style.display = "flex";
  clearBootShield();
  setPinLockMode(mode);
  if (subtitle) document.getElementById("pinLockSubtitle").innerText = subtitle;
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("pinLockOverlay")));
}

function lockAppFromHeader() {
  tapHaptic(10);
  cleanStaffUrlParams();
  if (isStaffMode) {
    localStorage.setItem("dukaanManualLocked", "true");
    playLockLatchSound(true);
    showPinOverlay("Enter 4-Digit Owner PIN to unlock Owner Mode", "OWNER");
    return;
  }
  const shop = getShop();
  if (shop.appPin && shop.appPin.length === 4) {
    localStorage.setItem("dukaanManualLocked", "true");
    playLockLatchSound(true);
    showPinOverlay("Counter Locked • Owner (4-PIN) or Staff (6-Code)", "OWNER");
    return;
  }
  playUiTick();
  openProfileModal("SETTINGS");
  isUpiPinEditorOpen = true;
  renderProfileModal();
  setTimeout(() => {
    const pinInp = document.getElementById("profilePinInput");
    if (pinInp) {
      pinInp.scrollIntoView({ behavior: "smooth", block: "center" });
      pinInp.focus();
    }
  }, 160);
  speak("Set a 4-digit PIN first to lock the app.");
}

function lockAppPinNow() {
  const shop = getShop();
  if (!shop.appPin || shop.appPin.length !== 4) {
    isUpiPinEditorOpen = true;
    renderProfileModal();
    switchProfileTab("SETTINGS", true);
    setTimeout(() => document.getElementById("profilePinInput")?.focus(), 100);
    speak("Please set a 4-digit PIN first.");
    return;
  }
  cleanStaffUrlParams();
  localStorage.setItem("dukaanManualLocked", "true");
  parentModalStack = [];
  closeModal("profileModal");
  showPinOverlay("Counter Locked • Owner (4-PIN) or Staff (6-Code)", "OWNER");
}

let pinFailedAttempts = 0;
let pinLockoutUntil = 0;

function checkPinCooldown(subElId) {
  const now = Date.now();
  if (now < pinLockoutUntil) {
    const secs = Math.ceil((pinLockoutUntil - now) / 1000);
    playUndoTone();
    const el = document.getElementById(subElId);
    if (el) el.innerText = `Too many wrong attempts • Wait ${secs}s`;
    return true;
  }
  return false;
}

function triggerPinDotsShake(dotsId) {
  const row = document.getElementById(dotsId);
  if (!row) return;
  row.classList.remove("is-shake");
  void row.offsetWidth;
  row.classList.add("is-shake");
  setTimeout(() => row.classList.remove("is-shake"), 360);
}

function recordPinFailure(subElId, baseMsg) {
  pinFailedAttempts++;
  playErrorThump();
  errorHaptic();
  triggerPinDotsShake(subElId === "deletePinSubtitle" ? "deletePinDotsDisplay" : "pinDotsDisplay");
  const el = document.getElementById(subElId);
  if (pinFailedAttempts >= 5) {
    pinFailedAttempts = 0;
    pinLockoutUntil = Date.now() + 30000;
    if (el) el.innerText = "Too many wrong attempts • Locked for 30s";
  } else {
    const left = 5 - pinFailedAttempts;
    if (el) el.innerText = `${baseMsg} (${left} tries left)`;
  }
}

async function pressPinKey(d) {
  if (checkPinCooldown("pinLockSubtitle")) return;
  tapHaptic();
  playUiTick();
  const maxLen = pinLockMode === "STAFF" ? 6 : 4;
  if (pinBuffer.length >= maxLen) return;
  pinBuffer += d;
  updatePinDots();

  if (pinBuffer.length === maxLen) {
    const entered = pinBuffer;
    if (pinLockMode === "OWNER") {
      // If opened via ?counter= link for another store on this phone, verify against that store!
      if (pendingCounterOwnerPhone && pendingCounterOwnerPhone !== OWNER_PHONE) {
        const found = await fetchStoredStateForPhone(pendingCounterOwnerPhone);
        const targetShop = found && found.stateObj && (found.stateObj.shop || (Array.isArray(found.stateObj.shops) && found.stateObj.shops[0]));
        if (targetShop && targetShop.appPin && targetShop.appPin.length === 4 && entered === targetShop.appPin) {
          pinFailedAttempts = 0;
          OWNER_PHONE = pendingCounterOwnerPhone;
          isStaffMode = false;
          pendingCounterOwnerPhone = "";
          pendingCounterShopName = "";
          pendingCounterShopLogo = "";
          localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
          localStorage.setItem("dukaanIsStaffMode", "false");
          localStorage.removeItem("dukaanManualLocked");
          localStorage.setItem("dukaanSathiState", found.rawJson);
          cleanStaffUrlParams();
          appState = loadAndMigrateState();
          appState.shop.isRegistered = true;
          document.getElementById("pinLockOverlay").style.display = "none";
          pinBuffer = "";
          renderAll();
          await hydrateMediaFromIdb();
          playLockLatchSound(false);
          successHaptic();
          return;
        }
        pinBuffer = "";
        updatePinDots();
        if (!targetShop || !targetShop.appPin || targetShop.appPin.length !== 4) {
          playUndoTone();
          document.getElementById("pinLockSubtitle").innerText = "Owner PIN not set • Use Password Login below";
        } else {
          recordPinFailure("pinLockSubtitle", "Incorrect Owner PIN");
        }
        return;
      }

      const expected = getShop().appPin;
      // Security: Never allow arbitrary 4 digits to bypass Staff Mode or Lock Screen when Owner PIN is not set!
      if (!expected || expected.length !== 4) {
        if (isStaffMode || localStorage.getItem("dukaanManualLocked") === "true" || !getShop().isRegistered) {
          playUndoTone();
          pinBuffer = "";
          updatePinDots();
          document.getElementById("pinLockSubtitle").innerText = "Owner PIN not set • Use Password Login below to unlock Owner Mode";
          return;
        }
        pinFailedAttempts = 0;
        localStorage.removeItem("dukaanManualLocked");
        cleanStaffUrlParams();
        document.getElementById("pinLockOverlay").style.display = "none";
        pinBuffer = "";
        renderAll();
        playAddChime();
        return;
      }
      if (entered === expected) {
        pinFailedAttempts = 0;
        isStaffMode = false;
        pendingCounterOwnerPhone = "";
        pendingCounterShopName = "";
        pendingCounterShopLogo = "";
        localStorage.setItem("dukaanIsStaffMode", "false");
        localStorage.removeItem("dukaanManualLocked");
        cleanStaffUrlParams();
        document.getElementById("pinLockOverlay").style.display = "none";
        pinBuffer = "";
        renderAll();
        playLockLatchSound(false);
        successHaptic();
      } else {
        pinBuffer = "";
        updatePinDots();
        recordPinFailure("pinLockSubtitle", "Incorrect Owner PIN");
      }
    } else {
      verifyAndLoginStaffCode(entered);
    }
  }
}

async function verifyAndLoginStaffCode(code) {
  const cleanCode = String(code || "").replace(/\D/g, "");
  if (cleanCode.length !== 6) return;
  const today = getTodayKey();
  const shop = getShop();
  const subEl = document.getElementById("pinLockSubtitle");

  const completeStaffUnlock = async (targetShopRef, loadedFromExternal = false) => {
    const maxS = targetShopRef.maxStaffAllowed || 1;
    if (!targetShopRef.activeStaffDevices) targetShopRef.activeStaffDevices = [];
    targetShopRef.activeStaffDevices = targetShopRef.activeStaffDevices.filter(d => d.date === today);
    const exists = targetShopRef.activeStaffDevices.some(d => d.deviceId === DEVICE_ID);
    if (!exists && targetShopRef.activeStaffDevices.length >= maxS) {
      playUndoTone();
      pinBuffer = "";
      updatePinDots();
      const msg = `Active staff limit (${maxS}) reached on this plan.`;
      if (subEl) subEl.innerText = msg;
      speak(msg);
      return false;
    }
    if (!exists) targetShopRef.activeStaffDevices.push({ deviceId: DEVICE_ID, date: today });
    isStaffMode = true;
    pendingCounterOwnerPhone = "";
    pendingCounterShopName = "";
    pendingCounterShopLogo = "";
    localStorage.setItem("dukaanIsStaffMode", "true");
    localStorage.setItem("dukaanStaffSessionDate", today);
    localStorage.removeItem("dukaanManualLocked");
    cleanStaffUrlParams();
    saveState();
    pinFailedAttempts = 0;
    document.getElementById("pinLockOverlay").style.display = "none";
    const wOv = document.getElementById("welcomeAuthOverlay");
    if (wOv) wOv.style.display = "none";
    pinBuffer = "";
    renderAll();
    if (loadedFromExternal) await hydrateMediaFromIdb();
    playSuccessChord();
    speak(`${targetShopRef.name} opened in Staff Mode.`);
    return true;
  };

  // 1. Check same-device active store code for today
  if ((!pendingCounterOwnerPhone || pendingCounterOwnerPhone === OWNER_PHONE) && shop.staffCode === cleanCode && shop.staffCodeDate === today) {
    await completeStaffUnlock(shop, false);
    return;
  }

  // 2. Check local device snapshot for pendingCounterOwnerPhone (e.g. testing another store on same phone)
  if (pendingCounterOwnerPhone) {
    try {
      const cachedRaw = localStorage.getItem("dukaanStoreCache_" + pendingCounterOwnerPhone);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        const cs = parsed && (parsed.shop || (Array.isArray(parsed.shops) && parsed.shops[0]));
        if (cs && cs.staffCode === cleanCode && cs.staffCodeDate === today) {
          OWNER_PHONE = pendingCounterOwnerPhone;
          localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
          localStorage.setItem("dukaanSathiState", cachedRaw);
          appState = loadAndMigrateState();
          appState.shop.isRegistered = true;
          await completeStaffUnlock(getShop(), true);
          return;
        }
      }
    } catch (e) {}
  }

  // 3. Secure Cloud Staff Flow: Anonymous Firebase Auth -> staff_invites/{code} -> staff_grants -> sanitized staff_workspaces/{ownerUid}
  if (db && auth && navigator.onLine) {
    if (subEl) subEl.innerText = "Verifying staff code...";
    try {
      if (!auth.currentUser) {
        await auth.signInAnonymously();
      }
      const staffUid = auth.currentUser ? auth.currentUser.uid : "";
      if (staffUid) {
        const invSnap = await db.collection("staff_invites").doc(cleanCode).get();
        if (invSnap.exists) {
          const inv = invSnap.data() || {};
          if (inv.date === today && inv.ownerUid) {
            // Cryptographically register grant — Firestore Rules verify staff_invites/{code} server-side!
            await db.collection("staff_grants").doc(`${inv.ownerUid}_${staffUid}`).set({
              ownerUid: inv.ownerUid,
              staffUid,
              code: cleanCode,
              date: today,
              deviceId: DEVICE_ID,
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            // Load ONLY sanitized Staff Workspace (buy prices, profit, appPin, passwordHash, suppliers are PHYSICALLY ABSENT!)
            const wsSnap = await db.collection("staff_workspaces").doc(inv.ownerUid).get();
            if (wsSnap.exists) {
              const ws = wsSnap.data() || {};
              const freshStaffState = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
              freshStaffState.shop = {
                ...freshStaffState.shop,
                isRegistered: true,
                name: ws.name || inv.shopName || "Store",
                category: ws.category || "KIRANA",
                city: ws.city || "",
                logo: ws.logo || "",
                upiId: ws.upiId || "",
                staffCode: cleanCode,
                staffCodeDate: today,
                maxStaffAllowed: Number(ws.maxStaffAllowed) || 1,
                activeStaffDevices: Array.isArray(ws.activeStaffDevices) ? ws.activeStaffDevices : [],
                billingTypeMode: ws.billingTypeMode || "KACHCHA",
                gstEnabled: !!ws.gstEnabled,
                gstin: ws.gstin || "",
                defaultGstRate: Number(ws.defaultGstRate) || 5,
                currentBillMode: ws.currentBillMode || "KACHCHA",
                loyaltyEnabled: !!ws.loyaltyEnabled,
                loyaltySpendPerPoint: Number(ws.loyaltySpendPerPoint) || 100,
                loyaltyEarnPts: Number(ws.loyaltyEarnPts) || 2,
                billQrMode: ws.billQrMode || "UDHAAR",
                calcVoiceMode: ws.calcVoiceMode || "SIMPLE",
                calcVoiceOrder: ws.calcVoiceOrder || "RATE_QTY",
                cloudVoiceMode: ws.cloudVoiceMode || "OFF",
                customBillCharges: Array.isArray(ws.customBillCharges) ? ws.customBillCharges : [],
                products: Array.isArray(ws.products) ? ws.products : [],
                customers: Array.isArray(ws.customers) ? ws.customers : [],
                suppliers: []
              };

              STAFF_OWNER_UID = inv.ownerUid;
              localStorage.setItem("dukaanStaffOwnerUid", STAFF_OWNER_UID);
              if (inv.storeCode) {
                const decodedPh = decodeStoreCode(inv.storeCode);
                if (decodedPh) {
                  OWNER_PHONE = decodedPh;
                  localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
                }
              }
              localStorage.setItem("dukaanSathiState", JSON.stringify(freshStaffState));
              appState = loadAndMigrateState();
              appState.shop.isRegistered = true;
              await completeStaffUnlock(getShop(), true);
              return;
            }
          }
        }
      }
    } catch (e) {}
  }

  pinBuffer = "";
  updatePinDots();
  recordPinFailure("pinLockSubtitle", "Invalid or expired staff code");
}

function clearPinInput() {
  tapHaptic();
  playUiTick();
  pinBuffer = "";
  updatePinDots();
}

function backspacePinKey() {
  tapHaptic();
  playUiTick();
  if (!pinBuffer.length) return;
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDots();
}

function updatePinDots() {
  const spans = document.querySelectorAll("#pinDotsDisplay span");
  spans.forEach((s, idx) => {
    if (idx < pinBuffer.length) s.classList.add("filled");
    else s.classList.remove("filled");
  });
}

// Legacy alias kept safely in case any external reference calls it
function openOnboardingWizard() {
  openWelcomeAuth("SIGNUP", true);
}

/* ==================== 5. AUTO CUSTOMER CRM CAPTURE & .VCF EXPORT ==================== */
function autoUpsertCustomer(phoneRaw, nameRaw = "", spentAmt = 0, itemsList = []) {
  const phone = (phoneRaw || "").replace(/\D/g, "");
  if (phone.length < 10) return null;
  const shop = getShop();
  let cust = shop.customers.find(c => c.phone === phone);
  if (!cust) {
    cust = {
      id: "c_" + Date.now() + Math.random().toString(36).slice(2, 5),
      name: toHinglishText(nameRaw.trim()) || ("Customer " + phone.slice(-4)),
      phone,
      address: "",
      emoji: "🧑",
      photo: "",
      balance: 0,
      vaadaDate: "",
      points: 0,
      totalSpend: 0,
      visits: 0,
      pastItems: [],
      ledger: []
    };
    shop.customers.unshift(cust);
  } else if (nameRaw && nameRaw.trim() && cust.name.startsWith("Customer ")) {
    cust.name = toHinglishText(nameRaw.trim());
  }
  if (spentAmt > 0) {
    cust.totalSpend = Math.round((cust.totalSpend || 0) + spentAmt);
    cust.visits = (cust.visits || 0) + 1;
  }
  if (itemsList && itemsList.length > 0) {
    const names = itemsList.map(i => i.name);
    cust.pastItems = Array.from(new Set([...names, ...(cust.pastItems || [])])).slice(0, 12);
  }
  return cust;
}

function exportCustomersVcf() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can export customer contacts.");
    return;
  }
  const shop = getShop();
  const validCusts = (shop.customers || []).filter(c => {
    const p = String(c.phone || "").replace(/\D/g, "");
    return p.length === 10 && p !== "9999999999";
  });
  if (!validCusts.length) {
    playUndoTone();
    speak("No customers with valid 10-digit mobile numbers to export.");
    return;
  }
  const vcfContent = validCusts.map(c => {
    const cleanName = String(c.name || "Customer").replace(/[\r\n;]/g, " ");
    const cleanShop = String(shop.name || "Store").replace(/[\r\n;]/g, " ");
    return `BEGIN:VCARD\nVERSION:3.0\nFN:DS - ${cleanName}\nTEL;TYPE=CELL:+91${c.phone}\nNOTE:${cleanShop} Customer (Pts: ${c.points || 0})\nEND:VCARD`;
  }).join("\n");
  const blob = new Blob([vcfContent], { type: "text/vcard" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(shop.name || "Store").replace(/[^a-zA-Z0-9]+/g, "_")}_Customers.vcf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  playSuccessChord();
  speak(`${validCusts.length} customer contacts exported.`);
}

let activePassbookCustId = null;

function pushCustomerLedgerEntry(cust, entry) {
  if (!cust) return;
  if (!Array.isArray(cust.ledger)) cust.ledger = [];
  cust.ledger.unshift({
    id: "clg_" + Date.now() + Math.random().toString(36).slice(2, 5),
    date: entry.date || getTodayKey(),
    time: entry.time || new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type: entry.type || "UDHAAR", // "UDHAAR" | "JAMA"
    mode: entry.mode || "",
    amount: round2Money(entry.amount || 0),
    note: entry.note || "",
    billId: entry.billId || "",
    balAfter: round2Money(cust.balance || 0)
  });
  cust.ledger = cust.ledger.slice(0, 60);
}

function openCustomerMemoryModal(custId) {
  const shop = getShop();
  const cust = shop.customers.find(c => c.id === custId);
  if (!cust) return;
  activePassbookCustId = cust.id;
  document.getElementById("memCustTitle").innerText = cust.name;

  const hasPhone = cust.phone && cust.phone.length >= 10 && cust.phone !== "9999999999";
  const balColor = cust.balance > 0 ? "var(--crimson-deep)" : "var(--emerald-deep)";
  const balLabel = cust.balance > 0 ? `Due: ₹ ${cust.balance}` : "Clear ✓";
  const ptsPart = shop.loyaltyEnabled ? ` • ${cust.points || 0} Pts` : "";
  const vaadaPart = (cust.balance > 0 && cust.vaadaDate)
    ? `<div style="font-size:11px; font-weight:800; color:#b45309; margin-top:2px;">Vaada: ${formatDateDDMMYYYY(cust.vaadaDate)}</div>`
    : "";

  const waLabel = cust.balance > 0 ? "Reminder" : "WhatsApp";
  const waAction = cust.balance > 0
    ? `sendWhatsAppReminder('${cust.id}')`
    : `sendCustomerOfferWhatsApp('${cust.id}')`;

  const safeId = escapeHtml(cust.id);
  document.getElementById("memCustStats").innerHTML = `
    <div class="passbook-hero-top">
      <div>
        <div class="passbook-bal-amt" style="color:${balColor};">${balLabel}</div>
        ${vaadaPart}
      </div>
      <div class="passbook-meta-right">
        <div>${hasPhone ? escapeHtml(cust.phone) : "No phone"}${ptsPart}</div>
        <div style="color:var(--ink-muted); font-weight:600;">Spend ₹${cust.totalSpend || 0} • ${cust.visits || 0} visits</div>
      </div>
    </div>
    <div class="passbook-quick-bar">
      <button type="button" class="passbook-act-btn" onclick="callCustomerDirect('${safeId}')">Call</button>
      <button type="button" class="passbook-act-btn wa" onclick="${waAction}">${waLabel}</button>
      <button type="button" class="passbook-act-btn jama" onclick="openJamaModal('${safeId}')">₹ Receive</button>
    </div>
  `;

  const ledger = Array.isArray(cust.ledger) ? cust.ledger : [];
  const cntEl = document.getElementById("memCustLedgerCount");
  if (cntEl) cntEl.innerText = `${ledger.length} entries`;

  const ledgerEl = document.getElementById("memCustLedgerList");
  if (ledgerEl) {
    ledgerEl.innerHTML = ledger.length === 0
      ? `<div class="parchi-empty" style="padding:14px 8px;">No credit or payment entries yet.</div>`
      : ledger.map(lg => {
        const isCredit = lg.type === "JAMA";
        const title = lg.note || (isCredit ? `${lg.mode || "Cash"} Payment` : "Credit Bill");
        const amtStr = isCredit ? `−₹${lg.amount}` : `+₹${lg.amount}`;
        return `
          <div class="ledger-row">
            <div class="ledger-row-left">
              <div class="ledger-row-title">${escapeHtml(title)}</div>
              <div class="ledger-row-date">${escapeHtml(formatDateDDMMYYYY(lg.date))} • ${escapeHtml(lg.time || "")}</div>
            </div>
            <div class="ledger-row-right">
              <span class="ledger-amt ${isCredit ? "credit" : "debit"}">${amtStr}</span>
              <span class="ledger-bal-after">Bal ₹${lg.balAfter}</span>
            </div>
          </div>
        `;
      }).join("");
  }

  const items = cust.pastItems || [];
  const itemsSec = document.getElementById("memCustItemsSection");
  const itemsList = document.getElementById("memCustItemsList");
  if (itemsSec && itemsList) {
    if (items.length > 0) {
      itemsSec.style.display = "flex";
      itemsList.innerHTML = items.map(it => `<span class="passbook-item-chip">${escapeHtml(it)}</span>`).join("");
    } else {
      itemsSec.style.display = "none";
      itemsList.innerHTML = "";
    }
  }

  openModal("customerMemoryModal");
}

function callCustomerDirect(custId) {
  const c = getShop().customers.find(x => x.id === custId);
  if (!c || !c.phone || c.phone.length < 10 || c.phone === "9999999999") {
    speak("Is grahak ka sahi mobile number save nahi hai.");
    return;
  }
  window.location.href = `tel:+91${c.phone}`;
}

function sendCustomerOfferWhatsApp(custId) {
  const c = getShop().customers.find(x => x.id === custId);
  if (!c) return;
  const ph = (c.phone && c.phone.length === 10 && c.phone !== "9999999999") ? "91" + c.phone : "";
  const msg = `Namaste ${c.name} ji, ${getShop().name} mein naya stock aaya hai!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
}

function editActivePassbookCustomer() {
  if (!activePassbookCustId) return;
  openAddCustomerModal(activePassbookCustId);
}

/* ==================== 6. HEADER, HOLD BILL & NAVIGATION ==================== */
function getStoreMonogram(name) {
  const w = (name || "DS").trim().split(/\s+/);
  return w.length >= 2 ? (w[0][0] + w[1][0]).toUpperCase() : w[0].slice(0, 2).toUpperCase();
}
const renderStoreLogoHtml = (shop) => { const safeLogo = safeImageUrl(shop && shop.logo); return safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="${escapeHtml((shop && shop.name) || "Store")}" />` : escapeHtml(getStoreMonogram(shop && shop.name)); };

function renderTopHeader() {
  const shop = getShop();
  document.getElementById("topStoreLogoBox").innerHTML = renderStoreLogoHtml(shop);
  document.getElementById("topShopName").innerText = shop.name;
  document.getElementById("headerBillCount").innerText = (shop.billsToday ? shop.billsToday.length : 0);

  const orderCount = shop.onlineOrdersCount || 0;
  document.getElementById("headerOrderCount").innerText = orderCount;
  const showOrdersPill = !!(shop.onlineOrdersEnabled && orderCount > 0);
  document.getElementById("headerOrdersBtn").style.display = showOrdersPill ? "flex" : "none";

  const waShareBtn = document.getElementById("headerWaShareBtn");
  if (waShareBtn) {
    waShareBtn.style.display = shop.onlineOrdersEnabled ? "flex" : "none";
  }

  document.getElementById("headerBackToShopBtn").className = "header-back-pill" + (activeViewName !== "shop" ? " show" : "");

  const lockBtn = document.getElementById("headerLockBtn");
  if (lockBtn) {
    const hasPin = !!(shop.appPin && shop.appPin.length === 4);
    lockBtn.classList.toggle("is-pin-active", hasPin || isStaffMode);
    lockBtn.title = isStaffMode ? "Unlock Owner Mode" : (hasPin ? "Lock App Now" : "Set App Lock PIN");
  }

  const rightPills = document.getElementById("headerRightPills");
  const holdPills = document.getElementById("headerHoldPills");
  const subStatus = document.getElementById("topSubStatus");

  if (activeViewName === "billing") {
    subStatus.innerText = isStaffMode ? "Staff • Make Bill" : "Make Bill";
    rightPills.style.display = "none";
    holdPills.style.display = "flex";
    const heldCount = (shop.heldBills || []).length;
    document.getElementById("holdCurrentBillBtn").style.display = cart.length > 0 ? "flex" : "none";
    document.getElementById("heldBillsBadgeBtn").style.display = heldCount > 0 ? "flex" : "none";
    document.getElementById("heldBillsCount").innerText = heldCount;
  } else {
    subStatus.innerText = isStaffMode ? "Staff Mode (Owner PIN)" : "My Profile";
    rightPills.style.display = "flex";
    holdPills.style.display = "none";
  }
}

function holdCurrentBill() {
  if (cart.length === 0) return;
  const shop = getShop();
  if (!shop.heldBills) shop.heldBills = [];
  const bd = computeCartBillingBreakdown();
  shop.heldBills.unshift({
    id: "hold_" + Date.now(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    total: bd.finalTotal,
    phone: activeLoyaltyPhone,
    discount: cartDiscount,
    chargeValues: JSON.parse(JSON.stringify(cartChargeValues || {})),
    items: JSON.parse(JSON.stringify(cart))
  });
  cart = [];
  cartDiscount = 0;
  cartChargeValues = {};
  isLoyaltyRedeemed = false;
  isLoyaltyDrawerOpen = false;
  activeLoyaltyPhone = "";
  document.getElementById("billingLoyaltyPhone").value = "";
  hideLooseWeightQuickBar();
  clearCartDraft();
  saveState();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  playUiTick();
  speak("Bill placed on hold.");
}

function renderHeldBillsList() {
  const held = getShop().heldBills || [];
  const listEl = document.getElementById("heldBillsList");
  if (!listEl) return;
  listEl.innerHTML = held.length === 0
    ? `<div class="parchi-empty">${t("empty_held_bills", "No held bills right now.")}</div>`
    : held.map((h, idx) => `
      <div class="list-card">
        <div class="card-info" onclick="restoreHeldBill(${idx})">
          <h4>₹${h.total} • ${(h.items || []).length} Items</h4>
          <small>Held at ${escapeHtml(h.time || "")}${h.phone ? ' • ' + escapeHtml(h.phone) : ''}</small>
        </div>
        <div class="held-bill-actions">
          <button type="button" class="mini-btn wa" onclick="restoreHeldBill(${idx})">${t("btn_restore", "Restore")}</button>
          <button type="button" class="held-del-btn" onclick="deleteHeldBill(${idx})" title="Delete Held Bill" aria-label="Delete Held Bill">${MINI_TRASH_SVG}</button>
        </div>
      </div>
    `).join("");
}

function openHeldBillsModal() {
  renderHeldBillsList();
  openModal("heldBillsModal");
}

function deleteHeldBill(idx) {
  const shop = getShop();
  if (!shop.heldBills || !shop.heldBills[idx]) return;
  tapHaptic();
  playUndoTone();
  shop.heldBills.splice(idx, 1);
  saveState();
  renderTopHeader();
  renderHeldBillsList();
}

function restoreHeldBill(idx) {
  const shop = getShop();
  const target = shop.heldBills[idx];
  if (!target) return;
  shop.heldBills.splice(idx, 1);
  if (cart.length > 0) holdCurrentBill();
  cart = target.items;
  cartDiscount = Number(target.discount) || 0;
  cartChargeValues = target.chargeValues ? JSON.parse(JSON.stringify(target.chargeValues)) : {};
  activeLoyaltyPhone = target.phone || "";
  document.getElementById("billingLoyaltyPhone").value = activeLoyaltyPhone;
  closeModal("heldBillsModal");
  saveCartDraft();
  saveState();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  playAddChime();
}

let billingAiPrewarmStarted = false;
function prewarmBillingAiVision() {
  if (billingAiPrewarmStarted || !navigator.onLine) return;
  const hasPhotoProducts = (getShop().products || []).some(p => !!p.photo);
  if (!hasPhotoProducts) return;
  billingAiPrewarmStarted = true;
  ensureAiVisionModelLoaded().then(async (model) => {
    if (model) {
      await backfillProductVisualEmbeddings();
    } else {
      billingAiPrewarmStarted = false;
    }
  }).catch(() => {
    billingAiPrewarmStarted = false;
  });
}

function switchBottomTab(tabName) {
  tapHaptic();
  playUiTick();
  stopActiveVoiceSearch();
  closeHybridScanner();
  if (tabName !== "billing") {
    stopDirectVoiceBilling();
    closeTopSplitScanner();
    hideLooseWeightQuickBar();
    isLoyaltyDrawerOpen = false;
  }
  activeViewName = tabName;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const targetView = document.getElementById("view-" + tabName);
  if (targetView) targetView.classList.add("active");
  document.getElementById("navTabShop").className = "nav-tab mp-nav-pill" + (tabName === "shop" ? " active" : "");
  document.getElementById("navTabBill").className = "nav-tab mp-nav-pill mp-nav-bill" + (tabName === "billing" ? " active" : "");
  document.getElementById("navTabSales").className = "nav-tab mp-nav-pill" + (tabName === "sales" ? " active" : "");
  const billDock = document.getElementById("billingBottomDock");
  const billFab = document.getElementById("billingFloatingTools");
  if (tabName === "billing") {
    if (billDock) {
      billDock.style.display = "flex";
      billDock.classList.toggle("has-cart", cart.length > 0);
    }
    if (billFab) {
      billFab.style.display = "flex";
      billFab.classList.toggle("has-cart", cart.length > 0);
    }
    prewarmBillingAiVision();
  } else {
    if (billDock) billDock.style.display = "none";
    if (billFab) billFab.style.display = "none";
  }
  syncSmartBottomDock();
  renderAll();
  if (tabName === "sales") {
    triggerOneShotWaveSheen(document.querySelector(".sales-hero-card"));
    animateSalesHeroRoll();
  }
}

/* ==================== 7. HYBRID TOP SCANNER (BARCODE + LIVE AI VISUAL PRODUCT SCAN) ==================== */
function openShopSmartAddMenu() {
  openModal("shopSmartAddModal");
}

function clearShopSearchInput() {
  playUiTick();
  const inp = document.getElementById("shopSearchInput");
  inp.value = "";
  renderMyShopCatalog();
  inp.focus();
}

function clearBillingSearchInput() {
  playUiTick();
  const inp = document.getElementById("billingGridSearchInput");
  inp.value = "";
  renderBilling();
  inp.focus();
}

// High-Accuracy Retail Barcode Normalizer, Checksum Validator & Lookup
function normalizeBarcodeStr(raw) {
  return String(raw || "")
    .replace(/[\r\n\t\s\u0000-\u001F\u007F-\u009F]/g, "")
    .trim();
}

function stripLeadingZeroBarcode(code) {
  const c = normalizeBarcodeStr(code);
  return /^\d+$/.test(c) ? c.replace(/^0+/, "") : c.toLowerCase();
}

function isValidGtinChecksum(digitsStr) {
  if (!/^\d+$/.test(digitsStr)) return false;
  const len = digitsStr.length;
  if (len !== 8 && len !== 12 && len !== 13 && len !== 14) return true;
  const digits = digitsStr.split("").map(Number);
  const checkDigit = digits[len - 1];
  let sum = 0;
  for (let i = len - 2, pos = 1; i >= 0; i--, pos++) {
    sum += digits[i] * (pos % 2 === 1 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return expected === checkDigit;
}

function isReliableScannedCode(raw) {
  const c = normalizeBarcodeStr(raw);
  // Strict GTIN/EAN-13 checksum bypassed so custom/manual shop barcodes (2, 5, 11, 13 digits or alphanumeric) all work!
  if (!c || c.length < 2) return false;
  return true;
}

// 2-Frame Stability Filter: Known store barcodes match on Frame 1 instantly; unknown codes need 2 matching reads within 1.5s to block 1-frame glare/curve misreads
const barcodeStabilityState = {
  TOP: { code: "", count: 0, lastAt: 0 },
  SHOP: { code: "", count: 0, lastAt: 0 }
};

function resetBarcodeStability(scope = null) {
  if (!scope || scope === "TOP") barcodeStabilityState.TOP = { code: "", count: 0, lastAt: 0 };
  if (!scope || scope === "SHOP") barcodeStabilityState.SHOP = { code: "", count: 0, lastAt: 0 };
}

function verifyBarcodeStability(rawCode, scope = "TOP") {
  const code = normalizeBarcodeStr(rawCode);
  if (!isReliableScannedCode(code)) return null;

  // Known product in store -> instant Frame 1 match (zero delay!)
  if (findProductByBarcode(code)) {
    resetBarcodeStability(scope);
    return code;
  }

  // Unknown / new code -> require 2 identical reads within 1.5s
  const st = barcodeStabilityState[scope] || barcodeStabilityState.TOP;
  const now = Date.now();
  if (st.code === code && (now - st.lastAt) <= 1500) {
    st.count += 1;
    st.lastAt = now;
    if (st.count >= 2) {
      resetBarcodeStability(scope);
      return code;
    }
    return null;
  }

  st.code = code;
  st.count = 1;
  st.lastAt = now;
  return null;
}

function findProductByBarcode(rawCode) {
  const norm = normalizeBarcodeStr(rawCode);
  if (!norm) return null;
  const stripped = stripLeadingZeroBarcode(norm);
  const products = getShop().products || [];
  return products.find(p => {
    const candidates = [];
    if (p.barcode) candidates.push(p.barcode);
    if (Array.isArray(p.barcodes)) candidates.push(...p.barcodes);
    return candidates.some(bc => {
      const bNorm = normalizeBarcodeStr(bc);
      if (!bNorm) return false;
      return bNorm === norm || stripLeadingZeroBarcode(bNorm) === stripped;
    });
  }) || null;
}

function getHighAccuracyScannerConfig() {
  const cfg = {
    verbose: false,
    experimentalFeatures: { useBarCodeDetectorIfSupported: true }
  };
  if (typeof Html5QrcodeSupportedFormats !== "undefined") {
    cfg.formatsToSupport = [
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.QR_CODE
    ];
  }
  return cfg;
}

function getResponsiveBarcodeBox(vw, vh) {
  if (!vw || !vh || vw < 120 || vh < 80) {
    return { width: 210, height: 95 };
  }
  const w = Math.max(50, Math.min(Math.floor(vw * 0.84), vw - 16, 300));
  const h = Math.max(50, Math.min(Math.floor(vh * 0.56), vh - 16, 130));
  return { width: w, height: h };
}

function getActiveVideoTrackFromContainer(containerId) {
  const video = document.querySelector(`#${containerId} video`) || document.getElementById(containerId);
  if (!video || !video.srcObject || !video.srcObject.getVideoTracks) return null;
  const tracks = video.srcObject.getVideoTracks();
  return tracks && tracks.length ? tracks[0] : null;
}

async function applySmartTrackFocusAndZoom(track, desiredZoom = null) {
  if (!track || !track.applyConstraints) return false;
  const caps = (typeof track.getCapabilities === "function") ? (track.getCapabilities() || {}) : {};
  const adv = {};

  if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
    adv.focusMode = "continuous";
  }
  if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) {
    adv.exposureMode = "continuous";
  }
  if (desiredZoom !== null && caps.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number") {
    const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, desiredZoom));
    adv.zoom = clamped;
  }

  if (Object.keys(adv).length > 0) {
    try {
      await track.applyConstraints({ advanced: [adv] });
      return true;
    } catch (e) {}
  }
  return false;
}

async function createAndStartBestScanner(containerId, onDecode) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = "";

  // Attempt 1: Fast 720p HD + 20fps + continuous autofocus (opens 2x faster with zero stutter)
  try {
    const inst = new Html5Qrcode(containerId, getHighAccuracyScannerConfig());
    await inst.start(
      { facingMode: "environment" },
      {
        fps: 20,
        qrbox: getResponsiveBarcodeBox,
        disableFlip: false,
        videoConstraints: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      },
      onDecode,
      () => {}
    );
    const track = getActiveVideoTrackFromContainer(containerId);
    await applySmartTrackFocusAndZoom(track, 2.0);
    return inst;
  } catch (err1) {
    const msg1 = String(err1 && (err1.name || err1.message || err1) || "");
    if (/NotAllowedError|PermissionDenied/i.test(msg1)) throw err1;
  }

  // Attempt 2: 720p HD reliable fallback
  if (el) el.innerHTML = "";
  try {
    const inst = new Html5Qrcode(containerId, getHighAccuracyScannerConfig());
    await inst.start(
      { facingMode: "environment" },
      {
        fps: 15,
        qrbox: { width: 230, height: 100 },
        videoConstraints: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      },
      onDecode,
      () => {}
    );
    const track = getActiveVideoTrackFromContainer(containerId);
    await applySmartTrackFocusAndZoom(track, 1.8);
    return inst;
  } catch (err2) {
    const msg2 = String(err2 && (err2.name || err2.message || err2) || "");
    if (/NotAllowedError|PermissionDenied/i.test(msg2)) throw err2;
  }

  // Attempt 3: Explicit rear cameraId fallback
  if (el) el.innerHTML = "";
  const cameras = await Html5Qrcode.getCameras();
  if (!cameras || !cameras.length) throw new Error("No camera found");
  const backCam = cameras.find(c => /back|rear|environment/i.test(c.label || "")) || cameras[cameras.length - 1];
  const inst = new Html5Qrcode(containerId);
  await inst.start(
    backCam.id,
    { fps: 14, qrbox: { width: 215, height: 95 } },
    onDecode,
    () => {}
  );
  const track = getActiveVideoTrackFromContainer(containerId);
  await applySmartTrackFocusAndZoom(track, 1.8);
  return inst;
}

function startNativeVideoBarcodeWatcher(containerId, onCode) {
  if (!("BarcodeDetector" in window)) return null;
  let detector = null;
  try {
    detector = new window.BarcodeDetector({
      formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"]
    });
  } catch (e) {
    try { detector = new window.BarcodeDetector(); } catch (e2) { return null; }
  }
  let busy = false;
  return setInterval(async () => {
    if (busy) return;
    const video = document.querySelector(`#${containerId} video`);
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    try {
      const results = await detector.detect(video);
      if (results && results.length > 0 && results[0].rawValue && isReliableScannedCode(results[0].rawValue)) {
        onCode(results[0].rawValue);
      }
    } catch (e) {}
    busy = false;
  }, 150);
}

// Universal Product Lookup for Scanned QR / Barcode
async function fetchUniversalBarcodeData(code) {
  const cleanCode = (code || "").trim();
  if (!cleanCode) return null;

  if (cleanCode.startsWith("{") && cleanCode.endsWith("}")) {
    try {
      const obj = JSON.parse(cleanCode);
      const qName = (obj.name || obj.product_name || obj.title || "").trim();
      if (qName) {
        return {
          name: toHinglishText(qName),
          price: Number(obj.price || obj.sell || obj.mrp) || 0,
          unit: (obj.unit === "Kg" || obj.unit === "kg") ? "Kg" : "Pcs",
          imageUrl: ""
        };
      }
    } catch (e) {}
  }

  // Instant offline Indian prefix hint check happens in Express/Add flow; here race all 3 universal endpoints
  if (!navigator.onLine) return null;

  const endpoints = [
    `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`,
    `https://world.openbeautyfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`,
    `https://world.openproductsfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`
  ];

  // First-match-wins parallel race with AbortController cleanup (0.3s-0.5s response instead of waiting 2.6s for all 3)
  return new Promise((resolve) => {
    let settled = false;
    let remaining = endpoints.length;
    const controllers = endpoints.map(() => new AbortController());

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(globalTimer);
      controllers.forEach(c => { try { c.abort(); } catch (e) {} });
      resolve(result);
    };

    const globalTimer = setTimeout(() => finish(null), 2000);

    endpoints.forEach((url, idx) => {
      fetch(url, { signal: controllers[idx].signal })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (settled) return;
          if (data && data.status === 1 && data.product) {
            const p = data.product;
            const rawName = (p.product_name_en || p.product_name || "").trim();
            const brand = (p.brands || "").split(",")[0].trim();
            const combined = rawName
              ? (brand && !rawName.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${rawName}` : rawName)
              : "";
            if (combined) {
              const imgUrl = p.image_front_small_url || p.image_small_url || p.image_url || "";
              finish({
                name: toHinglishText(combined),
                price: 0,
                unit: "Pcs",
                imageUrl: imgUrl
              });
              return;
            }
          }
          remaining--;
          if (remaining <= 0) finish(null);
        })
        .catch(() => {
          remaining--;
          if (remaining <= 0) finish(null);
        });
    });
  });
}

// ==================== SINGLE UNIFIED FULL-SCREEN CAMERA (DUAL-ENGINE BARCODE + SWEET-SPOT AI + NAYA ITEM HINT) ====================
let unifiedStream = null;
let unifiedScannerRunning = false;
let unifiedBarcodeTimer = null;
let unifiedZxingTimer = null;
let unifiedVisualTimer = null;
let unifiedBarcodeBusy = false;
let unifiedZxingBusy = false;
let unifiedVisualBusy = false;
let unifiedNativeTick = 0;
let unifiedZxingTick = 0;
let unifiedTorchOn = false;
let unifiedZoomLevel = 1;
let unifiedScanCooldown = 0;
let lastVisualBestId = null;
let unifiedStickyMatchesUntil = 0;
let lastRenderedUnifiedMatchIds = "";
let unifiedScoreHistory = {};
let unifiedVisualStreakId = null;
let unifiedVisualStreakCount = 0;
let unifiedUnmatchedSince = 0;
let isQuickSnapMode = false;
let quickSnapBarcode = "";
let activeBarcodeLookupToken = 0;
let unifiedNativeDetector = null;
let unifiedFallbackQr = null;
let unifiedFallbackDiv = null;
let unifiedBarcodeCanvas = null;

function setScannerHudStatus(text) {
  const el = document.getElementById("shopScanStatusText");
  if (el && el.innerText !== text) el.innerText = text;
}

function resetQuickSnapUiState() {
  isQuickSnapMode = false;
  quickSnapBarcode = "";
  resetBarcodeStability("SHOP");
  const lockedPill = document.getElementById("scannerLockedBarcodePill");
  const skipFoot = document.getElementById("scannerQuickSnapFooter");
  const reticle = document.getElementById("unifiedReticleBox");
  const shutterBtn = document.getElementById("visualAddNewFromFrameBtn");
  const shutterWrap = document.getElementById("visualShutterWrap");
  const topLbl = document.getElementById("shutterTopLabel");
  const mainLbl = document.getElementById("shutterMainLabel");

  if (lockedPill) {
    lockedPill.style.display = "none";
    lockedPill.classList.remove("is-dismissable");
    lockedPill.onclick = null;
    const oldX = lockedPill.querySelector(".scan-pill-dismiss");
    if (oldX) oldX.remove();
  }
  if (skipFoot) skipFoot.style.display = "none";
  if (reticle) {
    reticle.classList.remove("barcode-locked");
    reticle.classList.remove("barcode-only-mode");
  }
  if (shutterBtn) shutterBtn.classList.remove("pulse-shutter");
  if (shutterWrap) shutterWrap.style.visibility = "visible";
  if (topLbl) topLbl.innerText = "Click";
  if (mainLbl) mainLbl.innerText = "Photo";
}

function dismissShopLockedBarcode(ev) {
  if (ev) ev.stopPropagation();
  tapHaptic();
  playUiTick();
  activeBarcodeLookupToken++;
  resetQuickSnapUiState();
  unifiedScanCooldown = Date.now();
  if (unifiedScannerRunning) {
    setScannerHudStatus(`${unifiedZoomLevel}x Zoom • Show barcode or tap Click Photo`);
  }
}

function updateUnifiedZoomUI(level) {
  unifiedZoomLevel = level;
  [1, 2, 3].forEach(z => {
    const btn = document.getElementById("uniZoom" + z + "Btn");
    if (btn) btn.classList.toggle("active", z === level);
  });
}

async function setUnifiedScannerZoom(level, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  updateUnifiedZoomUI(level);
  const track = unifiedStream ? unifiedStream.getVideoTracks()[0] : null;
  if (track) {
    await applySmartTrackFocusAndZoom(track, level);
    if (!silent) {
      if (hybridScannerContext === "FORM_BARCODE") {
        setScannerHudStatus(`${level}x Zoom • Barcode box mein rakhein`);
      } else if (isQuickSnapMode) {
        setScannerHudStatus(`${level}x Zoom • Product ka photo click karein`);
      } else {
        setScannerHudStatus(`${level}x Zoom • Barcode dikhayein ya Click Photo`);
      }
    }
  }
}

async function triggerUnifiedScannerTapFocus() {
  tapHaptic();
  const track = unifiedStream ? unifiedStream.getVideoTracks()[0] : null;
  if (!track || !track.applyConstraints) return;
  try {
    const caps = (typeof track.getCapabilities === "function") ? (track.getCapabilities() || {}) : {};
    if (Array.isArray(caps.focusMode)) {
      if (caps.focusMode.includes("single-shot")) {
        await track.applyConstraints({ advanced: [{ focusMode: "single-shot" }] });
      }
      if (caps.focusMode.includes("continuous")) {
        setTimeout(() => {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }, 280);
      }
    }
    const statusEl = document.getElementById("shopScanStatusText");
    if (statusEl) {
      const prev = statusEl.innerText;
      statusEl.innerText = "🎯 Focus lock kiya gaya...";
      setTimeout(() => {
        if (statusEl.innerText === "🎯 Focus lock kiya gaya...") statusEl.innerText = prev;
      }, 850);
    }
  } catch (e) {}
}

async function toggleUnifiedScannerTorch() {
  if (!unifiedStream) return;
  const track = unifiedStream.getVideoTracks()[0];
  if (!track || !track.applyConstraints) return;
  try {
    unifiedTorchOn = !unifiedTorchOn;
    await track.applyConstraints({ advanced: [{ torch: unifiedTorchOn }] });
    const tBtn = document.getElementById("scannerTorchBtn");
    if (tBtn) tBtn.classList.toggle("active", unifiedTorchOn);
  } catch (e) {}
}

function openHybridScanner(mode = "UNIFIED", ctx = "SHOP") {
  tapHaptic();
  playUiTick();
  closeTopSplitScanner();
  resetQuickSnapUiState();

  // Contexts: "SHOP" | "BILL" | "FORM_BARCODE"
  hybridScannerContext = (ctx === "BILL" || ctx === "FORM_BARCODE") ? ctx : "SHOP";
  hybridScannerMode = "UNIFIED";

  const isFormBarcode = hybridScannerContext === "FORM_BARCODE";
  const hideShutter = isFormBarcode || isStaffMode;
  const reticle = document.getElementById("unifiedReticleBox");
  const shutterWrap = document.getElementById("visualShutterWrap");
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  const fbBox = document.getElementById("fsScanFallbackBox");

  if (reticle) reticle.classList.toggle("barcode-only-mode", isFormBarcode);
  if (shutterWrap) shutterWrap.style.visibility = hideShutter ? "hidden" : "visible";
  if (fbBox) fbBox.style.display = "none";
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }

  openModal("shopQrScannerModal");
  startUnifiedCameraEngine(isFormBarcode ? 2 : 1);
}

function scanShopBarcodeLookup() {
  openHybridScanner("UNIFIED", "SHOP");
}

function ensureUnifiedFloatingMatchesStyle(matchesBox) {
  if (!matchesBox || matchesBox.dataset.floatStyled === "1") return;
  matchesBox.dataset.floatStyled = "1";
  matchesBox.style.position = "absolute";
  matchesBox.style.left = "14px";
  matchesBox.style.right = "14px";
  matchesBox.style.bottom = "calc(100% + 4px)";
  matchesBox.style.width = "auto";
  matchesBox.style.zIndex = "30";
}

function clearUnifiedVisualMatchesUI(resetHud = false) {
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  lastVisualBestId = null;
  lastRenderedUnifiedMatchIds = "";
  unifiedStickyMatchesUntil = 0;
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }
  if (resetHud && unifiedScannerRunning && !isQuickSnapMode && hybridScannerContext !== "FORM_BARCODE") {
    setScannerHudStatus(`${unifiedZoomLevel}x Zoom • Show barcode or tap Click Photo`);
  }
}

function stopHybridScannerEnginesOnly() {
  unifiedScannerRunning = false;
  unifiedBarcodeBusy = false;
  unifiedZxingBusy = false;
  unifiedVisualBusy = false;
  unifiedTorchOn = false;
  unifiedStickyMatchesUntil = 0;
  lastRenderedUnifiedMatchIds = "";
  unifiedScoreHistory = {};
  unifiedVisualStreakId = null;
  unifiedVisualStreakCount = 0;
  unifiedUnmatchedSince = 0;

  if (unifiedBarcodeTimer) {
    clearInterval(unifiedBarcodeTimer);
    unifiedBarcodeTimer = null;
  }
  if (unifiedZxingTimer) {
    clearInterval(unifiedZxingTimer);
    unifiedZxingTimer = null;
  }
  if (unifiedVisualTimer) {
    clearInterval(unifiedVisualTimer);
    unifiedVisualTimer = null;
  }

  const tBtn = document.getElementById("scannerTorchBtn");
  if (tBtn) tBtn.classList.remove("active");
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }
  const videoEl = document.getElementById("unifiedScannerVideo");
  if (videoEl) {
    try { videoEl.pause(); } catch (e) {}
    videoEl.srcObject = null;
  }
  if (unifiedStream) {
    unifiedStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
    unifiedStream = null;
  }
}

function closeHybridScanner() {
  activeBarcodeLookupToken++;
  resetQuickSnapUiState();
  stopHybridScannerEnginesOnly();
  closeModal("shopQrScannerModal");
}

function closeShopQrScanner() {
  closeHybridScanner();
}

function getUnifiedBarcodeDetector() {
  if (unifiedNativeDetector) return unifiedNativeDetector;
  if (!("BarcodeDetector" in window)) return null;
  try {
    unifiedNativeDetector = new window.BarcodeDetector({
      formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"]
    });
  } catch (e) {
    try { unifiedNativeDetector = new window.BarcodeDetector(); } catch (e2) { unifiedNativeDetector = null; }
  }
  return unifiedNativeDetector;
}

let barcodeWasmWorker = null;
let barcodeWasmReady = false;
let barcodeWasmInitPromise = null;
let barcodeWasmReqSeq = 1;
const barcodeWasmPending = new Map();

function initBarcodeWasmWorker() {
  if (barcodeWasmReady && barcodeWasmWorker) return Promise.resolve(true);
  if (barcodeWasmInitPromise) return barcodeWasmInitPromise;
  if (typeof Worker === "undefined" || !window.location.protocol.startsWith("http")) {
    return Promise.resolve(false);
  }

  barcodeWasmInitPromise = new Promise((resolve) => {
    try {
      const worker = new Worker("./barcode-worker.js?v=59");
      barcodeWasmWorker = worker;

      const initId = barcodeWasmReqSeq++;
      const initTimeout = setTimeout(() => {
        if (!barcodeWasmReady) resolve(false);
      }, 6500);

      worker.onmessage = (ev) => {
        const msg = ev && ev.data ? ev.data : {};
        if (msg.type === "INIT_RESULT" && msg.id === initId) {
          clearTimeout(initTimeout);
          barcodeWasmReady = !!msg.ok;
          resolve(barcodeWasmReady);
          return;
        }
        if (msg.type === "DECODE_RESULT" && barcodeWasmPending.has(msg.id)) {
          const entry = barcodeWasmPending.get(msg.id);
          barcodeWasmPending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg.ok && msg.code ? String(msg.code) : "");
        }
      };

      worker.onerror = () => {
        clearTimeout(initTimeout);
        barcodeWasmReady = false;
        barcodeWasmPending.forEach(entry => {
          clearTimeout(entry.timer);
          entry.resolve("");
        });
        barcodeWasmPending.clear();
        resolve(false);
      };

      worker.postMessage({ id: initId, type: "INIT" });
    } catch (e) {
      barcodeWasmWorker = null;
      barcodeWasmReady = false;
      resolve(false);
    }
  }).then((ok) => {
    if (!ok) barcodeWasmInitPromise = null;
    return ok;
  });

  return barcodeWasmInitPromise;
}

function decodeCanvasWithWasmWorker(canvas) {
  if (!barcodeWasmReady || !barcodeWasmWorker || !canvas || !canvas.width || !canvas.height) {
    return Promise.resolve("");
  }
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const copyBuf = imgData.data.buffer.slice(0);
    const id = barcodeWasmReqSeq++;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        barcodeWasmPending.delete(id);
        resolve("");
      }, 850);
      barcodeWasmPending.set(id, { resolve, timer });
      barcodeWasmWorker.postMessage(
        { id, type: "DECODE", width: canvas.width, height: canvas.height, buffer: copyBuf },
        [copyBuf]
      );
    });
  } catch (e) {
    return Promise.resolve("");
  }
}

async function decodeCanvasBestSecondaryEngine(canvas, filename = "barcode.jpg") {
  // Primary Off-Thread Engine: zxing-cpp WASM Web Worker (60fps, tryHarder + tryRotate + tryInvert)
  if (barcodeWasmReady && barcodeWasmWorker) {
    const wasmCode = await decodeCanvasWithWasmWorker(canvas);
    if (wasmCode) return wasmCode;
    return "";
  }
  // Automatic offline / file:// fallback: html5-qrcode JS decoder
  if (unifiedFallbackQr) {
    const blob = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.82));
    if (!blob) return "";
    const file = new File([blob], filename, { type: "image/jpeg" });
    try {
      return (await unifiedFallbackQr.scanFile(file, false)) || "";
    } catch (e) {
      return "";
    }
  }
  return "";
}

async function getUnifiedFallbackQrScanner() {
  if (unifiedFallbackQr) return unifiedFallbackQr;
  const ok = await ensureQrScannerLoaded();
  if (!ok || typeof Html5Qrcode === "undefined") return null;
  if (!unifiedFallbackDiv) {
    unifiedFallbackDiv = document.createElement("div");
    unifiedFallbackDiv.id = "unifiedScratchQrDiv";
    unifiedFallbackDiv.style.display = "none";
    document.body.appendChild(unifiedFallbackDiv);
  }
  try {
    const zxingCfg = {
      verbose: false,
      experimentalFeatures: { useBarCodeDetectorIfSupported: false }
    };
    if (typeof Html5QrcodeSupportedFormats !== "undefined") {
      zxingCfg.formatsToSupport = [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.QR_CODE
      ];
    }
    unifiedFallbackQr = new Html5Qrcode("unifiedScratchQrDiv", zxingCfg);
    return unifiedFallbackQr;
  } catch (e) {
    return null;
  }
}

async function ensureSecondaryBarcodeEngineReady() {
  const wasmOk = await initBarcodeWasmWorker();
  if (wasmOk) return "WASM";
  const qr = await getUnifiedFallbackQrScanner();
  return qr ? "JS" : null;
}

// High-contrast B/W center-band enhancer for slim, curved & glossy 1D barcodes (e.g. pens, tubes, small sachets)
function buildContrastBarcodeCanvas(videoEl, cropWFrac = 0.84, cropHFrac = 0.46, maxOutW = 720) {
  const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
  if (!vw || !vh) return null;
  const cropW = Math.min(vw, Math.round(vw * cropWFrac));
  const cropH = Math.min(vh, Math.round(vh * cropHFrac));
  const sx = Math.round((vw - cropW) / 2);
  const sy = Math.round((vh - cropH) / 2);

  if (!unifiedBarcodeCanvas) unifiedBarcodeCanvas = document.createElement("canvas");
  const outW = Math.min(maxOutW, cropW);
  const outH = Math.max(48, Math.round(outW * (cropH / cropW)));
  unifiedBarcodeCanvas.width = outW;
  unifiedBarcodeCanvas.height = outH;

  const ctx = unifiedBarcodeCanvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(videoEl, sx, sy, cropW, cropH, 0, 0, outW, outH);

  // Fast grayscale + percentile contrast stretch to punch black bars sharply out of glossy/curved sticker glare
  const imgData = ctx.getImageData(0, 0, outW, outH);
  const d = imgData.data;
  let lumMin = 255, lumMax = 0;
  for (let i = 0; i < d.length; i += 16) {
    const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    if (l < lumMin) lumMin = l;
    if (l > lumMax) lumMax = l;
  }
  const range = Math.max(32, lumMax - lumMin);
  const gain = 255 / range;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    let stretched = (l - lumMin) * gain;
    // Slight S-curve contrast boost around midpoint for crisp 1D bar edges
    stretched = (stretched - 128) * 1.45 + 128;
    const v = stretched < 0 ? 0 : (stretched > 255 ? 255 : stretched);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
  return unifiedBarcodeCanvas;
}

async function startUnifiedCameraEngine(initialZoom = 1) {
  stopHybridScannerEnginesOnly();
  unifiedScannerRunning = true;
  lastVisualBestId = null;
  unifiedStickyMatchesUntil = 0;
  lastRenderedUnifiedMatchIds = "";
  unifiedScoreHistory = {};
  unifiedVisualStreakId = null;
  unifiedVisualStreakCount = 0;
  unifiedUnmatchedSince = 0;
  unifiedNativeTick = 0;
  unifiedZxingTick = 0;
  updateUnifiedZoomUI(initialZoom);

  const isFormBarcode = hybridScannerContext === "FORM_BARCODE";
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  ensureUnifiedFloatingMatchesStyle(matchesBox);
  setScannerHudStatus("Starting camera...");

  const videoEl = document.getElementById("unifiedScannerVideo");
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScannerHudStatus("⚠️ Camera support nahi mila");
      return;
    }
    // Fast 720p HD stream — opens ~2x faster than 1080p with smooth 60fps preview & sharp barcode/AI accuracy
    try {
      unifiedStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    } catch (e1) {
      unifiedStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    if (!unifiedScannerRunning) {
      stopHybridScannerEnginesOnly();
      return;
    }

    if (videoEl) {
      videoEl.srcObject = unifiedStream;
      await videoEl.play().catch(() => {});
    }

    const track = unifiedStream.getVideoTracks()[0];
    await applySmartTrackFocusAndZoom(track, initialZoom);
  } catch (e) {
    const errText = String(e && (e.name || e.message || e) || "");
    const msg = /NotAllowedError|PermissionDenied/i.test(errText)
      ? "Camera permission blocked. Allow camera in browser settings or type barcode manually."
      : "Camera could not start. Tap Retry Camera or type barcode manually.";
    setScannerHudStatus(msg);
    const fbBox = document.getElementById("fsScanFallbackBox");
    const fbMsg = document.getElementById("fsScanFallbackMsg");
    if (fbMsg) fbMsg.innerText = msg;
    if (fbBox) fbBox.style.display = "flex";
    return;
  }

  const fbBoxOk = document.getElementById("fsScanFallbackBox");
  if (fbBoxOk) fbBoxOk.style.display = "none";

  if (isFormBarcode) {
    setScannerHudStatus(`${initialZoom}x Zoom • Hold barcode inside the box`);
  } else if (isStaffMode) {
    setScannerHudStatus(`${initialZoom}x Zoom • Show barcode or product to match`);
  } else {
    setScannerHudStatus(`${initialZoom}x Zoom • Show barcode or tap Click Photo`);
  }

  // 1A. Dual-Engine Barcode Detection: Native BarcodeDetector (raw + contrast-boosted crop alternating)
  const nativeDet = getUnifiedBarcodeDetector();
  if (nativeDet) {
    unifiedBarcodeTimer = setInterval(scanUnifiedBarcodeNativeFrame, 170);
  }

  // 1B. Parallel zxing-cpp WASM Web Worker (zero main-thread lag!) with html5-qrcode fallback
  ensureSecondaryBarcodeEngineReady().then((eng) => {
    if (eng && unifiedScannerRunning) {
      clearInterval(unifiedZxingTimer);
      const intervalMs = eng === "WASM" ? (nativeDet ? 420 : 180) : (nativeDet ? 900 : 340);
      unifiedZxingTimer = setInterval(scanUnifiedBarcodeFallbackFrame, intervalMs);
    }
  });

  // 2. Simultaneously pre-warm AI Vision & match existing products (skip only in FORM_BARCODE mode)
  if (!isFormBarcode) {
    ensureAiVisionModelLoaded().then(async (model) => {
      if (model) await backfillProductVisualEmbeddings();
    });
    backfillProductVisualEmbeddings();

    clearInterval(unifiedVisualTimer);
    unifiedVisualTimer = setInterval(scanUnifiedVisualFrame, 550);
  }
}

async function scanUnifiedBarcodeNativeFrame() {
  if (unifiedBarcodeBusy || !unifiedScannerRunning || !unifiedStream || isQuickSnapMode) return;
  const videoEl = document.getElementById("unifiedScannerVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  const det = getUnifiedBarcodeDetector();
  if (!det) return;

  unifiedBarcodeBusy = true;
  try {
    unifiedNativeTick++;
    // Alternate between fast raw video frame and contrast-boosted B/W center band for glossy/curved stickers
    const target = (unifiedNativeTick % 2 === 1)
      ? videoEl
      : (buildContrastBarcodeCanvas(videoEl, 0.84, 0.48, 720) || videoEl);

    const results = await det.detect(target);
    if (results && results.length > 0 && results[0].rawValue) {
      const stableCode = verifyBarcodeStability(results[0].rawValue, "SHOP");
      if (stableCode) {
        const now = Date.now();
        if (now - unifiedScanCooldown >= 1300) {
          unifiedScanCooldown = now;
          handleShopBarcodeDetected(stableCode);
        }
      }
    }
  } catch (e) {}
  unifiedBarcodeBusy = false;
}

async function scanUnifiedBarcodeFallbackFrame() {
  if (unifiedZxingBusy || !unifiedScannerRunning || !unifiedStream || isQuickSnapMode) return;
  if (!barcodeWasmReady && !unifiedFallbackQr) return;
  const videoEl = document.getElementById("unifiedScannerVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;

  unifiedZxingBusy = true;
  try {
    unifiedZxingTick++;
    // Alternate between wide 1D center band (great for pens/sachets) and centered square crop (angled/QR codes)
    const isBand = (unifiedZxingTick % 2 === 1);
    const enhanced = buildContrastBarcodeCanvas(
      videoEl,
      isBand ? 0.86 : 0.72,
      isBand ? 0.44 : 0.72,
      720
    );
    if (!enhanced) return;

    const decoded = await decodeCanvasBestSecondaryEngine(enhanced, "barcode.jpg");
    if (decoded && unifiedScannerRunning && !isQuickSnapMode) {
      const stableCode = verifyBarcodeStability(decoded, "SHOP");
      if (stableCode) {
        const now = Date.now();
        if (now - unifiedScanCooldown >= 1300) {
          unifiedScanCooldown = now;
          handleShopBarcodeDetected(stableCode);
        }
      }
    }
  } catch (e) {
    // No barcode in this frame — expected, ignore silently
  } finally {
    unifiedZxingBusy = false;
  }
}

async function handleShopBarcodeDetected(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code) return;
  const ctx = hybridScannerContext;
  tapHaptic();

  // Mode 1: Scanning directly into an open Add/Edit Product form (preserves all entered fields!)
  if (ctx === "FORM_BARCODE") {
    playMarimbaScanMatch();
    closeHybridScanner(); // Automatically restores #productModal via parentModalStack!
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = code;
    tempProdBarcode = code;
    checkProductFormBarcodeDuplicate();
    const banner = document.getElementById("prodScanContextBanner");
    if (banner) {
      banner.className = "prod-scan-banner show found";
      banner.innerHTML = `<span>Barcode linked: <strong>${escapeHtml(code)}</strong></span>`;
    }
    return;
  }

  // Mode 2: Existing product already in store -> Instant open or add to bill
  const found = findProductByBarcode(code);
  if (found) {
    closeHybridScanner();
    playMarimbaScanMatch();
    if (ctx === "BILL") {
      if (activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(found.id, 1, { isScan: true });
      speak(`${found.name} added to bill.`);
    } else {
      openShopItemQuickModal(found.id);
    }
    return;
  }

  // Staff Mode security: Staff cannot add new unknown products to catalog
  if (isStaffMode) {
    playUndoTone();
    setScannerHudStatus(`Unknown barcode (${code}) • Ask Store Owner to add`);
    speak("Item not found in store. Only Store Owner can add new products.");
    return;
  }

  // Mode 3: Brand new barcode -> Lock on SAME live camera (ZERO restart!), auto zoom-out to 1x, prompt photo click!
  playAttentionBell();
  isQuickSnapMode = true;
  quickSnapBarcode = code;
  unifiedUnmatchedSince = 0;

  const lookupToken = ++activeBarcodeLookupToken;
  const lockedPill = document.getElementById("scannerLockedBarcodePill");
  const lockedTxt = document.getElementById("scannerLockedCodeText");
  const reticle = document.getElementById("unifiedReticleBox");
  const shutterBtn = document.getElementById("visualAddNewFromFrameBtn");
  const skipFoot = document.getElementById("scannerQuickSnapFooter");
  const matchesBox = document.getElementById("liveVisualMatchesBox");

  if (lockedTxt) lockedTxt.innerText = code;
  if (lockedPill) {
    lockedPill.style.display = "inline-flex";
    lockedPill.classList.add("is-dismissable");
    lockedPill.title = "Cancel & Doosra Scan Karein";
    lockedPill.onclick = dismissShopLockedBarcode;
    if (!lockedPill.querySelector(".scan-pill-dismiss")) {
      const xBtn = document.createElement("span");
      xBtn.className = "scan-pill-dismiss";
      xBtn.innerText = "✕";
      lockedPill.appendChild(xBtn);
    }
  }
  if (reticle) reticle.classList.add("barcode-locked");
  if (shutterBtn) shutterBtn.classList.add("pulse-shutter");
  if (skipFoot) skipFoot.style.display = "flex";
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }

  // Smoothly zoom out to 1x if user had zoomed in, so full product fits cleanly in the square frame!
  if (unifiedZoomLevel !== 1) {
    setUnifiedScannerZoom(1, true);
  }

  setScannerHudStatus("Barcode locked • Product details check ho rahi hain...");

  // Race universal product database in background while camera stays 100% live & shutter-ready
  const universalInfo = await fetchUniversalBarcodeData(code);
  if (lookupToken !== activeBarcodeLookupToken) return;
  if (!unifiedScannerRunning || !isQuickSnapMode || quickSnapBarcode !== code) return;

  if (universalInfo && universalInfo.name) {
    closeHybridScanner();
    playAddChime();
    openProductModal(null, code, {
      scannedCode: code,
      autoName: universalInfo.name,
      autoSell: universalInfo.price || "",
      autoUnit: universalInfo.unit || "Pcs",
      autoImageUrl: universalInfo.imageUrl || "",
      dataFound: true,
      origin: "BARCODE"
    });
  } else {
    setScannerHudStatus("Barcode locked • Ab product ka photo click karein");
  }
}

function captureCenterCropFromLiveVideo(outSize = 224, cropRatio = 0.64) {
  const videoEl = document.getElementById("unifiedScannerVideo");
  const canvas = document.getElementById("unifiedScannerCanvas");
  if (!videoEl || !canvas || videoEl.readyState < 2 || !videoEl.videoWidth) return null;

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const cropSide = Math.min(vw, vh) * cropRatio;
  const sx = (vw - cropSide) / 2;
  const sy = (vh - cropSide) / 2;

  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(videoEl, sx, sy, cropSide, cropSide, 0, 0, outSize, outSize);
  return canvas;
}

async function onScannerShutterClick() {
  if (hybridScannerContext === "FORM_BARCODE") return;
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playAddChime();

  // Cancel any pending universal lookup if user snaps photo immediately
  activeBarcodeLookupToken++;
  const lockedCode = isQuickSnapMode ? quickSnapBarcode : "";

  // Capture crisp 224x224 center-square crop (0.64 framing — less desk background, better future AI matching!)
  const hiResCanvas = captureCenterCropFromLiveVideo(640, 0.78);
  let capturedSmartReadUrl = "";
  if (hiResCanvas) {
    try { capturedSmartReadUrl = hiResCanvas.toDataURL("image/jpeg", 0.84); } catch (e) {}
  }

  const aiCanvas = captureCenterCropFromLiveVideo(224, 0.64);
  let capturedUrl = "";
  let capturedVis = null;
  let capturedEmb = null;

  if (aiCanvas) {
    capturedVis = computeVisualSignatureFromSource(aiCanvas);
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 320;
    thumbCanvas.height = 320;
    thumbCanvas.getContext("2d").drawImage(aiCanvas, 0, 0, 320, 320);
    capturedUrl = encodeCanvasSmartWebp(thumbCanvas, 0.72);
    if (aiVisionModel) {
      capturedEmb = await extractAiEmbeddingAsync(aiCanvas);
    }
  }

  closeHybridScanner();
  openProductModal(null, lockedCode, {
    scannedCode: lockedCode,
    autoImageUrl: capturedUrl,
    autoSmartReadUrl: capturedSmartReadUrl || capturedUrl,
    autoVisSig: capturedVis,
    autoAiEmb: capturedEmb,
    photoCaptured: !!capturedUrl,
    origin: lockedCode ? "BARCODE" : "VISUAL"
  });
}

function skipQuickSnapToProductForm() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playUiTick();
  const lockedCode = quickSnapBarcode;
  closeHybridScanner();
  openProductModal(null, lockedCode, {
    scannedCode: lockedCode,
    dataFound: false,
    origin: "BARCODE"
  });
}

/* ==================== LIVE AI VISUAL PRODUCT RECOGNITION ENGINE (SWEET-SPOT 83% + 2-FRAME STEADY + STRICT 2ND CARD) ==================== */
function hasEnoughVisualContrast(canvas) {
  try {
    const tmp = document.createElement("canvas");
    tmp.width = 16;
    tmp.height = 16;
    const ctx = tmp.getContext("2d");
    ctx.drawImage(canvas, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    let sum = 0, sumSq = 0, satSum = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sum += lum;
      sumSq += lum * lum;
      satSum += (Math.max(r, g, b) - Math.min(r, g, b));
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    const avgSat = satSum / n;
    // Balanced threshold so empty plain mats are rejected while slim objects (e.g. pens) still pass
    return std >= 18 || avgSat >= 22;
  } catch (e) {
    return true;
  }
}

async function scanUnifiedVisualFrame() {
  if (unifiedVisualBusy || !unifiedStream || !unifiedScannerRunning || isQuickSnapMode || hybridScannerContext === "FORM_BARCODE") return;
  const photoProducts = getShop().products.filter(p => !!p.photo);
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  ensureUnifiedFloatingMatchesStyle(matchesBox);
  if (!photoProducts.length) {
    clearUnifiedVisualMatchesUI(false);
    return;
  }

  // Tighter 0.50 center crop minimizes desk/table mat background so unknown objects don't inherit mat baseline score
  const canvas = captureCenterCropFromLiveVideo(224, 0.50);
  if (!canvas) return;

  const now = Date.now();
  if (!hasEnoughVisualContrast(canvas)) {
    unifiedScoreHistory = {};
    unifiedVisualStreakId = null;
    unifiedVisualStreakCount = 0;
    unifiedUnmatchedSince = 0;
    if (now > unifiedStickyMatchesUntil) {
      clearUnifiedVisualMatchesUI(true);
    }
    return;
  }

  unifiedVisualBusy = true;
  try {
    const frameVisSig = computeVisualSignatureFromSource(canvas);
    const frameAiEmb = aiVisionModel ? await extractAiEmbeddingAsync(canvas) : null;
    if (!unifiedScannerRunning || isQuickSnapMode) return;
    lastUnifiedFrameSample = { visSig: frameVisSig, aiEmb: frameAiEmb, at: Date.now() };

    const scored = [];
    const nextHistory = {};
    for (const p of photoProducts) {
      const { rawScore, aiScore, colorScore, usedAi } = scoreProductMultiAngle(p, frameVisSig, frameAiEmb);

      // 2-frame rolling smoothing prevents sudden single-frame dips from flickering cards
      const prevScore = unifiedScoreHistory[p.id];
      const smoothScore = prevScore !== undefined
        ? Math.round(prevScore * 0.35 + rawScore * 0.65)
        : rawScore;
      nextHistory[p.id] = smoothScore;

      scored.push({ p, score: Math.min(99, smoothScore), aiScore, colorScore, usedAi });
    }
    unifiedScoreHistory = nextHistory;

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];

    // Sweet-Spot AI Cutoff (>= 83% combined & >= 82% AI) blocks 77%-81% background mat false matches completely!
    const passesBest = best && (best.usedAi
      ? (best.score >= 83 && best.aiScore >= 82)
      : (best.score >= 86));

    let confidentMatches = [];
    if (passesBest) {
      if (unifiedVisualStreakId === best.p.id) {
        unifiedVisualStreakCount++;
      } else {
        unifiedVisualStreakId = best.p.id;
        unifiedVisualStreakCount = 1;
      }

      // Require 2 consecutive steady frames (~1.1s) before locking a NEW match (already-locked item updates smoothly)
      const isAlreadyLocked = best.p.id === lastVisualBestId;
      if (isAlreadyLocked || unifiedVisualStreakCount >= 2) {
        // Strict 2nd-Card Rule: only show a 2nd card if it's genuinely near-identical (>= 82% & within 4% gap)
        confidentMatches = scored
          .filter((m, idx) => idx === 0 || (
            m.score >= 82 &&
            (best.score - m.score) <= 4 &&
            (!m.usedAi || m.aiScore >= 81)
          ))
          .slice(0, 2);
      }
    } else {
      unifiedVisualStreakId = null;
      unifiedVisualStreakCount = 0;
    }

    if (!matchesBox) return;
    if (!confidentMatches.length) {
      // 3.5-Second Sticky Hold if an existing match was recently shown; once expired, show clean "Naya item" hint after 2.5s
      if (now > unifiedStickyMatchesUntil) {
        clearUnifiedVisualMatchesUI(false);
        if (!unifiedUnmatchedSince) unifiedUnmatchedSince = now;
        if (now - unifiedUnmatchedSince >= 2500) {
          setScannerHudStatus("Looks like a new item • Tap Click Photo");
        } else {
          setScannerHudStatus(`${unifiedZoomLevel}x Zoom • Show barcode or tap Click Photo`);
        }
      }
      return;
    }

    unifiedUnmatchedSince = 0;
    unifiedStickyMatchesUntil = now + 3500;

    if (best.p.id !== lastVisualBestId) {
      lastVisualBestId = best.p.id;
      playMarimbaScanMatch();
      setScannerHudStatus(`✅ Store mein mila: ${best.p.name} (₹${best.p.sell})`);
    }

    const idsKey = confidentMatches.map(m => m.p.id).join("|");
    matchesBox.style.display = "flex";

    // Zero unnecessary DOM thrash: if same products are already visible, update only score badges in place!
    if (idsKey === lastRenderedUnifiedMatchIds && matchesBox.children.length === confidentMatches.length) {
      confidentMatches.forEach((m, idx) => {
        const card = matchesBox.children[idx];
        if (!card) return;
        const isStrong = idx === 0 && m.score >= 85;
        card.className = "visual-match-card" + (isStrong ? " best-match" : "");
        const badge = card.querySelector(".visual-match-score");
        if (badge) {
          badge.className = "visual-match-score" + (isStrong ? " high" : "");
          badge.innerText = m.score + "%";
        }
      });
      return;
    }

    lastRenderedUnifiedMatchIds = idsKey;
    const actionText = hybridScannerContext === "BILL" ? "+ Bill" : "View →";
    matchesBox.innerHTML = confidentMatches.map((m, idx) => {
      const isStrong = idx === 0 && m.score >= 85;
      return `
        <div class="visual-match-card ${isStrong ? 'best-match' : ''}" onclick="onLiveVisualMatchSelected('${escapeHtml(m.p.id)}')">
          <div class="avatar-circle" style="border-radius:10px; width:40px; height:40px;">${renderProductVisual(m.p, false)}</div>
          <div class="card-info">
            <h4>${escapeHtml(m.p.name)}</h4>
            <p style="color:var(--emerald-deep);">₹${m.p.sell} / ${escapeHtml(m.p.unit || "Pcs")} • Stock: ${m.p.stock}</p>
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
            <span class="visual-match-score ${isStrong ? 'high' : ''}">${m.score}%</span>
            <span style="font-size:11px; font-weight:800; color:var(--royal-deep);">${actionText}</span>
          </div>
        </div>
      `;
    }).join("");
  } finally {
    unifiedVisualBusy = false;
  }
}

let lastUnifiedFrameSample = null;
let lastTopBillFrameSample = null;

function onLiveVisualMatchSelected(prodId) {
  const ctx = hybridScannerContext;
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  // Auto-Learn: silently save this distinct camera angle into product's multi-angle AI vault (up to 5 angles)
  if (!isStaffMode && lastUnifiedFrameSample && (Date.now() - lastUnifiedFrameSample.at) <= 6000) {
    if (mergeProductAngleSample(prod, lastUnifiedFrameSample.visSig, lastUnifiedFrameSample.aiEmb)) {
      saveState();
    }
  }
  closeHybridScanner();
  if (ctx === "BILL") {
    if (activeViewName !== "billing") switchBottomTab("billing");
    addProductToCart(prod.id, 1, { isScan: true });
    speak(`${prod.name} bill mein jud gaya.`);
  } else {
    speak(`${prod.name} ka rate ${prod.sell} rupaye hai.`);
    openShopItemQuickModal(prod.id);
  }
}

/* ==================== 7B. MY SHOP CATALOG, SAFE DEMO CLEAR & PRO PRODUCT DETAIL CARD ==================== */
function setShopTagFilter(tag) {
  playUiTick();
  shopGridLimit = 60;
  shopTagFilter = tag;
  document.getElementById("shopTagAll").className = "filter-pill" + (tag === "ALL" ? " active" : "");
  document.getElementById("shopTagNew").className = "filter-pill" + (tag === "NEW" ? " active" : "");
  document.getElementById("shopTagClearance").className = "filter-pill" + (tag === "CLEARANCE" ? " active" : "");
  renderMyShopCatalog();
}

function toggleLowStockFilter() {
  tapHaptic();
  playUiTick();
  shopGridLimit = 60;
  lowStockOnlyFilter = !lowStockOnlyFilter;
  renderMyShopCatalog();
}

// SAFE Saaf Demo: removes ONLY pre-seeded demo items, preserves all user-added real products, hides button permanently
function clearSampleDemoItems() {
  const shop = getShop();
  const demoCount = (shop.products || []).filter(isDemoSampleProduct).length;
  if (demoCount === 0) {
    shop.demoCleared = true;
    saveState();
    renderMyShopCatalog();
    return;
  }
  openAppConfirmModal({
    title: "Remove Demo Items?",
    message: `Only ${demoCount} sample demo items will be removed. All your own items will remain safe.`,
    confirmText: "Clear Demo",
    danger: true,
    onConfirm: () => {
      (shop.products || []).forEach(p => { if (isDemoSampleProduct(p)) markProductMediaDeleted(p.id); });
      shop.products = (shop.products || []).filter(p => !isDemoSampleProduct(p));
      shop.demoCleared = true;
      saveState();
      renderAll();
      playUndoTone();
      speak("Demo items cleared. Your own items are safe.");
    }
  });
}

function renderMyShopCatalog() {
  const shop = getShop();
  const rawQuery = document.getElementById("shopSearchInput").value || "";
  const clearBtn = document.getElementById("shopSearchClearBtn");
  if (clearBtn) clearBtn.style.display = rawQuery.trim().length > 0 ? "flex" : "none";

  // Staff Mode guard: hide Clear Demo & Parcha restock button from staff
  const demoBtn = document.getElementById("clearDemoItemsBtn");
  if (demoBtn) {
    const hasDemoItems = !isStaffMode && !shop.demoCleared && (shop.products || []).some(isDemoSampleProduct);
    demoBtn.style.display = hasDemoItems ? "inline-flex" : "none";
  }
  const parchaBtn = document.querySelector("#view-shop .shop-action-chip.parcha");
  if (parchaBtn) parchaBtn.style.display = isStaffMode ? "none" : "inline-flex";

  const lowItems = shop.products.filter(p => p.stock <= (p.alertLimit || 5));

  const pillBtn = document.getElementById("floatingLowStockBtn");
  if (pillBtn) pillBtn.className = "filter-pill low-stock-pill" + (lowStockOnlyFilter ? " active-filter" : "");
  const lowTxt = document.getElementById("lowStockPillText");
  if (lowTxt) lowTxt.innerText = lowStockOnlyFilter ? `${t("filter_low", "Low")} (${lowItems.length}) ✕` : `${t("filter_low", "Low")} (${lowItems.length})`;

  const isFiltered = !!(lowStockOnlyFilter || shopTagFilter !== "ALL" || rawQuery.trim());
  let list = shop.products;
  if (lowStockOnlyFilter) list = lowItems;
  if (shopTagFilter !== "ALL") list = list.filter(p => p.tag === shopTagFilter);
  if (rawQuery.trim()) list = list.filter(p => isFuzzyProductMatch(p.name, rawQuery));

  // Alphabetical A–Z sorting for fast visual scanning
  list = [...list].sort((a, b) => (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }));

  const totalCount = (shop.products || []).length;
  document.getElementById("shopCatalogTitle").innerText = (isFiltered && totalCount > 0)
    ? `${list.length} / ${totalCount}`
    : String(totalCount);

  updateLiquidSearchBud("shopSearchInput", rawQuery, list.length, "item");
  const visibleShopList = list.slice(0, shopGridLimit);
  const remShop = list.length - visibleShopList.length;
  const shopMoreHtml = remShop > 0
    ? `<div class="v54-load-more-wrap"><button type="button" class="v54-load-more-btn" onclick="loadMoreShopGrid()">Show More (${remShop} more)</button></div>`
    : "";

  document.getElementById("shopCatalogGrid").innerHTML = list.length === 0
    ? `<div class="ds-empty-state" style="grid-column:span 4;">
        <span class="ds-empty-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg></span>
        <div class="ds-empty-title">${isFiltered ? t('empty_no_match', 'No matching items') : t('empty_no_items', 'No items yet')}</div>
        <div class="ds-empty-sub">${isFiltered ? 'Try a different search or clear active filters.' : 'Add your first product using Scan or the + button.'}</div>
        ${isFiltered
          ? `<button type="button" class="ds-empty-cta" onclick="resetAllShopFilters()">${t('btn_clear_filters', 'Clear Filters')}</button>`
          : `<button type="button" class="ds-empty-cta" onclick="openProductModal(null, '')">${t('btn_add_item', '+ Add Item')}</button>`}
      </div>`
    : visibleShopList.map(p => `
      <div class="photo-tile" onclick="openShopItemQuickModal('${escapeHtml(p.id)}')">
        ${p.tag === "NEW" ? `<span class="tile-badge new">NEW</span>` : p.tag === "CLEARANCE" ? `<span class="tile-badge sale">SALE</span>` : ''}
        ${p.stock === 0 ? `<span class="out-pill">Out</span>` : ''}
        ${renderProductVisual(p, true)}
        <div class="shop-tile-meta">
          <div class="name">${escapeHtml(p.name)}</div>
          <div class="rate">₹${p.sell}</div>
        </div>
      </div>
    `).join("") + shopMoreHtml;
  observeLazyIdbImages(document.getElementById("shopCatalogGrid"));
}

let shopGridLimit = 60;
let billingGridLimit = 60;
let customersListLimit = 60;
let billsListLimit = 50;

function loadMoreShopGrid() {
  tapHaptic();
  playUiTick();
  shopGridLimit += 60;
  renderMyShopCatalog();
}
function loadMoreBillingGrid() {
  tapHaptic();
  playUiTick();
  billingGridLimit += 60;
  renderBillingGrid();
}
function loadMoreCustomersList() {
  tapHaptic();
  playUiTick();
  customersListLimit += 60;
  renderUnifiedCustomers();
}
function loadMoreBillsList() {
  tapHaptic();
  playUiTick();
  billsListLimit += 50;
  renderSalesDataSheet();
}

let activeQuickItemId = null;
let isQuickBuyPriceVisible = false;
let deletePinBuffer = "";
let pendingDeleteProdId = null;
let pendingPinActionCallback = null;

const BARCODE_MINI_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5v14"></path><path d="M8 5v14"></path><path d="M12 5v14"></path><path d="M17 5v14"></path><path d="M21 5v14"></path></svg>`;
const MINI_EYE_OPEN_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const MINI_EYE_OFF_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

function renderQuickItemStatsGrid(p) {
  const statsGrid = document.getElementById("quickItemStatsGrid");
  if (!statsGrid || !p) return;

  const isLow = p.stock <= (p.alertLimit || 5);
  const actualBuy = (p.buy && p.buy > 0) ? `₹${p.buy}` : "—";
  const buyDisplay = isQuickBuyPriceVisible ? actualBuy : "****";

  if (isStaffMode) {
    statsGrid.className = "quick-stats-grid two-col";
    statsGrid.innerHTML = `
      <div class="quick-stat-box rate-box"><small>Selling Rate</small><strong>₹${p.sell}/${p.unit}</strong></div>
      <div class="quick-stat-box ${isLow ? 'low-box' : ''}"><small>Stock</small><strong>${p.stock} ${p.unit}</strong></div>
    `;
  } else {
    statsGrid.className = "quick-stats-grid";
    const plusSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
    statsGrid.innerHTML = `
      <div class="quick-stat-box rate-box"><small>Rate</small><strong>₹${p.sell}/${p.unit}</strong></div>
      <div class="quick-stat-box stock-box ${isLow ? 'low-box' : ''}" onclick="promptCustomRestockActiveItem()" title="Add Stock Quantity">
        <div class="quick-buy-head">
          <small>Stock</small>
          <button type="button" class="quick-stock-plus-btn" onclick="event.stopPropagation(); promptCustomRestockActiveItem()" title="Add Stock" aria-label="Add Stock">${plusSvg}</button>
        </div>
        <strong>${p.stock} ${p.unit}</strong>
      </div>
      <div class="quick-stat-box buy-box buy-stat-box" onclick="toggleQuickBuyPriceReveal(event)" title="Buy Price Dekhein / Chhupayein">
        <div class="quick-buy-head buy-stat-head">
          <small>Buy Price</small>
          <button type="button" class="quick-buy-eye-btn buy-eye-btn" onclick="toggleQuickBuyPriceReveal(event)" aria-label="Toggle Buy Price">
            ${isQuickBuyPriceVisible ? MINI_EYE_OFF_SVG : MINI_EYE_OPEN_SVG}
          </button>
        </div>
        <strong>${buyDisplay}</strong>
      </div>
    `;
  }
}

function toggleQuickBuyPriceReveal(ev) {
  if (ev) ev.stopPropagation();
  playUiTick();
  isQuickBuyPriceVisible = !isQuickBuyPriceVisible;
  const p = getShop().products.find(item => item.id === activeQuickItemId);
  if (p) renderQuickItemStatsGrid(p);
}

function openShopItemQuickModal(prodId) {
  playUiTick();
  activeQuickItemId = prodId;
  isQuickBuyPriceVisible = false;
  const p = getShop().products.find(item => item.id === prodId);
  if (!p) return;

  const titleEl = document.getElementById("quickItemTitle");
  if (titleEl) titleEl.innerText = t("title_prod_details", "Product Details");

  const tagEl = document.getElementById("quickItemTagBadge");
  if (tagEl) {
    if (p.tag === "NEW") {
      tagEl.style.display = "inline-block";
      tagEl.className = "quick-tag-chip new";
      tagEl.innerText = "NEW";
    } else if (p.tag === "CLEARANCE") {
      tagEl.style.display = "inline-block";
      tagEl.className = "quick-tag-chip sale";
      tagEl.innerText = "SALE";
    } else {
      tagEl.style.display = "none";
    }
  }

  const bcHtml = p.barcode
    ? `<span class="quick-barcode-chip">${BARCODE_MINI_SVG}<span>${escapeHtml(p.barcode)}</span></span>`
    : `<span class="quick-barcode-chip" style="color:var(--ink-muted);">${BARCODE_MINI_SVG}<span>No Barcode</span></span>`;
  const hasRealPhoto = !!(p.photo && typeof p.photo === "string" && !p.photo.startsWith("idb:"));
  const angleCount = getProductAngleCount(p);
  const aiChip = hasRealPhoto
    ? `<span class="quick-ai-badge"><span class="quick-ai-dot"></span>AI Ready • ${angleCount}/${MAX_PRODUCT_AI_ANGLES}</span>`
    : "";
  const addAngleChip = (!isStaffMode && hasRealPhoto && angleCount < MAX_PRODUCT_AI_ANGLES)
    ? `<button type="button" class="quick-add-angle-btn" onclick="triggerQuickAddAnglePhoto(event)" title="Add another angle (back/side/tilt) for faster AI scan">+ Angle</button>`
    : "";
  const expandSvg = `<span class="thumb-expand-badge" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg></span>`;

  document.getElementById("quickItemSummaryCard").innerHTML = `
    <div class="quick-hero-thumb${hasRealPhoto ? ' is-zoomable' : ''}" ${hasRealPhoto ? `onclick="openPhotoViewerModal('QUICK')"` : ''} title="${hasRealPhoto ? 'Tap to view full photo' : ''}">${renderProductVisual(p, false)}${hasRealPhoto ? expandSvg : ''}</div>
    <div class="quick-hero-meta">
      <h4>${escapeHtml(p.name)}</h4>
      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        ${bcHtml}
        ${aiChip}
        ${addAngleChip}
      </div>
    </div>
  `;

  // Staff Mode security: hide Edit button from staff (allow viewing & billing only)
  const editBtn = document.getElementById("quickItemEditBtn");
  const actionsWrap = document.querySelector("#shopItemQuickModal .quick-actions-minimal");
  if (editBtn) editBtn.style.display = isStaffMode ? "none" : "inline-flex";
  if (actionsWrap) actionsWrap.classList.toggle("is-staff-only", !!isStaffMode);

  renderQuickItemStatsGrid(p);
  openModal("shopItemQuickModal");
  if (p.photo && String(p.photo).startsWith("idb:")) {
    ensureProductMediaLoaded(p.id).then((u) => {
      if (u && activeQuickItemId === p.id && document.getElementById("shopItemQuickModal")?.classList.contains("open")) {
        openShopItemQuickModal(p.id);
      }
    });
  }
}

function triggerQuickAddAnglePhoto(ev) {
  if (ev) ev.stopPropagation();
  if (isStaffMode || !activeQuickItemId) return;
  tapHaptic();
  playUiTick();
  const inp = document.getElementById("quickAddAnglePhotoInput");
  if (!inp) return;
  inp.value = "";
  inp.click();
}

function handleQuickAddAnglePhoto(ev) {
  const f = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
  if (!f || !activeQuickItemId) return;
  const p = getShop().products.find(item => item.id === activeQuickItemId);
  if (!p) return;

  compressImageFile(f, 320, async (dataUrl, visSig, aiEmb) => {
    let finalEmb = aiEmb;
    if (!finalEmb) {
      const model = await ensureAiVisionModelLoaded();
      if (model) {
        finalEmb = await computeAiEmbeddingFromDataUrl(dataUrl);
      }
    }
    mergeProductAngleSample(p, visSig, finalEmb, { forceAdd: true });
    saveState();
    playSuccessChord();
    const count = getProductAngleCount(p);
    openShopItemQuickModal(p.id);
    speak(`Angle ${count} of ${MAX_PRODUCT_AI_ANGLES} saved for ${p.name}.`);
  });
}

let photoViewerContext = "QUICK"; // "QUICK" | "FORM"

function openPhotoViewerModal(ctx = "QUICK") {
  photoViewerContext = ctx;
  let imgSrc = "";
  let title = "Product Photo";
  let sub = "";

  if (ctx === "FORM") {
    imgSrc = (tempProdPhoto && !tempProdPhoto.startsWith("idb:")) ? tempProdPhoto : "";
    const nm = (document.getElementById("prodNameInput")?.value || "").trim();
    const pr = (document.getElementById("prodSellInput")?.value || "").trim();
    title = nm || "Product Photo";
    sub = pr ? `₹${pr} / ${prodModalUnit}` : "Tap below to change or remove";
  } else {
    const p = getShop().products.find(item => item.id === activeQuickItemId);
    if (!p || !p.photo || p.photo.startsWith("idb:")) return;
    imgSrc = p.photo;
    title = p.name || "Product Photo";
    sub = `₹${p.sell} / ${p.unit || "Pcs"} • Stock: ${p.stock}`;
  }
  if (!imgSrc) return;

  tapHaptic();
  playUiTick();
  const imgEl = document.getElementById("photoViewerImg");
  const tEl = document.getElementById("photoViewerTitle");
  const sEl = document.getElementById("photoViewerSub");
  const acts = document.getElementById("photoViewerEditActions");
  if (imgEl) imgEl.src = imgSrc;
  if (tEl) tEl.innerText = title;
  if (sEl) sEl.innerText = sub;
  if (acts) acts.style.display = (ctx === "FORM") ? "flex" : "none";

  const modal = document.getElementById("photoViewerModal");
  if (modal) modal.classList.add("open");
}

function closePhotoViewerModal() {
  playUiTick();
  const modal = document.getElementById("photoViewerModal");
  if (modal) modal.classList.remove("open");
}

function onProductModalPhotoTap() {
  if (tempProdPhoto && !tempProdPhoto.startsWith("idb:")) {
    openPhotoViewerModal("FORM");
  } else {
    triggerProductModalCamera();
  }
}

function changeProductPhotoFromViewer() {
  closePhotoViewerModal();
  setTimeout(() => triggerProductModalCamera(), 80);
}

let tempProdPhotoRemoved = false;
function removeProductPhotoFromViewer() {
  tapHaptic();
  playUndoTone();
  tempProdPhoto = "";
  tempProdSmartReadImg = "";
  tempProdVisSig = null;
  tempProdAiEmb = null;
  tempProdPhotoRemoved = true;
  syncSmartReadBarVisibility("PRODUCT");
  const prev = document.getElementById("prodPhotoPreview");
  if (prev) prev.innerHTML = PROD_PHOTO_PLACEHOLDER_HTML;
  const picker = document.getElementById("prodPhotoThumbLabel");
  if (picker) picker.classList.remove("has-photo");
  closePhotoViewerModal();
}

function quickRestockActiveItem(delta) {
  if (!activeQuickItemId || !delta || delta <= 0) return;
  const p = getShop().products.find(item => item.id === activeQuickItemId);
  if (!p) return;
  tapHaptic();
  playAddChime();
  p.stock = Math.round(((Number(p.stock) || 0) + Number(delta)) * 100) / 100;
  saveState();
  renderQuickItemStatsGrid(p);
  renderAll();
}

function promptCustomRestockActiveItem() {
  if (isStaffMode || !activeQuickItemId) return;
  const p = getShop().products.find(item => item.id === activeQuickItemId);
  if (!p) return;
  openAppConfirmModal({
    title: "Add Stock",
    message: `How much stock to add to ${p.name} (${p.unit})?`,
    inputMode: true,
    inputType: "number",
    defaultValue: "10",
    placeholder: "Qty",
    confirmText: "+ Stock",
    onConfirm: (raw) => {
      const val = parseFloat(raw);
      if (!isNaN(val) && val > 0) quickRestockActiveItem(val);
    }
  });
}

function addQuickItemToBill() {
  closeModal("shopItemQuickModal");
  switchBottomTab("billing");
  addProductToCart(activeQuickItemId, 1);
}

function editQuickItemFromShop() {
  closeModal("shopItemQuickModal");
  openProductModal(activeQuickItemId);
}

function requestDeleteEditingProduct(fromSlider = false) {
  if (isStaffMode || !editingProdId) return;
  activeQuickItemId = editingProdId;
  pendingDeleteProdId = editingProdId;
  requestDeleteQuickItem(fromSlider);
}

function requestDeleteQuickItem(fromSlider = false) {
  if (isStaffMode || !activeQuickItemId) return;
  const shop = getShop();
  const item = shop.products.find(p => p.id === activeQuickItemId);
  if (!item) return;

  pendingDeleteProdId = item.id;

  // If 4-digit Owner PIN is set, require PIN verification before deleting product
  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal(
      "Confirm Delete",
      `Enter 4-Digit Owner PIN to delete "${item.name}"`,
      () => executeDeleteQuickItem()
    );
    return;
  }

  if (fromSlider) {
    executeDeleteQuickItem();
    return;
  }

  openAppConfirmModal({
    title: "Delete Product?",
    message: `"${item.name}" will be permanently deleted from your store.`,
    confirmText: "Delete",
    slideLabel: "Slide to Delete Product →",
    danger: true,
    onConfirm: () => executeDeleteQuickItem()
  });
}

function openOwnerPinVerifyModal(title, subtitle, onSuccess) {
  deletePinBuffer = "";
  pendingPinActionCallback = typeof onSuccess === "function" ? onSuccess : null;
  updateDeletePinDots();
  const titleEl = document.getElementById("deletePinTitle");
  if (titleEl) titleEl.innerText = title || "Malik PIN Confirm Karein";
  const subEl = document.getElementById("deletePinSubtitle");
  if (subEl) subEl.innerText = subtitle || "Aage badhne ke liye 4-Digit Malik PIN daalein";
  openModal("deletePinModal");
}

function pressDeletePinKey(d) {
  if (checkPinCooldown("deletePinSubtitle")) return;
  tapHaptic();
  playUiTick();
  if (deletePinBuffer.length >= 4) return;
  deletePinBuffer += d;
  updateDeletePinDots();

  if (deletePinBuffer.length === 4) {
    const expected = getShop().appPin;
    if (expected && deletePinBuffer === expected) {
      pinFailedAttempts = 0;
      const cb = pendingPinActionCallback;
      pendingPinActionCallback = null;
      deletePinBuffer = "";
      updateDeletePinDots();
      closeModal("deletePinModal");
      if (cb) cb();
      else executeDeleteQuickItem();
    } else {
      playUndoTone();
      deletePinBuffer = "";
      updateDeletePinDots();
      recordPinFailure("deletePinSubtitle", "Incorrect Owner PIN");
    }
  }
}

function clearDeletePinInput() {
  tapHaptic();
  playUiTick();
  deletePinBuffer = "";
  updateDeletePinDots();
}

function backspaceDeletePinKey() {
  tapHaptic();
  playUiTick();
  if (!deletePinBuffer.length) return;
  deletePinBuffer = deletePinBuffer.slice(0, -1);
  updateDeletePinDots();
}

function updateDeletePinDots() {
  const spans = document.querySelectorAll("#deletePinDotsDisplay span");
  spans.forEach((s, idx) => {
    if (idx < deletePinBuffer.length) s.classList.add("filled");
    else s.classList.remove("filled");
  });
}

function executeDeleteQuickItem() {
  const targetId = pendingDeleteProdId || activeQuickItemId;
  pendingDeleteProdId = null;
  if (!targetId) return;
  const shop = getShop();
  const idx = shop.products.findIndex(p => p.id === targetId);
  if (idx === -1) return;
  const item = shop.products[idx];
  markProductMediaDeleted(item.id);
  markProductCloudDeleted(item.id);
  shop.products.splice(idx, 1);
  saveState();
  closeModal("productModal");
  closeModal("shopItemQuickModal");
  renderAll();
  playDeleteSweepSound();
  speak(`${item.name} deleted.`);
}

function deleteQuickItemFromShop() {
  requestDeleteQuickItem();
}

/* ==================== CLEAN INLINE VOICE SEARCH (NO EXTRA STRIP; TAP RED MIC TO STOP) ==================== */
let activeVoiceSearchRec = null;
let activeVoiceSearchCleanup = null;
let activeVoiceSafetyTimer = null;

function stopActiveVoiceSearch() {
  clearTimeout(activeVoiceSafetyTimer);
  if (activeVoiceSearchRec) {
    const r = activeVoiceSearchRec;
    activeVoiceSearchRec = null;
    try { r.stop(); } catch (e) {}
  }
  if (activeVoiceSearchCleanup) {
    const fn = activeVoiceSearchCleanup;
    activeVoiceSearchCleanup = null;
    fn();
  }
}

function startVisualVoiceSearch(inputId, onRecognized) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speak("Is browser mein voice search support nahi hai.");
    return;
  }

  // Tap red active mic again to manually stop voice search
  if (activeVoiceSearchRec) {
    tapHaptic();
    playUiTick();
    stopActiveVoiceSearch();
    return;
  }

  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;
  const bar = inputEl.closest(".search-bar");
  const micBtn = bar ? bar.querySelector(".mic-mini") : null;
  const origPlaceholder = inputEl.placeholder;

  tapHaptic();
  playUiTick();

  inputEl.value = "";
  inputEl.placeholder = "🎙️ Sun raha hoon... item bolein";
  if (bar) bar.classList.add("voice-listening-bar");
  if (micBtn) micBtn.classList.add("voice-active");

  activeVoiceSearchCleanup = () => {
    inputEl.placeholder = origPlaceholder;
    if (bar) bar.classList.remove("voice-listening-bar");
    if (micBtn) micBtn.classList.remove("voice-active");
  };

  try {
    const rec = new SR();
    activeVoiceSearchRec = rec;
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const hinglish = toHinglishText(e.results[0][0].transcript);
      stopActiveVoiceSearch();
      inputEl.value = hinglish;
      if (onRecognized) onRecognized(hinglish);
    };
    rec.onerror = () => stopActiveVoiceSearch();
    rec.onend = () => stopActiveVoiceSearch();
    rec.start();
    activeVoiceSafetyTimer = setTimeout(stopActiveVoiceSearch, 9000);
  } catch (e) {
    stopActiveVoiceSearch();
  }
}

function voicePriceCheck() {
  startVisualVoiceSearch("shopSearchInput", (hinglish) => {
    renderMyShopCatalog();
    const match = getShop().products.find(p => isFuzzyProductMatch(p.name, hinglish));
    if (match) speak(`${match.name} ka rate ${match.sell} rupaye hai.`);
  });
}

function voiceFilterInput(id, cb) {
  startVisualVoiceSearch(id, () => {
    if (cb) cb();
  });
}

function openOfferPosterModal() { openModal("offerPosterModal"); renderOfferPosterCanvas(); }
function renderOfferPosterCanvas() {
  const shop = getShop();
  const canvas = document.getElementById("offerPosterCanvas");
  const ctx = canvas.getContext("2d");
  const title = document.getElementById("posterTitleInput").value || "SPECIAL OFFER";

  const grad = ctx.createLinearGradient(0, 0, 0, 680);
  grad.addColorStop(0, "#064e3b");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 540, 680);

  ctx.fillStyle = "#fde047";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 270, 58);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px sans-serif";
  ctx.fillText(shop.name.toUpperCase(), 270, 102);

  const featured = shop.products.filter(p => p.tag === "NEW" || p.tag === "CLEARANCE").slice(0, 4);
  const itemsToShow = featured.length >= 2 ? featured : shop.products.slice(0, 4);

  itemsToShow.forEach((p, idx) => {
    const y = 145 + idx * 112;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.roundRect(30, y, 480, 96, 16);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`${p.emoji || '🛍️'}  ${p.name}`, 52, y + 44);

    ctx.fillStyle = p.tag === "CLEARANCE" ? "#fb7185" : "#34d399";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(p.tag === "CLEARANCE" ? "CLEARANCE SALE" : "FRESH STOCK AVAILABLE", 54, y + 74);

    ctx.fillStyle = "#fde047";
    ctx.textAlign = "right";
    ctx.font = "900 30px sans-serif";
    ctx.fillText(`₹${p.sell}`, 488, y + 58);
  });

  ctx.fillStyle = "#10b981";
  ctx.fillRect(0, 615, 540, 65);
  ctx.fillStyle = "#052e16";
  ctx.textAlign = "center";
  ctx.font = "900 22px sans-serif";
  ctx.fillText(`📞 Order on WhatsApp: ${OWNER_PHONE}`, 270, 655);
}

function downloadOfferPoster() {
  const a = document.createElement("a");
  a.download = "Offer_Poster.png";
  a.href = document.getElementById("offerPosterCanvas").toDataURL("image/png");
  a.click();
  playSuccessChord();
}

/* ==================== 8. UNIFIED INLINE TOP SPLIT-SCREEN SCANNER (DUAL-ENGINE BARCODE + SWEET-SPOT AI AUTO-ADD + 1-TAP PHOTO, ZERO RESTART) ==================== */
let topUnifiedStream = null;
let topScannerRunning = false;
let topUnifiedBarcodeTimer = null;
let topUnifiedZxingTimer = null;
let topUnifiedVisualTimer = null;
let topUnifiedBarcodeBusy = false;
let topUnifiedZxingBusy = false;
let topUnifiedVisualBusy = false;
let topUnifiedNativeTick = 0;
let topUnifiedZxingTick = 0;
let topTorchOn = false;
let topUnifiedZoomLevel = 1;
let topScanCooldown = 0;
let topScanFlashTimer = null;
let topBillLastVisualId = null;
let topBillAiStreakId = null;
let topBillAiStreakCount = 0;
let topBillAiCooldowns = {};
let topBillStickyMatchesUntil = 0;
let topBillLastRenderedMatchIds = "";
let topBillScoreHistory = {};
let topBillIsQuickSnapMode = false;
let topBillQuickSnapBarcode = "";
let topBillLookupToken = 0;
let topBillPendingTimer = null;
let topBillUnknownCooldowns = {};
let topBillPreloadedInfo = null;

function setTopBillHudStatus(text, isMatchFlash = false) {
  const el = document.getElementById("topScanStatusText");
  if (!el) return;
  el.innerText = text;
  clearTimeout(topScanFlashTimer);
  if (isMatchFlash) {
    el.classList.add("match-flash");
    topScanFlashTimer = setTimeout(() => {
      el.classList.remove("match-flash");
      if (topScannerRunning && !topBillIsQuickSnapMode) {
        el.innerText = `${topUnifiedZoomLevel}x Zoom • Show next item or barcode`;
      }
    }, 1250);
  } else {
    el.classList.remove("match-flash");
  }
}

function resetTopBillQuickSnapUI(resetHud = false) {
  clearTimeout(topBillPendingTimer);
  topBillPendingTimer = null;
  topBillIsQuickSnapMode = false;
  topBillQuickSnapBarcode = "";
  topBillPreloadedInfo = null;
  const lockedPill = document.getElementById("topLockedBarcodePill");
  const reticle = document.getElementById("topBillReticleBox");
  const shutterBtn = document.getElementById("topBillShutterBtn");
  const shutterLbl = document.getElementById("topBillShutterLabel");
  const skipBtn = document.getElementById("topBillSkipPhotoBtn");

  if (lockedPill) {
    lockedPill.style.display = "none";
    lockedPill.classList.remove("is-dismissable");
    lockedPill.onclick = null;
    const oldX = lockedPill.querySelector(".scan-pill-dismiss");
    if (oldX) oldX.remove();
  }
  if (reticle) reticle.classList.remove("barcode-locked");
  if (shutterBtn) shutterBtn.classList.remove("pulse-shutter");
  if (shutterLbl) shutterLbl.innerText = "Click Photo";
  if (skipBtn) skipBtn.style.display = "none";
  if (resetHud && topScannerRunning) {
    setTopBillHudStatus(`${topUnifiedZoomLevel}x Zoom • Show barcode or product`, false);
  }
}

function dismissTopBillPendingBarcode(ev) {
  if (ev) ev.stopPropagation();
  tapHaptic();
  playUiTick();
  if (topBillQuickSnapBarcode) {
    topBillUnknownCooldowns[topBillQuickSnapBarcode] = Date.now();
  }
  topBillLookupToken++;
  resetBarcodeStability("TOP");
  resetTopBillQuickSnapUI(true);
}

function updateTopBillUnifiedZoomUI(level) {
  topUnifiedZoomLevel = level;
  [1, 2, 3].forEach(z => {
    const b = document.getElementById("topUniZoom" + z + "Btn");
    if (b) b.classList.toggle("active", z === level);
  });
}

async function setTopBillUnifiedZoom(level, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  updateTopBillUnifiedZoomUI(level);
  const track = topUnifiedStream ? topUnifiedStream.getVideoTracks()[0] : null;
  if (track) {
    await applySmartTrackFocusAndZoom(track, level);
    if (!silent) {
      setTopBillHudStatus(
        topBillIsQuickSnapMode
          ? `${level}x Zoom • Product ka photo click karein`
          : `${level}x Zoom • Barcode ya product dikhayein`
      );
    }
  }
}

async function triggerTopBillScannerTapFocus() {
  tapHaptic();
  const track = topUnifiedStream ? topUnifiedStream.getVideoTracks()[0] : null;
  if (!track || !track.applyConstraints) return;
  try {
    const caps = (typeof track.getCapabilities === "function") ? (track.getCapabilities() || {}) : {};
    if (Array.isArray(caps.focusMode)) {
      if (caps.focusMode.includes("single-shot")) {
        await track.applyConstraints({ advanced: [{ focusMode: "single-shot" }] });
      }
      if (caps.focusMode.includes("continuous")) {
        setTimeout(() => {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }, 280);
      }
    }
    setTopBillHudStatus("Focus locked...", false);
    setTimeout(() => {
      if (topScannerRunning) {
        setTopBillHudStatus(
          topBillIsQuickSnapMode
            ? `${topUnifiedZoomLevel}x Zoom • Product ka photo click karein`
            : `${topUnifiedZoomLevel}x Zoom • Show barcode or product`
        );
      }
    }, 850);
  } catch (e) {}
}

function toggleTopSplitScanner() {
  tapHaptic();
  playUiTick();
  if (topScannerRunning) closeTopSplitScanner();
  else openTopSplitScanner();
}

const TOP_SCANNER_ICON_SVG = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"></path><path d="M17 3h2a2 2 0 0 1 2 2v2"></path><path d="M21 17v2a2 2 0 0 1-2 2h-2"></path><path d="M7 21H5a2 2 0 0 1-2-2v-2"></path><line x1="7" y1="8" x2="7" y2="16"></line><line x1="11" y1="8" x2="11" y2="16"></line><line x1="15" y1="8" x2="15" y2="16"></line><line x1="17" y1="8" x2="17" y2="16"></line></svg>`;
const TOP_SCANNER_CLOSE_SVG = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

let spotlightSavedScrollY = null;

function syncSpotlightScrollLock() {
  const anyOpen =
    document.body.classList.contains("scanner-spotlight-open") ||
    document.body.classList.contains("voice-spotlight-open") ||
    document.body.classList.contains("calc-spotlight-open");
  const wasLocked = document.documentElement.classList.contains("v49-spotlight-locked");

  if (anyOpen && !wasLocked) {
    spotlightSavedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    document.documentElement.classList.add("v49-spotlight-locked");
    document.body.classList.add("v49-spotlight-locked");
    try { window.scrollTo(0, 0); } catch (e) {}
  } else if (anyOpen && wasLocked) {
    try { window.scrollTo(0, 0); } catch (e) {}
  } else if (!anyOpen && wasLocked) {
    document.documentElement.classList.remove("v49-spotlight-locked");
    document.body.classList.remove("v49-spotlight-locked");
    if (spotlightSavedScrollY !== null && spotlightSavedScrollY > 0) {
      const restoreY = spotlightSavedScrollY;
      spotlightSavedScrollY = null;
      requestAnimationFrame(() => {
        try { window.scrollTo(0, restoreY); } catch (e) {}
      });
    } else {
      spotlightSavedScrollY = null;
    }
  }
}

function syncTopScannerFabAndFocus(isOpen) {
  const billView = document.getElementById("view-billing");
  const btn = document.getElementById("toggleTopScannerBtn");
  document.body.classList.toggle("scanner-spotlight-open", !!isOpen);
  if (billView) billView.classList.toggle("scanner-focus-mode", !!isOpen);
  if (btn) {
    btn.classList.toggle("scanning-active", !!isOpen);
    btn.innerHTML = isOpen ? TOP_SCANNER_CLOSE_SVG : TOP_SCANNER_ICON_SVG;
    btn.title = isOpen ? "Close Scanner" : "Unified Barcode / AI Scan";
    btn.setAttribute("aria-label", isOpen ? "Close Scanner" : "Scan Product");
  }
  syncSpotlightScrollLock();
}

function openTopSplitScanner() {
  stopDirectVoiceBilling();
  closeHybridScanner();
  prewarmBillingAiVision();
  resetTopBillQuickSnapUI();
  const fbBar = document.getElementById("topScanFallbackBar");
  if (fbBar) fbBar.style.display = "none";
  const shutterBtn = document.getElementById("topBillShutterBtn");
  if (shutterBtn) shutterBtn.style.display = isStaffMode ? "none" : "inline-flex";
  const box = document.getElementById("topSplitScannerBox");
  if (box) box.style.display = "flex";
  syncTopScannerFabAndFocus(true);
  startTopBillUnifiedEngine(1);
}

function retryTopBillScannerCamera() {
  tapHaptic();
  playUiTick();
  const fbBar = document.getElementById("topScanFallbackBar");
  if (fbBar) fbBar.style.display = "none";
  startTopBillUnifiedEngine(topUnifiedZoomLevel || 1);
}

function retryFullScannerCamera() {
  tapHaptic();
  playUiTick();
  const fbBox = document.getElementById("fsScanFallbackBox");
  if (fbBox) fbBox.style.display = "none";
  startUnifiedCameraEngine(unifiedZoomLevel || 1);
}

async function lookupManualBarcodeIntoProductModal(code) {
  const token = ++activeBarcodeLookupToken;
  const setBanner = (cls, htmlStr) => {
    const prodMod = document.getElementById("productModal");
    if (!prodMod || !prodMod.classList.contains("open") || editingProdId) return;
    if (normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value) !== code) return;
    const banner = document.getElementById("prodScanContextBanner");
    if (banner) {
      banner.className = "prod-scan-banner show " + cls;
      banner.innerHTML = htmlStr;
    }
  };

  const prefix7 = code.slice(0, 7);
  if (INDIAN_BARCODE_PREFIXES[prefix7]) {
    const nameEl = document.getElementById("prodNameInput");
    if (nameEl && !nameEl.value.trim()) nameEl.value = INDIAN_BARCODE_PREFIXES[prefix7];
    setBanner("found", `<span>✅ Auto-detected: <strong>${escapeHtml(INDIAN_BARCODE_PREFIXES[prefix7])}</strong> • Rate daalein</span>`);
    return;
  }

  const info = await fetchUniversalBarcodeData(code);
  if (token !== activeBarcodeLookupToken) return;
  const prodMod = document.getElementById("productModal");
  if (!prodMod || !prodMod.classList.contains("open") || editingProdId) return;
  if (normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value) !== code) return;

  if (info && info.name) {
    const nameEl = document.getElementById("prodNameInput");
    if (nameEl && !nameEl.value.trim()) nameEl.value = info.name;
    if (info.imageUrl && !tempProdPhoto) {
      tempProdPhoto = info.imageUrl;
      const prev = document.getElementById("prodPhotoPreview");
      const sImg = safeImageUrl(info.imageUrl);
      if (prev && sImg) prev.innerHTML = `<img src="${escapeHtml(sImg)}" />`;
      document.getElementById("prodPhotoThumbLabel")?.classList.add("has-photo");
    }
    setBanner("found", `<span>✅ Auto-detected: <strong>${escapeHtml(info.name)}</strong> • Rate daalein</span>`);
    document.getElementById("prodSellInput")?.focus();
  } else {
    setBanner("manual", `<span>Barcode locked: <strong>${escapeHtml(code)}</strong> • Naam aur Rate daalein</span><button type="button" class="mini-btn wa" style="padding:5px 9px; font-size:11px; white-space:nowrap;" onclick="triggerProductModalCamera()">📸 Photo</button>`);
  }
}

function handleManualBarcodeSubmitted(rawCode, ctx = "BILL", prevHybridCtx = "SHOP") {
  const clean = normalizeBarcodeStr(rawCode);
  if (!clean) return;
  tapHaptic();

  // Case 1: Linking barcode directly into an open Add / Edit Product form
  if (ctx !== "BILL" && prevHybridCtx === "FORM_BARCODE") {
    playMarimbaScanMatch();
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = clean;
    tempProdBarcode = clean;
    checkProductFormBarcodeDuplicate();
    const banner = document.getElementById("prodScanContextBanner");
    if (banner) {
      banner.className = "prod-scan-banner show found";
      banner.innerHTML = `<span>Barcode linked: <strong>${escapeHtml(clean)}</strong></span>`;
    }
    return;
  }

  const matched = findProductByBarcode(clean);

  // Case 2: Make Bill Scanner -> Manual Barcode Entry
  if (ctx === "BILL" || prevHybridCtx === "BILL") {
    if (matched) {
      if (activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(matched.id, 1, { isScan: true });
      if (topScannerRunning) {
        setTopBillHudStatus(`+1 ${matched.name} • ₹${matched.sell}`, true);
      }
      speak(`${matched.name} added to bill.`);
      return;
    }
    if (isStaffMode) {
      playUndoTone();
      if (topScannerRunning) setTopBillHudStatus(`Unknown code: ${clean} • Ask Store Owner to add`);
      speak("Item not found in store. Only Store Owner can add new products.");
      return;
    }
    if (topScannerRunning) closeTopSplitScanner();
    playAttentionBell();
    openExpressBarcodeModal(clean, "BILL");
    return;
  }

  // Case 3: My Shop Scanner -> Manual Barcode Entry
  if (matched) {
    playMarimbaScanMatch();
    openShopItemQuickModal(matched.id);
    return;
  }
  if (isStaffMode) {
    playUndoTone();
    speak("Item not found in store. Only Store Owner can add new products.");
    return;
  }
  playAttentionBell();
  openProductModal(null, clean, {
    scannedCode: clean,
    checkingOnline: navigator.onLine,
    dataFound: false,
    origin: "BARCODE"
  });
  lookupManualBarcodeIntoProductModal(clean);
}

function promptManualBarcodeEntry(ctx = "BILL") {
  tapHaptic();
  playUiTick();
  const isBill = ctx === "BILL";
  const prevHybridCtx = hybridScannerContext;
  if (!isBill) closeHybridScanner();
  openAppConfirmModal({
    title: "Enter Barcode Manually",
    message: "Type or paste the barcode number printed below the stripes:",
    inputMode: true,
    inputType: "text",
    placeholder: "e.g. 8901058...",
    confirmText: "Find Item",
    onConfirm: (raw) => {
      handleManualBarcodeSubmitted(raw, isBill ? "BILL" : "SHOP", prevHybridCtx);
    }
  });
}

function stopTopBillUnifiedEnginesOnly() {
  topScannerRunning = false;
  topUnifiedBarcodeBusy = false;
  topUnifiedZxingBusy = false;
  topUnifiedVisualBusy = false;
  topTorchOn = false;
  topBillAiStreakId = null;
  topBillAiStreakCount = 0;
  topBillLastVisualId = null;
  topBillStickyMatchesUntil = 0;
  topBillLastRenderedMatchIds = "";
  topBillScoreHistory = {};
  topBillUnknownCooldowns = {};
  resetBarcodeStability("TOP");

  if (topUnifiedBarcodeTimer) {
    clearInterval(topUnifiedBarcodeTimer);
    topUnifiedBarcodeTimer = null;
  }
  if (topUnifiedZxingTimer) {
    clearInterval(topUnifiedZxingTimer);
    topUnifiedZxingTimer = null;
  }
  if (topUnifiedVisualTimer) {
    clearInterval(topUnifiedVisualTimer);
    topUnifiedVisualTimer = null;
  }

  const tBtn = document.getElementById("topTorchBtn");
  if (tBtn) tBtn.classList.remove("active");
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
  const videoEl = document.getElementById("topBillUnifiedVideo");
  if (videoEl) {
    try { videoEl.pause(); } catch (e) {}
    videoEl.srcObject = null;
  }
  if (topUnifiedStream) {
    topUnifiedStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
    topUnifiedStream = null;
  }
}

function closeTopSplitScanner() {
  topBillLookupToken++;
  clearTimeout(topScanFlashTimer);
  resetTopBillQuickSnapUI();
  stopTopBillUnifiedEnginesOnly();
  const box = document.getElementById("topSplitScannerBox");
  if (box) box.style.display = "none";
  syncTopScannerFabAndFocus(false);
}

async function toggleTopScannerTorch() {
  if (!topUnifiedStream) return;
  const track = topUnifiedStream.getVideoTracks()[0];
  if (!track || !track.applyConstraints) return;
  try {
    topTorchOn = !topTorchOn;
    await track.applyConstraints({ advanced: [{ torch: topTorchOn }] });
    const tBtn = document.getElementById("topTorchBtn");
    if (tBtn) tBtn.classList.toggle("active", topTorchOn);
  } catch (e) {}
}

async function startTopBillUnifiedEngine(initialZoom = 1) {
  stopTopBillUnifiedEnginesOnly();
  topScannerRunning = true;
  topUnifiedNativeTick = 0;
  topUnifiedZxingTick = 0;
  updateTopBillUnifiedZoomUI(initialZoom);
  setTopBillHudStatus("Starting HD camera...");

  const videoEl = document.getElementById("topBillUnifiedVideo");
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setTopBillHudStatus("Camera support nahi mila");
      return;
    }
    try {
      topUnifiedStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    } catch (e1) {
      topUnifiedStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    if (!topScannerRunning) {
      stopTopBillUnifiedEnginesOnly();
      return;
    }

    if (videoEl) {
      videoEl.srcObject = topUnifiedStream;
      await videoEl.play().catch(() => {});
    }

    const track = topUnifiedStream.getVideoTracks()[0];
    await applySmartTrackFocusAndZoom(track, initialZoom);
  } catch (e) {
    const errText = String(e && (e.name || e.message || e) || "");
    const msg = /NotAllowedError|PermissionDenied/i.test(errText)
      ? "Camera permission blocked • Allow camera or type code"
      : "Camera unavailable • Retry or type barcode manually";
    setTopBillHudStatus(msg);
    const fbBar = document.getElementById("topScanFallbackBar");
    const fbMsg = document.getElementById("topScanFallbackMsg");
    if (fbMsg) fbMsg.innerText = msg;
    if (fbBar) fbBar.style.display = "flex";
    return;
  }

  const fbBarOk = document.getElementById("topScanFallbackBar");
  if (fbBarOk) fbBarOk.style.display = "none";

  setTopBillHudStatus(`${initialZoom}x Zoom • Show barcode or product`);

  // 1A. Dual-Engine Barcode Detection: Native BarcodeDetector (raw + contrast-boosted center band)
  const nativeDet = getUnifiedBarcodeDetector();
  if (nativeDet) {
    topUnifiedBarcodeTimer = setInterval(scanTopBillBarcodeNativeFrame, 170);
  }

  // 1B. Parallel zxing-cpp WASM Web Worker (60fps off-main-thread) with html5-qrcode fallback
  ensureSecondaryBarcodeEngineReady().then((eng) => {
    if (eng && topScannerRunning) {
      clearInterval(topUnifiedZxingTimer);
      const intervalMs = eng === "WASM" ? (nativeDet ? 420 : 180) : (nativeDet ? 900 : 340);
      topUnifiedZxingTimer = setInterval(scanTopBillBarcodeFallbackFrame, intervalMs);
    }
  });

  // 2. Simultaneous Sweet-Spot AI Visual Recognition (Auto-Add + 4s Sticky Suggestions)
  ensureAiVisionModelLoaded().then(async (model) => {
    if (model) await backfillProductVisualEmbeddings();
  });
  backfillProductVisualEmbeddings();

  clearInterval(topUnifiedVisualTimer);
  topUnifiedVisualTimer = setInterval(scanTopBillVisualFrame, 550);
}

async function scanTopBillBarcodeNativeFrame() {
  // NEVER block live scanning in Make Bill even if an unknown code banner is currently visible!
  if (topUnifiedBarcodeBusy || !topScannerRunning || !topUnifiedStream) return;
  const videoEl = document.getElementById("topBillUnifiedVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  const det = getUnifiedBarcodeDetector();
  if (!det) return;

  topUnifiedBarcodeBusy = true;
  try {
    topUnifiedNativeTick++;
    const target = (topUnifiedNativeTick % 2 === 1)
      ? videoEl
      : (buildContrastBarcodeCanvas(videoEl, 0.84, 0.48, 720) || videoEl);

    const results = await det.detect(target);
    if (results && results.length > 0 && results[0].rawValue) {
      const stableCode = verifyBarcodeStability(results[0].rawValue, "TOP");
      if (stableCode) {
        const now = Date.now();
        const isKnown = !!findProductByBarcode(stableCode);
        if (isKnown || (now - topScanCooldown >= 1150)) {
          if (!isKnown || (now - topScanCooldown >= 1050)) {
            topScanCooldown = now;
            handleTopBarcodeScanned(stableCode);
          }
        }
      }
    }
  } catch (e) {}
  topUnifiedBarcodeBusy = false;
}

async function scanTopBillBarcodeFallbackFrame() {
  // NEVER block live scanning in Make Bill!
  if (topUnifiedZxingBusy || !topScannerRunning || !topUnifiedStream) return;
  if (!barcodeWasmReady && !unifiedFallbackQr) return;
  const videoEl = document.getElementById("topBillUnifiedVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;

  topUnifiedZxingBusy = true;
  try {
    topUnifiedZxingTick++;
    const isBand = (topUnifiedZxingTick % 2 === 1);
    const enhanced = buildContrastBarcodeCanvas(
      videoEl,
      isBand ? 0.86 : 0.72,
      isBand ? 0.44 : 0.72,
      720
    );
    if (!enhanced) return;

    const decoded = await decodeCanvasBestSecondaryEngine(enhanced, "bill_barcode.jpg");
    if (decoded && topScannerRunning) {
      const stableCode = verifyBarcodeStability(decoded, "TOP");
      if (stableCode) {
        const now = Date.now();
        if (now - topScanCooldown >= 1050) {
          topScanCooldown = now;
          handleTopBarcodeScanned(stableCode);
        }
      }
    }
  } catch (e) {
    // No barcode in frame — expected
  } finally {
    topUnifiedZxingBusy = false;
  }
}

function captureTopBillCenterCrop(outSize = 224, cropRatio = 0.62) {
  const videoEl = document.getElementById("topBillUnifiedVideo");
  const canvas = document.getElementById("topBillUnifiedCanvas");
  if (!videoEl || !canvas || videoEl.readyState < 2 || !videoEl.videoWidth) return null;

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const cropSide = Math.min(vw, vh) * cropRatio;
  canvas.width = outSize;
  canvas.height = outSize;
  canvas.getContext("2d").drawImage(
    videoEl,
    (vw - cropSide) / 2,
    (vh - cropSide) / 2,
    cropSide,
    cropSide,
    0,
    0,
    outSize,
    outSize
  );
  return canvas;
}

async function handleTopBarcodeScanned(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code) return;
  tapHaptic();

  const matched = findProductByBarcode(code);
  if (matched) {
    // Known product -> Cancel any stale unknown-code pill and add +1 to Parchi immediately!
    topBillLookupToken++;
    if (topBillIsQuickSnapMode) resetTopBillQuickSnapUI(false);
    addProductToCart(matched.id, 1, { isScan: true });
    setTopBillHudStatus(`+1 ${matched.name} • ₹${matched.sell}`, true);
    return;
  }

  // Cooldown same unknown code for 5.5s so it doesn't spam bells while scanner keeps scanning other items
  const now = Date.now();
  if (topBillUnknownCooldowns[code] && (now - topBillUnknownCooldowns[code]) < 5500) {
    return;
  }
  topBillUnknownCooldowns[code] = now;

  // Staff Mode security: Staff cannot add new unknown catalog items from billing scanner
  if (isStaffMode) {
    playUndoTone();
    setTopBillHudStatus(`Unknown code: ${code} • Ask Store Owner to add`);
    return;
  }

  // Non-blocking soft suggestion pill (auto-clears in 5s, 1-tap X dismiss, Barcode + AI Visual stay 100% LIVE!)
  playAttentionBell();
  clearTimeout(topBillPendingTimer);
  topBillIsQuickSnapMode = true;
  topBillQuickSnapBarcode = code;
  topBillPreloadedInfo = null;

  const token = ++topBillLookupToken;
  const lockedPill = document.getElementById("topLockedBarcodePill");
  const lockedTxt = document.getElementById("topLockedCodeText");
  const reticle = document.getElementById("topBillReticleBox");
  const shutterBtn = document.getElementById("topBillShutterBtn");
  const shutterLbl = document.getElementById("topBillShutterLabel");
  const skipBtn = document.getElementById("topBillSkipPhotoBtn");

  if (lockedTxt) lockedTxt.innerText = code;
  if (lockedPill) {
    lockedPill.style.display = "inline-flex";
    lockedPill.classList.add("is-dismissable");
    lockedPill.title = "Dismiss karein";
    lockedPill.onclick = dismissTopBillPendingBarcode;
    if (!lockedPill.querySelector(".scan-pill-dismiss")) {
      const xBtn = document.createElement("span");
      xBtn.className = "scan-pill-dismiss";
      xBtn.innerText = "✕";
      lockedPill.appendChild(xBtn);
    }
  }
  if (reticle) reticle.classList.add("barcode-locked");
  if (shutterBtn) shutterBtn.classList.add("pulse-shutter");
  if (shutterLbl) shutterLbl.innerText = "Snap Photo";
  if (skipBtn) skipBtn.style.display = "inline-flex";

  setTopBillHudStatus(`Naya code: ${code} • Snap/Add karein ya agla item dikhayein`);

  // Auto-dismiss after 5 seconds if user ignores it & keeps billing other items
  topBillPendingTimer = setTimeout(() => {
    if (topScannerRunning && topBillIsQuickSnapMode && topBillQuickSnapBarcode === code) {
      topBillLookupToken++;
      resetTopBillQuickSnapUI(true);
    }
  }, 5000);

  // Non-intrusive background lookup: pre-fills name if user taps Snap/Skip, WITHOUT hijacking the live scanner!
  const prefix7 = code.slice(0, 7);
  if (INDIAN_BARCODE_PREFIXES[prefix7]) {
    topBillPreloadedInfo = { name: INDIAN_BARCODE_PREFIXES[prefix7], price: "", unit: "Pcs", imageUrl: "" };
    setTopBillHudStatus(`Naya item: ${INDIAN_BARCODE_PREFIXES[prefix7]} • Snap ya Skip dabayein`);
    return;
  }

  const info = await fetchUniversalBarcodeData(code);
  if (token !== topBillLookupToken) return;
  if (!topScannerRunning || !topBillIsQuickSnapMode || topBillQuickSnapBarcode !== code) return;

  if (info && info.name) {
    topBillPreloadedInfo = info;
    setTopBillHudStatus(`Naya item: ${info.name} • Snap ya Skip dabayein`);
  }
}

async function onTopBillShutterClick() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playAddChime();
  topBillLookupToken++;
  const lockedCode = topBillIsQuickSnapMode ? topBillQuickSnapBarcode : "";
  const preInfo = topBillPreloadedInfo;

  const hiResCanvas = captureTopBillCenterCrop(640, 0.78);
  let capturedSmartReadUrl = "";
  if (hiResCanvas) {
    try { capturedSmartReadUrl = hiResCanvas.toDataURL("image/jpeg", 0.84); } catch (e) {}
  }

  const aiCanvas = captureTopBillCenterCrop(224, 0.64);
  let capturedUrl = "";
  let capturedVis = null;
  let capturedEmb = null;

  if (aiCanvas) {
    capturedVis = computeVisualSignatureFromSource(aiCanvas);
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 320;
    thumbCanvas.height = 320;
    thumbCanvas.getContext("2d").drawImage(aiCanvas, 0, 0, 320, 320);
    capturedUrl = encodeCanvasSmartWebp(thumbCanvas, 0.72);
    if (aiVisionModel) {
      capturedEmb = await extractAiEmbeddingAsync(aiCanvas);
    }
  }

  closeTopSplitScanner();
  openProductModal(null, lockedCode, {
    scannedCode: lockedCode,
    autoName: preInfo ? (preInfo.name || "") : "",
    autoSell: preInfo ? (preInfo.price || "") : "",
    autoUnit: preInfo ? (preInfo.unit || "Pcs") : "Pcs",
    autoImageUrl: capturedUrl || (preInfo ? (preInfo.imageUrl || "") : ""),
    autoSmartReadUrl: capturedSmartReadUrl || capturedUrl,
    autoVisSig: capturedVis,
    autoAiEmb: capturedEmb,
    photoCaptured: !!capturedUrl,
    dataFound: !!(preInfo && preInfo.name),
    origin: "BILL_SCAN"
  });
}

function skipTopBillQuickSnap() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playUiTick();
  const lockedCode = topBillQuickSnapBarcode;
  closeTopSplitScanner();
  openExpressBarcodeModal(lockedCode, "BILL");
}

async function scanTopBillVisualFrame() {
  if (topUnifiedVisualBusy || !topUnifiedStream || !topScannerRunning) return;
  const photoProducts = getShop().products.filter(p => !!p.photo);
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (!photoProducts.length) {
    if (matchesStrip) { matchesStrip.style.display = "none"; matchesStrip.innerHTML = ""; }
    return;
  }

  const canvas = captureTopBillCenterCrop(224, 0.50);
  if (!canvas) return;

  const now = Date.now();
  if (!hasEnoughVisualContrast(canvas)) {
    topBillScoreHistory = {};
    topBillAiStreakId = null;
    topBillAiStreakCount = 0;
    if (matchesStrip && now > topBillStickyMatchesUntil) {
      topBillLastVisualId = null;
      topBillLastRenderedMatchIds = "";
      matchesStrip.style.display = "none";
      matchesStrip.innerHTML = "";
    }
    return;
  }

  topUnifiedVisualBusy = true;
  try {
    const frameVisSig = computeVisualSignatureFromSource(canvas);
    const frameAiEmb = aiVisionModel ? await extractAiEmbeddingAsync(canvas) : null;
    if (!topScannerRunning) return;
    lastTopBillFrameSample = { visSig: frameVisSig, aiEmb: frameAiEmb, at: Date.now() };

    const scored = [];
    const nextHistory = {};
    for (const p of photoProducts) {
      const { rawScore, aiScore, usedAi } = scoreProductMultiAngle(p, frameVisSig, frameAiEmb);

      const prevScore = topBillScoreHistory[p.id];
      const smoothScore = prevScore !== undefined
        ? Math.round(prevScore * 0.35 + rawScore * 0.65)
        : rawScore;
      nextHistory[p.id] = smoothScore;
      scored.push({ p, score: Math.min(99, smoothScore), aiScore, usedAi });
    }
    topBillScoreHistory = nextHistory;

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
    const second = scored[1];
    const margin = (best && second) ? (best.score - second.score) : 99;

    // 1. High-Confidence Instant Auto-Add (>=86% combined & >=84% AI, 2 steady frames)
    const isHighConfidence = best && (best.usedAi
      ? (best.score >= 86 && best.aiScore >= 84 && (margin >= 5 || best.score >= 92))
      : (best.score >= 88 && (margin >= 6 || best.score >= 93)));

    if (isHighConfidence) {
      if (topBillAiStreakId === best.p.id) topBillAiStreakCount++;
      else { topBillAiStreakId = best.p.id; topBillAiStreakCount = 1; }

      const lastAddedAt = topBillAiCooldowns[best.p.id] || 0;
      if (topBillAiStreakCount >= 2 && (now - lastAddedAt) >= 2800) {
        topBillAiCooldowns[best.p.id] = now;
        topBillAiStreakId = null;
        topBillAiStreakCount = 0;
        topBillStickyMatchesUntil = 0;
        topBillLastRenderedMatchIds = "";
        if (topBillIsQuickSnapMode) { topBillLookupToken++; resetTopBillQuickSnapUI(false); }
        addProductToCart(best.p.id, 1, { isScan: true });
        setTopBillHudStatus(`+1 ${best.p.name} • ₹${best.p.sell}`, true);
        if (matchesStrip) {
          matchesStrip.style.display = "none";
          matchesStrip.innerHTML = "";
        }
        return;
      }
    } else {
      topBillAiStreakId = null;
      topBillAiStreakCount = 0;
    }

    // 2. Sweet-Spot 4-Second Sticky Suggestions (>=83% AI / >=86% color) — zero background false matches!
    const passesSuggestion = best && (best.usedAi
      ? (best.score >= 83 && best.aiScore >= 82)
      : (best.score >= 86));

    if (!matchesStrip) return;
    if (!passesSuggestion) {
      if (now > topBillStickyMatchesUntil) {
        topBillLastVisualId = null;
        topBillLastRenderedMatchIds = "";
        matchesStrip.style.display = "none";
        matchesStrip.innerHTML = "";
      }
      return;
    }

    const matches = scored
      .filter((m, idx) => idx === 0 || (
        m.score >= 82 &&
        (best.score - m.score) <= 4 &&
        (!m.usedAi || m.aiScore >= 81)
      ))
      .slice(0, 2);

    topBillStickyMatchesUntil = now + 4000;
    if (best.p.id !== topBillLastVisualId) {
      topBillLastVisualId = best.p.id;
      playUiTick();
    }

    const idsKey = matches.map(m => m.p.id).join("|");
    matchesStrip.style.display = "flex";
    if (idsKey === topBillLastRenderedMatchIds && matchesStrip.children.length === matches.length) {
      return;
    }
    topBillLastRenderedMatchIds = idsKey;

    matchesStrip.innerHTML = matches.map(m => `
      <button type="button" class="bill-ai-match-chip" onclick="quickAddTopBillAiMatch('${escapeHtml(m.p.id)}')">
        <span class="bill-ai-match-thumb">${renderProductVisual(m.p, false)}</span>
        <span class="bill-ai-match-info">
          <strong>${escapeHtml(m.p.name)}</strong>
          <small>₹${m.p.sell} • ${m.score}%</small>
        </span>
        <span class="bill-ai-add-tag">+ Add</span>
      </button>
    `).join("");
  } finally {
    topUnifiedVisualBusy = false;
  }
}

function quickAddTopBillAiMatch(prodId) {
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  // Auto-Learn: silently save this distinct angle into product's multi-angle AI vault (up to 5 angles)
  if (!isStaffMode && lastTopBillFrameSample && (Date.now() - lastTopBillFrameSample.at) <= 6000) {
    if (mergeProductAngleSample(prod, lastTopBillFrameSample.visSig, lastTopBillFrameSample.aiEmb)) {
      saveState();
    }
  }
  topBillAiCooldowns[prodId] = Date.now();
  topBillAiStreakId = null;
  topBillAiStreakCount = 0;
  topBillStickyMatchesUntil = 0;
  topBillLastRenderedMatchIds = "";
  if (topBillIsQuickSnapMode) { topBillLookupToken++; resetTopBillQuickSnapUI(false); }
  addProductToCart(prod.id, 1, { isScan: true });
  setTopBillHudStatus(`+1 ${prod.name} • ₹${prod.sell}`, true);
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
}

const INDIAN_BARCODE_PREFIXES = {
  "8901058": "Maggi Masala Noodles",
  "8901063": "Parle-G Biscuits",
  "8901030": "HUL Personal / Home Care",
  "8901491": "Lay's / Kurkure Pack",
  "8901725": "ITC Aashirvaad / Sunfeast",
  "8901262": "Amul Dairy Product",
  "8901138": "Dettol Hygiene Product",
  "8904063": "Haldiram's Namkeen",
  "8901764": "Cold Drink Bottle",
  "8902080": "Britannia Biscuits",
  "8901396": "Colgate Toothpaste",
  "8901157": "Dabur Ayurvedic Product",
  "8901207": "Marico Parachute / Saffola"
};

let activeExpressBarcode = "";
let expressPhotoDataUrl = "";
let expressSmartReadImg = "";
let expressPhotoVisSig = null;
let expressPhotoAiEmb = null;
let expressLookupToken = 0;

const EXPRESS_PHOTO_PLACEHOLDER_HTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg><span>Photo</span>`;

async function lookupBarcodeProductName(code) {
  const token = ++expressLookupToken;
  const statusEl = document.getElementById("expressLookupStatus");
  const nameInput = document.getElementById("expressProdNameInput");

  const prefix7 = code.slice(0, 7);
  if (INDIAN_BARCODE_PREFIXES[prefix7]) {
    if (nameInput && !nameInput.value.trim()) nameInput.value = INDIAN_BARCODE_PREFIXES[prefix7];
    if (statusEl) {
      statusEl.className = "prod-scan-banner show found";
      statusEl.innerText = `✅ Auto-detected: ${INDIAN_BARCODE_PREFIXES[prefix7]}`;
    }
    return;
  }

  const info = await fetchUniversalBarcodeData(code);
  if (token !== expressLookupToken) return;
  if (info && info.name) {
    if (nameInput && !nameInput.value.trim()) nameInput.value = info.name;
    if (info.imageUrl && !expressPhotoDataUrl) {
      expressPhotoDataUrl = info.imageUrl;
      const thumb = document.getElementById("expressPhotoThumb");
      const sImg = safeImageUrl(info.imageUrl);
      if (thumb && sImg) thumb.innerHTML = `<img src="${escapeHtml(sImg)}" />`;
    }
    if (statusEl) {
      statusEl.className = "prod-scan-banner show found";
      statusEl.innerText = `✅ Auto-detected: ${info.name}`;
    }
    return;
  }

  if (statusEl) {
    statusEl.className = "prod-scan-banner show manual";
    statusEl.innerText = "Online naam nahi mila • Rate daal kar turant bill mein jodein";
  }
}

function openExpressBarcodeModal(code, sourceCtx = "BILL") {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  const cleanCode = normalizeBarcodeStr(code);
  const dup = findProductByBarcode(cleanCode);
  if (dup) {
    playMarimbaScanMatch();
    if (sourceCtx === "BILL") {
      if (activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(dup.id, 1, { isScan: true });
    } else {
      openShopItemQuickModal(dup.id);
    }
    return;
  }

  expressBarcodeContext = sourceCtx;
  activeExpressBarcode = cleanCode;
  expressPhotoDataUrl = "";
  expressSmartReadImg = "";
  expressPhotoVisSig = null;
  expressPhotoAiEmb = null;
  syncSmartReadBarVisibility("EXPRESS");

  document.getElementById("expressBarcodeBadge").innerText = cleanCode;
  document.getElementById("expressProdNameInput").value = "";
  document.getElementById("expressSellPriceInput").value = "";
  document.getElementById("expressPhotoThumb").innerHTML = EXPRESS_PHOTO_PLACEHOLDER_HTML;
  const st = document.getElementById("expressLookupStatus");
  if (st) {
    st.className = "prod-scan-banner show checking shimmer-pulse";
    st.innerText = "Checking online product database...";
  }

  const okLbl = document.getElementById("expressConfirmLabel");
  if (okLbl) {
    okLbl.innerText = sourceCtx === "SHOP" ? "Add to Store" : "Add to Bill";
  }

  openModal("expressBarcodeModal");
  lookupBarcodeProductName(cleanCode);

  setTimeout(() => {
    document.getElementById("expressSellPriceInput").focus();
  }, 180);
}

function handleExpressBarcodePhoto(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 128, (url, sig, emb, smartUrl) => {
    expressPhotoDataUrl = url;
    expressSmartReadImg = smartUrl || url;
    expressPhotoVisSig = sig;
    expressPhotoAiEmb = emb;
    document.getElementById("expressPhotoThumb").innerHTML = `<img src="${url}" />`;
    syncSmartReadBarVisibility("EXPRESS");
    playAddChime();
    setTimeout(() => {
      document.getElementById("expressSellPriceInput").focus();
    }, 120);
  });
}

function confirmExpressBarcodeItem() {
  if (isStaffMode) {
    closeModal("expressBarcodeModal");
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  // Duplicate guard: if barcode already exists in store, reuse it cleanly!
  const existingProd = findProductByBarcode(activeExpressBarcode);
  if (existingProd) {
    closeModal("expressBarcodeModal");
    if (expressBarcodeContext === "SHOP") {
      openShopItemQuickModal(existingProd.id);
    } else {
      if (activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(existingProd.id, 1, { isScan: true });
    }
    return;
  }

  const sell = Number(document.getElementById("expressSellPriceInput").value);
  if (!sell || sell <= 0) {
    document.getElementById("expressSellPriceInput").focus();
    return;
  }

  const shop = getShop();
  const typedName = toHinglishText(document.getElementById("expressProdNameInput").value.trim());
  const finalName = typedName || activeExpressBarcode || "Barcode Item";

  const newProd = {
    id: "prod_" + Date.now(),
    name: finalName,
    emoji: "📦",
    photo: expressPhotoDataUrl,
    visSig: expressPhotoVisSig,
    aiEmb: expressPhotoAiEmb,
    buy: 0,
    sell,
    stock: 20,
    unit: "Pcs",
    tag: "NONE",
    gstRate: shop.gstEnabled ? (shop.defaultGstRate || 5) : 0,
    alertLimit: 5,
    barcode: activeExpressBarcode,
    isDemo: false
  };

  shop.products.unshift(newProd);
  if (newProd.photo || newProd.aiEmb) markProductMediaDirty(newProd.id);
  saveState();
  closeModal("expressBarcodeModal");

  if (expressBarcodeContext === "SHOP") {
    renderAll();
    playAddChime();
    speak(`${finalName} store mein save ho gaya.`);
    return;
  }

  if (activeViewName !== "billing") switchBottomTab("billing");
  addProductToCart(newProd.id, 1, { isScan: true });
  renderAll();
}

/* ==================== 9. PAUSE-TOLERANT CONTINUOUS MULTI-ITEM VOICE BILLING (EN-IN + HINGLISH) ==================== */
let directVoiceRec = null;
let voiceKeepAliveActive = false;
let voiceSilenceTimer = null;
let voiceMaxDurationTimer = null;
let voiceRestartTimer = null;
let voiceBillFinalizedIndex = -1;
let voiceBillLastAddedKey = "";
let voiceBillLastAddedAt = 0;

function onSpotlightDarkLayerClick() {
  // Never dismiss Calculator via backdrop tap (closes only via X); smoothly dismiss Voice Spotlight on backdrop tap
  if (document.body.classList.contains("calc-spotlight-open")) return;
  if (document.body.classList.contains("voice-spotlight-open")) {
    tapHaptic();
    playUiTick();
    stopDirectVoiceBilling();
  }
}

function syncBillingStatusRow() {
  const shop = getShop();
  const isBilling = activeViewName === "billing";
  const showLoyalty = !!(isBilling && cart.length > 0 && shop.loyaltyEnabled);
  const showVoice = !!(isBilling && voiceKeepAliveActive);

  const row = document.getElementById("mpPtsFloatRow");
  const ptsBtn = document.getElementById("checkoutPtsToggleBtn");
  const ptsLbl = document.getElementById("checkoutPtsLabel");
  const voiceStrip = document.getElementById("liveVoiceStrip");
  const billView = document.getElementById("view-billing");

  if (row) {
    row.style.display = (showLoyalty || showVoice) ? "flex" : "none";
    row.classList.toggle("has-both", showLoyalty && showVoice);
  }
  if (ptsBtn) {
    ptsBtn.style.display = showLoyalty ? "inline-flex" : "none";
    ptsBtn.className = "pts-mini-pill mp-pts-chip v40-pts-chip" + (isLoyaltyDrawerOpen ? " active" : "");
  }
  if (ptsLbl) {
    ptsLbl.innerText = (showLoyalty && showVoice) ? "Pts" : t("lbl_loyalty_pts", "Loyalty Pts");
  }
  if (voiceStrip) {
    voiceStrip.classList.toggle("active", showVoice);
  }

  document.body.classList.toggle("voice-spotlight-open", showVoice);
  if (billView) {
    billView.classList.toggle("voice-focus-mode", showVoice);
  }
  syncSpotlightScrollLock();
}

function syncBillingFabVoiceOffset() {
  const billFab = document.getElementById("billingFloatingTools");
  if (billFab) billFab.classList.toggle("has-voice", !!voiceKeepAliveActive);
  syncBillingStatusRow();
}

let voiceHoldToTalkActive = false;
let voiceHoldPressTimer = null;
let voiceHoldSuppressClickUntil = 0;
let voiceHoldReleaseTailTimer = null;
let voiceHoldPointerId = null;

// Step 2: WebRTC Noise-Suppressed Hold-to-Talk Cloud Recorder (Groq Whisper / Sarvam Hinglish)
let cloudVoiceRecorder = null;
let cloudVoiceStream = null;
let cloudVoiceChunks = [];
let cloudVoiceRecordingActive = false;
let cloudVoiceStartedAt = 0;
let cloudVoiceAutoStopTimer = null;

function getCloudVoiceMode() {
  const m = getShop().cloudVoiceMode || "OFF";
  return ["OFF", "AUTO", "GROQ", "SARVAM"].includes(m) ? m : "OFF";
}

function canUseCloudHoldToTalk() {
  const mode = getCloudVoiceMode();
  if (mode === "OFF") return false;
  if (!cloudFn || !navigator.onLine) return false;
  if (!auth || !auth.currentUser) return false;
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return false;
  }
  return true;
}

function getBestRecorderMimeType() {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus"
  ];
  if (typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function") {
    for (const mt of candidates) {
      if (MediaRecorder.isTypeSupported(mt)) return mt;
    }
  }
  return "";
}

function blobToBase64String(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function releaseCloudVoiceMediaHandles() {
  clearTimeout(cloudVoiceAutoStopTimer);
  cloudVoiceRecordingActive = false;
  if (cloudVoiceStream) {
    cloudVoiceStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
    cloudVoiceStream = null;
  }
  cloudVoiceRecorder = null;
}

async function startCloudHoldToTalkRecording() {
  const btn = document.getElementById("directVoiceMicBtn");
  if (topScannerRunning) closeTopSplitScanner();
  setMorphPayOpen(false, true);

  try {
    cloudVoiceStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        noiseSuppression: true,
        echoCancellation: true,
        autoGainControl: true,
        channelCount: 1
      },
      video: false
    });
  } catch (err) {
    // Mic permission denied or WebRTC unavailable -> gracefully fall back to browser Hold-to-Talk
    if (btn) btn.classList.remove("is-cloud-recording");
    triggerDirectVoiceBilling({ holdMode: true });
    return;
  }

  // If user already released finger while mic was opening, abort cleanly
  if (!voiceHoldToTalkActive) {
    releaseCloudVoiceMediaHandles();
    if (btn) btn.classList.remove("is-cloud-recording", "is-holding-mic");
    return;
  }

  const mimeType = getBestRecorderMimeType();
  cloudVoiceChunks = [];
  try {
    cloudVoiceRecorder = mimeType
      ? new MediaRecorder(cloudVoiceStream, { mimeType, audioBitsPerSecond: 24000 })
      : new MediaRecorder(cloudVoiceStream);
  } catch (e) {
    releaseCloudVoiceMediaHandles();
    if (btn) btn.classList.remove("is-cloud-recording");
    triggerDirectVoiceBilling({ holdMode: true });
    return;
  }

  cloudVoiceRecordingActive = true;
  cloudVoiceStartedAt = Date.now();
  voiceKeepAliveActive = true;
  if (btn) btn.classList.add("listening", "is-cloud-recording");
  syncBillingFabVoiceOffset();

  const statusEl = document.getElementById("liveVoiceStatusText");
  const modeLbl = getCloudVoiceMode() === "SARVAM" ? "Sarvam" : (getCloudVoiceMode() === "GROQ" ? "Groq" : "Cloud");
  if (statusEl) statusEl.innerText = `Noise-Clear (${modeLbl}) • Hold & speak...`;
  startLiveVoiceWaveTimer();

  cloudVoiceRecorder.ondataavailable = (ev) => {
    if (ev && ev.data && ev.data.size > 0) cloudVoiceChunks.push(ev.data);
  };

  cloudVoiceRecorder.onstop = async () => {
    const durMs = Date.now() - cloudVoiceStartedAt;
    const chunksCopy = cloudVoiceChunks.slice();
    const recMime = (cloudVoiceRecorder && cloudVoiceRecorder.mimeType) || mimeType || "audio/webm";
    releaseCloudVoiceMediaHandles();

    const mBtn = document.getElementById("directVoiceMicBtn");
    if (mBtn) mBtn.classList.remove("is-cloud-recording", "is-holding-mic");

    if (!chunksCopy.length || durMs < 280) {
      voiceKeepAliveActive = false;
      cleanupVoiceUI();
      return;
    }

    const stEl = document.getElementById("liveVoiceStatusText");
    if (stEl) stEl.innerText = "Transcribing cleanly...";

    try {
      const audioBlob = new Blob(chunksCopy, { type: recMime });
      const dataUrl = await blobToBase64String(audioBlob);
      const catalogHints = (getShop().products || []).slice(0, 25).map(p => p.name).filter(Boolean);
      const sttCall = cloudFn.httpsCallable("transcribeRetailVoice");
      const res = await sttCall({
        audioBase64: dataUrl,
        mimeType: recMime,
        provider: getCloudVoiceMode(),
        catalogHints
      });
      const transcript = String((res && res.data && res.data.transcript) || "").trim();
      const usedProv = (res && res.data && res.data.provider) === "sarvam" ? "Sarvam" : "Groq";

      if (transcript) {
        const added = parseAndAddVoiceItems(transcript);
        if (stEl) {
          stEl.innerText = added.length
            ? `✅ ${usedProv}: ${added.join(", ")}`
            : `${usedProv} heard: "${toHinglishText(transcript)}"`;
        }
        setTimeout(() => {
          if (!cloudVoiceRecordingActive && !directVoiceRec) {
            voiceKeepAliveActive = false;
            cleanupVoiceUI();
          }
        }, 1600);
      } else {
        if (stEl) stEl.innerText = "No speech detected • Hold & speak again";
        setTimeout(() => {
          if (!cloudVoiceRecordingActive && !directVoiceRec) {
            voiceKeepAliveActive = false;
            cleanupVoiceUI();
          }
        }, 1200);
      }
    } catch (err) {
      playErrorThump();
      if (stEl) stEl.innerText = (err && err.message) ? String(err.message) : "Cloud voice unavailable • Try tap mode";
      setTimeout(() => {
        if (!cloudVoiceRecordingActive && !directVoiceRec) {
          voiceKeepAliveActive = false;
          cleanupVoiceUI();
        }
      }, 1800);
    }
  };

  cloudVoiceRecorder.start();
  // Safety cap at 14 seconds so audio payload always stays tiny (< 45 KB)
  clearTimeout(cloudVoiceAutoStopTimer);
  cloudVoiceAutoStopTimer = setTimeout(() => {
    if (cloudVoiceRecordingActive) stopCloudHoldToTalkRecording();
  }, 14000);
}

function stopCloudHoldToTalkRecording() {
  clearTimeout(cloudVoiceAutoStopTimer);
  if (cloudVoiceRecorder && cloudVoiceRecorder.state === "recording") {
    try { cloudVoiceRecorder.stop(); } catch (e) {
      releaseCloudVoiceMediaHandles();
      voiceKeepAliveActive = false;
      cleanupVoiceUI();
    }
  } else {
    releaseCloudVoiceMediaHandles();
  }
}

function initHoldToTalkVoiceButton() {
  const btn = document.getElementById("directVoiceMicBtn");
  if (!btn || btn.dataset.httWired === "1") return;
  btn.dataset.httWired = "1";

  btn.addEventListener("contextmenu", (ev) => ev.preventDefault());

  btn.addEventListener("pointerdown", (ev) => {
    if (ev.button && ev.button !== 0) return;
    if (voiceKeepAliveActive || cloudVoiceRecordingActive) return;
    voiceHoldPointerId = ev.pointerId;
    clearTimeout(voiceHoldPressTimer);
    clearTimeout(voiceHoldReleaseTailTimer);
    voiceHoldPressTimer = setTimeout(() => {
      voiceHoldPressTimer = null;
      voiceHoldToTalkActive = true;
      voiceHoldSuppressClickUntil = Date.now() + 700;
      tapHaptic(16);
      if (canUseCloudHoldToTalk()) {
        btn.classList.add("is-holding-mic", "is-cloud-recording");
        startCloudHoldToTalkRecording();
      } else {
        btn.classList.add("is-holding-mic");
        triggerDirectVoiceBilling({ holdMode: true });
      }
    }, 240);
  });

  const finishHoldRelease = (ev) => {
    if (voiceHoldPointerId !== null && ev && ev.pointerId !== undefined && ev.pointerId !== voiceHoldPointerId) {
      return;
    }
    voiceHoldPointerId = null;
    if (voiceHoldPressTimer) {
      clearTimeout(voiceHoldPressTimer);
      voiceHoldPressTimer = null;
      return; // Short tap -> handled by onDirectVoiceMicClick()
    }
    if (voiceHoldToTalkActive) {
      voiceHoldToTalkActive = false;
      voiceHoldSuppressClickUntil = Date.now() + 550;
      btn.classList.remove("is-holding-mic");
      tapHaptic(10);

      if (cloudVoiceRecordingActive) {
        stopCloudHoldToTalkRecording();
        return;
      }

      const statusEl = document.getElementById("liveVoiceStatusText");
      if (statusEl && voiceKeepAliveActive) {
        statusEl.innerText = "Finishing voice...";
      }
      // Small 420ms tail lets browser deliver the final recognized word cleanly before stopping
      clearTimeout(voiceHoldReleaseTailTimer);
      voiceHoldReleaseTailTimer = setTimeout(() => {
        if (voiceKeepAliveActive) stopDirectVoiceBilling();
      }, 420);
    }
  };

  btn.addEventListener("pointerup", finishHoldRelease);
  btn.addEventListener("pointercancel", finishHoldRelease);
  window.addEventListener("pointerup", finishHoldRelease);
}

function onDirectVoiceMicClick(ev) {
  if (Date.now() < voiceHoldSuppressClickUntil) {
    if (ev) ev.preventDefault();
    return;
  }
  triggerDirectVoiceBilling({ holdMode: false });
}

function triggerDirectVoiceBilling(opts = {}) {
  const isHoldMode = !!(opts && opts.holdMode);
  tapHaptic();
  playUiTick();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    voiceHoldToTalkActive = false;
    document.getElementById("directVoiceMicBtn")?.classList.remove("is-holding-mic");
    openAppConfirmModal({
      title: "Quick Type Items",
      message: "Voice mic is not supported in this browser. Type items to add (e.g. 2 Parle, 500g Sugar):",
      inputMode: true,
      inputType: "text",
      placeholder: "2 Parle, 500g Sugar",
      confirmText: "Add to Bill",
      onConfirm: (t) => {
        if (t && String(t).trim()) parseAndAddVoiceItems(String(t).trim());
      }
    });
    return;
  }
  if (voiceKeepAliveActive) {
    stopDirectVoiceBilling();
    return;
  }

  if (topScannerRunning) closeTopSplitScanner();
  setMorphPayOpen(false, true);

  voiceKeepAliveActive = true;
  voiceBillLastAddedKey = "";
  voiceBillLastAddedAt = 0;
  document.getElementById("directVoiceMicBtn")?.classList.add("listening");
  syncBillingFabVoiceOffset();

  const statusEl = document.getElementById("liveVoiceStatusText");
  if (statusEl) {
    statusEl.innerText = isHoldMode
      ? 'Hold & speak... release to add'
      : 'Listening... e.g. "2 Parle, 500g Sugar"';
  }
  startLiveVoiceWaveTimer();

  resetBillingVoiceSilenceTimer(isHoldMode ? 12000 : 7000);
  clearTimeout(voiceMaxDurationTimer);
  voiceMaxDurationTimer = setTimeout(stopDirectVoiceBilling, 30000);
  startVoiceLoop(SR);
}

function resetBillingVoiceSilenceTimer(ms) {
  clearTimeout(voiceSilenceTimer);
  voiceSilenceTimer = setTimeout(() => {
    if (voiceKeepAliveActive) stopDirectVoiceBilling();
  }, ms);
}

function startVoiceLoop(SR) {
  if (!voiceKeepAliveActive) return;
  voiceBillFinalizedIndex = -1;

  try {
    const rec = new SR();
    directVoiceRec = rec;
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      if (!voiceKeepAliveActive) return;
      const statusEl = document.getElementById("liveVoiceStatusText");
      let interimBuf = "";

      for (let i = Math.max(0, e.resultIndex || 0); i < e.results.length; i++) {
        const res = e.results[i];
        const txt = (res[0]?.transcript || "").trim();
        if (!txt) continue;

        resetBillingVoiceSilenceTimer(4200);

        if (res.isFinal && i > voiceBillFinalizedIndex) {
          voiceBillFinalizedIndex = i;

          const stopReq = PROD_VOICE_STOP_RE.test(txt);
          const cleanSpoken = stopReq ? txt.replace(PROD_VOICE_STOP_RE, "").trim() : txt;

          if (cleanSpoken) {
            const normKey = cleanSpoken.toLowerCase();
            const now = Date.now();
            if (!(normKey === voiceBillLastAddedKey && (now - voiceBillLastAddedAt) < 1600)) {
              voiceBillLastAddedKey = normKey;
              voiceBillLastAddedAt = now;
              const addedSummary = parseAndAddVoiceItems(cleanSpoken);
              if (statusEl) {
                statusEl.innerText = addedSummary.length
                  ? `✅ Added: ${addedSummary.join(", ")}`
                  : `Heard: "${toHinglishText(cleanSpoken)}" (no match)`;
              }
            }
          }

          if (stopReq) {
            stopDirectVoiceBilling();
            return;
          }
        } else if (!res.isFinal) {
          interimBuf += txt + " ";
        }
      }

      if (interimBuf.trim() && statusEl) {
        statusEl.innerText = `🎙️ ${interimBuf.trim()}`;
        pulseLiquidVoiceWave("liveVoiceWaveBars");
      }
    };

    rec.onerror = (ev) => {
      if (!voiceKeepAliveActive) return;
      const err = ev && ev.error ? ev.error : "";
      if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
        stopDirectVoiceBilling();
        speak("Mic permission allow karein.");
      }
    };

    rec.onend = () => {
      if (!voiceKeepAliveActive) {
        cleanupVoiceUI();
        return;
      }
      // Keep mic silently alive if Android drops recognition during a short pause
      clearTimeout(voiceRestartTimer);
      voiceRestartTimer = setTimeout(() => {
        if (voiceKeepAliveActive) startVoiceLoop(SR);
      }, 140);
    };

    rec.start();
  } catch (e) {
    stopDirectVoiceBilling();
  }
}

function stopDirectVoiceBilling() {
  if (cloudVoiceRecordingActive) {
    cloudVoiceChunks = [];
    if (cloudVoiceRecorder) {
      try { cloudVoiceRecorder.onstop = null; cloudVoiceRecorder.stop(); } catch (e) {}
    }
    releaseCloudVoiceMediaHandles();
  }
  voiceKeepAliveActive = false;
  clearTimeout(voiceSilenceTimer);
  clearTimeout(voiceMaxDurationTimer);
  clearTimeout(voiceRestartTimer);
  if (directVoiceRec) {
    const r = directVoiceRec;
    directVoiceRec = null;
    try { r.onresult = null; r.onerror = null; r.onend = null; r.stop(); } catch (e) {}
  }
  cleanupVoiceUI();
}

function cleanupVoiceUI() {
  stopLiveVoiceWaveTimer();
  voiceHoldToTalkActive = false;
  clearTimeout(voiceHoldPressTimer);
  clearTimeout(voiceHoldReleaseTailTimer);
  document.getElementById("liveVoiceStrip")?.classList.remove("active");
  const mBtn = document.getElementById("directVoiceMicBtn");
  if (mBtn) mBtn.classList.remove("listening", "is-holding-mic", "is-cloud-recording");
  syncBillingFabVoiceOffset();
}

const VOICE_QTY_WORDS = {
  "ek": 1, "one": 1, "a": 1, "do": 2, "two": 2, "teen": 3, "three": 3,
  "char": 4, "chaar": 4, "four": 4, "panch": 5, "paanch": 5, "five": 5,
  "chhe": 6, "chhah": 6, "six": 6, "saat": 7, "sat": 7, "seven": 7,
  "aath": 8, "ath": 8, "eight": 8, "nau": 9, "nine": 9, "das": 10, "ten": 10,
  "gyarah": 11, "barah": 12, "dozen": 12, "darjan": 12,
  "aadha": 0.5, "adha": 0.5, "half": 0.5, "paav": 0.25, "pao": 0.25, "pav": 0.25,
  "dedh": 1.5, "dhai": 2.5, "sawa": 1.25
};

function extractVoiceQtyFromClause(clauseNorm) {
  // Check gram weights like "250 gram", "500 gm"
  const gmMatch = clauseNorm.match(/(\d+(?:\.\d+)?)\s*(?:gm|gms|gram|grams|g)\b/i);
  if (gmMatch) {
    const gms = parseFloat(gmMatch[1]);
    if (gms > 0) return Math.round((gms / 1000) * 1000) / 1000;
  }
  const numMatch = clauseNorm.match(/\b(\d+(?:\.\d+)?)\b/);
  if (numMatch) return parseFloat(numMatch[1]);
  const tokens = clauseNorm.split(/\s+/);
  for (const tk of tokens) {
    if (VOICE_QTY_WORDS[tk] !== undefined) return VOICE_QTY_WORDS[tk];
  }
  return 1;
}

const VOICE_RETAIL_ALIASES = {
  "parley": "parle", "parly": "parle", "parleji": "parle",
  "maggy": "maggi", "maggie": "maggi", "megi": "maggi",
  "ashirwad": "aashirvaad", "ashirvad": "aashirvaad", "aashirwad": "aashirvaad",
  "colget": "colgate", "kolgate": "colgate",
  "detol": "dettol", "dettol": "dettol",
  "amool": "amul", "haldiram": "haldiram",
  "sirf": "surf", "sarf": "surf", "exel": "excel",
  "sugar": "chini", "cheeni": "chini", "shakar": "chini", "shakkar": "chini",
  "salt": "namak", "oil": "tel", "milk": "doodh", "dudh": "doodh",
  "soap": "sabun", "tea": "chai", "flour": "aata", "atta": "aata",
  "rice": "chawal", "potato": "aalu", "aloo": "aalu", "onion": "pyaz",
  "tomato": "tamatar", "turmeric": "haldi", "chilli": "mirch", "biscuits": "biscuit"
};

function levenshteinDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  if (Math.abs(m - n) > 3) return Math.max(m, n);
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[n];
}

function expandVoiceAliases(rawText) {
  return String(rawText || "")
    .split(/\s+/)
    .filter(Boolean)
    .map(tok => VOICE_RETAIL_ALIASES[tok] || tok)
    .join(" ");
}

function fuzzyTokenSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1.25;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return 0.92;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return 0.80;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen < 3) return 0;
  const dist = levenshteinDistance(a, b);
  const ratio = 1 - (dist / maxLen);
  if (dist === 1 && maxLen >= 4) return 0.88;
  if (dist === 2 && maxLen >= 6) return 0.72;
  return ratio >= 0.72 ? ratio : 0;
}

function findBestProductForVoiceClause(clauseRaw) {
  const products = getShop().products || [];
  const cleaned = clauseRaw
    .toLowerCase()
    .replace(/\b(\d+(?:\.\d+)?)\b/g, " ")
    .replace(/\b(kilo|kg|kilogram|gm|gms|gram|grams|pkt|packet|packets|piece|pieces|pcs|bottle|ek|one|do|two|teen|three|char|chaar|four|panch|paanch|five|chhe|six|saat|seven|aath|eight|nau|nine|das|ten|aadha|adha|half|paav|pao|pav|dedh|dhai|sawa|rupaye|rupees|rupee|rs|ka|ki|ke|de|do|dena|add|karo|ji|bhai|please)\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;
  const aliased = expandVoiceAliases(cleaned);
  const cPhon = toPhoneticKey(aliased);
  const cTokens = cPhon.split(/\s+/).filter(t => t.length >= 2);
  if (!cTokens.length) return null;

  let bestProd = null;
  let bestScore = 0;

  for (const p of products) {
    const pAliased = expandVoiceAliases(String(p.name || "").toLowerCase().replace(/[^a-z0-9\s]/g, " "));
    const pPhon = toPhoneticKey(pAliased);
    const pTokens = pPhon.split(/\s+/).filter(t => t.length >= 2);
    if (!pTokens.length) continue;

    let score = 0;
    if (pPhon === cPhon) score += 110;
    else if (pPhon.includes(cPhon) || cPhon.includes(pPhon)) score += 72;

    let tokenHits = 0;
    for (const ct of cTokens) {
      let bestTok = 0;
      for (const pt of pTokens) {
        const sim = fuzzyTokenSimilarity(ct, pt);
        if (sim > bestTok) bestTok = sim;
      }
      tokenHits += bestTok;
    }
    if (tokenHits > 0) {
      score += (tokenHits / Math.max(1, cTokens.length)) * 58;
    }

    if (score > bestScore && score >= 44) {
      bestScore = score;
      bestProd = p;
    }
  }
  return bestProd;
}

function parseAndAddVoiceItems(raw) {
  const normFull = normalizeHindiVoice(raw);
  const clauses = normFull
    .split(/(?:,|\baur\b|\band\b|\bplus\b|\bphir\b|&)/i)
    .map(c => c.trim())
    .filter(Boolean);

  const addedLabels = [];

  for (const clause of clauses) {
    const prod = findBestProductForVoiceClause(clause);
    if (prod) {
      const qty = extractVoiceQtyFromClause(clause);
      addProductToCart(prod.id, qty > 0 ? qty : 1, { isScan: true });
      addedLabels.push(`${qty}× ${prod.name}`);
      continue;
    }
    // Fallback: random amount phrase like "50 rupaye ka samaan" or "30 ka"
    const amtM = clause.match(/(\d+(?:\.\d+)?)\s*(?:ka|ki|ke|rupaye|rupees|rupee|rs)\b/i);
    if (amtM) {
      const amt = parseFloat(amtM[1]);
      if (amt > 0) {
        const nmRaw = clause
          .replace(/(\d+(?:\.\d+)?)/g, "")
          .replace(/\b(ka|ki|ke|rupaye|rupees|rupee|rs|add|karo)\b/gi, "")
          .replace(/\s+/g, " ")
          .trim();
        const itemName = toHinglishText(nmRaw) || "Bol Kar Item";
        insertItemAtTopOfCart({
          uid: "u_" + Date.now() + Math.random(),
          id: "voice_" + Date.now(),
          name: itemName,
          emoji: "🎤",
          photo: "",
          unit: "Pcs",
          buy: 0,
          sell: amt,
          qty: 1,
          gstRate: getShop().gstEnabled ? (getShop().defaultGstRate || 5) : 0
        });
        addedLabels.push(`₹${amt} ${itemName}`);
      }
    }
  }

  return addedLabels;
}

let activeProdVoiceRec = null;
let activeProdVoiceCleanup = null;
let prodVoiceHintFadeTimer = null;
let prodVoiceSession = null;

function getOrCreateProdVoiceHintEl() {
  let el = document.getElementById("prodVoiceLiveGuideHint");
  if (el) return el;
  const form = document.querySelector("#productModal .prod-form-modern");
  const topRow = form ? form.querySelector(".prod-top-row") : null;
  if (!form || !topRow) return null;
  el = document.createElement("div");
  el.id = "prodVoiceLiveGuideHint";
  el.style.cssText = [
    "display:none",
    "align-items:center",
    "justify-content:space-between",
    "gap:8px",
    "padding:7px 10px",
    "border-radius:11px",
    "font-size:11.5px",
    "font-weight:800",
    "line-height:1.35",
    "transition:opacity 0.2s ease, background-color 0.2s ease"
  ].join(";");
  topRow.insertAdjacentElement("afterend", el);
  return el;
}

function showProdVoiceGuideHint(text, mode = "listening") {
  clearTimeout(prodVoiceHintFadeTimer);
  const el = getOrCreateProdVoiceHintEl();
  if (!el) return;
  el.innerHTML = "";

  const msgSpan = document.createElement("span");
  msgSpan.style.cssText = "flex:1; min-width:0; word-break:break-word;";
  msgSpan.innerText = text;
  el.appendChild(msgSpan);

  if (mode === "done") {
    el.style.background = "var(--emerald-tint)";
    el.style.color = "var(--emerald-deep)";
    el.style.border = "1px solid rgba(5, 150, 105, 0.28)";
  } else {
    el.style.background = "#fef2f2";
    el.style.color = "#991b1b";
    el.style.border = "1px solid rgba(220, 38, 38, 0.24)";

    const doneBtn = document.createElement("button");
    doneBtn.type = "button";
    doneBtn.innerText = "Done ✓";
    doneBtn.style.cssText = [
      "border:none",
      "background:#dc2626",
      "color:#ffffff",
      "padding:4px 10px",
      "border-radius:99px",
      "font-size:11px",
      "font-weight:800",
      "cursor:pointer",
      "flex-shrink:0",
      "white-space:nowrap"
    ].join(";");
    doneBtn.onclick = (ev) => {
      ev.stopPropagation();
      tapHaptic();
      finishProdVoiceSession(true);
    };
    el.appendChild(doneBtn);
  }

  el.style.display = "flex";
  el.style.opacity = "1";
}

function hideProdVoiceGuideHint(delayMs = 0) {
  clearTimeout(prodVoiceHintFadeTimer);
  const el = document.getElementById("prodVoiceLiveGuideHint");
  if (!el) return;
  if (delayMs > 0) {
    prodVoiceHintFadeTimer = setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => { el.style.display = "none"; }, 180);
    }, delayMs);
  } else {
    el.style.display = "none";
    el.style.opacity = "0";
  }
}

function flashVoiceFilledField(targetEl) {
  if (!targetEl) return;
  const host = targetEl.closest(".compact-field-card, .prod-name-capsule, .prod-unit-seg") || targetEl;
  const prevBoxShadow = host.style.boxShadow;
  const prevBorderColor = host.style.borderColor;
  const prevTransition = host.style.transition;
  host.style.transition = "box-shadow 0.22s ease, border-color 0.22s ease";
  host.style.borderColor = "#10b981";
  host.style.boxShadow = "0 0 0 3px rgba(16, 185, 129, 0.24)";
  setTimeout(() => {
    host.style.boxShadow = prevBoxShadow;
    host.style.borderColor = prevBorderColor;
    host.style.transition = prevTransition;
  }, 1050);
}

function stopProdNameVoice(keepDoneHint = false) {
  if (prodVoiceSession) {
    prodVoiceSession.active = false;
    clearTimeout(prodVoiceSession.silenceTimer);
    clearTimeout(prodVoiceSession.maxSessionTimer);
    clearTimeout(prodVoiceSession.restartTimer);
    prodVoiceSession = null;
  }
  if (activeProdVoiceRec) {
    const r = activeProdVoiceRec;
    activeProdVoiceRec = null;
    try { r.onresult = null; r.onerror = null; r.onend = null; r.stop(); } catch (e) {}
  }
  if (activeProdVoiceCleanup) {
    const fn = activeProdVoiceCleanup;
    activeProdVoiceCleanup = null;
    fn(keepDoneHint);
  }
}

function voiceFillField(id) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const inputEl = document.getElementById(id);
  const origPh = inputEl ? inputEl.placeholder : "";
  const row = inputEl ? inputEl.closest(".name-input-row") : null;
  const micBtn = row ? row.querySelector(".inline-mic-btn") : null;
  if (inputEl) inputEl.placeholder = "Listening... speak now";
  if (micBtn) micBtn.classList.add("voice-active");

  const cleanup = () => {
    if (inputEl) inputEl.placeholder = origPh;
    if (micBtn) micBtn.classList.remove("voice-active");
  };

  try {
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      const text = toHinglishText(e.results[0][0].transcript);
      if (inputEl) inputEl.value = text;
      cleanup();
      playAddChime();
    };
    rec.onerror = cleanup;
    rec.onend = cleanup;
    rec.start();
  } catch (e) {
    cleanup();
  }
}

// Smart Single-Voice Multi-Field Product Parser (Fuzzy Hinglish + Android ASR Typos + Self-Correction + Stop Words)
const PROD_VOICE_DEVANAGARI_MAP = {
  "खरीदी": "kharid", "खरीदा": "kharid", "खरीदने": "kharid", "खरीदना": "kharid", "खरीद": "kharid",
  "लागत": "cost", "कॉस्ट": "cost", "आया": "aaya", "पड़ा": "pada", "पडा": "pada",
  "सेलिंग": "selling", "प्राइस": "price", "रेट": "rate", "दाम": "rate", "कीमत": "rate",
  "बेचना": "selling", "बेचने": "selling", "बेच": "selling", "एमआरपी": "mrp",
  "स्टॉक": "stock", "मात्रा": "stock", "नग": "nag", "पीसेस": "pieces", "पीस": "piece", "गिनती": "stock",
  "किलोग्राम": "kg", "किलो": "kilo", "ग्राम": "gram", "लीटर": "litre", "लिटर": "litre",
  "रुपये": "rupaye", "रुपए": "rupaye", "रुपया": "rupaye",
  "बस": "bas", "हो गया": "done", "खत्म": "done", "डन": "done",
  "चीनी": "Chini", "तेल": "Tel", "नमक": "Namak", "पारले": "Parle", "आटा": "Aata",
  "दूध": "Doodh", "साबुन": "Sabun", "चाय": "Chai", "आलू": "Aalu", "प्याज": "Pyaz",
  "टमाटर": "Tamatar", "चावल": "Chawal", "दाल": "Daal", "घी": "Ghee", "गुड़": "Gur",
  "हल्दी": "Haldi", "मिर्च": "Mirch", "धनिया": "Dhaniya", "जीरा": "Jeera",
  "बिस्कुट": "Biscuit", "मसाला": "Masala", "पानी": "Pani", "बोतल": "Bottle", "चम्मच": "Spoon"
};

const PROD_VOICE_SPOKEN_NUMS = {
  "ek": "1", "one": "1", "do": "2", "two": "2", "teen": "3", "three": "3",
  "char": "4", "chaar": "4", "four": "4", "panch": "5", "paanch": "5", "five": "5",
  "chhe": "6", "six": "6", "saat": "7", "seven": "7", "aath": "8", "eight": "8",
  "nau": "9", "nine": "9", "das": "10", "ten": "10", "gyarah": "11", "barah": "12",
  "pandrah": "15", "bees": "20", "pachis": "25", "pachees": "25",
  "tees": "30", "paitis": "35", "chalis": "40", "pachas": "50",
  "saath": "60", "sattar": "70", "assi": "80", "nabbe": "90", "sau": "100"
};

const PROD_VOICE_BUY_KW = "(?:khar(?:i|ee|e)?d(?:i|a|na|ne)?|khard(?:i|a)?|kar(?:i|ee)d(?:i|a)?|buy(?:ing)?(?:\\s+(?:price|rate))?|cost(?:\\s+price)?|purchase(?:\\s+(?:price|rate))?|parches|aaya|aya|pada|pda|laagat|lagat|cp)";
const PROD_VOICE_STOCK_KW = "(?:stock|stok|stak|stoc|qty|quantity|nag|available|maal|ginti|count)";
const PROD_VOICE_PIECE_KW = "(?:pieces?|pcs|pices?|peices?)";
const PROD_VOICE_SELL_KW = "(?:sell(?:ing)?(?:\\s+(?:price|rate))?|seling(?:\\s+(?:price|rate))?|rate|price|prais|mrp|bech(?:na|ne|a)?|daam|dam|kimat|keemat|sp)";
const PROD_VOICE_STOP_RE = /\b(?:ok\s+done|ho\s+gaya|hogaya|theek\s+hai|thik\s+hai|done|bas|finish|stop)\b[\s.!]*$/i;

function isPrecededByDigit(str, idx) {
  const before = str.slice(0, idx).replace(/\s+$/, "");
  return /\d$/.test(before);
}

function mergeSpeechSegments(segments) {
  const out = [];
  for (const raw of segments) {
    const s = String(raw || "").replace(/\s+/g, " ").trim();
    if (!s) continue;
    if (!out.length) {
      out.push(s);
      continue;
    }
    const prev = out[out.length - 1];
    const sLow = s.toLowerCase();
    const prevLow = prev.toLowerCase();
    if (sLow === prevLow) continue;
    if (sLow.startsWith(prevLow + " ")) {
      out[out.length - 1] = s;
      continue;
    }
    if (prevLow.endsWith(" " + sLow)) continue;
    out.push(s);
  }
  return out.join(" ").trim();
}

function parseSmartProductVoice(rawInput) {
  let text = String(rawInput || "")
    .replace(/[०-९]/g, ch => String(ch.charCodeAt(0) - 0x0966))
    .replace(/₹/g, " rs ")
    .replace(/,/g, " ")
    .replace(/\brs\.?\s*/gi, " rs ");

  Object.keys(PROD_VOICE_DEVANAGARI_MAP).forEach(k => {
    if (text.includes(k)) {
      text = text.split(k).join(" " + PROD_VOICE_DEVANAGARI_MAP[k] + " ");
    }
  });
  text = text.replace(/\s+/g, " ").trim();

  const stopRequested = PROD_VOICE_STOP_RE.test(text);
  if (stopRequested) {
    text = text.replace(PROD_VOICE_STOP_RE, "").trim();
  }

  // Convert spoken Hindi/English number words only right after explicit field trigger keywords
  const numWordKeys = Object.keys(PROD_VOICE_SPOKEN_NUMS).join("|");
  const kwNumRe = new RegExp(
    "\\b(" + PROD_VOICE_BUY_KW + "|" + PROD_VOICE_SELL_KW + "|" + PROD_VOICE_STOCK_KW + "|" + PROD_VOICE_PIECE_KW + ")\\s+(?:rs\\s+|ka\\s+|ki\\s+|ke\\s+|hai\\s+|mein\\s+|me\\s+)?(" + numWordKeys + ")\\b",
    "gi"
  );
  text = text.replace(kwNumRe, (_, kw, w) => `${kw} ${PROD_VOICE_SPOKEN_NUMS[w.toLowerCase()] || w}`);

  let sell = null;
  let buy = null;
  let stock = null;
  let unit = null;
  let working = text;

  // 1. Extract ALL BUY occurrences (last spoken wins for easy self-correction; reversed pattern requires mein/me/ka/ki so "Spoon 25 khardi" never steals 25!)
  const buyPatterns = [
    new RegExp("\\b" + PROD_VOICE_BUY_KW + "\\s*(?:rs|rupaye|rupees?|ka|ki|ke|hai|mein|me|:|-)?\\s*(\\d+(?:\\.\\d+)?)\\b", "i"),
    /\b(\d+(?:\.\d+)?)\s*(?:rupaye|rupees?|rs)?\s*(?:mein|me|ka|ki)\s*(?:khar(?:i|ee|e)?d(?:i|a)?|khard(?:i|a)?|karid(?:i|a)?|aaya|aya|pada)\b/i
  ];
  for (const pat of buyPatterns) {
    let m;
    while ((m = working.match(pat)) !== null) {
      buy = parseFloat(m[1]);
      working = working.slice(0, m.index) + " " + working.slice(m.index + m[0].length);
    }
  }

  // 2. Extract ALL STOCK occurrences (last spoken wins; "Spoon 25 stock" mid-sentence stays safe)
  const stockPatterns = [
    new RegExp("\\b" + PROD_VOICE_STOCK_KW + "\\s*(?:hai|mein|me|ka|ki|ke|:|-)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:pieces?|pcs|pices?|nag|kg|kilo|packets?|pkt)?\\b", "i"),
    new RegExp("\\b" + PROD_VOICE_PIECE_KW + "\\s*(?:hai|:|-)?\\s*(\\d+(?:\\.\\d+)?)\\b", "i"),
    /\b(\d+(?:\.\d+)?)\s*(?:nag)\b/i
  ];
  for (const pat of stockPatterns) {
    let m;
    while ((m = working.match(pat)) !== null) {
      stock = parseFloat(m[1]);
      working = working.slice(0, m.index) + " " + working.slice(m.index + m[0].length);
    }
  }

  // 3. Extract ALL explicit SELL occurrences (last spoken wins)
  const sellPat = new RegExp("\\b" + PROD_VOICE_SELL_KW + "\\s*(?:rs|rupaye|rupees?|ka|ki|ke|hai|:|-)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:rupaye|rupees?|rs)?\\b", "i");
  let sm;
  while ((sm = working.match(sellPat)) !== null) {
    sell = parseFloat(sm[1]);
    working = working.slice(0, sm.index) + " " + working.slice(sm.index + sm[0].length);
  }

  // Strip dangling incomplete trigger keywords at the end while user pauses before saying the number (e.g. "Spoon 25 khardi")
  const danglingKwRe = new RegExp("\\b(?:" + PROD_VOICE_BUY_KW + "|" + PROD_VOICE_STOCK_KW + "|" + PROD_VOICE_PIECE_KW + "|" + PROD_VOICE_SELL_KW + ")\\b[\\s:.-]*$", "i");
  while (danglingKwRe.test(working)) {
    working = working.replace(danglingKwRe, "").trim();
  }

  working = working.replace(/\s+/g, " ").trim();

  // 4. Smart implicit SELL price & loose Kg detection (protects pack sizes like "5 kg", "1 litre", "100 gram", "650 mg")
  const mKiloPrice = working.match(/\b(\d+(?:\.\d+)?)\s*(?:rupaye|rupees?|rs)?\s*(?:per|ka|ki|\/)?\s*(?:kilo|kg|kilogram)\b/i);
  let mKiloBeforePrice = working.match(/\b(?:kilo|kg|kilogram)\s*(?:rs|rupaye|rupees?|ka|ki)?\s*(\d+(?:\.\d+)?)\b/i);
  if (mKiloBeforePrice && isPrecededByDigit(working, mKiloBeforePrice.index)) {
    mKiloBeforePrice = null;
  }

  const allNums = [];
  const numFinder = /\b(\d+(?:\.\d+)?)\b/g;
  let nm;
  while ((nm = numFinder.exec(working)) !== null) {
    allNums.push({ val: nm[1], start: nm.index, end: nm.index + nm[0].length });
  }

  if (sell === null) {
    if (mKiloBeforePrice) {
      unit = "Kg";
      sell = parseFloat(mKiloBeforePrice[1]);
      working = working.slice(0, mKiloBeforePrice.index) + " " + working.slice(mKiloBeforePrice.index + mKiloBeforePrice[0].length);
    } else if (mKiloPrice && allNums.length === 1) {
      unit = "Kg";
      sell = parseFloat(mKiloPrice[1]);
      working = working.slice(0, mKiloPrice.index) + " " + working.slice(mKiloPrice.index + mKiloPrice[0].length);
    } else if (allNums.length > 0) {
      const packUnitAfterRe = /^\s*(?:gm|gms|grams?|g|ml|mg|ltr|litres?|liters?|l|kg|kilo|kilogram|pack|pkt)\b/i;
      let chosen = null;
      for (let i = allNums.length - 1; i >= 0; i--) {
        const cand = allNums[i];
        const after = working.slice(cand.end);
        if (!packUnitAfterRe.test(after)) {
          chosen = cand;
          break;
        }
      }
      if (chosen) {
        sell = parseFloat(chosen.val);
        const beforeClean = working.slice(0, chosen.start).replace(/\b(?:rs|rupaye|rupees?|ka|ki|ke)\s*$/i, "");
        const afterClean = working.slice(chosen.end).replace(/^\s*(?:rupaye|rupees?|rs|ka|ki|ke)\b/i, "");
        working = beforeClean + " " + afterClean;
      }
    }
  } else {
    const mLooseK = working.match(/\b(?:per\s+)?(?:kilo|kilogram|kg)\b/i);
    if (mLooseK && !isPrecededByDigit(working, mLooseK.index)) {
      unit = "Kg";
      working = working.slice(0, mLooseK.index) + " " + working.slice(mLooseK.index + mLooseK[0].length);
    }
  }

  if (unit === null) {
    const mTailK = working.match(/\b(?:per\s+kilo|per\s+kg|rupaye\s+kilo|ka\s+kilo)\b/i);
    if (mTailK && !isPrecededByDigit(working, mTailK.index)) {
      unit = "Kg";
      working = working.slice(0, mTailK.index) + " " + working.slice(mTailK.index + mTailK[0].length);
    } else {
      const mEndK = working.match(/\b(?:kilo|kilogram)\s*$/i);
      if (mEndK && !isPrecededByDigit(working, mEndK.index)) {
        unit = "Kg";
        working = working.slice(0, mEndK.index);
      }
    }
  }

  let cleanedName = working
    .replace(/\b(?:rs|rupaye|rupees?|rupee|per|ka|ki|ke|hai|mein|me|aur|and|plus)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-:,./]+|[\s\-:,./]+$/g, "");

  cleanedName = cleanedName ? toHinglishText(cleanedName) : "";

  const fmtVal = (v) => (v === null || isNaN(v)) ? null : (Math.round(v * 100) / 100);
  return {
    name: cleanedName,
    sell: fmtVal(sell),
    buy: fmtVal(buy),
    stock: fmtVal(stock),
    unit,
    stopRequested
  };
}

function applyParsedProductVoice(rawTranscript, isLiveUpdate = false, lastApplied = null) {
  const parsed = parseSmartProductVoice(rawTranscript);
  const nameInp = document.getElementById("prodNameInput");
  const sellInp = document.getElementById("prodSellInput");
  const buyInp = document.getElementById("prodBuyInput");
  const stockInp = document.getElementById("prodStockInput");
  const unitSeg = document.querySelector("#productModal .prod-unit-seg");

  const filledTags = [];

  if (parsed.name && nameInp) {
    const changed = !lastApplied || lastApplied.name !== parsed.name;
    nameInp.value = parsed.name;
    if (changed) {
      flashVoiceFilledField(nameInp);
      if (lastApplied) lastApplied.name = parsed.name;
    }
    filledTags.push(parsed.name);
  }
  if (parsed.sell !== null && parsed.sell > 0 && sellInp) {
    const changed = !lastApplied || lastApplied.sell !== parsed.sell;
    sellInp.value = parsed.sell;
    if (changed) {
      flashVoiceFilledField(sellInp);
      if (lastApplied) lastApplied.sell = parsed.sell;
    }
    filledTags.push(`Sell ₹${parsed.sell}`);
  }
  if (!isStaffMode && parsed.buy !== null && parsed.buy > 0 && buyInp) {
    const changed = !lastApplied || lastApplied.buy !== parsed.buy;
    buyInp.value = parsed.buy;
    if (changed) {
      flashVoiceFilledField(buyInp);
      if (lastApplied) lastApplied.buy = parsed.buy;
    }
    filledTags.push(`Buy ₹${parsed.buy}`);
  }
  if (parsed.stock !== null && parsed.stock >= 0 && stockInp) {
    const changed = !lastApplied || lastApplied.stock !== parsed.stock;
    stockInp.value = parsed.stock;
    if (changed) {
      flashVoiceFilledField(stockInp);
      if (lastApplied) lastApplied.stock = parsed.stock;
    }
    filledTags.push(`Stock ${parsed.stock}`);
  }
  if (parsed.unit === "Kg") {
    const changed = !lastApplied || lastApplied.unit !== "Kg";
    setProdModalUnit("Kg");
    if (changed) {
      if (unitSeg) flashVoiceFilledField(unitSeg);
      if (lastApplied) lastApplied.unit = "Kg";
    }
    filledTags.push("Kg");
  }

  updateProdKgBillPreview();

  if (!isLiveUpdate) {
    if (filledTags.length > 0) {
      playAddChime();
      showProdVoiceGuideHint(`✅ Bhara gaya: ${filledTags.join(" • ")}`, "done");
      hideProdVoiceGuideHint(2800);
    } else {
      hideProdVoiceGuideHint(0);
    }
  }

  return { parsed, filledTags };
}

function finishProdVoiceSession(playChimeIfFilled = true) {
  const sess = prodVoiceSession;
  if (!sess) {
    stopProdNameVoice(false);
    return;
  }
  const combined = mergeSpeechSegments([...sess.committedChunks, sess.currentFinal, sess.currentInterim]);
  stopProdNameVoice(!!combined);
  if (combined) {
    applyParsedProductVoice(combined, false, null);
    if (!playChimeIfFilled) playUiTick();
  } else {
    hideProdVoiceGuideHint(0);
  }
}

// Continuous Keep-Alive Single-Voice Multi-Field Entry (Pause-Tolerant 3.8s Silence + Live Field Fill + Fuzzy Keywords + Never Auto-Saves!)
function voiceFillProductNameAndRate() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speak("Is browser mein voice input support nahi hai.");
    return;
  }

  // Tap active red mic again to finish & keep everything heard so far
  if (prodVoiceSession && prodVoiceSession.active) {
    tapHaptic();
    finishProdVoiceSession(true);
    return;
  }

  const nameInp = document.getElementById("prodNameInput");
  const micBtn = document.getElementById("prodNameMicBtn");
  const capsule = nameInp ? nameInp.closest(".prod-name-capsule") : null;
  const origPh = nameInp ? nameInp.placeholder : "";
  const defaultTip = isStaffMode
    ? '🎙️ Ruk kar bhi bol sakte hain: "Spoon ... 25 ... stock 50"'
    : '🎙️ Ruk kar bhi bol sakte hain: "Spoon ... 25 ... kharid 20 ... stock 50"';

  tapHaptic();
  playUiTick();

  if (nameInp) nameInp.placeholder = "Sun raha hoon... aaram se bolein";
  if (micBtn) micBtn.classList.add("voice-active");
  if (capsule) capsule.classList.add("voice-listening-bar");
  showProdVoiceGuideHint(defaultTip, "listening");

  activeProdVoiceCleanup = (keepDoneHint = false) => {
    if (nameInp) nameInp.placeholder = origPh;
    if (micBtn) micBtn.classList.remove("voice-active");
    if (capsule) capsule.classList.remove("voice-listening-bar");
    if (!keepDoneHint) hideProdVoiceGuideHint(0);
  };

  const session = {
    active: true,
    committedChunks: [],
    currentFinal: "",
    currentInterim: "",
    lastApplied: { name: null, sell: null, buy: null, stock: null, unit: null },
    silenceTimer: null,
    maxSessionTimer: null,
    restartTimer: null
  };
  prodVoiceSession = session;

  const resetSilenceTimer = (ms) => {
    clearTimeout(session.silenceTimer);
    session.silenceTimer = setTimeout(() => {
      if (prodVoiceSession === session && session.active) {
        finishProdVoiceSession(true);
      }
    }, ms);
  };

  // Initial wait: 7 seconds to start speaking; once speaking starts, 3.8s silence auto-finishes cleanly
  resetSilenceTimer(7000);
  session.maxSessionTimer = setTimeout(() => {
    if (prodVoiceSession === session && session.active) {
      finishProdVoiceSession(true);
    }
  }, 30000);

  const launchRecognizer = () => {
    if (prodVoiceSession !== session || !session.active) return;
    session.currentFinal = "";
    session.currentInterim = "";

    try {
      const rec = new SR();
      activeProdVoiceRec = rec;
      rec.lang = "en-IN";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (e) => {
        if (prodVoiceSession !== session || !session.active) return;

        const finals = [];
        const interims = [];
        for (let i = 0; i < e.results.length; i++) {
          const t = (e.results[i][0]?.transcript || "").trim();
          if (!t) continue;
          if (e.results[i].isFinal) finals.push(t);
          else interims.push(t);
        }

        session.currentFinal = mergeSpeechSegments(finals);
        session.currentInterim = mergeSpeechSegments(interims);

        const combined = mergeSpeechSegments([
          ...session.committedChunks,
          session.currentFinal,
          session.currentInterim
        ]);
        if (!combined) return;

        // Every word heard gives a fresh 3.8-second pause window so user can think comfortably
        resetSilenceTimer(3800);

        const { parsed } = applyParsedProductVoice(combined, true, session.lastApplied);
        showProdVoiceGuideHint(`🎙️ ${combined}`, "listening");

        if (parsed.stopRequested) {
          finishProdVoiceSession(true);
        }
      };

      rec.onerror = (ev) => {
        if (prodVoiceSession !== session || !session.active) return;
        const err = ev && ev.error ? ev.error : "";
        // Hard permission / hardware errors abort cleanly; soft Android timeouts ("no-speech"/"aborted") stay alive via onend!
        if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
          stopProdNameVoice(false);
          speak("Mic permission allow karein.");
        }
      };

      rec.onend = () => {
        if (prodVoiceSession !== session || !session.active) return;
        const piece = mergeSpeechSegments([session.currentFinal, session.currentInterim]);
        if (piece) {
          const lastChunk = session.committedChunks[session.committedChunks.length - 1] || "";
          if (piece.toLowerCase() !== lastChunk.toLowerCase()) {
            session.committedChunks.push(piece);
          }
        }
        session.currentFinal = "";
        session.currentInterim = "";

        // Android Chrome often drops the recognition socket on a 0.8s pause — silently keep it alive!
        clearTimeout(session.restartTimer);
        session.restartTimer = setTimeout(() => {
          if (prodVoiceSession === session && session.active) {
            launchRecognizer();
          }
        }, 120);
      };

      rec.start();
    } catch (e) {
      finishProdVoiceSession(true);
    }
  };

  launchRecognizer();
}

let hubContext = "BILL", lastSnappedPhotoDataUrl = "", lastSnappedVisSig = null, lastSnappedAiEmb = null;
let tempLoosePhoto = "", tempLooseVisSig = null, tempLooseAiEmb = null;

function ensureLoosePhotoPickerWired() {
  const iconBox = document.getElementById("looseVisualIcon");
  if (!iconBox || iconBox.dataset.photoWired === "1") return;
  iconBox.dataset.photoWired = "1";
  iconBox.title = "Photo Chunein (Optional)";
  iconBox.style.cursor = "pointer";

  let fileInp = document.getElementById("looseItemPhotoInput");
  if (!fileInp) {
    fileInp = document.createElement("input");
    fileInp.type = "file";
    fileInp.id = "looseItemPhotoInput";
    fileInp.accept = "image/*";
    fileInp.capture = "environment";
    fileInp.style.display = "none";
    fileInp.onchange = (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      compressImageFile(f, 128, (url, sig, emb) => {
        tempLoosePhoto = url;
        tempLooseVisSig = sig;
        tempLooseAiEmb = emb;
        iconBox.innerHTML = `<img src="${url}" />`;
        playAddChime();
      });
    };
    document.body.appendChild(fileInp);
  }
  iconBox.onclick = () => fileInp.click();
}

function openSmartCameraHub(mode = "PHOTO", ctx = "BILL") {
  if (ctx === "SHOP" && mode === "PHOTO") {
    openProductModal(null, "");
    return;
  }

  hubContext = ctx;
  tempLoosePhoto = "";
  tempLooseVisSig = null;
  tempLooseAiEmb = null;
  ensureLoosePhotoPickerWired();
  const iconBox = document.getElementById("looseVisualIcon");
  if (iconBox) iconBox.innerHTML = "📸";
  document.getElementById("photoMatchResultArea").style.display = "none";
  openModal("smartCameraHubModal");
  switchHubMode(mode === "LOOSE" ? "LOOSE" : "PHOTO");
}

function closeSmartCameraHub() { closeModal("smartCameraHubModal"); }
function switchHubMode(mode) {
  playUiTick();
  document.getElementById("hubTabPhoto").className = "del-opt" + (mode === "PHOTO" ? " active" : "");
  document.getElementById("hubTabLoose").className = "del-opt" + (mode === "LOOSE" ? " active" : "");
  syncLiquidGlidingTabs();
  document.getElementById("hubPanePhoto").style.display = mode === "PHOTO" ? "flex" : "none";
  document.getElementById("hubPaneLoose").style.display = mode === "LOOSE" ? "flex" : "none";
  if (mode === "LOOSE") {
    ensureLoosePhotoPickerWired();
    setLooseUnit("Kg");
    document.getElementById("looseNameInput").value = "";
    document.getElementById("looseQtyInput").value = "1";
    document.getElementById("looseRateInput").value = "";
    const iconBox = document.getElementById("looseVisualIcon");
    if (iconBox && !tempLoosePhoto) iconBox.innerHTML = "📸";
    updateLoosePreview();
  }
}

async function handlePhotoMatchCapture(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  document.getElementById("photoMatchResultArea").style.display = "flex";
  document.getElementById("photoMatchStatusBadge").innerText = "🔍 Checking existing items...";
  compressImageFile(f, 128, async (url, sig, emb) => {
    lastSnappedPhotoDataUrl = url;
    lastSnappedVisSig = sig;
    lastSnappedAiEmb = emb;
    document.getElementById("snappedProdImg").src = url;
    let ocr = "";
    await ensureOcrLoaded();
    if (typeof Tesseract !== "undefined") {
      try { const r = await Tesseract.recognize(url, "eng"); ocr = (r?.data?.text || "").toLowerCase(); } catch (e) {}
    }
    const scored = getShop().products.map(p => {
      let sc = (emb && p.aiEmb) ? cosineSimilarityIntVec(p.aiEmb, emb) : (p.visSig ? compareVisualSignatures(p.visSig, sig) : 0);
      if (sc < 62) sc = 0;
      if (ocr && ocr.includes(p.name.split(" ")[0].toLowerCase())) sc += 45;
      return { p, sc: Math.min(99, sc) };
    }).filter(x => x.sc >= 45).sort((a, b) => b.sc - a.sc).slice(0, 3);

    const box = document.getElementById("photoMatchCardsList");
    const actionLabel = hubContext === "SHOP" ? "✏️ Edit" : "➕ Add";
    const actionFn = hubContext === "SHOP"
      ? (id) => `closeSmartCameraHub(); openProductModal('${id}');`
      : (id) => `closeSmartCameraHub(); switchBottomTab('billing'); addProductToCart('${id}', 1);`;

    if (!scored.length) {
      document.getElementById("photoMatchStatusBadge").innerText = "🆕 Store mein naya item lagta hai";
      box.innerHTML = "";
      return;
    }
    document.getElementById("photoMatchStatusBadge").innerText = `✅ Pehle se maujood: ${scored[0].p.name}`;
    playAddChime();
    box.innerHTML = scored.map(m => `
      <div class="list-card" style="background:var(--emerald-tint);">
        <div class="avatar-circle">${renderProductVisual(m.p, false)}</div>
        <div class="card-info"><h4>${escapeHtml(m.p.name)}</h4><p>₹${m.p.sell}</p></div>
        <button type="button" class="mini-btn wa" onclick="${actionFn(escapeHtml(m.p.id))}">${actionLabel}</button>
      </div>
    `).join("");
  });
}

function createNewProductFromSnappedPhoto() {
  const u = lastSnappedPhotoDataUrl, s = lastSnappedVisSig, e = lastSnappedAiEmb;
  closeSmartCameraHub();
  openProductModal(null, "", { autoImageUrl: u, autoVisSig: s, autoAiEmb: e, origin: "VISUAL" });
}

let looseUnitMode = "Kg";
function setLooseUnit(u) {
  looseUnitMode = u;
  document.getElementById("looseUnitKiloBtn").className = "v-unit-btn" + (u === "Kg" ? " active" : "");
  document.getElementById("looseUnitPieceBtn").className = "v-unit-btn" + (u === "Pcs" ? " active" : "");
  document.getElementById("looseGramChips").style.display = u === "Kg" ? "flex" : "none";
  document.getElementById("looseQtyLabel").innerText = u === "Kg" ? "How many kilos?" : "How many Pieces?";
  document.getElementById("looseRateLabel").innerText = u === "Kg" ? "Selling price of 1 Kg (₹)" : "Selling price of 1 Piece (₹)";
  updateLoosePreview();
}
function setLooseQty(v) { document.getElementById("looseQtyInput").value = v; updateLoosePreview(); }
function updateLoosePreview() {
  const q = parseFloat(document.getElementById("looseQtyInput").value) || 0, r = parseFloat(document.getElementById("looseRateInput").value) || 0;
  document.getElementById("looseConfirmBtn").innerText = `OK (Add ₹ ${Math.round(q * r * 10) / 10})`;
}
function confirmAddLooseItem() {
  const name = toHinglishText(document.getElementById("looseNameInput").value.trim()) || "Khula Samaan";
  const qty = parseFloat(document.getElementById("looseQtyInput").value), rate = parseFloat(document.getElementById("looseRateInput").value);
  if (!qty || qty <= 0 || !rate || rate <= 0) return;
  const chosenPhoto = tempLoosePhoto || "";
  const chosenSig = tempLooseVisSig || null;
  const chosenEmb = tempLooseAiEmb || null;

  // Silent catalog save for named loose items so dukandar builds catalog automatically during billing
  const shop = getShop();
  let linkedProd = shop.products.find(p => p.name.toLowerCase() === name.toLowerCase() && p.unit === looseUnitMode);
  if (!linkedProd && name !== "Khula Samaan") {
    linkedProd = {
      id: "prod_" + Date.now(),
      name,
      emoji: looseUnitMode === "Kg" ? "🌾" : "🛍️",
      photo: chosenPhoto,
      visSig: chosenSig,
      aiEmb: chosenEmb,
      buy: 0,
      sell: rate,
      stock: Math.max(10, qty),
      unit: looseUnitMode,
      tag: "NONE",
      gstRate: shop.gstEnabled ? (shop.defaultGstRate || 5) : 0,
      alertLimit: 2,
      barcode: "",
      isDemo: false
    };
    shop.products.unshift(linkedProd);
    if (linkedProd.photo || linkedProd.aiEmb) markProductMediaDirty(linkedProd.id);
    saveState();
  }

  if (hubContext === "SHOP") {
    closeSmartCameraHub();
    renderAll();
    playAddChime();
    return;
  }
  if (activeViewName !== "billing") switchBottomTab("billing");
  insertItemAtTopOfCart({
    uid: "u_" + Date.now(),
    id: linkedProd ? linkedProd.id : ("loose_" + Date.now()),
    name,
    emoji: looseUnitMode === "Kg" ? "🌾" : "🛍️",
    photo: chosenPhoto || (linkedProd ? linkedProd.photo : ""),
    unit: looseUnitMode,
    buy: 0,
    sell: rate,
    qty,
    gstRate: shop.defaultGstRate || 5
  });
  closeSmartCameraHub();
}

function onBillingGridTileTap(prodId) {
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  if (prod.unit === "Kg") {
    selectedLooseQuickProd = prod;
    document.getElementById("looseQuickItemLabel").innerText = `🌾 ${prod.name} (₹${prod.sell}/Kg):`;
    document.getElementById("looseWeightQuickBar").style.display = "flex";
    playUiTick();
  } else {
    document.getElementById("looseWeightQuickBar").style.display = "none";
    addProductToCart(prod.id, 1);
  }
}

function applyQuickLooseWeight(kgQty) {
  if (!selectedLooseQuickProd) return;
  addProductToCart(selectedLooseQuickProd.id, kgQty);
  document.getElementById("looseWeightQuickBar").style.display = "none";
  selectedLooseQuickProd = null;
}

function promptLooseRupeeAmount() {
  if (!selectedLooseQuickProd) return;
  const prod = selectedLooseQuickProd;
  openAppConfirmModal({
    title: `${prod.name} (₹${prod.sell}/Kg)`,
    message: `Grahak ko kitne rupaye (₹) ka ${prod.name} dena hai? Weight apne aap calculate ho jayega.`,
    inputMode: true,
    inputType: "number",
    placeholder: "e.g. 20 ya 50",
    confirmText: "Parchi Mein Jodein",
    onConfirm: (raw) => {
      const rupees = parseFloat(raw);
      if (!rupees || rupees <= 0 || !prod.sell || prod.sell <= 0) return;
      const calcKg = Math.max(0.01, Math.round((rupees / prod.sell) * 1000) / 1000);
      addProductToCart(prod.id, calcKg);
      document.getElementById("looseWeightQuickBar").style.display = "none";
      selectedLooseQuickProd = null;
    }
  });
}

/* ==================== 10. MODERN SPOTLIGHT CALCULATOR & SMART VOICE ENGINE (v29) ==================== */
let calcNameLocked = false;
let calcVoiceRec = null;
let calcVoiceActive = false;
let calcVoiceSilenceTimer = null;
let calcVoiceMaxTimer = null;
let calcVoiceRestartTimer = null;
let calcVoiceFadeTimer = null;
let calcVoiceFinalIdx = -1;
let calcVoiceAddedUids = [];
let calcVoiceLastKey = "";
let calcVoiceLastAt = 0;
let calcVoiceSimpleCommitted = [];
let calcVoiceSimpleFinal = "";
let calcVoiceSimpleInterim = "";

const CALC_LOCKED_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
const CALC_UNLOCKED_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`;

function getCalcVoiceMode() {
  const m = getShop().calcVoiceMode || "SIMPLE";
  return ["SIMPLE", "MULTI_ITEM", "LOCK_BURST"].includes(m) ? m : "SIMPLE";
}

function getCalcVoiceOrder() {
  const o = getShop().calcVoiceOrder || "RATE_QTY";
  return ["RATE_QTY", "QTY_RATE"].includes(o) ? o : "RATE_QTY";
}

function saveCalcVoiceSettings() {
  const shop = getShop();
  const modeSel = document.getElementById("calcVoiceModeSelect");
  const orderSel = document.getElementById("calcVoiceOrderSelect");
  const mode = modeSel ? modeSel.value : "SIMPLE";
  const order = orderSel ? orderSel.value : "RATE_QTY";
  shop.calcVoiceMode = ["SIMPLE", "MULTI_ITEM", "LOCK_BURST"].includes(mode) ? mode : "SIMPLE";
  shop.calcVoiceOrder = ["RATE_QTY", "QTY_RATE"].includes(order) ? order : "RATE_QTY";
  saveState();
  renderProfileModal();
  syncCalcHeaderAndLockUI();
  playAddChime();
}

function syncCalcHeaderAndLockUI() {
  const mode = getCalcVoiceMode();
  const order = getCalcVoiceOrder();
  const pill = document.getElementById("calcVoiceModePill");
  const lockBtn = document.getElementById("calcNameLockBtn");
  const capsule = document.getElementById("calcNameCapsule");
  const nameInp = document.getElementById("calcCustomNameInput");

  const isLockMode = !calcDirectCheckout && mode === "LOCK_BURST";
  const isMultiMode = !calcDirectCheckout && mode === "MULTI_ITEM";

  if (!isLockMode) {
    calcNameLocked = false;
  }

  if (pill) {
    if (isLockMode) {
      pill.style.display = "inline-flex";
      pill.className = "calc-mode-chip" + (order === "QTY_RATE" ? " is-qty-first" : "");
      pill.innerText = order === "QTY_RATE" ? "Qty×Rate ⇄" : "Rate×Qty ⇄";
    } else if (isMultiMode) {
      pill.style.display = "inline-flex";
      pill.className = "calc-mode-chip " + (order === "QTY_RATE" ? "is-qty-first" : "is-multi");
      pill.innerText = order === "QTY_RATE" ? "Multi • Q×R ⇄" : "Multi • R×Q ⇄";
    } else {
      pill.style.display = "none";
    }
  }

  if (lockBtn) {
    lockBtn.style.display = isLockMode ? "inline-flex" : "none";
    lockBtn.classList.toggle("is-locked", !!(isLockMode && calcNameLocked));
    lockBtn.innerHTML = (isLockMode && calcNameLocked) ? CALC_LOCKED_SVG : CALC_UNLOCKED_SVG;
  }

  if (capsule) {
    capsule.classList.toggle("is-name-locked", !!(isLockMode && calcNameLocked));
  }

  if (nameInp && !calcVoiceActive) {
    if (isLockMode) {
      nameInp.placeholder = calcNameLocked
        ? "Name locked (speak rate × qty to add)"
        : "Speak item name first (e.g. Cotton Shirt)";
    } else if (isMultiMode) {
      nameInp.placeholder = "Tap mic to speak multiple items...";
    } else {
      nameInp.placeholder = "Quick Item (optional name or speak)";
    }
  }
}

function cycleCalcVoiceOrderQuick() {
  tapHaptic();
  playUiTick();
  const shop = getShop();
  shop.calcVoiceOrder = getCalcVoiceOrder() === "RATE_QTY" ? "QTY_RATE" : "RATE_QTY";
  saveState();
  syncCalcHeaderAndLockUI();
  const isQtyFirst = shop.calcVoiceOrder === "QTY_RATE";
  showCalcVoiceStrip(
    isQtyFirst ? "Order: Qty × Rate (e.g. 3 nag 250 ke)" : "Order: Rate × Qty (e.g. 250 ke 3)",
    calcVoiceActive ? "listening" : "done",
    calcVoiceActive ? 0 : 2400
  );
}

function toggleCalcNameLock() {
  tapHaptic();
  playUiTick();
  const inp = document.getElementById("calcCustomNameInput");
  const curVal = (inp?.value || "").trim();
  if (!calcNameLocked) {
    if (!curVal) {
      inp?.focus();
      showCalcVoiceStrip("Pehle item ka naam likhein ya mic se bolein", "done", 2200);
      return;
    }
    inp.value = toHinglishText(curVal);
    calcNameLocked = true;
    syncCalcHeaderAndLockUI();
    showCalcVoiceStrip(`🔒 Locked: ${inp.value} • Ab rate × qty bolein ya type karein`, "done", 2400);
  } else {
    calcNameLocked = false;
    syncCalcHeaderAndLockUI();
    inp?.focus();
    try { inp?.select(); } catch (e) {}
  }
}

function onCalcNameManualInput() {
  const inp = document.getElementById("calcCustomNameInput");
  if (!inp) return;
  if (calcNameLocked && !inp.value.trim()) {
    calcNameLocked = false;
    syncCalcHeaderAndLockUI();
  }
}

function showCalcVoiceStrip(text, state = "listening", autoHideMs = 0) {
  clearTimeout(calcVoiceFadeTimer);
  const strip = document.getElementById("calcVoiceStrip");
  if (strip) strip.style.display = "none";

  const inp = document.getElementById("calcCustomNameInput");
  const capsule = document.getElementById("calcNameCapsule");

  if (!text) {
    if (capsule) capsule.classList.remove("v39-voice-flash");
    if (!calcVoiceActive) syncCalcHeaderAndLockUI();
    return;
  }

  // Inline voice feedback directly inside the input box placeholder (ZERO extra frequency bar / ZERO layout jump!)
  const cleanMsg = String(text).replace(/^[🎙️✅🔒↩️\s]+/, "").trim();
  if (inp) {
    if (state === "listening") {
      inp.placeholder = cleanMsg || "Listening... speak now";
    } else if (!inp.value.trim()) {
      inp.placeholder = cleanMsg || "Quick Item (optional name or speak)";
    }
  }

  if (capsule && state === "done") {
    capsule.classList.remove("v39-voice-flash");
    void capsule.offsetWidth;
    capsule.classList.add("v39-voice-flash");
    setTimeout(() => capsule.classList.remove("v39-voice-flash"), 900);
  }

  if (calcVoiceAddedUids.length > 0) {
    showCalcHeaderUndoPill(calcVoiceActive ? 0 : 3800);
  }

  if (autoHideMs > 0) {
    calcVoiceFadeTimer = setTimeout(() => {
      if (!calcVoiceActive) syncCalcHeaderAndLockUI();
    }, autoHideMs);
  }
}

let calcHeaderUndoTimer = null;

function hideCalcHeaderUndoPill() {
  clearTimeout(calcHeaderUndoTimer);
  const btn = document.getElementById("calcHeaderUndoBtn");
  if (btn) btn.style.display = "none";
}

function showCalcHeaderUndoPill(autoHideMs = 3500) {
  const btn = document.getElementById("calcHeaderUndoBtn");
  if (!btn) return;
  clearTimeout(calcHeaderUndoTimer);
  if (!calcVoiceAddedUids.length) {
    btn.style.display = "none";
    return;
  }
  btn.style.display = "inline-flex";
  if (autoHideMs > 0) {
    calcHeaderUndoTimer = setTimeout(() => {
      btn.style.display = "none";
    }, autoHideMs);
  }
}

function undoLastCalcManualEntry() {
  if (!calcVoiceAddedUids.length) {
    hideCalcHeaderUndoPill();
    return;
  }
  tapHaptic();
  playUndoTone();
  const uid = calcVoiceAddedUids.pop();
  const idx = cart.findIndex(c => c.uid === uid);
  if (idx !== -1) {
    cart.splice(idx, 1);
    renderBilling();
  }
  if (calcVoiceAddedUids.length > 0) {
    showCalcHeaderUndoPill(3200);
  } else {
    hideCalcHeaderUndoPill();
  }
}

function openKachchaCalc(isDirect) {
  stopDirectVoiceBilling();
  if (topScannerRunning) closeTopSplitScanner();
  stopCalcVoice(false);
  hideCalcHeaderUndoPill();
  calcDirectCheckout = isDirect;
  calcStr = "";
  calcMultiplier = null;
  calcNameLocked = false;
  calcVoiceAddedUids = [];
  document.getElementById("calcCustomNameInput").value = "";
  document.getElementById("calcExprLabel").innerText = "";
  document.getElementById("calcDisplay").innerText = "₹ 0";
  showCalcVoiceStrip("", "done", 0);

  const pad = document.getElementById("slipCalcPad");
  if (pad) pad.style.display = "grid";
  const actRow = document.getElementById("calcActionRow");
  const doneBtn = document.getElementById("calcDoneBtn");
  const addBtn = document.getElementById("calcAddBtn");
  if (actRow) {
    actRow.style.display = "grid";
    actRow.classList.toggle("direct-mode", !!isDirect);
  }
  if (doneBtn) doneBtn.style.display = isDirect ? "none" : "inline-flex";
  if (addBtn) addBtn.style.display = isDirect ? "none" : "inline-flex";
  document.getElementById("directKachchaPayRow").style.display = isDirect ? "grid" : "none";
  const titleEl = document.getElementById("calcModalTitle");
  if (titleEl) titleEl.innerText = isDirect ? "Direct Quick Bill" : "Quick Amount (+ ₹)";
  syncCalcHeaderAndLockUI();
  if (!isDirect) {
    document.body.classList.add("calc-spotlight-open");
    syncSpotlightScrollLock();
  }
  openModal("calcModal");
}

function closeSpotlightCalc() {
  stopCalcVoice(false);
  hideCalcHeaderUndoPill();
  document.body.classList.remove("calc-spotlight-open");
  syncSpotlightScrollLock();
  closeModal("calcModal");
}
function pressCalc(d) {
  playUiTick();
  if (d === ".") {
    if (calcStr.includes(".")) return;
    calcStr = calcStr === "" ? "0." : (calcStr + ".");
    refreshCalcScreen();
    return;
  }
  if (calcStr.length >= 8) return;
  if (calcStr.includes(".")) {
    const decPart = calcStr.split(".")[1] || "";
    if (decPart.length >= 2) return;
  }
  calcStr += d;
  refreshCalcScreen();
}
function pressCalcMultiply() {
  playUiTick();
  const v = parseFloat(calcStr);
  if (!v || isNaN(v)) return;
  calcMultiplier = v;
  calcStr = "";
  refreshCalcScreen();
}
function clearCalc() { playUiTick(); calcStr = ""; calcMultiplier = null; refreshCalcScreen(); }
function backspaceCalc() {
  playUiTick();
  if (calcStr.length > 0) {
    calcStr = calcStr.slice(0, -1);
  } else if (calcMultiplier !== null) {
    calcStr = String(calcMultiplier);
    calcMultiplier = null;
  }
  refreshCalcScreen();
}
function refreshCalcScreen() {
  const c = parseFloat(calcStr) || 0;
  const rawShow = calcStr.endsWith(".") ? calcStr : String(c);
  if (calcMultiplier !== null) {
    document.getElementById("calcExprLabel").innerText = `₹${calcMultiplier} × ${calcStr ? rawShow : '?'}`;
    document.getElementById("calcDisplay").innerText = "₹ " + (Math.round(calcMultiplier * c * 100) / 100);
  } else {
    document.getElementById("calcExprLabel").innerText = "";
    document.getElementById("calcDisplay").innerText = "₹ " + (calcStr ? rawShow : "0");
  }
}

/* ==================== SMART HINGLISH CALCULATOR VOICE PARSER (SIMPLE + MULTI-ITEM + LOCK-NAME BURST) ==================== */
const CALC_DEVANAGARI_MAP = {
  "राजमा": "rajma", "चीनी": "chini", "शक्कर": "shakkar", "तेल": "tel", "नमक": "namak",
  "आटा": "aata", "दूध": "doodh", "दही": "dahi", "पनीर": "paneer", "घी": "ghee",
  "दाल": "daal", "चावल": "chawal", "चाय": "chai", "पत्ती": "patti", "लक्स": "lux",
  "साबुन": "sabun", "सर्फ": "surf", "सिर्फ": "sirf", "ब्रेड": "bread", "अंडा": "anda",
  "आलू": "aalu", "प्याज": "pyaz", "टमाटर": "tamatar", "हल्दी": "haldi", "मिर्च": "mirch",
  "धनिया": "dhaniya", "जीरा": "jeera", "मसाला": "masala", "बिस्कुट": "biscuit", "पारले": "parle",
  "लेडीज": "ladies", "कुर्ती": "kurti", "कुर्ता": "kurta", "जींस": "jeans", "साड़ी": "saree",
  "पैंट": "pant", "शर्ट": "shirt", "सूट": "suit", "दुपट्टा": "dupatta", "प्लाजो": "palazzo",
  "टॉप": "top", "चप्पल": "chappal", "जूता": "joota", "मोजा": "moja",
  "नग": "nag", "पीस": "piece", "पीसेस": "pieces", "जोड़ी": "jodi", "दर्जन": "darjan",
  "किलोग्राम": "kg", "किलो": "kilo", "ग्राम": "gram", "लीटर": "litre", "लिटर": "litre",
  "पैकेट": "packet", "बोतल": "bottle", "आधा": "aadha", "पाव": "paav", "डेढ़": "dedh",
  "ढाई": "dhai", "सवा": "sawa", "साढ़े": "sadhe", "पौने": "paune",
  "सौ": "sau", "हजार": "hazar", "हज़ार": "hazar",
  "रुपये": "rupaye", "रुपए": "rupaye", "रुपया": "rupaye",
  "वाले": "wale", "वाला": "wala", "वाली": "wali", "से": "se", "के": "ke", "का": "ka", "की": "ki",
  "और": "aur", "फिर": "phir", "अब": "ab", "बस": "bas", "हो गया": "done", "डन": "done", "खत्म": "done",
  "एक": "ek", "दो": "do", "तीन": "teen", "चार": "char", "पांच": "paanch", "पाँच": "paanch",
  "छह": "chhe", "छे": "chhe", "सात": "saat", "आठ": "aath", "नौ": "nau", "दस": "das",
  "ग्यारह": "gyarah", "बारह": "barah", "तेरह": "terah", "चौदह": "chaudah", "पंद्रह": "pandrah",
  "सोलह": "solah", "सत्रह": "satrah", "अठारह": "atharah", "उन्नीस": "unnis",
  "बीस": "bees", "पच्चीस": "pachis", "तीस": "tees", "पैंतीस": "paitis", "चालीस": "chalis",
  "पैंतालीस": "paitalis", "पचास": "pachas", "साठ": "saath", "सत्तर": "sattar", "अस्सी": "assi", "नब्बे": "nabbe"
};

const CALC_COMPOUND_NUMS = [
  [/\b(?:sadhe|saadhe)\s+(?:ek|1)\s*sau\b/gi, "150"],
  [/\b(?:sadhe|saadhe)\s+(?:do|2)\s*sau\b/gi, "250"],
  [/\b(?:sadhe|saadhe)\s+(?:teen|3)\s*sau\b/gi, "350"],
  [/\b(?:sadhe|saadhe)\s+(?:char|chaar|4)\s*sau\b/gi, "450"],
  [/\b(?:sadhe|saadhe)\s+(?:panch|paanch|5)\s*sau\b/gi, "550"],
  [/\b(?:sadhe|saadhe)\s+(?:chhe|6)\s*sau\b/gi, "650"],
  [/\b(?:sadhe|saadhe)\s+(?:saat|sat|7)\s*sau\b/gi, "750"],
  [/\b(?:sadhe|saadhe)\s+(?:aath|8)\s*sau\b/gi, "850"],
  [/\b(?:sadhe|saadhe)\s+(?:nau|9)\s*sau\b/gi, "950"],
  [/\b(?:dedh|dhed)\s*sau\b/gi, "150"],
  [/\b(?:dhai|adai|dhaai)\s*sau\b/gi, "250"],
  [/\b(?:sawa|sava)\s*sau\b/gi, "125"],
  [/\b(?:sawa|sava)\s+(?:do|2)\s*sau\b/gi, "225"],
  [/\b(?:sawa|sava)\s+(?:teen|3)\s*sau\b/gi, "325"],
  [/\b(?:sawa|sava)\s+(?:char|chaar|4)\s*sau\b/gi, "425"],
  [/\b(?:sawa|sava)\s+(?:panch|paanch|5)\s*sau\b/gi, "525"],
  [/\b(?:paune|pone)\s*sau\b/gi, "75"],
  [/\b(?:paune|pone)\s+(?:do|2)\s*sau\b/gi, "175"],
  [/\b(?:paune|pone)\s+(?:teen|3)\s*sau\b/gi, "275"],
  [/\b(?:paune|pone)\s+(?:char|chaar|4)\s*sau\b/gi, "375"],
  [/\b(?:paune|pone)\s+(?:panch|paanch|5)\s*sau\b/gi, "475"],
  [/\b(?:dedh|dhed)\s*(?:hazar|hajar)\b/gi, "1500"],
  [/\b(?:dhai|dhaai)\s*(?:hazar|hajar)\b/gi, "2500"]
];

const CALC_SPOKEN_NUM_MAP = {
  "ek": "1", "one": "1", "do": "2", "two": "2", "teen": "3", "three": "3",
  "char": "4", "chaar": "4", "four": "4", "panch": "5", "paanch": "5", "five": "5",
  "chhe": "6", "chhah": "6", "six": "6", "saat": "7", "sat": "7", "seven": "7",
  "aath": "8", "ath": "8", "eight": "8", "nau": "9", "nine": "9", "das": "10", "ten": "10",
  "gyarah": "11", "eleven": "11", "barah": "12", "twelve": "12", "terah": "13", "thirteen": "13",
  "chaudah": "14", "fourteen": "14", "pandrah": "15", "fifteen": "15",
  "solah": "16", "sixteen": "16", "satrah": "17", "seventeen": "17",
  "atharah": "18", "eighteen": "18", "unnis": "19", "nineteen": "19",
  "bees": "20", "bis": "20", "twenty": "20", "pachis": "25", "pachees": "25",
  "tees": "30", "thirty": "30", "paitis": "35", "chalis": "40", "forty": "40",
  "paitalis": "45", "pachas": "50", "fifty": "50", "saath": "60", "sixty": "60",
  "sattar": "70", "seventy": "70", "assi": "80", "eighty": "80", "nabbe": "90", "ninety": "90"
};

const CALC_COUNT_UNIT_RE = /^(?:nag|nug|piece|pieces|pcs|pices|peices|pic|pics|jodi|pair|pairs|pkt|packet|packets|bottle|bottles|dabba|box|boxes|set|sets|dozen|darjan)$/i;
const CALC_WEIGHT_UNIT_RE = /^(?:kilo|kg|kilogram|gram|grams|gm|gms|g|litre|liter|ltr|l|ml|mg)$/i;
const CALC_CONNECTOR_RE = /^(?:ke|ka|ki|se|wale|wala|wali|rupaye|rupees|rupee|rs|per|into|x|×|guna|by|@|at|for|of|in|mein|me|aur|and|plus|phir|ab|next|change|item|naam|name)$/i;
const CALC_RATE_HINT_RE = /^(?:se|wale|wala|wali|rupaye|rupees|rupee|rs|@|per)$/i;

function normalizeCalcSpeechText(raw) {
  let t = String(raw || "")
    .replace(/[०-९]/g, ch => String(ch.charCodeAt(0) - 0x0966))
    .replace(/₹/g, " rs ")
    .replace(/\brs\.?\s*/gi, " rs ")
    .replace(/[;/|]/g, " , ");

  Object.keys(CALC_DEVANAGARI_MAP).forEach(k => {
    if (t.includes(k)) t = t.split(k).join(" " + CALC_DEVANAGARI_MAP[k] + " ");
  });

  // Transliterate any remaining Devanagari product names smoothly
  if (/[\u0900-\u097F]/.test(t)) {
    t = toHinglishText(t);
  }

  t = t.replace(/\s+/g, " ").trim();

  // Compound Hindi hundreds/thousands first
  CALC_COMPOUND_NUMS.forEach(([re, rep]) => { t = t.replace(re, rep); });

  // Spoken single numbers -> digits (keep "do" after "de" out, otherwise safe for retail speech)
  t = t.replace(/\b([a-z]+)\b/gi, (m, w) => {
    const lw = w.toLowerCase();
    return CALC_SPOKEN_NUM_MAP[lw] !== undefined ? CALC_SPOKEN_NUM_MAP[lw] : m;
  });

  // Combine "2 sau 50" -> "250", "4 sau 30" -> "430", "3 sau" -> "300", "2 hazar" -> "2000"
  t = t.replace(/\b(\d)\s*sau\s+(\d{1,2})\b/gi, (_, h, r) => String(Number(h) * 100 + Number(r)));
  t = t.replace(/\b(\d)\s*sau\b/gi, (_, h) => String(Number(h) * 100));
  t = t.replace(/\bsau\b/gi, "100");
  t = t.replace(/\b(\d+)\s*(?:hazar|hajar)\s+(\d{1,3})\b/gi, (_, th, r) => String(Number(th) * 1000 + Number(r)));
  t = t.replace(/\b(\d+)\s*(?:hazar|hajar)\b/gi, (_, th) => String(Number(th) * 1000));

  // Common Indian ASR fix: "sirf 25" / "sarf 25" -> "Surf 25"
  t = t.replace(/\b(?:sirf|sarf)\b(?=\s+\d)/gi, "Surf");

  return t.replace(/\s+/g, " ").trim();
}

function isCalcNumToken(tok) {
  return /^\d+(?:\.\d+)?$/.test(tok);
}

function resolveCalcPairFromTokens(tokens, defaultOrder = "RATE_QTY") {
  // Collect all numbers with their immediate left/right unit & connector context
  const nums = [];
  for (let i = 0; i < tokens.length; i++) {
    if (isCalcNumToken(tokens[i])) {
      const next1 = (tokens[i + 1] || "").toLowerCase();
      const next2 = (tokens[i + 2] || "").toLowerCase();
      const prev1 = (tokens[i - 1] || "").toLowerCase();
      nums.push({
        val: parseFloat(tokens[i]),
        idx: i,
        hasCountUnit: CALC_COUNT_UNIT_RE.test(next1),
        hasRateHint: CALC_RATE_HINT_RE.test(next1) || CALC_RATE_HINT_RE.test(next2) || prev1 === "rs"
      });
    }
  }
  if (!nums.length) return null;
  if (nums.length === 1) {
    return { sell: nums[0].val, qty: 1, consumed: 1 };
  }

  const a = nums[0];
  const b = nums[1];

  // Explicit count unit ("3 nag 250 ke", "2 nag 45 se", "250 ke 3 piece") ALWAYS overrides default order!
  if (a.hasCountUnit && !b.hasCountUnit) {
    return { qty: a.val, sell: b.val, consumed: 2 };
  }
  if (b.hasCountUnit && !a.hasCountUnit) {
    return { sell: a.val, qty: b.val, consumed: 2 };
  }

  // Explicit rate hint ("125 se 12" vs "12 125 se" / "4 400 wale")
  if (a.hasRateHint && !b.hasRateHint) {
    return { sell: a.val, qty: b.val, consumed: 2 };
  }
  if (b.hasRateHint && !a.hasRateHint) {
    return { qty: a.val, sell: b.val, consumed: 2 };
  }

  // Pure pair ("250 ke 3", "400 ke 4", "150 ka 3") -> follow user's chosen order
  if (defaultOrder === "QTY_RATE") {
    return { qty: a.val, sell: b.val, consumed: 2 };
  }
  return { sell: a.val, qty: b.val, consumed: 2 };
}

function cleanCalcItemName(wordsArr) {
  const cleaned = wordsArr
    .filter(w => w && w !== "," && !CALC_CONNECTOR_RE.test(w) && !CALC_COUNT_UNIT_RE.test(w))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? toHinglishText(cleaned) : "";
}

function extractWeightTagAndStrip(segText) {
  let working = segText;
  let weightTag = "";

  const fracPatterns = [
    [/\b(?:aadha|adha|half)\s*(?:kilo|kg|kilogram)\b/i, "500g"],
    [/\b(?:paav|pao|pav)\s*(?:kilo|kg|kilogram)?\b/i, "250g"],
    [/\b(?:dedh|dhed)\s*(?:kilo|kg|kilogram)\b/i, "1.5 Kg"],
    [/\b(?:dhai|dhaai)\s*(?:kilo|kg|kilogram)\b/i, "2.5 Kg"],
    [/\b(?:sawa|sava)\s*(?:kilo|kg|kilogram)\b/i, "1.25 Kg"],
    [/\b(?:aadha|adha|half)\s*(?:litre|liter|ltr)\b/i, "500ml"]
  ];
  for (const [re, label] of fracPatterns) {
    if (re.test(working)) {
      weightTag = label;
      working = working.replace(re, " ");
      break;
    }
  }

  if (!weightTag) {
    const mNumUnit = working.match(/\b(\d+(?:\.\d+)?)\s*(kilo|kg|kilogram|gram|grams|gm|gms|g|litre|liter|ltr|ml)\b/i);
    if (mNumUnit) {
      const q = mNumUnit[1];
      const uRaw = mNumUnit[2].toLowerCase();
      let uFmt = "Kg";
      if (/^gram|^gm|^g$/.test(uRaw)) uFmt = "g";
      else if (/^lit|^ltr$/.test(uRaw)) uFmt = "Ltr";
      else if (uRaw === "ml") uFmt = "ml";
      weightTag = (uFmt === "g" || uFmt === "ml") ? `${q}${uFmt}` : `${q} ${uFmt}`;
      working = working.slice(0, mNumUnit.index) + " " + working.slice(mNumUnit.index + mNumUnit[0].length);
    }
  }

  return { working: working.replace(/\s+/g, " ").trim(), weightTag };
}

function splitImplicitMultiItemSegments(normText) {
  // First split by explicit commas / conjunctions
  const coarse = normText
    .split(/(?:,|\baur\b|\band\b|\bplus\b|\bphir\b)/i)
    .map(s => s.trim())
    .filter(Boolean);

  const segments = [];
  for (const chunk of coarse) {
    const toks = chunk.split(/\s+/).filter(Boolean);
    let buf = [];
    for (let i = 0; i < toks.length; i++) {
      const tk = toks[i];
      buf.push(tk);

      if (!isCalcNumToken(tk)) continue;

      // Peek ahead to decide if this number ends the current item
      let j = i + 1;
      const next1 = toks[j] || "";

      // Number followed by weight/count unit stays in the SAME item (e.g. "1 kilo", "2 nag", "250 gram")
      if (CALC_WEIGHT_UNIT_RE.test(next1) || CALC_COUNT_UNIT_RE.test(next1)) {
        continue;
      }

      // Absorb trailing price/rate suffix words like "ka", "ke", "se", "wale", "rupaye"
      const connStart = j;
      while (j < toks.length && CALC_CONNECTOR_RE.test(toks[j])) {
        j++;
      }

      // If connector is immediately followed by another number (e.g. "250 ke 3", "45 se 2"), stay in SAME item!
      if (j < toks.length && isCalcNumToken(toks[j])) {
        continue;
      }

      // Otherwise, if there is a product-name word ahead, absorb the trailing connectors & split here!
      if (j < toks.length) {
        for (let k = connStart; k < j; k++) buf.push(toks[k]);
        i = j - 1;
        segments.push(buf.join(" "));
        buf = [];
      }
    }
    if (buf.length) segments.push(buf.join(" "));
  }
  return segments;
}

function parseCalcMultiItems(raw, defaultOrder = "RATE_QTY") {
  const norm = normalizeCalcSpeechText(raw);
  if (!norm) return [];
  const segs = splitImplicitMultiItemSegments(norm);
  const items = [];

  for (const seg of segs) {
    const { working, weightTag } = extractWeightTagAndStrip(seg);
    const toks = working.split(/\s+/).filter(Boolean);
    const resolved = resolveCalcPairFromTokens(toks, defaultOrder);
    if (!resolved || !resolved.sell || resolved.sell <= 0) continue;

    const nameWords = toks.filter(t => !isCalcNumToken(t) && !CALC_WEIGHT_UNIT_RE.test(t));
    let baseName = cleanCalcItemName(nameWords);
    if (weightTag) {
      baseName = baseName ? `${baseName} (${weightTag})` : weightTag;
    }
    items.push({
      name: baseName || "Quick Item",
      sell: round2Money(resolved.sell),
      qty: Math.max(0.01, round2Money(resolved.qty))
    });
  }
  return items;
}

function parseCalcLockBurst(raw, activeLockedName = "", defaultOrder = "RATE_QTY") {
  const norm = normalizeCalcSpeechText(raw);
  if (!norm) return { newName: null, entries: [] };

  const toks = norm.replace(/,/g, " , ").split(/\s+/).filter(Boolean);
  const entries = [];
  let runningName = activeLockedName || "";
  let latestNewName = null;
  let pendingNameWords = [];
  let i = 0;

  while (i < toks.length) {
    const tk = toks[i];

    if (tk === ",") {
      if (pendingNameWords.length > 0) {
        const nm = cleanCalcItemName(pendingNameWords);
        if (nm) {
          runningName = nm;
          latestNewName = nm;
        }
        pendingNameWords = [];
      }
      i++;
      continue;
    }

    if (!isCalcNumToken(tk)) {
      if (!CALC_CONNECTOR_RE.test(tk) && !CALC_COUNT_UNIT_RE.test(tk) && !CALC_WEIGHT_UNIT_RE.test(tk)) {
        pendingNameWords.push(tk);
      }
      i++;
      continue;
    }

    // We hit a number! First flush any accumulated product-name words as the new locked name
    if (pendingNameWords.length > 0) {
      const nm = cleanCalcItemName(pendingNameWords);
      if (nm) {
        runningName = nm;
        latestNewName = nm;
      }
      pendingNameWords = [];
    }

    // Gather a numeric pair (at most 2 numbers separated only by connectors/units)
    const pairToks = [tk];
    let numCount = 1;
    let j = i + 1;

    while (j < toks.length) {
      const nt = toks[j];
      if (nt === ",") {
        j++;
        break;
      }
      if (isCalcNumToken(nt)) {
        if (numCount < 2) {
          pairToks.push(nt);
          numCount++;
          j++;
          // Absorb trailing unit/rate hint right after the 2nd number (e.g. "3 nag 250 ke", "4 piece 400 wale", "12 piece 125 se")
          while (j < toks.length && (CALC_COUNT_UNIT_RE.test(toks[j]) || CALC_RATE_HINT_RE.test(toks[j]) || /^(?:ke|ka|ki)$/i.test(toks[j]))) {
            pairToks.push(toks[j]);
            j++;
          }
          break;
        } else {
          break;
        }
      } else if (CALC_COUNT_UNIT_RE.test(nt) || CALC_CONNECTOR_RE.test(nt) || CALC_WEIGHT_UNIT_RE.test(nt)) {
        // Peek ahead: if another number follows these connectors/units, include them in this pair; if a new item name follows, stop!
        let k = j;
        while (k < toks.length && (CALC_COUNT_UNIT_RE.test(toks[k]) || CALC_CONNECTOR_RE.test(toks[k]) || CALC_WEIGHT_UNIT_RE.test(toks[k]))) {
          k++;
        }
        if (k < toks.length && isCalcNumToken(toks[k]) && numCount < 2) {
          pairToks.push(nt);
          j++;
        } else {
          // Absorb trailing hint words attached to number 1 before stopping
          if (CALC_COUNT_UNIT_RE.test(nt) || CALC_RATE_HINT_RE.test(nt) || /^(?:ke|ka|ki)$/i.test(nt)) {
            pairToks.push(nt);
            j++;
          }
          break;
        }
      } else {
        // Next token is a brand new product-name word -> stop pair here
        break;
      }
    }

    const pair = resolveCalcPairFromTokens(pairToks, defaultOrder);
    if (pair && pair.sell > 0) {
      entries.push({
        name: runningName || "Quick Item",
        sell: round2Money(pair.sell),
        qty: Math.max(0.01, round2Money(pair.qty))
      });
    }
    i = j;
  }

  // Flush trailing pure item name (e.g. user said "Ladies Kurti" or "Ab Jeans")
  if (pendingNameWords.length > 0) {
    const nm = cleanCalcItemName(pendingNameWords);
    if (nm) {
      runningName = nm;
      latestNewName = nm;
    }
  }

  return { newName: latestNewName, entries };
}

function parseCalcSimpleEntry(raw, defaultOrder = "RATE_QTY") {
  const norm = normalizeCalcSpeechText(raw);
  if (!norm) return { name: "", sell: null, qty: 1 };
  const { working, weightTag } = extractWeightTagAndStrip(norm);
  const toks = working.replace(/,/g, " ").split(/\s+/).filter(Boolean);
  const resolved = resolveCalcPairFromTokens(toks, defaultOrder);
  const nameWords = toks.filter(t => !isCalcNumToken(t) && !CALC_WEIGHT_UNIT_RE.test(t));
  let nm = cleanCalcItemName(nameWords);
  if (weightTag) nm = nm ? `${nm} (${weightTag})` : weightTag;
  return {
    name: nm,
    sell: resolved ? round2Money(resolved.sell) : null,
    qty: resolved ? Math.max(0.01, round2Money(resolved.qty)) : 1
  };
}

function addCalcVoiceItemToParchi(entry) {
  const uid = "u_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
  const obj = {
    uid,
    id: "kachcha_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
    name: entry.name || "Quick Item",
    emoji: "🧾",
    photo: "",
    unit: "Pcs",
    buy: 0,
    sell: entry.sell,
    qty: entry.qty,
    gstRate: getShop().gstEnabled ? (getShop().defaultGstRate || 5) : 0
  };
  calcVoiceAddedUids.push(uid);
  insertItemAtTopOfCart(obj);

  // Mirror last added calculation on the black calc screen for instant visual confirmation
  if (entry.qty !== 1) {
    calcMultiplier = entry.sell;
    calcStr = String(entry.qty);
  } else {
    calcMultiplier = null;
    calcStr = String(entry.sell);
  }
  refreshCalcScreen();
  return uid;
}

function undoLastCalcVoiceEntry() {
  if (!calcVoiceAddedUids.length) return;
  tapHaptic();
  playUndoTone();
  const uid = calcVoiceAddedUids.pop();
  const idx = cart.findIndex(c => c.uid === uid);
  let removedName = "Entry";
  if (idx !== -1) {
    removedName = `${cart[idx].name} (₹${round2Money(cart[idx].sell * cart[idx].qty)})`;
    cart.splice(idx, 1);
    renderBilling();
  }
  showCalcVoiceStrip(
    `↩️ Wapas liya: ${removedName}`,
    calcVoiceActive ? "listening" : "done",
    calcVoiceActive ? 0 : 2400
  );
}

function resetCalcVoiceSilenceTimer(ms) {
  clearTimeout(calcVoiceSilenceTimer);
  calcVoiceSilenceTimer = setTimeout(() => {
    if (calcVoiceActive) stopCalcVoice(true);
  }, ms);
}

function stopCalcVoice(fromSilenceOrDone = false) {
  const wasActive = calcVoiceActive;
  const mode = getCalcVoiceMode();
  const simpleText = (wasActive && mode === "SIMPLE")
    ? mergeSpeechSegments([...calcVoiceSimpleCommitted, calcVoiceSimpleFinal, calcVoiceSimpleInterim])
    : "";

  calcVoiceActive = false;
  clearTimeout(calcVoiceSilenceTimer);
  clearTimeout(calcVoiceMaxTimer);
  clearTimeout(calcVoiceRestartTimer);
  if (calcVoiceRec) {
    const r = calcVoiceRec;
    calcVoiceRec = null;
    try { r.onresult = null; r.onerror = null; r.onend = null; r.stop(); } catch (e) {}
  }

  document.getElementById("calcVoiceMicBtn")?.classList.remove("voice-active");
  document.getElementById("calcNameCapsule")?.classList.remove("voice-listening-bar");
  syncCalcHeaderAndLockUI();

  if (wasActive && mode === "SIMPLE" && simpleText) {
    applySimpleCalcVoiceText(simpleText, true);
    return;
  }

  if (fromSilenceOrDone) {
    if (calcVoiceAddedUids.length > 0) {
      showCalcVoiceStrip(`✅ ${calcVoiceAddedUids.length} item Parchi mein jud gaye`, "done", 2600);
    } else {
      showCalcVoiceStrip("", "done", 0);
    }
  } else {
    showCalcVoiceStrip("", "done", 0);
  }
}

function applySimpleCalcVoiceText(rawText, isFinal = false) {
  const parsed = parseCalcSimpleEntry(rawText, getCalcVoiceOrder());
  const nameInp = document.getElementById("calcCustomNameInput");
  if (parsed.name && nameInp) {
    nameInp.value = parsed.name;
  }
  if (parsed.sell !== null && parsed.sell > 0) {
    if (parsed.qty !== 1) {
      calcMultiplier = parsed.sell;
      calcStr = String(parsed.qty);
    } else {
      calcMultiplier = null;
      calcStr = String(parsed.sell);
    }
    refreshCalcScreen();
  }
  if (isFinal) {
    const parts = [];
    if (parsed.name) parts.push(parsed.name);
    if (parsed.sell) parts.push(parsed.qty !== 1 ? `₹${parsed.sell} × ${parsed.qty}` : `₹${parsed.sell}`);
    if (parts.length) {
      playAddChime();
      showCalcVoiceStrip(`✅ ${parts.join(" • ")} (Add ya Done dabayein)`, "done", 2800);
    } else {
      showCalcVoiceStrip("", "done", 0);
    }
  }
}

function processCalcVoiceFinalChunk(cleanSpoken) {
  const mode = calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
  const order = getCalcVoiceOrder();

  if (mode === "MULTI_ITEM") {
    const items = parseCalcMultiItems(cleanSpoken, order);
    if (items.length > 0) {
      items.forEach(it => addCalcVoiceItemToParchi(it));
      const summary = items.map(it => it.qty !== 1 ? `${it.name} ${it.qty}×₹${it.sell}` : `${it.name} ₹${it.sell}`).join(", ");
      showCalcVoiceStrip(`✅ Added: ${summary} • Parchi: ${cart.length}`, "listening");
    } else {
      showCalcVoiceStrip(`Suna: "${toHinglishText(cleanSpoken)}" • Naam + rate bolein`, "listening");
    }
    return;
  }

  if (mode === "LOCK_BURST") {
    const nameInp = document.getElementById("calcCustomNameInput");
    const curLocked = (nameInp?.value || "").trim();
    const res = parseCalcLockBurst(cleanSpoken, curLocked, order);

    if (res.newName) {
      if (nameInp) nameInp.value = res.newName;
      calcNameLocked = true;
      syncCalcHeaderAndLockUI();
      if (!res.entries.length) {
        playAddChime();
        showCalcVoiceStrip(`🔒 Locked: ${res.newName} • Ab rate × qty bolein`, "listening");
        return;
      }
    }

    if (res.entries.length > 0) {
      res.entries.forEach(e => addCalcVoiceItemToParchi(e));
      const last = res.entries[res.entries.length - 1];
      const lbl = res.entries.map(e => `${e.qty}×₹${e.sell}`).join(", ");
      showCalcVoiceStrip(`🔒 ${last.name}: +${lbl} • Parchi: ${cart.length}`, "listening");
    } else {
      showCalcVoiceStrip(`Suna: "${toHinglishText(cleanSpoken)}"`, "listening");
    }
  }
}

function voiceFillKachchaCalc() {
  tapHaptic();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speak("Is browser mein voice support nahi hai.");
    return;
  }

  // Tapping active red mic again stops cleanly
  if (calcVoiceActive) {
    playUiTick();
    stopCalcVoice(true);
    return;
  }

  // Stop any other active mic first
  stopDirectVoiceBilling();
  stopActiveVoiceSearch();

  playUiTick();
  calcVoiceActive = true;
  calcVoiceLastKey = "";
  calcVoiceLastAt = 0;
  calcVoiceSimpleCommitted = [];
  calcVoiceSimpleFinal = "";
  calcVoiceSimpleInterim = "";

  const mode = calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
  const order = getCalcVoiceOrder();
  const micBtn = document.getElementById("calcVoiceMicBtn");
  const capsule = document.getElementById("calcNameCapsule");
  const nameInpEl = document.getElementById("calcCustomNameInput");
  if (micBtn) micBtn.classList.add("voice-active");
  if (capsule) capsule.classList.add("voice-listening-bar");

  if (mode === "MULTI_ITEM") {
    if (nameInpEl) nameInpEl.value = "";
    showCalcVoiceStrip('Sun raha hoon... items bolein (jaise "Rajma 45, Sabun 20")', "listening");
  } else if (mode === "LOCK_BURST") {
    const curName = (nameInpEl?.value || "").trim();
    if (curName) {
      calcNameLocked = true;
      syncCalcHeaderAndLockUI();
      const ex = order === "QTY_RATE" ? '"3 nag 250 ke"' : '"250 ke 3"';
      showCalcVoiceStrip(`Sun raha hoon... ${ex}`, "listening");
    } else {
      showCalcVoiceStrip('Sun raha hoon... pehle naam bolein', "listening");
    }
  } else {
    if (nameInpEl) nameInpEl.value = "";
    showCalcVoiceStrip('Sun raha hoon... bolein (jaise "Dal chawal 80")', "listening");
  }

  resetCalcVoiceSilenceTimer(7500);
  clearTimeout(calcVoiceMaxTimer);
  calcVoiceMaxTimer = setTimeout(() => {
    if (calcVoiceActive) stopCalcVoice(true);
  }, 45000);

  const launchCalcRecognizer = () => {
    if (!calcVoiceActive) return;
    calcVoiceFinalIdx = -1;
    calcVoiceSimpleFinal = "";
    calcVoiceSimpleInterim = "";

    try {
      const rec = new SR();
      calcVoiceRec = rec;
      rec.lang = "en-IN";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (e) => {
        if (!calcVoiceActive) return;
        const activeMode = calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();

        if (activeMode === "SIMPLE") {
          const finals = [];
          const interims = [];
          for (let i = 0; i < e.results.length; i++) {
            const t = (e.results[i][0]?.transcript || "").trim();
            if (!t) continue;
            if (e.results[i].isFinal) finals.push(t);
            else interims.push(t);
          }
          calcVoiceSimpleFinal = mergeSpeechSegments(finals);
          calcVoiceSimpleInterim = mergeSpeechSegments(interims);
          const combined = mergeSpeechSegments([
            ...calcVoiceSimpleCommitted,
            calcVoiceSimpleFinal,
            calcVoiceSimpleInterim
          ]);
          if (!combined) return;
          resetCalcVoiceSilenceTimer(3200);
          const stopReq = PROD_VOICE_STOP_RE.test(combined);
          const clean = stopReq ? combined.replace(PROD_VOICE_STOP_RE, "").trim() : combined;
          applySimpleCalcVoiceText(clean, false);
          showCalcVoiceStrip(`🎙️ ${clean}`, "listening");
          if (stopReq) {
            calcVoiceSimpleCommitted = [clean];
            calcVoiceSimpleFinal = "";
            calcVoiceSimpleInterim = "";
            stopCalcVoice(true);
          }
          return;
        }

        // Continuous streaming for MULTI_ITEM and LOCK_BURST
        let interimBuf = "";
        for (let i = Math.max(0, e.resultIndex || 0); i < e.results.length; i++) {
          const res = e.results[i];
          const txt = (res[0]?.transcript || "").trim();
          if (!txt) continue;

          resetCalcVoiceSilenceTimer(5500);

          if (res.isFinal && i > calcVoiceFinalIdx) {
            calcVoiceFinalIdx = i;
            const stopReq = PROD_VOICE_STOP_RE.test(txt);
            const cleanSpoken = stopReq ? txt.replace(PROD_VOICE_STOP_RE, "").trim() : txt;

            if (cleanSpoken) {
              const key = cleanSpoken.toLowerCase();
              const now = Date.now();
              if (!(key === calcVoiceLastKey && (now - calcVoiceLastAt) < 1500)) {
                calcVoiceLastKey = key;
                calcVoiceLastAt = now;
                processCalcVoiceFinalChunk(cleanSpoken);
              }
            }

            if (stopReq) {
              stopCalcVoice(true);
              return;
            }
          } else if (!res.isFinal) {
            interimBuf += txt + " ";
          }
        }

        if (interimBuf.trim()) {
          showCalcVoiceStrip(`🎙️ ${interimBuf.trim()}`, "listening");
        }
      };

      rec.onerror = (ev) => {
        if (!calcVoiceActive) return;
        const err = ev && ev.error ? ev.error : "";
        if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
          stopCalcVoice(false);
          speak("Mic permission allow karein.");
        }
      };

      rec.onend = () => {
        if (!calcVoiceActive) return;
        const activeMode = calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
        if (activeMode === "SIMPLE") {
          const piece = mergeSpeechSegments([calcVoiceSimpleFinal, calcVoiceSimpleInterim]);
          if (piece) {
            const last = calcVoiceSimpleCommitted[calcVoiceSimpleCommitted.length - 1] || "";
            if (piece.toLowerCase() !== last.toLowerCase()) calcVoiceSimpleCommitted.push(piece);
          }
          calcVoiceSimpleFinal = "";
          calcVoiceSimpleInterim = "";
        }
        clearTimeout(calcVoiceRestartTimer);
        calcVoiceRestartTimer = setTimeout(() => {
          if (calcVoiceActive) launchCalcRecognizer();
        }, 130);
      };

      rec.start();
    } catch (e) {
      stopCalcVoice(true);
    }
  };

  launchCalcRecognizer();
}

function confirmCalc(mode) {
  const c = Number(calcStr) || 0;
  const unitPrice = calcMultiplier !== null ? calcMultiplier : c;
  const qty = calcMultiplier !== null ? (c > 0 ? c : 1) : 1;
  if (!unitPrice || unitPrice <= 0) {
    if (mode === "DONE") closeSpotlightCalc();
    return;
  }
  const name = toHinglishText(document.getElementById("calcCustomNameInput").value.trim()) || "Quick Item";
  const obj = {
    uid: "u_" + Date.now() + Math.random(),
    id: "kachcha_" + Date.now(),
    name,
    emoji: "🧾",
    photo: "",
    unit: "Pcs",
    buy: 0,
    sell: unitPrice,
    qty,
    gstRate: getShop().gstEnabled ? (getShop().defaultGstRate || 5) : 0
  };
  if (mode === "ADD_MORE") {
    calcVoiceAddedUids.push(obj.uid);
    insertItemAtTopOfCart(obj);
    calcStr = "";
    calcMultiplier = null;
    if (!calcNameLocked) {
      document.getElementById("calcCustomNameInput").value = "";
    }
    refreshCalcScreen();
    // Clean header Undo pill only — NEVER pop the black voice audio chamber on manual keypad + Add!
    showCalcHeaderUndoPill(3500);
    return;
  }
  if (mode === "DONE") {
    insertItemAtTopOfCart(obj);
    closeSpotlightCalc();
    return;
  }
  closeSpotlightCalc();
  cart = [obj];
  cartDiscount = 0;
  cartChargeValues = {};
  isLoyaltyRedeemed = false;
  if (mode === "ONLINE") startOnlineQrCheckout();
  else if (mode === "UDHAAR") openUdhaarCheckout();
  else finalizeSale("CASH");
}

/* ==================== 11. PARCHI, DUAL KACHCHA/GST SWITCH & LOYALTY ==================== */
const renderProductVisual = (p, isGrid) => {
  const isIdbPending = p && p.photo && typeof p.photo === "string" && p.photo.startsWith("idb:");
  const hasRealPhoto = p && p.photo && typeof p.photo === "string" && !isIdbPending;
  if (hasRealPhoto) {
    return isGrid
      ? `<img src="${p.photo}" class="prod-thumb" loading="lazy" decoding="async" alt="" />`
      : `<img src="${p.photo}" decoding="async" alt="" />`;
  }
  if (isIdbPending && p.id) {
    return isGrid
      ? `<div class="emoji" data-idb-prod-id="${escapeHtml(p.id)}" data-idb-grid="1">${p?.emoji || '📦'}</div>`
      : `<span data-idb-prod-id="${escapeHtml(p.id)}" data-idb-grid="0">${p?.emoji || '📦'}</span>`;
  }
  return isGrid ? `<div class="emoji">${p?.emoji || '📦'}</div>` : (p?.emoji || '📦');
};

let shopSearchDebounceTimer = null;
function debouncedShopSearch() {
  shopGridLimit = 60;
  clearTimeout(shopSearchDebounceTimer);
  shopSearchDebounceTimer = setTimeout(renderMyShopCatalog, 110);
}

let billingSearchDebounceTimer = null;
function debouncedBillingSearch() {
  billingGridLimit = 60;
  clearTimeout(billingSearchDebounceTimer);
  billingSearchDebounceTimer = setTimeout(renderBillingGrid, 110);
}

function resetAllShopFilters() {
  playUiTick();
  lowStockOnlyFilter = false;
  shopTagFilter = "ALL";
  const inp = document.getElementById("shopSearchInput");
  if (inp) inp.value = "";
  ["shopTagAll", "shopTagNew", "shopTagClearance"].forEach((id, i) => {
    const el = document.getElementById(id);
    if (el) el.className = "filter-pill" + (i === 0 ? " active" : "");
  });
  renderMyShopCatalog();
}

function setCurrentBillMode(mode) {
  const shop = getShop();
  if (shop.billingTypeMode === "ONLY_GST") return;
  playUiTick();
  shop.currentBillMode = mode;
  saveState();
  renderBilling();
}

function toggleLoyaltyDrawerStrip() {
  playUiTick();
  isLoyaltyDrawerOpen = !isLoyaltyDrawerOpen;
  renderBilling();
}

function insertItemAtTopOfCart(item) {
  tapHaptic();
  playAddChime();
  if (item.origSell === undefined) item.origSell = item.sell;
  newlyAddedUid = item.uid;
  cart.unshift(item);
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  const parchiBox = document.getElementById("parchiBox");
  if (parchiBox) parchiBox.scrollTop = 0;
}

function addProductToCart(prodId, qtyToAdd = 1, opts = {}) {
  const shop = getShop();
  const prod = shop.products.find(p => p.id === prodId);
  if (!prod) return;

  tapHaptic();
  const idx = cart.findIndex(c => c.id === prod.id && c.sell === prod.sell && !c.isExchange);
  const isRepeat = idx !== -1;

  if (!opts.silentSound) {
    if (opts.isScan) {
      if (isRepeat) playRepeatScanChime();
      else playMarimbaScanMatch();
    } else {
      playAddChime();
    }
  }

  let nextQtyInCart = qtyToAdd;
  if (isRepeat) {
    const ex = cart[idx];
    ex.qty = Math.round((ex.qty + qtyToAdd) * 100) / 100;
    ex.photo = prod.photo || ex.photo || "";
    nextQtyInCart = ex.qty;
    newlyAddedUid = ex.uid;
    cart.splice(idx, 1);
    cart.unshift(ex);
  } else {
    const uid = "u_" + Date.now() + Math.random();
    newlyAddedUid = uid;
    cart.unshift({
      uid, id: prod.id, name: prod.name, emoji: prod.emoji,
      photo: prod.photo || "", unit: prod.unit || "Pcs",
      buy: prod.buy || 0, sell: prod.sell, origSell: prod.sell, qty: qtyToAdd,
      gstRate: prod.gstRate !== undefined ? prod.gstRate : (shop.defaultGstRate || 5),
      hsn: prod.hsn || "",
      isExchange: false
    });
  }

  // Non-blocking soft warning if stock is 0 or cart qty exceeds available stock
  const availStock = Number(prod.stock) || 0;
  if (availStock <= 0 || nextQtyInCart > availStock) {
    showBillStockWarning(prod.name, availStock, prod.unit);
  }

  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  const parchiBox = document.getElementById("parchiBox");
  if (parchiBox) parchiBox.scrollTop = 0;
}

function onBillingLoyaltyPhoneChange() {
  activeLoyaltyPhone = document.getElementById("billingLoyaltyPhone").value.replace(/\D/g, "");
  isLoyaltyRedeemed = false;
  saveCartDraft();
  renderParchiAndCheckout();
}

function toggleRedeemLoyaltyPoints() {
  playUiTick();
  isLoyaltyRedeemed = !isLoyaltyRedeemed;
  saveCartDraft();
  renderParchiAndCheckout();
}

function getLoyaltyCalculation(subtotalAfterDiscount) {
  const shop = getShop();
  if (!shop.loyaltyEnabled) return { availablePts: 0, redeemRs: 0, earnedPts: 0, cust: null };
  const cust = activeLoyaltyPhone.length === 10 ? shop.customers.find(c => c.phone === activeLoyaltyPhone) : null;
  const availablePts = cust ? (cust.points || 0) : 0;
  const redeemRs = (isLoyaltyRedeemed && availablePts > 0) ? Math.min(availablePts, Math.floor(subtotalAfterDiscount)) : 0;
  const netPayable = Math.max(0, subtotalAfterDiscount - redeemRs);
  const spendStep = Number(shop.loyaltySpendPerPoint) || 100;
  const earnRate = Number(shop.loyaltyEarnPts) || 2;
  const earnedPts = activeLoyaltyPhone.length === 10 ? Math.floor(netPayable / spendStep) * earnRate : 0;
  return { availablePts, redeemRs, earnedPts, cust };
}

function computeInclusiveGstSummary(itemsArr, discountAmt, redeemAmt, chargesNet = 0) {
  const subtotal = round2Money((itemsArr || []).reduce((s, i) => s + i.sell * i.qty, 0));
  const netAdjustment = round2Money((Number(chargesNet) || 0) - (Number(discountAmt) || 0) - (Number(redeemAmt) || 0));
  const netGross = Math.max(0, round2Money(subtotal + netAdjustment));
  const posGrossTotal = (itemsArr || []).reduce((s, i) => s + Math.max(0, i.sell * i.qty), 0);
  let totalTax = 0;
  (itemsArr || []).forEach(i => {
    const rate = Number(i.gstRate) || 0;
    if (rate > 0 && netGross > 0) {
      const lineGross = i.sell * i.qty;
      if (lineGross <= 0) return;
      const shareRatio = posGrossTotal > 0 ? (lineGross / posGrossTotal) : 0;
      const adjustedGross = Math.max(0, netGross * shareRatio);
      const taxPart = adjustedGross - (adjustedGross / (1 + rate / 100));
      totalTax += Math.max(0, taxPart);
    }
  });
  totalTax = Math.round(totalTax * 100) / 100;
  const taxable = Math.max(0, Math.round((netGross - totalTax) * 100) / 100);
  const cgst = Math.round((totalTax / 2) * 100) / 100;
  const sgst = Math.round((totalTax - cgst) * 100) / 100;
  return { taxable, totalTax, cgst, sgst };
}

const MINI_TRASH_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`;

function getCartQtyMap() {
  const map = {};
  cart.forEach(c => {
    if (!c.isExchange && c.id) {
      map[c.id] = Math.round(((map[c.id] || 0) + (Number(c.qty) || 0)) * 100) / 100;
    }
  });
  return map;
}

// Fast O(N) in-place badge update on existing Make Bill tiles (zero innerHTML rebuild, zero image flicker!)
function syncBillingGridBadges() {
  const grid = document.getElementById("billingPhotoGrid");
  if (!grid) return;
  const tiles = grid.querySelectorAll(".photo-tile[data-prod-id]");
  if (!tiles.length) return;
  const qtyMap = getCartQtyMap();
  tiles.forEach(tile => {
    const pid = tile.getAttribute("data-prod-id");
    const inQty = qtyMap[pid] || 0;
    const isOut = tile.getAttribute("data-out") === "1";
    tile.classList.toggle("in-cart", inQty > 0);
    let qtyBadge = tile.querySelector(".tile-qty-badge");
    let outPill = tile.querySelector(".out-pill");

    if (inQty > 0) {
      if (outPill) outPill.style.display = "none";
      if (!qtyBadge) {
        qtyBadge = document.createElement("span");
        qtyBadge.className = "tile-qty-badge";
        tile.insertBefore(qtyBadge, tile.firstChild);
      }
      const txt = "×" + inQty;
      if (qtyBadge.textContent !== txt) qtyBadge.textContent = txt;
    } else {
      if (qtyBadge) qtyBadge.remove();
      if (outPill) outPill.style.display = isOut ? "" : "none";
    }
  });
}

// Fast Parchi & Checkout Updater (called on + / - qty, add, remove, discount, loyalty — NEVER rebuilds product grid!)
function renderParchiAndCheckout() {
  const shop = getShop();
  const parchi = document.getElementById("parchiBox");
  const checkoutBar = document.getElementById("billingCheckoutBar");
  const loyaltyStrip = document.getElementById("loyaltyCheckoutStrip");
  const billDock = document.getElementById("billingBottomDock");
  const billFab = document.getElementById("billingFloatingTools");

  renderTopHeader();
  syncSmartBottomDock();

  const isLoyOpen = !!(cart.length > 0 && shop.loyaltyEnabled && isLoyaltyDrawerOpen);
  if (billDock) {
    billDock.style.display = activeViewName === "billing" ? "flex" : "none";
    billDock.classList.toggle("has-cart", cart.length > 0);
  }
  if (billFab) {
    billFab.style.display = activeViewName === "billing" ? "flex" : "none";
    billFab.classList.toggle("has-cart", cart.length > 0);
    billFab.classList.toggle("has-loyalty", isLoyOpen);
    billFab.classList.toggle("has-voice", !!voiceKeepAliveActive);
  }

  const bMode = shop.billingTypeMode || "KACHCHA";
  const isGstActive = (bMode === "ONLY_GST") || (bMode === "BOTH" && shop.currentBillMode === "GST");
  const modeToggleHtml = bMode === "BOTH" ? `
    <div class="bill-mode-switch">
      <button type="button" class="mode-pill-opt ${!isGstActive ? 'active' : ''}" onclick="setCurrentBillMode('KACHCHA')">Standard</button>
      <button type="button" class="mode-pill-opt gst ${isGstActive ? 'active' : ''}" onclick="setCurrentBillMode('GST')">GST</button>
    </div>
  ` : (bMode === "ONLY_GST" ? `<span class="barcode-chip-badge" style="color:var(--royal-deep);">GST BILL</span>` : "");

  parchi.classList.toggle("is-empty", cart.length === 0);

  if (cart.length === 0) {
    cartDiscount = 0;
    cartChargeValues = {};
    isLoyaltyRedeemed = false;
    isLoyaltyDrawerOpen = false;
    parchi.innerHTML = `<div class="parchi-empty">${t("parchi_empty", "Bill is empty • Tap items below or use Scan / Mic")}</div>`;
    checkoutBar.classList.remove("show");
    loyaltyStrip.classList.remove("show");
    setMorphPayOpen(false, true);
  } else {
    if (activeViewName === "billing") {
      checkoutBar.classList.add("show");
      loyaltyStrip.classList.toggle("show", !!(shop.loyaltyEnabled && isLoyaltyDrawerOpen));
    }
    const rowsHtml = cart.map((item, idx) => {
      const lineTotal = Math.round(item.sell * item.qty * 10) / 10;
      const blink = item.uid && item.uid === newlyAddedUid ? " just-added" : "";
      const exCls = item.isExchange ? " exchange-row" : "";
      const hasThumb = item.photo && typeof item.photo === "string" && !item.photo.startsWith("idb:");
      const thumb = hasThumb ? `<img src="${item.photo}" alt="" />` : (item.emoji || '📦');
      const unitLbl = item.unit || "Pcs";
      const rateTag = `${item.isExchange ? 'Return • ' : ''}₹${Math.abs(item.sell)} / ${escapeHtml(unitLbl)}`;
      return `
        <div class="parchi-row${blink}${exCls}">
          <div class="parchi-item-tap" onclick="openEditCartItem(${idx})">
            <div class="parchi-thumb">${thumb}</div>
            <div class="parchi-name-col">
              <span class="parchi-name-text">${item.isExchange ? '↩ ' : ''}${escapeHtml(item.name)}</span>
              <span class="parchi-unit-rate">${rateTag}</span>
            </div>
          </div>
          <div class="qty-stepper${(lastQtyKick && lastQtyKick.uid === item.uid && (Date.now() - lastQtyKick.at) < 420) ? (lastQtyKick.dir > 0 ? ' kick-right' : ' kick-left') : ''}">
            <button type="button" onclick="changeCartQty(${idx}, -1)">−</button>
            <span>${item.qty}</span>
            <button type="button" onclick="changeCartQty(${idx}, 1)">+</button>
            ${(lastQtyKick && lastQtyKick.uid === item.uid && (Date.now() - lastQtyKick.at) < 420) ? `<span class="lg-step-pop${lastQtyKick.dir < 0 ? ' is-minus' : ''}">${lastQtyKick.dir > 0 ? '+1' : '−1'}</span>` : ''}
          </div>
          <div class="parchi-price">${item.isExchange ? '-₹' + Math.abs(lineTotal) : '₹' + lineTotal}</div>
          <button type="button" class="del-only-btn" onclick="removeCartItem(${idx})" aria-label="Remove Item">${MINI_TRASH_SVG}</button>
        </div>
      `;
    }).join("");
    parchi.innerHTML = `<div class="parchi-header-strip"><span class="section-tag">${t("bill_items", "BILL ITEMS")} (${cart.length})</span>${modeToggleHtml}<div class="parchi-head-actions"><button type="button" class="parchi-viewall-btn" onclick="openFullBillDrawer()">View All</button><button type="button" class="saaf-mini-btn" onclick="clearCart()">${t("btn_clear", "Clear")}</button></div></div>${rowsHtml}`;
    newlyAddedUid = null;
  }
  syncBillingStatusRow();

  const bd = computeCartBillingBreakdown();
  if (cartDiscount > bd.afterCharges) cartDiscount = 0;
  const loy = bd.loy;
  const finalTotal = bd.finalTotal;
  const chargesNet = round2Money(bd.appliedCharges.reduce((s, ch) => s + (Number(ch.delta) || 0), 0));

  const taxHintEl = document.getElementById("checkoutTaxHint");
  if (isGstActive && finalTotal > 0) {
    const gstSum = computeInclusiveGstSummary(cart, bd.discount, loy.redeemRs, chargesNet);
    taxHintEl.innerText = `(Incl. ₹${gstSum.totalTax} GST)`;
  } else if (bd.appliedCharges.length > 0 || Math.abs(bd.discount) > 0.001) {
    const parts = [];
    if (bd.appliedCharges.length > 0) parts.push(`${bd.appliedCharges.length} Charge`);
    if (Math.abs(bd.discount) > 0.001) parts.push("Round");
    taxHintEl.innerText = `(${parts.join(" • ")})`;
  } else {
    taxHintEl.innerText = isStaffMode ? t("lbl_total", "Total") : t("lbl_charges_round", "(Charges/Round)");
  }

  const infoEl = document.getElementById("loyaltyBalanceInfo");
  const redBtn = document.getElementById("loyaltyRedeemBtn");
  if (activeLoyaltyPhone.length < 10) {
    infoEl.innerText = "Enter 10-digit no.";
    redBtn.style.display = "none";
  } else {
    infoEl.innerText = `Bal: ${loy.availablePts} Pts • +${loy.earnedPts} new`;
    if (loy.availablePts > 0) {
      redBtn.style.display = "inline-block";
      redBtn.className = "redeem-pill-btn" + (isLoyaltyRedeemed ? " active" : "");
      redBtn.innerText = isLoyaltyRedeemed ? `✔ -₹${loy.redeemRs}` : `Redeem ₹${loy.availablePts}`;
    } else {
      redBtn.style.display = "none";
    }
  }

  document.getElementById("cartTotalDisplay").innerText = "₹ " + finalTotal;
  const mpFloatTot = document.getElementById("mpFloatTotalVal");
  if (mpFloatTot) mpFloatTot.innerText = "₹ " + finalTotal;
  const origEl = document.getElementById("cartOrigTotalDisplay");
  if (bd.subtotal > finalTotal) { origEl.style.display = "inline"; origEl.innerText = "₹ " + bd.subtotal; }
  else origEl.style.display = "none";

  // Keep Full-Height View All Bill Drawer live-synced whenever open
  const fullMod = document.getElementById("fullBillDrawerModal");
  if (fullMod && fullMod.classList.contains("open")) {
    if (cart.length === 0) closeModal("fullBillDrawerModal");
    else renderFullBillDrawer();
  }
}

function openFullBillDrawer() {
  if (!cart.length) return;
  tapHaptic();
  playUiTick();
  renderFullBillDrawer();
  openModal("fullBillDrawerModal");
}

function renderFullBillDrawer() {
  const listEl = document.getElementById("fullBillItemsList");
  const cntEl = document.getElementById("fullBillCountBadge");
  const totEl = document.getElementById("fullBillTotalVal");
  const subEl = document.getElementById("fullBillSubHint");
  if (!listEl) return;

  if (cntEl) cntEl.innerText = String(cart.length);
  const bd = computeCartBillingBreakdown();
  if (totEl) totEl.innerText = "₹ " + formatInrAmount(bd.finalTotal);
  if (subEl) {
    const qtySum = Math.round(cart.reduce((s, i) => s + (i.isExchange ? 0 : (Number(i.qty) || 0)), 0) * 100) / 100;
    subEl.innerText = `${cart.length} item${cart.length === 1 ? "" : "s"} • Qty ${qtySum}`;
  }

  if (!cart.length) {
    listEl.innerHTML = `<div class="parchi-empty">Bill is empty.</div>`;
    return;
  }

  listEl.innerHTML = cart.map((item, idx) => {
    const lineTotal = Math.round(item.sell * item.qty * 10) / 10;
    const exCls = item.isExchange ? " exchange-row" : "";
    const hasThumb = item.photo && typeof item.photo === "string" && !item.photo.startsWith("idb:");
    const thumb = hasThumb ? `<img src="${item.photo}" alt="" />` : (item.emoji || '📦');
    const unitLbl = item.unit || "Pcs";
    const rateTag = `${item.isExchange ? 'Return • ' : ''}₹${Math.abs(item.sell)} / ${escapeHtml(unitLbl)}`;
    return `
      <div class="parchi-row${exCls}">
        <div class="parchi-item-tap" onclick="openEditCartItem(${idx})">
          <div class="parchi-thumb">${thumb}</div>
          <div class="parchi-name-col">
            <span class="parchi-name-text">${item.isExchange ? '↩ ' : ''}${escapeHtml(item.name)}</span>
            <span class="parchi-unit-rate">${rateTag}</span>
          </div>
        </div>
        <div class="qty-stepper">
          <button type="button" onclick="changeCartQty(${idx}, -1)">−</button>
          <span>${item.qty}</span>
          <button type="button" onclick="changeCartQty(${idx}, 1)">+</button>
        </div>
        <div class="parchi-price">${item.isExchange ? '-₹' + Math.abs(lineTotal) : '₹' + lineTotal}</div>
        <button type="button" class="del-only-btn" onclick="removeCartItem(${idx})" aria-label="Remove Item">${MINI_TRASH_SVG}</button>
      </div>
    `;
  }).join("");
}

// Product Grid Builder (called ONLY on search, catalog change, or full view refresh!)
function renderBillingGrid() {
  const shop = getShop();
  const rawQ = document.getElementById("billingGridSearchInput").value || "";
  const bClearBtn = document.getElementById("billingSearchClearBtn");
  if (bClearBtn) bClearBtn.style.display = rawQ.trim().length > 0 ? "flex" : "none";

  const gridList = shop.products
    .filter(p => isFuzzyProductMatch(p.name, rawQ))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }));

  const cartQtyMap = getCartQtyMap();

  updateLiquidSearchBud("billingGridSearchInput", rawQ, gridList.length, "item");
  const visibleBillGrid = gridList.slice(0, billingGridLimit);
  const remBillGrid = gridList.length - visibleBillGrid.length;
  const billMoreHtml = remBillGrid > 0
    ? `<div class="v54-load-more-wrap"><button type="button" class="v54-load-more-btn" onclick="loadMoreBillingGrid()">Show More (${remBillGrid} more)</button></div>`
    : "";

  document.getElementById("billingPhotoGrid").innerHTML = gridList.length === 0
    ? `<div class="parchi-empty" style="grid-column:span 4; padding:22px 8px;">No matching items. Tap <b>+</b> or <b>Scan</b> to add.</div>`
    : visibleBillGrid.map(p => {
        const inQty = cartQtyMap[p.id] || 0;
        const isOut = (Number(p.stock) || 0) <= 0;
        const qtyBadge = inQty > 0
          ? `<span class="tile-qty-badge">×${inQty}</span>`
          : (isOut ? `<span class="out-pill">Out</span>` : '');
        return `
      <div class="photo-tile${inQty > 0 ? ' in-cart' : ''}" data-prod-id="${escapeHtml(p.id)}" data-out="${isOut ? '1' : '0'}" onclick="onBillingGridTileTap('${escapeHtml(p.id)}')">
        ${qtyBadge}
        ${renderProductVisual(p, true)}
        <div class="shop-tile-meta">
          <div class="name">${escapeHtml(p.name)}</div>
          <div class="rate">₹${p.sell}</div>
        </div>
      </div>
    `;
      }).join("") + billMoreHtml;
  observeLazyIdbImages(document.getElementById("billingPhotoGrid"));
}

function renderBilling() {
  renderParchiAndCheckout();
  renderBillingGrid();
}

let lastQtyKick = null;
function changeCartQty(idx, d) {
  tapHaptic();
  playUiTick();
  const item = cart[idx];
  if (!item) return;
  const n = Math.round((item.qty + d) * 100) / 100;
  lastQtyKick = { uid: item.uid, dir: d > 0 ? 1 : -1, at: Date.now() };
  if (n <= 0) {
    cart.splice(idx, 1);
  } else {
    item.qty = n;
    if (d > 0 && !item.isExchange && item.id) {
      const prod = getShop().products.find(p => p.id === item.id);
      if (prod && ((Number(prod.stock) || 0) <= 0 || n > (Number(prod.stock) || 0))) {
        showBillStockWarning(prod.name, Number(prod.stock) || 0, prod.unit);
      }
    }
  }
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
}
function removeCartItem(idx) {
  playUndoTone();
  cart.splice(idx, 1);
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
}

function executeClearCartNow() {
  playDeleteSweepSound();
  cart = [];
  cartDiscount = 0;
  cartBuyerGstin = "";
  cartChargeValues = {};
  isLoyaltyRedeemed = false;
  isLoyaltyDrawerOpen = false;
  hideLooseWeightQuickBar();
  clearCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
}

function clearCart() {
  if (!cart.length) return;
  // Require clean confirmation when clearing 2+ items so accidental rush-hour taps never wipe a whole bill
  if (cart.length >= 2) {
    openAppConfirmModal({
      title: t("warn_clear_bill", "Clear Entire Bill?"),
      message: `All ${cart.length} items in the current bill will be removed.`,
      confirmText: t("btn_clear", "Clear"),
      danger: true,
      onConfirm: executeClearCartNow
    });
    return;
  }
  executeClearCartNow();
}

let editingCartIdx = -1;
function openEditCartItem(idx) {
  editingCartIdx = idx;
  const it = cart[idx];
  if (!it) return;

  const nameInp = document.getElementById("editCartName");
  const qtyInp = document.getElementById("editCartQty");
  const rateInp = document.getElementById("editCartRate");
  const exChk = document.getElementById("isExchangeReturnCheck");
  const masterChk = document.getElementById("updateMasterRateCheck");
  const exRow = document.getElementById("editCartExchangeRow");
  const masterRow = document.getElementById("editCartMasterRateRow");
  const staffNote = document.getElementById("editCartStaffNotice");

  if (nameInp) {
    nameInp.value = it.name;
    nameInp.readOnly = !!isStaffMode;
    nameInp.classList.toggle("v43-field-locked", !!isStaffMode);
  }
  if (qtyInp) qtyInp.value = it.qty;
  if (rateInp) {
    rateInp.value = Math.abs(it.sell);
    rateInp.readOnly = !!isStaffMode;
    rateInp.classList.toggle("v43-field-locked", !!isStaffMode);
  }
  if (exChk) exChk.checked = !!it.isExchange;
  if (masterChk) masterChk.checked = false;
  if (exRow) exRow.style.display = isStaffMode ? "none" : "flex";
  if (masterRow) masterRow.style.display = isStaffMode ? "none" : "flex";
  if (staffNote) staffNote.style.display = isStaffMode ? "block" : "none";

  openModal("editCartItemModal");
}

function saveCartItemEdit() {
  if (editingCartIdx < 0) return;
  const it = cart[editingCartIdx];
  if (!it) return;

  const qty = parseFloat(document.getElementById("editCartQty").value);
  if (!qty || isNaN(qty) || qty <= 0) {
    document.getElementById("editCartQty")?.focus();
    return;
  }

  // Staff Mode strict enforcement: allow quantity edit ONLY (block name/rate/return/catalog tampering)
  if (isStaffMode) {
    it.qty = Math.round(qty * 100) / 100;
    closeModal("editCartItemModal");
    saveCartDraft();
    renderParchiAndCheckout();
    syncBillingGridBadges();
    playAddChime();
    return;
  }

  const nm = toHinglishText(document.getElementById("editCartName").value.trim());
  const rt = parseFloat(document.getElementById("editCartRate").value);
  const isEx = document.getElementById("isExchangeReturnCheck").checked;
  if (isNaN(rt) || rt < 0) return;

  const prevRate = Math.abs(Number(it.sell) || 0);
  if (nm) it.name = nm;
  it.qty = Math.round(qty * 100) / 100;
  it.isExchange = isEx;
  it.sell = isEx ? -Math.abs(rt) : Math.abs(rt);
  if (prevRate !== Math.abs(rt) || isEx) {
    recordStoreAuditLog("BILL_ITEM_EDITED", { itemName: it.name, oldRate: prevRate, newRate: Math.abs(rt), qty: it.qty, isExchange: isEx });
  }
  it.origSell = it.sell;
  if (document.getElementById("updateMasterRateCheck").checked && !isEx) {
    const p = getShop().products.find(x => x.id === it.id);
    if (p) { if (nm) p.name = nm; p.sell = Math.abs(rt); saveState(); }
  }
  closeModal("editCartItemModal");
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  playAddChime();
}

const BILL_CHARGE_OP_META = {
  ADD_RS: { badge: "+ ₹", cls: "is-add", unit: "₹" },
  SUB_RS: { badge: "− ₹", cls: "is-sub", unit: "₹" },
  ADD_PCT: { badge: "+ %", cls: "is-add", unit: "%" },
  SUB_PCT: { badge: "− %", cls: "is-sub", unit: "%" },
  MUL: { badge: "×", cls: "is-math", unit: "×" },
  DIV: { badge: "÷", cls: "is-math", unit: "÷" }
};

function round2Money(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatInrAmount(n) {
  const num = round2Money(n);
  const isInt = Math.abs(num - Math.round(num)) < 0.005;
  return num.toLocaleString("en-IN", isInt
    ? { maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getCartOriginalSubtotal() {
  return round2Money(cart.reduce((s, i) => s + i.sell * i.qty, 0));
}

function computeCartBillingBreakdown(customValsOverride = null, discountOverride = null) {
  const shop = getShop();
  const subtotal = getCartOriginalSubtotal();
  const defs = Array.isArray(shop.customBillCharges) ? shop.customBillCharges : [];
  const vals = customValsOverride !== null ? customValsOverride : (cartChargeValues || {});

  let running = subtotal;
  const appliedCharges = [];
  const chargeDeltaMap = {};

  // Pass 1: Percentage (% on Items Subtotal) & Multiply / Divide (skip empty or <= 0 safely!)
  defs.forEach(ch => {
    if (ch.op !== "ADD_PCT" && ch.op !== "SUB_PCT" && ch.op !== "MUL" && ch.op !== "DIV") return;
    const raw = vals[ch.id];
    const num = (raw === "" || raw === undefined || raw === null) ? 0 : parseFloat(raw);
    if (!num || isNaN(num) || num <= 0) {
      chargeDeltaMap[ch.id] = 0;
      return;
    }
    let delta = 0;
    let displayLabel = ch.name;
    if (ch.op === "ADD_PCT") {
      delta = round2Money(subtotal * (num / 100));
      running = round2Money(running + delta);
      displayLabel = `${ch.name} (+${num}%)`;
    } else if (ch.op === "SUB_PCT") {
      delta = -round2Money(subtotal * (num / 100));
      running = round2Money(running + delta);
      displayLabel = `${ch.name} (-${num}%)`;
    } else if (ch.op === "MUL") {
      const nextVal = round2Money(running * num);
      delta = round2Money(nextVal - running);
      running = nextVal;
      displayLabel = `${ch.name} (×${num})`;
    } else if (ch.op === "DIV") {
      const nextVal = round2Money(running / num);
      delta = round2Money(nextVal - running);
      running = nextVal;
      displayLabel = `${ch.name} (÷${num})`;
    }
    chargeDeltaMap[ch.id] = delta;
    if (Math.abs(delta) >= 0.01 || ((ch.op === "MUL" || ch.op === "DIV") && num !== 1)) {
      appliedCharges.push({ id: ch.id, name: ch.name, op: ch.op, value: num, delta, label: displayLabel });
    }
  });

  // Pass 2: Flat +₹ and −₹ charges
  defs.forEach(ch => {
    if (ch.op !== "ADD_RS" && ch.op !== "SUB_RS") return;
    const raw = vals[ch.id];
    const num = (raw === "" || raw === undefined || raw === null) ? 0 : parseFloat(raw);
    if (!num || isNaN(num) || num <= 0) {
      chargeDeltaMap[ch.id] = 0;
      return;
    }
    const delta = ch.op === "ADD_RS" ? round2Money(num) : -round2Money(num);
    running = round2Money(running + delta);
    chargeDeltaMap[ch.id] = delta;
    appliedCharges.push({ id: ch.id, name: ch.name, op: ch.op, value: num, delta, label: ch.name });
  });

  const afterCharges = Math.max(0, round2Money(running));
  const rawDisc = discountOverride !== null ? (Number(discountOverride) || 0) : (Number(cartDiscount) || 0);
  const discount = rawDisc > afterCharges ? afterCharges : round2Money(rawDisc);
  const afterDisc = Math.max(0, round2Money(afterCharges - discount));
  const loy = getLoyaltyCalculation(afterDisc);
  const finalTotal = Math.max(0, round2Money(afterDisc - loy.redeemRs));

  return {
    subtotal,
    afterCharges,
    appliedCharges,
    chargeDeltaMap,
    discount,
    afterDisc,
    loy,
    finalTotal
  };
}

function toggleBillChargesEditor() {
  playUiTick();
  isBillChargesEditorOpen = !isBillChargesEditorOpen;
  const el = document.getElementById("billChargesEditorBox");
  if (el) el.style.display = isBillChargesEditorOpen ? "flex" : "none";
  if (isBillChargesEditorOpen) {
    renderBillChargesSettingsList();
    setTimeout(() => document.getElementById("newChargeNameInput")?.focus(), 90);
  }
}

function renderBillChargesSettingsList() {
  const shop = getShop();
  const list = Array.isArray(shop.customBillCharges) ? shop.customBillCharges : [];
  const sumEl = document.getElementById("billChargesSummaryText");
  if (sumEl) {
    sumEl.innerText = list.length === 0
      ? "No extra charges (Optional)"
      : `${list.length} active: ${list.slice(0, 3).map(c => c.name).join(", ")}${list.length > 3 ? "…" : ""}`;
  }

  const box = document.getElementById("billChargesSettingsList");
  if (!box) return;
  if (!list.length) {
    box.innerHTML = `<small style="color:var(--ink-muted); font-weight:700; text-align:center; padding:4px 0;">Tap a preset above or add your own charge name and rule</small>`;
    return;
  }
  box.innerHTML = list.map(ch => {
    const meta = BILL_CHARGE_OP_META[ch.op] || BILL_CHARGE_OP_META.ADD_RS;
    return `
      <div class="bill-charge-saved-item">
        <div class="bill-charge-saved-left">
          <span class="bill-charge-op-pill ${meta.cls}">${meta.badge}</span>
          <span class="bill-charge-saved-name">${escapeHtml(ch.name)}</span>
        </div>
        <button type="button" class="bill-charge-del-btn" onclick="deleteCustomBillChargeSetting('${escapeHtml(ch.id)}')" title="Delete Charge" aria-label="Delete Charge">✕</button>
      </div>
    `;
  }).join("");
}

function addCustomBillChargeSetting() {
  const nameInp = document.getElementById("newChargeNameInput");
  const opSel = document.getElementById("newChargeOpSelect");
  const rawName = (nameInp?.value || "").trim();
  const op = opSel ? opSel.value : "ADD_RS";
  if (!rawName) {
    nameInp?.focus();
    speak("Charge ka naam likhein, jaise Transport ya Packing.");
    return;
  }
  const cleanName = toHinglishText(rawName);
  const shop = getShop();
  if (!Array.isArray(shop.customBillCharges)) shop.customBillCharges = [];
  const dup = shop.customBillCharges.some(c => c.name.toLowerCase() === cleanName.toLowerCase() && c.op === op);
  if (dup) {
    speak(`${cleanName} pehle se joda hua hai.`);
    return;
  }
  shop.customBillCharges.push({ id: "chg_" + Date.now() + Math.random().toString(36).slice(2, 5), name: cleanName, op });
  if (nameInp) nameInp.value = "";
  saveState();
  renderBillChargesSettingsList();
  playAddChime();
}

function quickAddPresetBillCharge(name, op) {
  const shop = getShop();
  if (!Array.isArray(shop.customBillCharges)) shop.customBillCharges = [];
  const dup = shop.customBillCharges.some(c => c.name.toLowerCase() === name.toLowerCase() && c.op === op);
  if (dup) {
    playUiTick();
    speak(`${name} pehle se active hai.`);
    return;
  }
  shop.customBillCharges.push({ id: "chg_" + Date.now() + Math.random().toString(36).slice(2, 5), name, op });
  saveState();
  renderBillChargesSettingsList();
  playAddChime();
}

function deleteCustomBillChargeSetting(chargeId) {
  const shop = getShop();
  shop.customBillCharges = (shop.customBillCharges || []).filter(c => c.id !== chargeId);
  if (cartChargeValues && cartChargeValues[chargeId] !== undefined) {
    delete cartChargeValues[chargeId];
  }
  saveState();
  renderBillChargesSettingsList();
  renderBilling();
  playUndoTone();
}

function openBillChargesFromModal() {
  closeModal("bargainModal");
  if (isStaffMode) {
    speak("Bill charges sirf Malik Settings se add kar sakte hain.");
    return;
  }
  openProfileModal("SETTINGS");
  isBillChargesEditorOpen = true;
  renderProfileModal();
  const el = document.getElementById("billChargesEditorBox");
  if (el) {
    el.style.display = "flex";
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function renderBargainCustomCharges() {
  const wrap = document.getElementById("billChargesLiveSection");
  if (!wrap) return;
  const defs = Array.isArray(getShop().customBillCharges) ? getShop().customBillCharges : [];
  if (!defs.length) {
    wrap.innerHTML = isStaffMode
      ? ""
      : `<button type="button" class="bargain-empty-link" onclick="openBillChargesFromModal()">+ Settings mein Transport / Packing / Commission jodein</button>`;
    return;
  }
  const bd = computeCartBillingBreakdown(draftChargeValues, draftBargainDiscount);
  wrap.innerHTML = defs.map(ch => {
    const meta = BILL_CHARGE_OP_META[ch.op] || BILL_CHARGE_OP_META.ADD_RS;
    const curVal = draftChargeValues[ch.id] !== undefined && draftChargeValues[ch.id] !== "" ? draftChargeValues[ch.id] : "";
    const d = bd.chargeDeltaMap[ch.id] || 0;
    const deltaTxt = Math.abs(d) >= 0.01 ? (d > 0 ? `+₹${d}` : `-₹${Math.abs(d)}`) : "—";
    const deltaCls = d > 0.005 ? "pos" : (d < -0.005 ? "neg" : "");
    return `
      <div class="bargain-charge-row">
        <div class="bargain-charge-meta">
          <span class="bill-charge-op-pill ${meta.cls}">${meta.badge}</span>
          <span class="bargain-charge-name">${escapeHtml(ch.name)}</span>
        </div>
        <div class="bargain-charge-right">
          <input type="text" inputmode="decimal" class="bargain-charge-input" placeholder="0" value="${escapeHtml(curVal)}" onfocus="placeCaretAtEnd(this)" onclick="placeCaretAtEnd(this)" oninput="sanitizeDecimalInput(this); onBargainChargeInput('${escapeHtml(ch.id)}', this.value)" />
          <span id="bargainDelta_${escapeHtml(ch.id)}" class="bargain-charge-delta ${deltaCls}">${deltaTxt}</span>
        </div>
      </div>
    `;
  }).join("");
}

function updateBargainRoundDiffBadge(afterCharges, targetVal) {
  const badge = document.getElementById("bargainRoundDiffBadge");
  const hint = document.getElementById("bargainRatioHint");
  const roundBtn = document.getElementById("bargainSmartRoundBtn");
  const diff = round2Money(afterCharges - targetVal);
  const hasDiff = Math.abs(diff) >= 0.01;

  if (roundBtn) {
    roundBtn.classList.toggle("is-active", hasDiff);
    roundBtn.innerText = hasDiff ? "Round Off ✓" : "Round Off";
  }
  if (hint) {
    hint.style.display = hasDiff ? "none" : "inline";
  }
  if (!badge) return;
  if (!hasDiff) {
    badge.style.display = "none";
    badge.innerText = "";
    return;
  }
  badge.style.display = "inline-block";
  if (diff > 0) {
    badge.className = "bargain-diff-pill";
    badge.innerText = `Round: -₹${diff}`;
  } else {
    badge.className = "bargain-diff-pill is-plus";
    badge.innerText = `Round: +₹${Math.abs(diff)}`;
  }
}

function onBargainChargeInput(chargeId, rawVal) {
  const cleaned = String(rawVal || "").trim();
  if (cleaned === "") delete draftChargeValues[chargeId];
  else draftChargeValues[chargeId] = cleaned;

  const bd = computeCartBillingBreakdown(draftChargeValues, draftBargainDiscount);
  // Update delta indicators in place without losing input focus!
  Object.keys(bd.chargeDeltaMap).forEach(cid => {
    const el = document.getElementById("bargainDelta_" + cid);
    if (!el) return;
    const d = bd.chargeDeltaMap[cid] || 0;
    el.innerText = Math.abs(d) >= 0.01 ? (d > 0 ? `+₹${d}` : `-₹${Math.abs(d)}`) : "—";
    el.className = "bargain-charge-delta" + (d > 0.005 ? " pos" : (d < -0.005 ? " neg" : ""));
  });

  const inp = document.getElementById("bargainFinalInput");
  if (inp) inp.value = bd.afterDisc;
  updateBargainRoundDiffBadge(bd.afterCharges, bd.afterDisc);
}

function onBargainFinalManualInput() {
  const bd = computeCartBillingBreakdown(draftChargeValues, 0);
  const target = parseFloat(document.getElementById("bargainFinalInput")?.value);
  if (isNaN(target) || target < 0) return;
  draftBargainDiscount = round2Money(bd.afterCharges - target);
  updateBargainRoundDiffBadge(bd.afterCharges, target);
}

function openBargainModal(bypassStaffGate = false) {
  if (!cart.length) return;
  if (isStaffMode && !bypassStaffGate) {
    const shop = getShop();
    if (shop.appPin && shop.appPin.length === 4) {
      openOwnerPinVerifyModal(
        "Owner Approval Required",
        "Enter 4-Digit Owner PIN to edit bill charges or discount",
        () => openBargainModal(true)
      );
      return;
    }
    playUndoTone();
    speak("Only Store Owner can modify bill charges or discounts.");
    return;
  }
  draftChargeValues = JSON.parse(JSON.stringify(cartChargeValues || {}));
  draftBargainDiscount = Number(cartDiscount) || 0;
  const bd = computeCartBillingBreakdown(draftChargeValues, draftBargainDiscount);

  document.getElementById("bargainOrigLabel").innerText = "₹ " + bd.subtotal;
  const hint = document.getElementById("bargainRatioHint");
  if (hint) hint.innerText = "Item unit prices stay unchanged";

  const shopB = getShop();
  const bModeB = shopB.billingTypeMode || "KACHCHA";
  const isGstActiveB = (bModeB === "ONLY_GST") || (bModeB === "BOTH" && shopB.currentBillMode === "GST");
  const bgRow = document.getElementById("billBuyerGstinRow");
  const bgInp = document.getElementById("billBuyerGstinInput");
  if (bgRow) bgRow.style.display = isGstActiveB ? "flex" : "none";
  if (bgInp) bgInp.value = cartBuyerGstin || "";

  renderBargainCustomCharges();
  document.getElementById("bargainFinalInput").value = bd.afterDisc;
  updateBargainRoundDiffBadge(bd.afterCharges, bd.afterDisc);
  openModal("bargainModal");
}

function applyQuickBargain(m) {
  tapHaptic();
  playUiTick();
  const inp = document.getElementById("bargainFinalInput");
  const bdBase = computeCartBillingBreakdown(draftChargeValues, 0);

  if (m === "RESET") {
    draftChargeValues = {};
    draftBargainDiscount = 0;
    const bd = computeCartBillingBreakdown(draftChargeValues, 0);
    renderBargainCustomCharges();
    if (inp) inp.value = bd.subtotal;
    updateBargainRoundDiffBadge(bd.afterCharges, bd.subtotal);
    return;
  }

  if (m === "ROUND") {
    // Smart Round Off Toggle: if already rounded/adjusted -> restore exact total; else round cleanly down!
    const curVal = parseFloat(inp?.value);
    const curDiff = isNaN(curVal) ? draftBargainDiscount : round2Money(bdBase.afterCharges - curVal);
    let nextVal = bdBase.afterCharges;

    if (Math.abs(curDiff) >= 0.01) {
      nextVal = bdBase.afterCharges;
    } else if (Math.abs(bdBase.afterCharges - Math.floor(bdBase.afterCharges)) >= 0.01) {
      nextVal = Math.floor(bdBase.afterCharges);
    } else if (bdBase.afterCharges % 10 !== 0) {
      nextVal = Math.floor(bdBase.afterCharges / 10) * 10;
    } else {
      nextVal = bdBase.afterCharges;
    }

    if (inp) inp.value = nextVal;
    draftBargainDiscount = round2Money(bdBase.afterCharges - nextVal);
    updateBargainRoundDiffBadge(bdBase.afterCharges, nextVal);
    return;
  }

  const c = parseFloat(inp?.value);
  const base = isNaN(c) ? bdBase.afterCharges : c;
  const nextVal = Math.max(0, round2Money(base - m));
  if (inp) inp.value = nextVal;
  draftBargainDiscount = round2Money(bdBase.afterCharges - nextVal);
  updateBargainRoundDiffBadge(bdBase.afterCharges, nextVal);
}

function confirmBargainTotal() {
  if (!cart.length) { closeModal("bargainModal"); return; }
  const bdBase = computeCartBillingBreakdown(draftChargeValues, 0);
  const target = parseFloat(document.getElementById("bargainFinalInput")?.value);

  // Store clean custom charges + exact Round Off / Chhoot separately — NEVER alter actual item prices!
  cartChargeValues = JSON.parse(JSON.stringify(draftChargeValues || {}));
  if (!isNaN(target) && target >= 0) {
    cartDiscount = round2Money(bdBase.afterCharges - target);
  } else {
    cartDiscount = 0;
  }

  const bgInp = document.getElementById("billBuyerGstinInput");
  if (bgInp) {
    cartBuyerGstin = String(bgInp.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  }
  closeModal("bargainModal");
  saveCartDraft();
  renderParchiAndCheckout();
  playAddChime();
}

function onBillBuyerGstinInput(inp) {
  if (!inp) return;
  const clean = String(inp.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  if (inp.value !== clean) inp.value = clean;
  cartBuyerGstin = clean;
}

/* ==================== 12. PRODUCT SAVE (AUTO-EXPAND ON EDIT + SAVE & NEXT + AI EMBEDDING) ==================== */
let editingProdId = null, tempProdPhoto = "", tempProdSmartReadImg = "", tempProdVisSig = null, tempProdAiEmb = null, tempProdBarcode = "", prodModalUnit = "Pcs";
let isSmartReadBusy = false;

function syncSmartReadBarVisibility(ctx = "PRODUCT") {
  if (ctx === "EXPRESS") {
    const row = document.getElementById("expressSmartReadRow");
    const hasImg = !!(expressSmartReadImg || (expressPhotoDataUrl && !expressPhotoDataUrl.startsWith("idb:")));
    if (row) row.style.display = (!isStaffMode && hasImg) ? "flex" : "none";
    const hint = document.getElementById("expressSmartReadHint");
    if (hint && hasImg && !isSmartReadBusy) hint.innerText = "Read Name & MRP from photo";
    return;
  }
  const row = document.getElementById("prodSmartReadRow");
  const hasImg = !!(tempProdSmartReadImg || (tempProdPhoto && !tempProdPhoto.startsWith("idb:")));
  if (row) row.style.display = (!isStaffMode && hasImg) ? "flex" : "none";
  const hint = document.getElementById("prodSmartReadHint");
  if (hint && hasImg && !isSmartReadBusy) {
    hint.innerText = getShop().cloudVisionEnabled !== false
      ? "Local OCR + Gemini Auto-MRP ready"
      : "Local OCR Auto-MRP ready";
  }
}

// Stage 1: Free Local Indian Retail MRP & Product Name Parser (runs on Tesseract.js output)
function parseIndianRetailPacketOcr(rawText) {
  const txt = String(rawText || "").replace(/[\r\t]+/g, " ").trim();
  if (!txt) return { name: "", mrp: 0, packSize: "", confidence: 0 };

  let mrp = 0;
  // Priority 1: Explicit M.R.P. / MRP label patterns
  const mrpPatterns = [
    /(?:m\.?\s*r\.?\s*p\.?|max\.?\s*retail\s*price)[^0-9₹]{0,14}(?:rs\.?|₹|inr)?\s*(\d{1,5}(?:\.\d{1,2})?)/i,
    /(?:₹|rs\.?)\s*(\d{1,5}(?:\.\d{1,2})?)\s*(?:\/-|only|incl)/i,
    /(?:₹|rs\.?)\s*(\d{1,5}(?:\.\d{1,2})?)/i
  ];
  for (const re of mrpPatterns) {
    const m = txt.match(re);
    if (m && m[1]) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val >= 1 && val <= 99999) {
        mrp = Math.round(val * 100) / 100;
        break;
      }
    }
  }

  // Extract pack weight/volume if present
  let packSize = "";
  const pm = txt.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|ml|l|ltr)\b/i);
  if (pm) {
    packSize = `${pm[1]}${pm[2].toLowerCase() === "gms" ? "g" : pm[2]}`;
  }

  // Extract cleanest non-boilerplate title line
  const ignoreLineRe = /^(?:m\.?r\.?p|net\s*wt|net\s*weight|mfg|exp|best\s*before|batch|lot|incl|fssai|lic|marketed|manufactured|customer\s*care|ingredients|nutrition|energy|protein|www\.|http)/i;
  const lines = txt
    .split("\n")
    .map(l => l.replace(/[^a-zA-Z0-9\s&'\-]/g, " ").replace(/\s+/g, " ").trim())
    .filter(l => l.length >= 3 && l.length <= 42 && !ignoreLineRe.test(l) && /[a-zA-Z]{3,}/.test(l));

  let name = lines.length ? toHinglishText(lines[0]) : "";
  if (name && packSize && !name.toLowerCase().includes(packSize.toLowerCase())) {
    name = `${name} ${packSize}`.slice(0, 48);
  }

  let confidence = 0;
  if (mrp > 0) confidence += 45;
  if (name.length >= 4) confidence += 35;
  if (packSize) confidence += 10;
  return { name, mrp, packSize, confidence };
}

async function smartReadProductFromForm(ctx = "PRODUCT") {
  if (isSmartReadBusy || isStaffMode) return;
  const isExpress = ctx === "EXPRESS";
  const imgDataUrl = isExpress
    ? (expressSmartReadImg || expressPhotoDataUrl)
    : (tempProdSmartReadImg || tempProdPhoto);

  if (!imgDataUrl || imgDataUrl.startsWith("idb:")) {
    playErrorThump();
    speak("Please attach a product photo first.");
    return;
  }

  const btnEl = document.getElementById(isExpress ? "expressSmartReadBtn" : "prodSmartReadBtn");
  const btnTxt = document.getElementById(isExpress ? "expressSmartReadBtnText" : "prodSmartReadBtnText");
  const hintEl = document.getElementById(isExpress ? "expressSmartReadHint" : "prodSmartReadHint");
  const nameInp = document.getElementById(isExpress ? "expressProdNameInput" : "prodNameInput");
  const sellInp = document.getElementById(isExpress ? "expressSellPriceInput" : "prodSellInput");

  isSmartReadBusy = true;
  tapHaptic();
  playUiTick();
  if (btnEl) btnEl.classList.add("is-busy");
  if (btnTxt) btnTxt.innerText = "Reading...";
  if (hintEl) hintEl.innerText = "Scanning label locally (free)...";

  try {
    // Stage 1: Free Local OCR via Tesseract.js (zero API cost)
    let localRes = { name: "", mrp: 0, packSize: "", confidence: 0 };
    try {
      await ensureOcrLoaded();
      if (typeof Tesseract !== "undefined") {
        const ocrOut = await Tesseract.recognize(imgDataUrl, "eng");
        localRes = parseIndianRetailPacketOcr((ocrOut && ocrOut.data && ocrOut.data.text) || "");
      }
    } catch (e) {}

    let finalName = localRes.name;
    let finalMrp = localRes.mrp;
    let finalUnit = "Pcs";
    let usedCloud = false;
    let cloudErrNote = "";

    // Stage 2: Optional Gemini Flash-Lite Cloud Vision Fallback ONLY if local OCR missed Name or MRP
    const needsCloudFallback = !(finalName && finalMrp > 0 && localRes.confidence >= 78);
    const cloudVisionAllowed = getShop().cloudVisionEnabled !== false;

    if (needsCloudFallback && cloudVisionAllowed && cloudFn && navigator.onLine && auth && auth.currentUser) {
      if (hintEl) hintEl.innerText = "Low local clarity • Asking Gemini Vision...";
      try {
        const readCall = cloudFn.httpsCallable("smartReadProductPacket");
        const bcVal = isExpress
          ? activeExpressBarcode
          : normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value || tempProdBarcode);
        const res = await readCall({
          imageBase64: imgDataUrl,
          barcode: bcVal,
          shopCategory: getShop().category || "KIRANA"
        });
        const d = (res && res.data) || {};
        if (d.ok) {
          usedCloud = true;
          if (d.name) finalName = toHinglishText(d.name);
          if (Number(d.mrp) > 0) finalMrp = Number(d.mrp);
          if (d.unit === "Kg") finalUnit = "Kg";
        }
      } catch (err) {
        cloudErrNote = (err && err.message) ? String(err.message) : "";
      }
    }

    // Apply findings cleanly (never silently save — always let owner confirm/edit!)
    const filled = [];
    if (finalName && nameInp) {
      nameInp.value = finalName;
      flashVoiceFilledField(nameInp);
      if (!isExpress) checkProductFormNameDuplicate();
      filled.push(finalName);
    }
    if (finalMrp > 0 && sellInp) {
      sellInp.value = finalMrp;
      flashVoiceFilledField(sellInp);
      if (!isExpress) updateProdKgBillPreview();
      filled.push(`MRP ₹${finalMrp}`);
    }
    if (!isExpress && finalUnit === "Kg") {
      setProdModalUnit("Kg");
    }

    if (filled.length > 0) {
      playSuccessChord();
      const srcTag = usedCloud ? "Gemini AI" : "Local OCR";
      if (hintEl) hintEl.innerText = `✅ ${srcTag}: ${filled.join(" • ")} (verify)`;
      if (!isExpress) {
        const banner = document.getElementById("prodScanContextBanner");
        if (banner) {
          banner.className = "prod-scan-banner show found";
          banner.innerHTML = `<span>✨ ${escapeHtml(srcTag)} filled: <strong>${escapeHtml(filled.join(" • "))}</strong> — please verify</span>`;
        }
      }
    } else {
      playUndoTone();
      if (hintEl) {
        hintEl.innerText = cloudErrNote
          ? cloudErrNote
          : "Label unclear • Please type Name & MRP manually";
      }
    }
  } finally {
    isSmartReadBusy = false;
    if (btnEl) btnEl.classList.remove("is-busy");
    if (btnTxt) btnTxt.innerText = "Smart Read";
  }
}

const PROD_PHOTO_PLACEHOLDER_HTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg><span>Photo</span>`;

function setProdModalUnit(u) {
  prodModalUnit = u;
  const pcsBtn = document.getElementById("prodUnitPieceBtn");
  const kgBtn = document.getElementById("prodUnitKiloBtn");
  if (pcsBtn) pcsBtn.className = "prod-unit-opt" + (u === "Pcs" ? " active" : "");
  if (kgBtn) kgBtn.className = "prod-unit-opt" + (u === "Kg" ? " active" : "");
  syncProdKgQuickWrap();
}

function syncProdKgQuickWrap() {
  const kgWrap = document.getElementById("prodKgQuickWrap");
  const sellLbl = document.querySelector('label[for="prodSellInput"]');
  if (sellLbl) {
    sellLbl.innerText = prodModalUnit === "Kg" ? "Rate / Kg (₹)" : "Selling Price (₹)";
  }
  const showKgBillHelper = !editingProdId && prodModalUnit === "Kg" && (activeViewName === "billing" || productAddOrigin === "BILL_ADD");
  if (kgWrap) {
    kgWrap.style.display = showKgBillHelper ? "flex" : "none";
  }
  if (showKgBillHelper) updateProdKgBillPreview();
}

function setProdBillKgQty(kgVal) {
  playUiTick();
  const inp = document.getElementById("prodBillQtyInput");
  if (inp) inp.value = kgVal;
  updateProdKgBillPreview();
}

function updateProdKgBillPreview() {
  const previewEl = document.getElementById("prodKgBillPreview");
  if (!previewEl) return;
  const sell = parseFloat(document.getElementById("prodSellInput")?.value) || 0;
  const qty = parseFloat(document.getElementById("prodBillQtyInput")?.value) || 0;
  const total = Math.round(sell * qty * 10) / 10;
  previewEl.innerText = `₹ ${total}`;
}

function syncProdModalExtraFields() {
  const shop = getShop();
  const drawer = document.getElementById("prodExtraDetailsDrawer");
  if (drawer) drawer.style.display = "flex";

  const gstWrap = document.getElementById("prodGstSlabWrap");
  if (gstWrap) gstWrap.style.display = shop.gstEnabled ? "grid" : "none";

  const buyWrap = document.getElementById("prodBuyFieldWrap");
  const priceGrid = document.getElementById("prodPriceGrid");
  if (buyWrap) buyWrap.style.display = isStaffMode ? "none" : "flex";
  if (priceGrid) priceGrid.style.gridTemplateColumns = isStaffMode ? "1fr" : "1fr 1fr";
}

function triggerProductModalCamera() {
  const fileInp = document.getElementById("prodPhotoFileInput");
  if (!fileInp) return;
  try {
    fileInp.value = "";
    fileInp.click();
  } catch (e) {}
}

function openProductModal(id = null, code = "", scanMeta = null) {
  if (id && isStaffMode) {
    speak("Only the Store Owner can edit existing products.");
    return;
  }
  stopProdNameVoice();
  editingProdId = id;
  tempProdPhoto = "";
  tempProdSmartReadImg = "";
  tempProdVisSig = null;
  tempProdAiEmb = null;
  tempProdPhotoRemoved = false;
  productAddOrigin = (scanMeta && scanMeta.origin) ? scanMeta.origin : "MANUAL";

  const cleanCode = normalizeBarcodeStr(code || (scanMeta && scanMeta.scannedCode) || "");
  tempProdBarcode = cleanCode;
  if (cleanCode) {
    try { sessionStorage.setItem("dsPendingScanBarcode", cleanCode); } catch (e) {}
  } else {
    try { sessionStorage.removeItem("dsPendingScanBarcode"); } catch (e) {}
  }

  document.getElementById("customBarcodePreviewBox").style.display = "none";
  const photoLabel = document.getElementById("prodPhotoThumbLabel");
  if (photoLabel) photoLabel.classList.remove("pulse-photo");
  syncProdModalExtraFields();

  const scanBanner = document.getElementById("prodScanContextBanner");
  if (scanBanner) {
    scanBanner.className = "prod-scan-banner";
    scanBanner.innerHTML = "";
  }

  const actionsRow = document.getElementById("prodSaveActionsRow");
  const saveNextBtn = document.getElementById("prodSaveNextBtn");
  const saveNextLbl = document.getElementById("prodSaveNextLabel");
  const saveDoneLbl = document.getElementById("prodSaveDoneLabel");

  if (id) {
    const p = getShop().products.find(x => x.id === id);
    if (!p) return;
    document.getElementById("prodModalHeading").innerText = t("title_edit_prod", "Edit Product");
    document.getElementById("prodNameInput").value = p.name;
    document.getElementById("prodSellInput").value = p.sell;
    // Staff Mode DOM security: NEVER populate Buy Price into DOM when in Staff Mode
    document.getElementById("prodBuyInput").value = (!isStaffMode && p.buy && p.buy > 0) ? p.buy : "";
    document.getElementById("prodStockInput").value = p.stock;
    setProdModalUnit(p.unit === "Kg" ? "Kg" : "Pcs");
    document.getElementById("prodTagInput").value = p.tag || "NONE";
    document.getElementById("prodGstSlabInput").value = p.gstRate !== undefined ? String(p.gstRate) : "";
    const hsnEl = document.getElementById("prodHsnInput");
    if (hsnEl) hsnEl.value = p.hsn || "";
    document.getElementById("prodBarcodeInput").value = p.barcode || "";
    tempProdBarcode = normalizeBarcodeStr(p.barcode || "");
    tempProdPhoto = p.photo || "";
    tempProdVisSig = p.visSig || null;
    tempProdAiEmb = p.aiEmb || null;
    const hasEditPhoto = !!(p.photo && !p.photo.startsWith("idb:"));
    document.getElementById("prodPhotoPreview").innerHTML = hasEditPhoto ? `<img src="${p.photo}" />` : PROD_PHOTO_PLACEHOLDER_HTML;
    if (photoLabel) photoLabel.classList.toggle("has-photo", hasEditPhoto);
    if (p.photo && String(p.photo).startsWith("idb:")) {
      ensureProductMediaLoaded(p.id).then((u) => {
        if (u && editingProdId === p.id) {
          tempProdPhoto = u;
          const prevEl = document.getElementById("prodPhotoPreview");
          if (prevEl) prevEl.innerHTML = `<img src="${u}" />`;
          if (photoLabel) photoLabel.classList.add("has-photo");
          syncSmartReadBarVisibility("PRODUCT");
        }
      });
    }

    const delSlideWrap = document.getElementById("prodDeleteSlideWrap");
    if (delSlideWrap) delSlideWrap.style.display = isStaffMode ? "none" : "block";
    const prodDelTrack = document.getElementById("prodDeleteSlideTrack");
    if (prodDelTrack && prodDelTrack._lgSlideReset) prodDelTrack._lgSlideReset();
    if (actionsRow) actionsRow.className = isStaffMode ? "prod-save-actions single-col" : "prod-save-actions is-edit-inline-row";
    if (saveNextBtn) saveNextBtn.style.display = "none";
    if (saveDoneLbl) saveDoneLbl.innerText = t("btn_update", "Update");
  } else {
    const delSlideWrap = document.getElementById("prodDeleteSlideWrap");
    if (delSlideWrap) delSlideWrap.style.display = "none";
    document.getElementById("prodModalHeading").innerText = t("title_add_prod", "Add Product");
    document.getElementById("prodNameInput").value = (scanMeta && scanMeta.autoName) ? scanMeta.autoName : "";
    document.getElementById("prodSellInput").value = (scanMeta && scanMeta.autoSell) ? scanMeta.autoSell : "";
    document.getElementById("prodBuyInput").value = "";
    document.getElementById("prodStockInput").value = "20";
    const hsnNewEl = document.getElementById("prodHsnInput");
    if (hsnNewEl) hsnNewEl.value = "";
    const billQtyInp = document.getElementById("prodBillQtyInput");
    if (billQtyInp) billQtyInp.value = "1";
    setProdModalUnit((scanMeta && scanMeta.autoUnit === "Kg") ? "Kg" : "Pcs");
    document.getElementById("prodTagInput").value = "NONE";
    document.getElementById("prodGstSlabInput").value = "";
    document.getElementById("prodBarcodeInput").value = cleanCode;

    if (scanMeta && scanMeta.autoImageUrl) {
      tempProdPhoto = scanMeta.autoImageUrl;
      tempProdSmartReadImg = scanMeta.autoSmartReadUrl || scanMeta.autoImageUrl;
      tempProdVisSig = scanMeta.autoVisSig || null;
      tempProdAiEmb = scanMeta.autoAiEmb || null;
      const sAutoImg = safeImageUrl(scanMeta.autoImageUrl); document.getElementById("prodPhotoPreview").innerHTML = sAutoImg ? `<img src="${escapeHtml(sAutoImg)}" />` : PROD_PHOTO_PLACEHOLDER_HTML;
      if (photoLabel) photoLabel.classList.add("has-photo");
    } else {
      document.getElementById("prodPhotoPreview").innerHTML = PROD_PHOTO_PLACEHOLDER_HTML;
      if (photoLabel) photoLabel.classList.remove("has-photo");
    }

    if (scanMeta && scanMeta.checkingOnline && scanBanner) {
      scanBanner.className = "prod-scan-banner show checking shimmer-pulse";
      scanBanner.innerHTML = `<span>🔍 Product details check ho rahi hain...</span>`;
    } else if (scanMeta && scanMeta.scannedCode && scanBanner) {
      if (scanMeta.dataFound) {
        scanBanner.className = "prod-scan-banner show found";
        scanBanner.innerHTML = `<span>✅ Barcode auto-filled • Selling Price daalein</span>`;
      } else if (scanMeta.photoCaptured) {
        scanBanner.className = "prod-scan-banner show found";
        scanBanner.innerHTML = `<span>✅ Photo &amp; Barcode locked • Naam aur Rate daalein</span>`;
      } else {
        scanBanner.className = "prod-scan-banner show manual";
        scanBanner.innerHTML = `
          <span>Barcode locked • Photo optional hai</span>
          <button type="button" class="mini-btn wa" style="padding:5px 9px; font-size:11px; white-space:nowrap;" onclick="triggerProductModalCamera()">📸 Photo</button>
        `;
      }
    } else if (scanMeta && scanMeta.origin === "VISUAL" && scanMeta.autoImageUrl && scanBanner) {
      scanBanner.className = "prod-scan-banner show found";
      scanBanner.innerHTML = `<span>✅ Live AI Photo attach ho gaya • Naam aur Rate daalein</span>`;
    }

    if (actionsRow) actionsRow.className = "prod-save-actions";
    if (saveNextBtn) saveNextBtn.style.display = "inline-flex";
    if (saveNextLbl) saveNextLbl.innerText = productAddOrigin === "BARCODE" ? "Save & Next Scan" : "Save & Next";
    if (saveDoneLbl) saveDoneLbl.innerText = t("btn_save_item", "Save Item");
  }

  checkProductFormBarcodeDuplicate();
  checkProductFormNameDuplicate();
  syncSmartReadBarVisibility("PRODUCT");
  openModal("productModal");

  if (scanMeta && scanMeta.autoTriggerCamera) {
    setTimeout(() => {
      triggerProductModalCamera();
    }, 180);
  } else if (scanMeta && scanMeta.dataFound) {
    setTimeout(() => document.getElementById("prodSellInput").focus(), 160);
  } else if (!id && (!scanMeta || !scanMeta.checkingOnline)) {
    // Auto-focus keyboard ONLY when adding a new product — never jump keyboard when opening Edit Product!
    setTimeout(() => document.getElementById("prodNameInput").focus(), 140);
  }
}

function handleProductPhotoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 128, (url, sig, emb, smartUrl) => {
    tempProdPhoto = url;
    tempProdSmartReadImg = smartUrl || url;
    tempProdVisSig = sig;
    tempProdAiEmb = emb;
    tempProdPhotoRemoved = false;
    document.getElementById("prodPhotoPreview").innerHTML = `<img src="${url}" />`;
    syncSmartReadBarVisibility("PRODUCT");
    const photoLabel = document.getElementById("prodPhotoThumbLabel");
    if (photoLabel) {
      photoLabel.classList.remove("pulse-photo");
      photoLabel.classList.add("has-photo");
    }
    playAddChime();
    const scanBanner = document.getElementById("prodScanContextBanner");
    let codeVal = normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value || tempProdBarcode);
    if (!codeVal) {
      try { codeVal = normalizeBarcodeStr(sessionStorage.getItem("dsPendingScanBarcode") || ""); } catch (e) {}
    }
    if (codeVal) {
      tempProdBarcode = codeVal;
      const bcInp = document.getElementById("prodBarcodeInput");
      if (bcInp) bcInp.value = codeVal;
    }
    if (scanBanner && (scanBanner.classList.contains("show") || codeVal)) {
      scanBanner.className = "prod-scan-banner show found";
      scanBanner.innerHTML = `<span>✅ Photo attach ho gaya • Naam aur Rate daalein</span>`;
    }
    const nameEl = document.getElementById("prodNameInput");
    const sellEl = document.getElementById("prodSellInput");
    setTimeout(() => {
      if (nameEl && !nameEl.value.trim()) nameEl.focus();
      else if (sellEl) sellEl.focus();
    }, 120);
  });
}

function scanBarcodeIntoProductForm() {
  tapHaptic();
  playUiTick();
  stopProdNameVoice();
  // Open unified scanner in barcode-only mode while preserving all entered product form fields via parentModalStack
  openHybridScanner("BARCODE", "FORM_BARCODE");
}

function checkProductFormNameDuplicate() {
  const hintEl = document.getElementById("prodNameDupHint");
  const inp = document.getElementById("prodNameInput");
  if (!hintEl || !inp) return;
  const clean = (inp.value || "").trim().toLowerCase();
  if (clean.length < 2) {
    hintEl.style.display = "none";
    hintEl.innerHTML = "";
    return;
  }
  const existing = (getShop().products || []).find(p =>
    p.id !== editingProdId && (p.name || "").trim().toLowerCase() === clean
  );
  if (existing) {
    hintEl.style.display = "flex";
    hintEl.innerHTML = `
      <span>An item named <strong>${escapeHtml(existing.name)}</strong> (₹${existing.sell}) already exists</span>
      <button type="button" onclick="openDuplicateProductFromForm('${escapeHtml(existing.id)}')">View</button>
    `;
  } else {
    hintEl.style.display = "none";
    hintEl.innerHTML = "";
  }
}

function checkProductFormBarcodeDuplicate() {
  const hintEl = document.getElementById("prodBarcodeDupHint");
  const inp = document.getElementById("prodBarcodeInput");
  if (!hintEl || !inp) return;
  const code = normalizeBarcodeStr(inp.value);
  tempProdBarcode = code;
  if (!code) {
    hintEl.style.display = "none";
    hintEl.innerHTML = "";
    return;
  }
  const existing = findProductByBarcode(code);
  if (existing && existing.id !== editingProdId) {
    hintEl.style.display = "flex";
    hintEl.innerHTML = `
      <span>Barcode already saved on <strong>${escapeHtml(existing.name)}</strong> (₹${existing.sell})</span>
      <button type="button" onclick="openDuplicateProductFromForm('${escapeHtml(existing.id)}')">View</button>
    `;
  } else {
    hintEl.style.display = "none";
    hintEl.innerHTML = "";
  }
}

function openDuplicateProductFromForm(prodId) {
  closeModal("productModal");
  openShopItemQuickModal(prodId);
}

async function generateCustomProductBarcode() {
  let c = document.getElementById("prodBarcodeInput").value.trim();
  if (!c) { c = "890" + String(Math.floor(100000000 + Math.random() * 900000000)); document.getElementById("prodBarcodeInput").value = c; }
  checkProductFormBarcodeDuplicate();
  document.getElementById("customBarcodePreviewBox").style.display = "block";
  await ensureBarcodeGeneratorLoaded();
  if (typeof JsBarcode !== "undefined") try { JsBarcode("#generatedBarcodeSvg", c, { width: 2, height: 50, fontSize: 13 }); } catch (e) {}
}

function printGeneratedBarcode() {
  const bcArea = document.getElementById("barcodePrintArea");
  const svgEl = document.getElementById("generatedBarcodeSvg");
  if (!bcArea || !svgEl) return;
  const prodName = (document.getElementById("prodNameInput")?.value || "").trim() || "Product Barcode";
  bcArea.innerHTML = `<div style="text-align:center; padding:18px;"><div style="font-size:16px; font-weight:800; margin-bottom:8px;">${escapeHtml(prodName)}</div>${svgEl.outerHTML}</div>`;
  document.body.classList.add("printing-barcode");
  const cleanup = () => {
    document.body.classList.remove("printing-barcode");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 1600);
}

function saveProductForm(continueNext = false) {
  stopProdNameVoice();
  const shop = getShop();
  const rawName = document.getElementById("prodNameInput").value.trim();
  const name = toHinglishText(rawName);
  const sell = Number(document.getElementById("prodSellInput").value);
  if (!sell || sell <= 0) {
    document.getElementById("prodSellInput").focus();
    return;
  }

  const finalName = name || ("Item #" + (shop.products.length + 1));
  const rawBuyStr = (document.getElementById("prodBuyInput").value || "").trim();
  const rawBuy = rawBuyStr === "" ? 0 : Number(rawBuyStr);
  // Keep Buy Price truly optional (0 when empty — never fake-fill 82% of selling price!)
  const buy = (!isNaN(rawBuy) && rawBuy > 0) ? rawBuy : 0;
  const rawStockStr = (document.getElementById("prodStockInput").value || "").trim();
  const parsedStock = rawStockStr === "" ? NaN : Number(rawStockStr);
  const tag = document.getElementById("prodTagInput").value;
  const gstRaw = document.getElementById("prodGstSlabInput").value;
  const gstRate = !shop.gstEnabled ? 0 : (gstRaw === "" ? (shop.defaultGstRate || 5) : Number(gstRaw));
  const hsn = String(document.getElementById("prodHsnInput")?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 10);
  let pendingBc = "";
  try { pendingBc = sessionStorage.getItem("dsPendingScanBarcode") || ""; } catch (e) {}
  const barcode = normalizeBarcodeStr(document.getElementById("prodBarcodeInput").value || tempProdBarcode || (!editingProdId ? pendingBc : ""));

  let rateHikeProd = null, oldBuy = 0;
  let savedProdRef = null;
  const prevOrigin = productAddOrigin;

  if (editingProdId) {
    const p = shop.products.find(x => x.id === editingProdId);
    if (p) {
      const safeBuy = isStaffMode ? (p.buy || 0) : buy;
      const safeStock = isNaN(parsedStock) ? (Number(p.stock) || 0) : Math.max(0, parsedStock);
      if (!isStaffMode && safeBuy > 0 && p.buy > 0 && safeBuy > p.buy) { rateHikeProd = p; oldBuy = p.buy; }
      p.name = finalName; p.buy = safeBuy; p.sell = sell; p.stock = safeStock;
      p.unit = prodModalUnit; p.tag = tag; p.gstRate = gstRate; p.hsn = hsn; p.barcode = barcode;
      p.isDemo = false;
      markProductCloudDirty(p.id);
      if (tempProdPhotoRemoved && !tempProdPhoto) {
        p.photo = "";
        p.visSig = null;
        p.visSigs = null;
        p.aiEmb = null;
        p.aiEmbs = null;
        markProductMediaDeleted(p.id);
      } else if (tempProdPhoto) {
        p.photo = tempProdPhoto;
        if (tempProdVisSig) {
          p.visSig = tempProdVisSig;
          const prevVis = getProductVisSigs(p);
          p.visSigs = prevVis.length > 1 ? [tempProdVisSig, ...prevVis.slice(1, MAX_PRODUCT_AI_ANGLES)] : [tempProdVisSig];
        }
        if (tempProdAiEmb) {
          p.aiEmb = tempProdAiEmb;
          const prevAi = getProductAiEmbeddings(p);
          p.aiEmbs = prevAi.length > 1 ? [tempProdAiEmb, ...prevAi.slice(1, MAX_PRODUCT_AI_ANGLES)] : [tempProdAiEmb];
        }
        markProductMediaDirty(p.id);
      }
      savedProdRef = p;
      cart.forEach(c => { if (c.id === p.id) { c.photo = p.photo || ""; c.name = p.name; c.buy = safeBuy; c.gstRate = gstRate; c.hsn = hsn; } });
    }
  } else {
    const np = {
      id: "prod_" + Date.now(),
      name: finalName,
      emoji: prodModalUnit === "Kg" ? "🌾" : "📦",
      photo: tempProdPhoto,
      visSig: tempProdVisSig,
      visSigs: tempProdVisSig ? [tempProdVisSig] : null,
      aiEmb: tempProdAiEmb,
      aiEmbs: tempProdAiEmb ? [tempProdAiEmb] : null,
      buy,
      sell,
      stock: isNaN(parsedStock) ? 20 : Math.max(0, parsedStock),
      unit: prodModalUnit,
      tag,
      gstRate,
      hsn,
      alertLimit: 5,
      barcode,
      isDemo: false
    };
    shop.products.unshift(np);
    markProductCloudDirty(np.id);
    if (np.photo || np.aiEmb) markProductMediaDirty(np.id);
    savedProdRef = np;
    if (activeViewName === "billing") {
      const billQty = prodModalUnit === "Kg"
        ? (parseFloat(document.getElementById("prodBillQtyInput")?.value) || 1)
        : 1;
      addProductToCart(np.id, billQty > 0 ? billQty : 1);
    }
  }

  // Guaranteed AI Fingerprint Save: compute & persist MobileNet AI embedding even if model loads right after capture
  if (savedProdRef && savedProdRef.photo && !savedProdRef.aiEmb) {
    ensureAiVisionModelLoaded().then(async (model) => {
      if (!model) return;
      const emb = await computeAiEmbeddingFromDataUrl(savedProdRef.photo);
      if (emb) {
        mergeProductAngleSample(savedProdRef, savedProdRef.visSig || null, emb, { forceAdd: true });
        saveState();
      }
    });
  }

  activeBarcodeLookupToken++;
  tempProdBarcode = "";
  try { sessionStorage.removeItem("dsPendingScanBarcode"); } catch (e) {}
  saveState();
  renderAll();
  playAddChime();

  if (continueNext && !editingProdId) {
    if (prevOrigin === "BILL_SCAN") {
      closeModal("productModal");
      setTimeout(() => openTopSplitScanner(), 150);
    } else if (prevOrigin === "BARCODE" || prevOrigin === "VISUAL") {
      closeModal("productModal");
      setTimeout(() => openHybridScanner("UNIFIED", activeViewName === "billing" ? "BILL" : "SHOP"), 150);
    } else {
      openProductModal(null, "", { origin: prevOrigin });
    }
    return;
  }

  closeModal("productModal");

  if (rateHikeProd) {
    const suggestedSell = sell + (buy - oldBuy);
    document.getElementById("rateHikeMsg").innerText = `⚠️ ${finalName} ka kharid rate ₹${oldBuy} se badh kar ₹${buy} ho gaya hai! Purana munafa bachane ke liye selling rate ₹${suggestedSell} karein.`;
    document.getElementById("applyRateHikeBtn").onclick = () => {
      rateHikeProd.sell = suggestedSell;
      saveState();
      renderAll();
      closeModal("rateHikeModal");
      playSuccessChord();
    };
    openModal("rateHikeModal");
  }
}

/* ==================== 13. CHECKOUT (IDEMPOTENT + INSTANT CASH TOAST), INVOICE & UDHAAR ==================== */
let isCheckoutProcessing = false;

function getCurrentCartFinalTotal() {
  return computeCartBillingBreakdown().finalTotal;
}

function onOnlineQrImgLoad() {
  const img = document.getElementById("checkoutQrImg");
  const fb = document.getElementById("onlineQrOfflineBox");
  if (img) img.style.display = "block";
  if (fb) fb.style.display = "none";
}

function onOnlineQrImgError() {
  const img = document.getElementById("checkoutQrImg");
  const fb = document.getElementById("onlineQrOfflineBox");
  const upiEl = document.getElementById("onlineQrOfflineUpi");
  const upi = (getShop().upiId || "").trim();
  if (img) img.style.display = "none";
  if (upiEl) upiEl.innerText = upi || "Not configured";
  if (fb) fb.style.display = "flex";
}

function copyStoreUpiId() {
  const upi = (getShop().upiId || "").trim();
  if (!upi) return;
  tapHaptic();
  playAddChime();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(upi).then(() => speak("UPI ID copied.")).catch(() => speak("UPI ID: " + upi));
  } else {
    speak("UPI ID: " + upi);
  }
}

function renderOnlineQrState(forceEdit = false) {
  const shop = getShop();
  const tot = getCurrentCartFinalTotal();
  const upi = (shop.upiId || "").trim();
  const hasValidUpi = upi.includes("@") && upi.length >= 5;

  // Staff Mode strict security: NEVER allow staff to edit or hijack Store UPI ID!
  const allowEdit = !isStaffMode && !!forceEdit;

  const readyBox = document.getElementById("onlineQrReadyBox");
  const setupBox = document.getElementById("onlineQrUpiSetupBox");
  const setupNote = document.getElementById("onlineQrSetupNote");
  const setupRow = document.getElementById("onlineQrSetupInputRow");
  const editBtn = document.getElementById("qrEditUpiBtn");
  const recvBtn = document.getElementById("confirmOnlineReceivedBtn");
  const cancelBtn = document.getElementById("cancelInlineUpiBtn");
  const amtBig = document.getElementById("qrPayAmountBig");
  const setupAmt = document.getElementById("qrSetupAmountLabel");
  const upiInp = document.getElementById("inlineUpiSetupInput");
  const qrImg = document.getElementById("checkoutQrImg");
  const fbBox = document.getElementById("onlineQrOfflineBox");

  if (amtBig) amtBig.innerText = "₹ " + tot;
  if (setupAmt) setupAmt.innerText = "₹ " + tot;
  if (editBtn) editBtn.style.display = isStaffMode ? "none" : "inline-block";

  if (!hasValidUpi || allowEdit) {
    if (readyBox) readyBox.style.display = "none";
    if (setupBox) setupBox.style.display = "flex";
    if (recvBtn) recvBtn.style.display = (isStaffMode && !hasValidUpi) ? "inline-flex" : "none";
    if (cancelBtn) cancelBtn.style.display = hasValidUpi ? "inline-flex" : "none";

    if (isStaffMode) {
      if (setupNote) setupNote.innerText = "Store UPI ID is not configured yet. Ask Store Owner to add it in Settings, or confirm manual online payment below.";
      if (setupRow) setupRow.style.display = "none";
    } else {
      if (setupNote) setupNote.innerText = "Save your UPI ID to generate a direct payment QR for your account.";
      if (setupRow) setupRow.style.display = "flex";
      if (upiInp) {
        upiInp.value = upi;
        setTimeout(() => upiInp.focus(), 140);
      }
    }
    return;
  }

  if (setupBox) setupBox.style.display = "none";
  if (readyBox) readyBox.style.display = "flex";
  if (recvBtn) recvBtn.style.display = "inline-flex";
  document.getElementById("checkoutUpiLabel").innerText = "UPI: " + upi;

  const upiUri = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(shop.name || "Store")}&am=${encodeURIComponent(String(tot))}&cu=INR`;
  const offlineDataUrl = generateOfflineQrDataUrl(upiUri, 220, "M", 3);
  if (offlineDataUrl && qrImg) {
    if (fbBox) fbBox.style.display = "none";
    qrImg.style.display = "block";
    qrImg.src = offlineDataUrl;
  } else {
    onOnlineQrImgError();
  }
}

function startOnlineQrCheckout() {
  if (!cart.length) return;
  if (getCurrentCartFinalTotal() <= 0) {
    playUndoTone();
    speak(t("warn_zero_bill", "This payment option is not available for a ₹0 bill."));
    return;
  }
  renderOnlineQrState(false);
  openModal("onlineQrModal");
}

function toggleInlineUpiSetup(show) {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can change the Store UPI ID.");
    return;
  }
  playUiTick();
  renderOnlineQrState(!!show);
}

function saveInlineUpiAndShowQr() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can change the Store UPI ID.");
    return;
  }
  const inp = document.getElementById("inlineUpiSetupInput");
  const val = (inp?.value || "").trim();
  if (!val || !val.includes("@") || val.length < 5) {
    inp?.focus();
    speak("Please enter a valid UPI ID, e.g. name@okicici.");
    return;
  }
  getShop().upiId = val;
  saveState();
  renderProfileModal();
  renderOnlineQrState(false);
  playAddChime();
  speak("UPI ID saved. QR is ready.");
}

function confirmOnlinePaymentReceived() { closeModal("onlineQrModal"); finalizeSale("ONLINE"); }

function finalizeSale(mode, customerId = null) {
  if (!cart.length || isCheckoutProcessing) return;
  const preBd = computeCartBillingBreakdown();
  if (preBd.finalTotal <= 0 && (mode === "ONLINE" || mode === "UDHAAR")) {
    playUndoTone();
    speak(t("warn_zero_bill", "This payment option is not available for a ₹0 bill."));
    return;
  }
  if (preBd.finalTotal < 0) {
    playUndoTone();
    speak("Bill total cannot be negative.");
    return;
  }
  isCheckoutProcessing = true;
  try {
    stopDirectVoiceBilling();
    closeTopSplitScanner();
    hideLooseWeightQuickBar();
    const shop = getShop();
    const bMode = shop.billingTypeMode || "KACHCHA";
    const isGstBill = (bMode === "ONLY_GST") || (bMode === "BOTH" && shop.currentBillMode === "GST");
    const bd = preBd;
    const subtotal = bd.subtotal;
    const appliedCharges = bd.appliedCharges;
    const discount = bd.discount;
    const loy = bd.loy;
    const total = bd.finalTotal;
    const chargesNet = round2Money(appliedCharges.reduce((s, ch) => s + (Number(ch.delta) || 0), 0));

    // Accurate profit calc: reverse ONLY profit margin on Exchange/Return items instead of subtracting full buy+sell!
    const rawProfit = cart.reduce((s, i) => {
      const unitBuy = Number(i.buy) || 0;
      if (unitBuy <= 0) return s;
      const unitSell = Math.abs(Number(i.sell) || 0);
      const margin = (unitSell - unitBuy) * i.qty;
      return s + (i.isExchange ? -margin : margin);
    }, 0);
    const profit = Math.max(0, Math.round(rawProfit - Math.max(0, discount) - loy.redeemRs));
    const gstBreakdown = isGstBill ? computeInclusiveGstSummary(cart, discount, loy.redeemRs, chargesNet) : null;

    cart.forEach(c => {
      const p = shop.products.find(x => x.id === c.id);
      if (p) {
        p.stock = Math.max(0, Math.round((p.stock - (c.isExchange ? -c.qty : c.qty)) * 100) / 100);
        markProductCloudDirty(p.id);
        if (!c.isExchange) {
          p.soldCount = (p.soldCount || 0) + c.qty;
          if (c.buy > 0) {
            p.totalProfitEarned = (p.totalProfitEarned || 0) + Math.round((c.sell - c.buy) * c.qty);
          }
        }
      }
    });

    shop.salesToday = Math.round((shop.salesToday + total) * 10) / 10;
    shop.profitToday = Math.round(shop.profitToday + profit);

    let custName = "Walk-in Customer", custPhone = activeLoyaltyPhone, buyerGstin = cartBuyerGstin || "";
    if (!buyerGstin && custPhone && custPhone.length === 10) {
      const matchLoyCust = shop.customers.find(x => x.phone === custPhone);
      if (matchLoyCust && matchLoyCust.gstin) buyerGstin = matchLoyCust.gstin;
    }
    if (mode === "CASH") shop.cashToday = Math.round((shop.cashToday + total) * 10) / 10;
    else if (mode === "ONLINE") shop.onlineToday = Math.round(((shop.onlineToday || 0) + total) * 10) / 10;
    else if (mode === "UDHAAR" && customerId) {
      shop.udhaarToday = Math.round(((shop.udhaarToday || 0) + total) * 10) / 10;
      const c = shop.customers.find(x => x.id === customerId);
      if (c) {
        c.balance = Math.round((c.balance + total) * 10) / 10;
        const vd = new Date();
        vd.setDate(vd.getDate() + selectedVaadaOffsetDays);
        c.vaadaDate = vd.toISOString().slice(0, 10);
        custName = c.name;
        custPhone = c.phone;
        if (!buyerGstin && c.gstin) buyerGstin = c.gstin;
        markCustomerCloudDirty(c.id);
      }
    }

    let finalPtsBalance = 0;
    if (custPhone && custPhone.length === 10) {
      const crmCust = autoUpsertCustomer(custPhone, custName === "Walk-in Customer" ? "" : custName, total, cart);
      if (crmCust && shop.loyaltyEnabled) {
        crmCust.points = Math.max(0, (crmCust.points || 0) - loy.redeemRs) + loy.earnedPts;
        finalPtsBalance = crmCust.points;
      }
    }

    let billNo = "";
    if (isGstBill) {
      const gNum = shop.gstSerial || 1;
      billNo = "GST-" + String(gNum).padStart(3, "0");
      shop.gstSerial = gNum + 1;
    } else {
      const bNum = shop.billSerial || ((shop.billsToday ? shop.billsToday.length : 0) + 1);
      billNo = "#" + String(bNum).padStart(3, "0");
      shop.billSerial = bNum + 1;
    }

    const billObj = {
      id: "bill_" + Date.now(),
      billNo,
      isGst: isGstBill,
      buyerGstin: isGstBill ? buyerGstin : "",
      gstBreakdown,
      createdAt: Date.now(),
      time: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      total,
      subtotal,
      appliedCharges: JSON.parse(JSON.stringify(appliedCharges)),
      discount,
      profit,
      mode,
      customerId,
      customerName: custName,
      customerPhone: custPhone,
      pointsRedeemed: loy.redeemRs,
      pointsEarned: loy.earnedPts,
      pointsBalance: finalPtsBalance,
      items: JSON.parse(JSON.stringify(cart))
    };

    shop.billsToday.unshift(billObj);
    // In Staff Mode, push new bill atomically to append-only staff_bills subcollection (Owner merges automatically!)
    if (isStaffMode && db && auth && auth.currentUser && STAFF_OWNER_UID && navigator.onLine) {
      try {
        db.collection("staff_workspaces").doc(STAFF_OWNER_UID)
          .collection("staff_bills").doc(billObj.id)
          .set({
            ...billObj,
            staffUid: auth.currentUser.uid,
            deviceId: DEVICE_ID,
            syncedAt: firebase.firestore.FieldValue.serverTimestamp()
          }).catch(() => {});
      } catch (e) {}
    }
    if (mode === "UDHAAR" && customerId) {
      const uCust = shop.customers.find(x => x.id === customerId);
      if (uCust) {
        pushCustomerLedgerEntry(uCust, {
          type: "UDHAAR",
          mode: "UDHAAR",
          amount: total,
          note: `Udhaar Bill ${billNo} (${cart.length} items)`,
          billId: billObj.id
        });
      }
    }
    lastCreatedBill = billObj;
    cart = [];
    cartDiscount = 0;
    cartBuyerGstin = "";
    cartChargeValues = {};
    isLoyaltyRedeemed = false;
    isLoyaltyDrawerOpen = false;
    activeLoyaltyPhone = "";
    document.getElementById("billingLoyaltyPhone").value = "";
    clearCartDraft();
    saveState();
    renderAll();
    playSuccessChord();

    // Show full Bill Receipt immediately for CASH, ONLINE, and UDHAAR (with Share / New Bill / Undo)
    openThermalReceiptModal(billObj);
    speak(`₹${total} ${mode.toLowerCase()} bill created.`);
  } finally {
    setTimeout(() => { isCheckoutProcessing = false; }, 250);
  }
}

function showQuickCashToast(b) {
  const bar = document.getElementById("quickCashToast");
  document.getElementById("quickCashToastText").innerText = `💵 ₹${b.total} Done`;
  bar.classList.add("show");
  clearTimeout(cashToastTimeout);
  cashToastTimeout = setTimeout(() => bar.classList.remove("show"), 6000);
}

function reopenLastBillReceipt() {
  if (!lastCreatedBill) return;
  document.getElementById("quickCashToast").classList.remove("show");
  openThermalReceiptModal(lastCreatedBill);
}

function showReceiptShareStatus(text, type = "ok", autoHideMs = 3400) {
  const el = document.getElementById("receiptShareStatusHint");
  if (!el) return;
  clearTimeout(receiptShareStatusTimer);
  if (!text) {
    el.style.display = "none";
    el.innerText = "";
    return;
  }
  el.className = "receipt-share-status" + (type === "info" ? " is-info" : (type === "error" ? " is-error" : ""));
  el.innerText = text;
  el.style.display = "block";
  if (autoHideMs > 0) {
    receiptShareStatusTimer = setTimeout(() => {
      el.style.display = "none";
    }, autoHideMs);
  }
}

function hasValidStoreUpi() {
  const upi = (getShop().upiId || "").trim();
  return upi.includes("@") && upi.length >= 5;
}

function getBillQrRuleMode() {
  const mode = getShop().billQrMode || "UDHAAR";
  return ["OFF", "UDHAAR", "ONLINE_UDHAAR", "ALL"].includes(mode) ? mode : "UDHAAR";
}

function shouldShowQrOnBill(billObj) {
  if (!billObj || Number(billObj.total) <= 0) return false;
  if (!hasValidStoreUpi()) return false;
  const rule = getBillQrRuleMode();
  const billMode = (billObj.mode || "CASH").toUpperCase();
  if (rule === "OFF") return false;
  if (rule === "ALL") return true;
  if (rule === "UDHAAR") return billMode === "UDHAAR";
  if (rule === "ONLINE_UDHAAR") return billMode === "UDHAAR" || billMode === "ONLINE";
  return false;
}

function saveBillQrRuleSetting() {
  const sel = document.getElementById("billQrModeSelect");
  const mode = sel ? sel.value : "UDHAAR";
  getShop().billQrMode = ["OFF", "UDHAAR", "ONLINE_UDHAAR", "ALL"].includes(mode) ? mode : "UDHAAR";
  saveState();
  renderProfileModal();
  playAddChime();
}

function openThermalReceiptModal(b) {
  const shop = getShop();
  lastCreatedBill = b;
  document.getElementById("receiptModalHeading").innerText = b.isGst ? "GST Tax Invoice" : "Retail Invoice";
  const modePill = document.getElementById("receiptModePill");
  if (modePill) {
    modePill.innerText = b.mode || "CASH";
    modePill.className = "quick-tag-chip " + (b.mode === "UDHAAR" ? "sale" : "new");
  }
  // Security & Clarity: Show Undo button ONLY to Store Owner AND ONLY on the latest bill of today
  const undoBtn = document.getElementById("receiptUndoTopBtn");
  if (undoBtn) {
    const isLatestBill = !!(shop.billsToday && shop.billsToday.length > 0 && shop.billsToday[0].id === b.id);
    undoBtn.style.display = (!isStaffMode && isLatestBill) ? "inline-flex" : "none";
  }
  const phoneInp = document.getElementById("walkinSharePhone");
  if (phoneInp) phoneInp.value = b.customerPhone || "";
  showReceiptShareStatus("", "ok", 0);
  toggleReceiptShareBloom(false);

  const rows = b.items.map(i => {
    const u = i.unit ? `/${escapeHtml(i.unit)}` : "";
    const hsnTag = (b.isGst && i.hsn) ? `<div style="font-size:9px; color:#64748b; font-weight:700;">HSN: ${escapeHtml(i.hsn)}${i.gstRate ? ' • ' + i.gstRate + '%' : ''}</div>` : "";
    return `<div class="inv-table-row"><div style="font-weight:700;">${i.isExchange ? '↩ ' : ''}${escapeHtml(i.name)}${hsnTag}</div><div style="text-align:center;">${i.qty}</div><div style="text-align:right;">₹${Math.abs(i.sell)}<span style="font-size:9.5px; color:#64748b;">${u}</span></div><div style="text-align:right; font-weight:800;">${i.isExchange ? '-₹' : '₹'}${Math.abs(Math.round(i.sell * i.qty * 10) / 10)}</div></div>`;
  }).join("");
  const sub = b.subtotal !== undefined ? b.subtotal : (b.origTotal || b.total);
  const disc = round2Money(b.discount || 0);
  const appliedCharges = Array.isArray(b.appliedCharges) ? b.appliedCharges : [];
  const chargesHtml = appliedCharges.map(ch => {
    const isPos = ch.delta >= 0;
    const clr = isPos ? "#1e40af" : "#059669";
    const valStr = isPos ? `+ ₹${ch.delta}` : `- ₹${Math.abs(ch.delta)}`;
    return `<div class="inv-summary-line" style="color:${clr}; font-weight:700;"><span>${escapeHtml(ch.label || ch.name)}</span><span>${valStr}</span></div>`;
  }).join("");

  const roundLineHtml = Math.abs(disc) >= 0.01
    ? (disc > 0
      ? `<div class="inv-summary-line" style="color:#059669; font-weight:700;"><span>Round Off / Discount</span><span>- ₹${disc}</span></div>`
      : `<div class="inv-summary-line" style="color:#1e40af; font-weight:700;"><span>Round Off</span><span>+ ₹${Math.abs(disc)}</span></div>`)
    : "";

  const gstHeaderHtml = b.isGst ? `<div style="font-size:10px; font-weight:800; color:#1e40af; margin-top:2px;">GSTIN: ${escapeHtml(shop.gstin || 'UNREGISTERED')}</div>` : "";
  const gstSplitHtml = (b.isGst && b.gstBreakdown) ? `
    <div class="inv-summary-line"><span>Taxable Value</span><span>₹${b.gstBreakdown.taxable}</span></div>
    <div class="inv-summary-line"><span>CGST + SGST</span><span>₹${b.gstBreakdown.cgst} + ₹${b.gstBreakdown.sgst}</span></div>
  ` : "";

  document.getElementById("thermalPaperContent").innerHTML = `
    <div style="text-align:center; padding-bottom:6px;">
      <div style="font-weight:900; font-size:15.5px;">${escapeHtml((shop.name || "").toUpperCase())}</div>
      ${gstHeaderHtml}
      <div style="font-size:10px; color:#475569;">${b.isGst ? 'TAX INVOICE' : 'CASH MEMO'} • ${escapeHtml(b.billNo || '#001')} • ${escapeHtml(b.time || '')}</div>
      <div style="font-size:10.5px; color:#334155; margin-top:2px;">To: ${escapeHtml(b.customerName || 'Walk-in Customer')} (${escapeHtml(b.mode || 'CASH')})</div>
      ${b.isGst && b.buyerGstin ? `<div style="font-size:10px; font-weight:800; color:#1e40af; margin-top:1px;">Buyer GSTIN: ${escapeHtml(b.buyerGstin)}</div>` : ''}
    </div>
    <div class="inv-table-head"><div>Item</div><div style="text-align:center;">Qty</div><div style="text-align:right;">Rate</div><div style="text-align:right;">Total</div></div>
    ${rows}
    <div style="margin-top:6px; padding-top:5px; border-top:1.5px dashed #0f172a;">
      <div class="inv-summary-line"><span>Items: ${b.items.length}</span><span>Subtotal: ₹${sub}</span></div>
      ${chargesHtml}
      ${roundLineHtml}
      ${b.pointsRedeemed > 0 ? `<div class="inv-summary-line" style="color:#d97706; font-weight:700;"><span>🎁 Pts Redeemed</span><span>- ₹${b.pointsRedeemed}</span></div>` : ''}
      ${gstSplitHtml}
      <div class="inv-summary-line" style="font-size:15.5px; font-weight:900; margin-top:4px; padding-top:4px; border-top:1.5px solid #0f172a;"><span>GRAND TOTAL</span><span>₹${b.total}</span></div>
      ${b.customerPhone && shop.loyaltyEnabled ? `<div style="margin-top:5px; padding:4px 6px; background:#fffbeb; border-radius:6px; font-size:10.5px; font-weight:800; color:#92400e; text-align:center;">🎁 Earned: +${b.pointsEarned || 0} Pts | Balance: ${b.pointsBalance || 0} Pts</div>` : ''}
    </div>
  `;
  openModal("billReceiptModal");
}

function formatBillWhatsAppDateTime(billObj) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (billObj && billObj.createdAt) {
    const d = new Date(billObj.createdAt);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, "0");
      const mon = months[d.getMonth()];
      const yyyy = d.getFullYear();
      let hh = d.getHours();
      const ampm = hh >= 12 ? "PM" : "AM";
      hh = hh % 12 || 12;
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${dd} ${mon} ${yyyy} | ${hh}:${mm} ${ampm}`;
    }
  }
  const raw = String((billObj && billObj.time) || "").trim();
  const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{2})\s+(.+)$/);
  if (m) {
    const monIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    return `${m[1]} ${months[monIdx]} 20${m[3]} | ${m[4].toUpperCase()}`;
  }
  return raw || formatDateDDMMYYYY(getTodayKey());
}

function buildBillTextSummary(billObj) {
  const shop = getShop();
  const sep = "----------------------------------------";
  const dateLine = formatBillWhatsAppDateTime(billObj);
  const items = Array.isArray(billObj.items) ? billObj.items : [];
  const itemLines = items.map((i, idx) => {
    const unit = i.unit || "Pcs";
    const rate = Math.abs(Number(i.sell) || 0);
    const lineAmt = Math.abs(round2Money((Number(i.sell) || 0) * (Number(i.qty) || 0)));
    const prefix = i.isExchange ? "↩ " : "";
    const sign = i.isExchange ? "-₹" : "₹";
    const hsnPart = (billObj.isGst && i.hsn) ? ` [HSN ${i.hsn}]` : "";
    return `  ${idx + 1}. ${prefix}${i.name}${hsnPart} ${i.qty} ${unit} × ₹${rate}/${unit} = ${sign}${lineAmt}`;
  }).join("\n");

  const parts = [
    `🏪 *${shop.name} - Invoice ${billObj.billNo || ""}*`,
    `📅 ${dateLine}`,
    ...(billObj.isGst && billObj.buyerGstin ? [`🧾 Buyer GSTIN: ${billObj.buyerGstin}`] : []),
    sep,
    `*Items (${items.length}):*`,
    itemLines,
    sep
  ];

  const appliedCharges = Array.isArray(billObj.appliedCharges) ? billObj.appliedCharges : [];
  const disc = round2Money(billObj.discount || 0);
  const ptsRed = round2Money(billObj.pointsRedeemed || 0);
  let totalSaved = 0;
  if (disc > 0.005) totalSaved = round2Money(totalSaved + disc);
  if (ptsRed > 0.005) totalSaved = round2Money(totalSaved + ptsRed);

  const extraLines = [];
  appliedCharges.forEach(ch => {
    if (ch.delta < -0.005) {
      totalSaved = round2Money(totalSaved + Math.abs(ch.delta));
    } else if (ch.delta > 0.005) {
      extraLines.push(`➕ ${ch.label || ch.name}: +₹${ch.delta}`);
    }
  });
  if (disc < -0.005) {
    extraLines.push(`➕ Round Off: +₹${Math.abs(disc)}`);
  }
  if (totalSaved > 0.005) {
    extraLines.push(`🎉 *Total Discount Saved:* ₹${totalSaved}`);
  }
  if (extraLines.length) {
    parts.push(extraLines.join("\n"));
    parts.push(sep);
  }

  const modeLabel = billObj.mode === "UDHAAR" ? "CREDIT" : (billObj.mode || "CASH");
  parts.push(`*Total Bill:* ₹${billObj.total} (${modeLabel})`);

  if (billObj.customerPhone && shop.loyaltyEnabled) {
    parts.push(`🎁 Points Balance: ${billObj.pointsBalance || 0} Pts`);
  }
  if (hasValidStoreUpi() && billObj.mode === "UDHAAR") {
    parts.push(`💳 UPI Pay: ${(shop.upiId || "").trim()}`);
  }

  parts.push(`🙏 Thank you for shopping`);

  if (shop.onlineOrdersEnabled) {
    parts.push(sep);
    parts.push(`🛍️ *Want to order online from home?*\nVisit our online store anytime:\n${getPublicStoreUrl()}`);
  }

  return parts.join("\n");
}

function shareLastBillOnWhatsApp() {
  if (!lastCreatedBill) return;
  const ph = (document.getElementById("walkinSharePhone")?.value || "").replace(/\D/g, "");
  if (ph.length === 10) {
    autoUpsertCustomer(ph, "", lastCreatedBill.total, lastCreatedBill.items);
    saveState();
  }
  const msg = buildBillTextSummary(lastCreatedBill);
  safeOpenExternal(`https://wa.me/${ph.length >= 10 ? "91" + ph : ""}?text=${encodeURIComponent(msg)}`);
}

function wrapCanvasTextLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let curr = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = curr + " " + words[i];
    if (ctx.measureText(test).width <= maxWidth) {
      curr = test;
    } else {
      lines.push(curr);
      curr = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  if (lines.length < maxLines) lines.push(curr);
  if (lines.length === maxLines && words.length > 1) {
    let last = lines[maxLines - 1];
    while (last.length > 3 && ctx.measureText(last + "…").width > maxWidth) {
      last = last.slice(0, -1);
    }
    if (ctx.measureText(lines[maxLines - 1]).width > maxWidth) {
      lines[maxLines - 1] = last + "…";
    }
  }
  return lines;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// 100% Offline ISO/IEC 18004 QR Code Generator (Versions 1-12, ECC M & H, Byte Mode, Zero External API!)
const DS_QR_ENGINE = (() => {
  const TABLE_M = {
    1:[26,10,1,16,0,0], 2:[44,16,1,28,0,0], 3:[70,26,1,44,0,0], 4:[100,18,2,32,0,0],
    5:[134,24,2,43,0,0], 6:[172,16,4,27,0,0], 7:[196,18,4,31,0,0], 8:[242,22,2,38,2,39],
    9:[292,22,3,36,2,37], 10:[346,26,4,43,1,44], 11:[404,30,1,50,4,51], 12:[466,22,6,36,2,37]
  };
  const TABLE_H = {
    1:[26,17,1,9,0,0], 2:[44,28,1,16,0,0], 3:[70,22,2,13,0,0], 4:[100,16,4,9,0,0],
    5:[134,22,2,11,2,12], 6:[172,28,4,15,0,0], 7:[196,26,4,13,1,14], 8:[242,26,4,14,2,15],
    9:[292,24,4,12,4,13], 10:[346,28,6,15,2,16], 11:[404,24,3,12,8,13], 12:[466,28,7,14,4,15]
  };
  const ALIGN = {
    1:[], 2:[6,18], 3:[6,22], 4:[6,26], 5:[6,30], 6:[6,34],
    7:[6,22,38], 8:[6,24,42], 9:[6,26,46], 10:[6,28,50], 11:[6,30,54], 12:[6,32,58]
  };
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

  function rsGenPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const root = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], root);
      }
      poly = next;
    }
    return poly;
  }

  function rsRem(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const rem = new Array(ecLen).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.shift();
      rem.push(0);
      for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
    return rem;
  }

  function bchFormat(eccBits, mask) {
    const data = (eccBits << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >> 9) & 1) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function bchVersion(ver) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ (((rem >> 11) & 1) * 0x1f25);
    return (ver << 12) | rem;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(str));
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function encodeMatrix(text, level = "H") {
    const raw = utf8Bytes(String(text || ""));
    const useH = level === "H";
    const table = useH ? TABLE_H : TABLE_M;
    const eccBits = useH ? 2 : 0; // M=00, H=10 per ISO/IEC 18004

    let ver = 0;
    for (let v = 1; v <= 12; v++) {
      const t = table[v];
      const totalData = t[2] * t[3] + t[4] * t[5];
      const ccBits = v <= 9 ? 8 : 16;
      const cap = Math.floor((totalData * 8 - 4 - ccBits) / 8);
      if (raw.length <= cap) { ver = v; break; }
    }
    if (!ver) return null;

    const [, ecLen, b1, d1, b2, d2] = table[ver];
    const totalData = b1 * d1 + b2 * d2;
    const ccBits = ver <= 9 ? 8 : 16;

    const bits = [];
    const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(4, 4);
    pushBits(raw.length, ccBits);
    for (let i = 0; i < raw.length; i++) pushBits(raw[i], 8);
    pushBits(0, Math.min(4, totalData * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let vb = 0;
      for (let j = 0; j < 8; j++) vb = (vb << 1) | bits[i + j];
      dataCw.push(vb);
    }
    const pad = [0xec, 0x11];
    let pi = 0;
    while (dataCw.length < totalData) { dataCw.push(pad[pi]); pi ^= 1; }

    const blocks = [], ecBlocks = [];
    let off = 0;
    for (let i = 0; i < b1; i++) { const blk = dataCw.slice(off, off + d1); off += d1; blocks.push(blk); ecBlocks.push(rsRem(blk, ecLen)); }
    for (let i = 0; i < b2; i++) { const blk = dataCw.slice(off, off + d2); off += d2; blocks.push(blk); ecBlocks.push(rsRem(blk, ecLen)); }

    const finalCw = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) for (let b = 0; b < blocks.length; b++) if (i < blocks[b].length) finalCw.push(blocks[b][i]);
    for (let i = 0; i < ecLen; i++) for (let b = 0; b < ecBlocks.length; b++) finalCw.push(ecBlocks[b][i]);

    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const setFunc = (r, c, v) => { if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = v ? 1 : 0; isFunc[r][c] = 1; } };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r0 + dr, c0 + dc, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    const pos = ALIGN[ver];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const r0 = pos[i], c0 = pos[j];
        if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) { setFunc(6, i, i % 2 === 0); setFunc(i, 6, i % 2 === 0); }
    for (let i = 0; i < 9; i++) if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
    for (let i = 0; i < 8; i++) { setFunc(8, size - 1 - i, 0); setFunc(size - 1 - i, 8, 0); }
    setFunc(size - 8, 8, 1);

    if (ver >= 7) {
      const vb = bchVersion(ver);
      for (let i = 0; i < 18; i++) {
        const bit = (vb >> i) & 1;
        const a = Math.floor(i / 3), b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    let bitIdx = 0, up = true;
    const totalBits = finalCw.length * 8;
    for (let c = size - 1; c > 0; c -= 2) {
      if (c === 6) c -= 1;
      for (let k = 0; k < size; k++) {
        const r = up ? (size - 1 - k) : k;
        for (let dc = 0; dc >= -1; dc--) {
          const cc = c + dc;
          if (!isFunc[r][cc]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (finalCw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mat[r][cc] = bit;
          }
        }
      }
      up = !up;
    }

    const maskBit = (m, r, c) => {
      if (m === 0) return (r + c) % 2 === 0;
      if (m === 1) return r % 2 === 0;
      if (m === 2) return c % 3 === 0;
      if (m === 3) return (r + c) % 3 === 0;
      if (m === 4) return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      if (m === 5) return ((r * c) % 2 + (r * c) % 3) === 0;
      if (m === 6) return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    };

    const applyFmt = (g, m) => {
      const fb = bchFormat(eccBits, m);
      for (let i = 0; i < 6; i++) g[i][8] = (fb >> i) & 1;
      g[7][8] = (fb >> 6) & 1;
      g[8][8] = (fb >> 7) & 1;
      g[8][7] = (fb >> 8) & 1;
      for (let i = 9; i < 15; i++) g[8][14 - i] = (fb >> i) & 1;
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (fb >> i) & 1;
      for (let i = 8; i < 15; i++) g[size - 15 + i][8] = (fb >> i) & 1;
      g[size - 8][8] = 1;
    };

    const penalty = (g) => {
      let sc = 0, dark = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        dark += g[r][0];
        for (let c = 1; c < size; c++) {
          dark += g[r][c];
          if (g[r][c] === g[r][c - 1]) run++;
          else { if (run >= 5) sc += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) sc += 3 + (run - 5);
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === g[r - 1][c]) run++;
          else { if (run >= 5) sc += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) sc += 3 + (run - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const s = g[r][c] + g[r][c + 1] + g[r + 1][c] + g[r + 1][c + 1];
          if (s === 0 || s === 4) sc += 3;
        }
      }
      sc += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
      return sc;
    };

    let best = null, bestPen = 1e9;
    for (let m = 0; m < 8; m++) {
      const g = Array.from({ length: size }, (_, r) => {
        const row = new Uint8Array(size);
        for (let c = 0; c < size; c++) row[c] = mat[r][c] ^ (!isFunc[r][c] && maskBit(m, r, c) ? 1 : 0);
        return row;
      });
      applyFmt(g, m);
      const p = penalty(g);
      if (p < bestPen) { bestPen = p; best = g; }
    }
    return best;
  }

  return { encodeMatrix };
})();

function generateOfflineQrCanvas(text, sizePx = 260, eccLevel = "H", marginModules = 2) {
  try {
    const grid = DS_QR_ENGINE.encodeMatrix(text, eccLevel);
    if (!grid) return null;
    const n = grid.length;
    const totalMods = n + marginModules * 2;
    const scale = Math.max(2, Math.floor(sizePx / totalMods));
    const dim = totalMods * scale;
    const canvas = document.createElement("canvas");
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = "#000000";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c]) {
          ctx.fillRect((c + marginModules) * scale, (r + marginModules) * scale, scale, scale);
        }
      }
    }
    return canvas;
  } catch (e) {
    return null;
  }
}

function generateOfflineQrDataUrl(text, sizePx = 220, eccLevel = "M", marginModules = 3) {
  const c = generateOfflineQrCanvas(text, sizePx, eccLevel, marginModules);
  return c ? c.toDataURL("image/png") : "";
}

async function fetchCorsSafeQrImage(upiId, shopName, amount) {
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName || "Store")}&am=${encodeURIComponent(String(amount))}&cu=INR`;
  // 100% offline instant ECC-H QR canvas (30% error correction keeps QR scannable with centered Store Logo!)
  return generateOfflineQrCanvas(upiUri, 260, "H", 2);
}

async function renderBillToPngBlob(billObj, forceIncludeQr = null) {
  const shop = getShop();
  const W = 760;
  const padX = 34;
  const innerL = padX;
  const innerR = W - padX;
  const innerW = innerR - innerL;

  const fontSans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontMono = '"Courier New", ui-monospace, Menlo, monospace';

  // Column positions inside pure white edge-to-edge layout
  const colNameW = 310;
  const colQtyX = innerL + colNameW + 58;
  const colRateX = innerL + colNameW + 190;
  const colTotX = innerR;

  const upi = (shop.upiId || "").trim();
  const useQr = forceIncludeQr !== null
    ? !!(forceIncludeQr && hasValidStoreUpi() && Number(billObj.total) > 0)
    : shouldShowQrOnBill(billObj);

  const [logoImg, qrImg] = await Promise.all([
    shop.logo ? loadImageElementFromUrl(shop.logo) : Promise.resolve(null),
    useQr ? fetchCorsSafeQrImage(upi, shop.name, billObj.total) : Promise.resolve(null)
  ]);

  // Draw on a generous scratch canvas first, then crop to exact finalY + bottom padding (guarantees ZERO bottom cut-off!)
  const scratch = document.createElement("canvas");
  const estItemsH = Math.max(1, (billObj.items || []).length) * 80;
  scratch.width = W;
  scratch.height = Math.max(1400, 920 + estItemsH);
  const ctx = scratch.getContext("2d");

  // Pure White Edge-to-Edge Background (No grey outer card margin!)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, scratch.height);

  // 1. Top Soft Emerald-Tinted Header Band (Reference-inspired crisp band)
  const topAccentH = 8;
  const bandH = 62;
  const topGrad = ctx.createLinearGradient(0, 0, W, 0);
  topGrad.addColorStop(0, "#064e3b");
  topGrad.addColorStop(1, "#059669");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, topAccentH);

  ctx.fillStyle = "#eef6f2";
  ctx.fillRect(0, topAccentH, W, bandH);
  ctx.strokeStyle = "#d1e7dd";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, topAccentH + bandH);
  ctx.lineTo(W, topAccentH + bandH);
  ctx.stroke();

  const headerTitle = `${billObj.isGst ? "TAX INVOICE" : "INVOICE"}  :  ${billObj.billNo || "#001"}`;
  ctx.fillStyle = "#064e3b";
  ctx.font = `900 24px ${fontSans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(headerTitle, W / 2, topAccentH + bandH / 2 + 1);

  // 2. Smart 2-Column Header (Left: Store Identity + Customer/Date Meta | Right: Branded Center-Logo QR OR Minimal PAID ✓ Badge)
  const headerTopY = topAccentH + bandH + 26;
  const rightColW = 192;
  const leftColW = innerW - rightColW - 22;

  // --- Left Column ---
  let ly = headerTopY;
  const logoSize = 56;
  if (logoImg) {
    ctx.save();
    drawRoundedRectPath(ctx, innerL, ly, logoSize, logoSize, 14);
    ctx.clip();
    ctx.drawImage(logoImg, innerL, ly, logoSize, logoSize);
    ctx.restore();
    drawRoundedRectPath(ctx, innerL, ly, logoSize, logoSize, 14);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawRoundedRectPath(ctx, innerL, ly, logoSize, logoSize, 14);
    ctx.fillStyle = "#059669";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 23px ${fontSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getStoreMonogram(shop.name), innerL + logoSize / 2, ly + logoSize / 2 + 1);
  }

  // Store Name + Phone/City right next to Logo
  const brandTxtX = innerL + logoSize + 15;
  const brandTxtMaxW = leftColW - logoSize - 15;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#0f172a";
  ctx.font = `900 26px ${fontSans}`;
  const shopNameLines = wrapCanvasTextLines(ctx, (shop.name || "DUKAANSATHI").toUpperCase(), brandTxtMaxW, 2);
  shopNameLines.forEach((ln, idx) => {
    ctx.fillText(ln, brandTxtX, ly + 25 + idx * 29);
  });

  const subParts = [];
  if (shop.city) subParts.push(shop.city);
  if (OWNER_PHONE) subParts.push(`Ph: ${OWNER_PHONE}`);
  let brandBottomY = ly + Math.max(logoSize, shopNameLines.length * 29 + 4);
  if (subParts.length) {
    ctx.fillStyle = "#475569";
    ctx.font = `700 16px ${fontSans}`;
    const subY = ly + 25 + (shopNameLines.length - 1) * 29 + 24;
    ctx.fillText(subParts.join(" • "), brandTxtX, subY);
    brandBottomY = Math.max(brandBottomY, subY + 6);
  }

  ly = brandBottomY + 18;

  // Compact Invoice Metadata lines on Left
  if (billObj.isGst) {
    ctx.fillStyle = "#1e40af";
    ctx.font = `800 16px ${fontMono}`;
    ctx.fillText(`GSTIN: ${shop.gstin || "UNREGISTERED"}`, innerL, ly);
    ly += 24;
  }

  ctx.fillStyle = "#334155";
  ctx.font = `700 16.5px ${fontSans}`;
  ctx.fillText(`Date: ${billObj.time || ""}`, innerL, ly);
  ly += 25;

  const custLabel = `Customer: ${billObj.customerName || "Walk-in Customer"}`;
  const custLines = wrapCanvasTextLines(ctx, custLabel, leftColW, 2);
  ctx.fillStyle = "#0f172a";
  ctx.font = `800 17px ${fontSans}`;
  custLines.forEach((ln, idx) => {
    ctx.fillText(ln, innerL, ly + idx * 22);
  });
  ly += custLines.length * 22 + 4;
  if (billObj.isGst && billObj.buyerGstin) {
    ctx.fillStyle = "#1e40af";
    ctx.font = `800 15px ${fontMono}`;
    ctx.fillText(`Buyer GSTIN: ${billObj.buyerGstin}`, innerL, ly);
    ly += 22;
  }

  // --- Right Column (Center-Logo Branded UPI QR  OR  Sleek PAID ✓ / PENDING Badge) ---
  const rightCenterX = innerR - rightColW / 2;
  let ry = headerTopY;

  if (qrImg) {
    const qrSize = 148;
    const qrX = Math.round(rightCenterX - qrSize / 2);
    const qrY = ry;

    // Subtle crisp frame around QR
    drawRoundedRectPath(ctx, qrX - 7, qrY - 7, qrSize + 14, qrSize + 14, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

    // Branded Circular Store Logo / Monogram in exact center of QR (100% scannable thanks to ecc=H!)
    const badgeR = 19;
    const cx = qrX + qrSize / 2;
    const cy = qrY + qrSize / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR + 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, cx - badgeR, cy - badgeR, badgeR * 2, badgeR * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = "#059669";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 13.5px ${fontSans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(getStoreMonogram(shop.name), cx, cy + 0.5);
    }

    // Clean caption under QR — NO raw UPI ID shown!
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#064e3b";
    ctx.font = `900 13.5px ${fontSans}`;
    const qrCaption = billObj.mode === "UDHAAR" ? `SCAN TO PAY ₹${billObj.total}` : "SCAN TO PAY";
    ctx.fillText(qrCaption, rightCenterX, qrY + qrSize + 24);
    ctx.fillStyle = "#64748b";
    ctx.font = `700 11.5px ${fontSans}`;
    ctx.fillText("GPay • PhonePe • Paytm", rightCenterX, qrY + qrSize + 41);

    ry = qrY + qrSize + 48;
  } else {
    // Minimal Balanced Stamp when QR is OFF or not applicable for this mode
    const isUdhaar = (billObj.mode || "").toUpperCase() === "UDHAAR";
    const stampW = 152;
    const stampH = 88;
    const sx = Math.round(rightCenterX - stampW / 2);
    const sy = ry + 16;

    drawRoundedRectPath(ctx, sx, sy, stampW, stampH, 16);
    ctx.fillStyle = isUdhaar ? "#fff1f2" : "#ecfdf5";
    ctx.fill();
    ctx.strokeStyle = isUdhaar ? "#fda4af" : "#6ee7b7";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isUdhaar ? "#be123c" : "#059669";
    ctx.font = `900 22px ${fontSans}`;
    ctx.fillText(isUdhaar ? "UDHAAR" : "PAID ✓", rightCenterX, sy + 34);

    ctx.fillStyle = isUdhaar ? "#9f1239" : "#065f46";
    ctx.font = `800 13px ${fontSans}`;
    ctx.fillText(isUdhaar ? "PAYMENT DUE" : `BY ${billObj.mode || "CASH"}`, rightCenterX, sy + 64);

    ry = sy + stampH + 14;
  }

  let y = Math.max(ly, ry) + 18;

  // 3. Clean Tinted Table Header Band
  const thH = 42;
  drawRoundedRectPath(ctx, innerL, y, innerW, thH, 10);
  ctx.fillStyle = "#f1f5f9";
  ctx.fill();

  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0f172a";
  ctx.font = `900 16px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText("ITEM", innerL + 12, y + thH / 2 + 1);
  ctx.textAlign = "center";
  ctx.fillText("QTY", colQtyX, y + thH / 2 + 1);
  ctx.textAlign = "right";
  ctx.fillText("RATE", colRateX, y + thH / 2 + 1);
  ctx.fillText("TOTAL", colTotX - 12, y + thH / 2 + 1);

  y += thH + 8;
  ctx.textBaseline = "alphabetic";

  // 4. Item Rows (Actual Item Rates Untouched & Crisp!)
  ctx.font = `700 19.5px ${fontSans}`;
  const measuredItems = (billObj.items || []).map(it => {
    const hsnTag = (billObj.isGst && it.hsn) ? ` [HSN ${it.hsn}]` : "";
    const label = (it.isExchange ? "↩ " : "") + (it.name || "Item") + hsnTag;
    const wrapped = wrapCanvasTextLines(ctx, label, colNameW - 10, 2);
    const rowH = wrapped.length > 1 ? 64 : 44;
    return { it, wrapped, rowH };
  });

  measuredItems.forEach((row, idx) => {
    const it = row.it;
    const lineTot = Math.abs(round2Money(it.sell * it.qty));
    const lineY = y + 25;

    ctx.textAlign = "left";
    ctx.fillStyle = it.isExchange ? "#be123c" : "#0f172a";
    ctx.font = `700 19.5px ${fontSans}`;
    row.wrapped.forEach((ln, li) => {
      ctx.fillText(ln, innerL + 10, lineY + li * 24);
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#334155";
    ctx.font = `700 18.5px ${fontSans}`;
    ctx.fillText(String(it.qty), colQtyX, lineY);

    ctx.textAlign = "right";
    const uShort = it.unit === "Kg" ? "/Kg" : "/Pc";
    ctx.fillText(`₹${Math.abs(it.sell)}${uShort}`, colRateX, lineY);

    ctx.fillStyle = it.isExchange ? "#be123c" : "#0f172a";
    ctx.font = `800 19.5px ${fontSans}`;
    ctx.fillText(`${it.isExchange ? "-₹" : "₹"}${lineTot}`, colTotX - 10, lineY);

    y += row.rowH;
    if (idx < measuredItems.length - 1) {
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(innerL + 6, y - 3);
      ctx.lineTo(innerR - 6, y - 3);
      ctx.stroke();
    }
  });

  // Clean divider before summary
  y += 10;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(innerL, y);
  ctx.lineTo(innerR, y);
  ctx.stroke();
  y += 28;

  // 5. Summary Lines (Subtotal + ONLY Applied Custom Charges + Round Off + GST)
  const sub = billObj.subtotal !== undefined ? billObj.subtotal : (billObj.origTotal || billObj.total);
  const disc = round2Money(billObj.discount || 0);
  const appliedCharges = Array.isArray(billObj.appliedCharges) ? billObj.appliedCharges : [];
  const summaryRows = [{ label: `Items (${billObj.items.length}) • Subtotal`, value: `₹${sub}`, color: "#334155", bold: false }];

  appliedCharges.forEach(ch => {
    const isPos = ch.delta >= 0;
    summaryRows.push({
      label: ch.label || ch.name,
      value: isPos ? `+ ₹${ch.delta}` : `- ₹${Math.abs(ch.delta)}`,
      color: isPos ? "#1d4ed8" : "#059669",
      bold: true
    });
  });
  if (Math.abs(disc) >= 0.01) {
    summaryRows.push({
      label: disc > 0 ? "Round Off / Discount" : "Round Off",
      value: disc > 0 ? `- ₹${disc}` : `+ ₹${Math.abs(disc)}`,
      color: disc > 0 ? "#059669" : "#1d4ed8",
      bold: true
    });
  }
  if ((billObj.pointsRedeemed || 0) > 0) {
    summaryRows.push({ label: "Points Redeemed", value: `- ₹${billObj.pointsRedeemed}`, color: "#b45309", bold: true });
  }
  if (billObj.isGst && billObj.gstBreakdown) {
    summaryRows.push({ label: "Taxable Value", value: `₹${billObj.gstBreakdown.taxable}`, color: "#475569", bold: false });
    summaryRows.push({ label: "CGST + SGST", value: `₹${billObj.gstBreakdown.cgst} + ₹${billObj.gstBreakdown.sgst}`, color: "#475569", bold: false });
  }

  summaryRows.forEach(sr => {
    ctx.fillStyle = sr.color;
    ctx.font = `${sr.bold ? "800" : "700"} 19px ${fontSans}`;
    ctx.textAlign = "left";
    ctx.fillText(sr.label, innerL + 6, y);
    ctx.textAlign = "right";
    ctx.fillText(sr.value, innerR - 6, y);
    y += 32;
  });

  // 6. Prominent Grand Total Emerald Pill Box
  y += 6;
  drawRoundedRectPath(ctx, innerL, y, innerW, 64, 15);
  ctx.fillStyle = "#ecfdf5";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#10b981";
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.fillStyle = "#064e3b";
  ctx.font = `900 23px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText("GRAND TOTAL", innerL + 18, y + 33);
  ctx.textAlign = "right";
  ctx.font = `900 31px ${fontSans}`;
  ctx.fillText(`₹ ${billObj.total}`, innerR - 18, y + 33);
  y += 80;

  // 7. Payment Status Pill Row (Reference-inspired)
  const isUdhaarBill = (billObj.mode || "").toUpperCase() === "UDHAAR";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = `700 17.5px ${fontSans}`;
  ctx.fillText("Payment Status", innerL + 6, y + 15);

  const stText = isUdhaarBill ? "PENDING • UDHAAR" : `PAID • ${billObj.mode || "CASH"}`;
  ctx.font = `900 14.5px ${fontSans}`;
  const stPillW = Math.max(132, Math.round(ctx.measureText(stText).width + 30));
  const stPillH = 32;
  const stPillX = innerR - stPillW - 4;

  drawRoundedRectPath(ctx, stPillX, y - 1, stPillW, stPillH, 99);
  ctx.fillStyle = isUdhaarBill ? "#ffe4e6" : "#dcfce7";
  ctx.fill();
  ctx.fillStyle = isUdhaarBill ? "#9f1239" : "#065f46";
  ctx.textAlign = "center";
  ctx.fillText(stText, stPillX + stPillW / 2, y + 15);
  y += 46;

  // Optional Loyalty Strip
  if (billObj.customerPhone && shop.loyaltyEnabled) {
    drawRoundedRectPath(ctx, innerL, y, innerW, 38, 10);
    ctx.fillStyle = "#fffbeb";
    ctx.fill();
    ctx.fillStyle = "#92400e";
    ctx.font = `800 16px ${fontSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`Points Earned: +${billObj.pointsEarned || 0} Pts  |  Balance: ${billObj.pointsBalance || 0} Pts`, W / 2, y + 19);
    y += 50;
  }

  // 8. Clean Footer with Generous Bottom Breathing Room (Zero Cut-Off!)
  y += 8;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(innerL, y);
  ctx.lineTo(innerR, y);
  ctx.stroke();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = "#334155";
  ctx.font = `700 17px ${fontSans}`;
  ctx.fillText("Thank you for shopping with us!", W / 2, y + 32);
  ctx.fillStyle = "#94a3b8";
  ctx.font = `700 13.5px ${fontSans}`;
  ctx.fillText("Generated via DukaanSathi", W / 2, y + 56);

  const finalH = Math.min(scratch.height, Math.ceil(y + 84));

  // Blit exact pure-white edge-to-edge height onto target canvas
  const targetCanvas = document.getElementById("billImageCanvas") || document.createElement("canvas");
  targetCanvas.width = W;
  targetCanvas.height = finalH;
  const tCtx = targetCanvas.getContext("2d");
  tCtx.fillStyle = "#ffffff";
  tCtx.fillRect(0, 0, W, finalH);
  tCtx.drawImage(scratch, 0, 0, W, finalH, 0, 0, W, finalH);

  return await new Promise((resolve) => {
    targetCanvas.toBlob((blob) => resolve(blob), "image/png", 0.96);
  });
}

function getBillPngFileName(billObj) {
  const shopSlug = (getShop().name || "DukaanSathi").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "Bill";
  const numSlug = (billObj.billNo || "001").replace(/[^a-zA-Z0-9-]+/g, "");
  return `${shopSlug}_Bill_${numSlug}.png`;
}

function triggerPngDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function setBillShareBusyState(busy) {
  isGeneratingBillImage = !!busy;
  const shareBtn = document.getElementById("shareBillImageBtn");
  const dlBtn = document.getElementById("downloadBillImageBtn");
  if (shareBtn) shareBtn.classList.toggle("is-busy", !!busy);
  if (dlBtn) dlBtn.classList.toggle("is-busy", !!busy);
}

async function shareLastBillAsImage() {
  if (!lastCreatedBill || isGeneratingBillImage) return;
  tapHaptic();
  playUiTick();

  const ph = (document.getElementById("walkinSharePhone")?.value || "").replace(/\D/g, "");
  if (ph.length === 10) {
    autoUpsertCustomer(ph, "", lastCreatedBill.total, lastCreatedBill.items);
    saveState();
  }

  setBillShareBusyState(true);
  showReceiptShareStatus("Generating HD Bill Image...", "info", 0);

  try {
    const blob = await renderBillToPngBlob(lastCreatedBill);
    if (!blob) {
      showReceiptShareStatus("Image nahi ban paayi — WhatsApp Text use karein", "error");
      return;
    }

    const fileName = getBillPngFileName(lastCreatedBill);
    const file = new File([blob], fileName, { type: "image/png" });
    const shop = getShop();
    const shareTitle = `${shop.name} - Bill ${lastCreatedBill.billNo || ""}`;
    const shareCaption = `${shop.name} • Bill ${lastCreatedBill.billNo || ""} • Total ₹${lastCreatedBill.total} (${lastCreatedBill.mode})`;

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: shareTitle, text: shareCaption });
        playSuccessChord();
        showReceiptShareStatus("HD Bill Image shared!", "ok");
        return;
      } catch (err) {
        if (err && err.name === "AbortError") {
          showReceiptShareStatus("", "ok", 0);
          return;
        }
      }
    }

    triggerPngDownload(blob, fileName);
    playSuccessChord();
    showReceiptShareStatus("HD Bill Image saved! Attach and send on WhatsApp.", "info", 4500);
  } finally {
    setBillShareBusyState(false);
  }
}

async function downloadLastBillImage() {
  if (!lastCreatedBill || isGeneratingBillImage) return;
  tapHaptic();
  playUiTick();

  setBillShareBusyState(true);
  showReceiptShareStatus("Saving HD Bill Image...", "info", 0);

  try {
    const blob = await renderBillToPngBlob(lastCreatedBill);
    if (!blob) {
      showReceiptShareStatus("Image save nahi ho paayi", "error");
      return;
    }
    triggerPngDownload(blob, getBillPngFileName(lastCreatedBill));
    playSuccessChord();
    showReceiptShareStatus("HD Bill Image (PNG) saved to device!", "ok");
  } finally {
    setBillShareBusyState(false);
  }
}

function buildSampleBillObject(mode = "CASH") {
  const shop = getShop();
  const prods = (shop.products || []).slice(0, 3);
  const sampleItems = prods.length > 0
    ? prods.map((p, idx) => ({
        name: p.name,
        qty: idx === 1 ? 2 : 1,
        sell: Number(p.sell) || 50,
        isExchange: false,
        gstRate: p.gstRate !== undefined ? p.gstRate : (shop.defaultGstRate || 5)
      }))
    : [
        { name: "Chini (1 Kg)", qty: 1, sell: 45, isExchange: false, gstRate: 5 },
        { name: "Hing Masala", qty: 2, sell: 25, isExchange: false, gstRate: 5 },
        { name: "Chai Patti", qty: 1, sell: 125, isExchange: false, gstRate: 5 }
      ];

  const subtotal = round2Money(sampleItems.reduce((s, i) => s + i.sell * i.qty, 0));
  const appliedCharges = [];
  let running = subtotal;
  const firstCharge = (shop.customBillCharges || [])[0];
  if (firstCharge) {
    if (firstCharge.op === "ADD_RS") {
      running = round2Money(running + 20);
      appliedCharges.push({ label: firstCharge.name, delta: 20 });
    } else if (firstCharge.op === "SUB_PCT") {
      const d = -round2Money(subtotal * 0.05);
      running = round2Money(running + d);
      appliedCharges.push({ label: `${firstCharge.name} (-5%)`, delta: d });
    }
  }

  const total = Math.max(1, Math.round(running));
  const discount = round2Money(running - total);
  const isGst = shop.billingTypeMode === "ONLY_GST";
  const gstBreakdown = isGst ? computeInclusiveGstSummary(sampleItems, discount, 0) : null;

  return {
    billNo: isGst ? "GST-001" : "#008",
    isGst,
    gstBreakdown,
    time: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    total,
    subtotal,
    appliedCharges,
    discount,
    mode,
    customerName: mode === "UDHAAR" ? "Ramesh Sharma" : "Walk-in Customer",
    customerPhone: "",
    pointsRedeemed: 0,
    pointsEarned: 0,
    pointsBalance: 0,
    items: sampleItems
  };
}

function openSampleBillPreviewModal() {
  tapHaptic();
  playUiTick();
  const rule = getBillQrRuleMode();
  const startMode = rule === "UDHAAR" ? "UDHAAR" : "CASH";
  openModal("sampleBillPreviewModal");
  renderSampleBillPreview(startMode);
}

async function renderSampleBillPreview(mode = "CASH") {
  samplePreviewActiveMode = mode;
  samplePreviewLastBlob = null;

  ["Cash", "Online", "Udhaar"].forEach(m => {
    const b = document.getElementById("sampleMode" + m + "Btn");
    if (b) b.classList.toggle("active", mode === m.toUpperCase());
  });
  syncLiquidGlidingTabs();

  const loader = document.getElementById("sampleBillPreviewLoader");
  const imgEl = document.getElementById("sampleBillPreviewImg");
  const noteEl = document.getElementById("sampleBillPreviewNote");
  if (loader) {
    loader.innerText = "Generating HD bill preview...";
    loader.style.display = "block";
  }
  if (imgEl) imgEl.style.display = "none";

  const sampleBill = buildSampleBillObject(mode);
  const blob = await renderBillToPngBlob(sampleBill);
  if (!blob) {
    if (loader) loader.innerText = "Preview nahi ban paaya.";
    return;
  }

  samplePreviewLastBlob = blob;
  if (samplePreviewObjectUrl) URL.revokeObjectURL(samplePreviewObjectUrl);
  samplePreviewObjectUrl = URL.createObjectURL(blob);

  if (imgEl) {
    imgEl.src = samplePreviewObjectUrl;
    imgEl.style.display = "block";
  }
  if (loader) loader.style.display = "none";

  if (noteEl) {
    const qrShown = shouldShowQrOnBill(sampleBill);
    if (qrShown) {
      noteEl.innerText = `✅ Is ${mode} bill par top-right mein Branded UPI QR dikh raha hai (UPI ID hidden).`;
    } else if (!hasValidStoreUpi() && getBillQrRuleMode() !== "OFF") {
      noteEl.innerText = `UPI ID set nahi hai — Profile Edit mein UPI daalte hi QR chalu ho jayega.`;
    } else {
      noteEl.innerText = `Rule "${getBillQrRuleMode()}" ke hisaab se ${mode} bill par clean ${mode === "UDHAAR" ? "UDHAAR" : "PAID ✓"} badge dikh raha hai.`;
    }
  }
}

async function downloadSampleBillPreview() {
  tapHaptic();
  playUiTick();
  let blob = samplePreviewLastBlob;
  if (!blob) {
    blob = await renderBillToPngBlob(buildSampleBillObject(samplePreviewActiveMode));
  }
  if (!blob) return;
  triggerPngDownload(blob, `Sample_${samplePreviewActiveMode}_Bill.png`);
  playSuccessChord();
}

function showUndoToast(b) {
  const bar = document.getElementById("undoBar");
  document.getElementById("undoText").innerText = `✅ ₹${b.total} ka bill bana`;
  bar.classList.add("show");
  clearTimeout(undoTimeout);
  undoTimeout = setTimeout(() => bar.classList.remove("show"), 5500);
}
function undoLastSale() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can undo a bill.");
    return;
  }
  if (!lastCreatedBill) return;
  reverseBillRecord(lastCreatedBill.id, "BILL_UNDO");
  document.getElementById("undoBar").classList.remove("show");
  document.getElementById("quickCashToast").classList.remove("show");
  closeModal("billReceiptModal");
  lastCreatedBill = null;
  playUndoTone();
}
function reverseBillRecord(id, reason = "BILL_DELETED") {
  const shop = getShop(), idx = shop.billsToday.findIndex(b => b.id === id);
  if (idx === -1) return;
  const b = shop.billsToday[idx];
  recordStoreAuditLog(reason, {
    billNo: b.billNo || "",
    isGst: !!b.isGst,
    mode: b.mode || "CASH",
    total: b.total || 0,
    customerName: b.customerName || "Walk-in",
    buyerGstin: b.buyerGstin || ""
  });
  shop.salesToday = Math.max(0, round2Money((shop.salesToday || 0) - (b.total || 0)));
  shop.profitToday = Math.max(0, Math.round((shop.profitToday || 0) - (b.profit || 0)));

  if (b.mode === "CASH") shop.cashToday = Math.max(0, round2Money((shop.cashToday || 0) - (b.total || 0)));
  else if (b.mode === "ONLINE") shop.onlineToday = Math.max(0, round2Money((shop.onlineToday || 0) - (b.total || 0)));
  else if (b.mode === "UDHAAR") {
    shop.udhaarToday = Math.max(0, round2Money((shop.udhaarToday || 0) - (b.total || 0)));
    if (b.customerId) {
      const c = shop.customers.find(x => x.id === b.customerId);
      if (c) {
        c.balance = Math.max(0, round2Money((c.balance || 0) - (b.total || 0)));
        if (Array.isArray(c.ledger)) c.ledger = c.ledger.filter(lg => lg.billId !== b.id);
      }
    }
  }

  // Restore customer spend, visits & loyalty points cleanly
  const custRef = (b.customerId && shop.customers.find(x => x.id === b.customerId))
    || (b.customerPhone && b.customerPhone.length === 10 && shop.customers.find(x => x.phone === b.customerPhone));
  if (custRef) {
    custRef.totalSpend = Math.max(0, Math.round((custRef.totalSpend || 0) - (b.total || 0)));
    custRef.visits = Math.max(0, (custRef.visits || 1) - 1);
    if ((b.pointsEarned || 0) > 0 || (b.pointsRedeemed || 0) > 0) {
      custRef.points = Math.max(0, (custRef.points || 0) - (b.pointsEarned || 0) + (b.pointsRedeemed || 0));
    }
  }

  // Restore product stock, soldCount & earned profit cleanly
  (b.items || []).forEach(it => {
    const p = shop.products.find(x => x.id === it.id);
    if (!p) return;
    p.stock = Math.max(0, Math.round((p.stock + (it.isExchange ? -it.qty : it.qty)) * 100) / 100);
    if (!it.isExchange) {
      p.soldCount = Math.max(0, Math.round(((p.soldCount || 0) - it.qty) * 100) / 100);
      if (it.buy > 0) {
        p.totalProfitEarned = Math.max(0, Math.round((p.totalProfitEarned || 0) - (it.sell - it.buy) * it.qty));
      }
    }
  });

  shop.billsToday.splice(idx, 1);
  saveState();
  renderAll();
}

function selectVaadaChip(btn, days) {
  playUiTick();
  selectedVaadaOffsetDays = days;
  document.querySelectorAll("#vaadaChipsRow .filter-pill, #vaadaChipsRow .sample-chip").forEach(c => c.classList.remove("active"));
  if (btn) btn.classList.add("active");
}

function renderUdhaarPickList() {
  const listEl = document.getElementById("udhaarPickList");
  if (!listEl) return;
  const qRaw = (document.getElementById("udhaarSearchInput")?.value || "").trim().toLowerCase();
  const qNorm = normalizeHindiVoice(qRaw);
  const custs = (getShop().customers || []).filter(c => {
    if (!qRaw) return true;
    return (c.name || "").toLowerCase().includes(qRaw)
      || (qNorm && (c.name || "").toLowerCase().includes(qNorm))
      || (c.phone || "").includes(qRaw);
  });

  if (!custs.length) {
    listEl.innerHTML = `<div class="parchi-empty" style="padding:14px 8px;">${t("empty_udhaar_cust", "No customers found. Enter a name above and tap + Add.")}</div>`;
    return;
  }

  listEl.innerHTML = custs.map(c => `
    <div class="list-card" style="cursor:pointer; padding:9px 11px;" onclick="closeModal('udhaarPickModal'); finalizeSale('UDHAAR', '${escapeHtml(c.id)}')">
      <div class="avatar-circle">${c.photo ? `<img src="${c.photo}" />` : (c.emoji || '🧑')}</div>
      <div class="card-info">
        <h4>${escapeHtml(c.name)}</h4>
        <p style="color:${c.balance > 0 ? 'var(--crimson)' : 'var(--emerald-deep)'};">${c.balance > 0 ? 'Due: ₹' + c.balance : 'Clear'}${c.phone && c.phone !== '9999999999' ? ' • ' + escapeHtml(c.phone) : ''}</p>
      </div>
      <span style="font-weight:800; font-size:12.5px; color:var(--crimson);">${t("mode_credit", "Credit")} →</span>
    </div>
  `).join("");
}

function openUdhaarCheckout() {
  if (!cart.length) return;
  if (getCurrentCartFinalTotal() <= 0) {
    playUndoTone();
    speak(t("warn_zero_bill", "This payment option is not available for a ₹0 bill."));
    return;
  }
  selectedVaadaOffsetDays = 1;
  const badge = document.getElementById("udhaarBillAmtBadge");
  if (badge) badge.innerText = "₹ " + getCurrentCartFinalTotal();
  const searchInp = document.getElementById("udhaarSearchInput");
  if (searchInp) searchInp.value = "";
  document.getElementById("quickUdhaarName").value = "";
  document.getElementById("quickUdhaarPhone").value = "";

  const chips = document.querySelectorAll("#vaadaChipsRow .filter-pill, #vaadaChipsRow .sample-chip");
  chips.forEach((btn, idx) => btn.classList.toggle("active", idx === 0));

  renderUdhaarPickList();
  openModal("udhaarPickModal");
}

function quickCreateAndUdhaar() {
  const nm = toHinglishText(document.getElementById("quickUdhaarName").value.trim());
  const phRaw = document.getElementById("quickUdhaarPhone").value.replace(/\D/g, "");
  const ph = phRaw.length >= 10 ? phRaw.slice(-10) : "";
  if (!nm) return;
  const newCust = { id: "c_" + Date.now(), name: nm, phone: ph, address: "", emoji: "🧑", photo: "", balance: 0, vaadaDate: "", points: 0, totalSpend: 0, visits: 0, pastItems: [], ledger: [] };
  getShop().customers.unshift(newCust);
  saveState();
  closeModal("udhaarPickModal");
  finalizeSale("UDHAAR", newCust.id);
}

/* ==================== 14. MY SALES (PHASE 1: CLEAN ACCOUNTING, ARCHIVE, KHARCHA BOOK, BILL FILTERS & SAFE LOCKS) ==================== */
let salesRangeFilter = "TODAY"; // "TODAY" | "7D" | "30D"
let salesBillModeFilter = "ALL"; // "ALL" | "CASH" | "ONLINE" | "UDHAAR" | "GST"
let selectedExpenseCategory = "Tea/Snacks";
let lastGallaCounted = 0;

function getTodayExpensesTotal(shop = getShop()) {
  const list = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  return round2Money(list.reduce((s, e) => s + (Number(e.amount) || 0), 0));
}

function getTodayChargesAndDiscountSummary(shop = getShop()) {
  let chargesNet = 0;
  let discountsTotal = 0;
  let gstSales = 0;
  let gstTax = 0;
  let missingBuyItems = 0;
  (shop.billsToday || []).forEach(b => {
    (b.appliedCharges || []).forEach(ch => { chargesNet += Number(ch.delta) || 0; });
    discountsTotal += Number(b.discount) || 0;
    if (b.isGst) {
      gstSales += Number(b.total) || 0;
      gstTax += Number(b.gstBreakdown?.totalTax) || 0;
    }
    (b.items || []).forEach(it => { if (!it.isExchange && (!it.buy || it.buy <= 0)) missingBuyItems++; });
  });
  return {
    chargesNet: round2Money(chargesNet),
    discountsTotal: round2Money(discountsTotal),
    gstSales: round2Money(gstSales),
    gstTax: round2Money(gstTax),
    missingBuyItems
  };
}

function getAggregatedSalesMetrics(rangeKey = "TODAY") {
  const shop = getShop();
  const todayExp = getTodayExpensesTotal(shop);
  const todayExtra = getTodayChargesAndDiscountSummary(shop);
  const todayObj = {
    sales: round2Money(shop.salesToday || 0),
    profit: Math.round(shop.profitToday || 0),
    cash: round2Money(shop.cashToday || 0),
    online: round2Money(shop.onlineToday || 0),
    udhaar: round2Money(shop.udhaarToday || 0),
    cashVasooli: round2Money(shop.cashVasooliToday || 0),
    onlineVasooli: round2Money(shop.onlineVasooliToday || 0),
    expenses: todayExp,
    billsCount: (shop.billsToday || []).length,
    chargesNet: todayExtra.chargesNet,
    discountsTotal: todayExtra.discountsTotal,
    gstSales: todayExtra.gstSales,
    gstTax: todayExtra.gstTax,
    daysCount: 1
  };

  if (rangeKey === "TODAY") return todayObj;

  const limitDays = rangeKey === "7D" ? 6 : 29;
  const hist = Array.isArray(shop.dailyHistory) ? shop.dailyHistory.slice(0, limitDays) : [];
  const agg = { ...todayObj };
  hist.forEach(d => {
    agg.sales = round2Money(agg.sales + (Number(d.sales) || 0));
    agg.profit = Math.round(agg.profit + (Number(d.profit) || 0));
    agg.cash = round2Money(agg.cash + (Number(d.cash) || 0));
    agg.online = round2Money(agg.online + (Number(d.online) || 0));
    agg.udhaar = round2Money(agg.udhaar + (Number(d.udhaar) || 0));
    agg.cashVasooli = round2Money(agg.cashVasooli + (Number(d.cashVasooli) || 0));
    agg.onlineVasooli = round2Money(agg.onlineVasooli + (Number(d.onlineVasooli) || 0));
    agg.expenses = round2Money(agg.expenses + (Number(d.expenses) || 0));
    agg.billsCount += (Number(d.billsCount) || 0);
    agg.chargesNet = round2Money(agg.chargesNet + (Number(d.chargesNet) || 0));
    agg.discountsTotal = round2Money(agg.discountsTotal + (Number(d.discountsTotal) || 0));
    agg.gstSales = round2Money(agg.gstSales + (Number(d.gstSales) || 0));
    agg.gstTax = round2Money(agg.gstTax + (Number(d.gstTax) || 0));
    agg.daysCount += 1;
  });
  return agg;
}

function getShortDayLabel(isoDate) {
  try {
    const d = new Date(isoDate + "T00:00:00");
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("en-IN", { weekday: "short" });
    }
  } catch (e) {}
  return isoDate ? isoDate.slice(8, 10) : "Day";
}

function switchSalesSubTab(tab) {
  playUiTick();
  ["Sheet", "Customers", "Galla"].forEach(t => {
    const btn = document.getElementById("salesTab" + t);
    const pane = document.getElementById("salesPane" + t);
    const isMatch = tab === t.toUpperCase();
    if (btn) btn.className = "sales-seg-opt" + (isMatch ? " active" : "");
    if (pane) {
      pane.style.display = isMatch ? "flex" : "none";
      if (isMatch) triggerPaneWave(pane);
    }
  });
  if (tab === "SHEET") {
    renderSalesDataSheet();
    triggerOneShotWaveSheen(document.querySelector(".sales-hero-card"));
    animateSalesHeroRoll();
  }
  if (tab === "CUSTOMERS") renderUnifiedCustomers();
  if (tab === "GALLA") {
    renderGalla();
    triggerOneShotWaveSheen(document.querySelector(".galla-hero-card"));
  }
  syncLiquidGlidingTabs();
}

function setSalesRangeFilter(range) {
  playUiTick();
  salesRangeFilter = ["TODAY", "7D", "30D"].includes(range) ? range : "TODAY";
  const map = { TODAY: "salesRangeTodayBtn", "7D": "salesRange7dBtn", "30D": "salesRange30dBtn" };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === salesRangeFilter);
  });
  renderSalesDataSheet();
  triggerOneShotWaveSheen(document.querySelector(".sales-hero-card"));
  animateSalesHeroRoll();
  syncLiquidGlidingTabs();
}

function setSalesBillFilter(mode) {
  billsListLimit = 50;
  playUiTick();
  salesBillModeFilter = mode;
  ["ALL", "CASH", "ONLINE", "UDHAAR", "GST"].forEach(m => {
    const id = "billFilter" + m.charAt(0) + m.slice(1).toLowerCase() + "Btn";
    const b = document.getElementById(id);
    if (b) b.classList.toggle("active", m === salesBillModeFilter);
  });
  renderSalesDataSheet();
}

let salesBillSearchDebounce = null;
function debouncedSalesBillSearch() {
  billsListLimit = 50;
  clearTimeout(salesBillSearchDebounce);
  salesBillSearchDebounce = setTimeout(renderSalesDataSheet, 110);
}

let crmSearchDebounce = null;
function debouncedCrmSearch() {
  customersListLimit = 60;
  clearTimeout(crmSearchDebounce);
  crmSearchDebounce = setTimeout(renderUnifiedCustomers, 110);
}

function renderBusinessDateRolloverBanner() {
  const banner = document.getElementById("salesRolloverBanner");
  if (!banner) return;
  const shop = getShop();
  const today = getTodayKey();
  const bDate = shop.businessDate || today;

  if (bDate >= today) {
    banner.style.display = "none";
    return;
  }

  const todayExp = getTodayExpensesTotal(shop);
  const hasPrevActivity = (shop.salesToday || 0) > 0
    || (shop.billsToday || []).length > 0
    || todayExp > 0
    || (shop.cashVasooliToday || 0) > 0
    || (shop.onlineVasooliToday || 0) > 0
    || (shop.wholesalerCashPaidToday || 0) > 0;

  if (!hasPrevActivity) {
    shop.businessDate = today;
    saveState();
    banner.style.display = "none";
    return;
  }

  const subEl = document.getElementById("salesRolloverSub");
  const btnEl = document.getElementById("salesRolloverBtn");
  if (subEl) {
    subEl.innerText = `${formatDateDDMMYYYY(bDate)} has ₹${Math.round(shop.salesToday || 0).toLocaleString("en-IN")} (${(shop.billsToday || []).length} bills). Archive to keep daily reports accurate.`;
  }
  if (btnEl) {
    btnEl.style.display = isStaffMode ? "none" : "inline-flex";
  }
  banner.style.display = "flex";
}

function quickRolloverPreviousDay() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can close and archive the day.");
    return;
  }
  const shop = getShop();
  const g = computeExpectedGallaCash(shop);
  const carryCash = Math.max(0, g.expected);
  const bDate = formatDateDDMMYYYY(shop.businessDate || getTodayKey());

  const runRollover = () => openAppConfirmModal({
    title: `Archive ${bDate}?`,
    message: `Sales of ${bDate} will be saved to history and today's opening cash will carry forward as ₹${carryCash.toLocaleString("en-IN")}.`,
    confirmText: t("btn_archive_now", "Archive"),
    onConfirm: () => executeCloseDayAndRollover(carryCash)
  });

  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal("Confirm Day Archive", `Enter 4-Digit Owner PIN to archive ${bDate}`, () => executeCloseDayAndRollover(carryCash));
    return;
  }
  runRollover();
}

function clearSalesBillSearch() {
  playUiTick();
  const inp = document.getElementById("salesBillSearchInput");
  if (inp) inp.value = "";
  renderSalesDataSheet();
}

function renderSalesDataSheet() {
  const shop = getShop();
  renderBusinessDateRolloverBanner();
  const csvBtn = document.getElementById("salesCsvExportBtn");
  if (csvBtn) csvBtn.style.display = isStaffMode ? "none" : "inline-flex";
  const m = getAggregatedSalesMetrics(salesRangeFilter);

  const titleMap = {
    TODAY: t("sales_today_total", "Today's Total Sales"),
    "7D": `${t("sales_7d_total", "Last 7 Days")} (${m.daysCount}d)`,
    "30D": `${t("sales_30d_total", "Last 30 Days")} (${m.daysCount}d)`
  };
  const titleEl = document.getElementById("sheetSalesTitleLabel");
  if (titleEl) titleEl.innerText = titleMap[salesRangeFilter] || "Today's Total Sales";

  document.getElementById("sheetCashVal").innerText = "₹ " + Math.round(m.cash).toLocaleString("en-IN");
  document.getElementById("sheetOnlineVal").innerText = "₹ " + Math.round(m.online).toLocaleString("en-IN");
  document.getElementById("sheetUdhaarVal").innerText = "₹ " + Math.round(m.udhaar).toLocaleString("en-IN");
  document.getElementById("sheetTotalSalesVal").innerText = "₹ " + Math.round(m.sales).toLocaleString("en-IN");

  // Profit + Eye SVG + Margin % (Staff Mode locked)
  const profitEl = document.getElementById("sheetProfitVal");
  const eyeEl = document.getElementById("profitEyeIcon");
  const marginEl = document.getElementById("sheetMarginBadge");
  if (isStaffMode) {
    if (profitEl) profitEl.innerText = "Locked";
    if (eyeEl) eyeEl.innerHTML = CALC_LOCKED_SVG;
    if (marginEl) marginEl.style.display = "none";
  } else {
    if (eyeEl) eyeEl.innerHTML = appState.hideProfit ? MINI_EYE_OPEN_SVG : MINI_EYE_OFF_SVG;
    if (profitEl) {
      profitEl.innerText = appState.hideProfit
        ? "₹ ****"
        : "₹ " + Math.round(m.profit).toLocaleString("en-IN");
    }
    if (marginEl) {
      if (!appState.hideProfit && m.sales > 0 && m.profit > 0) {
        const pct = Math.round((m.profit / m.sales) * 100);
        marginEl.innerText = `${pct}% margin`;
        marginEl.style.display = "inline-block";
      } else {
        marginEl.style.display = "none";
      }
    }
  }

  // Contextual Vasooli / Kharcha / Charges strip (Hidden cleanly when all are 0!)
  const extraStrip = document.getElementById("sheetExtraSummaryStrip");
  if (extraStrip) {
    const parts = [];
    const totVasooli = round2Money(m.cashVasooli + m.onlineVasooli);
    if (totVasooli > 0) parts.push(`Collections: +₹${Math.round(totVasooli)}`);
    if (m.expenses > 0) parts.push(`Expenses: −₹${Math.round(m.expenses)}`);
    if (Math.abs(m.chargesNet) >= 1) parts.push(`Charges: ${m.chargesNet > 0 ? "+₹" : "−₹"}${Math.round(Math.abs(m.chargesNet))}`);
    if (m.discountsTotal >= 1) parts.push(`Discount: −₹${Math.round(m.discountsTotal)}`);
    if (parts.length > 0) {
      extraStrip.innerText = parts.join("  •  ");
      extraStrip.style.display = "flex";
    } else {
      extraStrip.style.display = "none";
    }
  }

  const salesActsBar = document.getElementById("salesActionsBar");
  const gstBtn = document.getElementById("gstCaReportBtn");
  if (salesActsBar) salesActsBar.style.display = shop.gstEnabled ? "flex" : "none";
  if (gstBtn) gstBtn.style.display = shop.gstEnabled ? "inline-flex" : "none";
  renderSalesStockValueStrip();

  // 7-Day Live Chart (fed automatically from archived dailyHistory + Today!)
  const hist6 = (Array.isArray(shop.dailyHistory) && shop.dailyHistory.length > 0)
    ? shop.dailyHistory.slice(0, 6).reverse().map(d => ({ day: getShortDayLabel(d.date), amt: Math.round(d.sales || 0), isToday: false }))
    : (shop.sevenDaySales || []).slice(-6);
  const days = [...hist6, { day: "Today", amt: Math.round(shop.salesToday || 0), isToday: true }];
  const maxA = Math.max(...days.map(d => d.amt), 100);
  const avgVal = Math.round(days.reduce((s, d) => s + d.amt, 0) / Math.max(1, days.length));
  const avgEl = document.getElementById("sevenDayAvgLabel");
  if (avgEl) avgEl.innerText = days.length > 1 ? `Avg ₹${avgVal.toLocaleString("en-IN")}/day` : "";

  document.getElementById("sevenDayChartBox").innerHTML = days.map(d => {
    const lbl = d.amt >= 1000 ? "₹" + (d.amt / 1000).toFixed(1) + "k" : "₹" + d.amt;
    const hPct = d.amt > 0 ? Math.max(12, Math.round((d.amt / maxA) * 78)) : 6;
    return `<div class="bar-col${d.isToday ? ' is-today-col' : ''}"><div class="bar-amt">${lbl}</div><div class="bar-fill ${d.isToday ? 'today' : ''}" style="height:${hPct}%;"></div><div class="bar-day">${d.day}</div></div>`;
  }).join("");

  // Smart Bills List + Filter Chips + Inline Search + Owner-Protected Delete
  const allBills = shop.billsToday || [];
  const filterWrap = document.getElementById("billsFilterControls");
  const gstChip = document.getElementById("billFilterGstBtn");
  if (gstChip) gstChip.style.display = shop.gstEnabled ? "inline-flex" : "none";
  if (salesBillModeFilter === "GST" && !shop.gstEnabled) salesBillModeFilter = "ALL";
  if (filterWrap) filterWrap.style.display = allBills.length > 0 ? "flex" : "none";

  const qRaw = (document.getElementById("salesBillSearchInput")?.value || "").trim().toLowerCase();
  const clearBtn = document.getElementById("salesBillSearchClearBtn");
  if (clearBtn) clearBtn.style.display = qRaw.length > 0 ? "flex" : "none";

  const filtered = allBills.filter(b => {
    if (salesBillModeFilter === "GST" && !b.isGst) return false;
    if (["CASH", "ONLINE", "UDHAAR"].includes(salesBillModeFilter) && b.mode !== salesBillModeFilter) return false;
    if (!qRaw) return true;
    const hay = `${b.billNo || ""} ${b.customerName || ""} ${b.customerPhone || ""} ${b.total || ""}`.toLowerCase();
    return hay.includes(qRaw);
  });

  const countSub = document.getElementById("billsCountSubLabel");
  if (countSub) {
    countSub.innerText = filtered.length === allBills.length
      ? `${allBills.length} bills`
      : `${filtered.length} / ${allBills.length}`;
  }
  updateLiquidSearchBud("salesBillSearchInput", qRaw, filtered.length, "bill");

  const listEl = document.getElementById("billHistoryList");
  if (!allBills.length) {
    listEl.innerHTML = `<div class="ds-empty-state">
      <span class="ds-empty-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"></path><line x1="8" y1="8" x2="16" y2="8"></line><line x1="8" y1="12" x2="14" y2="12"></line></svg></span>
      <div class="ds-empty-title">${t("empty_no_bills", "No bills today")}</div>
      <div class="ds-empty-sub">Go to Make Bill to create your first bill.</div>
      <button type="button" class="ds-empty-cta" onclick="switchBottomTab('billing')">Make Bill</button>
    </div>`;
    return;
  }
  if (!filtered.length) {
    listEl.innerHTML = `<div class="parchi-empty">No bills found for this filter.</div>`;
    return;
  }

  const visibleBills = filtered.slice(0, billsListLimit);
  const remBills = filtered.length - visibleBills.length;
  const billsMoreHtml = remBills > 0
    ? `<div class="v54-load-more-wrap"><button type="button" class="v54-load-more-btn" onclick="loadMoreBillsList()">Show More Bills (${remBills} more)</button></div>`
    : "";

  listEl.innerHTML = visibleBills.map(b => {
    const modeCls = b.isGst ? "gst" : (b.mode === "UDHAAR" ? "udhaar" : (b.mode === "ONLINE" ? "online" : "cash"));
    const modeText = b.isGst ? `GST • ${escapeHtml(b.mode)}` : escapeHtml(b.mode);
    const safeBid = escapeHtml(b.id);
    const delBtnHtml = isStaffMode
      ? ""
      : `<button type="button" class="sales-bill-del-btn" onclick="requestDeleteBillRecord('${safeBid}')" title="Delete Bill" aria-label="Delete Bill">${MINI_TRASH_SVG}</button>`;
    return `
      <div class="sales-bill-card">
        <div class="sales-bill-main" onclick="openBillReceiptById('${safeBid}')">
          <div class="sales-bill-top">
            <span class="sales-bill-amt">₹${formatInrAmount(b.total)}</span>
            <span class="sales-bill-no">${escapeHtml(b.billNo || "")}</span>
            <span class="sales-mode-tag ${modeCls}">${modeText}</span>
          </div>
          <div class="sales-bill-meta">${escapeHtml(b.customerName || "Walk-in")} • ${(b.items || []).length} items • ${escapeHtml(b.time || "")}</div>
        </div>
        ${delBtnHtml}
      </div>
    `;
  }).join("") + billsMoreHtml;
}

function openBillReceiptById(billId) {
  const b = (getShop().billsToday || []).find(x => x.id === billId);
  if (!b) return;
  lastCreatedBill = b;
  openThermalReceiptModal(b);
}

function requestDeleteBillRecord(billId) {
  if (isStaffMode) {
    speak("Bill delete sirf Malik kar sakte hain.");
    return;
  }
  const shop = getShop();
  const b = (shop.billsToday || []).find(x => x.id === billId);
  if (!b) return;

  const doReverse = () => {
    reverseBillRecord(billId);
    playUndoTone();
    speak(`Bill ${b.billNo || ""} delete ho gaya aur stock wapas jud gaya.`);
  };

  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal(
      "Confirm Bill Delete",
      `Bill ${b.billNo || ""} (₹${b.total}) delete karne ke liye 4-Digit Malik PIN daalein`,
      doReverse
    );
    return;
  }

  openAppConfirmModal({
    title: "Delete Bill?",
    message: `Bill ${b.billNo || ""} (₹${b.total} • ${b.mode}) hatane par bikri, stock aur khata apne aap wapas adjust ho jayega.`,
    confirmText: "Delete",
    danger: true,
    onConfirm: doReverse
  });
}

function getOwnerWaPrefix() {
  const clean = String(OWNER_PHONE || "").replace(/\D/g, "");
  return clean.length === 10 ? ("91" + clean) : "";
}

function shareGstCaReportWhatsApp() {
  const shop = getShop();
  const m = getAggregatedSalesMetrics(salesRangeFilter);
  const periodLbl = salesRangeFilter === "TODAY" ? "Today" : (salesRangeFilter === "7D" ? "Last 7 Days" : "Last 30 Days");
  const msg = `📑 *${shop.name} - GST Summary (${periodLbl})*\nGSTIN: ${shop.gstin || 'N/A'}\nGST Sales: ₹${m.gstSales}\nTotal GST Tax: ₹${m.gstTax}`;
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(msg)}`);
}

function shareTijoriReportWhatsApp() {
  const shop = getShop();
  const m = getAggregatedSalesMetrics(salesRangeFilter);
  const periodLbl = salesRangeFilter === "TODAY" ? "Today" : (salesRangeFilter === "7D" ? "Last 7 Days" : "Last 30 Days");
  const totVasooli = round2Money(m.cashVasooli + m.onlineVasooli);
  const lines = [
    `🏦 *${shop.name} - Sales Report (${periodLbl})*`,
    ``,
    `💰 Total Sales: ₹${m.sales} (${m.billsCount} bills)`,
    `💵 Cash Sale: ₹${m.cash}`,
    `📱 Online Sale: ₹${m.online}`,
    `📕 Credit Sale: ₹${m.udhaar}`
  ];
  if (totVasooli > 0) lines.push(`✅ Collections: ₹${totVasooli} (Cash ₹${m.cashVasooli} / Online ₹${m.onlineVasooli})`);
  if (m.expenses > 0) lines.push(`🧾 Total Expenses: ₹${m.expenses}`);
  if (!isStaffMode) lines.push(`📈 Net Profit: ₹${m.profit}`);
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(lines.join("\n"))}`);
}

let editingSuppId = null;

function clearCrmSearch() {
  playUiTick();
  const inp = document.getElementById("crmSearchInput");
  if (inp) inp.value = "";
  renderUnifiedCustomers();
}

function setUnifiedCustomerFilter(f) {
  customersListLimit = 60;
  playUiTick();
  if (isStaffMode && f === "WHOLESALER") f = "ALL";
  unifiedCustomerFilter = f;
  const map = {
    ALL: "custFilterAllBtn",
    UDHAAR: "custFilterUdhaarBtn",
    DUE: "custFilterDueBtn",
    WHOLESALER: "custFilterSuppBtn"
  };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === unifiedCustomerFilter);
  });
  renderUnifiedCustomers();
}

function renderUnifiedCustomers() {
  const shop = getShop();
  if (isStaffMode && unifiedCustomerFilter === "WHOLESALER") unifiedCustomerFilter = "ALL";

  const suppTabBtn = document.getElementById("custFilterSuppBtn");
  if (suppTabBtn) suppTabBtn.style.display = isStaffMode ? "none" : "inline-flex";
  const vcfBtn = document.getElementById("khataVcfBtn");
  if (vcfBtn) vcfBtn.style.display = isStaffMode ? "none" : "inline-flex";

  const rawQ = (document.getElementById("crmSearchInput")?.value || "").trim();
  const clearBtn = document.getElementById("crmSearchClearBtn");
  if (clearBtn) clearBtn.style.display = rawQ.length > 0 ? "flex" : "none";
  const q = normalizeHindiVoice(rawQ);

  const todayStr = getTodayKey();
  const dueToday = (shop.customers || []).filter(c => c.balance > 0 && c.vaadaDate && c.vaadaDate <= todayStr);

  const dueBtn = document.getElementById("custFilterDueBtn");
  if (dueBtn) {
    dueBtn.innerText = dueToday.length > 0 ? `${t("filter_due", "Due")} (${dueToday.length})` : t("filter_due", "Due");
  }

  const banner = document.getElementById("vaadaDueBanner");
  if (banner) {
    if (dueToday.length > 0 && unifiedCustomerFilter !== "WHOLESALER" && unifiedCustomerFilter !== "DUE") {
      const dueAmt = round2Money(dueToday.reduce((s, c) => s + (Number(c.balance) || 0), 0));
      banner.style.display = "block";
      banner.innerText = `Due Today: ${dueToday.length} customers • ₹${dueAmt.toLocaleString("en-IN")} receivable →`;
    } else {
      banner.style.display = "none";
    }
  }

  const addBtn = document.getElementById("unifiedAddEntityBtn");
  const sumCard = document.getElementById("unifiedSummaryCard");
  const sumLabel = document.getElementById("unifiedSummaryLabel");
  const sumCount = document.getElementById("unifiedSummaryCount");
  const sumTotal = document.getElementById("unifiedSummaryTotal");
  const listEl = document.getElementById("unifiedCustomerList");

  if (unifiedCustomerFilter === "WHOLESALER") {
    if (addBtn) {
      addBtn.innerText = t("btn_add_agency", "+ Agency");
      addBtn.className = "khata-add-btn is-royal";
      addBtn.onclick = () => openAddSupplierModal(null);
    }
    if (sumCard) sumCard.className = "khata-summary-card is-royal";
    if (sumLabel) {
      sumLabel.innerText = t("lbl_payable_supp", "Payable to Wholesalers");
      sumLabel.style.color = "var(--royal-deep)";
    }
    const supps = (shop.suppliers || []).filter(s => !q || (s.name || "").toLowerCase().includes(q) || (s.phone || "").includes(rawQ));
    const totDue = round2Money(supps.reduce((s, x) => s + (Number(x.balance) || 0), 0));
    if (sumCount) sumCount.innerText = `${supps.length} agencies`;
    updateLiquidSearchBud("crmSearchInput", rawQ, supps.length, "agency");
    if (sumTotal) sumTotal.innerText = "₹ " + Math.round(totDue).toLocaleString("en-IN");

    listEl.innerHTML = supps.length === 0
      ? `<div class="parchi-empty">No wholesalers added yet.</div>`
      : supps.map(s => {
        const safeSid = escapeHtml(s.id);
        return `
        <div class="khata-row-card">
          <div class="avatar-circle" onclick="openSupplierTxnModal('${safeSid}')" style="cursor:pointer;">🚚</div>
          <div class="khata-row-main" onclick="openSupplierTxnModal('${safeSid}')">
            <div class="khata-row-name">${escapeHtml(s.name)}</div>
            <div class="khata-row-sub" style="color:${s.balance > 0 ? 'var(--royal-deep)' : 'var(--emerald-deep)'};">${s.balance > 0 ? 'Payable: ₹ ' + s.balance : 'Clear ✓'}</div>
            <div class="khata-row-meta">${escapeHtml(s.phone || 'No phone')}</div>
          </div>
          <div class="khata-row-actions">
            <button type="button" class="khata-jama-pill" onclick="openSupplierTxnModal('${safeSid}')">Passbook</button>
          </div>
        </div>
      `;
      }).join("");
    return;
  }

  if (addBtn) {
    addBtn.innerText = t("btn_add_cust", "+ Customer");
    addBtn.className = "khata-add-btn is-crimson";
    addBtn.onclick = () => openAddCustomerModal(null);
  }
  if (sumCard) sumCard.className = "khata-summary-card";
  if (sumLabel) {
    sumLabel.innerText = unifiedCustomerFilter === "DUE" ? t("lbl_due_today", "Due Receivables Today") : t("lbl_total_credit", "Total Credit Receivable");
    sumLabel.style.color = "var(--crimson-deep)";
  }

  let custs = (shop.customers || []).filter(c => !q || (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(rawQ));
  if (unifiedCustomerFilter === "UDHAAR") custs = custs.filter(c => c.balance > 0);
  else if (unifiedCustomerFilter === "DUE") custs = custs.filter(c => c.balance > 0 && c.vaadaDate && c.vaadaDate <= todayStr);

  const totUdhaar = round2Money(custs.reduce((s, c) => s + (Number(c.balance) || 0), 0));
  if (sumCount) sumCount.innerText = `${custs.length} customers`;
  updateLiquidSearchBud("crmSearchInput", rawQ, custs.length, "grahak");
  if (sumTotal) sumTotal.innerText = "₹ " + Math.round(totUdhaar).toLocaleString("en-IN");

  const WA_MINI_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.96 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.65-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.96.3.15.5.22.57.35.08.13.08.73-.16 1.41z"/></svg>`;

  const visibleCusts = custs.slice(0, customersListLimit);
  const remCusts = custs.length - visibleCusts.length;
  const custMoreHtml = remCusts > 0
    ? `<div class="v54-load-more-wrap"><button type="button" class="v54-load-more-btn" onclick="loadMoreCustomersList()">Show More Customers (${remCusts} more)</button></div>`
    : "";

  listEl.innerHTML = custs.length === 0
    ? `<div class="ds-empty-state">
        <span class="ds-empty-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg></span>
        <div class="ds-empty-title">${t("empty_no_cust", "No customers found")}</div>
        <div class="ds-empty-sub">Add credit or regular customers here.</div>
        <button type="button" class="ds-empty-cta" onclick="openAddCustomerModal(null)">+ Add Customer</button>
      </div>`
    : visibleCusts.map(c => {
      const ptsTxt = shop.loyaltyEnabled ? ` • ${c.points || 0} Pts` : "";
      const isOverdue = !!(c.balance > 0 && c.vaadaDate && c.vaadaDate <= todayStr);
      const metaText = (c.vaadaDate && c.balance > 0)
        ? `Due Date: ${formatDateDDMMYYYY(c.vaadaDate)}${isOverdue ? " (Overdue)" : ""}`
        : (c.phone && c.phone !== "9999999999" ? c.phone : "No phone");
      const safeCid = escapeHtml(c.id);
      const safeCPhoto = safeImageUrl(c.photo);
      return `
      <div class="khata-row-card">
        <div class="avatar-circle" onclick="openCustomerMemoryModal('${safeCid}')" style="cursor:pointer;">${safeCPhoto ? `<img src="${escapeHtml(safeCPhoto)}" />` : (c.emoji || '🧑')}</div>
        <div class="khata-row-main" onclick="openCustomerMemoryModal('${safeCid}')">
          <div class="khata-row-name">${escapeHtml(c.name)}</div>
          <div class="khata-row-sub" style="color:${c.balance > 0 ? 'var(--crimson-deep)' : 'var(--emerald-deep)'};">${c.balance > 0 ? 'Due: ₹ ' + c.balance : 'Clear ✓'}${ptsTxt}</div>
          <div class="khata-row-meta${isOverdue ? ' is-overdue' : ''}">${escapeHtml(metaText)}</div>
        </div>
        <div class="khata-row-actions">
          ${c.balance > 0 ? `<button type="button" class="khata-wa-icon" onclick="sendWhatsAppReminder('${safeCid}')" title="WhatsApp Reminder" aria-label="WhatsApp Reminder">${WA_MINI_SVG}</button>` : ''}
          <button type="button" class="khata-jama-pill" onclick="openJamaModal('${safeCid}')">₹ Receive</button>
        </div>
      </div>
    `;
    }).join("") + custMoreHtml;
}

function openAddSupplierModal(suppId = null) {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can manage wholesalers.");
    return;
  }
  editingSuppId = suppId;
  const titleEl = document.getElementById("addSupplierTitle");
  const saveBtn = document.getElementById("saveSupplierBtn");
  const delBtn = document.getElementById("deleteSupplierBtn");
  const dueInp = document.getElementById("suppOpeningDueInput");

  if (suppId) {
    const s = (getShop().suppliers || []).find(x => x.id === suppId);
    if (!s) return;
    if (titleEl) titleEl.innerText = "Edit Wholesaler";
    if (saveBtn) saveBtn.innerText = "Update Wholesaler";
    if (delBtn) delBtn.style.display = "block";
    document.getElementById("suppNameInput").value = s.name || "";
    document.getElementById("suppPhoneInput").value = s.phone || "";
    if (dueInp) {
      dueInp.value = s.balance || 0;
      dueInp.style.display = "none";
    }
  } else {
    if (titleEl) titleEl.innerText = "+ New Wholesaler";
    if (saveBtn) saveBtn.innerText = "Save Wholesaler";
    if (delBtn) delBtn.style.display = "none";
    document.getElementById("suppNameInput").value = "";
    document.getElementById("suppPhoneInput").value = "";
    if (dueInp) {
      dueInp.value = "";
      dueInp.style.display = "block";
    }
  }
  openModal("addSupplierModal");
}

function saveNewSupplier() {
  const name = toHinglishText((document.getElementById("suppNameInput")?.value || "").trim());
  const phone = (document.getElementById("suppPhoneInput")?.value || "").replace(/\D/g, "");
  if (!name) return;

  const shop = getShop();
  if (editingSuppId) {
    const s = (shop.suppliers || []).find(x => x.id === editingSuppId);
    if (s) {
      s.name = name;
      s.phone = phone;
    }
    editingSuppId = null;
    saveState();
    closeModal("addSupplierModal");
    renderUnifiedCustomers();
    playAddChime();
    return;
  }

  const balance = Math.max(0, round2Money(Number(document.getElementById("suppOpeningDueInput")?.value) || 0));
  const ledger = balance > 0 ? [{
    id: "slg_" + Date.now(),
    date: getTodayKey(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type: "ADD_BILL",
    mode: "BILL",
    amount: balance,
    note: "Opening Balance",
    balAfter: balance
  }] : [];
  shop.suppliers.unshift({ id: "s_" + Date.now(), name, phone, balance, ledger });
  saveState();
  closeModal("addSupplierModal");
  renderUnifiedCustomers();
  playAddChime();
}

function requestDeleteEditingSupplier(fromSlider = false) {
  if (!editingSuppId) return;
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === editingSuppId);
  if (!s) return;
  const doDelete = () => {
    shop.suppliers = (shop.suppliers || []).filter(x => x.id !== s.id);
    editingSuppId = null;
    activeSuppId = null;
    saveState();
    closeModal("addSupplierModal");
    closeModal("supplierTxnModal");
    renderUnifiedCustomers();
    playDeleteSweepSound();
  };
  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal("Confirm Delete", `Enter 4-Digit Owner PIN to delete "${s.name}"`, doDelete);
    return;
  }
  if (fromSlider) {
    doDelete();
    return;
  }
  openAppConfirmModal({
    title: "Delete Wholesaler?",
    message: `"${s.name}" will be permanently removed from wholesalers.`,
    confirmText: "Delete",
    slideLabel: "Slide to Delete Wholesaler →",
    danger: true,
    onConfirm: doDelete
  });
}

function renderSupplierTxnModal(s) {
  if (!s) return;
  document.getElementById("suppTxnTitle").innerText = s.name;
  const balEl = document.getElementById("suppTxnBalDisplay");
  if (balEl) balEl.innerText = "₹ " + Math.round(s.balance || 0).toLocaleString("en-IN");

  const callBtn = document.getElementById("suppCallBtn");
  if (callBtn) callBtn.style.display = (s.phone && s.phone.length >= 10) ? "inline-flex" : "none";

  const ledger = Array.isArray(s.ledger) ? s.ledger : [];
  const cntEl = document.getElementById("suppLedgerCount");
  if (cntEl) cntEl.innerText = `${ledger.length} entries`;

  const listEl = document.getElementById("suppLedgerList");
  if (listEl) {
    listEl.innerHTML = ledger.length === 0
      ? `<div class="parchi-empty" style="padding:14px 8px;">No ledger entries yet. Enter an amount above to record.</div>`
      : ledger.map(lg => {
        const isPay = lg.type !== "ADD_BILL";
        const defaultTitle = lg.type === "ADD_BILL" ? "Stock Bill" : (lg.mode === "CASH" ? "Cash Paid" : "Online Payment");
        const title = lg.note ? `${defaultTitle} • ${lg.note}` : defaultTitle;
        return `
          <div class="ledger-row">
            <div class="ledger-row-left">
              <div class="ledger-row-title">${escapeHtml(title)}</div>
              <div class="ledger-row-date">${escapeHtml(formatDateDDMMYYYY(lg.date))} • ${escapeHtml(lg.time || "")}</div>
            </div>
            <div class="ledger-row-right">
              <span class="ledger-amt ${isPay ? "credit" : "debit"}">${isPay ? "−₹" : "+₹"}${lg.amount}</span>
              <span class="ledger-bal-after">Bal ₹${lg.balAfter}</span>
            </div>
          </div>
        `;
      }).join("");
  }
}

function openSupplierTxnModal(id) {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can access wholesaler ledger.");
    return;
  }
  activeSuppId = id;
  const s = (getShop().suppliers || []).find(x => x.id === id);
  if (!s) return;
  document.getElementById("suppTxnAmountInput").value = "";
  const noteInp = document.getElementById("suppTxnNoteInput");
  if (noteInp) noteInp.value = "";
  renderSupplierTxnModal(s);
  openModal("supplierTxnModal");
}

function callActiveSupplier() {
  const s = (getShop().suppliers || []).find(x => x.id === activeSuppId);
  if (!s || !s.phone || s.phone.length < 10) return;
  window.location.href = `tel:+91${s.phone}`;
}

function editActiveSupplier() {
  if (!activeSuppId) return;
  openAddSupplierModal(activeSuppId);
}

function updateSupplierBalance(type) {
  const amt = parseFloat(document.getElementById("suppTxnAmountInput")?.value);
  if (!amt || isNaN(amt) || amt <= 0) {
    document.getElementById("suppTxnAmountInput")?.focus();
    return;
  }
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === activeSuppId);
  if (!s) return;

  const note = toHinglishText((document.getElementById("suppTxnNoteInput")?.value || "").trim());
  const cleanAmt = round2Money(amt);

  if (type === "ADD_BILL") {
    s.balance = round2Money((s.balance || 0) + cleanAmt);
  } else {
    s.balance = Math.max(0, round2Money((s.balance || 0) - cleanAmt));
    // Cash paid from counter automatically deducts from Galla expected cash!
    if (type === "PAY_CASH") {
      shop.wholesalerCashPaidToday = round2Money((shop.wholesalerCashPaidToday || 0) + cleanAmt);
    }
  }

  if (!Array.isArray(s.ledger)) s.ledger = [];
  s.ledger.unshift({
    id: "slg_" + Date.now() + Math.random().toString(36).slice(2, 5),
    date: getTodayKey(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type,
    mode: type === "PAY_CASH" ? "CASH" : (type === "PAY_ONLINE" ? "ONLINE" : "BILL"),
    amount: cleanAmt,
    note,
    balAfter: s.balance
  });
  s.ledger = s.ledger.slice(0, 60);

  document.getElementById("suppTxnAmountInput").value = "";
  if (document.getElementById("suppTxnNoteInput")) document.getElementById("suppTxnNoteInput").value = "";

  saveState();
  renderSupplierTxnModal(s);
  renderUnifiedCustomers();
  renderGalla();
  playSuccessChord();
  if (type === "PAY_CASH") speak(`Paid ₹${cleanAmt} cash to ${s.name}. Cash Box updated.`);
}

/* ==================== KHARCHA BOOK (PERSISTENT DAILY EXPENSES) ==================== */
function openAddExpenseModal() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add expenses.");
    return;
  }
  selectedExpenseCategory = "Tea/Snacks";
  selectExpenseCategory("Tea/Snacks", true);
  const amtInp = document.getElementById("expenseAmountInput");
  const noteInp = document.getElementById("expenseNoteInput");
  if (amtInp) amtInp.value = "";
  if (noteInp) noteInp.value = "";
  openModal("addExpenseModal");
  setTimeout(() => amtInp?.focus(), 140);
}

function selectExpenseCategory(cat, silent = false) {
  if (!silent) playUiTick();
  selectedExpenseCategory = cat;
  document.querySelectorAll("#expenseCatChips .sales-chip").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-cat") === cat);
  });
}

function saveNewExpense() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add expenses.");
    return;
  }
  const amtInp = document.getElementById("expenseAmountInput");
  const noteInp = document.getElementById("expenseNoteInput");
  const amt = parseFloat(amtInp?.value);
  if (!amt || isNaN(amt) || amt <= 0) {
    amtInp?.focus();
    return;
  }
  const shop = getShop();
  if (!Array.isArray(shop.expensesToday)) shop.expensesToday = [];
  shop.expensesToday.unshift({
    id: "exp_" + Date.now() + Math.random().toString(36).slice(2, 5),
    category: selectedExpenseCategory || "Other",
    note: toHinglishText((noteInp?.value || "").trim()),
    amount: round2Money(amt),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
  });
  saveState();
  closeModal("addExpenseModal");
  renderGalla();
  renderSalesDataSheet();
  playAddChime();
}

function deleteExpenseEntry(expId) {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can delete expenses.");
    return;
  }
  const shop = getShop();
  if (!Array.isArray(shop.expensesToday)) return;
  const target = shop.expensesToday.find(e => e.id === expId);
  if (!target) return;
  openAppConfirmModal({
    title: "Delete Expense?",
    message: `Remove ${target.category} (₹${target.amount}) from today's expenses?`,
    confirmText: "Delete",
    danger: true,
    onConfirm: () => {
      shop.expensesToday = (shop.expensesToday || []).filter(e => e.id !== expId);
      saveState();
      renderGalla();
      renderSalesDataSheet();
      playUndoTone();
    }
  });
}

/* ==================== GALLA MATCH & CLEAN DAY ARCHIVE ==================== */
function computeExpectedGallaCash(shop = getShop()) {
  const opening = Number(shop.openingCashToday) || 0;
  const cashSale = Number(shop.cashToday) || 0;
  const cashVasooli = Number(shop.cashVasooliToday) || 0;
  const expenses = getTodayExpensesTotal(shop);
  const suppCash = Number(shop.wholesalerCashPaidToday) || 0;
  // Preserve genuine negative cash-flow deficit instead of clamping silently to 0
  const expected = Math.round(opening + cashSale + cashVasooli - expenses - suppCash);
  return { opening, cashSale, cashVasooli, expenses, suppCash, expected };
}

function renderGalla() {
  const shop = getShop();
  const list = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  const expTot = getTodayExpensesTotal(shop);

  const addExpBtn = document.getElementById("gallaAddExpBtn");
  if (addExpBtn) addExpBtn.style.display = isStaffMode ? "none" : "inline-flex";

  const badge = document.getElementById("gallaKharchaTotalBadge");
  if (badge) {
    badge.innerText = list.length === 0
      ? `₹ 0 • ${t("empty_no_exp", "No expenses yet")}`
      : `₹ ${expTot.toLocaleString("en-IN")} • ${list.length} entries`;
  }

  const listEl = document.getElementById("gallaExpensesList");
  if (listEl) {
    if (!list.length) {
      listEl.style.display = "none";
      listEl.innerHTML = "";
    } else {
      listEl.style.display = "flex";
      listEl.innerHTML = list.map(e => `
        <div class="kharcha-row">
          <div class="kharcha-row-left">
            <span class="kharcha-cat-pill">${escapeHtml(e.category)}</span>
            <span class="kharcha-note-txt">${escapeHtml(e.note || e.time || "")}</span>
          </div>
          <div class="kharcha-row-right">
            <span class="kharcha-row-amt">−₹${e.amount}</span>
            ${isStaffMode ? "" : `<button type="button" class="kharcha-del-x" onclick="deleteExpenseEntry('${escapeHtml(e.id)}')" aria-label="Delete">✕</button>`}
          </div>
        </div>
      `).join("");
    }
  }

  const closeBox = document.getElementById("gallaCloseDayBox");
  const lockNote = document.getElementById("gallaStaffLockNote");
  if (closeBox) closeBox.style.display = isStaffMode ? "none" : "flex";
  if (lockNote) lockNote.style.display = isStaffMode ? "block" : "none";

  calcGalla();
}

function calcGalla() {
  const shop = getShop();
  const g = computeExpectedGallaCash(shop);
  const expEl = document.getElementById("gallaExpected");
  if (expEl) {
    expEl.classList.toggle("is-negative", g.expected < 0);
    expEl.innerText = (g.expected < 0 ? "−₹ " : "₹ ") + Math.abs(g.expected).toLocaleString("en-IN");
  }

  const formulaEl = document.getElementById("gallaFormulaLine");
  if (formulaEl) {
    const fParts = [];
    if (g.opening > 0) fParts.push(`Opening ₹${Math.round(g.opening)}`);
    fParts.push(`Cash ₹${Math.round(g.cashSale)}`);
    if (g.cashVasooli > 0) fParts.push(`+ Collections ₹${Math.round(g.cashVasooli)}`);
    if (g.expenses > 0) fParts.push(`− Expenses ₹${Math.round(g.expenses)}`);
    if (g.suppCash > 0) fParts.push(`− Wholesaler ₹${Math.round(g.suppCash)}`);
    formulaEl.innerText = fParts.join("  ");
  }

  const denoms = [
    { id: "note500", sub: "sub500", val: 500 },
    { id: "note200", sub: "sub200", val: 200 },
    { id: "note100", sub: "sub100", val: 100 },
    { id: "note50", sub: "sub50", val: 50 },
    { id: "note20", sub: "sub20", val: 20 },
    { id: "note10", sub: "sub10", val: 10 }
  ];
  let counted = 0;
  denoms.forEach(d => {
    const inp = document.getElementById(d.id);
    let rawCount = Number(inp ? inp.value : 0);
    if (isNaN(rawCount) || rawCount < 0) {
      rawCount = 0;
      if (inp && inp.value !== "") inp.value = "0";
    }
    const safeNotes = Math.floor(rawCount);
    const r = safeNotes * d.val;
    counted += r;
    const subEl = document.getElementById(d.sub);
    if (subEl) subEl.innerText = "₹ " + r.toLocaleString("en-IN");
  });

  const coinInp = document.getElementById("chillarCoinsInput");
  let chillar = Number(coinInp ? coinInp.value : 0);
  if (isNaN(chillar) || chillar < 0) {
    chillar = 0;
    if (coinInp && coinInp.value !== "") coinInp.value = "0";
  }
  chillar = Math.round(chillar);
  counted += chillar;
  const subCh = document.getElementById("subChillar");
  if (subCh) subCh.innerText = "₹ " + chillar.toLocaleString("en-IN");

  lastGallaCounted = counted;
  renderGallaDotMatrix(counted, Math.max(0, g.expected));
  const diff = counted - g.expected;
  const box = document.getElementById("gallaVerdict");
  if (!box) return;
  if (g.expected < 0) {
    box.className = "verdict-box diff";
    box.innerText = `Cash Deficit: −₹ ${Math.abs(g.expected).toLocaleString("en-IN")} (Counted: ₹${counted.toLocaleString("en-IN")})`;
  } else if (diff === 0) {
    box.className = "verdict-box match";
    box.innerText = `Cash Matched (Counted: ₹ ${counted.toLocaleString("en-IN")})`;
  } else if (diff < 0) {
    box.className = "verdict-box diff";
    box.innerText = `Short by ₹ ${Math.abs(diff).toLocaleString("en-IN")} (Counted: ₹${counted.toLocaleString("en-IN")})`;
  } else {
    box.className = "verdict-box diff";
    box.innerText = `Excess by ₹ ${diff.toLocaleString("en-IN")} (Counted: ₹${counted.toLocaleString("en-IN")})`;
  }
}

function sendGallaReportToBusinessNumber() {
  const shop = getShop();
  const g = computeExpectedGallaCash(shop);
  const left = Math.max(0, Number(document.getElementById("gallaNextOpeningInput")?.value || 0));
  const expStr = g.expected < 0 ? `-₹${Math.abs(g.expected)}` : `₹${g.expected}`;
  const msg = `💰 *${shop.name} - Cash Box Report*\nOpening: ₹${g.opening} | Cash Sale: ₹${g.cashSale}\nCollections: ₹${g.cashVasooli} | Expenses: ₹${g.expenses}\nExpected: ${expStr} | Counted: ₹${lastGallaCounted}\nTomorrow Opening: ₹${left}`;
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(msg)}`);
}

function executeCloseDayAndRollover(leftCash) {
  const shop = getShop();
  const todayExp = getTodayExpensesTotal(shop);
  const extra = getTodayChargesAndDiscountSummary(shop);
  const closeDate = shop.businessDate || getTodayKey();

  // Archive today's full stats into dailyHistory (up to 90 days) so 7D / 30D & 7-Day Chart stay permanent!
  if (!Array.isArray(shop.dailyHistory)) shop.dailyHistory = [];
  const hasActivity = (shop.salesToday || 0) > 0 || (shop.billsToday || []).length > 0 || todayExp > 0 || (shop.cashVasooliToday || 0) > 0 || (shop.onlineVasooliToday || 0) > 0;
  if (hasActivity) {
    const snap = {
      date: closeDate,
      sales: round2Money(shop.salesToday || 0),
      profit: Math.round(shop.profitToday || 0),
      cash: round2Money(shop.cashToday || 0),
      online: round2Money(shop.onlineToday || 0),
      udhaar: round2Money(shop.udhaarToday || 0),
      cashVasooli: round2Money(shop.cashVasooliToday || 0),
      onlineVasooli: round2Money(shop.onlineVasooliToday || 0),
      expenses: todayExp,
      billsCount: (shop.billsToday || []).length,
      gstSales: extra.gstSales,
      gstTax: extra.gstTax,
      chargesNet: extra.chargesNet,
      discountsTotal: extra.discountsTotal
    };
    const existingIdx = shop.dailyHistory.findIndex(d => d.date === closeDate);
    if (existingIdx !== -1) {
      const prev = shop.dailyHistory[existingIdx];
      shop.dailyHistory[existingIdx] = {
        date: closeDate,
        sales: round2Money((prev.sales || 0) + snap.sales),
        profit: Math.round((prev.profit || 0) + snap.profit),
        cash: round2Money((prev.cash || 0) + snap.cash),
        online: round2Money((prev.online || 0) + snap.online),
        udhaar: round2Money((prev.udhaar || 0) + snap.udhaar),
        cashVasooli: round2Money((prev.cashVasooli || 0) + snap.cashVasooli),
        onlineVasooli: round2Money((prev.onlineVasooli || 0) + snap.onlineVasooli),
        expenses: round2Money((prev.expenses || 0) + snap.expenses),
        billsCount: (prev.billsCount || 0) + snap.billsCount,
        gstSales: round2Money((prev.gstSales || 0) + snap.gstSales),
        gstTax: round2Money((prev.gstTax || 0) + snap.gstTax),
        chargesNet: round2Money((prev.chargesNet || 0) + snap.chargesNet),
        discountsTotal: round2Money((prev.discountsTotal || 0) + snap.discountsTotal)
      };
    } else {
      shop.dailyHistory.unshift(snap);
      shop.dailyHistory = shop.dailyHistory.slice(0, 90);
    }
    shop.sevenDaySales = shop.dailyHistory.slice(0, 6).reverse().map(d => ({
      day: getShortDayLabel(d.date),
      amt: Math.round(d.sales || 0)
    }));
  }

  // Clean reset — Kal ka opening cash goes strictly to openingCashToday (NOT cashToday!)
  shop.businessDate = getTodayKey();
  shop.openingCashToday = Math.max(0, round2Money(leftCash || 0));
  shop.salesToday = 0;
  shop.profitToday = 0;
  shop.cashToday = 0;
  shop.onlineToday = 0;
  shop.udhaarToday = 0;
  shop.cashVasooliToday = 0;
  shop.onlineVasooliToday = 0;
  shop.wholesalerCashPaidToday = 0;
  shop.expensesToday = [];
  shop.billsToday = [];

  ["note500","note200","note100","note50","note20","note10","chillarCoinsInput","gallaNextOpeningInput"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  saveState();
  renderAll();
  playSuccessChord();
  speak(`Today archived to history. Tomorrow opening cash set to ₹${shop.openingCashToday}.`);
}

function requestCloseDayAndRollover() {
  if (isStaffMode) {
    speak("Only Store Owner can close the day.");
    return;
  }
  const shop = getShop();
  const left = Math.max(0, Number(document.getElementById("gallaNextOpeningInput")?.value || 0));

  const confirmAndRun = () => {
    openAppConfirmModal({
      title: "Close Day & Save",
      message: `Today's totals will be archived to history and tomorrow's opening cash will be set to ₹${left}. Continue?`,
      confirmText: "Close Day",
      onConfirm: () => executeCloseDayAndRollover(left)
    });
  };

  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal(
      "Confirm Close Day",
      `Enter 4-Digit Owner PIN to close day and set tomorrow opening cash to ₹${left}`,
      () => executeCloseDayAndRollover(left)
    );
    return;
  }
  confirmAndRun();
}

function closeDayAndRollover() {
  requestCloseDayAndRollover();
}

/* ==================== 15. PROFILE, PLAN POPUP, DD-MM-YYYY STAFF CODE (EYE ICON) & SETTINGS ==================== */
const EYE_OPEN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

const PLAN_CATALOG = {
  Starter: {
    title: "Starter Plan",
    pricing: "₹99 / month • ₹269 / quarter • ₹990 / year",
    staffLimit: 1,
    days: 30,
    features: [
      "• 1 Owner + 1 Active Staff Device (Per-Day Code)",
      "• Fast Photo, Barcode Scan, AI Scan & Voice Billing",
      "• Udhaar Khata, Vaada Tarikh & Galla Match",
      "• Cloud Sync + Local JSON Backup"
    ],
    voiceText: "Starter plan mein ₹99 mahine mein 1 staff device, fast billing, udhaar khata aur galla match milta hai."
  },
  Business: {
    title: "Business Plan",
    pricing: "₹199 / month • ₹549 / quarter • ₹1,990 / year",
    staffLimit: 5,
    days: 30,
    features: [
      "• 1 Owner + 5 Active Staff Devices (Per-Day Code)",
      "• Dual Kachcha ↔ GST Billing + CA Summary Report",
      "• Customer Loyalty Points & .vcf Broadcast Export",
      "• Online WhatsApp Store + 1-Tap Offer Poster"
    ],
    voiceText: "Business plan mein ₹199 mahine mein 5 staff devices, dual kachcha aur GST billing, loyalty points aur online store milta hai."
  },
  Pro: {
    title: "Pro Plan",
    pricing: "₹399 / month • ₹1,099 / quarter • ₹3,990 / year",
    staffLimit: 15,
    days: 30,
    features: [
      "• 1 Owner + 15 Active Staff Devices (Per-Day Code)",
      "• Business Plan ke sabhi features unlocked",
      "• Priority Multi-Counter Staff Session Control",
      "• Complete Sales, Profit & Wholesaler Ledger"
    ],
    voiceText: "Pro plan mein ₹399 mahine mein 15 staff devices aur poori dukaan ke sabhi advanced features milte hain."
  }
};

function openPlanDetailsModal(tierKey) {
  const info = PLAN_CATALOG[tierKey];
  if (!info) return;
  document.getElementById("planDetailTitle").innerText = info.title;
  document.getElementById("planDetailPricing").innerText = info.pricing;
  document.getElementById("planDetailFeaturesList").innerHTML = info.features
    .map(line => `<div class="list-card" style="padding:8px 11px;"><span>${line}</span></div>`)
    .join("");
  document.getElementById("confirmActivatePlanBtn").onclick = () => {
    closeModal("planDetailsModal");
    activateSubscriptionPlan(tierKey, info.days, info.staffLimit);
  };
  openModal("planDetailsModal");
}

const FEATURE_INFO_GUIDES = {
  GST: {
    title: "Billing Type Guide",
    body: "<b>Standard:</b> Creates simple retail cash memos with GST fields hidden.<br><br><b>Standard + GST:</b> Set your GSTIN and default GST% in Settings to switch between Standard and GST bills in one tap.<br><br><b>Only GST:</b> Every bill is automatically generated as a GST Tax Invoice.",
    voice: "Choose Standard, Standard plus GST, or Only GST billing mode in Settings."
  },
  LOYALTY: {
    title: "Loyalty Points Guide",
    body: "<b>OFF:</b> Keeps checkout minimal with loyalty fields hidden.<br><br><b>ON:</b> Customers earn points on every purchase and can redeem them via <b>Loyalty Pts</b> on their next bill.",
    voice: "Enable Loyalty Points to reward repeat customers with redeemable points on every bill."
  },
  VOICE_CALC: {
    title: "Voice Calculator Modes",
    body: "<b>Simple:</b> Speak one item name and rate, then tap Add or Done.<br><br><b>Fast Multi-Item:</b> Speak multiple items continuously (e.g. <i>Sugar 45, Soap 20, Bread 2 at 45</i>) — each item adds straight to the bill.<br><br><b>Lock-Name Burst:</b> Speak one item name first (e.g. <i>Cotton Shirt</i>), then speak rate and quantity pairs continuously.",
    voice: "Choose Simple, Fast Multi-Item, or Lock-Name Burst mode for Voice Calculator."
  },
  CLOUD_AI: {
    title: "Optional Cloud AI Fallback",
    body: "<b>Auto-MRP Vision (Gemini Flash-Lite):</b> Free local OCR runs first on every product photo. Gemini Cloud Vision runs ONLY when local OCR cannot read a shiny/curved packet's MRP or name.<br><br><b>Noisy Shop Voice (Groq Whisper / Sarvam):</b> Quick Tap stays 100% free browser speech. Press &amp; Hold mic uses WebRTC Noise Suppression and transcribes cleanly in loud shops.",
    voice: "Optional Cloud AI fallback helps read tricky product MRPs with Gemini Vision and noisy shop voice with Groq Whisper or Sarvam."
  }
};

function saveCloudAiSettings() {
  const shop = getShop();
  const sel = document.getElementById("cloudVoiceModeSelect");
  const mode = sel ? sel.value : "OFF";
  shop.cloudVoiceMode = ["OFF", "AUTO", "GROQ", "SARVAM"].includes(mode) ? mode : "OFF";
  saveState();
  renderProfileModal();
  playAddChime();
}

function toggleCloudVisionFallback() {
  tapHaptic();
  playUiTick();
  const shop = getShop();
  shop.cloudVisionEnabled = shop.cloudVisionEnabled === false;
  saveState();
  renderProfileModal();
}

function openFeatureInfo(key) {
  const g = FEATURE_INFO_GUIDES[key];
  if (!g) return;
  document.getElementById("featureInfoTitle").innerText = g.title;
  document.getElementById("featureInfoBody").innerHTML = g.body;
  document.getElementById("featureInfoSpeakBtn").onclick = () => speak(g.voice);
  openModal("featureInfoModal");
}

function openProfileModal(tab = "PLAN") {
  // In Staff Mode, tapping header opens Unified Owner PIN Lock so Malik can switch back to Owner Mode
  if (isStaffMode) {
    showPinOverlay("Enter 4-Digit Owner PIN to unlock Owner Mode", "OWNER");
    return;
  }
  isStaffCodeRevealed = false;
  isUpiPinEditorOpen = false;
  isCloudBackupEditorOpen = false;
  isBillChargesEditorOpen = false;
  // Render data and activate tab BEFORE opening modal so there is ZERO blank flash or jump!
  renderProfileModal();
  switchProfileTab(tab, true);
  openModal("profileModal");
  syncSubscriptionFromServer(false);
}

function switchProfileTab(tab, silent = false) {
  if (!silent) playUiTick();
  ["Plan", "Settings", "Staff"].forEach(t => {
    const tabBtn = document.getElementById("profTab" + t);
    const paneEl = document.getElementById("profPane" + t);
    const isMatch = tab === t.toUpperCase();
    if (tabBtn) tabBtn.className = "profile-seg-opt" + (isMatch ? " active" : "");
    if (paneEl) {
      paneEl.style.display = isMatch ? "flex" : "none";
      if (isMatch && !silent) triggerPaneWave(paneEl);
    }
  });
  if (tab === "PLAN") triggerOneShotWaveSheen(document.querySelector(".plan-status-modern"));
  if (tab === "SETTINGS") {
    const logoutTrack = document.getElementById("settingsLogoutSlideTrack");
    if (logoutTrack && logoutTrack._lgSlideReset) logoutTrack._lgSlideReset();
  }
  syncLiquidGlidingTabs();
}

function toggleSoundMuteMinimal() {
  isAudioMuted = !isAudioMuted;
  localStorage.setItem("dukaanAudioMuted", String(isAudioMuted));
  if (isAudioMuted && "speechSynthesis" in window) window.speechSynthesis.cancel();
  else if (!isAudioMuted) playAddChime();
  renderProfileModal();
}

function toggleOnlineOrderMinimal() {
  const shop = getShop();
  shop.onlineOrdersEnabled = !shop.onlineOrdersEnabled;
  saveState();
  renderTopHeader();
  renderProfileModal();
  playUiTick();
}

function toggleUpiPinEditor() {
  playUiTick();
  isUpiPinEditorOpen = !isUpiPinEditorOpen;
  const el = document.getElementById("upiPinEditorBox");
  if (el) el.style.display = isUpiPinEditorOpen ? "flex" : "none";
  if (isUpiPinEditorOpen) {
    setTimeout(() => document.getElementById("profilePinInput")?.focus(), 80);
  }
}

function toggleCloudBackupEditor() {
  playUiTick();
  isCloudBackupEditorOpen = !isCloudBackupEditorOpen;
  const el = document.getElementById("cloudBackupEditorBox");
  if (el) el.style.display = isCloudBackupEditorOpen ? "flex" : "none";
}

function toggleRevealStaffCode() {
  playUiTick();
  const shop = getShop();
  const today = getTodayKey();
  if (!shop.staffCode || shop.staffCodeDate !== today) {
    speak("Pehle aaj ka code banane ke liye Generate Code dabayein.");
    return;
  }
  isStaffCodeRevealed = !isStaffCodeRevealed;
  renderProfileModal();
}

function renderProfileModal() {
  const shop = getShop();
  const today = getTodayKey();
  const todayDisplay = formatDateDDMMYYYY(today);
  if (shop.staffCodeDate && shop.staffCodeDate !== today) {
    shop.staffCode = "";
    shop.activeStaffDevices = [];
  }

  const logoHtml = renderStoreLogoHtml(shop);
  const logoEl = document.getElementById("profileLogoPreview");
  if (logoEl) logoEl.innerHTML = logoHtml;
  const editLogoEl = document.getElementById("editStoreLogoPreview");
  if (editLogoEl) editLogoEl.innerHTML = logoHtml;

  const nameEl = document.getElementById("profileStoreNameText");
  if (nameEl) nameEl.innerText = shop.name;

  const phoneEl = document.getElementById("profilePhoneText");
  if (phoneEl) {
    const phonePart = OWNER_PHONE ? `${escapeHtml(OWNER_PHONE)} • ` : "";
    phoneEl.innerHTML = `${phonePart}<span id="profileCategoryBadge">${escapeHtml(shop.category || "KIRANA")}</span>`;
  }

  const cityEl = document.getElementById("profileCityText");
  if (cityEl) {
    const parts = [];
    if (shop.city) parts.push(shop.city);
    if (shop.upiId) parts.push(shop.upiId);
    cityEl.innerText = parts.join(" • ");
    cityEl.style.display = parts.length ? "block" : "none";
  }

  const liveDaysLeft = computeLivePlanDaysLeft(shop);
  const planLabel = document.getElementById("activePlanLabel");
  if (planLabel) {
    const isTrialEnded = (!shop.planTier || shop.planTier === "TRIAL") && liveDaysLeft <= 0;
    planLabel.innerText = isTrialEnded ? "Free trial ended" : (shop.planName || "Free trial active");
  }
  const staffQuotaHint = document.getElementById("planStaffQuotaHint");
  if (staffQuotaHint) staffQuotaHint.innerText = `Staff limit: ${shop.maxStaffAllowed || 1} active device(s)`;
  const daysLeftEl = document.getElementById("trialDaysLeftVal");
  if (daysLeftEl) daysLeftEl.innerText = liveDaysLeft;
  renderPlanDotMatrix(liveDaysLeft, shop.planTier);

  const isTrial = !shop.planTier || shop.planTier === "TRIAL";
  ["Starter", "Business", "Pro"].forEach(tier => {
    const card = document.getElementById("planCard" + tier);
    if (card) card.classList.toggle("active-plan", !isTrial && shop.planTier === tier);
  });

  // Minimal Sound Pill Toggle (Matches Online Order & Loyalty Points)
  const sndOn = !isAudioMuted;
  const sndStrip = document.getElementById("soundSettingStrip");
  const sndBtn = document.getElementById("soundMuteIconBtn");
  const sndLabel = document.getElementById("soundMuteLabelText");
  applyColorPaletteUI();
  const langSel = document.getElementById("appLanguageSelect");
  if (langSel) langSel.value = activeAppLang;
  if (sndStrip) sndStrip.className = "setting-row-modern" + (sndOn ? "" : " is-off");
  if (sndBtn) {
    sndBtn.className = "state-pill-toggle" + (sndOn ? " is-on" : "");
    sndBtn.innerText = sndOn ? "ON" : "OFF";
  }
  if (sndLabel) {
    sndLabel.innerText = t("set_sound", "Sound");
    sndLabel.style.color = "";
  }

  // Minimal Online Order Toggle
  const onOrder = !!shop.onlineOrdersEnabled;
  const onOrderStrip = document.getElementById("onlineOrderStrip");
  const onOrderBtn = document.getElementById("onlineOrderToggleBtn");
  if (onOrderStrip) onOrderStrip.className = "setting-row-modern" + (onOrder ? "" : " is-off");
  if (onOrderBtn) {
    onOrderBtn.className = "state-pill-toggle" + (onOrder ? " is-on" : "");
    onOrderBtn.innerText = onOrder ? "ON" : "OFF";
  }

  // Billing Type
  const bMode = shop.billingTypeMode || "KACHCHA";
  const bSel = document.getElementById("billingTypeSelect");
  if (bSel) bSel.value = bMode;
  const showGstInputs = bMode === "BOTH" || bMode === "ONLY_GST";
  const gstRow = document.getElementById("gstFieldsRow");
  if (gstRow) gstRow.style.display = showGstInputs ? "grid" : "none";
  const gstinInp = document.getElementById("shopGstinInput");
  if (gstinInp) gstinInp.value = shop.gstin || "";
  const gstRateSel = document.getElementById("shopDefaultGstRate");
  if (gstRateSel) gstRateSel.value = String(shop.defaultGstRate || 5);

  // Loyalty Points Pill Toggle (Exact visual match with Online Order OFF/ON state!)
  const loyOn = !!shop.loyaltyEnabled;
  const loyStrip = document.getElementById("loyaltySettingStrip");
  const loyBtn = document.getElementById("loyaltyToggleBtn");
  if (loyStrip) loyStrip.className = "setting-row-modern stacked" + (loyOn ? "" : " is-off");
  if (loyBtn) {
    loyBtn.className = "state-pill-toggle" + (loyOn ? " is-on" : "");
    loyBtn.innerText = loyOn ? "ON" : "OFF";
  }
  const loyRow = document.getElementById("loyaltyFieldsRow");
  if (loyRow) loyRow.style.display = loyOn ? "grid" : "none";
  const loySpend = document.getElementById("loyaltySpendInput");
  if (loySpend) loySpend.value = shop.loyaltySpendPerPoint || 100;
  const loyPts = document.getElementById("loyaltyEarnPtsInput");
  if (loyPts) loyPts.value = shop.loyaltyEarnPts || 2;

  // Clean App Lock (4-Digit PIN) Summary + Lock Now / Change PIN / Remove Buttons
  const hasPin = !!(shop.appPin && shop.appPin.length === 4);
  const pinInp = document.getElementById("profilePinInput");
  if (pinInp) pinInp.value = shop.appPin || "";
  const upiSum = document.getElementById("upiPinSummaryText");
  if (upiSum) upiSum.innerText = hasPin ? "PIN: Active (4-Digit Lock)" : "PIN: Not Set";
  const setPinBtn = document.getElementById("settingsSetPinBtn");
  if (setPinBtn) setPinBtn.innerText = hasPin ? "Change PIN" : "Set PIN";
  const removePinBtn = document.getElementById("removePinBtn");
  if (removePinBtn) removePinBtn.style.display = hasPin ? "inline-flex" : "none";
  const upiBox = document.getElementById("upiPinEditorBox");
  if (upiBox) upiBox.style.display = isUpiPinEditorOpen ? "flex" : "none";

  // Cloud & Backup Summary
  const owPhInp = document.getElementById("ownerPhoneInput");
  if (owPhInp) owPhInp.value = OWNER_PHONE;
  const cloudSum = document.getElementById("cloudBackupSummaryText");
  if (cloudSum) cloudSum.innerText = OWNER_PHONE ? `Mobile: ${OWNER_PHONE}` : "Link mobile number for cloud sync";
  const cloudBox = document.getElementById("cloudBackupEditorBox");
  if (cloudBox) cloudBox.style.display = isCloudBackupEditorOpen ? "flex" : "none";
  const chgBox = document.getElementById("billChargesEditorBox");
  if (chgBox) chgBox.style.display = isBillChargesEditorOpen ? "flex" : "none";
  renderBillChargesSettingsList();

  // Bill Image UPI QR Rule
  const qrMode = getBillQrRuleMode();
  const qrSel = document.getElementById("billQrModeSelect");
  if (qrSel) qrSel.value = qrMode;
  const qrSumEl = document.getElementById("billQrRuleSummaryText");
  if (qrSumEl) {
    const qrLabels = {
      OFF: "Off • Shows clean PAID ✓ badge",
      UDHAAR: "Credit bills only • Scan to Pay",
      ONLINE_UDHAAR: "Online & Credit bills",
      ALL: "All bills (Cash, Online & Credit)"
    };
    qrSumEl.innerText = qrLabels[qrMode] || qrLabels.UDHAAR;
  }


  // Smart Voice Calculator Mode & Speaking Order (v29)
  const cvMode = getCalcVoiceMode();
  const cvOrder = getCalcVoiceOrder();
  const cvSel = document.getElementById("calcVoiceModeSelect");
  if (cvSel) cvSel.value = cvMode;
  const cvOrderSel = document.getElementById("calcVoiceOrderSelect");
  if (cvOrderSel) cvOrderSel.value = cvOrder;
  const cvOrderRow = document.getElementById("calcVoiceOrderRow");
  if (cvOrderRow) cvOrderRow.style.display = cvMode === "SIMPLE" ? "none" : "flex";
  const cvSum = document.getElementById("calcVoiceModeSummaryText");
  if (cvSum) {
    const modeLabels = {
      SIMPLE: "Simple • Speak 1 item at a time",
      MULTI_ITEM: "Fast Multi-Item • Speak multiple items continuously",
      LOCK_BURST: cvOrder === "QTY_RATE"
        ? "Lock-Name Burst • Qty × Rate (3 × 250)"
        : "Lock-Name Burst • Rate × Qty (250 × 3)"
    };
    cvSum.innerText = modeLabels[cvMode] || modeLabels.SIMPLE;
  }

  // Step 2: Optional Cloud AI Fallback Settings
  const cVoiceMode = getCloudVoiceMode();
  const cVisOn = shop.cloudVisionEnabled !== false;
  const cVoiceSel = document.getElementById("cloudVoiceModeSelect");
  if (cVoiceSel) cVoiceSel.value = cVoiceMode;
  const cVisBtn = document.getElementById("cloudVisionToggleBtn");
  if (cVisBtn) {
    cVisBtn.className = "state-pill-toggle" + (cVisOn ? " is-on" : "");
    cVisBtn.innerText = cVisOn ? "ON" : "OFF";
  }
  const cSum = document.getElementById("cloudAiSummaryText");
  if (cSum) {
    const vTxt = cVoiceMode === "OFF"
      ? "Voice: Browser Free"
      : (cVoiceMode === "SARVAM" ? "Hold Mic: Sarvam" : (cVoiceMode === "GROQ" ? "Hold Mic: Groq" : "Hold Mic: Auto Cloud"));
    cSum.innerText = `${vTxt} • Vision: ${cVisOn ? "Gemini Fallback" : "Local OCR Only"}`;
  }

  // Per-Day Staff Code (DD-MM-YYYY date + Eye / Eye-Off SVG icon)
  const codeValidToday = shop.staffCode && shop.staffCodeDate === today;
  const codeBox = document.getElementById("generatedStaffCodeBox");
  const eyeBtn = document.getElementById("revealStaffCodeBtn");
  const showingCode = !!(codeValidToday && isStaffCodeRevealed);
  if (codeBox) codeBox.innerText = showingCode ? shop.staffCode : "******";
  if (eyeBtn) eyeBtn.innerHTML = showingCode ? EYE_OFF_SVG : EYE_OPEN_SVG;

  const codeDateLbl = document.getElementById("staffCodeDateLabel");
  if (codeDateLbl) {
    codeDateLbl.innerText = codeValidToday
      ? `Active for today (${todayDisplay}) • Auto-expires at midnight`
      : `Generate today's (${todayDisplay}) staff code (valid 1 day)`;
  }

  const devs = (shop.activeStaffDevices || []).filter(d => d.date === today);
  const maxS = shop.maxStaffAllowed || 1;
  const quotaBadge = document.getElementById("staffQuotaCounterBadge");
  if (quotaBadge) quotaBadge.innerText = `${devs.length} / ${maxS} Active`;
  const devList = document.getElementById("activeStaffDevicesList");
  if (devList) {
    devList.innerHTML = devs.length === 0
      ? `<small style="color:var(--ink-soft);">No active staff devices today.</small>`
      : devs.map((d, i) => `
        <div class="list-card" style="padding:6px 10px;">
          <span style="font-size:12px; font-weight:800;">📱 ${escapeHtml(d.deviceId)} • <small style="display:inline; color:var(--emerald);">Active Today</small></span>
          <button type="button" class="mini-btn" style="background:var(--crimson-tint); color:var(--crimson); padding:4px 8px; font-size:11px;" onclick="removeStaffDevice(${i})">Remove</button>
        </div>
      `).join("");
  }
}

function openEditStoreProfileModal() {
  const shop = getShop();
  const logoEl = document.getElementById("editStoreLogoPreview");
  if (logoEl) logoEl.innerHTML = renderStoreLogoHtml(shop);
  const nm = document.getElementById("editStoreNameInput");
  if (nm) nm.value = shop.name || "";
  const cat = document.getElementById("editStoreCategorySelect");
  if (cat) cat.value = shop.category || "KIRANA";
  const city = document.getElementById("editStoreCityInput");
  if (city) city.value = shop.city || "";
  const ph = document.getElementById("editStorePhoneInput");
  if (ph) ph.value = OWNER_PHONE || "";
  const upi = document.getElementById("editStoreUpiInput");
  if (upi) upi.value = shop.upiId || "";

  openModal("editStoreProfileModal");
}

function saveStoreProfileModal() {
  const shop = getShop();
  const rawName = (document.getElementById("editStoreNameInput")?.value || "").trim();
  const cat = document.getElementById("editStoreCategorySelect")?.value || "KIRANA";
  const city = toHinglishText((document.getElementById("editStoreCityInput")?.value || "").trim());
  const phRaw = (document.getElementById("editStorePhoneInput")?.value || "").trim();
  const ph = phRaw.replace(/\D/g, "");
  const upi = (document.getElementById("editStoreUpiInput")?.value || "").trim();

  if (!rawName) {
    document.getElementById("editStoreNameInput")?.focus();
    speak("Store name cannot be empty.");
    return;
  }
  if (phRaw && ph.length !== 10) {
    document.getElementById("editStorePhoneInput")?.focus();
    playUndoTone();
    speak("Please enter a valid 10-digit mobile number.");
    return;
  }
  if (upi && (!upi.includes("@") || upi.length < 5)) {
    document.getElementById("editStoreUpiInput")?.focus();
    playUndoTone();
    speak("Please enter a valid UPI ID, e.g. name@okicici.");
    return;
  }

  shop.name = toHinglishText(rawName);
  shop.category = cat;
  shop.city = city;
  shop.upiId = upi;

  if (ph.length === 10) {
    OWNER_PHONE = ph;
    localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
  }

  saveState();
  renderProfileModal();
  renderTopHeader();
  closeModal("editStoreProfileModal");
  playAddChime();
  speak("Store profile saved.");
}

function onBillingTypeSelectChange() {
  const shop = getShop();
  const mode = document.getElementById("billingTypeSelect").value;
  shop.billingTypeMode = mode;
  shop.gstEnabled = mode !== "KACHCHA";
  if (mode === "KACHCHA") shop.currentBillMode = "KACHCHA";
  else if (mode === "ONLY_GST") shop.currentBillMode = "GST";
  saveState();
  renderProfileModal();
  renderBilling();
  renderSalesDataSheet();
  playAddChime();
}

function saveGstSettings() {
  const shop = getShop();
  const mode = document.getElementById("billingTypeSelect").value;
  shop.billingTypeMode = mode;
  shop.gstEnabled = mode !== "KACHCHA";
  shop.gstin = document.getElementById("shopGstinInput").value.trim().toUpperCase();
  shop.defaultGstRate = Number(document.getElementById("shopDefaultGstRate").value) || 0;
  saveState();
  renderBilling();
  renderSalesDataSheet();
  playAddChime();
}

function toggleLoyaltyMinimal() {
  const shop = getShop();
  shop.loyaltyEnabled = !shop.loyaltyEnabled;
  saveState();
  renderProfileModal();
  renderBilling();
  playUiTick();
}

function saveLoyaltySettings() {
  const shop = getShop();
  shop.loyaltySpendPerPoint = Math.max(1, Number(document.getElementById("loyaltySpendInput").value) || 100);
  shop.loyaltyEarnPts = Math.max(1, Number(document.getElementById("loyaltyEarnPtsInput").value) || 2);
  saveState();
  renderProfileModal();
  renderBilling();
  playAddChime();
}

function saveShopUpiAndPin() {
  const shop = getShop();
  const pinVal = (document.getElementById("profilePinInput")?.value || "").replace(/\D/g, "");
  if (pinVal.length !== 4) {
    document.getElementById("profilePinInput")?.focus();
    speak("Please enter a 4-digit PIN.");
    return;
  }
  const applyNewPin = () => {
    shop.appPin = pinVal;
    isUpiPinEditorOpen = false;
    saveState();
    renderTopHeader();
    renderProfileModal();
    playAddChime();
    speak("4-digit App PIN saved.");
  };
  if (shop.appPin && shop.appPin.length === 4 && shop.appPin !== pinVal) {
    openOwnerPinVerifyModal("Verify Current PIN", "Enter your current 4-Digit Owner PIN to change it", applyNewPin);
    return;
  }
  applyNewPin();
}

function clearShopAppPin() {
  const shop = getShop();
  const doRemovePin = () => {
    shop.appPin = "";
    isUpiPinEditorOpen = false;
    saveState();
    renderTopHeader();
    renderProfileModal();
    playUndoTone();
    speak("App PIN removed.");
  };
  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal("Verify Current PIN", "Enter your current 4-Digit Owner PIN to remove App Lock", doRemovePin);
    return;
  }
  openAppConfirmModal({
    title: "Remove App PIN?",
    message: "Without a 4-Digit PIN, the app will open directly without lock.",
    confirmText: "Remove PIN",
    danger: true,
    onConfirm: doRemovePin
  });
}

function handleStoreLogoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 96, (u) => {
    getShop().logo = u;
    saveState();
    renderProfileModal();
    renderTopHeader();
    playAddChime();
  });
}

function computeLivePlanDaysLeft(shop = getShop()) {
  if (!shop) return 0;
  if (shop.planExpiresAt) {
    const todayMs = new Date(getTodayKey() + "T00:00:00").getTime();
    const expMs = new Date(shop.planExpiresAt + "T00:00:00").getTime();
    if (!isNaN(todayMs) && !isNaN(expMs)) {
      const diff = Math.max(0, Math.ceil((expMs - todayMs) / (24 * 60 * 60 * 1000)));
      shop.daysLeft = diff;
      return diff;
    }
  }
  return Math.max(0, Number(shop.daysLeft) || 0);
}

function activateSubscriptionPlan(planTier, daysToAdd, staffLimit) {
  const s = getShop();
  // Production SaaS Security Guard: when connected to live Firebase Auth, plans activate ONLY via server Razorpay webhook!
  if (db && isOwnerFirebaseAuthed()) {
    const uid = auth.currentUser.uid;
    const msg = `Hi DukaanSathi Team, please activate ${planTier} Plan (${daysToAdd} days, ${staffLimit} staff) for Store: ${s.name} (Mobile: ${OWNER_PHONE}, UID: ${uid}).`;
    openAppConfirmModal({
      title: `Upgrade to ${planTier} Plan`,
      message: `Paid plans activate securely via server payment verification (Razorpay). Tap Continue to complete payment or contact support with your Store ID.`,
      confirmText: "Continue",
      onConfirm: () => {
        safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(msg)}`);
        setTimeout(() => syncSubscriptionFromServer(true), 4000);
      }
    });
    return;
  }

  // Local / Offline Demo Sandbox Fallback (when Firebase is not configured)
  const baseDays = computeLivePlanDaysLeft(s);
  const nextDays = baseDays + (Number(daysToAdd) || 30);
  const exp = new Date(getTodayKey() + "T00:00:00");
  exp.setDate(exp.getDate() + nextDays);
  s.planTier = planTier;
  s.planName = `${planTier} Plan active`;
  s.daysLeft = nextDays;
  s.planExpiresAt = exp.toISOString().slice(0, 10);
  s.maxStaffAllowed = staffLimit;
  s.subscriptionActive = true;
  if (planTier === "Business" || planTier === "Pro") {
    s.billingTypeMode = "BOTH";
    s.gstEnabled = true;
    s.loyaltyEnabled = true;
  }
  recordStoreAuditLog("PLAN_ACTIVATED", { planTier, daysToAdd, staffLimit });
  saveState();
  renderProfileModal();
  renderTopHeader();
  playSuccessChord();
  speak(`${planTier} plan activate ho gaya (${staffLimit} staff limit).`);
}

function removeStaffDevice(idx) {
  const shop = getShop();
  shop.activeStaffDevices.splice(idx, 1);
  saveState();
  renderProfileModal();
  playUndoTone();
}

function openLogoutConfirmModal(fromSlider = false) {
  const shop = getShop();
  const executeLogout = async () => {
    if (db && navigator.onLine && OWNER_PHONE && OWNER_PHONE.length === 10) {
      try { await syncToCloud(); } catch (e) {}
    }
    if (OWNER_PHONE && OWNER_PHONE.length === 10 && getShop().isRegistered) {
      try {
        localStorage.setItem("dukaanStoreCache_" + OWNER_PHONE, JSON.stringify(buildLightweightStorageCopy()));
      } catch (e) {}
    }
    clearCartDraft();
    localStorage.removeItem("dukaanSathiState");
    localStorage.removeItem("dukaanIsStaffMode");
    localStorage.removeItem("dukaanStaffSessionDate");
    localStorage.removeItem("dukaanManualLocked");
    if (auth && auth.currentUser) {
      try { await auth.signOut(); } catch (e) {}
    }
    isStaffMode = false;
    OWNER_UID = "";
    STAFF_OWNER_UID = "";
    pendingCounterOwnerPhone = "";
    pendingCounterShopName = "";
    pendingCounterShopLogo = "";
    OWNER_PHONE = "";
    localStorage.removeItem("dukaanOwnerPhone");
    localStorage.removeItem("dukaanOwnerUid");
    localStorage.removeItem("dukaanStaffOwnerUid");
    cleanStaffUrlParams();
    appState = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
    cart = [];
    cartDiscount = 0;
    cartBuyerGstin = "";
    cartChargeValues = {};
    lastSyncFingerprint = "";
    parentModalStack = [];
    closeModal("profileModal");
    renderAll();
    playUndoTone();
    openWelcomeAuth("LOGIN", false);
  };

  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal("Verify Owner PIN", "Enter 4-Digit Owner PIN to log out", executeLogout);
    return;
  }
  if (fromSlider) {
    executeLogout();
    return;
  }
  openAppConfirmModal({
    title: "Logout / Switch Store",
    message: "Your store data stays safe. Slide below to log out and return to the Login screen.",
    confirmText: "Logout",
    slideLabel: "Slide to Logout →",
    danger: true,
    onConfirm: executeLogout
  });
}

async function generateStaffJoiningCode() {
  const shop = getShop();
  if (db && isOwnerFirebaseAuthed()) {
    await syncSubscriptionFromServer(false);
    if (shop.subscriptionActive === false || (Number(shop.maxStaffAllowed) || 0) <= 0) {
      playErrorThump();
      speak("Your plan has expired. Please renew your plan to generate staff codes.");
      switchProfileTab("PLAN");
      return;
    }
  }
  const today = getTodayKey();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const prevCode = shop.staffCode;
  shop.staffCode = code;
  shop.staffCodeDate = today;
  shop.activeStaffDevices = [];
  isStaffCodeRevealed = true;
  saveState();
  renderProfileModal();
  playAddChime();
  speak(`Aaj ka staff code ${code} ban gaya hai.`);
  if (db && isOwnerFirebaseAuthed()) {
    const uid = auth.currentUser.uid;
    const storeCode = encodeStoreCode(OWNER_PHONE);
    try {
      if (prevCode && prevCode !== code && /^\d{6}$/.test(prevCode)) {
        await db.collection("staff_invites").doc(prevCode).delete().catch(() => {});
      }
      await db.collection("staff_invites").doc(code).set({
        ownerUid: uid,
        storeCode,
        shopName: String(shop.name || "My Store"),
        date: today,
        maxStaffAllowed: Number(shop.maxStaffAllowed) || 1,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await db.collection("staff_workspaces").doc(uid).set(
        buildStaffWorkspaceDoc(shop, uid, storeCode)
      );
    } catch (e) {}
  }
}

function getStaffCounterUrl() {
  const base = window.location.href.split("?")[0].split("#")[0];
  const shop = getShop();
  const slug = String((shop && shop.name) || "store")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "store";
  const code = encodeStoreCode(OWNER_PHONE);
  const sn = encodeURIComponent((shop && shop.name) || "Store");
  return code ? `${base}?counter=${slug}.${code}&sn=${sn}` : `${base}?counter=local&sn=${sn}`;
}

function shareStaffCodeWhatsApp() {
  const shop = getShop();
  const today = getTodayKey();
  if (!shop.staffCode || shop.staffCodeDate !== today) {
    speak("Pehle aaj ka naya code banayein.");
    return;
  }
  const counterLink = getStaffCounterUrl();
  const msg = `🔑 *${shop.name} - Staff Counter (${formatDateDDMMYYYY(today)})*\n\n6-Digit Staff Code: *${shop.staffCode}*\n\n📲 Open Counter Lock Screen:\n${counterLink}\n\nNote: Link khol kar aaj ka 6-digit code daalein. Yeh code sirf aaj ke liye valid hai.`;
  safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(msg)}`);
}

let tempCustPhoto = "";
let editingCustId = null;
let lastJamaReceiptMeta = null;

function openAddCustomerModal(custId = null) {
  editingCustId = custId;
  tempCustPhoto = "";
  const titleEl = document.getElementById("addCustomerModalTitle");
  const saveBtn = document.getElementById("saveCustomerBtn");
  const delBtn = document.getElementById("deleteCustomerBtn");
  const vaadaRow = document.getElementById("custVaadaEditRow");
  const vaadaInp = document.getElementById("custVaadaDateInput");

  if (custId) {
    const c = (getShop().customers || []).find(x => x.id === custId);
    if (!c) return;
    if (titleEl) titleEl.innerText = "Edit Customer";
    if (saveBtn) saveBtn.innerText = "Update Customer";
    if (delBtn) delBtn.style.display = isStaffMode ? "none" : "block";
    document.getElementById("custNameInput").value = c.name || "";
    document.getElementById("custPhoneInput").value = (c.phone && c.phone !== "9999999999") ? c.phone : "";
    document.getElementById("custAddressInput").value = c.address || "";
    const cgEl = document.getElementById("custGstinInput");
    if (cgEl) cgEl.value = c.gstin || "";
    tempCustPhoto = c.photo || "";
    document.getElementById("custPhotoPreview").innerHTML = c.photo ? `<img src="${c.photo}" />` : "🤳";
    if (vaadaRow && vaadaInp) {
      vaadaRow.style.display = "flex";
      vaadaInp.value = c.vaadaDate || "";
    }
  } else {
    if (titleEl) titleEl.innerText = "+ New Customer";
    if (saveBtn) saveBtn.innerText = "Save Customer";
    if (delBtn) delBtn.style.display = "none";
    document.getElementById("custNameInput").value = "";
    document.getElementById("custPhoneInput").value = "";
    document.getElementById("custAddressInput").value = "";
    const cgEl = document.getElementById("custGstinInput");
    if (cgEl) cgEl.value = "";
    document.getElementById("custPhotoPreview").innerHTML = "🤳";
    if (vaadaRow && vaadaInp) {
      vaadaRow.style.display = "none";
      vaadaInp.value = "";
    }
  }
  openModal("addCustomerModal");
}

function handleCustomerPhotoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 96, (u) => {
    tempCustPhoto = u;
    document.getElementById("custPhotoPreview").innerHTML = `<img src="${u}" />`;
  });
}

function saveNewCustomer() {
  const nm = toHinglishText((document.getElementById("custNameInput")?.value || "").trim());
  const phRaw = (document.getElementById("custPhoneInput")?.value || "").replace(/\D/g, "");
  const ph = phRaw.length >= 10 ? phRaw.slice(-10) : "";
  const ad = toHinglishText((document.getElementById("custAddressInput")?.value || "").trim());
  if (!nm) {
    document.getElementById("custNameInput")?.focus();
    return;
  }

  const shop = getShop();
  if (editingCustId) {
    const c = (shop.customers || []).find(x => x.id === editingCustId);
    if (c) {
      c.name = nm;
      c.phone = ph;
      c.address = ad;
      c.gstin = String(document.getElementById("custGstinInput")?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
      if (tempCustPhoto) c.photo = tempCustPhoto;
      const vd = (document.getElementById("custVaadaDateInput")?.value || "").trim();
      c.vaadaDate = vd;
      markCustomerCloudDirty(c.id);
    }
    const editedId = editingCustId;
    editingCustId = null;
    saveState();
    closeModal("addCustomerModal");
    renderUnifiedCustomers();
    playAddChime();
    if (activePassbookCustId === editedId) openCustomerMemoryModal(editedId);
    return;
  }

  const newCustId = "c_" + Date.now();
  const newCustGstin = String(document.getElementById("custGstinInput")?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  shop.customers.unshift({
    id: newCustId,
    name: nm,
    phone: ph,
    address: ad,
    gstin: newCustGstin,
    emoji: "🧑",
    photo: tempCustPhoto,
    balance: 0,
    vaadaDate: "",
    points: 0,
    totalSpend: 0,
    visits: 0,
    pastItems: [],
    ledger: []
  });
  markCustomerCloudDirty(newCustId);
  saveState();
  closeModal("addCustomerModal");
  renderUnifiedCustomers();
  playAddChime();
}

function requestDeleteEditingCustomer(fromSlider = false) {
  if (isStaffMode || !editingCustId) return;
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === editingCustId);
  if (!c) return;
  const doDelete = () => {
    markCustomerCloudDeleted(c.id);
    shop.customers = (shop.customers || []).filter(x => x.id !== c.id);
    editingCustId = null;
    activePassbookCustId = null;
    saveState();
    closeModal("addCustomerModal");
    closeModal("customerMemoryModal");
    renderAll();
    playDeleteSweepSound();
  };
  if (shop.appPin && shop.appPin.length === 4) {
    openOwnerPinVerifyModal("Confirm Delete", `Enter 4-Digit Owner PIN to delete "${c.name}"`, doDelete);
    return;
  }
  if (fromSlider) {
    doDelete();
    return;
  }
  openAppConfirmModal({
    title: "Delete Customer?",
    message: `"${c.name}" (Due ₹${c.balance || 0}) will be permanently removed.`,
    confirmText: "Delete",
    slideLabel: "Slide to Delete Customer →",
    danger: true,
    onConfirm: doDelete
  });
}

function openJamaModal(id) {
  activeJamaCustId = id;
  lastJamaReceiptMeta = null;
  const c = (getShop().customers || []).find(x => x.id === id);
  if (!c) return;
  document.getElementById("jamaCustomerTitle").innerText = c.name;
  document.getElementById("jamaAmountInput").value = "";
  const noteInp = document.getElementById("jamaNoteInput");
  if (noteInp) noteInp.value = "";

  const entrySec = document.getElementById("jamaEntrySection");
  const doneSec = document.getElementById("jamaDoneSection");
  if (entrySec) entrySec.style.display = "flex";
  if (doneSec) doneSec.style.display = "none";

  const qRow = document.getElementById("jamaQuickFillRow");
  const dueTxt = document.getElementById("jamaDueHintText");
  const fullChip = document.getElementById("jamaFullAmtChip");
  if (qRow && dueTxt && fullChip) {
    if (c.balance > 0) {
      qRow.style.display = "flex";
      dueTxt.innerText = `Total Due: ₹ ${c.balance}`;
      fullChip.innerText = `Full ₹${c.balance}`;
    } else {
      qRow.style.display = "none";
    }
  }

  openModal("jamaModal");
  setTimeout(() => document.getElementById("jamaAmountInput")?.focus(), 140);
}

function fillFullJamaAmount() {
  playUiTick();
  const c = (getShop().customers || []).find(x => x.id === activeJamaCustId);
  if (!c || !c.balance) return;
  const inp = document.getElementById("jamaAmountInput");
  if (inp) inp.value = c.balance;
}

function confirmJamaPayment(mode) {
  const amt = parseFloat(document.getElementById("jamaAmountInput")?.value);
  if (!amt || isNaN(amt) || amt <= 0) {
    document.getElementById("jamaAmountInput")?.focus();
    return;
  }
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === activeJamaCustId);
  if (!c) return;

  const cleanAmt = round2Money(amt);
  const note = toHinglishText((document.getElementById("jamaNoteInput")?.value || "").trim());
  c.balance = Math.max(0, round2Money((c.balance || 0) - cleanAmt));
  if (c.balance <= 0) c.vaadaDate = "";

  if (mode === "ONLINE") shop.onlineVasooliToday = round2Money((shop.onlineVasooliToday || 0) + cleanAmt);
  else shop.cashVasooliToday = round2Money((shop.cashVasooliToday || 0) + cleanAmt);

  pushCustomerLedgerEntry(c, {
    type: "JAMA",
    mode: mode === "ONLINE" ? "Online" : "Cash",
    amount: cleanAmt,
    note: note || (mode === "ONLINE" ? "Online Jama" : "Cash Jama")
  });

  lastJamaReceiptMeta = {
    custName: c.name,
    custPhone: c.phone,
    amount: cleanAmt,
    mode: mode === "ONLINE" ? "Online (UPI)" : "Cash",
    remaining: c.balance
  };

  saveState();
  renderUnifiedCustomers();
  renderGalla();
  renderSalesDataSheet();
  playSuccessChord();

  // Switch seamlessly inside the same drawer to 1-Tap WhatsApp Receipt confirmation
  const entrySec = document.getElementById("jamaEntrySection");
  const doneSec = document.getElementById("jamaDoneSection");
  const doneTitle = document.getElementById("jamaDoneTitle");
  const doneSub = document.getElementById("jamaDoneSub");
  if (entrySec && doneSec) {
    entrySec.style.display = "none";
    doneSec.style.display = "flex";
    if (doneTitle) doneTitle.innerText = `₹ ${cleanAmt} (${mode === "ONLINE" ? "Online" : "Cash"}) Received`;
    if (doneSub) doneSub.innerText = c.balance > 0 ? `Remaining due for ${c.name}: ₹ ${c.balance}` : `${c.name}'s account is fully cleared!`;
  } else {
    closeModal("jamaModal");
  }
  speak(`Received ₹${cleanAmt} from ${c.name}.`);
}

function shareLastJamaReceiptWhatsApp() {
  if (!lastJamaReceiptMeta) return;
  const shop = getShop();
  const m = lastJamaReceiptMeta;
  const ph = (m.custPhone && m.custPhone.length === 10 && m.custPhone !== "9999999999") ? "91" + m.custPhone : "";
  const statusLine = m.remaining > 0 ? `Baki Rakam: *₹${m.remaining}*` : `Hisaab: *Clear ✓*`;
  const msg = `✅ *${shop.name} - Jama Parchi*\nNamaste ${m.custName} ji,\nAapke *₹${m.amount}* (${m.mode}) jama ho gaye hain.\n${statusLine}\nDhanyavaad!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
  closeModal("jamaModal");
}

function sendWhatsAppReminder(id) {
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === id);
  if (!c) return;
  const ph = (c.phone && c.phone.length === 10 && c.phone !== "9999999999") ? "91" + c.phone : "";
  const upiLine = hasValidStoreUpi() ? `\n💳 UPI Pay: ${(shop.upiId || "").trim()}` : "";
  const vaadaLine = c.vaadaDate ? `\n📅 Vaada Tarikh: ${formatDateDDMMYYYY(c.vaadaDate)}` : "";
  const msg = `Namaste ${c.name} ji,\n*${shop.name}* par aapka *₹${c.balance}* udhaar baki hai.${vaadaLine}${upiLine}\nDhanyavaad!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
}

function openParchaModal() {
  document.getElementById("parchaImgPreview").style.display = "none";
  document.getElementById("parchaQuickRestockList").innerHTML = getShop().products.slice(0, 120).map(p => `<div class="list-card" style="padding:8px 10px;"><div class="card-info"><h4>${escapeHtml(p.name)}</h4><small>Stock: ${p.stock}</small></div><div class="card-actions"><button type="button" class="mini-btn jama" onclick="adjustStock('${escapeHtml(p.id)}', 10)">+10</button><button type="button" class="mini-btn wa" onclick="adjustStock('${escapeHtml(p.id)}', 20)">+20</button></div></div>`).join("");
  openModal("parchaScanModal");
}
function handleParchaPhoto(ev) { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = (e) => { const im = document.getElementById("parchaImgPreview"); im.src = e.target.result; im.style.display = "block"; }; r.readAsDataURL(f); }
function adjustStock(id, d) { const p = getShop().products.find(x => x.id === id); if (p) { p.stock += d; saveState(); openParchaModal(); renderAll(); } }

let activeInsightsTab = "SELLING"; // "SELLING" | "PROFIT" | "DEAD"

function computeStoreStockValuation(shop = getShop()) {
  const products = Array.isArray(shop.products) ? shop.products : [];
  let sellValue = 0;
  let costValue = 0;
  let lowCount = 0;
  let outCount = 0;
  let deadCount = 0;
  let missingBuyCount = 0;

  products.forEach(p => {
    const qty = Math.max(0, Number(p.stock) || 0);
    const sell = Math.max(0, Number(p.sell) || 0);
    const buy = Math.max(0, Number(p.buy) || 0);
    sellValue += qty * sell;
    if (buy > 0) costValue += qty * buy;
    else if (qty > 0) missingBuyCount++;
    if (qty === 0) outCount++;
    else if (qty <= (p.alertLimit || 5)) lowCount++;
    if (qty > 0 && !(Number(p.soldCount) > 0)) deadCount++;
  });

  return {
    skuCount: products.length,
    sellValue: Math.round(sellValue),
    costValue: Math.round(costValue),
    lowCount,
    outCount,
    deadCount,
    missingBuyCount
  };
}

function renderSalesStockValueStrip() {
  const card = document.getElementById("salesStockValueCard");
  if (!card) return;
  const shop = getShop();
  const sv = computeStoreStockValuation(shop);

  if (isStaffMode || sv.skuCount === 0) {
    card.style.display = "none";
    return;
  }

  card.style.display = "flex";
  const sellEl = document.getElementById("salesStockSellVal");
  const costEl = document.getElementById("salesStockCostSub");
  const alertBtn = document.getElementById("salesStockAlertPill");

  if (sellEl) sellEl.innerText = "₹ " + sv.sellValue.toLocaleString("en-IN");
  if (costEl) {
    if (appState.hideProfit) costEl.innerText = "Cost ₹ ****";
    else if (sv.costValue > 0) costEl.innerText = `Cost ₹ ${sv.costValue.toLocaleString("en-IN")}`;
    else costEl.innerText = `${sv.skuCount} items`;
  }
  if (alertBtn) {
    const alerts = sv.lowCount + sv.outCount;
    if (alerts > 0) {
      alertBtn.style.display = "inline-flex";
      alertBtn.innerText = sv.outCount > 0 ? `Out ${sv.outCount} • Low ${sv.lowCount}` : `Low ${sv.lowCount}`;
    } else {
      alertBtn.style.display = "none";
    }
  }
}

function jumpToLowStockShop() {
  tapHaptic();
  playUiTick();
  lowStockOnlyFilter = true;
  switchBottomTab("shop");
}

function openTop50Modal(initialTab = "SELLING") {
  activeInsightsTab = (isStaffMode && initialTab === "PROFIT") ? "SELLING" : initialTab;
  renderStoreInsightsModal();
  openModal("top50Modal");
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("top50Modal")));
}

function switchInsightsTab(tab) {
  playUiTick();
  if (isStaffMode && tab === "PROFIT") tab = "SELLING";
  activeInsightsTab = ["SELLING", "PROFIT", "DEAD"].includes(tab) ? tab : "SELLING";
  renderStoreInsightsModal();
  syncLiquidGlidingTabs();
}

function toggleDeadStockSaleTag(prodId) {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can change product sale tags.");
    return;
  }
  tapHaptic();
  const shop = getShop();
  const p = (shop.products || []).find(x => x.id === prodId);
  if (!p) return;
  p.tag = p.tag === "CLEARANCE" ? "NONE" : "CLEARANCE";
  saveState();
  renderMyShopCatalog();
  renderStoreInsightsModal();
  playAddChime();
}

function renderStoreInsightsModal() {
  const shop = getShop();
  const sv = computeStoreStockValuation(shop);

  // Stock Valuation Summary inside Insights (Owner-Only)
  const stockBox = document.getElementById("insightsStockSummaryBox");
  if (stockBox) {
    if (isStaffMode) {
      stockBox.style.display = "none";
    } else {
      stockBox.style.display = "grid";
      const costStr = appState.hideProfit ? "₹ ****" : (sv.costValue > 0 ? `₹${sv.costValue.toLocaleString("en-IN")}` : "—");
      stockBox.innerHTML = `
        <div class="insights-stat-box">
          <small>Sell Value</small>
          <strong>₹${sv.sellValue.toLocaleString("en-IN")}</strong>
        </div>
        <div class="insights-stat-box is-emerald">
          <small>Buy Cost</small>
          <strong>${costStr}</strong>
        </div>
        <div class="insights-stat-box ${(sv.lowCount + sv.outCount) > 0 ? 'is-crimson' : ''}" onclick="closeModal('top50Modal'); jumpToLowStockShop();" style="cursor:pointer;">
          <small>Low / Out</small>
          <strong>${sv.lowCount} / ${sv.outCount}</strong>
        </div>
      `;
    }
  }

  // Tabs visibility & active state
  const profTab = document.getElementById("insightTabProfit");
  if (profTab) profTab.style.display = isStaffMode ? "none" : "flex";
  const tabBar = document.getElementById("insightsTabBar");
  if (tabBar) tabBar.style.gridTemplateColumns = isStaffMode ? "repeat(2, 1fr)" : "repeat(3, 1fr)";

  const map = { SELLING: "insightTabSelling", PROFIT: "insightTabProfit", DEAD: "insightTabDead" };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === activeInsightsTab);
  });

  const noteEl = document.getElementById("insightsSubNote");
  const listEl = document.getElementById("topSellingList");
  const products = Array.isArray(shop.products) ? shop.products : [];

  if (activeInsightsTab === "SELLING") {
    const sorted = [...products]
      .filter(p => (Number(p.soldCount) || 0) > 0)
      .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
      .slice(0, 30);
    if (noteEl) noteEl.innerText = sorted.length ? `Top ${sorted.length} best-selling items` : "Top selling items will appear once bills are created";
    listEl.innerHTML = !sorted.length
      ? `<div class="parchi-empty">No sales data recorded yet.</div>`
      : sorted.map((p, i) => {
        const rev = Math.round((p.soldCount || 0) * (p.sell || 0));
        return `
          <div class="insight-row">
            <span class="insight-rank ${i < 3 ? 'top' : ''}">#${i + 1}</span>
            <div class="insight-main">
              <div class="insight-name">${escapeHtml(p.name)}</div>
              <div class="insight-meta">Rate ₹${p.sell} • Stock ${p.stock} ${escapeHtml(p.unit || "Pcs")}</div>
            </div>
            <div class="insight-right">
              <span class="insight-val">${p.soldCount} sold</span>
              <span class="insight-sub">₹${rev.toLocaleString("en-IN")}</span>
            </div>
          </div>
        `;
      }).join("");
    return;
  }

  if (activeInsightsTab === "PROFIT") {
    const withMargin = products
      .filter(p => (Number(p.buy) || 0) > 0 && (Number(p.sell) || 0) > (Number(p.buy) || 0))
      .map(p => {
        const unitProfit = round2Money(p.sell - p.buy);
        const marginPct = Math.round((unitProfit / p.sell) * 100);
        const earned = Number(p.totalProfitEarned) || Math.round(unitProfit * (Number(p.soldCount) || 0));
        return { p, unitProfit, marginPct, earned };
      })
      .sort((a, b) => (b.earned - a.earned) || (b.unitProfit - a.unitProfit))
      .slice(0, 30);

    if (noteEl) noteEl.innerText = withMargin.length
      ? "Profit & margin % for items with Buy Price set"
      : "Add Buy Price to items to see profit insights here";

    listEl.innerHTML = !withMargin.length
      ? `<div class="parchi-empty">No items have a Buy Price set yet.</div>`
      : withMargin.map((x, i) => `
          <div class="insight-row">
            <span class="insight-rank ${i < 3 ? 'top' : ''}">#${i + 1}</span>
            <div class="insight-main">
              <div class="insight-name">${escapeHtml(x.p.name)}</div>
              <div class="insight-meta">+₹${x.unitProfit}/${escapeHtml(x.p.unit || "Pcs")} (${x.marginPct}% margin) • Sold ${x.p.soldCount || 0}</div>
            </div>
            <div class="insight-right">
              <span class="insight-val profit">${appState.hideProfit ? '₹ ****' : '₹' + x.earned.toLocaleString("en-IN")}</span>
              <span class="insight-sub">earned</span>
            </div>
          </div>
        `).join("");
    return;
  }

  // DEAD STOCK: Stock > 0 but 0 sold -> helps free up cash with 1-tap Clearance Sale tag!
  const dead = products
    .filter(p => (Number(p.stock) || 0) > 0 && !(Number(p.soldCount) > 0))
    .map(p => ({ p, lockedVal: Math.round((Number(p.stock) || 0) * ((Number(p.buy) || 0) > 0 ? Number(p.buy) : (Number(p.sell) || 0))) }))
    .sort((a, b) => b.lockedVal - a.lockedVal)
    .slice(0, 30);

  const totalLocked = dead.reduce((s, d) => s + d.lockedVal, 0);
  if (noteEl) noteEl.innerText = dead.length
    ? `${dead.length} unsold items • ₹${totalLocked.toLocaleString("en-IN")} tied up in stock`
    : "Great! No dead stock found";

  listEl.innerHTML = !dead.length
    ? `<div class="parchi-empty">All stocked items are moving well!</div>`
    : dead.map((d, i) => {
      const isSale = d.p.tag === "CLEARANCE";
      const safePid = escapeHtml(d.p.id);
      return `
        <div class="insight-row">
          <span class="insight-rank">${i + 1}</span>
          <div class="insight-main">
            <div class="insight-name">${escapeHtml(d.p.name)}</div>
            <div class="insight-meta">Stock ${d.p.stock} ${escapeHtml(d.p.unit || "Pcs")} • Value ₹${d.lockedVal.toLocaleString("en-IN")}</div>
          </div>
          ${isStaffMode ? "" : `<button type="button" class="dead-sale-chip ${isSale ? 'is-active' : ''}" onclick="toggleDeadStockSaleTag('${safePid}')">${isSale ? 'SALE ✓' : '+ Sale'}</button>`}
        </div>
      `;
    }).join("");
}

/* ==================== 1-TAP EXCEL / CA-READY CSV EXPORT (UTF-8 BOM) ==================== */
function csvEscapeCell(val) {
  let s = String(val === undefined || val === null ? "" : val);
  if (/^[=+\-@\t\r]/.test(s) && typeof val !== "number") {
    s = "'" + s;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return '"' + s.split('"').join('""') + '"';
  }
  return s;
}

function exportSalesCsvReport() {
  if (isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can export CSV reports.");
    return;
  }
  tapHaptic();
  const shop = getShop();
  const m = getAggregatedSalesMetrics(salesRangeFilter);
  const periodTag = salesRangeFilter === "TODAY" ? "Today" : (salesRangeFilter === "7D" ? "Last_7_Days" : "Last_30_Days");
  const rows = [];
  const pushRow = (arr) => rows.push(arr.map(csvEscapeCell).join(","));

  // Section 1: Business & Period Summary
  pushRow(["DUKAANSATHI SALES & CA REPORT"]);
  pushRow(["Store Name", shop.name, "GSTIN", shop.gstin || "N/A", "Period", periodTag, "Date", formatDateDDMMYYYY(getTodayKey())]);
  pushRow([]);
  const sumHeaders = ["Total Sales (Rs)", "Cash Sale (Rs)", "Online Sale (Rs)", "Udhaar Sale (Rs)", "Udhaar Vasooli (Rs)", "Expenses (Rs)", "GST Sales (Rs)", "Total GST Tax (Rs)", "Bills Count"];
  const sumVals = [m.sales, m.cash, m.online, m.udhaar, round2Money(m.cashVasooli + m.onlineVasooli), m.expenses, m.gstSales, m.gstTax, m.billsCount];
  if (!isStaffMode) {
    sumHeaders.push("Net Profit (Rs)");
    sumVals.push(m.profit);
  }
  pushRow(sumHeaders);
  pushRow(sumVals);
  pushRow([]);

  // Section 2: Today's Bills & GST Breakup Register
  pushRow(["BILLS & GST REGISTER (TODAY)"]);
  pushRow(["Bill No", "Date & Time", "Type", "Mode", "Customer", "Phone", "Buyer GSTIN", "HSN Codes", "Items", "Subtotal", "Extra Charges", "Round/Discount", "Taxable Value", "CGST", "SGST", "Total GST", "Grand Total"]);
  (shop.billsToday || []).forEach(b => {
    const chgNet = round2Money((b.appliedCharges || []).reduce((s, c) => s + (Number(c.delta) || 0), 0));
    const sub = b.subtotal !== undefined ? b.subtotal : b.total;
    const taxVal = b.isGst && b.gstBreakdown ? b.gstBreakdown.taxable : b.total;
    const cgst = b.isGst && b.gstBreakdown ? b.gstBreakdown.cgst : 0;
    const sgst = b.isGst && b.gstBreakdown ? b.gstBreakdown.sgst : 0;
    const totGst = b.isGst && b.gstBreakdown ? b.gstBreakdown.totalTax : 0;
    pushRow([
      b.billNo || "",
      b.time || "",
      b.isGst ? "GST" : "KACHCHA",
      b.mode || "CASH",
      b.customerName || "Walk-in",
      (b.customerPhone && b.customerPhone !== "9999999999") ? b.customerPhone : "",
      b.buyerGstin || "",
      Array.from(new Set((b.items || []).map(i => i.hsn).filter(Boolean))).join(" / "),
      (b.items || []).length,
      sub,
      chgNet,
      round2Money(b.discount || 0),
      taxVal,
      cgst,
      sgst,
      totGst,
      b.total || 0
    ]);
  });
  pushRow([]);

  // Section 3: Daily Archived Summary (for 7D / 30D CA tracking)
  const histSlice = salesRangeFilter === "TODAY" ? [] : (shop.dailyHistory || []).slice(0, salesRangeFilter === "7D" ? 6 : 29);
  if (histSlice.length > 0) {
    pushRow(["DAILY ARCHIVE HISTORY"]);
    const hCols = ["Date", "Bills", "Sales", "Cash", "Online", "Credit", "Collections", "Expenses", "GST Sales", "GST Tax"];
    if (!isStaffMode) hCols.push("Profit");
    pushRow(hCols);
    histSlice.forEach(d => {
      const r = [
        formatDateDDMMYYYY(d.date),
        d.billsCount || 0,
        d.sales || 0,
        d.cash || 0,
        d.online || 0,
        d.udhaar || 0,
        round2Money((d.cashVasooli || 0) + (d.onlineVasooli || 0)),
        d.expenses || 0,
        d.gstSales || 0,
        d.gstTax || 0
      ];
      if (!isStaffMode) r.push(d.profit || 0);
      pushRow(r);
    });
    pushRow([]);
  }

  // Section 4: Today's Expenses (Kharcha Book)
  const exps = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  if (exps.length > 0) {
    pushRow(["KHARCHA BOOK (TODAY)"]);
    pushRow(["Category", "Note", "Time", "Amount (Rs)"]);
    exps.forEach(e => pushRow([e.category || "Other", e.note || "", e.time || "", e.amount || 0]));
    pushRow([]);
  }

  // Section 5: GST & Bill Audit Trail (Cancelled / Undone / Edited Entries)
  const audits = Array.isArray(shop.auditLog) ? shop.auditLog : [];
  if (audits.length > 0) {
    pushRow(["GST & BILL AUDIT LOG"]);
    pushRow(["Date", "Timestamp", "Action", "Actor", "Bill No", "Mode", "Amount (Rs)", "Details"]);
    audits.slice(0, 100).forEach(a => {
      const det = a.itemName
        ? `${a.itemName}: Rs ${a.oldRate} -> Rs ${a.newRate} (Qty ${a.qty})`
        : (a.customerName ? `${a.customerName}${a.buyerGstin ? " [" + a.buyerGstin + "]" : ""}` : (a.planTier || ""));
      pushRow([formatDateDDMMYYYY(a.date || ""), a.atIso || "", a.action || "", a.actor || "OWNER", a.billNo || "", a.mode || "", a.total || "", det]);
    });
  }

  const csvContent = "\uFEFF" + rows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const slug = (shop.name || "DukaanSathi").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "Store";
  const fileName = `${slug}_Sales_${periodTag}_${getTodayKey()}.csv`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  playSuccessChord();
  speak("Excel aur CA ke liye CSV report download ho gayi.");
}

function toggleProfitMask() { if (!isStaffMode) { appState.hideProfit = !appState.hideProfit; saveState(); renderSalesDataSheet(); } }
function openShareStoreModal() { document.getElementById("shareDirectPhoneInput").value = ""; openModal("shareStoreModal"); }
function encodeStoreCode(phoneRaw) {
  const ph = String(phoneRaw || "").replace(/\D/g, "");
  if (ph.length < 10) return "";
  const num = Number(ph.slice(-10));
  if (!Number.isFinite(num) || num <= 0) return "";
  return num.toString(36);
}
function decodeStoreCode(rawParam) {
  const s = String(rawParam || "").trim();
  if (!s) return "";
  if (/^\d{10,}$/.test(s)) return s.slice(-10);
  const lastDot = s.lastIndexOf(".");
  const codePart = lastDot !== -1 ? s.slice(lastDot + 1) : s;
  if (!/^[a-z0-9]{4,10}$/i.test(codePart)) return "";
  const num = parseInt(codePart.toLowerCase(), 36);
  if (!Number.isFinite(num) || num <= 0) return "";
  const str = String(num).padStart(10, "0");
  return str.length === 10 ? str : "";
}
const getPublicStoreUrl = () => {
  const base = window.location.href.split("?")[0].split("#")[0];
  const shop = getShop();
  const slug = String((shop && shop.name) || "store")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "store";
  const code = encodeStoreCode(OWNER_PHONE);
  return code ? `${base}?s=${slug}.${code}` : base;
};
function shareStoreToDirectNumber() {
  const inp = document.getElementById("shareDirectPhoneInput");
  const num = (inp ? inp.value : "").replace(/\D/g, "");
  const msg = `🛒 *${getShop().name}* - Online Catalog:\n${getPublicStoreUrl()}`;
  if (!num.length) {
    closeModal("shareStoreModal");
    safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(msg)}`);
    return;
  }
  if (num.length < 10) {
    playUndoTone();
    speak("Enter a 10-digit mobile number, or leave it blank to pick any contact on WhatsApp.");
    if (inp) inp.focus();
    return;
  }
  autoUpsertCustomer(num);
  saveState();
  closeModal("shareStoreModal");
  safeOpenExternal(`https://wa.me/91${num}?text=${encodeURIComponent(msg)}`);
}
function shareStoreToWhatsAppGroup() { safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(`🛒 *${getShop().name}* - Online Catalog:\n${getPublicStoreUrl()}`)}`); }

function renderOrdersModal() {
  const shop = getShop();
  document.getElementById("storeOnlineToggle").value = shop.onlineOrdersEnabled ? "ON" : "OFF";
  document.getElementById("storeDeliveryModeSelect").value = shop.deliveryOption || "BOTH";
  const o = Array.isArray(shop.onlineOrdersList) ? shop.onlineOrdersList : [];
  const bar = document.getElementById("onlineOrdersBar");
  const cntLbl = document.getElementById("onlineOrdersCountLbl");
  if (bar) bar.style.display = o.length > 0 ? "flex" : "none";
  if (cntLbl) cntLbl.innerText = `${o.length} pending order${o.length === 1 ? "" : "s"}`;

  document.getElementById("onlineOrdersList").innerHTML = !o.length
    ? `<div class="parchi-empty">No pending online orders.</div>`
    : o.map((x, idx) => `
      <div class="list-card" style="padding:8px 10px;">
        <div class="card-info">
          <h4>${escapeHtml(x.customer || "Customer")} • ₹${round2Money(x.total || 0)}</h4>
          <small>${escapeHtml(x.mode || "HOME")} • ${escapeHtml(x.time || "")}</small>
        </div>
        <button type="button" class="v45-order-done-btn" onclick="completeOnlineOrder(${idx})">Done ✓</button>
      </div>
    `).join("");
}

function completeOnlineOrder(idx) {
  const shop = getShop();
  if (!Array.isArray(shop.onlineOrdersList) || !shop.onlineOrdersList[idx]) return;
  tapHaptic();
  playAddChime();
  shop.onlineOrdersList.splice(idx, 1);
  shop.onlineOrdersCount = shop.onlineOrdersList.length;
  saveState();
  renderTopHeader();
  renderOrdersModal();
}

function clearAllOnlineOrders() {
  const shop = getShop();
  if (!Array.isArray(shop.onlineOrdersList) || !shop.onlineOrdersList.length) return;
  openAppConfirmModal({
    title: "Clear All Online Orders?",
    message: `Mark all ${shop.onlineOrdersList.length} pending online orders as completed?`,
    confirmText: "Clear All",
    onConfirm: () => {
      shop.onlineOrdersList = [];
      shop.onlineOrdersCount = 0;
      saveState();
      renderTopHeader();
      renderOrdersModal();
      playUndoTone();
    }
  });
}

function updateStoreSettings() {
  const s = getShop();
  s.onlineOrdersEnabled = document.getElementById("storeOnlineToggle").value === "ON";
  s.deliveryOption = document.getElementById("storeDeliveryModeSelect").value;
  saveState();
  renderTopHeader();
  renderProfileModal();
}

const HINDI_WORD_MAP = {
  "चीनी": "chini", "तेल": "tel", "नमक": "namak", "पारले": "parle", "आटा": "aata",
  "दूध": "doodh", "साबुन": "sabun", "चाय": "chai", "आलू": "aalu", "प्याज": "pyaz",
  "टमाटर": "tamatar", "हींग": "hing", "बोतल": "bottle", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5",
  "पचास": "50", "सौ": "100", "रुपये": "ka"
};
function normalizeHindiVoice(raw) {
  let t = raw.toLowerCase();
  Object.keys(HINDI_WORD_MAP).forEach(k => { t = t.split(k).join(" " + HINDI_WORD_MAP[k] + " "); });
  return t.replace(/\s+/g, " ").trim();
}

let bannerTimer = null;
function speak(text) {
  const b = document.getElementById("soundboxBanner");
  document.getElementById("soundboxText").innerText = text;
  b.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove("show"), 2800);
  if (!isAudioMuted && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    window.speechSynthesis.speak(u);
  }
}

/* Parent-Child Drawer Stack + Conflict-Free Open/Close + Escape Recovery */
function syncMotionBackdropState() {
  const anyOpen = document.querySelector(".modal-backdrop.open:not(.spotlight-backdrop)");
  const guard = document.getElementById("motionBackdropGuard");
  if (guard) guard.classList.toggle("active", !!anyOpen);
}

function openModal(id) {
  playUiTick();
  const currentOpen = document.querySelector(".modal-backdrop.open:not(.spotlight-backdrop)");
  if (currentOpen && currentOpen.id !== id) {
    if (currentOpen.id === "profileModal" && (id === "planDetailsModal" || id === "featureInfoModal" || id === "editStoreProfileModal" || id === "appConfirmModal" || id === "sampleBillPreviewModal")) {
      if (!parentModalStack.includes("profileModal")) parentModalStack.push("profileModal");
    }
    if (currentOpen.id === "shopItemQuickModal" && id === "appConfirmModal") {
      if (!parentModalStack.includes("shopItemQuickModal")) parentModalStack.push("shopItemQuickModal");
    }
    if (currentOpen.id === "fullBillDrawerModal" && (id === "editCartItemModal" || id === "appConfirmModal")) {
      if (!parentModalStack.includes("fullBillDrawerModal")) parentModalStack.push("fullBillDrawerModal");
    }
    if (currentOpen.id === "customerMemoryModal" && (id === "addCustomerModal" || id === "jamaModal")) {
      if (!parentModalStack.includes("customerMemoryModal")) parentModalStack.push("customerMemoryModal");
    }
    if (currentOpen.id === "supplierTxnModal" && id === "addSupplierModal") {
      if (!parentModalStack.includes("supplierTxnModal")) parentModalStack.push("supplierTxnModal");
    }
    if (currentOpen.id === "productModal" && (id === "shopQrScannerModal" || id === "appConfirmModal")) {
      if (!parentModalStack.includes("productModal")) parentModalStack.push("productModal");
    }
    if (currentOpen.id === "shopQrScannerModal") {
      stopHybridScannerEnginesOnly();
    }
    currentOpen.classList.remove("open");
  }
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("open");
  requestAnimationFrame(() => syncLiquidGlidingTabs(el));
  syncMotionBackdropState();
  if (id === "ordersModal") renderOrdersModal();
}

function closeModal(id) {
  if (id === "calcModal") { stopCalcVoice(false); document.body.classList.remove("calc-spotlight-open"); syncSpotlightScrollLock(); }
  if (id === "productModal") {
    stopProdNameVoice();
    activeBarcodeLookupToken++;
    tempProdBarcode = "";
    parentModalStack = parentModalStack.filter(m => m !== "productModal");
    try { sessionStorage.removeItem("dsPendingScanBarcode"); } catch (e) {}
  }
  if (id === "deletePinModal") {
    deletePinBuffer = "";
    pendingPinActionCallback = null;
    updateDeletePinDots();
  }
  if (id === "shopQrScannerModal") {
    stopHybridScannerEnginesOnly();
  }
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");

  if ((id === "shopQrScannerModal" || id === "appConfirmModal") && parentModalStack.includes("productModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "productModal");
    const prodMod = document.getElementById("productModal");
    if (prodMod) {
      prodMod.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if (id === "appConfirmModal" && parentModalStack.includes("shopItemQuickModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "shopItemQuickModal");
    const qm = document.getElementById("shopItemQuickModal");
    if (qm) {
      qm.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if ((id === "editCartItemModal" || id === "appConfirmModal") && parentModalStack.includes("fullBillDrawerModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "fullBillDrawerModal");
    if (cart.length > 0) {
      renderFullBillDrawer();
      const fm = document.getElementById("fullBillDrawerModal");
      if (fm) {
        fm.classList.add("open");
        syncMotionBackdropState();
        return;
      }
    }
  }

  if ((id === "addCustomerModal" || id === "jamaModal") && parentModalStack.includes("customerMemoryModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "customerMemoryModal");
    if (activePassbookCustId && getShop().customers.some(c => c.id === activePassbookCustId)) {
      openCustomerMemoryModal(activePassbookCustId);
      return;
    }
  }

  if (id === "addSupplierModal" && parentModalStack.includes("supplierTxnModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "supplierTxnModal");
    if (activeSuppId && (getShop().suppliers || []).some(s => s.id === activeSuppId)) {
      openSupplierTxnModal(activeSuppId);
      return;
    }
  }

  if ((id === "planDetailsModal" || id === "featureInfoModal" || id === "editStoreProfileModal" || id === "appConfirmModal" || id === "sampleBillPreviewModal") && parentModalStack.includes("profileModal")) {
    parentModalStack = parentModalStack.filter(m => m !== "profileModal");
    const prof = document.getElementById("profileModal");
    if (prof) {
      renderProfileModal();
      prof.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if (id === "profileModal") {
    parentModalStack = [];
  }

  syncMotionBackdropState();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const openModals = Array.from(document.querySelectorAll(".modal-backdrop.open:not(.spotlight-backdrop)"));
    if (openModals.length > 0) {
      closeModal(openModals[openModals.length - 1].id);
    }
  }
});

/* Public Customer Store */
let customerStoreShop = null, customerStoreOwnerPhone = OWNER_PHONE, customerCart = {}, customerDeliveryMode = "HOME", customerStoreIsPreview = false;

function clearCustStoreSearch() {
  playUiTick();
  const inp = document.getElementById("custStoreSearchInput");
  if (inp) inp.value = "";
  renderCustomerStoreUI();
}

function openCustomerStorePreview() {
  customerStoreIsPreview = true;
  customerStoreShop = getShop();
  customerStoreOwnerPhone = OWNER_PHONE;
  customerCart = {};
  const sInp = document.getElementById("custStoreSearchInput");
  if (sInp) sInp.value = "";
  document.getElementById("ownerTopbar").style.display = "none";
  document.getElementById("mainBottomNav").classList.add("hidden");
  const bd = document.getElementById("billingBottomDock"); if (bd) bd.style.display = "none";
  const bf = document.getElementById("billingFloatingTools"); if (bf) bf.style.display = "none";
  document.getElementById("previewExitBanner").style.display = "flex";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");
  renderCustomerStoreUI();
}

function exitCustomerStorePreview() {
  customerStoreIsPreview = false;
  document.getElementById("ownerTopbar").style.display = "flex";
  document.getElementById("mainBottomNav").classList.remove("hidden");
  document.getElementById("previewExitBanner").style.display = "none";
  switchBottomTab("shop");
}

async function initPublicCustomerStore(ph) {
  customerStoreIsPreview = false;
  customerStoreOwnerPhone = ph;
  customerStoreShop = null;
  customerCart = {};
  const sInp = document.getElementById("custStoreSearchInput");
  if (sInp) sInp.value = "";
  document.getElementById("ownerTopbar").style.display = "none";
  document.getElementById("mainBottomNav").classList.add("hidden");
  const bd = document.getElementById("billingBottomDock"); if (bd) bd.style.display = "none";
  const bf = document.getElementById("billingFloatingTools"); if (bf) bf.style.display = "none";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");

  const pubCode = encodeStoreCode(ph);
  if (db && pubCode) {
    try {
      const s = await db.collection("public_catalogs").doc(pubCode).get();
      if (s.exists) {
        const d = s.data() || {};
        customerStoreShop = {
          name: d.name || "Online Store",
          category: d.category || "KIRANA",
          city: d.city || "",
          logo: d.logo || "",
          onlineOrdersEnabled: d.onlineOrdersEnabled !== false,
          deliveryOption: d.deliveryOption || "BOTH",
          products: Array.isArray(d.products) ? d.products : []
        };
      }
    } catch (e) {}
  }
  // Fallback ONLY when opening own registered store locally on the same device
  if (!customerStoreShop && OWNER_PHONE && ph === OWNER_PHONE && getShop().isRegistered) {
    customerStoreShop = getShop();
  }
  renderCustomerStoreUI();
}

function setDeliveryType(m) {
  if (customerStoreShop && customerStoreShop.deliveryOption === "PICKUP") {
    m = "PICKUP";
  }
  customerDeliveryMode = m === "PICKUP" ? "PICKUP" : "HOME";
  const homeBtn = document.getElementById("delHomeBtn");
  const pickBtn = document.getElementById("delPickupBtn");
  const addrInp = document.getElementById("custOrderAddress");
  if (homeBtn) homeBtn.className = "del-opt" + (customerDeliveryMode === "HOME" ? " active" : "");
  if (pickBtn) pickBtn.className = "del-opt" + (customerDeliveryMode === "PICKUP" ? " active" : "");
  if (addrInp) addrInp.style.display = customerDeliveryMode === "HOME" ? "block" : "none";
  syncLiquidGlidingTabs();
}

function renderCustomerStoreUI() {
  const notFoundEl = document.getElementById("storeNotFoundBanner");
  const closedEl = document.getElementById("storeClosedBanner");
  const openBodyEl = document.getElementById("storeOpenBody");
  const footerEl = document.getElementById("storeCheckoutFooter");

  if (!customerStoreShop) {
    document.getElementById("custStoreName").innerText = "Online Store";
    if (notFoundEl) notFoundEl.style.display = "block";
    if (closedEl) closedEl.style.display = "none";
    if (openBodyEl) openBodyEl.style.display = "none";
    if (footerEl) footerEl.style.display = "none";
    return;
  }

  if (notFoundEl) notFoundEl.style.display = "none";
  document.getElementById("custStoreName").innerText = customerStoreShop.name || "Online Store";

  const isOpen = customerStoreShop.onlineOrdersEnabled !== false;
  if (closedEl) closedEl.style.display = isOpen ? "none" : "block";
  if (openBodyEl) openBodyEl.style.display = isOpen ? "flex" : "none";
  if (footerEl) footerEl.style.display = isOpen ? "flex" : "none";
  if (!isOpen) return;

  // Enforce Owner's deliveryOption ("BOTH" vs "PICKUP")
  const isPickupOnly = customerStoreShop.deliveryOption === "PICKUP";
  const delWrap = document.getElementById("storeDeliveryToggleWrap");
  const pickBadge = document.getElementById("storePickupOnlyBadge");
  if (delWrap) delWrap.style.display = isPickupOnly ? "none" : "grid";
  if (pickBadge) pickBadge.style.display = isPickupOnly ? "block" : "none";
  if (isPickupOnly) {
    customerDeliveryMode = "PICKUP";
    const addrInp = document.getElementById("custOrderAddress");
    if (addrInp) addrInp.style.display = "none";
  } else {
    const addrInp = document.getElementById("custOrderAddress");
    if (addrInp) addrInp.style.display = customerDeliveryMode === "HOME" ? "block" : "none";
  }

  const rawQ = (document.getElementById("custStoreSearchInput")?.value || "").trim();
  const clearBtn = document.getElementById("custStoreSearchClearBtn");
  if (clearBtn) clearBtn.style.display = rawQ.length > 0 ? "flex" : "none";

  const allAvail = (customerStoreShop.products || []).filter(p => (Number(p.stock) || 0) > 0);
  const visible = rawQ ? allAvail.filter(p => isFuzzyProductMatch(p.name, rawQ)) : allAvail;

  const catalogEl = document.getElementById("custStoreCatalog");
  if (!allAvail.length) {
    catalogEl.innerHTML = `<div class="parchi-empty" style="padding:26px 10px;">No items are currently in stock.</div>`;
  } else if (!visible.length) {
    catalogEl.innerHTML = `<div class="parchi-empty" style="padding:22px 10px;">No items match "${escapeHtml(rawQ)}".</div>`;
  } else {
    catalogEl.innerHTML = visible.map(p => {
      const safeId = escapeHtml(p.id);
      const tagPrefix = p.tag === "NEW" ? "NEW • " : (p.tag === "CLEARANCE" ? "SALE • " : "");
      return `
        <div class="list-card">
          <div class="avatar-circle" style="border-radius:12px;">${renderProductVisual(p, false)}</div>
          <div class="card-info">
            <h4>${tagPrefix}${escapeHtml(p.name)}</h4>
            <p style="color:var(--emerald-deep);">₹ ${round2Money(p.sell)} / ${escapeHtml(p.unit || "Pcs")}</p>
            <small>In Stock: ${p.stock} ${escapeHtml(p.unit || "Pcs")}</small>
          </div>
          <div class="qty-stepper">
            <button type="button" onclick="updateCustomerCart('${safeId}', -1)">−</button>
            <span>${customerCart[p.id] || 0}</span>
            <button type="button" onclick="updateCustomerCart('${safeId}', 1)">+</button>
          </div>
        </div>
      `;
    }).join("");
  }

  let ti = 0, ta = 0;
  allAvail.forEach(p => {
    const q = customerCart[p.id] || 0;
    if (q > 0) {
      ti += q;
      ta = round2Money(ta + q * (Number(p.sell) || 0));
    }
  });
  document.getElementById("custOrderItemsCount").innerText = `${ti} Item${ti === 1 ? "" : "s"}`;
  document.getElementById("custOrderTotal").innerText = "₹ " + ta;
}

function updateCustomerCart(id, d) {
  if (!customerStoreShop) return;
  const prod = (customerStoreShop.products || []).find(p => p.id === id);
  if (!prod) return;
  const maxStock = Math.max(0, Math.floor(Number(prod.stock) || 0));
  const cur = customerCart[id] || 0;
  let next = cur + d;
  if (next < 0) next = 0;
  if (d > 0 && next > maxStock) {
    playUndoTone();
    speak(`Only ${maxStock} ${prod.unit || "Pcs"} available in stock.`);
    next = maxStock;
  } else {
    playUiTick();
  }
  customerCart[id] = next;
  renderCustomerStoreUI();
}

function submitCustomerWhatsAppOrder() {
  if (!customerStoreShop) return;
  const items = (customerStoreShop.products || []).filter(p => (customerCart[p.id] || 0) > 0);
  if (!items.length) {
    playUndoTone();
    speak("Add at least one item to place an order.");
    return;
  }
  const nm = (document.getElementById("custOrderName")?.value || "").trim() || "Customer";
  const ad = customerDeliveryMode === "PICKUP"
    ? "Self Pickup at Store"
    : ((document.getElementById("custOrderAddress")?.value || "").trim() || "Not provided");

  let tot = 0;
  const lines = items.map(p => {
    const q = customerCart[p.id];
    const lineAmt = round2Money(q * (Number(p.sell) || 0));
    tot = round2Money(tot + lineAmt);
    return `• ${p.name} × ${q} = ₹${lineAmt}`;
  }).join("\n");

  // Only record into local store state when Owner is previewing or ordering on own device — NEVER corrupt external customer browser storage!
  const cleanTargetPhone = String(customerStoreOwnerPhone || "").replace(/\D/g, "");
  if (customerStoreIsPreview || (OWNER_PHONE && cleanTargetPhone === OWNER_PHONE && getShop().isRegistered)) {
    const ls = getShop();
    if (!Array.isArray(ls.onlineOrdersList)) ls.onlineOrdersList = [];
    ls.onlineOrdersList.unshift({
      customer: nm,
      total: tot,
      mode: customerDeliveryMode,
      time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
    });
    ls.onlineOrdersCount = ls.onlineOrdersList.length;
    saveState();
    renderTopHeader();
  }

  // Submit validated order to public_orders/{storeCode}/orders so Owner gets live order notification in-app
  const pubStoreCode = encodeStoreCode(cleanTargetPhone);
  if (db && navigator.onLine && pubStoreCode && !customerStoreIsPreview && (!OWNER_PHONE || cleanTargetPhone !== OWNER_PHONE)) {
    try {
      db.collection("public_orders").doc(pubStoreCode).collection("orders").add({
        customer: nm.slice(0, 80),
        address: ad.slice(0, 240),
        mode: customerDeliveryMode,
        total: tot,
        items: items.slice(0, 100).map(p => ({ id: String(p.id || ""), name: String(p.name || ""), qty: Number(customerCart[p.id]) || 1, sell: round2Money(p.sell || 0) })),
        time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }).catch(() => {});
    } catch (e) {}
  }

  const waTarget = cleanTargetPhone.length === 10 ? ("91" + cleanTargetPhone) : "";
  const msg = `🛒 *Order - ${customerStoreShop.name}*\n👤 ${nm} (${customerDeliveryMode})\n📍 ${ad}\n\n${lines}\n\n*Total: ₹${tot}*`;
  safeOpenExternal(`https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`);

  // Clear customer cart after submitting
  customerCart = {};
  renderCustomerStoreUI();
  playSuccessChord();
}

function renderAll() {
  applyCategoryThemeAttribute();
  applyLiquidThemeUI();
  renderTopHeader();
  renderMyShopCatalog();
  renderBilling();
  renderSalesDataSheet();
  renderUnifiedCustomers();
  renderGalla();
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}

window.addEventListener("online", syncToCloud);
window.addEventListener("offline", () => setSyncDot("off"));

/* ==================== v33 SMOKED OPTICAL LIQUID GLASS ENGINE (SOLAR/LUNAR, GLIDING TABS, LIVE WAVE, SEARCH BUD, HOLD DELETE, SLIDE CLOSE DAY, SHARE BLOOM) ==================== */
let liquidThemeMode = localStorage.getItem("dukaanThemeMode") === "lunar" ? "lunar" : "solar";
let liveVoiceTimerInterval = null;
let liveVoiceStartedAt = 0;

const LG_SUN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>`;
const LG_MOON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

const COLOR_PALETTES = {
  "obsidian-emerald": { label: "Obsidian & Emerald", metaSolar: "#059669", metaLunar: "#070a10" },
  "midnight-royal": { label: "Midnight & Royal", metaSolar: "#2563eb", metaLunar: "#091026" },
  "charcoal-amber": { label: "Charcoal & Amber", metaSolar: "#d97706", metaLunar: "#110f0d" },
  "ink-crimson": { label: "Ink & Crimson", metaSolar: "#e11d48", metaLunar: "#0c0a0f" },
  "graphite-teal": { label: "Graphite & Teal", metaSolar: "#0d9488", metaLunar: "#081215" },
  "espresso-terracotta": { label: "Espresso & Terracotta", metaSolar: "#ea580c", metaLunar: "#120b09" }
};

let activeColorPalette = localStorage.getItem("dukaanColorPalette") || "obsidian-emerald";
if (!COLOR_PALETTES[activeColorPalette]) activeColorPalette = "obsidian-emerald";

function applyColorPaletteUI() {
  const key = COLOR_PALETTES[activeColorPalette] ? activeColorPalette : "obsidian-emerald";
  activeColorPalette = key;
  document.body.setAttribute("data-palette", key);
  const info = COLOR_PALETTES[key];

  const isLunar = liquidThemeMode === "lunar";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", isLunar ? info.metaLunar : info.metaSolar);

  const subLbl = document.getElementById("paletteActiveSubLabel");
  if (subLbl) subLbl.innerText = info.label;

  document.querySelectorAll("#colorPaletteGrid .v42-pal-pill").forEach(btn => {
    const isMatch = btn.getAttribute("data-palette-key") === key;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-checked", isMatch ? "true" : "false");
  });
}

function selectColorPalette(paletteKey) {
  if (!COLOR_PALETTES[paletteKey]) return;
  tapHaptic();
  playUiTick();
  activeColorPalette = paletteKey;
  try { localStorage.setItem("dukaanColorPalette", paletteKey); } catch (e) {}
  if (appState && appState.shop) {
    appState.shop.colorPalette = paletteKey;
    saveState();
  }
  applyColorPaletteUI();
}

/* ==================== v42 ZERO-LOAD LAZY MULTI-LANGUAGE ENGINE (BASE EN + 8 REGIONAL JSON PACKS) ==================== */
const APP_LANGUAGES = {
  en: "English",
  hi: "हिन्दी (Hindi)",
  mr: "मराठी (Marathi)",
  gu: "ગુજરાતી (Gujarati)",
  bn: "বাংলা (Bengali)",
  te: "తెలుగు (Telugu)",
  ta: "தமிழ் (Tamil)",
  kn: "ಕನ್ನಡ (Kannada)",
  ml: "മലയാളം (Malayalam)",
  pa: "ਪੰਜਾਬੀ (Punjabi)",
  or: "ଓଡ଼ିଆ (Odia)",
  as: "অসমীয়া (Assamese)"
};

let activeAppLang = localStorage.getItem("dukaanAppLang") || "en";
if (!APP_LANGUAGES[activeAppLang]) activeAppLang = "en";
const i18nLoadedPacks = { en: {} };
let i18nDomBaselineCaptured = false;

function t(key, fallback = "") {
  if (activeAppLang === "en") return fallback || key;
  const pack = i18nLoadedPacks[activeAppLang];
  if (pack && typeof pack[key] === "string" && pack[key].trim()) {
    return pack[key];
  }
  return fallback || key;
}

function captureDefaultEnglishDom() {
  if (i18nDomBaselineCaptured) return;
  i18nDomBaselineCaptured = true;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    if (!el.hasAttribute("data-i18n-en")) {
      el.setAttribute("data-i18n-en", el.textContent.trim());
    }
  });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => {
    if (!el.hasAttribute("data-i18n-ph-en")) {
      el.setAttribute("data-i18n-ph-en", el.getAttribute("placeholder") || "");
    }
  });
}

function applyTranslationsToDom() {
  captureDefaultEnglishDom();
  document.documentElement.lang = activeAppLang;

  const pack = activeAppLang === "en" ? null : (i18nLoadedPacks[activeAppLang] || null);
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    const enVal = el.getAttribute("data-i18n-en") || el.textContent;
    el.textContent = (pack && pack[key]) ? pack[key] : enVal;
  });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => {
    const key = el.getAttribute("data-i18n-ph");
    const enPh = el.getAttribute("data-i18n-ph-en") || "";
    el.setAttribute("placeholder", (pack && pack[key]) ? pack[key] : enPh);
  });

  const sel = document.getElementById("appLanguageSelect");
  if (sel) sel.value = activeAppLang;
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}

async function loadLanguagePack(lang) {
  if (!APP_LANGUAGES[lang] || lang === "en") return true;
  if (i18nLoadedPacks[lang] && Object.keys(i18nLoadedPacks[lang]).length > 0) return true;

  // 1. Try instant offline localStorage cache first (0ms)
  const cacheKey = "dukaanLangPack_v59_" + lang;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
        i18nLoadedPacks[lang] = parsed;
        return true;
      }
    }
  } catch (e) {}

  // 2. Lazy-fetch ONLY the chosen ~5KB language JSON file on demand
  try {
    const resp = await fetch(`./lang/${lang}.json?v=59`, { cache: "default" });
    if (!resp.ok) return false;
    const data = await resp.json();
    if (data && typeof data === "object" && Object.keys(data).length > 0) {
      i18nLoadedPacks[lang] = data;
      try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch (e) {}
      return true;
    }
  } catch (e) {}
  return false;
}

async function setAppLanguage(lang, silent = false) {
  const target = APP_LANGUAGES[lang] ? lang : "en";
  const subEl = document.getElementById("appLangSubLabel");

  if (target !== "en") {
    if (subEl && !silent) subEl.textContent = `Loading ${APP_LANGUAGES[target]}...`;
    const ok = await loadLanguagePack(target);
    if (!ok) {
      activeAppLang = "en";
      const sel = document.getElementById("appLanguageSelect");
      if (sel) sel.value = "en";
      if (subEl) subEl.textContent = "Upload lang/ folder with index.html to enable regional packs";
      if (!silent) playUndoTone();
      return false;
    }
  }

  activeAppLang = target;
  try { localStorage.setItem("dukaanAppLang", target); } catch (e) {}
  if (appState && appState.shop && !silent) {
    appState.shop.appLang = target;
    saveState();
  }

  applyTranslationsToDom();
  renderAll();
  if (!silent) {
    playAddChime();
  }
  return true;
}

function onAppLanguageSelectChange() {
  const sel = document.getElementById("appLanguageSelect");
  if (!sel) return;
  setAppLanguage(sel.value, false);
}

function applyLiquidThemeUI() {
  const isLunar = liquidThemeMode === "lunar";
  document.body.setAttribute("data-theme", liquidThemeMode);

  const headerIcon = document.getElementById("headerThemeOrbIcon");
  if (headerIcon) headerIcon.innerHTML = isLunar ? LG_MOON_SVG : LG_SUN_SVG;

  const swBtn = document.getElementById("settingsThemeEclipseBtn");
  const swLbl = document.getElementById("eclipseSwitchLabel");
  const subLbl = document.getElementById("themeModeSubLabel");
  if (swBtn) {
    swBtn.classList.toggle("is-lunar", isLunar);
    swBtn.setAttribute("aria-checked", isLunar ? "true" : "false");
  }
  if (swLbl) swLbl.innerText = isLunar ? "Lunar" : "Solar";
  if (subLbl) subLbl.innerText = isLunar ? "Lunar Eclipse • Smoked Glass" : "Solar • Crisp Day Glass";
  applyColorPaletteUI();
}

function toggleLiquidTheme() {
  tapHaptic();
  playUiTick();
  liquidThemeMode = liquidThemeMode === "lunar" ? "solar" : "lunar";
  try { localStorage.setItem("dukaanThemeMode", liquidThemeMode); } catch (e) {}
  applyLiquidThemeUI();
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}

/* 1. Gliding Specular Capsule Tabs Controller */
const LG_TAB_CONTAINERS = ".sales-seg-tabs, .sales-range-pills, .profile-seg-tabs, .welcome-seg-tabs, .lock-mode-switch, .sample-preview-tabs, .delivery-toggle, .bill-mode-switch, .mp-bottom-dock";
const lgGlideTimers = new WeakMap();

function syncSmartBottomDock() {
  const bottomNav = document.getElementById("mainBottomNav");
  if (!bottomNav) return;
  const isCustomerStore = activeViewName === "customer-store";
  if (isCustomerStore) {
    bottomNav.classList.add("hidden");
    return;
  }
  bottomNav.classList.remove("hidden");
  bottomNav.classList.remove("is-bill-compact");

  if (activeViewName === "billing") {
    bottomNav.classList.toggle("is-morphed-hidden", cart.length > 0);
  } else {
    bottomNav.classList.remove("is-morphed-hidden");
  }
  syncLiquidGlidingTabs(bottomNav);
}

/* v37 Lightweight 60fps Helpers: One-Shot Sheen + 250ms Rolling Numbers (Sales Only, Zero Billing Delay) */
const v37RollRafs = new WeakMap();
const v37SheenTimers = new WeakMap();

function triggerOneShotWaveSheen(el) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("v37-sheen-once");
  void el.offsetWidth;
  el.classList.add("v37-sheen-once");
  clearTimeout(v37SheenTimers.get(el));
  v37SheenTimers.set(el, setTimeout(() => el.classList.remove("v37-sheen-once"), 680));
}

function triggerPaneWave(el) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("v37-pane-wave");
  void el.offsetWidth;
  el.classList.add("v37-pane-wave");
}

function animateMoneyRoll(el, targetVal) {
  if (!el) return;
  const to = Math.round(Number(targetVal) || 0);
  const prevRaf = v37RollRafs.get(el);
  if (prevRaf) cancelAnimationFrame(prevRaf);

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.innerText = "₹ " + to.toLocaleString("en-IN");
    el.dataset.rollVal = String(to);
    return;
  }

  const from = el.dataset.rollVal !== undefined ? (Number(el.dataset.rollVal) || 0) : Math.round(to * 0.65);
  if (from === to) {
    el.innerText = "₹ " + to.toLocaleString("en-IN");
    el.dataset.rollVal = String(to);
    return;
  }

  const start = performance.now();
  const dur = 240;
  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    const cur = Math.round(from + (to - from) * eased);
    el.innerText = "₹ " + cur.toLocaleString("en-IN");
    if (t < 1) {
      v37RollRafs.set(el, requestAnimationFrame(step));
    } else {
      el.innerText = "₹ " + to.toLocaleString("en-IN");
      el.dataset.rollVal = String(to);
      v37RollRafs.delete(el);
    }
  };
  v37RollRafs.set(el, requestAnimationFrame(step));
}

function animateSalesHeroRoll() {
  const m = getAggregatedSalesMetrics(salesRangeFilter);
  animateMoneyRoll(document.getElementById("sheetTotalSalesVal"), m.sales);
  animateMoneyRoll(document.getElementById("sheetCashVal"), m.cash);
  animateMoneyRoll(document.getElementById("sheetOnlineVal"), m.online);
  animateMoneyRoll(document.getElementById("sheetUdhaarVal"), m.udhaar);
  if (!isStaffMode && !appState.hideProfit) {
    animateMoneyRoll(document.getElementById("sheetProfitVal"), m.profit);
  }
}

function syncLiquidGlidingTabs(root = document) {
  const scope = root && root.querySelectorAll ? root : document;
  const containers = [];
  if (scope !== document && scope.matches && scope.matches(LG_TAB_CONTAINERS)) {
    containers.push(scope);
  }
  scope.querySelectorAll(LG_TAB_CONTAINERS).forEach(el => containers.push(el));

  containers.forEach(box => {
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const activeBtn = box.querySelector(".active");
    if (!activeBtn || activeBtn.offsetWidth <= 0) return;

    let thumb = box.querySelector(":scope > .lg-glide-thumb");
    if (!thumb) {
      thumb = document.createElement("span");
      thumb.className = "lg-glide-thumb";
      thumb.setAttribute("aria-hidden", "true");
      box.insertBefore(thumb, box.firstChild);
    }

    const prevLeft = thumb.dataset.lastLeft;
    const nextLeft = String(activeBtn.offsetLeft);
    const nextTop = activeBtn.offsetTop;
    const nextW = activeBtn.offsetWidth;
    const nextH = activeBtn.offsetHeight;

    thumb.style.left = activeBtn.offsetLeft + "px";
    thumb.style.top = nextTop + "px";
    thumb.style.width = nextW + "px";
    thumb.style.height = nextH + "px";
    thumb.style.transform = "";

    if (!thumb.classList.contains("is-ready")) {
      requestAnimationFrame(() => thumb.classList.add("is-ready"));
    } else if (prevLeft !== undefined && prevLeft !== nextLeft) {
      thumb.classList.remove("is-gliding");
      void thumb.offsetWidth;
      thumb.classList.add("is-gliding");
      clearTimeout(lgGlideTimers.get(thumb));
      lgGlideTimers.set(thumb, setTimeout(() => thumb.classList.remove("is-gliding"), 450));
    }
    thumb.dataset.lastLeft = nextLeft;
  });
}

if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => requestAnimationFrame(() => syncLiquidGlidingTabs()));
}
setTimeout(() => syncLiquidGlidingTabs(), 140);

window.addEventListener("resize", () => requestAnimationFrame(() => syncLiquidGlidingTabs()));

/* 2. Live Search Bud Controller */
function updateLiquidSearchBud(inputId, rawQuery, count, singularUnit = "item") {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const bar = inp.closest(".search-bar");
  if (!bar) return;

  let bud = bar.querySelector(":scope > .lg-search-bud");
  if (!bud) {
    bud = document.createElement("div");
    bud.className = "lg-search-bud";
    bud.innerHTML = `<span class="lg-search-bud-dot"></span><span class="lg-search-bud-label"></span>`;
    bar.appendChild(bud);
  }

  const q = String(rawQuery || "").trim();
  if (!q) {
    bud.classList.remove("show");
    return;
  }

  const plural = count === 1
    ? singularUnit
    : (singularUnit === "agency" ? "agencies" : (singularUnit === "grahak" ? "grahak" : singularUnit + "s"));
  const lbl = bud.querySelector(".lg-search-bud-label");
  if (lbl) lbl.innerText = count > 0 ? `${count} ${plural}` : "0 mila";
  bud.classList.toggle("is-zero", count === 0);
  bud.classList.add("show");
}

/* 3. Live Wave Voice Timer & Amplitude Pulse */
function startLiveVoiceWaveTimer() {
  stopLiveVoiceWaveTimer();
  liveVoiceStartedAt = Date.now();
  const timerEl = document.getElementById("liveVoiceTimer");
  if (timerEl) timerEl.innerText = "0:00";
  liveVoiceTimerInterval = setInterval(() => {
    const secs = Math.floor((Date.now() - liveVoiceStartedAt) / 1000);
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, "0");
    if (timerEl) timerEl.innerText = `${m}:${s}`;
  }, 500);
}

function stopLiveVoiceWaveTimer() {
  if (liveVoiceTimerInterval) {
    clearInterval(liveVoiceTimerInterval);
    liveVoiceTimerInterval = null;
  }
}

function pulseLiquidVoiceWave(barsId) {
  const bars = document.getElementById(barsId);
  if (!bars) return;
  bars.style.setProperty("--wave-boost", "1.35");
  clearTimeout(bars._boostT);
  bars._boostT = setTimeout(() => {
    bars.style.setProperty("--wave-boost", "1");
  }, 260);
}

/* 4. Hold-to-Delete Molten Ruby Wave Controller (0% Accidental Deletes!) */
function bindLiquidHoldButton(btn, onComplete, holdMs = 760) {
  if (!btn) return;
  if (btn._lgHoldCleanup) btn._lgHoldCleanup();

  let rafId = null;
  let startTime = 0;
  let holding = false;
  let completed = false;
  const fillEl = btn.querySelector(".lg-hold-fill");
  const textEl = btn.querySelector(".lg-hold-text");
  const baseLabel = btn.getAttribute("data-hold-label") || (textEl ? textEl.innerText : "Hold to Delete");

  const resetVisual = (showHint = false) => {
    holding = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    btn.classList.remove("is-holding", "is-tremor", "is-confirmed");
    if (fillEl) {
      fillEl.style.transition = "width 0.22s ease";
      fillEl.style.width = "0%";
    }
    if (showHint && textEl && !completed) {
      textEl.innerText = "Hold karke rakhein...";
      clearTimeout(btn._hintT);
      btn._hintT = setTimeout(() => {
        if (textEl) textEl.innerText = baseLabel;
      }, 1150);
    } else if (textEl && !completed) {
      textEl.innerText = baseLabel;
    }
  };

  const step = (ts) => {
    if (!holding) return;
    const elapsed = ts - startTime;
    const pct = Math.min(1, elapsed / holdMs);
    if (fillEl) {
      fillEl.style.transition = "none";
      fillEl.style.width = (pct * 100).toFixed(1) + "%";
    }
    if (pct >= 0.52) btn.classList.add("is-tremor");
    if (pct >= 1) {
      holding = false;
      completed = true;
      btn.classList.remove("is-tremor");
      btn.classList.add("is-confirmed");
      if (textEl) textEl.innerText = "✓ Confirmed";
      tapHaptic();
      playUndoTone();
      setTimeout(() => {
        completed = false;
        resetVisual(false);
        if (typeof onComplete === "function") onComplete();
      }, 140);
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  const onDown = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    completed = false;
    holding = true;
    startTime = performance.now();
    tapHaptic();
    btn.classList.add("is-holding");
    if (textEl) textEl.innerText = "Hold...";
    rafId = requestAnimationFrame(step);
  };

  const onUpOrCancel = () => {
    if (!holding) return;
    const elapsed = performance.now() - startTime;
    resetVisual(elapsed < 260);
  };

  btn.addEventListener("pointerdown", onDown);
  btn.addEventListener("pointerup", onUpOrCancel);
  btn.addEventListener("pointerleave", onUpOrCancel);
  btn.addEventListener("pointercancel", onUpOrCancel);
  btn.onclick = (ev) => ev.preventDefault();

  btn._lgHoldCleanup = () => {
    resetVisual(false);
    btn.removeEventListener("pointerdown", onDown);
    btn.removeEventListener("pointerup", onUpOrCancel);
    btn.removeEventListener("pointerleave", onUpOrCancel);
    btn.removeEventListener("pointercancel", onUpOrCancel);
    btn._lgHoldCleanup = null;
  };
}

function configureAppConfirmOkButton(okBtn, opts) {
  if (!okBtn) return;
  if (okBtn._lgHoldCleanup) okBtn._lgHoldCleanup();

  const label = opts.confirmText || "Confirm";
  if (opts.danger) {
    okBtn.className = "prod-btn-primary danger lg-hold-btn";
    okBtn.setAttribute("data-hold-label", `Hold: ${label}`);
    okBtn.innerHTML = `<span class="lg-hold-fill" aria-hidden="true"></span><span class="lg-hold-content"><span class="lg-hold-text">Hold: ${label}</span></span>`;
    bindLiquidHoldButton(okBtn, () => runAppConfirmAction(), 720);
  } else {
    okBtn.className = "prod-btn-primary";
    okBtn.removeAttribute("data-hold-label");
    okBtn.innerText = label;
    okBtn.onclick = runAppConfirmAction;
  }
}

/* 5. Unified Slide-to-Confirm & Red Glass Slide-to-Delete Engine (With 25%/50%/75% Mechanical Ratchet Ticks) */
function bindLiquidSlideTrack(track, opts = {}) {
  if (!track) return;
  const puck = track.querySelector(".lg-slide-puck");
  const wake = track.querySelector(".lg-slide-wake");
  const label = track.querySelector(".lg-slide-label");
  if (!puck || !wake) return;

  if (track._lgSlideCleanup) track._lgSlideCleanup();

  const isDanger = !!opts.danger;
  const getIdleLabel = () => (typeof opts.getLabel === "function" ? opts.getLabel() : (opts.label || (isDanger ? "Slide to Delete →" : "Slide to Confirm →")));
  const doneLabel = opts.doneLabel || (isDanger ? "✓ Deleting..." : "✓ Done...");

  let dragging = false;
  let startX = 0;
  let maxDist = 1;
  let curDist = 0;
  let lastDetent = 0;

  const setVisual = (dist) => {
    const pct = Math.max(0, Math.min(1, dist / maxDist));
    puck.style.transform = `translate3d(${dist}px, 0, 0)`;
    const baseW = (puck.offsetWidth || 44) + 8;
    wake.style.width = (baseW + dist) + "px";
    wake.style.opacity = String(0.18 + pct * 0.82);
    if (label) label.style.opacity = String(Math.max(0.15, 1 - pct * 1.25));
    track.setAttribute("aria-valuenow", String(Math.round(pct * 100)));
  };

  const resetSlider = (instant = false) => {
    dragging = false;
    lastDetent = 0;
    track.classList.remove("is-dragging", "is-complete");
    if (!instant) track.classList.add("is-snapping");
    else track.classList.remove("is-snapping");
    curDist = 0;
    setVisual(0);
    if (label) {
      label.innerText = getIdleLabel();
      label.style.opacity = "1";
    }
    if (!instant) setTimeout(() => track.classList.remove("is-snapping"), 360);
  };

  const triggerConfirm = () => {
    track.classList.add("is-snapping", "is-complete");
    curDist = maxDist;
    setVisual(maxDist);
    if (label) {
      label.innerText = doneLabel;
      label.style.opacity = "1";
    }
    if (isDanger) {
      deleteConfirmHaptic();
      playDeleteSweepSound();
    } else {
      successHaptic();
      playAddChime();
    }
    setTimeout(() => {
      if (typeof opts.onConfirm === "function") opts.onConfirm();
      setTimeout(() => resetSlider(false), 380);
    }, 170);
  };

  const onDown = (ev) => {
    if (typeof opts.guard === "function" && !opts.guard()) return;
    dragging = true;
    lastDetent = 0;
    track.classList.remove("is-snapping", "is-complete");
    track.classList.add("is-dragging");
    maxDist = Math.max(40, track.clientWidth - puck.offsetWidth - 8);
    startX = ev.clientX - curDist;
    try { track.setPointerCapture(ev.pointerId); } catch (e) {}
    microHaptic(7);
    playUiTick();
  };

  const onMove = (ev) => {
    if (!dragging) return;
    curDist = Math.max(0, Math.min(maxDist, ev.clientX - startX));
    setVisual(curDist);
    const pct = curDist / maxDist;
    const detent = pct >= 0.75 ? 3 : (pct >= 0.50 ? 2 : (pct >= 0.25 ? 1 : 0));
    if (detent > lastDetent) {
      lastDetent = detent;
      microHaptic(6);
      playSliderRatchetTick(detent);
    } else if (detent < lastDetent) {
      lastDetent = detent;
    }
  };

  const onEnd = () => {
    if (!dragging) return;
    dragging = false;
    track.classList.remove("is-dragging");
    const pct = curDist / maxDist;
    if (pct >= 0.78) {
      triggerConfirm();
    } else {
      resetSlider(false);
    }
  };

  const onKeyDown = (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      if (typeof opts.guard === "function" && !opts.guard()) return;
      ev.preventDefault();
      maxDist = Math.max(40, track.clientWidth - puck.offsetWidth - 8);
      triggerConfirm();
    }
  };

  track.addEventListener("pointerdown", onDown);
  track.addEventListener("pointermove", onMove);
  track.addEventListener("pointerup", onEnd);
  track.addEventListener("pointercancel", onEnd);
  track.addEventListener("keydown", onKeyDown);

  track._lgSlideCleanup = () => {
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerup", onEnd);
    track.removeEventListener("pointercancel", onEnd);
    track.removeEventListener("keydown", onKeyDown);
    track._lgSlideCleanup = null;
  };
  track._lgSlideReset = () => resetSlider(true);

  resetSlider(true);
}

function initCloseDaySlideToConfirm() {
  const track = document.getElementById("closeDaySlideTrack");
  if (!track) return;
  bindLiquidSlideTrack(track, {
    danger: false,
    getLabel: () => t("slide_close_day", "Slide to Close Day & Save →"),
    doneLabel: "✓ Closing Day...",
    guard: () => !isStaffMode,
    onConfirm: () => requestCloseDayAndRollover()
  });
}

function initDangerDeleteSliders() {
  const prodTrack = document.getElementById("prodDeleteSlideTrack");
  if (prodTrack) {
    bindLiquidSlideTrack(prodTrack, {
      danger: true,
      label: "Slide to Delete →",
      doneLabel: "✓ Deleting...",
      guard: () => !isStaffMode && !!editingProdId,
      onConfirm: () => requestDeleteEditingProduct(true)
    });
  }
  const logoutTrack = document.getElementById("settingsLogoutSlideTrack");
  if (logoutTrack) {
    bindLiquidSlideTrack(logoutTrack, {
      danger: true,
      label: "Slide to Logout →",
      doneLabel: "✓ Verifying...",
      onConfirm: () => openLogoutConfirmModal(true)
    });
  }
  const custTrack = document.getElementById("custDeleteSlideTrack");
  if (custTrack) {
    bindLiquidSlideTrack(custTrack, {
      danger: true,
      label: "Slide to Delete Customer →",
      doneLabel: "✓ Deleting...",
      guard: () => !isStaffMode && !!editingCustId,
      onConfirm: () => requestDeleteEditingCustomer(true)
    });
  }
  const suppTrack = document.getElementById("suppDeleteSlideTrack");
  if (suppTrack) {
    bindLiquidSlideTrack(suppTrack, {
      danger: true,
      label: "Slide to Delete Wholesaler →",
      doneLabel: "✓ Deleting...",
      guard: () => !isStaffMode && !!editingSuppId,
      onConfirm: () => requestDeleteEditingSupplier(true)
    });
  }
}

/* 6. Share Bloom Orbs Controller (Bill Receipt) */
function toggleReceiptShareBloom(forceState = null) {
  const wrap = document.getElementById("receiptShareBloomWrap");
  const orbs = document.getElementById("receiptShareBloomOrbs");
  if (!wrap) return;
  const next = forceState === null ? !wrap.classList.contains("is-bloom-open") : !!forceState;
  if (forceState === null) {
    tapHaptic();
    playUiTick();
  }
  wrap.classList.toggle("is-bloom-open", next);
  if (orbs) orbs.setAttribute("aria-hidden", next ? "false" : "true");
}

function initLiquidGlassInteractions() {
  const shop = getShop();
  if (shop && shop.colorPalette && COLOR_PALETTES[shop.colorPalette] && !localStorage.getItem("dukaanColorPalette")) {
    activeColorPalette = shop.colorPalette;
  }
  if (shop && shop.appLang && APP_LANGUAGES[shop.appLang] && !localStorage.getItem("dukaanAppLang")) {
    activeAppLang = shop.appLang;
  }
  applyLiquidThemeUI();
  captureDefaultEnglishDom();
  if (activeAppLang !== "en") {
    setAppLanguage(activeAppLang, true);
  } else {
    applyTranslationsToDom();
  }
  initCloseDaySlideToConfirm();
  initDangerDeleteSliders();
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}


/* ==================== v34 NESTED MORPHING PILL CHECKOUT + DYNAMIC ISLAND DOT-MATRIX ENGINE ==================== */
let morphPayExpanded = false;
let morphPayActionTimer = null;

function setMorphPayOpen(open, silent = false) {
  const shell = document.getElementById("billingCheckoutBar");
  const optsWrap = document.getElementById("mpPayOptionsGroup");
  const floatRow = document.getElementById("mpExpandedAmountRow");
  const thumb = document.getElementById("mpSubThumb");
  const track = document.getElementById("mpPayTrack");
  const next = !!open;
  if (!silent && next !== morphPayExpanded) {
    tapHaptic();
    playUiTick();
  }
  if (next && voiceKeepAliveActive) {
    stopDirectVoiceBilling();
  }
  morphPayExpanded = next;
  if (shell) shell.classList.toggle("is-pay-open", next);
  if (optsWrap) optsWrap.setAttribute("aria-hidden", next ? "false" : "true");
  if (floatRow) {
    floatRow.classList.toggle("show", next);
    floatRow.setAttribute("aria-hidden", next ? "false" : "true");
  }
  // Clear pre-highlight so Cash/Online/Udhaar all look clean & equal until user taps one
  if (track) track.querySelectorAll(".mp-sub-opt").forEach(b => b.classList.remove("active"));
  if (thumb) thumb.classList.remove("is-visible");
}

function onMorphAmountTap() {
  tapHaptic();
  playUiTick();
  if (morphPayExpanded) {
    setMorphPayOpen(false, true);
    return;
  }
  openBargainModal();
}

function moveMorphSubThumb(targetBtn, instant = false) {
  const track = document.getElementById("mpPayTrack");
  const thumb = document.getElementById("mpSubThumb");
  if (!track || !thumb || !targetBtn) return;

  const opts = Array.from(track.querySelectorAll(".mp-sub-opt"));
  opts.forEach(b => b.classList.toggle("active", b === targetBtn));
  const idx = opts.indexOf(targetBtn);
  const safeIdx = idx >= 0 ? idx : 0;

  if (instant) {
    thumb.style.transition = "none";
    thumb.style.transform = `translate3d(${safeIdx * 100}%, 0, 0)`;
    thumb.classList.add("is-visible");
    requestAnimationFrame(() => { thumb.style.transition = ""; });
  } else {
    thumb.style.transform = `translate3d(${safeIdx * 100}%, 0, 0)`;
    thumb.classList.add("is-visible");
  }
}

function selectMorphPayOption(mode, btnEl) {
  tapHaptic();
  playUiTick();
  if (btnEl) moveMorphSubThumb(btnEl, false);

  clearTimeout(morphPayActionTimer);
  morphPayActionTimer = setTimeout(() => {
    setMorphPayOpen(false, true);
    if (mode === "ONLINE") startOnlineQrCheckout();
    else if (mode === "UDHAAR") openUdhaarCheckout();
    else finalizeSale("CASH");
  }, 150);
}

// Collapse morphing Pay options cleanly if user taps anywhere outside the checkout pill & floating total badge
document.addEventListener("pointerdown", (ev) => {
  if (!morphPayExpanded) return;
  const shell = document.getElementById("billingCheckoutBar");
  const floatRow = document.getElementById("mpExpandedAmountRow");
  if (shell && !shell.contains(ev.target) && (!floatRow || !floatRow.contains(ev.target))) {
    setMorphPayOpen(false, true);
  }
});

/* Dynamic Island Dot-Matrix Progress (Galla Match & My Plan) */
function renderGallaDotMatrix(counted, expected) {
  const box = document.getElementById("gallaDotMatrix");
  const lbl = document.getElementById("gallaPctLabel");
  if (!box) return;

  const totalDots = 20;
  let pct = 0;
  let isOver = false;
  if (expected <= 0) {
    pct = counted > 0 ? 100 : 100;
  } else {
    pct = Math.round((counted / expected) * 100);
    isOver = counted > expected;
  }
  const clampedPct = Math.max(0, Math.min(100, pct));
  const litCount = expected <= 0 ? (counted === 0 ? 20 : 20) : Math.round((clampedPct / 100) * totalDots);

  if (lbl) lbl.innerText = `${Math.max(0, pct)}%`;

  let htmlStr = "";
  for (let i = 0; i < totalDots; i++) {
    const cls = i < litCount ? (isOver ? "di-dot is-lit is-over" : "di-dot is-lit") : "di-dot";
    htmlStr += `<span class="${cls}"></span>`;
  }
  box.innerHTML = htmlStr;
}

function renderPlanDotMatrix(daysLeft, planTier) {
  const box = document.getElementById("planDotMatrix");
  if (!box) return;
  const totalDots = 14;
  const baseSpan = (!planTier || planTier === "TRIAL") ? 14 : 30;
  const ratio = Math.max(0, Math.min(1, (Number(daysLeft) || 0) / baseSpan));
  const lit = Math.max(0, Math.min(totalDots, Math.round(ratio * totalDots)));
  let out = "";
  for (let i = 0; i < totalDots; i++) {
    out += `<span class="di-dot${i < lit ? " is-lit" : ""}"></span>`;
  }
  box.innerHTML = out;
}

/* ==================== v43 BATTERY & CAMERA GUARD: AUTO-STOP SCANNER & MIC ON APP SWITCH / SCREEN LOCK ==================== */
function releaseLiveHardwareOnBackground() {
  if (topScannerRunning) closeTopSplitScanner();
  if (unifiedScannerRunning) closeHybridScanner();
  if (voiceKeepAliveActive) stopDirectVoiceBilling();
  if (calcVoiceActive) stopCalcVoice(false);
  stopActiveVoiceSearch();
  stopProdNameVoice(false);
}
function verifySessionAndDateOnForeground() {
  const today = getTodayKey();
  // Midnight Staff Session Auto-Expiry even if app stayed open in background overnight
  if (isStaffMode) {
    const sessDate = localStorage.getItem("dukaanStaffSessionDate") || "";
    if (sessDate && sessDate !== today) {
      isStaffMode = false;
      localStorage.setItem("dukaanIsStaffMode", "false");
      localStorage.removeItem("dukaanStaffSessionDate");
      renderAll();
      showPinOverlay("Yesterday's staff session expired — enter today's 6-digit code", "STAFF");
      return;
    }
  }
  // Refresh overnight business-date rollover banner if day changed
  renderBusinessDateRolloverBanner();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseLiveHardwareOnBackground();
  else verifySessionAndDateOnForeground();
});
window.addEventListener("pagehide", releaseLiveHardwareOnBackground);

/* ==================== v54 USB / BLUETOOTH HANDHELD BARCODE SCANNER (HID KEYBOARD WEDGE) ==================== */
let hwScanBuffer = "";
let hwScanLastKeyTime = 0;
let hwScanResetTimer = null;

function isHandheldScannerBlockedByOverlay() {
  const pinOv = document.getElementById("pinLockOverlay");
  if (pinOv && pinOv.style.display === "flex") return true;
  const authOv = document.getElementById("welcomeAuthOverlay");
  if (authOv && authOv.style.display === "flex") return true;
  const delPin = document.getElementById("deletePinModal");
  if (delPin && delPin.classList.contains("open")) return true;
  const confMod = document.getElementById("appConfirmModal");
  if (confMod && confMod.classList.contains("open")) return true;
  return false;
}

function handleHandheldBarcodeScanned(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code || code.length < 3) return;
  tapHaptic();

  // 1. If Add/Edit Product modal is open -> directly fill Barcode field
  const prodMod = document.getElementById("productModal");
  if (prodMod && prodMod.classList.contains("open")) {
    playMarimbaScanMatch();
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = code;
    tempProdBarcode = code;
    checkProductFormBarcodeDuplicate();
    const banner = document.getElementById("prodScanContextBanner");
    if (banner) {
      banner.className = "prod-scan-banner show found";
      banner.innerHTML = `<span>Scanner linked: <strong>${escapeHtml(code)}</strong></span>`;
    }
    return;
  }

  const matched = findProductByBarcode(code);

  // 2. Make Bill view -> 0.05s Supermart Speed direct cart add!
  if (activeViewName === "billing") {
    if (matched) {
      addProductToCart(matched.id, 1, { isScan: true });
      if (topScannerRunning) setTopBillHudStatus(`+1 ${matched.name} • ₹${matched.sell}`, true);
      return;
    }
    if (isStaffMode) {
      playUndoTone();
      speak("Item not found in store. Ask Store Owner to add.");
      return;
    }
    playAttentionBell();
    openExpressBarcodeModal(code, "BILL");
    return;
  }

  // 3. My Shop view -> Instant Product Details or Quick Add!
  if (activeViewName === "shop") {
    if (matched) {
      playMarimbaScanMatch();
      openShopItemQuickModal(matched.id);
      return;
    }
    if (isStaffMode) {
      playUndoTone();
      speak("Item not found in store. Only Store Owner can add new products.");
      return;
    }
    playAttentionBell();
    openProductModal(null, code, {
      scannedCode: code,
      checkingOnline: navigator.onLine,
      dataFound: false,
      origin: "BARCODE"
    });
    lookupManualBarcodeIntoProductModal(code);
  }
}

function initHandheldBarcodeWedge() {
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isHandheldScannerBlockedByOverlay()) {
      hwScanBuffer = "";
      return;
    }

    const activeEl = document.activeElement;
    const isTypingField = activeEl && (
      activeEl.tagName === "INPUT" ||
      activeEl.tagName === "TEXTAREA" ||
      activeEl.tagName === "SELECT" ||
      activeEl.isContentEditable
    );
    const isSearchBox = activeEl && (
      activeEl.id === "shopSearchInput" ||
      activeEl.id === "billingGridSearchInput"
    );

    // Do not hijack normal typing inside form inputs (except search boxes & prodBarcodeInput rapid bursts)
    if (isTypingField && !isSearchBox && activeEl.id !== "prodBarcodeInput") {
      hwScanBuffer = "";
      return;
    }

    const now = Date.now();
    const gap = now - hwScanLastKeyTime;

    if (e.key === "Enter" || e.key === "Tab") {
      if (hwScanBuffer.length >= 4 && gap <= 85) {
        const scanned = hwScanBuffer;
        hwScanBuffer = "";
        clearTimeout(hwScanResetTimer);
        e.preventDefault();
        e.stopPropagation();
        if (isSearchBox && activeEl) {
          activeEl.value = "";
          if (activeEl.id === "shopSearchInput") renderMyShopCatalog();
          else renderBillingGrid();
        }
        handleHandheldBarcodeScanned(scanned);
      } else {
        hwScanBuffer = "";
      }
      return;
    }

    if (e.key && e.key.length === 1) {
      if (gap > 60) {
        hwScanBuffer = e.key;
      } else {
        hwScanBuffer += e.key;
      }
      hwScanLastKeyTime = now;
      clearTimeout(hwScanResetTimer);
      hwScanResetTimer = setTimeout(() => { hwScanBuffer = ""; }, 180);
    }
  }, true);
}

// Clean obsolete older language pack cache keys from localStorage
try {
  Object.keys(localStorage).forEach(k => {
    if (k.startsWith("dukaanLangPack_") && !k.startsWith("dukaanLangPack_v59_")) {
      localStorage.removeItem(k);
    }
  });
} catch (e) {}

initHandheldBarcodeWedge();
initHoldToTalkVoiceButton();

// Sync automatically once Firebase Auth restores persisted owner session on boot
if (auth) {
  auth.onAuthStateChanged((user) => {
    if (user && !user.isAnonymous && !isStaffMode && getShop().isRegistered) {
      OWNER_UID = user.uid;
      localStorage.setItem("dukaanOwnerUid", user.uid);
      setSyncDot("ok");
      syncSubscriptionFromServer(false);
      syncToCloud();
    } else if (!user && db && !isStaffMode) {
      setSyncDot("off");
    }
  });
}

// Real HTTPS/localhost Service Worker (sw.js) for true offline PWA caching
if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js?v=59").catch(() => {});
}

const urlParams = new URLSearchParams(window.location.search);
const storeParam = urlParams.get("s") || urlParams.get("store");
const resolvedStorePhone = decodeStoreCode(storeParam);
const counterParam = urlParams.get("counter");
const snParam = urlParams.get("sn") || "";
const staffParam = urlParams.get("staff");

if (resolvedStorePhone && resolvedStorePhone.length === 10) {
  clearBootShield();
  initPublicCustomerStore(resolvedStorePhone);
} else {
  if (appState && appState.shop && appState.shop._needsExpiryPersist) {
    delete appState.shop._needsExpiryPersist;
    if (appState.shop.isRegistered) saveState();
  }
  restoreCartDraft();
  initLiquidGlassInteractions();
  renderAll();
  hydrateMediaFromIdb();
  if (counterParam) {
    openStaffCounterFromLink(counterParam, snParam, false);
  } else if (staffParam) {
    // Legacy ?staff= URLs are stripped immediately and routed to Lock Screen (ZERO auto-login bypass!)
    openStaffCounterFromLink("", snParam, true);
  } else {
    checkPinLockOnBoot();
  }
  if (db && getShop().isRegistered) { setSyncDot("ok"); syncToCloud(); }
  // Silently pre-warm AI Vision model & embeddings 1.5s after boot so My Shop Scan is instant (<1s)
  if (getShop().isRegistered) {
    setTimeout(prewarmBillingAiVision, 1500);
  }
}
