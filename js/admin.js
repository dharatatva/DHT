/* DukaanSathi Super Admin Console Logic — Email+Password Auth, Auto Config Discovery, Diagnostics & Legacy+Live Store Sync (v112 ES Module) */
const DEFAULT_PLATFORM_CONFIG = {
  plans: {
    Starter: {
      title: "Starter Plan", monthly: 99, quarterly: 269, yearly: 990, staffLimit: 1, tagline: "1 Staff • Fast POS",
      features: ["1 Owner + 1 Active Staff Device (Per-Day Code)", "Fast Photo, Barcode Scan, AI Scan & Voice Billing", "Udhaar Khata, Vaada Tarikh & Galla Match", "Cloud Sync + Local JSON Backup"]
    },
    Business: {
      title: "Business Plan", monthly: 199, quarterly: 549, yearly: 1990, staffLimit: 5, tagline: "5 Staff + GST",
      features: ["1 Owner + 5 Active Staff Devices (Per-Day Code)", "Dual Standard ↔ GST Billing + CA Summary Report", "Customer Loyalty Points & .vcf Broadcast Export", "Online WhatsApp Store + Supplier Ledger"]
    },
    Pro: {
      title: "Pro Plan", monthly: 399, quarterly: 1099, yearly: 3990, staffLimit: 15, tagline: "15 Staff + Priority",
      features: ["1 Owner + 15 Active Staff Devices (Per-Day Code)", "Business Plan ke sabhi features unlocked", "Priority Multi-Counter Staff Session Control", "Complete Sales, Profit & Wholesaler Ledger"]
    }
  },
  payment: { upiId: "", upiName: "DukaanSathi", supportPhone: "", qrImageDataUrl: "" },
  announcement: { enabled: false, id: "ann_default", title: "", message: "", tone: "info", ctaLabel: "", ctaUrl: "", updatedAt: "" }
};

let discoveredFirebaseConfig = null;
let discoveredAdminEmails = [];
let discoveredAdminPin = "";

function isValidFirebaseConfig(cfg) {
  if (!cfg || typeof cfg !== "object") return false;
  const k = String(cfg.apiKey || "").trim();
  const p = String(cfg.projectId || "").trim();
  return !!(k && k.length > 10 && !k.includes("YAHAN_APNA") && p && !p.includes("YAHAN_APNA"));
}

function parseFirebaseConfigFromText(text) {
  if (!text || typeof text !== "string") return null;
  const extract = (key) => {
    const m = text.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"'\\r\\n]+)["']`));
    return m ? m[1].trim() : "";
  };
  // Find all apiKey occurrences in case file has a fallback dummy plus a real key
  const apiMatches = [...text.matchAll(/["']?apiKey["']?\s*:\s*["']([^"'\r\n]+)["']/g)];
  let bestApiKey = "";
  let blockText = text;
  for (const m of apiMatches) {
    const val = (m[1] || "").trim();
    if (val && val.length > 10 && !val.includes("YAHAN_APNA")) {
      bestApiKey = val;
      const start = Math.max(0, m.index - 80);
      blockText = text.slice(start, Math.min(text.length, m.index + 900));
      break;
    }
  }
  if (!bestApiKey) return null;
  const pick = (key) => {
    const m = blockText.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"'\\r\\n]+)["']`));
    return m ? m[1].trim() : extract(key);
  };
  const cfg = {
    apiKey: bestApiKey,
    authDomain: pick("authDomain"),
    projectId: pick("projectId"),
    storageBucket: pick("storageBucket"),
    messagingSenderId: pick("messagingSenderId"),
    appId: pick("appId")
  };
  return isValidFirebaseConfig(cfg) ? cfg : null;
}

function parseExtrasFromConfigText(text) {
  if (!text) return;
  const emBlock = text.match(/(?:DUKAAN_SUPER_ADMIN_EMAILS|SUPER_ADMIN_EMAILS)\s*=\s*\[([\s\S]*?)\]/);
  if (emBlock) {
    const found = [...emBlock[1].matchAll(/["']([^"']+@[^"']+)["']/g)].map(m => m[1].trim().toLowerCase());
    if (found.length) discoveredAdminEmails = Array.from(new Set([...discoveredAdminEmails, ...found]));
  }
  const pinM = text.match(/(?:DUKAAN_SUPER_ADMIN_PIN|SUPER_ADMIN_DEFAULT_PIN)\s*=\s*["'](\d{4,6})["']/);
  if (pinM) discoveredAdminPin = pinM[1];
}

async function autoDiscoverFirebaseConfig() {
  // 1. Check already-discovered or global window/lexical config
  if (isValidFirebaseConfig(discoveredFirebaseConfig)) return discoveredFirebaseConfig;
  const globalCandidates = [
    window.DUKAAN_FIREBASE_CONFIG,
    window.FIREBASE_CONFIG,
    window.firebaseConfig
  ];
  try { if (typeof DUKAAN_FIREBASE_CONFIG !== "undefined") globalCandidates.push(DUKAAN_FIREBASE_CONFIG); } catch (e) {}
  try { if (typeof FIREBASE_CONFIG !== "undefined") globalCandidates.push(FIREBASE_CONFIG); } catch (e) {}
  try { if (typeof firebaseConfig !== "undefined") globalCandidates.push(firebaseConfig); } catch (e) {}
  for (const c of globalCandidates) {
    if (isValidFirebaseConfig(c)) {
      discoveredFirebaseConfig = c;
      return c;
    }
  }

  // 2. Check saved quick-connect config in localStorage
  try {
    const rawSaved = localStorage.getItem("dukaanAdminFirebaseConfig");
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (isValidFirebaseConfig(parsed)) {
        discoveredFirebaseConfig = parsed;
        return parsed;
      }
    }
  } catch (e) {}

  // 3. Auto-read from js/firebase-config.js, root firebase-config.js, OR js/state.js (fresh, cache-busted!)
  const probeUrls = [
    `./js/firebase-config.js?t=${Date.now()}`,
    `./firebase-config.js?t=${Date.now()}`,
    `./js/state.js?t=${Date.now()}`
  ];
  for (const url of probeUrls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const txt = await res.text();
      parseExtrasFromConfigText(txt);
      const parsed = parseFirebaseConfigFromText(txt);
      if (parsed) {
        discoveredFirebaseConfig = parsed;
        return parsed;
      }
    } catch (e) {}
  }
  return null;
}

function getSuperAdminEmails() {
  const arr = window.DUKAAN_SUPER_ADMIN_EMAILS || window.SUPER_ADMIN_EMAILS || [];
  const list = Array.isArray(arr) ? arr.map(x => String(x || "").trim().toLowerCase()).filter(Boolean) : [];
  discoveredAdminEmails.forEach(e => { if (!list.includes(e)) list.push(e); });
  if (!list.includes("dipeshksuryavanshi@gmail.com")) list.push("dipeshksuryavanshi@gmail.com");
  return list;
}
const INITIAL_ADMIN_PASS_HASH = "b3784ce71a2f814a231a6eee565ba00b6c69c692a81dd790aa311afed6b32508";
async function sha256Plain(str) {
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(String(str || ""));
    const hb = await window.crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hb)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return "";
}
function getDefaultSuperAdminPin() {
  return String(discoveredAdminPin || window.DUKAAN_SUPER_ADMIN_PIN || window.SUPER_ADMIN_DEFAULT_PIN || "2580");
}

window.__dsAdminBooted = true;
let db = null;
let auth = null;
let firebaseInitDone = false;
let firebaseInitPromise = null;
let isDemoMode = false;
let currentAdminUser = null;

let allStores = [];
let allRequests = [];
let allPayments = [];
let platformConfig = JSON.parse(JSON.stringify(DEFAULT_PLATFORM_CONFIG));

let activeStoreFilter = "ALL";
let activeReqFilter = "PENDING";
let activeStoreUid = null;
let pendingQrDataUrl = "";
let adminMasterPinHash = "";
let lastSyncErrorInfo = null;

async function sha256Hex(str) {
  const txt = String(str || "");
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode("ds_super_admin_pin_v1:" + txt);
    const hashBuf = await window.crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "fb_" + (h >>> 0).toString(16);
}

async function verifyMasterAdminPin(enteredPin) {
  const clean = String(enteredPin || "").trim();
  if (!/^\d{4,6}$/.test(clean)) return false;
  const enteredHash = await sha256Hex(clean);
  const expectedHash = adminMasterPinHash || await sha256Hex(getDefaultSuperAdminPin());
  return enteredHash === expectedHash;
}

export async function saveSuperAdminMasterPin() {
  const curPin = (document.getElementById("cfgCurAdminPin")?.value || "").trim();
  const newPin = (document.getElementById("cfgNewAdminPin")?.value || "").trim();
  if (!/^\d{4,6}$/.test(newPin)) {
    showToast("New PIN 4 se 6 digits ka number hona chahiye");
    return;
  }
  const ok = await verifyMasterAdminPin(curPin);
  if (!ok) {
    showToast("Current PIN galat hai!");
    return;
  }
  const newHash = await sha256Hex(newPin);
  adminMasterPinHash = newHash;
  if (!isDemoMode && db) {
    try {
      await db.collection("app_config").doc("admin_security").set({
        masterPinHash: newHash,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: currentAdminUser ? currentAdminUser.email : "super_admin"
      }, { merge: true });
    } catch (e) {
      showToast("PIN save error: " + (e.message || e));
      return;
    }
  }
  document.getElementById("cfgCurAdminPin").value = "";
  document.getElementById("cfgNewAdminPin").value = "";
  showToast("Super Admin Security PIN updated!");
}

const CYCLE_DAYS = { MONTHLY: 30, QUARTERLY: 90, YEARLY: 365 };

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysBetween(fromIso, toIso) {
  if (!fromIso || !toIso) return 0;
  const a = new Date(String(fromIso).slice(0, 10) + "T00:00:00").getTime();
  const b = new Date(String(toIso).slice(0, 10) + "T00:00:00").getTime();
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.ceil((b - a) / 86400000);
}

function addDaysIso(baseIso, addDays) {
  const d = new Date(String(baseIso || todayIso()).slice(0, 10) + "T00:00:00");
  d.setDate(d.getDate() + Number(addDays || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function showToast(msg) {
  const el = document.getElementById("admToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window.__admToastT);
  window.__admToastT = setTimeout(() => el.classList.remove("show"), 2600);
}

function showAuthMsg(msg, tone = "info") {
  const el = document.getElementById("admAuthMsg");
  if (!el) return;
  if (!msg) { el.className = "adm-auth-msg"; el.textContent = ""; return; }
  const cls = (tone === true || tone === "err") ? "is-err" : (tone === "ok" ? "is-ok" : "is-info");
  el.className = "adm-auth-msg " + cls;
  el.textContent = msg;
}

function getPlanRate(tier, cycle = "MONTHLY") {
  const p = (platformConfig.plans && platformConfig.plans[tier]) || DEFAULT_PLATFORM_CONFIG.plans[tier];
  if (!p) return 0;
  if (cycle === "YEARLY") return Number(p.yearly) || 0;
  if (cycle === "QUARTERLY") return Number(p.quarterly) || 0;
  return Number(p.monthly) || 0;
}

function getPlanStaffLimit(tier) {
  const p = (platformConfig.plans && platformConfig.plans[tier]) || DEFAULT_PLATFORM_CONFIG.plans[tier];
  return p ? (Number(p.staffLimit) || 1) : 1;
}

// Shared Exact Pro-Rata Upgrade / Mid-Cycle Switch Calculator
export function computeProRataUpgrade(store, targetTier, targetCycle = "MONTHLY") {
  const tDays = CYCLE_DAYS[targetCycle] || 30;
  const grossPrice = targetTier === "TRIAL" ? 0 : getPlanRate(targetTier, targetCycle);
  const today = todayIso();
  const remDays = Math.max(0, daysBetween(today, store.planExpiresAt));
  const curTier = store.planTier || "TRIAL";
  const curCycle = store.planCycle || "MONTHLY";
  const curCycleDays = CYCLE_DAYS[curCycle] || 30;
  const isPaidActive = curTier !== "TRIAL" && remDays > 0 && !store.suspended;

  if (targetTier === "TRIAL") {
    return {
      mode: "TRIAL",
      grossPrice: 0,
      unusedCredit: 0,
      netPayable: 0,
      remainingDays: remDays,
      newTotalDays: 14,
      newExpiresAt: addDaysIso(today, 14),
      summary: "Reset / extend 14-day free trial"
    };
  }

  // Case 1: Same Plan Renewal -> stack days onto existing remaining days
  if (isPaidActive && curTier === targetTier) {
    const newTotalDays = remDays + tDays;
    return {
      mode: "RENEW",
      grossPrice,
      unusedCredit: 0,
      netPayable: grossPrice,
      remainingDays: remDays,
      newTotalDays,
      newExpiresAt: addDaysIso(today, newTotalDays),
      summary: `Renewal adds ${tDays}d onto ${remDays}d left (${newTotalDays}d total)`
    };
  }

  // Case 2: Mid-Cycle Plan Switch (Starter <-> Business <-> Pro) -> Pro-Rata Unused Value Credit!
  if (isPaidActive && curTier !== targetTier) {
    const curPaidAmt = Number(store.planPaidAmount) > 0
      ? Number(store.planPaidAmount)
      : getPlanRate(curTier, curCycle);
    const effectiveRem = Math.min(remDays, curCycleDays);
    const dailyRate = curPaidAmt / Math.max(1, curCycleDays);
    const unusedCredit = Math.round(dailyRate * effectiveRem);

    if (grossPrice > unusedCredit) {
      const netPayable = Math.max(0, Math.round(grossPrice - unusedCredit));
      return {
        mode: "SWITCH_UPGRADE",
        grossPrice,
        unusedCredit,
        netPayable,
        remainingDays: remDays,
        curCycleDays,
        curPaidAmt,
        newTotalDays: tDays,
        newExpiresAt: addDaysIso(today, tDays),
        summary: `Credit ₹${unusedCredit} (${effectiveRem}/${curCycleDays}d of ${curTier}) adjusted against ₹${grossPrice}`
      };
    } else {
      const targetDaily = Math.max(1, grossPrice / tDays);
      const convertedDays = Math.max(tDays, Math.round(unusedCredit / targetDaily));
      return {
        mode: "SWITCH_CREDIT_COVERED",
        grossPrice,
        unusedCredit,
        netPayable: 0,
        remainingDays: remDays,
        curCycleDays,
        curPaidAmt,
        newTotalDays: convertedDays,
        newExpiresAt: addDaysIso(today, convertedDays),
        summary: `Credit ₹${unusedCredit} covers full plan and converts to ${convertedDays} days`
      };
    }
  }

  // Case 3: Fresh Paid Activation (from Trial or Expired)
  return {
    mode: "NEW_PAID",
    grossPrice,
    unusedCredit: 0,
    netPayable: grossPrice,
    remainingDays: remDays,
    newTotalDays: tDays,
    newExpiresAt: addDaysIso(today, tDays),
    summary: `Fresh ${targetTier} (${targetCycle.toLowerCase()}) for ${tDays} days`
  };
}

function isAllowedAdminEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return false;
  return getSuperAdminEmails().includes(clean);
}

function prefillAdminEmailInputs() {
  const saved = localStorage.getItem("dukaanAdminLastEmail") || "";
  const defEmail = saved || "dipeshksuryavanshi@gmail.com";
  const lInp = document.getElementById("admLoginEmail");
  if (lInp) lInp.value = defEmail;
}

export function toggleAdminPassVis(inputId, btnEl) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  if (btnEl) btnEl.textContent = show ? "Hide" : "Show";
}

function formatEmailAuthError(err) {
  const code = (err && err.code) || "";
  if (code === "auth/user-not-found" || code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/email-already-in-use") {
    return "Password galat hai. Sahi password daalein, ya niche 'Forgot Password? Reset via Email' par click karke apni email par reset link bhejein.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Firebase Console -> Authentication -> Sign-in method mein 'Email/Password' ON karein.";
  }
  if (code === "auth/too-many-requests") {
    return "Bahut zyada tries ho gaye — 2 minute ruk kar try karein ya 'Forgot Password' se reset email bhejein.";
  }
  return (err && err.message) ? `${code ? code + ": " : ""}${err.message}` : "Login error.";
}

async function initFirebase() {
  prefillAdminEmailInputs();
  if (firebaseInitDone && auth) return true;
  if (firebaseInitPromise) return firebaseInitPromise;

  firebaseInitPromise = (async () => {
    // Wait briefly if deferred Firebase SDK scripts are still finishing
    let tries = 0;
    while (typeof firebase === "undefined" && tries < 25) {
      await new Promise(r => setTimeout(r, 120));
      tries++;
    }
    if (typeof firebase === "undefined") {
      showAuthMsg("Firebase SDK load nahi hua — internet check karke page refresh karein.", "err");
      return false;
    }

    const fbCfg = await autoDiscoverFirebaseConfig();
    const qBox = document.getElementById("admQuickConfigBox");
    if (!fbCfg) {
      if (qBox) qBox.style.display = "block";
      showAuthMsg("Server par js/firebase-config.js aur js/state.js mein abhi dummy key (YAHAN_APNA...) dikh rahi hai. Apna asli Firebase config niche paste karke Save & Connect dabayein (ya GitHub par js/firebase-config.js update karein).", "err");
      return false;
    }
    if (qBox) qBox.style.display = "none";

    try {
      // Dedicated named Firebase app instance so Super Admin login NEVER collides with Store App login in the same browser!
      const ADMIN_APP_NAME = "DukaanSathiAdmin";
      let adminApp = (firebase.apps || []).find(a => a && a.name === ADMIN_APP_NAME);
      if (!adminApp) {
        adminApp = firebase.initializeApp(fbCfg, ADMIN_APP_NAME);
      }
      db = adminApp.firestore();
      auth = adminApp.auth();
      firebaseInitDone = true;
      showAuthMsg("");

      auth.onAuthStateChanged(async (user) => {
        if (!user) {
          currentAdminUser = null;
          document.getElementById("admAuthScreen").style.display = "flex";
          document.getElementById("admAppShell").style.display = "none";
          return;
        }
        if (!isAllowedAdminEmail(user.email)) {
          showAuthMsg(`Access Denied: ${user.email} Super Admin allowlist mein nahi hai.`, "err");
          await auth.signOut();
          return;
        }
        currentAdminUser = user;
        onAdminSignedIn(user);
      });
      return true;
    } catch (e) {
      showAuthMsg("Firebase init error: " + (e.message || e), "err");
      return false;
    }
  })();

  const ok = await firebaseInitPromise;
  if (!ok) firebaseInitPromise = null;
  return ok;
}

export function resetSavedAdminFirebaseConfig() {
  try { localStorage.removeItem("dukaanAdminFirebaseConfig"); } catch (e) {}
  showToast("Saved config cleared — reloading...");
  setTimeout(() => window.location.reload(), 400);
}

export async function saveQuickFirebaseConfig() {
  const raw = (document.getElementById("admQuickConfigInput")?.value || "").trim();
  const parsed = parseFirebaseConfigFromText(raw);
  if (!parsed) {
    showAuthMsg("Valid Firebase config nahi mila — apiKey (AIza...) aur projectId wala poora block paste karein.", "err");
    return;
  }
  try {
    localStorage.setItem("dukaanAdminFirebaseConfig", JSON.stringify(parsed));
  } catch (e) {}
  discoveredFirebaseConfig = parsed;
  firebaseInitPromise = null;
  const ok = await initFirebase();
  if (ok) {
    showAuthMsg("Firebase connected! Ab upar password daal kar Sign In dabayein.", "ok");
  }
}

export async function signInSuperAdminEmail() {
  if (!auth) await initFirebase();
  if (!auth) {
    const qBox = document.getElementById("admQuickConfigBox");
    if (qBox) qBox.style.display = "block";
    showAuthMsg("Firebase connect nahi hua — niche Firebase config paste karke Save & Connect dabayein ya GitHub par js/firebase-config.js mein asli keys save karein.", "err");
    return;
  }
  const email = (document.getElementById("admLoginEmail")?.value || "").trim().toLowerCase();
  const pass = document.getElementById("admLoginPass")?.value || "";
  if (!email || !pass) {
    showAuthMsg("Admin Email ID aur Password dono daalein.", "err");
    return;
  }
  if (!isAllowedAdminEmail(email)) {
    showAuthMsg(`Sirf authorized Super Admin (${email}) hi login kar sakta hai.`, "err");
    return;
  }
  const btn = document.getElementById("admLoginSubmitBtn");
  if (btn) { btn.disabled = true; btn.textContent = "Signing in..."; }
  showAuthMsg("Signing in...", "info");
  try {
    localStorage.setItem("dukaanAdminLastEmail", email);
    await auth.signInWithEmailAndPassword(email, pass);
    showAuthMsg("");
  } catch (err) {
    const code = (err && err.code) || "";
    // Seamless first-time login: if initial password matches & Firebase Auth account hasn't been created yet, create it automatically!
    if (code === "auth/user-not-found" || code === "auth/invalid-credential") {
      const enteredHash = await sha256Plain("ds_admin_init_v1:" + pass);
      if (enteredHash && enteredHash === INITIAL_ADMIN_PASS_HASH) {
        try {
          await auth.createUserWithEmailAndPassword(email, pass);
          showAuthMsg("");
          showToast("Super Admin account activated!");
          return;
        } catch (cErr) {
          showAuthMsg(formatEmailAuthError(cErr), "err");
          return;
        }
      }
    }
    showAuthMsg(formatEmailAuthError(err), "err");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Sign In"; }
  }
}

export async function sendSuperAdminResetEmail() {
  if (!auth) await initFirebase();
  if (!auth) {
    const qBox = document.getElementById("admQuickConfigBox");
    if (qBox) qBox.style.display = "block";
    showAuthMsg("Pehle Firebase config connect karein, tab password reset email jayega.", "err");
    return;
  }
  const email = (document.getElementById("admLoginEmail")?.value || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    showAuthMsg("Password reset link bhejne ke liye upar apna Admin Email ID daalein.", "err");
    document.getElementById("admLoginEmail")?.focus();
    return;
  }
  if (!isAllowedAdminEmail(email)) {
    showAuthMsg(`Yeh email (${email}) DUKAAN_SUPER_ADMIN_EMAILS mein nahi hai.`, "err");
    return;
  }
  try {
    await auth.sendPasswordResetEmail(email);
    showAuthMsg(`Password reset link "${email}" par bhej diya gaya hai! Apna Email Inbox (ya Spam folder) check karke naya password set karein aur wapas login karein.`, "ok");
  } catch (err) {
    showAuthMsg(formatEmailAuthError(err), "err");
  }
}

export async function sendLoggedInAdminResetEmail() {
  if (isDemoMode || !auth || !currentAdminUser || !currentAdminUser.email) {
    showToast("Live Firebase Admin login par available hai");
    return;
  }
  try {
    await auth.sendPasswordResetEmail(currentAdminUser.email);
    showToast(`Reset link sent to ${currentAdminUser.email}!`);
  } catch (err) {
    showToast("Reset email error: " + (err.message || err));
  }
}

export async function signOutSuperAdmin() {
  if (isDemoMode) {
    isDemoMode = false;
    document.getElementById("admAuthScreen").style.display = "flex";
    document.getElementById("admAppShell").style.display = "none";
    return;
  }
  if (auth) await auth.signOut();
}

export function enterAdminDemoPreview() {
  isDemoMode = true;
  const t = todayIso();
  allStores = [
    {
      uid: "demo_1", shopName: "Shree Ganesh Kirana", ownerPhone: "9826011122", city: "Indore", category: "KIRANA",
      storeCode: "SGK1", planTier: "Starter", planCycle: "MONTHLY", planPaidAmount: 99, planExpiresAt: addDaysIso(t, 18),
      maxStaffAllowed: 1, activeStaffCount: 1, productsCount: 142, customersCount: 64, billsTodayCount: 19, salesToday: 12450,
      createdAt: addDaysIso(t, -12), lastActiveDate: t, lastLoginAt: new Date().toISOString(), appVersion: "v112",
      suspended: false, agentSource: "Direct Visit", adminNotes: "Interested in Business GST plan next week"
    },
    {
      uid: "demo_2", shopName: "Patel Medical Store", ownerPhone: "9893022233", city: "Bhopal", category: "MEDICAL",
      storeCode: "PMS2", planTier: "Business", planCycle: "YEARLY", planPaidAmount: 1990, planExpiresAt: addDaysIso(t, 4),
      maxStaffAllowed: 5, activeStaffCount: 3, productsCount: 610, customersCount: 215, billsTodayCount: 34, salesToday: 28900,
      createdAt: addDaysIso(t, -361), lastActiveDate: t, lastLoginAt: new Date().toISOString(), appVersion: "v112",
      suspended: false, agentSource: "Referral", adminNotes: "Renewal due in 4 days"
    },
    {
      uid: "demo_3", shopName: "Verma General Mart", ownerPhone: "9755033344", city: "Ujjain", category: "KIRANA",
      storeCode: "VGM3", planTier: "TRIAL", planCycle: "MONTHLY", planPaidAmount: 0, planExpiresAt: addDaysIso(t, -2),
      maxStaffAllowed: 1, activeStaffCount: 0, productsCount: 35, customersCount: 8, billsTodayCount: 0, salesToday: 0,
      createdAt: addDaysIso(t, -16), lastActiveDate: addDaysIso(t, -9), lastLoginAt: addDaysIso(t, -9), appVersion: "v103",
      suspended: false, agentSource: "Self", adminNotes: ""
    }
  ];
  allRequests = [
    {
      id: "req_demo_1", uid: "demo_1", storeName: "Shree Ganesh Kirana", ownerPhone: "9826011122",
      currentPlan: "Starter", targetPlan: "Business", cycle: "MONTHLY", cycleDays: 30,
      grossAmount: 199, proRataCredit: 59, netPayable: 140, utr: "434819283746",
      status: "PENDING", createdAt: new Date().toISOString()
    }
  ];
  allPayments = [
    {
      id: "pay_demo_1", uid: "demo_2", storeName: "Patel Medical Store", ownerPhone: "9893022233",
      planTier: "Business", cycle: "YEARLY", amount: 1990, mode: "UPI", utr: "401122334455",
      date: todayIso(), createdAt: new Date().toISOString()
    }
  ];
  onAdminSignedIn({ displayName: "Demo Super Admin", email: "demo@dukaansathi.local", photoURL: "" });
  showToast("Demo Preview Loaded (Connect Firebase for Live Data)");
}

function onAdminSignedIn(user) {
  document.getElementById("admAuthScreen").style.display = "none";
  document.getElementById("admAppShell").style.display = "block";
  const emailEl = document.getElementById("admUserEmail");
  if (emailEl) emailEl.textContent = user.email || "Super Admin";
  const avEl = document.getElementById("admUserAvatar");
  if (avEl) {
    avEl.innerHTML = user.photoURL
      ? `<img src="${esc(user.photoURL)}" alt="" />`
      : esc((user.displayName || user.email || "SA").slice(0, 2).toUpperCase());
  }
  if (isDemoMode) {
    renderAllAdminViews();
  } else {
    refreshAllAdminData(false);
  }
}

function firestoreTsToIsoDate(val) {
  if (!val) return "";
  try {
    if (typeof val.toDate === "function") {
      const d = val.toDate();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    if (typeof val.seconds === "number") {
      const d = new Date(val.seconds * 1000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      return val.slice(0, 10);
    }
  } catch (e) {}
  return "";
}

function buildSummaryFromRawStoreDoc(uid, data) {
  const d = data || {};
  const st = d.state || {};
  const shop = st.shop || (Array.isArray(st.shops) && st.shops[0]) || {};
  const updatedDate = firestoreTsToIsoDate(d.updatedAt) || firestoreTsToIsoDate(shop.businessDate) || "";
  const createdDate = firestoreTsToIsoDate(shop.createdAt) || updatedDate || todayIso();

  let expDate = String(shop.planExpiresAt || "").slice(0, 10);
  if (!expDate) {
    const baseD = updatedDate || createdDate || todayIso();
    const dLeft = (typeof shop.daysLeft === "number" && !isNaN(shop.daysLeft)) ? shop.daysLeft : 14;
    expDate = addDaysIso(baseD, dLeft);
  }

  const billsArr = Array.isArray(shop.billsToday) ? shop.billsToday : [];
  const prodsArr = Array.isArray(shop.products) ? shop.products : [];
  const custsArr = Array.isArray(shop.customers) ? shop.customers : [];
  const staffArr = Array.isArray(d.activeStaffDevices)
    ? d.activeStaffDevices
    : (Array.isArray(shop.activeStaffDevices) ? shop.activeStaffDevices : []);

  return {
    uid,
    ownerUid: d.ownerUid || uid,
    ownerPhone: String(d.ownerPhone || shop.phone || shop.ownerPhone || ""),
    storeCode: String(d.storeCode || ""),
    shopName: String(d.shopName || shop.name || "Unnamed Store"),
    city: String(shop.city || d.city || ""),
    category: String(d.category || shop.category || "KIRANA"),
    planTier: String(shop.planTier || "TRIAL"),
    planName: String(d.planName || shop.planName || "Free trial active"),
    planCycle: String(shop.planCycle || "MONTHLY"),
    planPaidAmount: Number(shop.planPaidAmount) || 0,
    planExpiresAt: expDate,
    subscriptionActive: shop.subscriptionActive !== false,
    onHold: !!(shop.onHold || shop.suspended),
    suspended: !!(shop.suspended || shop.onHold),
    holdReason: String(shop.holdReason || ""),
    maxStaffAllowed: Number(d.maxStaffAllowed || shop.maxStaffAllowed) || 1,
    activeStaffCount: staffArr.length,
    productsCount: prodsArr.length,
    customersCount: custsArr.length,
    billsTodayCount: billsArr.length,
    salesToday: Math.round(Number(d.totalSalesToday ?? shop.salesToday) || 0),
    gstEnabled: !!shop.gstEnabled,
    onlineOrdersEnabled: !!shop.onlineOrdersEnabled,
    createdAt: createdDate,
    lastActiveDate: updatedDate || createdDate,
    lastLoginAt: String(shop.lastLoginAt || ""),
    appVersion: String(shop.appVersion || "v103/legacy"),
    agentSource: "",
    adminNotes: ""
  };
}

export async function refreshAllAdminData(showFeedback = false) {
  if (isDemoMode) {
    renderAllAdminViews();
    if (showFeedback) showToast("Demo data refreshed");
    return;
  }
  if (!db) return;
  lastSyncErrorInfo = null;
  try {
    // Ensure fresh Firebase Auth token claims before hitting Firestore Rules
    if (auth && auth.currentUser && typeof auth.currentUser.getIdToken === "function") {
      try { await auth.currentUser.getIdToken(true); } catch (e) {}
    }

    const failedCols = [];
    const safeGet = (label, promise) => promise.catch((e) => {
      failedCols.push(`${label}: ${(e && (e.code || e.message)) || "denied"}`);
      return null;
    });

    const [cfgSnap, secSnap, adminStoresSnap, rawStoresSnap, reqSnap, paySnap] = await Promise.all([
      safeGet("app_config/platform", db.collection("app_config").doc("platform").get()),
      db.collection("app_config").doc("admin_security").get().catch(() => null),
      safeGet("admin_stores", db.collection("admin_stores").get()),
      safeGet("stores", db.collection("stores").get()),
      db.collection("payment_requests").orderBy("createdAt", "desc").limit(200).get()
        .catch(() => safeGet("payment_requests", db.collection("payment_requests").get())),
      db.collection("subscription_payments").orderBy("createdAt", "desc").limit(300).get()
        .catch(() => safeGet("subscription_payments", db.collection("subscription_payments").get()))
    ]);

    if (!adminStoresSnap && !rawStoresSnap && failedCols.length) {
      const projId = (discoveredFirebaseConfig && discoveredFirebaseConfig.projectId)
        || (firebase.apps[0] && firebase.apps[0].options && firebase.apps[0].options.projectId)
        || "unknown";
      const uEmail = (currentAdminUser && currentAdminUser.email) || "not-signed-in";
      const uVerified = !!(currentAdminUser && currentAdminUser.emailVerified);
      lastSyncErrorInfo = { projId, uEmail, uVerified, failedCols };
      allStores = [];
      renderAllAdminViews();
      showToast("Permission denied — niche details dekhein");
      return;
    }

    if (secSnap && secSnap.exists && secSnap.data() && secSnap.data().masterPinHash) {
      adminMasterPinHash = String(secSnap.data().masterPinHash);
    }

    if (cfgSnap && cfgSnap.exists) {
      const d = cfgSnap.data() || {};
      platformConfig = {
        plans: { ...DEFAULT_PLATFORM_CONFIG.plans, ...(d.plans || {}) },
        payment: { ...DEFAULT_PLATFORM_CONFIG.payment, ...(d.payment || {}) },
        announcement: { ...DEFAULT_PLATFORM_CONFIG.announcement, ...(d.announcement || {}) }
      };
    }

    // Merge BOTH `stores` (existing/legacy accounts) and `admin_stores` (v104+ telemetry & admin overrides)
    const storeMap = new Map();
    const existingAdminUids = new Set();

    if (rawStoresSnap && rawStoresSnap.docs) {
      rawStoresSnap.docs.forEach(doc => {
        const rawSummary = buildSummaryFromRawStoreDoc(doc.id, doc.data());
        storeMap.set(doc.id, rawSummary);
      });
    }

    if (adminStoresSnap && adminStoresSnap.docs) {
      adminStoresSnap.docs.forEach(doc => {
        existingAdminUids.add(doc.id);
        const ad = doc.data() || {};
        const prev = storeMap.get(doc.id) || {};
        const merged = {
          ...prev,
          ...ad,
          uid: doc.id,
          shopName: ad.shopName || prev.shopName || "Unnamed Store",
          ownerPhone: ad.ownerPhone || prev.ownerPhone || "",
          storeCode: ad.storeCode || prev.storeCode || "",
          city: ad.city || prev.city || "",
          category: ad.category || prev.category || "KIRANA",
          productsCount: Math.max(Number(ad.productsCount) || 0, Number(prev.productsCount) || 0),
          customersCount: Math.max(Number(ad.customersCount) || 0, Number(prev.customersCount) || 0),
          billsTodayCount: (ad.lastActiveDate && prev.lastActiveDate && ad.lastActiveDate >= prev.lastActiveDate)
            ? (Number(ad.billsTodayCount) || 0)
            : Math.max(Number(ad.billsTodayCount) || 0, Number(prev.billsTodayCount) || 0),
          salesToday: (ad.lastActiveDate && prev.lastActiveDate && ad.lastActiveDate >= prev.lastActiveDate)
            ? (Number(ad.salesToday) || 0)
            : Math.max(Number(ad.salesToday) || 0, Number(prev.salesToday) || 0),
          lastActiveDate: (ad.lastActiveDate && prev.lastActiveDate)
            ? (ad.lastActiveDate >= prev.lastActiveDate ? ad.lastActiveDate : prev.lastActiveDate)
            : (ad.lastActiveDate || prev.lastActiveDate || "")
        };
        storeMap.set(doc.id, merged);
      });
    }

    // Silently backfill legacy `stores` docs into `admin_stores` so future refreshes & filters stay synced
    if (rawStoresSnap && rawStoresSnap.docs) {
      rawStoresSnap.docs.forEach(doc => {
        if (!existingAdminUids.has(doc.id)) {
          const s = storeMap.get(doc.id);
          if (s) {
            const { uid: _u, ...toSave } = s;
            db.collection("admin_stores").doc(doc.id).set({
              ...toSave,
              updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true }).catch(() => {});
          }
        }
      });
    }

    allStores = Array.from(storeMap.values());
    allStores.sort((a, b) => String(b.lastActiveDate || b.createdAt || "").localeCompare(String(a.lastActiveDate || a.createdAt || "")));
    allRequests = (reqSnap && reqSnap.docs) ? reqSnap.docs.map(doc => ({ id: doc.id, ...(doc.data() || {}) })) : [];
    allPayments = (paySnap && paySnap.docs) ? paySnap.docs.map(doc => ({ id: doc.id, ...(doc.data() || {}) })) : [];

    renderAllAdminViews();
    if (showFeedback) showToast(`Synced ${allStores.length} store${allStores.length === 1 ? "" : "s"}!`);
  } catch (e) {
    showToast("Sync error: " + (e.message || "Check Firestore rules"));
  }
}

function renderAllAdminViews() {
  renderOverviewKpis();
  renderStoresList();
  renderRequestsList();
  renderPaymentsList();
  populateSettingsForm();
}

function renderOverviewKpis() {
  const t = todayIso();
  const monthPrefix = t.slice(0, 7);
  const weekAgo = addDaysIso(t, -7);

  let newToday = 0, activeToday = 0, active7d = 0, dormant = 0;
  let dueSoon = 0, trialC = 0, starterC = 0, bizC = 0, proC = 0, expC = 0;

  allStores.forEach(s => {
    const created = String(s.createdAt || "").slice(0, 10);
    const lastAct = String(s.lastActiveDate || "").slice(0, 10);
    if (created === t) newToday++;
    if (lastAct === t) activeToday++;
    if (lastAct && lastAct >= weekAgo) active7d++;
    else dormant++;

    const rem = daysBetween(t, s.planExpiresAt);
    const isExp = rem <= 0 || s.suspended;
    if (!s.suspended && rem > 0 && rem <= 7) dueSoon++;

    if (isExp) expC++;
    else if (s.planTier === "Starter") starterC++;
    else if (s.planTier === "Business") bizC++;
    else if (s.planTier === "Pro") proC++;
    else trialC++;
  });

  const pendingReqs = allRequests.filter(r => r.status === "PENDING").length;
  let monthRev = 0, totalRev = 0;
  allPayments.forEach(p => {
    const amt = Number(p.amount) || 0;
    totalRev += amt;
    if (String(p.date || p.createdAt || "").startsWith(monthPrefix)) monthRev += amt;
  });

  document.getElementById("kpiTotalStores").textContent = allStores.length;
  document.getElementById("kpiNewSignupsSub").textContent = `${newToday} new today`;
  document.getElementById("kpiActiveToday").textContent = activeToday;
  document.getElementById("kpiActiveSub").textContent = `${active7d} in 7d • ${dormant} dormant`;
  document.getElementById("kpiMonthRev").textContent = `₹${Math.round(monthRev).toLocaleString("en-IN")}`;
  document.getElementById("kpiTotalRevSub").textContent = `All-time ₹${Math.round(totalRev).toLocaleString("en-IN")}`;
  document.getElementById("kpiDueSoonCount").textContent = `${dueSoon} / ${pendingReqs}`;
  document.getElementById("kpiPendingSub").textContent = `${pendingReqs} payment approvals waiting`;

  document.getElementById("splitTrial").textContent = trialC;
  document.getElementById("splitStarter").textContent = starterC;
  document.getElementById("splitBusiness").textContent = bizC;
  document.getElementById("splitPro").textContent = proC;
  document.getElementById("splitExpired").textContent = expC;

  const badge = document.getElementById("admPendingBadge");
  if (badge) {
    badge.textContent = pendingReqs;
    badge.classList.toggle("show", pendingReqs > 0);
  }
}

export function switchAdminTab(tab) {
  const map = {
    STORES: ["admTabStores", "navStores"],
    APPROVALS: ["admTabApprovals", "navApprovals"],
    PAYMENTS: ["admTabPayments", "navPayments"],
    SETTINGS: ["admTabSettings", "navSettings"]
  };
  Object.keys(map).forEach(k => {
    const pane = document.getElementById(map[k][0]);
    const btn = document.getElementById(map[k][1]);
    if (pane) pane.style.display = k === tab ? "block" : "none";
    if (btn) btn.classList.toggle("active", k === tab);
  });
}

export function setStoreFilter(f) {
  activeStoreFilter = f;
  document.querySelectorAll("#admStoreFilters .adm-chip").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-filter") === f);
  });
  renderStoresList();
}

export function renderStoresList() {
  const listEl = document.getElementById("admStoresList");
  if (!listEl) return;
  const q = (document.getElementById("admStoreSearch")?.value || "").trim().toLowerCase();
  const t = todayIso();
  const weekAgo = addDaysIso(t, -7);

  const filtered = allStores.filter(s => {
    const rem = daysBetween(t, s.planExpiresAt);
    const isHeld = !!(s.onHold || s.suspended);
    const lastAct = String(s.lastActiveDate || "").slice(0, 10);
    if (activeStoreFilter === "ACTIVE_TODAY" && lastAct !== t) return false;
    if (activeStoreFilter === "PAID" && !(s.planTier && s.planTier !== "TRIAL" && rem > 0 && !isHeld)) return false;
    if (activeStoreFilter === "TRIAL" && !((!s.planTier || s.planTier === "TRIAL") && rem > 0 && !isHeld)) return false;
    if (activeStoreFilter === "DUE_SOON" && !(rem > 0 && rem <= 7 && !isHeld)) return false;
    if (activeStoreFilter === "EXPIRED" && !(rem <= 0 && !isHeld)) return false;
    if (activeStoreFilter === "INACTIVE" && (lastAct && lastAct >= weekAgo)) return false;
    if (activeStoreFilter === "ON_HOLD" && !isHeld) return false;
    if (!q) return true;
    const hay = `${s.shopName || ""} ${s.ownerPhone || ""} ${s.city || ""} ${s.storeCode || ""} ${s.agentSource || ""} ${s.planTier || ""}`.toLowerCase();
    return hay.includes(q);
  });

  if (lastSyncErrorInfo) {
    const info = lastSyncErrorInfo;
    listEl.innerHTML = `
      <div class="adm-diag-card">
        <strong>Firestore Permission Blocked (Rules Update Required)</strong>
        <div>Firebase Console → <b>Firestore Database → Rules</b> mein aapke is exact project ke rules abhi updated nahi hain (GitHub par file dalne se Firebase Rules update nahi hote — Console mein paste karke <b>Publish</b> karna zaroori hai).</div>
        <div class="adm-diag-meta">
          Project ID: <b>${esc(info.projId)}</b><br/>
          Admin Email: <b>${esc(info.uEmail)}</b> (verified: ${info.uVerified})<br/>
          Blocked: ${esc(info.failedCols.join(" | "))}
        </div>
        <div class="adm-req-actions">
          <button type="button" class="adm-btn primary" onclick="refreshAllAdminData(true)">Retry Sync</button>
          <button type="button" class="adm-btn ghost" onclick="resetSavedAdminFirebaseConfig()">Reset Config</button>
        </div>
      </div>`;
    return;
  }

  if (!filtered.length) {
    listEl.innerHTML = `<div class="adm-empty">No stores match this filter.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => {
    const rem = daysBetween(t, s.planExpiresAt);
    const isHeld = !!(s.onHold || s.suspended);
    let badgeCls = "trial", badgeTxt = "Trial";
    if (isHeld) { badgeCls = "hold"; badgeTxt = "On Hold"; }
    else if (rem <= 0) { badgeCls = "expired"; badgeTxt = "Expired"; }
    else if (s.planTier === "Starter") { badgeCls = "starter"; badgeTxt = "Starter"; }
    else if (s.planTier === "Business") { badgeCls = "business"; badgeTxt = "Business"; }
    else if (s.planTier === "Pro") { badgeCls = "pro"; badgeTxt = "Pro"; }

    const daysCls = isHeld ? "is-warn" : (rem <= 0 ? "is-red" : (rem <= 7 ? "is-warn" : ""));
    const daysTxt = isHeld ? "On Hold" : (rem <= 0 ? `Overdue ${Math.abs(rem)}d` : `${rem}d left`);
    const safeUid = esc(s.uid);

    return `
      <div class="adm-card adm-store-row" onclick="openStoreDrawer('${safeUid}')">
        <div class="adm-store-main">
          <div class="adm-store-head">
            <span class="adm-store-name">${esc(s.shopName || "Unnamed Store")}</span>
            <span class="adm-badge ${badgeCls}">${badgeTxt}</span>
            ${(!s.suspended && rem > 0 && rem <= 7) ? `<span class="adm-badge due">Due Soon</span>` : ""}
          </div>
          <div class="adm-store-meta">
            📞 ${esc(s.ownerPhone || "—")}${s.city ? " • " + esc(s.city) : ""} • ${esc(s.appVersion || "v104")}<br/>
            Bills today: <b>${s.billsTodayCount || 0}</b> (₹${Math.round(s.salesToday || 0).toLocaleString("en-IN")}) • Last active: <b>${esc(s.lastActiveDate || "—")}</b>
          </div>
        </div>
        <div class="adm-store-right">
          <span class="adm-days-pill ${daysCls}">${daysTxt}</span>
          <button type="button" class="adm-mini-wa" onclick="event.stopPropagation(); sendWhatsAppReminder('${safeUid}')">WhatsApp</button>
        </div>
      </div>`;
  }).join("");
}

export function setReqFilter(f) {
  activeReqFilter = f;
  document.querySelectorAll("#admReqFilters .adm-chip").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-rfilter") === f);
  });
  renderRequestsList();
}

export function renderRequestsList() {
  const listEl = document.getElementById("admRequestsList");
  if (!listEl) return;
  const filtered = allRequests.filter(r => activeReqFilter === "ALL" || r.status === activeReqFilter);
  if (!filtered.length) {
    listEl.innerHTML = `<div class="adm-empty">No ${activeReqFilter.toLowerCase()} payment requests.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(r => {
    const safeId = esc(r.id);
    const isPend = r.status === "PENDING";
    const statusCls = r.status === "APPROVED" ? "starter" : (r.status === "REJECTED" ? "expired" : "pending");
    return `
      <div class="adm-card adm-req-card">
        <div class="adm-req-top">
          <div>
            <div class="adm-store-head">
              <span class="adm-store-name">${esc(r.storeName || "Store")}</span>
              <span class="adm-badge ${statusCls}">${esc(r.status)}</span>
            </div>
            <div class="adm-store-meta">📞 ${esc(r.ownerPhone || "—")} • ${esc(r.currentPlan || "TRIAL")} → <b>${esc(r.targetPlan)} (${esc(r.cycle || "MONTHLY")})</b></div>
          </div>
          <div class="adm-req-amt">₹${Math.round(r.netPayable || 0).toLocaleString("en-IN")}</div>
        </div>
        <div class="adm-req-breakdown">
          <div class="adm-req-line"><span>Plan Price (${r.cycleDays || 30}d)</span><strong>₹${Math.round(r.grossAmount || 0)}</strong></div>
          ${Number(r.proRataCredit) > 0 ? `<div class="adm-req-line"><span>Pro-Rata Existing Plan Credit</span><strong style="color:#047857;">−₹${Math.round(r.proRataCredit)}</strong></div>` : ""}
          <div class="adm-req-line"><span>UTR / Reference</span><strong>${esc(r.utr || "Not provided")}</strong></div>
          <div class="adm-req-line"><span>Submitted</span><span>${esc(String(r.createdAt || "").slice(0, 16).replace("T", " "))}</span></div>
        </div>
        ${isPend ? `
          <div class="adm-req-actions">
            <button type="button" class="adm-btn accent" onclick="approvePaymentRequest('${safeId}')">✓ Confirm &amp; Activate</button>
            <button type="button" class="adm-btn danger" style="flex:0 0 110px;" onclick="rejectPaymentRequest('${safeId}')">Reject</button>
          </div>` : ""}
      </div>`;
  }).join("");
}

export async function approvePaymentRequest(reqId) {
  const req = allRequests.find(r => r.id === reqId);
  if (!req) return;
  const store = allStores.find(s => s.uid === req.uid) || { uid: req.uid, planTier: req.currentPlan || "TRIAL", planExpiresAt: todayIso() };
  const calc = computeProRataUpgrade(store, req.targetPlan, req.cycle || "MONTHLY");
  const staffLimit = getPlanStaffLimit(req.targetPlan);
  const expiresAt = calc.newExpiresAt;
  const nowIso = new Date().toISOString();

  if (!isDemoMode && db) {
    try {
      const batch = db.batch();
      batch.set(db.collection("stores").doc(req.uid).collection("meta").doc("subscription"), {
        planTier: req.targetPlan,
        planName: `${req.targetPlan} Plan active`,
        planCycle: req.cycle || "MONTHLY",
        planPaidAmount: Number(req.grossAmount) || getPlanRate(req.targetPlan, req.cycle || "MONTHLY"),
        maxStaffAllowed: staffLimit,
        expiresAt,
        status: "active",
        suspended: false,
        activatedBy: currentAdminUser ? currentAdminUser.email : "super_admin",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      batch.set(db.collection("admin_stores").doc(req.uid), {
        planTier: req.targetPlan,
        planName: `${req.targetPlan} Plan active`,
        planCycle: req.cycle || "MONTHLY",
        planPaidAmount: Number(req.grossAmount) || getPlanRate(req.targetPlan, req.cycle || "MONTHLY"),
        planExpiresAt: expiresAt,
        maxStaffAllowed: staffLimit,
        subscriptionActive: true,
        suspended: false,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      batch.update(db.collection("payment_requests").doc(reqId), {
        status: "APPROVED",
        approvedAt: nowIso,
        approvedBy: currentAdminUser ? currentAdminUser.email : "super_admin"
      });

      const payRef = db.collection("subscription_payments").doc("pay_" + Date.now());
      batch.set(payRef, {
        uid: req.uid,
        storeName: req.storeName || store.shopName || "",
        ownerPhone: req.ownerPhone || store.ownerPhone || "",
        planTier: req.targetPlan,
        cycle: req.cycle || "MONTHLY",
        grossAmount: Number(req.grossAmount) || 0,
        proRataCredit: Number(req.proRataCredit) || 0,
        amount: Number(req.netPayable) || 0,
        mode: "UPI",
        utr: req.utr || "",
        date: todayIso(),
        createdAt: nowIso,
        requestId: reqId
      });

      await batch.commit();
      showToast(`Activated ${req.targetPlan} for ${req.storeName}!`);
      await refreshAllAdminData(false);
    } catch (e) {
      showToast("Approval failed: " + (e.message || e));
    }
  } else {
    req.status = "APPROVED";
    store.planTier = req.targetPlan;
    store.planCycle = req.cycle || "MONTHLY";
    store.planPaidAmount = Number(req.grossAmount) || 0;
    store.planExpiresAt = expiresAt;
    store.maxStaffAllowed = staffLimit;
    store.suspended = false;
    allPayments.unshift({
      id: "pay_" + Date.now(), uid: req.uid, storeName: req.storeName, ownerPhone: req.ownerPhone,
      planTier: req.targetPlan, cycle: req.cycle, amount: req.netPayable, mode: "UPI", utr: req.utr, date: todayIso(), createdAt: nowIso
    });
    renderAllAdminViews();
    showToast(`Demo: Activated ${req.targetPlan} until ${expiresAt}`);
  }
}

export async function rejectPaymentRequest(reqId) {
  const req = allRequests.find(r => r.id === reqId);
  if (!req) return;
  const reason = prompt("Rejection reason (optional):", "Payment not received / UTR mismatch");
  if (reason === null) return;
  if (!isDemoMode && db) {
    try {
      await db.collection("payment_requests").doc(reqId).update({
        status: "REJECTED",
        rejectReason: reason.trim(),
        rejectedAt: new Date().toISOString()
      });
      showToast("Payment request rejected");
      await refreshAllAdminData(false);
    } catch (e) {
      showToast("Reject failed: " + (e.message || e));
    }
  } else {
    req.status = "REJECTED";
    renderAllAdminViews();
    showToast("Demo: Request rejected");
  }
}

export function renderPaymentsList() {
  const listEl = document.getElementById("admPaymentsList");
  if (!listEl) return;
  const q = (document.getElementById("admPaySearch")?.value || "").trim().toLowerCase();
  const filtered = allPayments.filter(p => {
    if (!q) return true;
    return `${p.storeName || ""} ${p.ownerPhone || ""} ${p.planTier || ""} ${p.utr || ""} ${p.mode || ""}`.toLowerCase().includes(q);
  });
  if (!filtered.length) {
    listEl.innerHTML = `<div class="adm-empty">No subscription payments recorded yet.</div>`;
    return;
  }
  listEl.innerHTML = filtered.map(p => `
    <div class="adm-card adm-store-row" style="cursor:default;">
      <div class="adm-store-main">
        <div class="adm-store-head">
          <span class="adm-store-name">${esc(p.storeName || "Store")}</span>
          <span class="adm-badge starter">${esc(p.planTier || "")} • ${esc(p.cycle || "MONTHLY")}</span>
        </div>
        <div class="adm-store-meta">📞 ${esc(p.ownerPhone || "—")} • ${esc(p.date || "")} • Mode: <b>${esc(p.mode || "UPI")}</b>${p.utr ? " • UTR: " + esc(p.utr) : ""}</div>
      </div>
      <div class="adm-store-right">
        <span class="adm-days-pill">₹${Math.round(p.amount || 0).toLocaleString("en-IN")}</span>
      </div>
    </div>`).join("");
}

export function openStoreDrawer(uid) {
  const s = allStores.find(x => x.uid === uid);
  if (!s) return;
  activeStoreUid = uid;
  document.getElementById("sdStoreName").textContent = s.shopName || "Unnamed Store";
  document.getElementById("sdStoreMeta").textContent = `${s.ownerPhone || "—"} • ${s.city || "No City"} • Code: ${s.storeCode || "—"} • ${s.category || "KIRANA"}`;
  document.getElementById("sdBillsToday").textContent = `${s.billsTodayCount || 0} (₹${Math.round(s.salesToday || 0).toLocaleString("en-IN")})`;
  document.getElementById("sdProdCust").textContent = `${s.productsCount || 0} / ${s.customersCount || 0}`;
  document.getElementById("sdStaffUse").textContent = `${s.activeStaffCount || 0} / ${s.maxStaffAllowed || 1}`;

  const rem = daysBetween(todayIso(), s.planExpiresAt);
  document.getElementById("sdTimelineInfo").innerHTML = `
    <div class="adm-req-line"><span>Current Plan</span><strong>${esc(s.planTier || "TRIAL")} (${esc(s.planCycle || "MONTHLY")})</strong></div>
    <div class="adm-req-line"><span>Expiry / Due Date</span><strong>${esc(s.planExpiresAt || "—")} (${rem > 0 ? rem + "d left" : "Expired"})</strong></div>
    <div class="adm-req-line"><span>Signed Up / Last Active</span><span>${esc(String(s.createdAt || "—").slice(0, 10))} / ${esc(s.lastActiveDate || "—")}</span></div>
    <div class="adm-req-line"><span>GST / Online Store</span><span>${s.gstEnabled ? "GST ON" : "Standard"} • ${s.onlineOrdersEnabled ? "Online ON" : "Offline"}</span></div>
  `;

  document.getElementById("sdTargetPlan").value = (s.planTier && s.planTier !== "TRIAL") ? s.planTier : "Starter";
  document.getElementById("sdTargetCycle").value = s.planCycle || "MONTHLY";
  document.getElementById("sdStaffLimit").value = s.maxStaffAllowed || getPlanStaffLimit(document.getElementById("sdTargetPlan").value);
  document.getElementById("sdPayUtr").value = "";
  document.getElementById("sdAgentSource").value = s.agentSource || "";
  document.getElementById("sdAdminNotes").value = s.adminNotes || "";

  const isHeld = !!(s.onHold || s.suspended);
  const holdBtn = document.getElementById("sdHoldBtn");
  if (holdBtn) {
    holdBtn.textContent = isHeld ? "Release Hold" : "Put on Hold";
    holdBtn.className = "adm-btn " + (isHeld ? "accent" : "warn");
  }

  updateAdminProRataPreview();

  const storePays = allPayments.filter(p => p.uid === uid);
  document.getElementById("sdPaymentHistory").innerHTML = storePays.length
    ? storePays.map(p => `
      <div class="adm-req-breakdown">
        <div class="adm-req-line"><strong>${esc(p.planTier)} (${esc(p.cycle || "MONTHLY")})</strong><strong>₹${Math.round(p.amount || 0)} (${esc(p.mode || "UPI")})</strong></div>
        <div class="adm-req-line"><span>${esc(p.date || "")}</span><span>${esc(p.utr || "—")}</span></div>
      </div>`).join("")
    : `<div class="adm-empty" style="padding:14px;">No payments recorded for this store yet.</div>`;

  document.getElementById("admStoreModal").classList.add("open");
}

export function closeStoreDrawer() {
  document.getElementById("admStoreModal").classList.remove("open");
}

export function updateAdminProRataPreview() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  const tier = document.getElementById("sdTargetPlan").value;
  const cycle = document.getElementById("sdTargetCycle").value;
  const calc = computeProRataUpgrade(s, tier, cycle);
  document.getElementById("sdStaffLimit").value = getPlanStaffLimit(tier);
  document.getElementById("sdPaidAmount").value = calc.netPayable;

  document.getElementById("sdProRataBox").innerHTML = `
    <div class="adm-req-line"><span>New Plan Price</span><strong>₹${calc.grossPrice}</strong></div>
    ${calc.unusedCredit > 0 ? `<div class="adm-req-line"><span>Unused Current Plan Credit</span><strong style="color:#047857;">−₹${calc.unusedCredit}</strong></div>` : ""}
    <div class="adm-req-line"><span>Net Due Payable</span><strong style="font-size:14px; color:var(--acc-deep);">₹${calc.netPayable}</strong></div>
    <div class="adm-req-line"><span>New Expiry Date</span><strong>${calc.newExpiresAt} (${calc.newTotalDays}d)</strong></div>
    <div style="font-size:11px; color:var(--ink-muted); margin-top:2px;">${esc(calc.summary)}</div>
  `;
}

export async function confirmManualStorePlanUpdate() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  const tier = document.getElementById("sdTargetPlan").value;
  const cycle = document.getElementById("sdTargetCycle").value;
  const staffLimit = Math.max(1, parseInt(document.getElementById("sdStaffLimit").value, 10) || 1);
  const collected = Math.max(0, Number(document.getElementById("sdPaidAmount").value) || 0);
  const mode = document.getElementById("sdPayMode").value;
  const utr = (document.getElementById("sdPayUtr").value || "").trim();
  const calc = computeProRataUpgrade(s, tier, cycle);
  const nowIso = new Date().toISOString();

  if (!isDemoMode && db) {
    try {
      const batch = db.batch();
      batch.set(db.collection("stores").doc(s.uid).collection("meta").doc("subscription"), {
        planTier: tier,
        planName: tier === "TRIAL" ? "Free trial active" : `${tier} Plan active`,
        planCycle: cycle,
        planPaidAmount: calc.grossPrice,
        maxStaffAllowed: staffLimit,
        expiresAt: calc.newExpiresAt,
        status: "active",
        suspended: false,
        activatedBy: currentAdminUser ? currentAdminUser.email : "super_admin",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      batch.set(db.collection("admin_stores").doc(s.uid), {
        planTier: tier,
        planName: tier === "TRIAL" ? "Free trial active" : `${tier} Plan active`,
        planCycle: cycle,
        planPaidAmount: calc.grossPrice,
        planExpiresAt: calc.newExpiresAt,
        maxStaffAllowed: staffLimit,
        subscriptionActive: true,
        suspended: false,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      if (collected > 0) {
        batch.set(db.collection("subscription_payments").doc("pay_" + Date.now()), {
          uid: s.uid, storeName: s.shopName || "", ownerPhone: s.ownerPhone || "",
          planTier: tier, cycle, grossAmount: calc.grossPrice, proRataCredit: calc.unusedCredit,
          amount: collected, mode, utr, date: todayIso(), createdAt: nowIso
        });
      }
      await batch.commit();
      showToast(`Updated ${s.shopName} to ${tier} until ${calc.newExpiresAt}`);
      closeStoreDrawer();
      await refreshAllAdminData(false);
    } catch (e) {
      showToast("Update failed: " + (e.message || e));
    }
  } else {
    s.planTier = tier;
    s.planCycle = cycle;
    s.planPaidAmount = calc.grossPrice;
    s.planExpiresAt = calc.newExpiresAt;
    s.maxStaffAllowed = staffLimit;
    s.suspended = false;
    if (collected > 0) {
      allPayments.unshift({
        id: "pay_" + Date.now(), uid: s.uid, storeName: s.shopName, ownerPhone: s.ownerPhone,
        planTier: tier, cycle, amount: collected, mode, utr, date: todayIso(), createdAt: nowIso
      });
    }
    renderAllAdminViews();
    closeStoreDrawer();
    showToast(`Demo: Updated ${s.shopName} to ${tier}`);
  }
}

export async function saveStoreAdminNotes() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  const agentSource = (document.getElementById("sdAgentSource").value || "").trim();
  const adminNotes = (document.getElementById("sdAdminNotes").value || "").trim();
  if (!isDemoMode && db) {
    try {
      await db.collection("admin_stores").doc(s.uid).set({ agentSource, adminNotes }, { merge: true });
      s.agentSource = agentSource;
      s.adminNotes = adminNotes;
      showToast("Notes saved");
    } catch (e) {
      showToast("Save failed: " + (e.message || e));
    }
  } else {
    s.agentSource = agentSource;
    s.adminNotes = adminNotes;
    showToast("Demo: Notes saved");
  }
}

export async function toggleStoreHold() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  const currentlyHeld = !!(s.onHold || s.suspended);
  const nextHold = !currentlyHeld;
  let holdReason = "";
  if (nextHold) {
    const inp = prompt("Hold ka reason likhein (optional — user ko screen par dikhega):", s.holdReason || "Payment verification / temporary hold");
    if (inp === null) return;
    holdReason = inp.trim();
  }

  if (!isDemoMode && db) {
    try {
      const batch = db.batch();
      batch.set(db.collection("stores").doc(s.uid).collection("meta").doc("subscription"), {
        status: nextHold ? "hold" : "active",
        onHold: nextHold,
        suspended: nextHold,
        holdReason,
        heldAt: nextHold ? new Date().toISOString() : "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      batch.set(db.collection("admin_stores").doc(s.uid), {
        onHold: nextHold,
        suspended: nextHold,
        holdReason,
        subscriptionActive: !nextHold,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      await batch.commit();
      showToast(nextHold ? `${s.shopName} put On Hold` : `${s.shopName} Hold released!`);
      closeStoreDrawer();
      await refreshAllAdminData(false);
    } catch (e) {
      showToast("Hold action failed: " + (e.message || e));
    }
  } else {
    s.onHold = nextHold;
    s.suspended = nextHold;
    s.holdReason = holdReason;
    renderAllAdminViews();
    closeStoreDrawer();
    showToast(nextHold ? "Demo: Store put On Hold" : "Demo: Store Hold released");
  }
}

export function openPermanentDeletePinModal() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  document.getElementById("purgeTargetName").textContent = s.shopName || "Unnamed Store";
  document.getElementById("purgeTargetMeta").textContent = `📞 ${s.ownerPhone || "—"} • Code: ${s.storeCode || "—"} • UID: ${s.uid}`;
  const pinInp = document.getElementById("purgePinInput");
  if (pinInp) pinInp.value = "";
  const chk = document.getElementById("purgeConfirmChk");
  if (chk) chk.checked = false;
  const msg = document.getElementById("purgeStatusMsg");
  if (msg) { msg.className = "adm-auth-msg"; msg.textContent = ""; }
  const btn = document.getElementById("purgeExecuteBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Verify PIN & Delete Forever"; }
  document.getElementById("admPurgePinModal").classList.add("open");
  setTimeout(() => { if (pinInp) pinInp.focus(); }, 220);
}

export function closePermanentDeletePinModal() {
  document.getElementById("admPurgePinModal").classList.remove("open");
}

function setPurgeStatus(msg, isErr = false) {
  const el = document.getElementById("purgeStatusMsg");
  if (!el) return;
  el.className = "adm-auth-msg " + (isErr ? "is-err" : "is-info");
  el.textContent = msg;
}

async function deleteDocRefsInChunks(docRefs) {
  if (!db || !docRefs.length) return;
  const CHUNK = 400;
  for (let i = 0; i < docRefs.length; i += CHUNK) {
    const batch = db.batch();
    docRefs.slice(i, i + CHUNK).forEach(ref => batch.delete(ref));
    await batch.commit();
  }
}

async function deleteCollectionAllDocs(collRef) {
  if (!db || !collRef) return 0;
  let total = 0;
  while (true) {
    const snap = await collRef.limit(350).get().catch(() => null);
    if (!snap || snap.empty) break;
    await deleteDocRefsInChunks(snap.docs.map(d => d.ref));
    total += snap.size;
    if (snap.size < 350) break;
  }
  return total;
}

async function deleteQueryAllDocs(queryRef) {
  if (!db || !queryRef) return 0;
  let total = 0;
  while (true) {
    const snap = await queryRef.limit(350).get().catch(() => null);
    if (!snap || snap.empty) break;
    await deleteDocRefsInChunks(snap.docs.map(d => d.ref));
    total += snap.size;
    if (snap.size < 350) break;
  }
  return total;
}

export async function executePermanentStoreDelete() {
  const s = allStores.find(x => x.uid === activeStoreUid);
  if (!s) return;
  const pinVal = (document.getElementById("purgePinInput")?.value || "").trim();
  const confirmed = !!document.getElementById("purgeConfirmChk")?.checked;

  if (!/^\d{4,6}$/.test(pinVal)) {
    setPurgeStatus("4 se 6 digit ka Super Admin Security PIN daalein.", true);
    return;
  }
  if (!confirmed) {
    setPurgeStatus("Pehle confirmation checkbox tick karein.", true);
    return;
  }
  const pinOk = await verifyMasterAdminPin(pinVal);
  if (!pinOk) {
    setPurgeStatus("Galat Security PIN! Permanent delete cancel kiya gaya.", true);
    document.getElementById("purgePinInput").value = "";
    document.getElementById("purgePinInput").focus();
    return;
  }

  const btn = document.getElementById("purgeExecuteBtn");
  if (btn) { btn.disabled = true; btn.textContent = "Erasing All Data..."; }

  const uid = s.uid;
  const storeCode = String(s.storeCode || "").trim();

  if (isDemoMode || !db) {
    allStores = allStores.filter(x => x.uid !== uid);
    allRequests = allRequests.filter(x => x.uid !== uid);
    allPayments = allPayments.filter(x => x.uid !== uid);
    renderAllAdminViews();
    closePermanentDeletePinModal();
    closeStoreDrawer();
    showToast("Demo: Store ID permanently deleted (0 trace left)");
    return;
  }

  try {
    // STEP 1: Write anonymous zero-PII wipe flag FIRST so open user devices immediately stop syncing & self-wipe!
    setPurgeStatus("Step 1/4: Locking account & triggering remote app wipe...", false);
    await db.collection("deleted_accounts").doc(uid).set({ purged: true });

    // STEP 2: Erase all store subcollections (products, customers, audit_logs, meta/subscription) + main store doc
    setPurgeStatus("Step 2/4: Erasing store profile, products, customers & logs...", false);
    const storeRef = db.collection("stores").doc(uid);
    await deleteCollectionAllDocs(storeRef.collection("products"));
    await deleteCollectionAllDocs(storeRef.collection("customers"));
    await deleteCollectionAllDocs(storeRef.collection("audit_logs"));
    await deleteCollectionAllDocs(storeRef.collection("meta"));
    await storeRef.delete().catch(() => {});

    // STEP 3: Erase staff workspaces, staff bills, invites, grants, public catalog, counter preview & public orders
    setPurgeStatus("Step 3/4: Erasing staff access, public store & online orders...", false);
    const wsRef = db.collection("staff_workspaces").doc(uid);
    await deleteCollectionAllDocs(wsRef.collection("staff_bills"));
    await wsRef.delete().catch(() => {});
    await deleteQueryAllDocs(db.collection("staff_invites").where("ownerUid", "==", uid));
    await deleteQueryAllDocs(db.collection("staff_grants").where("ownerUid", "==", uid));
    if (storeCode) {
      await deleteQueryAllDocs(db.collection("staff_invites").where("storeCode", "==", storeCode));
      await db.collection("public_catalogs").doc(storeCode).delete().catch(() => {});
      await db.collection("counter_previews").doc(storeCode).delete().catch(() => {});
      const pubOrdRef = db.collection("public_orders").doc(storeCode);
      await deleteCollectionAllDocs(pubOrdRef.collection("orders"));
      await pubOrdRef.delete().catch(() => {});
    }

    // STEP 4: Erase admin directory record, payment requests & subscription payment history
    setPurgeStatus("Step 4/4: Erasing admin records & payment history...", false);
    await deleteQueryAllDocs(db.collection("payment_requests").where("uid", "==", uid));
    await deleteQueryAllDocs(db.collection("subscription_payments").where("uid", "==", uid));
    await db.collection("admin_stores").doc(uid).delete().catch(() => {});

    // Optional server-side Firebase Auth deletion if Blaze Cloud Function is deployed
    if (typeof firebase.functions === "function") {
      try {
        const aApp = (firebase.apps || []).find(a => a && a.name === "DukaanSathiAdmin") || firebase.app();
        await aApp.functions("asia-south1").httpsCallable("adminPurgeStoreAuth")({ uid });
      } catch (e) {}
    }

    allStores = allStores.filter(x => x.uid !== uid);
    allRequests = allRequests.filter(x => x.uid !== uid);
    allPayments = allPayments.filter(x => x.uid !== uid);
    renderAllAdminViews();
    closePermanentDeletePinModal();
    closeStoreDrawer();
    showToast("Store permanently deleted! Zero trace left in database.");
  } catch (e) {
    setPurgeStatus("Delete error: " + (e.message || "Check Firestore Rules"), true);
    if (btn) { btn.disabled = false; btn.textContent = "Verify PIN & Delete Forever"; }
  }
}

export function sendWhatsAppReminder(uid) {
  const s = allStores.find(x => x.uid === uid);
  if (!s || !s.ownerPhone) { showToast("Store phone not available"); return; }
  const ph = String(s.ownerPhone).replace(/\D/g, "").slice(-10);
  const rem = daysBetween(todayIso(), s.planExpiresAt);
  const upiLine = platformConfig.payment && platformConfig.payment.upiId
    ? `\nUPI ID: ${platformConfig.payment.upiId}`
    : "";
  const statusLine = rem <= 0
    ? `aapka DukaanSathi plan (${s.planTier || "Trial"}) expire ho chuka hai.`
    : `aapka DukaanSathi plan (${s.planTier || "Trial"}) ${rem} din mein (${s.planExpiresAt}) expire hone wala hai.`;
  const msg = `Namaste ${s.shopName || "Store"} ji,\nYeh DukaanSathi team se ek reminder hai — ${statusLine}\nBina kisi rukawat billing aur cloud sync chalu rakhne ke liye app mein My Profile -> Plan se renew kar lein.${upiLine}\nDhanyavaad!`;
  window.open(`https://wa.me/91${ph}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

export function sendWhatsAppRenewalFromDrawer() {
  if (activeStoreUid) sendWhatsAppReminder(activeStoreUid);
}

// Settings Tab: Dynamic Plans, UPI/QR & In-App Announcement Banner
function populateSettingsForm() {
  const pl = platformConfig.plans || DEFAULT_PLATFORM_CONFIG.plans;
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ""; };
  setV("cfgStarterMo", pl.Starter.monthly); setV("cfgStarterQt", pl.Starter.quarterly); setV("cfgStarterYr", pl.Starter.yearly); setV("cfgStarterStaff", pl.Starter.staffLimit);
  setV("cfgBusinessMo", pl.Business.monthly); setV("cfgBusinessQt", pl.Business.quarterly); setV("cfgBusinessYr", pl.Business.yearly); setV("cfgBusinessStaff", pl.Business.staffLimit);
  setV("cfgProMo", pl.Pro.monthly); setV("cfgProQt", pl.Pro.quarterly); setV("cfgProYr", pl.Pro.yearly); setV("cfgProStaff", pl.Pro.staffLimit);

  const pay = platformConfig.payment || DEFAULT_PLATFORM_CONFIG.payment;
  setV("cfgUpiId", pay.upiId);
  setV("cfgUpiName", pay.upiName);
  setV("cfgSupportPhone", pay.supportPhone);
  pendingQrDataUrl = pay.qrImageDataUrl || "";
  const qrImg = document.getElementById("cfgQrPreviewImg");
  if (qrImg) {
    if (pendingQrDataUrl) { qrImg.src = pendingQrDataUrl; qrImg.style.display = "block"; }
    else { qrImg.style.display = "none"; qrImg.removeAttribute("src"); }
  }

  const ann = platformConfig.announcement || DEFAULT_PLATFORM_CONFIG.announcement;
  const chk = document.getElementById("cfgAnnEnabled");
  if (chk) chk.checked = !!ann.enabled;
  setV("cfgAnnTitle", ann.title);
  setV("cfgAnnTone", ann.tone || "info");
  setV("cfgAnnMessage", ann.message);
  setV("cfgAnnCtaLabel", ann.ctaLabel);
  setV("cfgAnnCtaUrl", ann.ctaUrl);
}

export function handleAdminQrUpload(ev) {
  const f = ev.target && ev.target.files && ev.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxD = 420;
      let w = img.width, h = img.height;
      if (w > maxD || h > maxD) {
        if (w > h) { h = Math.round((h * maxD) / w); w = maxD; }
        else { w = Math.round((w * maxD) / h); h = maxD; }
      }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      pendingQrDataUrl = c.toDataURL("image/webp", 0.82);
      const prev = document.getElementById("cfgQrPreviewImg");
      if (prev) { prev.src = pendingQrDataUrl; prev.style.display = "block"; }
      showToast("QR image ready — tap Save UPI & QR Settings");
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
}

export function clearAdminCustomQr() {
  pendingQrDataUrl = "";
  const prev = document.getElementById("cfgQrPreviewImg");
  if (prev) { prev.style.display = "none"; prev.removeAttribute("src"); }
  showToast("Custom QR cleared (auto UPI QR will be used)");
}

async function persistPlatformConfig(partial, okMsg) {
  platformConfig = { ...platformConfig, ...partial };
  if (isDemoMode || !db) {
    showToast("Demo: " + okMsg);
    return;
  }
  try {
    await db.collection("app_config").doc("platform").set({
      ...partial,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedBy: currentAdminUser ? currentAdminUser.email : "super_admin"
    }, { merge: true });
    showToast(okMsg);
  } catch (e) {
    showToast("Save failed: " + (e.message || e));
  }
}

export async function savePlatformPlansConfig() {
  const num = (id, fb) => Math.max(0, Number(document.getElementById(id)?.value) || fb);
  const plans = {
    Starter: {
      ...DEFAULT_PLATFORM_CONFIG.plans.Starter,
      monthly: num("cfgStarterMo", 99),
      quarterly: num("cfgStarterQt", 269),
      yearly: num("cfgStarterYr", 990),
      staffLimit: Math.max(1, num("cfgStarterStaff", 1))
    },
    Business: {
      ...DEFAULT_PLATFORM_CONFIG.plans.Business,
      monthly: num("cfgBusinessMo", 199),
      quarterly: num("cfgBusinessQt", 549),
      yearly: num("cfgBusinessYr", 1990),
      staffLimit: Math.max(1, num("cfgBusinessStaff", 5))
    },
    Pro: {
      ...DEFAULT_PLATFORM_CONFIG.plans.Pro,
      monthly: num("cfgProMo", 399),
      quarterly: num("cfgProQt", 1099),
      yearly: num("cfgProYr", 3990),
      staffLimit: Math.max(1, num("cfgProStaff", 15))
    }
  };
  await persistPlatformConfig({ plans }, "Live plan rates saved for all stores!");
}

export async function savePlatformPaymentConfig() {
  const payment = {
    upiId: (document.getElementById("cfgUpiId")?.value || "").trim(),
    upiName: (document.getElementById("cfgUpiName")?.value || "DukaanSathi").trim(),
    supportPhone: (document.getElementById("cfgSupportPhone")?.value || "").replace(/\D/g, "").slice(0, 10),
    qrImageDataUrl: pendingQrDataUrl || ""
  };
  await persistPlatformConfig({ payment }, "Admin UPI & QR settings saved!");
}

export async function savePlatformAnnouncement() {
  const announcement = {
    enabled: !!document.getElementById("cfgAnnEnabled")?.checked,
    id: "ann_" + Date.now(),
    title: (document.getElementById("cfgAnnTitle")?.value || "").trim(),
    message: (document.getElementById("cfgAnnMessage")?.value || "").trim(),
    tone: document.getElementById("cfgAnnTone")?.value || "info",
    ctaLabel: (document.getElementById("cfgAnnCtaLabel")?.value || "").trim(),
    ctaUrl: (document.getElementById("cfgAnnCtaUrl")?.value || "").trim(),
    updatedAt: new Date().toISOString()
  };
  await persistPlatformConfig({ announcement }, announcement.enabled ? "Announcement banner published live!" : "Announcement banner turned OFF");
}

function downloadCsv(filename, headers, rows) {
  const escCsv = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.map(escCsv).join(","), ...rows.map(r => r.map(escCsv).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function exportAdminStoresCsv() {
  downloadCsv(
    `DukaanSathi_Stores_${todayIso()}.csv`,
    ["Store Name", "Phone", "City", "Category", "Plan", "Cycle", "Expires At", "Suspended", "Last Active", "Bills Today", "Sales Today", "Products", "Customers", "Agent", "Notes"],
    allStores.map(s => [s.shopName, s.ownerPhone, s.city, s.category, s.planTier, s.planCycle, s.planExpiresAt, s.suspended ? "YES" : "NO", s.lastActiveDate, s.billsTodayCount, s.salesToday, s.productsCount, s.customersCount, s.agentSource, s.adminNotes])
  );
  showToast("Stores CSV exported!");
}

export function exportAdminPaymentsCsv() {
  downloadCsv(
    `DukaanSathi_Payments_${todayIso()}.csv`,
    ["Date", "Store Name", "Phone", "Plan", "Cycle", "Gross Price", "Pro-Rata Credit", "Net Paid", "Mode", "UTR"],
    allPayments.map(p => [p.date, p.storeName, p.ownerPhone, p.planTier, p.cycle, p.grossAmount, p.proRataCredit, p.amount, p.mode, p.utr])
  );
  showToast("Payments CSV exported!");
}

Object.assign(window, {
  toggleAdminPassVis,
  saveQuickFirebaseConfig,
  resetSavedAdminFirebaseConfig,
  signInSuperAdminEmail,
  sendSuperAdminResetEmail,
  sendLoggedInAdminResetEmail,
  signOutSuperAdmin,
  refreshAllAdminData,
  switchAdminTab,
  setStoreFilter,
  renderStoresList,
  setReqFilter,
  renderRequestsList,
  approvePaymentRequest,
  rejectPaymentRequest,
  renderPaymentsList,
  openStoreDrawer,
  closeStoreDrawer,
  updateAdminProRataPreview,
  confirmManualStorePlanUpdate,
  saveStoreAdminNotes,
  toggleStoreHold,
  openPermanentDeletePinModal,
  closePermanentDeletePinModal,
  executePermanentStoreDelete,
  saveSuperAdminMasterPin,
  sendWhatsAppReminder,
  sendWhatsAppRenewalFromDrawer,
  handleAdminQrUpload,
  clearAdminCustomQr,
  savePlatformPlansConfig,
  savePlatformPaymentConfig,
  savePlatformAnnouncement,
  exportAdminStoresCsv,
  exportAdminPaymentsCsv
});

// ES modules often execute AFTER DOMContentLoaded has already fired — run immediately if DOM is ready!
if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initFirebase);
} else {
  initFirebase();
}
