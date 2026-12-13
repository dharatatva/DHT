/* DukaanSathi Smart Retail POS — Core State, Cloud Sync, Media Vault, Liquid Glass & i18n (v112 ES Module) */
export const DEFAULT_PLATFORM_CONFIG = {
  plans: {
    Starter: {
      title: "Starter Plan",
      monthly: 99,
      quarterly: 269,
      yearly: 990,
      staffLimit: 1,
      tagline: "1 Staff • Fast POS",
      features: [
        "1 Owner + 1 Active Staff Device (Per-Day Code)",
        "Fast Photo, Barcode Scan, AI Scan & Voice Billing",
        "Udhaar Khata, Vaada Tarikh & Galla Match",
        "Cloud Sync + Local JSON Backup"
      ]
    },
    Business: {
      title: "Business Plan",
      monthly: 199,
      quarterly: 549,
      yearly: 1990,
      staffLimit: 5,
      tagline: "5 Staff + GST",
      features: [
        "1 Owner + 5 Active Staff Devices (Per-Day Code)",
        "Dual Standard ↔ GST Billing + CA Summary Report",
        "Customer Loyalty Points & .vcf Broadcast Export",
        "Online WhatsApp Store + Supplier Ledger"
      ]
    },
    Pro: {
      title: "Pro Plan",
      monthly: 399,
      quarterly: 1099,
      yearly: 3990,
      staffLimit: 15,
      tagline: "15 Staff + Priority",
      features: [
        "1 Owner + 15 Active Staff Devices (Per-Day Code)",
        "Business Plan ke sabhi features unlocked",
        "Priority Multi-Counter Staff Session Control",
        "Complete Sales, Profit & Wholesaler Ledger"
      ]
    }
  },
  payment: {
    upiId: "",
    upiName: "DukaanSathi",
    supportPhone: "",
    qrImageDataUrl: ""
  },
  announcement: {
    enabled: false,
    id: "ann_default",
    title: "",
    message: "",
    tone: "info",
    ctaLabel: "",
    ctaUrl: "",
    updatedAt: ""
  }
};
import { hashAuthSecret, openAppConfirmModal, runAppConfirmAction, showPinOverlay } from "./auth.js?v=112";
import { closeHybridScanner, closeTopSplitScanner, stopHybridScannerEnginesOnly, syncSpotlightScrollLock } from "./scanner.js?v=112";
import {
  finalizeSale,
  openBargainModal,
  openOwnerPinVerifyModal,
  openUdhaarCheckout,
  renderBilling,
  renderFullBillDrawer,
  renderMyShopCatalog,
  renderTopHeader,
  requestDeleteEditingProduct,
  round2Money,
  startOnlineQrCheckout,
  stopActiveVoiceSearch,
  stopCalcVoice,
  stopDirectVoiceBilling,
  stopProdNameVoice,
  updateDeletePinDots
} from "./billing.js?v=112";
import {
  encodeStoreCode,
  getAggregatedSalesMetrics,
  openCustomerMemoryModal,
  openLogoutConfirmModal,
  openSupplierTxnModal,
  pushCustomerLedgerEntry,
  renderBusinessDateRolloverBanner,
  renderGalla,
  renderOrdersModal,
  renderProfileModal,
  renderSalesDataSheet,
  renderSuppliersTab,
  renderUnifiedCustomers,
  requestCloseDayAndRollover,
  requestDeleteEditingCustomer,
  requestDeleteEditingSupplier
} from "./sales.js?v=112";

// Shared Mutable Application State (ES Module Safe — Zero Read-Only Binding Errors)
export const S = {
  DEVICE_ID: undefined,
  OWNER_PHONE: undefined,
  OWNER_UID: undefined,
  STAFF_OWNER_UID: undefined,
  activeAppLang: undefined,
  platformConfig: JSON.parse(JSON.stringify(DEFAULT_PLATFORM_CONFIG)),
  pendingPaymentRequest: null,
  activeBarcodeLookupToken: 0,
  activeExpressBarcode: "",
  activeJamaCustId: undefined,
  activeLoyaltyPhone: undefined,
  activePassbookCustId: null,
  activeQuickItemId: null,
  activeSuppId: undefined,
  activeViewName: undefined,
  aiVisionModel: undefined,
  aiVisionEngineActive: "",
  aiVisionStatusText: "Ready",
  aiVisionProgressPct: 0,
  aiVisionCachedOffline: false,
  aiVisionDownloading: false,
  appConfirmCallback: undefined,
  appState: undefined,
  auth: undefined,
  billsListLimit: 50,
  calcDirectCheckout: undefined,
  calcMultiplier: undefined,
  calcStr: undefined,
  calcVoiceActive: false,
  cart: undefined,
  cartBuyerGstin: undefined,
  cartBuyerName: undefined,
  cartBuyerAddress: undefined,
  cartBuyerPhone: undefined,
  cartBuyerState: undefined,
  cartChargeValues: undefined,
  cartDiscount: undefined,
  cashToastTimeout: undefined,
  cloudFn: undefined,
  customersListLimit: 60,
  db: undefined,
  deletePinBuffer: "",
  draftBargainDiscount: undefined,
  draftChargeValues: undefined,
  editingCustId: null,
  editingProdId: null,
  editingSuppId: null,
  expressBarcodeContext: undefined,
  expressPhotoDataUrl: "",
  hybridScannerContext: undefined,
  hybridScannerMode: undefined,
  isAudioMuted: undefined,
  isBillChargesEditorOpen: undefined,
  isCloudBackupEditorOpen: undefined,
  isGeneratingBillImage: undefined,
  isLoyaltyDrawerOpen: undefined,
  isLoyaltyRedeemed: undefined,
  isStaffCodeRevealed: undefined,
  isStaffMode: undefined,
  isUpiPinEditorOpen: undefined,
  lastCreatedBill: undefined,
  lastSyncFingerprint: undefined,
  lowStockOnlyFilter: undefined,
  newlyAddedUid: undefined,
  parentModalStack: undefined,
  pendingCounterOwnerPhone: "",
  pendingCounterShopLogo: "",
  pendingCounterShopName: "",
  pendingPinActionCallback: null,
  pinBuffer: undefined,
  pinFailedAttempts: 0,
  pinLockMode: undefined,
  productAddOrigin: undefined,
  receiptShareStatusTimer: undefined,
  salesRangeFilter: "TODAY",
  samplePreviewActiveMode: undefined,
  samplePreviewLastBlob: undefined,
  samplePreviewObjectUrl: undefined,
  selectedLooseQuickProd: undefined,
  selectedOnboardCategory: undefined,
  selectedVaadaOffsetDays: undefined,
  shopSubTab: "PULSE",

  tempProdBarcode: "",
  tempProdPhoto: "",
  topScannerRunning: false,
  undoTimeout: undefined,
  unifiedCustomerFilter: undefined,
  unifiedScannerRunning: false,
  voiceKeepAliveActive: false,
  welcomeAuthTab: undefined
};

// Shared Minimal UI SVG Icons
export const MINI_EYE_OPEN_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
export const MINI_EYE_OFF_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
export const CALC_LOCKED_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
export const MINI_TRASH_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`;

/* ==================== 0. FIREBASE CLOUD SYNC, LAZY LOADER & DEVICE IDENTITY ==================== */
const CLOUD_FUNCTIONS_REGION = (typeof window !== "undefined" && window.DUKAAN_CLOUD_FUNCTIONS_REGION) || "asia-south1";

function isValidStoreFirebaseCfg(cfg) {
  if (!cfg || typeof cfg !== "object") return false;
  const k = String(cfg.apiKey || "").trim();
  const p = String(cfg.projectId || "").trim();
  return !!(k && k.length > 10 && !k.includes("YAHAN_APNA") && p && !p.includes("YAHAN_APNA"));
}

function parseStoreFirebaseCfgText(text) {
  if (!text || typeof text !== "string") return null;
  const apiMatches = [...text.matchAll(/["']?apiKey["']?\s*:\s*["']([^"'\r\n]+)["']/g)];
  let bestKey = "";
  let block = text;
  for (const m of apiMatches) {
    const val = (m[1] || "").trim();
    if (val && val.length > 10 && !val.includes("YAHAN_APNA")) {
      bestKey = val;
      block = text.slice(Math.max(0, m.index - 80), Math.min(text.length, m.index + 900));
      break;
    }
  }
  if (!bestKey) return null;
  const pick = (k) => {
    const m = block.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"'\\r\\n]+)["']`));
    if (m) return m[1].trim();
    const m2 = text.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"'\\r\\n]+)["']`));
    return m2 ? m2[1].trim() : "";
  };
  const cfg = {
    apiKey: bestKey,
    authDomain: pick("authDomain"),
    projectId: pick("projectId"),
    storageBucket: pick("storageBucket"),
    messagingSenderId: pick("messagingSenderId"),
    appId: pick("appId")
  };
  return isValidStoreFirebaseCfg(cfg) ? cfg : null;
}

function getSyncStoreFirebaseCfg() {
  if (typeof window === "undefined") return null;
  const cands = [window.DUKAAN_FIREBASE_CONFIG, window.FIREBASE_CONFIG, window.firebaseConfig];
  for (const c of cands) {
    if (isValidStoreFirebaseCfg(c)) return c;
  }
  try {
    const saved = localStorage.getItem("dukaanAdminFirebaseConfig") || localStorage.getItem("dukaanStoreFirebaseConfig");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (isValidStoreFirebaseCfg(parsed)) return parsed;
    }
  } catch (e) {}
  return null;
}

function initStoreFirebaseWithCfg(cfg) {
  if (!isValidStoreFirebaseCfg(cfg) || typeof firebase === "undefined") return false;
  if (S.db && S.auth) return true;
  try {
    let appInst = null;
    if (firebase.apps && firebase.apps.length) {
      appInst = firebase.apps.find(a => a && a.name === "[DEFAULT]") || firebase.apps[0];
    }
    if (!appInst) {
      appInst = firebase.initializeApp(cfg);
    }
    S.db = appInst.firestore();
    if (typeof appInst.auth === "function") {
      S.auth = appInst.auth();
    }
    if (typeof appInst.functions === "function") {
      S.cloudFn = appInst.functions(CLOUD_FUNCTIONS_REGION);
    }
    try { localStorage.setItem("dukaanStoreFirebaseConfig", JSON.stringify(cfg)); } catch (e) {}
    return !!(S.db && S.auth);
  } catch (e) {
    return false;
  }
}

S.db = null;
S.auth = null;
S.cloudFn = null;
initStoreFirebaseWithCfg(getSyncStoreFirebaseCfg());

let storeFirebaseReadyPromise = null;
export async function ensureStoreFirebaseReady() {
  if (S.db && S.auth) return true;
  if (storeFirebaseReadyPromise) return storeFirebaseReadyPromise;
  storeFirebaseReadyPromise = (async () => {
    let tries = 0;
    while (typeof firebase === "undefined" && tries < 25) {
      await new Promise(r => setTimeout(r, 100));
      tries++;
    }
    if (typeof firebase === "undefined") return false;
    const syncCfg = getSyncStoreFirebaseCfg();
    if (syncCfg && initStoreFirebaseWithCfg(syncCfg)) return true;

    const probeUrls = [
      `./js/firebase-config.js?t=${Date.now()}`,
      `./firebase-config.js?t=${Date.now()}`
    ];
    for (const url of probeUrls) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const txt = await res.text();
        const parsed = parseStoreFirebaseCfgText(txt);
        if (parsed && initStoreFirebaseWithCfg(parsed)) return true;
      } catch (e) {}
    }
    return !!(S.db && S.auth);
  })();
  const ok = await storeFirebaseReadyPromise;
  if (!ok) storeFirebaseReadyPromise = null;
  return ok;
}

S.OWNER_PHONE = localStorage.getItem("dukaanOwnerPhone") || "";
S.OWNER_UID = localStorage.getItem("dukaanOwnerUid") || "";
S.STAFF_OWNER_UID = localStorage.getItem("dukaanStaffOwnerUid") || "";

export function getSyntheticStoreEmail(phone) {
  const clean = String(phone || "").replace(/\D/g, "").slice(-10);
  return clean.length === 10 ? `u91${clean}@store.dukaansathi.app` : "";
}

export async function deriveFirebaseAuthPassword(rawPass, phone) {
  const cleanPh = String(phone || "").replace(/\D/g, "").slice(-10);
  const h = await hashAuthSecret(`FB_AUTH_V55::${cleanPh}::${String(rawPass || "")}`);
  // Always >= 32 chars with mixed case + symbol so Firebase Auth accepts even 4-char owner passwords securely
  return "DS55!" + h.replace(/[^a-z0-9]/gi, "").slice(0, 32);
}

export function isOwnerFirebaseAuthed() {
  if (!(S.auth && S.auth.currentUser && !S.auth.currentUser.isAnonymous && S.auth.currentUser.uid)) return false;
  const em = String(S.auth.currentUser.email || "").toLowerCase();
  // Never treat a Super Admin console email as a store owner session!
  if (em && !em.endsWith("@store.dukaansathi.app")) return false;
  return true;
}

export function getActiveOwnerUid() {
  if (isOwnerFirebaseAuthed()) return S.auth.currentUser.uid;
  return S.OWNER_UID || "";
}
S.isStaffMode = localStorage.getItem("dukaanIsStaffMode") === "true";
S.isAudioMuted = localStorage.getItem("dukaanAudioMuted") === "true";
let syncTimer = null;
S.lastSyncFingerprint = "";
S.parentModalStack = [];
S.welcomeAuthTab = "SIGNUP";

export function safeOpenExternal(url) {
  const safe = String(url || "").trim();
  if (!safe || !/^https?:\/\//i.test(safe)) return;
  try {
    const win = window.open(safe, "_blank", "noopener,noreferrer");
    if (win) win.opener = null;
  } catch (e) {}
}

export function safeImageUrl(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  if (/^blob:/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}
S.appConfirmCallback = null;
S.isStaffCodeRevealed = false;
S.isUpiPinEditorOpen = false;
S.isCloudBackupEditorOpen = false;
S.isBillChargesEditorOpen = false;
S.expressBarcodeContext = "BILL";
S.pinLockMode = "OWNER"; // "OWNER" (4-digit PIN) | "STAFF" (6-digit Daily Code)
S.hybridScannerContext = "SHOP"; // "SHOP" | "BILL"
S.hybridScannerMode = "BARCODE"; // "BARCODE" | "VISUAL"
S.productAddOrigin = "MANUAL"; // "MANUAL" | "BARCODE" | "VISUAL"

S.DEVICE_ID = localStorage.getItem("dukaanDeviceId");
if (!S.DEVICE_ID) {
  S.DEVICE_ID = "dev_" + Math.random().toString(36).slice(2, 8).toUpperCase();
  localStorage.setItem("dukaanDeviceId", S.DEVICE_ID);
}

export const getTodayKey = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export function formatDateDDMMYYYY(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "";
  const parts = isoStr.slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

const loadedExternalScripts = {};
export function loadExternalLibrary(key, src) {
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

export const ensureQrScannerLoaded = () =>
  loadExternalLibrary("html5Qr", "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js");
export const ensureBarcodeGeneratorLoaded = () =>
  loadExternalLibrary("jsBarcode", "https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js");


S.aiVisionModel = null;
let aiVisionModelPromise = null;

const MNV3_IDB_KEY = "indexeddb://dukaansathi-mnv3-large-v1";
const MNV3_REMOTE_URLS = [
  { url: "https://storage.googleapis.com/tfhub-tfjs-modules/google/tfjs-model/imagenet/mobilenet_v3_large_100_224/feature_vector/5/default/1/model.json", opts: {} },
  { url: "https://tfhub.dev/google/tfjs-model/imagenet/mobilenet_v3_large_100_224/feature_vector/5/default/1", opts: { fromTFHub: true } }
];

export function getAiVisionEnginePreference() {
  const pref = (S.appState && S.appState.shop && S.appState.shop.aiVisionEngine) || "MNV3_LARGE";
  return ["MNV3_LARGE", "MOBILENET_LITE"].includes(pref) ? pref : "MNV3_LARGE";
}

export function getAiVisionIndexStats() {
  const prods = (S.appState && S.appState.shop && Array.isArray(S.appState.shop.products))
    ? S.appState.shop.products.filter(p => !!p.photo)
    : [];
  const total = prods.length;
  if (!total) return { total: 0, indexed: 0 };
  const isV3 = S.aiVisionEngineActive === "mnv3-large";
  let indexed = 0;
  for (const p of prods) {
    const ready = isV3 ? getProductMnv3Embeddings(p).length > 0 : getProductAiEmbeddings(p).length > 0;
    if (ready) indexed++;
  }
  return { total, indexed };
}

export function updateAiVisionSettingsStatusUi() {
  const sumEl = document.getElementById("aiVisionEngineSummaryText");
  const btnEl = document.getElementById("aiVisionPreloadBtn");
  const pref = getAiVisionEnginePreference();
  const idxStats = getAiVisionIndexStats();
  const idxSuffix = idxStats.total > 0 ? ` • ${idxStats.indexed}/${idxStats.total} items ready` : "";
  if (sumEl) {
    if (S.aiVisionDownloading) {
      sumEl.innerText = S.aiVisionStatusText || `Downloading MobileNetV3 (${S.aiVisionProgressPct}%)...`;
    } else if (S.aiVisionEngineActive === "mnv3-large") {
      sumEl.innerText = S.aiVisionCachedOffline
        ? `MobileNetV3-Large Offline ✓${idxSuffix}`
        : `MobileNetV3-Large Active${idxSuffix}`;
    } else if (S.aiVisionEngineActive === "mobilenet-tfjs") {
      sumEl.innerText = (pref === "MOBILENET_LITE"
        ? "MobileNet Lite Active"
        : "MobileNet v2 Fallback Active") + idxSuffix;
    } else if (pref === "MOBILENET_LITE") {
      sumEl.innerText = "MobileNet Lite • ~3 MB fast model";
    } else {
      sumEl.innerText = S.aiVisionCachedOffline
        ? `MobileNetV3-Large • Cached Offline ✓${idxSuffix}`
        : "MobileNetV3-Large • Fast 60fps Offline AI";
    }
  }
  if (btnEl) {
    if (pref === "MOBILENET_LITE") {
      btnEl.style.display = "none";
    } else {
      btnEl.style.display = "inline-flex";
      btnEl.disabled = !!S.aiVisionDownloading;
      btnEl.innerText = S.aiVisionDownloading
        ? `${S.aiVisionProgressPct}%`
        : (S.aiVisionEngineActive === "mnv3-large" || S.aiVisionCachedOffline ? "Ready ✓" : "Download");
    }
  }
}

export async function checkAiModelOfflineCache() {
  try {
    if (typeof tf !== "undefined" && tf.io && typeof tf.io.listModels === "function") {
      const models = await tf.io.listModels();
      S.aiVisionCachedOffline = !!models[MNV3_IDB_KEY];
      updateAiVisionSettingsStatusUi();
      return S.aiVisionCachedOffline;
    }
    const flag = localStorage.getItem("dukaanMnv3Cached_v1") === "1";
    S.aiVisionCachedOffline = flag;
    updateAiVisionSettingsStatusUi();
    return flag;
  } catch (e) {
    return false;
  }
}

export async function resetAiVisionEngineState() {
  aiVisionModelPromise = null;
  if (S.aiVisionModel && typeof S.aiVisionModel.dispose === "function") {
    try { S.aiVisionModel.dispose(); } catch (e) {}
  }
  S.aiVisionModel = null;
  S.aiVisionEngineActive = "";
  S.aiVisionDownloading = false;
  S.aiVisionProgressPct = 0;
  updateAiVisionSettingsStatusUi();
}

async function initMobileNetV3LargeEngine() {
  const tfOk = await loadExternalLibrary("tfjs", "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js");
  if (!tfOk || typeof tf === "undefined") return null;

  try {
    await tf.ready();
  } catch (e) {}

  // 1. Instant 100% Offline Load from IndexedDB if already cached
  let model = null;
  let loadedFromIdb = false;
  try {
    const models = (tf.io && typeof tf.io.listModels === "function") ? await tf.io.listModels() : {};
    if (models[MNV3_IDB_KEY]) {
      S.aiVisionStatusText = "Loading offline MobileNetV3-Large...";
      updateAiVisionSettingsStatusUi();
      model = await tf.loadGraphModel(MNV3_IDB_KEY);
      loadedFromIdb = true;
      S.aiVisionCachedOffline = true;
    }
  } catch (e) {
    model = null;
  }

  // 2. First-time Download from official Google TFHub CDN + save permanently to IndexedDB
  if (!model) {
    if (!navigator.onLine) return null;
    S.aiVisionDownloading = true;
    S.aiVisionProgressPct = 0;
    S.aiVisionStatusText = "Downloading MobileNetV3-Large...";
    updateAiVisionSettingsStatusUi();

    for (const src of MNV3_REMOTE_URLS) {
      try {
        model = await tf.loadGraphModel(src.url, {
          ...src.opts,
          onProgress: (frac) => {
            const pct = Math.max(0, Math.min(99, Math.round((Number(frac) || 0) * 100)));
            if (pct !== S.aiVisionProgressPct) {
              S.aiVisionProgressPct = pct;
              S.aiVisionStatusText = `Downloading MobileNetV3-Large: ${pct}%`;
              updateAiVisionSettingsStatusUi();
            }
          }
        });
        if (model) break;
      } catch (e) {
        model = null;
      }
    }
    S.aiVisionDownloading = false;
  }

  if (!model) {
    S.aiVisionStatusText = "MobileNetV3 unavailable • Using fallback";
    updateAiVisionSettingsStatusUi();
    return null;
  }

  // Warm up GPU WebGL shaders once on a dummy tensor so first live scan frame is <45ms with zero stutter
  try {
    const warmOut = tf.tidy(() => {
      const dummy = tf.zeros([1, 224, 224, 3], "float32");
      return model.predict(dummy);
    });
    const tOut = Array.isArray(warmOut) ? warmOut[0] : warmOut;
    await tOut.data();
    if (Array.isArray(warmOut)) warmOut.forEach(t => t && t.dispose && t.dispose());
    else if (tOut && tOut.dispose) tOut.dispose();
  } catch (e) {
    try { model.dispose(); } catch (e2) {}
    return null;
  }

  if (!loadedFromIdb && typeof model.save === "function") {
    model.save(MNV3_IDB_KEY).then(() => {
      S.aiVisionCachedOffline = true;
      try { localStorage.setItem("dukaanMnv3Cached_v1", "1"); } catch (e) {}
      updateAiVisionSettingsStatusUi();
    }).catch(() => {});
  } else if (loadedFromIdb) {
    try { localStorage.setItem("dukaanMnv3Cached_v1", "1"); } catch (e) {}
  }

  S.aiVisionEngineActive = "mnv3-large";
  S.aiVisionModel = model;
  S.aiVisionProgressPct = 100;
  S.aiVisionStatusText = "MobileNetV3-Large Active";
  updateAiVisionSettingsStatusUi();
  return model;
}

async function initMobileNetV2FallbackEngine(useLite = false) {
  if (!navigator.onLine) return null;
  const tfOk = await loadExternalLibrary("tfjs", "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js");
  if (!tfOk || typeof tf === "undefined") return null;
  const mnOk = await loadExternalLibrary("mobilenet", "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js");
  if (!mnOk || typeof mobilenet === "undefined") return null;
  try {
    const model = await mobilenet.load({ version: 2, alpha: useLite ? 0.5 : 1.0 });
    if (typeof tf !== "undefined") {
      const warmCanvas = document.createElement("canvas");
      warmCanvas.width = 64;
      warmCanvas.height = 64;
      const wEmb = model.infer(warmCanvas, true);
      await wEmb.data();
      wEmb.dispose();
    }
    S.aiVisionEngineActive = "mobilenet-tfjs";
    S.aiVisionModel = model;
    updateAiVisionSettingsStatusUi();
    return model;
  } catch (e) {
    return null;
  }
}

export async function ensureAiVisionModelLoaded() {
  if (S.aiVisionModel) return S.aiVisionModel;
  if (aiVisionModelPromise) return aiVisionModelPromise;
  aiVisionModelPromise = (async () => {
    const pref = getAiVisionEnginePreference();
    if (pref === "MNV3_LARGE") {
      const mnv3 = await initMobileNetV3LargeEngine();
      if (mnv3) return mnv3;
    }
    const mnModel = await initMobileNetV2FallbackEngine(pref === "MOBILENET_LITE");
    return mnModel || null;
  })();
  const loaded = await aiVisionModelPromise;
  if (!loaded) aiVisionModelPromise = null;
  return loaded;
}

export function setSyncDot(status) {
  const dot = document.getElementById("syncDot");
  if (dot) dot.className = "sync-dot " + status;
}

export function tapHaptic(ms = 8) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}
export function microHaptic(ms = 6) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}
export function deleteConfirmHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([14, 24, 10]); } catch (e) {}
}
export function successHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([12, 20, 16]); } catch (e) {}
}
export function errorHaptic() {
  try { if (navigator.vibrate) navigator.vibrate([22, 32, 22]); } catch (e) {}
}

// Always place caret at the right-most end of numeric/text inputs on tap/focus (fixes mid-number tap friction on mobile)
export function placeCaretAtEnd(inp) {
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

export function sanitizeDecimalInput(inp) {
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

/* ==================== 1. CRISP POS SCANNER & BELL WEB AUDIO ENGINE (BEEP VOLUME: LOW / MEDIUM / HIGH) ==================== */
let audioCtx = null;
let audioCompressor = null;

export function getBeepVolume() {
  const shopVal = S.appState && S.appState.shop ? S.appState.shop.beepVolume : "";
  const stored = shopVal || localStorage.getItem("dukaanBeepVolume") || "MEDIUM";
  return ["LOW", "MEDIUM", "HIGH"].includes(stored) ? stored : "MEDIUM";
}

export function getBeepVolumeMultiplier() {
  const level = getBeepVolume();
  if (level === "LOW") return 0.30;
  if (level === "HIGH") return 1.0;
  return 0.62; // Default MEDIUM: loud & clear in retail shops without harshness
}

const SCANNER_TONE_KEYS = ["CLASSIC", "SOFT_POP", "CRISP_DING", "DOUBLE_CHIRP", "GENTLE_CHIME"];

export function getScannerTone() {
  const shopVal = S.appState && S.appState.shop ? S.appState.shop.scannerTone : "";
  const stored = shopVal || localStorage.getItem("dukaanScannerTone") || "CLASSIC";
  return SCANNER_TONE_KEYS.includes(stored) ? stored : "CLASSIC";
}

export function setScannerTone(tone) {
  const clean = SCANNER_TONE_KEYS.includes(tone) ? tone : "CLASSIC";
  tapHaptic();
  try { localStorage.setItem("dukaanScannerTone", clean); } catch (e) {}
  if (S.appState && S.appState.shop) {
    S.appState.shop.scannerTone = clean;
    saveState();
  }
  renderProfileModal();
  if (!S.isAudioMuted) playScannerTonePreset(clean, false);
}

export function setBeepVolume(level) {
  const clean = ["LOW", "MEDIUM", "HIGH"].includes(level) ? level : "MEDIUM";
  tapHaptic();
  try { localStorage.setItem("dukaanBeepVolume", clean); } catch (e) {}
  if (S.appState && S.appState.shop) {
    S.appState.shop.beepVolume = clean;
    saveState();
  }
  renderProfileModal();
  if (!S.isAudioMuted) playMarimbaScanMatch();
}

function getAudioDestination() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (!audioCtx) return null;
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  if (!audioCompressor && typeof audioCtx.createDynamicsCompressor === "function") {
    try {
      audioCompressor = audioCtx.createDynamicsCompressor();
      audioCompressor.threshold.setValueAtTime(-10, audioCtx.currentTime);
      audioCompressor.knee.setValueAtTime(12, audioCtx.currentTime);
      audioCompressor.ratio.setValueAtTime(8, audioCtx.currentTime);
      audioCompressor.attack.setValueAtTime(0.002, audioCtx.currentTime);
      audioCompressor.release.setValueAtTime(0.08, audioCtx.currentTime);
      audioCompressor.connect(audioCtx.destination);
    } catch (e) {
      audioCompressor = null;
    }
  }
  return audioCompressor || audioCtx.destination;
}

export function playTone(freq, dur = 0.14, vol = 0.08, delay = 0, wave = "sine") {
  if (S.isAudioMuted) return;
  try {
    const dest = getAudioDestination();
    if (!audioCtx || !dest) return;
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, Math.min(0.95, vol)), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch (e) {}
}

function playPunchyPosTone(freq, dur = 0.115, peakGain = 0.65, delay = 0, wave = "triangle") {
  if (S.isAudioMuted) return;
  try {
    const dest = getAudioDestination();
    if (!audioCtx || !dest) return;
    const t0 = audioCtx.currentTime + delay;
    const scaled = Math.max(0.02, Math.min(0.95, peakGain * getBeepVolumeMultiplier()));
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(scaled, t0 + 0.006);
    gain.gain.setValueAtTime(scaled * 0.92, t0 + Math.max(0.015, dur * 0.72));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch (e) {}
}

export const playUiTick = () => {
  playTone(740, 0.038, 0.032, 0, "sine");
  playTone(600, 0.03, 0.018, 0.012, "sine");
};
const playSliderRatchetTick = (step = 1) => {
  const freqs = [500, 620, 760];
  const f = freqs[Math.max(0, Math.min(2, step - 1))] || 620;
  playTone(f, 0.032, 0.03, 0, "triangle");
};
export function playDeleteSweepSound() {
  if (S.isAudioMuted) return;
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
export const playLockLatchSound = (isLocking = true) => {
  if (isLocking) {
    playTone(680, 0.045, 0.045, 0, "triangle");
    playTone(430, 0.07, 0.055, 0.048, "sine");
  } else {
    playTone(480, 0.05, 0.045, 0, "sine");
    playTone(780, 0.09, 0.055, 0.052, "sine");
  }
};
export const playErrorThump = () => {
  playTone(215, 0.09, 0.07, 0, "sine");
  playTone(165, 0.12, 0.065, 0.085, "sine");
};
// Punchy Supermarket POS Scanner Beeps + v78 Multi-Preset Tone Engine
const playRetailScanBeep = (freq = 2680, dur = 0.115, peak = 0.72) => {
  playPunchyPosTone(freq, dur, peak, 0, "triangle");
  playPunchyPosTone(freq, dur * 0.85, peak * 0.45, 0, "sine");
};

export function playScannerTonePreset(preset = getScannerTone(), isRepeat = false) {
  if (S.isAudioMuted) return;
  const shift = isRepeat ? 1.08 : 1.0;
  if (preset === "SOFT_POP") {
    try {
      const dest = getAudioDestination();
      if (!audioCtx || !dest) return;
      const t0 = audioCtx.currentTime;
      const scaled = Math.max(0.03, Math.min(0.9, 0.58 * getBeepVolumeMultiplier()));
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520 * shift, t0);
      osc.frequency.exponentialRampToValueAtTime(940 * shift, t0 + 0.068);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(scaled, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    } catch (e) {}
    return;
  }
  if (preset === "CRISP_DING") {
    playPunchyPosTone(1760 * shift, 0.15, 0.56, 0, "sine");
    playPunchyPosTone(3520 * shift, 0.10, 0.22, 0, "triangle");
    return;
  }
  if (preset === "DOUBLE_CHIRP") {
    playPunchyPosTone(2050 * shift, 0.065, 0.62, 0, "triangle");
    playPunchyPosTone(2820 * shift, 0.085, 0.68, 0.072, "sine");
    return;
  }
  if (preset === "GENTLE_CHIME") {
    playPunchyPosTone(1046.5 * shift, 0.11, 0.46, 0, "sine");
    playPunchyPosTone(1318.5 * shift, 0.15, 0.52, 0.075, "sine");
    return;
  }
  // Default: CLASSIC
  playRetailScanBeep(isRepeat ? 2920 : 2680, isRepeat ? 0.105 : 0.115, isRepeat ? 0.74 : 0.76);
}

export const playAddChime = () => {
  playRetailScanBeep(2240, 0.085, 0.36);
};
export const playMarimbaScanMatch = () => {
  playScannerTonePreset(getScannerTone(), false);
};
export const playRepeatScanChime = () => {
  playScannerTonePreset(getScannerTone(), true);
};
// Distinct bright double-bell chime for Unknown Barcode (instant ears-only alert for new product photo!)
export const playAttentionBell = () => {
  playPunchyPosTone(1174.66, 0.14, 0.66, 0, "sine");
  playPunchyPosTone(2349.32, 0.10, 0.24, 0, "triangle");
  playPunchyPosTone(1567.98, 0.22, 0.70, 0.125, "sine");
  playPunchyPosTone(3135.96, 0.14, 0.22, 0.125, "triangle");
};
export const playSuccessChord = () => {
  successHaptic();
  playTone(523.25, 0.2, 0.08, 0, "sine");
  playTone(659.25, 0.22, 0.08, 0.08, "sine");
  playTone(783.99, 0.28, 0.09, 0.16, "sine");
};
export const playUndoTone = () => {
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

export function toHinglishText(raw) {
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

export function toPhoneticKey(raw) {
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

export function isFuzzyProductMatch(productName, rawQuery) {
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

let visSigScratchCanvas = null;
let hsvScratchCanvas = null;
let multiViewScratchCanvas = null;
let smartCropDetectCanvas = null;
let smartAiPrepCanvas = null;
let smartLabelCropCanvas = null;
let smartInnerCoreCanvas = null;
let cleanDisplayScratchCanvas = null;

// v86 4-Edge Per-Side Saliency Auto-Crop (handles split backgrounds like black cloth + off-white wall cleanly!)
export function detectSmartObjectCropRect(sourceEl, opts = {}) {
  const sw = sourceEl ? (sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width || 0) : 0;
  const sh = sourceEl ? (sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height || 0) : 0;
  if (!sw || !sh) return { sx: 0, sy: 0, sSize: 0, found: false };

  const padFrac = typeof opts.padFrac === "number" ? opts.padFrac : 0.10;
  const minCropFrac = typeof opts.minCropFrac === "number" ? opts.minCropFrac : 0.44;
  const fallbackFrac = typeof opts.fallbackFrac === "number" ? opts.fallbackFrac : 1.0;

  const baseSide = Math.min(sw, sh);
  const baseSx = (sw - baseSide) / 2;
  const baseSy = (sh - baseSide) / 2;
  const fallbackRect = () => {
    const fSide = baseSide * Math.max(0.5, Math.min(1, fallbackFrac));
    return {
      sx: Math.max(0, (sw - fSide) / 2),
      sy: Math.max(0, (sh - fSide) / 2),
      sSize: fSide,
      found: false
    };
  };

  try {
    const DIM = 64;
    if (!smartCropDetectCanvas) {
      smartCropDetectCanvas = document.createElement("canvas");
      smartCropDetectCanvas.width = DIM;
      smartCropDetectCanvas.height = DIM;
    }
    const ctx = smartCropDetectCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(sourceEl, baseSx, baseSy, baseSide, baseSide, 0, 0, DIM, DIM);
    const d = ctx.getImageData(0, 0, DIM, DIM).data;
    const n = DIM * DIM;
    const lums = new Float32Array(n);

    // Estimate 4 independent border edge colors (Top, Bottom, Left, Right) so split backgrounds never create a fake mid-grey average!
    let tR = 0, tG = 0, tB = 0, tCnt = 0;
    let bR = 0, bG = 0, bB = 0, bCnt = 0;
    let lR = 0, lG = 0, lB = 0, lCnt = 0;
    let rR = 0, rG = 0, rB = 0, rCnt = 0;

    for (let y = 0, p = 0; y < DIM; y++) {
      for (let x = 0; x < DIM; x++, p++) {
        const i = p * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        lums[p] = 0.299 * r + 0.587 * g + 0.114 * b;
        if (y < 4) { tR += r; tG += g; tB += b; tCnt++; }
        if (y >= DIM - 4) { bR += r; bG += g; bB += b; bCnt++; }
        if (x < 4) { lR += r; lG += g; lB += b; lCnt++; }
        if (x >= DIM - 4) { rR += r; rG += g; rB += b; rCnt++; }
      }
    }
    tR /= Math.max(1, tCnt); tG /= Math.max(1, tCnt); tB /= Math.max(1, tCnt);
    bR /= Math.max(1, bCnt); bG /= Math.max(1, bCnt); bB /= Math.max(1, bCnt);
    lR /= Math.max(1, lCnt); lG /= Math.max(1, lCnt); lB /= Math.max(1, lCnt);
    rR /= Math.max(1, rCnt); rG /= Math.max(1, rCnt); rB /= Math.max(1, rCnt);

    // Score each inner pixel by Sobel edge energy + minimum distance to any of the 4 border edges (rejects split wall+cloth backgrounds!)
    const scores = new Float32Array(n);
    let maxScore = 0;
    let sumScore = 0;
    let innerCnt = 0;
    const half = (DIM - 1) / 2;

    for (let y = 2; y < DIM - 2; y++) {
      const dy = (y - half) / half;
      for (let x = 2; x < DIM - 2; x++) {
        const dx = (x - half) / half;
        const distSq = dx * dx + dy * dy;
        const centerW = distSq > 1.20 ? 0.26 : (1.18 - distSq * 0.48);
        const idx = y * DIM + x;
        const i = idx * 4;
        const pr = d[i], pg = d[i + 1], pb = d[i + 2];
        const gx = -lums[idx - DIM - 1] + lums[idx - DIM + 1]
          - 2 * lums[idx - 1] + 2 * lums[idx + 1]
          - lums[idx + DIM - 1] + lums[idx + DIM + 1];
        const gy = -lums[idx - DIM - 1] - 2 * lums[idx - DIM] - lums[idx - DIM + 1]
          + lums[idx + DIM - 1] + 2 * lums[idx + DIM] + lums[idx + DIM + 1];
        const absGx = Math.abs(gx);
        const absGy = Math.abs(gy);
        // Slightly down-weight pure flat horizontal horizon lines (wall-meets-table) when vertical edge is weak
        const isFlatHorizon = absGy > absGx * 2.8 && absGx < 14;
        const edge = (absGx + (isFlatHorizon ? absGy * 0.45 : absGy)) * 0.25;

        const dTop = (Math.abs(pr - tR) + Math.abs(pg - tG) + Math.abs(pb - tB)) / 3;
        const dBot = (Math.abs(pr - bR) + Math.abs(pg - bG) + Math.abs(pb - bB)) / 3;
        const dLeft = (Math.abs(pr - lR) + Math.abs(pg - lG) + Math.abs(pb - lB)) / 3;
        const dRight = (Math.abs(pr - rR) + Math.abs(pg - rG) + Math.abs(pb - rB)) / 3;
        const cDist = Math.min(dTop, dBot, dLeft, dRight);

        const sc = (edge * 1.48 + cDist * 0.78) * centerW;
        scores[idx] = sc;
        if (sc > maxScore) maxScore = sc;
        sumScore += sc;
        innerCnt++;
      }
    }

    const meanScore = sumScore / Math.max(1, innerCnt);
    if (maxScore < 14 || meanScore < 4.5) return fallbackRect();

    // Adaptive saliency threshold + row/column projection to reject isolated desk/hand noise
    const thresh = Math.max(14, meanScore * 1.48);
    const rowCounts = new Uint16Array(DIM);
    const colCounts = new Uint16Array(DIM);
    let maxRow = 0, maxCol = 0, totalFg = 0;

    for (let y = 4; y < DIM - 4; y++) {
      for (let x = 4; x < DIM - 4; x++) {
        if (scores[y * DIM + x] >= thresh) {
          rowCounts[y]++;
          colCounts[x]++;
          totalFg++;
        }
      }
    }
    if (totalFg < 36) return fallbackRect();

    for (let k = 4; k < DIM - 4; k++) {
      if (rowCounts[k] > maxRow) maxRow = rowCounts[k];
      if (colCounts[k] > maxCol) maxCol = colCounts[k];
    }
    const minRowHits = Math.max(2, Math.floor(maxRow * 0.16));
    const minColHits = Math.max(2, Math.floor(maxCol * 0.16));

    let minX = DIM, maxX = 0, minY = DIM, maxY = 0;
    for (let k = 4; k < DIM - 4; k++) {
      if (colCounts[k] >= minColHits) {
        if (k < minX) minX = k;
        if (k > maxX) maxX = k;
      }
      if (rowCounts[k] >= minRowHits) {
        if (k < minY) minY = k;
        if (k > maxY) maxY = k;
      }
    }
    if (maxX <= minX + 6 || maxY <= minY + 6) return fallbackRect();

    // Convert bounding box to a clean padded square crop inside baseSide
    const boxW = (maxX - minX + 1) / DIM;
    const boxH = (maxY - minY + 1) / DIM;
    const cx = ((minX + maxX + 1) / 2) / DIM;
    const cy = ((minY + maxY + 1) / 2) / DIM;

    // Avoid cropping wildly off-center background clutter
    const safeCx = Math.max(0.28, Math.min(0.72, cx));
    const safeCy = Math.max(0.28, Math.min(0.72, cy));

    let sideFrac = Math.max(boxW, boxH) * (1 + padFrac * 2);
    sideFrac = Math.max(minCropFrac, Math.min(1.0, sideFrac));
    // If object already covers >=90% of reticle, keep full 1.0x framing to avoid jitter
    if (sideFrac >= 0.90) return fallbackRect();

    const sSize = baseSide * sideFrac;
    let sx = baseSx + safeCx * baseSide - sSize / 2;
    let sy = baseSy + safeCy * baseSide - sSize / 2;
    sx = Math.max(0, Math.min(sw - sSize, sx));
    sy = Math.max(0, Math.min(sh - sSize, sy));

    return { sx, sy, sSize, found: true };
  } catch (e) {
    return fallbackRect();
  }
}

// v85 Fast Gray-World White-Balance + Adaptive Contrast Normalization (fixes yellow bulb vs white LED shift in ~1.2ms!)
export function applyLightingNormalizationToCanvas(canvas, strength = 0.72) {
  if (!canvas || !canvas.width || !canvas.height) return canvas;
  try {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // 1. Sample center-weighted pixels (stride 2) for white-balance gains & luminance percentiles
    const lumHist = new Uint32Array(256);
    let sumR = 0, sumG = 0, sumB = 0, wbCnt = 0, histCnt = 0;
    const x0 = Math.floor(w * 0.14), x1 = Math.ceil(w * 0.86);
    const y0 = Math.floor(h * 0.14), y1 = Math.ceil(h * 0.86);

    for (let y = y0; y < y1; y += 2) {
      const rowOff = y * w;
      for (let x = x0; x < x1; x += 2) {
        const i = (rowOff + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
        lumHist[lum]++;
        histCnt++;
        if (lum >= 18 && lum <= 242) {
          sumR += r; sumG += g; sumB += b; wbCnt++;
        }
      }
    }

    if (wbCnt < 32 || histCnt < 32) return canvas;

    // Gray-world channel gains clamped gently so saturated colored packs never wash out!
    const avgR = sumR / wbCnt;
    const avgG = sumG / wbCnt;
    const avgB = sumB / wbCnt;
    const avgGray = (avgR + avgG + avgB) / 3;
    const wbBlend = Math.max(0, Math.min(1, strength * 0.82));
    const clampGain = (raw) => Math.max(0.80, Math.min(1.26, raw));
    const gR = 1 + (clampGain(avgGray / Math.max(12, avgR)) - 1) * wbBlend;
    const gG = 1 + (clampGain(avgGray / Math.max(12, avgG)) - 1) * wbBlend;
    const gB = 1 + (clampGain(avgGray / Math.max(12, avgB)) - 1) * wbBlend;

    // 5th and 95th percentile luminance from 256-bin histogram
    const loTarget = Math.floor(histCnt * 0.05);
    const hiTarget = Math.floor(histCnt * 0.95);
    let acc = 0, p05 = 12, p95 = 242;
    for (let k = 0; k < 256; k++) {
      acc += lumHist[k];
      if (acc >= loTarget) { p05 = k; break; }
    }
    acc = 0;
    for (let k = 0; k < 256; k++) {
      acc += lumHist[k];
      if (acc >= hiTarget) { p95 = k; break; }
    }

    const span = Math.max(48, p95 - p05);
    const rawScale = Math.max(0.90, Math.min(1.30, 224 / span));
    const cBlend = Math.max(0, Math.min(1, strength * 0.65));
    const cScale = 1 + (rawScale - 1) * cBlend;
    const loShift = Math.max(0, (p05 - 12) * cBlend * 0.65);

    // Precompute 256-entry LUT per channel for ultra-fast O(N) pixel mapping!
    const lutR = new Uint8ClampedArray(256);
    const lutG = new Uint8ClampedArray(256);
    const lutB = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) {
      lutR[v] = (v * gR - loShift) * cScale;
      lutG[v] = (v * gG - loShift) * cScale;
      lutB[v] = (v * gB - loShift) * cScale;
    }

    for (let i = 0; i < d.length; i += 4) {
      d[i] = lutR[d[i]];
      d[i + 1] = lutG[d[i + 1]];
      d[i + 2] = lutB[d[i + 2]];
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (e) {}
  return canvas;
}

// v86 Dual-Side Neutral-Grey Soft Edge Mask (Background Neutralizer — keeps center object 100% crisp, softens outer counter/wall/cloth to neutral #808080 on BOTH save & live!)
export function applyNeutralEdgeMaskToCanvas(canvas, innerFrac = 0.66, maxAlpha = 0.86) {
  if (!canvas || !canvas.width || !canvas.height) return canvas;
  try {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const half = Math.min(w, h) * 0.5;
    const r0 = half * Math.max(0.45, Math.min(0.85, innerFrac));
    const r1 = half * 1.32;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const grad = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    grad.addColorStop(0.0, "rgba(128, 128, 128, 0)");
    grad.addColorStop(0.42, `rgba(128, 128, 128, ${(maxAlpha * 0.38).toFixed(2)})`);
    grad.addColorStop(0.78, `rgba(128, 128, 128, ${(maxAlpha * 0.80).toFixed(2)})`);
    grad.addColorStop(1.0, `rgba(128, 128, 128, ${maxAlpha.toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } catch (e) {}
  return canvas;
}

// v86 Unified AI Input Preprocessor: 4-Edge Smart Tight Crop + Auto Lighting Normalization + Neutral-Grey Edge Mask (224x224)
export function prepareAiVisionCanvas(sourceEl, opts = {}) {
  const outSize = opts.outSize || 224;
  let canvas = opts.targetCanvas || null;
  if (!canvas) {
    if (!smartAiPrepCanvas) {
      smartAiPrepCanvas = document.createElement("canvas");
    }
    canvas = smartAiPrepCanvas;
  }
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const crop = detectSmartObjectCropRect(sourceEl, {
    padFrac: typeof opts.padFrac === "number" ? opts.padFrac : 0.08,
    minCropFrac: typeof opts.minCropFrac === "number" ? opts.minCropFrac : 0.44,
    fallbackFrac: typeof opts.fallbackFrac === "number" ? opts.fallbackFrac : 1.0
  });

  if (crop.sSize > 0) {
    ctx.drawImage(sourceEl, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, outSize, outSize);
  } else {
    ctx.drawImage(sourceEl, 0, 0, outSize, outSize);
  }

  if (opts.normalize !== false) {
    applyLightingNormalizationToCanvas(canvas, typeof opts.lightStrength === "number" ? opts.lightStrength : 0.72);
  }
  if (opts.neutralEdgeMask !== false) {
    applyNeutralEdgeMaskToCanvas(canvas, 0.66, 0.86);
  }
  return { canvas, crop };
}

// v86 0.58x Inner-Core Fallback Extractor (pure object body with ~0% outer background — rescues drastic background/counter changes!)
export function extractInnerCoreEmbedding(sourceEl) {
  if (!S.aiVisionModel || typeof tf === "undefined" || !sourceEl) return Promise.resolve(null);
  try {
    const sw = sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width || 0;
    const sh = sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height || 0;
    if (sw < 64 || sh < 64) return Promise.resolve(null);
    if (!smartInnerCoreCanvas) {
      smartInnerCoreCanvas = document.createElement("canvas");
      smartInnerCoreCanvas.width = 224;
      smartInnerCoreCanvas.height = 224;
    }
    const coreSide = Math.min(sw, sh) * 0.58;
    const sx = (sw - coreSide) / 2;
    const sy = (sh - coreSide) / 2;
    const ctx = smartInnerCoreCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(sourceEl, sx, sy, coreSide, coreSide, 0, 0, 224, 224);
    applyLightingNormalizationToCanvas(smartInnerCoreCanvas, 0.72);
    applyNeutralEdgeMaskToCanvas(smartInnerCoreCanvas, 0.76, 0.62);
    return extractAiEmbeddingAsync(smartInnerCoreCanvas);
  } catch (e) {
    return Promise.resolve(null);
  }
}

// v85 Tight Center Label Crop (0.68x of normalized canvas) — used by Layer-2 Tie-Breaker!
export function extractTightCenterLabelEmbedding(aiCanvas) {
  if (!S.aiVisionModel || typeof tf === "undefined" || !aiCanvas) return Promise.resolve(null);
  try {
    const sw = aiCanvas.naturalWidth || aiCanvas.videoWidth || aiCanvas.width || 0;
    const sh = aiCanvas.naturalHeight || aiCanvas.videoHeight || aiCanvas.height || 0;
    if (sw < 64 || sh < 64) return Promise.resolve(null);
    if (!smartLabelCropCanvas) {
      smartLabelCropCanvas = document.createElement("canvas");
      smartLabelCropCanvas.width = 224;
      smartLabelCropCanvas.height = 224;
    }
    const cropW = sw * 0.68;
    const cropH = sh * 0.68;
    const sx = (sw - cropW) / 2;
    const sy = (sh - cropH) / 2;
    const ctx = smartLabelCropCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(aiCanvas, sx, sy, cropW, cropH, 0, 0, 224, 224);
    return extractAiEmbeddingAsync(smartLabelCropCanvas);
  } catch (e) {
    return Promise.resolve(null);
  }
}

// v85 Display Clean Crop: Tightly centered product + natural lighting polish + subtle clean-edge studio lift (320x320 WebP)
export function renderCleanDisplayProductCanvas(sourceEl, outSize = 320) {
  if (!cleanDisplayScratchCanvas) {
    cleanDisplayScratchCanvas = document.createElement("canvas");
  }
  const canvas = cleanDisplayScratchCanvas;
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const crop = detectSmartObjectCropRect(sourceEl, {
    padFrac: 0.14,
    minCropFrac: 0.48,
    fallbackFrac: 0.92
  });

  if (crop.sSize > 0) {
    ctx.drawImage(sourceEl, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, outSize, outSize);
  } else {
    ctx.drawImage(sourceEl, 0, 0, outSize, outSize);
  }

  // Gentle natural daylight white-balance & contrast polish (keeps real product colors crisp & authentic)
  applyLightingNormalizationToCanvas(canvas, 0.48);

  // Subtle clean studio border lift on outer corner vignette so product pops cleanly in catalog cards
  try {
    const grad = ctx.createRadialGradient(
      outSize / 2, outSize / 2, outSize * 0.40,
      outSize / 2, outSize / 2, outSize * 0.72
    );
    grad.addColorStop(0, "rgba(255, 255, 255, 0)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.16)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outSize, outSize);
  } catch (e) {}

  return canvas;
}

// Spatial 6x6 grid signature (used strictly for fast frame-to-frame motion/stability detection)
export function computeVisualSignatureFromSource(sourceEl) {
  if (!visSigScratchCanvas) {
    visSigScratchCanvas = document.createElement("canvas");
    visSigScratchCanvas.width = 6;
    visSigScratchCanvas.height = 6;
  }
  const ctx = visSigScratchCanvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(sourceEl, 0, 0, 6, 6);
  const data = ctx.getImageData(0, 0, 6, 6).data;
  const sig = [];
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

export function compareVisualSignatures(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
  return Math.max(0, Math.round((1 - diff / (a.length * 100)) * 100));
}

// Position-Invariant 32-Bin Center HSV Color Histogram (24 Hue + 8 Achromatic Luminance bins, L1-normalized to 1000)
export function computeHsvColorHistogram(sourceEl) {
  if (!sourceEl) return null;
  try {
    if (!hsvScratchCanvas) {
      hsvScratchCanvas = document.createElement("canvas");
      hsvScratchCanvas.width = 32;
      hsvScratchCanvas.height = 32;
    }
    const ctx = hsvScratchCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(sourceEl, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    const bins = new Float32Array(32);
    let totalW = 0;

    // Sample ONLY center 56% object zone (7..24 x 7..24) so table/wall background never pollutes product color
    for (let y = 7; y <= 24; y++) {
      for (let x = 7; x <= 24; x++) {
        const i = (y * 32 + x) * 4;
        const r = data[i] / 255;
        const g = data[i + 1] / 255;
        const b = data[i + 2] / 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        const sat = max > 0.001 ? delta / max : 0;

        if (sat >= 0.18 && max >= 0.12) {
          let h = 0;
          if (delta > 0.0001) {
            if (max === r) h = ((g - b) / delta) % 6;
            else if (max === g) h = (b - r) / delta + 2;
            else h = (r - g) / delta + 4;
            h *= 60;
            if (h < 0) h += 360;
          }
          const hBin = Math.min(23, Math.floor(h / 15));
          const w = 0.65 + sat * 0.85;
          bins[hBin] += w;
          totalW += w;
        } else {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const lBin = 24 + Math.min(7, Math.floor(lum * 8));
          const w = 0.55;
          bins[lBin] += w;
          totalW += w;
        }
      }
    }

    if (totalW <= 0) return null;
    const out = new Array(32);
    for (let k = 0; k < 32; k++) {
      out[k] = Math.round((bins[k] / totalW) * 1000);
    }
    return out;
  } catch (e) {
    return null;
  }
}

export function compareHsvHistograms(a, b) {
  if (!a || !b || a.length !== 32 || b.length !== 32) return 0;
  let inter = 0;
  for (let i = 0; i < 32; i++) {
    inter += a[i] < b[i] ? a[i] : b[i];
  }
  return Math.max(0, Math.min(100, Math.round(inter / 10)));
}

// Full-Resolution L2-Normalized Int8 Quantization (ZERO channel averaging -> +10-15% higher real-world product accuracy!)
export function quantizeEmbeddingRaw(raw) {
  if (!raw || !raw.length) return null;
  const n = raw.length;
  let normSq = 0;
  for (let i = 0; i < n; i++) {
    const v = raw[i];
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq) || 1;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const q = Math.round((raw[i] / norm) * 127);
    out[i] = q > 127 ? 127 : (q < -127 ? -127 : q);
  }
  return out;
}

export async function extractAiEmbeddingAsync(sourceEl) {
  if (!S.aiVisionModel || typeof tf === "undefined" || !sourceEl) return null;

  if (S.aiVisionEngineActive === "mnv3-large" && typeof S.aiVisionModel.predict === "function") {
    let outTensor = null;
    try {
      outTensor = tf.tidy(() => {
        const px = tf.browser.fromPixels(sourceEl);
        const resized = (px.shape[0] === 224 && px.shape[1] === 224)
          ? px
          : tf.image.resizeBilinear(px, [224, 224]);
        const normalized = resized.toFloat().div(255).expandDims(0);
        const res = S.aiVisionModel.predict(normalized);
        return Array.isArray(res) ? res[0] : res;
      });
      const raw = await outTensor.data();
      return quantizeEmbeddingRaw(raw);
    } catch (e) {
      return null;
    } finally {
      if (outTensor && typeof outTensor.dispose === "function") {
        try { outTensor.dispose(); } catch (e2) {}
      }
    }
  }

  if (typeof S.aiVisionModel.infer !== "function") return null;
  let emb = null;
  try {
    emb = S.aiVisionModel.infer(sourceEl, true);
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

// v85 3-View Smart Auto-Enrollment: Smart Tight-Cropped Normalized View + Tight Center Label View (0.70x) + Full Context View
export async function extractMultiViewAiEmbeddings(sourceEl, opts = {}) {
  if (!S.aiVisionModel || typeof tf === "undefined" || !sourceEl) return [];
  const list = [];
  const alreadyPrepped = !!opts.alreadyPrepped;

  // View 1: Smart Tight Auto-Cropped + Lighting-Normalized View (primary anchor)
  const preppedCanvas = alreadyPrepped ? sourceEl : prepareAiVisionCanvas(sourceEl).canvas;
  const smartEmb = await extractAiEmbeddingAsync(preppedCanvas);
  if (smartEmb) list.push(smartEmb);

  // View 2: Tight 0.60x Inner-Core Body/Label View (0% background — pairs 1:1 with live 0.58x inner-core fallback!)
  try {
    const coreEmb = await extractInnerCoreEmbedding(alreadyPrepped ? preppedCanvas : sourceEl);
    if (coreEmb && (!smartEmb || cosineSimilarityIntVec(smartEmb, coreEmb) < 97)) {
      list.push(coreEmb);
    }
  } catch (e) {}

  // View 3: Full-Frame Normalized Context + Neutral-Grey Edge Mask (aids wide/distance scans)
  if (!alreadyPrepped) {
    try {
      const sw = sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width || 0;
      const sh = sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height || 0;
      if (sw >= 64 && sh >= 64) {
        if (!multiViewScratchCanvas) {
          multiViewScratchCanvas = document.createElement("canvas");
          multiViewScratchCanvas.width = 224;
          multiViewScratchCanvas.height = 224;
        }
        const side = Math.min(sw, sh);
        const ctx = multiViewScratchCanvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(sourceEl, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, 224, 224);
        applyLightingNormalizationToCanvas(multiViewScratchCanvas, 0.72);
        applyNeutralEdgeMaskToCanvas(multiViewScratchCanvas, 0.66, 0.86);
        const wideEmb = await extractAiEmbeddingAsync(multiViewScratchCanvas);
        if (wideEmb) {
          let maxSim = 0;
          for (const prev of list) {
            const sc = cosineSimilarityIntVec(prev, wideEmb);
            if (sc > maxSim) maxSim = sc;
          }
          if (maxSim < 95) list.push(wideEmb);
        }
      }
    } catch (e) {}
  }

  return list;
}

export function extractAiEmbeddingFromElement(sourceEl) {
  if (!S.aiVisionModel || typeof tf === "undefined" || !sourceEl) return null;
  try {
    if (S.aiVisionEngineActive === "mnv3-large" && typeof S.aiVisionModel.predict === "function") {
      return tf.tidy(() => {
        const px = tf.browser.fromPixels(sourceEl);
        const resized = (px.shape[0] === 224 && px.shape[1] === 224)
          ? px
          : tf.image.resizeBilinear(px, [224, 224]);
        const res = S.aiVisionModel.predict(resized.toFloat().div(255).expandDims(0));
        const t = Array.isArray(res) ? res[0] : res;
        return quantizeEmbeddingRaw(t.dataSync());
      });
    }
    return tf.tidy(() => {
      const emb = S.aiVisionModel.infer(sourceEl, true);
      return quantizeEmbeddingRaw(emb.dataSync());
    });
  } catch (e) {
    return null;
  }
}

export function cosineSimilarityIntVec(a, b) {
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

export function loadImageElementFromUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function computeAiEmbeddingFromDataUrl(dataUrl) {
  if (!dataUrl || !S.aiVisionModel) return null;
  const img = await loadImageElementFromUrl(dataUrl);
  if (!img) return null;
  return await extractAiEmbeddingAsync(img);
}

export async function computeMultiViewAiSampleFromDataUrl(dataUrl) {
  if (!dataUrl) return { embs: [], hsvHist: null, visSig: null };
  const img = await loadImageElementFromUrl(dataUrl);
  if (!img) return { embs: [], hsvHist: null, visSig: null };
  const visSig = computeVisualSignatureFromSource(img);
  const hsvHist = computeHsvColorHistogram(img);
  const embs = S.aiVisionModel ? await extractMultiViewAiEmbeddings(img) : [];
  return { embs, hsvHist, visSig };
}

export const MAX_PRODUCT_AI_ANGLES = 6;

// Full-resolution v77 embeddings (>=512 dim, typically 1280-dim) — automatically upgrades legacy 320-dim averaged vectors
export function getProductMnv3Embeddings(p) {
  if (!p) return [];
  const list = [];
  if (Array.isArray(p.mnv3Embs)) {
    for (const v of p.mnv3Embs) {
      if (Array.isArray(v) && v.length >= 512) list.push(v);
    }
  }
  if (!list.length && Array.isArray(p.mnv3Emb) && p.mnv3Emb.length >= 512) {
    list.push(p.mnv3Emb);
  }
  return list;
}

export function getProductAiEmbeddings(p) {
  if (!p) return [];
  const list = [];
  if (Array.isArray(p.aiEmbs)) {
    for (const v of p.aiEmbs) {
      if (Array.isArray(v) && v.length >= 512) list.push(v);
    }
  }
  if (!list.length && Array.isArray(p.aiEmb) && p.aiEmb.length >= 512) {
    list.push(p.aiEmb);
  }
  return list;
}

export function getProductHsvHists(p) {
  if (!p) return [];
  const list = [];
  if (Array.isArray(p.hsvHists)) {
    for (const h of p.hsvHists) {
      if (Array.isArray(h) && h.length === 32) list.push(h);
    }
  }
  if (!list.length && Array.isArray(p.hsvHist) && p.hsvHist.length === 32) {
    list.push(p.hsvHist);
  }
  return list;
}

export function getProductVisSigs(p) {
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

export function getProductAngleCount(p) {
  if (!p) return 0;
  const v3Count = getProductMnv3Embeddings(p).length;
  const aiCount = getProductAiEmbeddings(p).length;
  const hsvCount = getProductHsvHists(p).length;
  const visCount = getProductVisSigs(p).length;
  const base = Math.max(v3Count, aiCount, hsvCount, visCount);
  if (base > 0) return Math.min(MAX_PRODUCT_AI_ANGLES, base);
  return (p.photo && typeof p.photo === "string" && p.photo.length > 0) ? 1 : 0;
}

// Merge single or multi-view embeddings + HSV color histogram (routes cleanly by active engine, caps at 6 angles)
export function mergeProductAngleSample(p, visSig, aiEmbOrList, opts = {}) {
  if (!p) return false;
  const forceAdd = !!opts.forceAdd;
  const engine = opts.engine || (S.aiVisionEngineActive === "mnv3-large" ? "mnv3" : "mobilenet");
  const hsvHist = opts.hsvHist || null;
  let added = false;

  const embBatch = [];
  if (Array.isArray(aiEmbOrList) && aiEmbOrList.length > 0) {
    if (Array.isArray(aiEmbOrList[0])) {
      for (const v of aiEmbOrList) {
        if (Array.isArray(v) && v.length >= 512) embBatch.push(v);
      }
    } else if (aiEmbOrList.length >= 512 && typeof aiEmbOrList[0] === "number") {
      embBatch.push(aiEmbOrList);
    }
  }

  for (const emb of embBatch) {
    if (engine === "mnv3") {
      const existing = getProductMnv3Embeddings(p);
      let maxSim = 0;
      for (const prev of existing) {
        const sim = cosineSimilarityIntVec(prev, emb);
        if (sim > maxSim) maxSim = sim;
      }
      if (!existing.length || forceAdd || maxSim < 95) {
        const next = [...existing];
        if (next.length >= MAX_PRODUCT_AI_ANGLES) {
          next.splice(2, 1); // Preserve both initial standard & tight views (slots 0 & 1)
        }
        next.push(emb);
        p.mnv3Embs = next;
        p.mnv3Emb = next[0];
        added = true;
      }
    } else {
      const existing = getProductAiEmbeddings(p);
      let maxSim = 0;
      for (const prev of existing) {
        const sim = cosineSimilarityIntVec(prev, emb);
        if (sim > maxSim) maxSim = sim;
      }
      if (!existing.length || forceAdd || maxSim < 95) {
        const next = [...existing];
        if (next.length >= MAX_PRODUCT_AI_ANGLES) {
          next.splice(2, 1);
        }
        next.push(emb);
        p.aiEmbs = next;
        p.aiEmb = next[0];
        added = true;
      }
    }
  }

  if (Array.isArray(hsvHist) && hsvHist.length === 32) {
    const existingHsv = getProductHsvHists(p);
    let maxHsvSim = 0;
    for (const prev of existingHsv) {
      const sim = compareHsvHistograms(prev, hsvHist);
      if (sim > maxHsvSim) maxHsvSim = sim;
    }
    if (!existingHsv.length || forceAdd || maxHsvSim < 92) {
      const nextHsv = [...existingHsv];
      if (nextHsv.length >= MAX_PRODUCT_AI_ANGLES) {
        nextHsv.splice(1, 1);
      }
      nextHsv.push(hsvHist);
      p.hsvHists = nextHsv;
      p.hsvHist = nextHsv[0];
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
    failedBackfillIds.delete(p.id);
    markProductMediaDirty(p.id);
  }
  return added;
}

// v85 Multi-Angle Matcher: Full 1280-dim AI + Multi-Angle Consensus Bonus + Positive HSV Color Tie-Breaker
export function scoreProductMultiAngle(p, frameVisSig, frameAiEmb, frameHsvHist = null, labelAiEmb = null) {
  let bestColor = 0;
  if (frameHsvHist && frameHsvHist.length === 32) {
    const hsvList = getProductHsvHists(p);
    for (const hh of hsvList) {
      const sc = compareHsvHistograms(hh, frameHsvHist);
      if (sc > bestColor) bestColor = sc;
    }
  }
  if (bestColor === 0 && frameVisSig && frameVisSig.length === 108) {
    const visList = getProductVisSigs(p);
    for (const vs of visList) {
      const sc = compareVisualSignatures(vs, frameVisSig);
      if (sc > bestColor) bestColor = sc;
    }
  }

  if (frameAiEmb && frameAiEmb.length >= 512) {
    const isV3 = S.aiVisionEngineActive === "mnv3-large";
    const embList = isV3 ? getProductMnv3Embeddings(p) : getProductAiEmbeddings(p);
    if (embList.length > 0) {
      let bestAi = 0;
      let strongAngles = 0;
      let bestLabelAi = 0;
      let matchedDim = false;
      for (const vec of embList) {
        if (vec.length === frameAiEmb.length) {
          matchedDim = true;
          const sc = cosineSimilarityIntVec(vec, frameAiEmb);
          if (sc > bestAi) bestAi = sc;
          if (sc >= 68) strongAngles++;
          if (labelAiEmb && labelAiEmb.length === vec.length) {
            const lsc = cosineSimilarityIntVec(vec, labelAiEmb);
            if (lsc > bestLabelAi) bestLabelAi = lsc;
          }
        }
      }
      if (matchedDim) {
        // Multi-angle consensus bonus: multiple saved angles agreeing boosts true catalog items cleanly (+1 to +2)
        const consensusBonus = strongAngles >= 3 ? 2 : (strongAngles === 2 ? 1 : 0);
        let combinedAi = Math.min(99, bestAi + consensusBonus);
        // Layer-2 Tight Label Tie-Breaker when invoked on close look-alike finalists
        if (labelAiEmb && bestLabelAi > 0) {
          combinedAi = Math.min(99, Math.round(combinedAi * 0.65 + bestLabelAi * 0.35));
        }
        // HSV color only acts as a positive tie-breaker boost — lighting shifts never drag AI score down!
        const rawScore = bestColor > combinedAi
          ? Math.min(99, Math.round(combinedAi * 0.90 + bestColor * 0.10))
          : combinedAi;
        return {
          rawScore,
          aiScore: combinedAi,
          labelScore: bestLabelAi,
          colorScore: bestColor,
          usedAi: true,
          engine: isV3 ? "mnv3" : "mobilenet",
          needsBackfill: false
        };
      }
    }
    return {
      rawScore: 0,
      aiScore: 0,
      colorScore: bestColor,
      usedAi: false,
      engine: "pending",
      needsBackfill: !failedBackfillIds.has(p.id)
    };
  }

  return { rawScore: bestColor, aiScore: 0, colorScore: bestColor, usedAi: false, engine: "color", needsBackfill: false };
}

const failedBackfillIds = new Set();
let isBackfillingEmbeddings = false;

export async function backfillProductVisualEmbeddings() {
  if (isBackfillingEmbeddings) return;
  isBackfillingEmbeddings = true;
  try {
    const shop = getShop();
    let changed = false;
    const isV3Active = S.aiVisionEngineActive === "mnv3-large";

    for (const p of shop.products) {
      if (!p.photo || failedBackfillIds.has(p.id)) continue;
      if (typeof p.photo === "string" && p.photo.startsWith("idb:")) {
        await ensureProductMediaLoaded(p.id);
      }
      if (!p.photo || (typeof p.photo === "string" && p.photo.startsWith("idb:"))) {
        failedBackfillIds.add(p.id);
        continue;
      }
      const existingVis = getProductVisSigs(p);
      const existingHsv = getProductHsvHists(p);
      const existingV3 = getProductMnv3Embeddings(p);
      const existingAi = getProductAiEmbeddings(p);
      const needsVis = existingVis.length === 0;
      const needsHsv = existingHsv.length === 0;
      const needsV86Upgrade = S.aiVisionModel && p.aiVer !== 86;
      const needsAi = S.aiVisionModel && ((isV3Active ? existingV3.length === 0 : existingAi.length === 0) || needsV86Upgrade);
      if (!needsVis && !needsHsv && !needsAi) {
        if (!Array.isArray(p.mnv3Embs) && existingV3.length) p.mnv3Embs = existingV3;
        if (!Array.isArray(p.aiEmbs) && existingAi.length) p.aiEmbs = existingAi;
        if (!Array.isArray(p.hsvHists) && existingHsv.length) p.hsvHists = existingHsv;
        if (!Array.isArray(p.visSigs) && existingVis.length) p.visSigs = existingVis;
        continue;
      }
      const img = await loadImageElementFromUrl(p.photo);
      if (!img) {
        failedBackfillIds.add(p.id);
        continue;
      }
      const { canvas: prepCanvas } = prepareAiVisionCanvas(img);
      if (needsVis) {
        const vs = computeVisualSignatureFromSource(prepCanvas);
        p.visSig = vs;
        p.visSigs = [vs];
        markProductMediaDirty(p.id);
        changed = true;
      }
      if (needsHsv || needsV86Upgrade) {
        const hh = computeHsvColorHistogram(prepCanvas);
        if (hh) {
          mergeProductAngleSample(p, null, null, { hsvHist: hh });
          changed = true;
        }
      }
      if (needsAi) {
        const embs = await extractMultiViewAiEmbeddings(img);
        if (embs.length > 0) {
          mergeProductAngleSample(p, null, embs, { forceAdd: existingV3.length === 0 && existingAi.length === 0 });
          p.aiVer = 86;
          changed = true;
        } else {
          failedBackfillIds.add(p.id);
        }
        updateAiVisionSettingsStatusUi();
        // Cooperative yield keeps live 60fps camera completely lag-free during background backfill
        await new Promise(r => setTimeout(r, 75));
      }
    }
    if (changed) saveState();
    updateAiVisionSettingsStatusUi();
  } finally {
    isBackfillingEmbeddings = false;
  }
}

export function escapeHtml(raw) {
  return String(raw === undefined || raw === null ? "" : raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function encodeCanvasSmartWebp(canvas, quality = 0.72) {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp && webp.startsWith("data:image/webp")) return webp;
  } catch (e) {}
  return canvas.toDataURL("image/jpeg", Math.min(0.76, quality));
}

export function compressImageFile(file, maxSize, cb) {
  const targetMax = Math.max(maxSize || 320, 320);
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = async () => {
      // v85 Display Clean Crop: tightly centers product + natural daylight polish (lightweight WebP!)
      const cleanCanvas = renderCleanDisplayProductCanvas(img, targetMax);
      const dataUrl = encodeCanvasSmartWebp(cleanCanvas, 0.76);

      // v85 Smart Tight-Cropped & Lighting-Normalized AI enrollment
      const { canvas: aiPrepCanvas } = prepareAiVisionCanvas(img);
      const visSig = computeVisualSignatureFromSource(aiPrepCanvas);
      const hsvHist = computeHsvColorHistogram(aiPrepCanvas);
      const aiEmb = S.aiVisionModel ? await extractMultiViewAiEmbeddings(img) : null;
      cb(dataUrl, visSig, aiEmb, null, hsvHist);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

/* ==================== INDEXEDDB MEDIA VAULT (10,000+ PRODUCT PHOTO SCALABILITY) ==================== */
let dsMediaDbPromise = null;
let dsStorageWarnShown = false;

export function openMediaVaultDb() {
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

export function markProductMediaDirty(prodId) {
  if (!prodId) return;
  failedBackfillIds.delete(prodId);
  deletedMediaProdIds.delete(prodId);
  dirtyMediaProdIds.add(prodId);
}

export function markProductMediaDeleted(prodId) {
  if (!prodId) return;
  dirtyMediaProdIds.delete(prodId);
  deletedMediaProdIds.add(prodId);
}

export function markAllProductMediaDirty() {
  forceFullMediaSync = true;
}

export async function persistProductMediaToIdb(shop) {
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
        const mnv3List = getProductMnv3Embeddings(p);
        const aiList = getProductAiEmbeddings(p);
        const hsvList = getProductHsvHists(p);
        const visList = getProductVisSigs(p);
        const hasMnv3 = mnv3List.length > 0;
        const hasAi = aiList.length > 0;
        const hasHsv = hsvList.length > 0;
        if (isIdbRef) {
          keepIds.add(p.id);
          if (hasMnv3 || hasAi || hasHsv || visList.length > 1) {
            const existingReq = store.get(p.id);
            existingReq.onsuccess = () => {
              const prev = existingReq.result || {};
              store.put({
                id: p.id,
                photo: prev.photo || "",
                mnv3Emb: hasMnv3 ? mnv3List[0] : (prev.mnv3Emb || null),
                mnv3Embs: hasMnv3 ? mnv3List : (prev.mnv3Embs || null),
                aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
                aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
                hsvHists: hasHsv ? hsvList : (prev.hsvHists || null),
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
            mnv3Emb: hasMnv3 ? mnv3List[0] : null,
            mnv3Embs: hasMnv3 ? mnv3List : null,
            aiEmb: hasAi ? aiList[0] : null,
            aiEmbs: hasAi ? aiList : null,
            hsvHists: hasHsv ? hsvList : null,
            visSigs: visList.length ? visList : null
          });
        } else if (hasMnv3 || hasAi || hasHsv) {
          keepIds.add(p.id);
          const existingReq = store.get(p.id);
          existingReq.onsuccess = () => {
            const prev = existingReq.result || {};
            store.put({
              id: p.id,
              photo: prev.photo || "",
              mnv3Emb: hasMnv3 ? mnv3List[0] : (prev.mnv3Emb || null),
              mnv3Embs: hasMnv3 ? mnv3List : (prev.mnv3Embs || null),
              aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
              aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
              hsvHists: hasHsv ? hsvList : (prev.hsvHists || null),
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
      const mnv3List = getProductMnv3Embeddings(p);
      const aiList = getProductAiEmbeddings(p);
      const hsvList = getProductHsvHists(p);
      const visList = getProductVisSigs(p);
      const hasMnv3 = mnv3List.length > 0;
      const hasAi = aiList.length > 0;
      const hasHsv = hsvList.length > 0;
      if (isIdbRef) {
        if (hasMnv3 || hasAi || hasHsv || visList.length) {
          const existingReq = store.get(p.id);
          existingReq.onsuccess = () => {
            const prev = existingReq.result || {};
            store.put({
              id: p.id,
              photo: prev.photo || "",
              mnv3Emb: hasMnv3 ? mnv3List[0] : (prev.mnv3Emb || null),
              mnv3Embs: hasMnv3 ? mnv3List : (prev.mnv3Embs || null),
              aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
              aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
              hsvHists: hasHsv ? hsvList : (prev.hsvHists || null),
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
          mnv3Emb: hasMnv3 ? mnv3List[0] : null,
          mnv3Embs: hasMnv3 ? mnv3List : null,
          aiEmb: hasAi ? aiList[0] : null,
          aiEmbs: hasAi ? aiList : null,
          hsvHists: hasHsv ? hsvList : null,
          visSigs: visList.length ? visList : null
        });
      } else if (hasMnv3 || hasAi || hasHsv) {
        const existingReq = store.get(p.id);
        existingReq.onsuccess = () => {
          const prev = existingReq.result || {};
          store.put({
            id: p.id,
            photo: prev.photo || "",
            mnv3Emb: hasMnv3 ? mnv3List[0] : (prev.mnv3Emb || null),
            mnv3Embs: hasMnv3 ? mnv3List : (prev.mnv3Embs || null),
            aiEmb: hasAi ? aiList[0] : (prev.aiEmb || null),
            aiEmbs: hasAi ? aiList : (prev.aiEmbs || null),
            hsvHists: hasHsv ? hsvList : (prev.hsvHists || null),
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

export function trackLruPhotoInRam(prodId) {
  if (!prodId) return;
  const idx = idbPhotoLruOrder.indexOf(prodId);
  if (idx !== -1) idbPhotoLruOrder.splice(idx, 1);
  idbPhotoLruOrder.push(prodId);
  while (idbPhotoLruOrder.length > IDB_RAM_PHOTO_LIMIT) {
    const evictId = idbPhotoLruOrder.shift();
    if (!evictId || evictId === S.editingProdId || evictId === S.activeQuickItemId) continue;
    const inCart = (S.cart || []).some(c => c && c.id === evictId);
    if (inCart) continue;
    const prod = (getShop().products || []).find(x => x.id === evictId);
    if (prod && typeof prod.photo === "string" && prod.photo.startsWith("data:image")) {
      prod.photo = "idb:" + prod.id;
    }
  }
}

export async function idbGetMediaRecord(prodId) {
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

export async function ensureProductMediaLoaded(prodId) {
  if (!prodId) return null;
  const shop = getShop();
  const p = (shop.products || []).find(x => x.id === prodId);
  if (!p) return null;
  const hasPhotoInRam = !!(p.photo && !p.photo.startsWith("idb:"));
  const hasEmbsInRam = getProductMnv3Embeddings(p).length > 0 || getProductAiEmbeddings(p).length > 0;
  if (hasPhotoInRam && (hasEmbsInRam || p._idbChecked)) {
    trackLruPhotoInRam(prodId);
    return p.photo;
  }
  if (idbInflightLoads.has(prodId)) return idbInflightLoads.get(prodId);

  const prom = (async () => {
    const rec = await idbGetMediaRecord(prodId);
    p._idbChecked = true;
    if (!rec) return hasPhotoInRam ? p.photo : "";
    if (rec.photo && !hasPhotoInRam) {
      p.photo = rec.photo;
      trackLruPhotoInRam(prodId);
    }
    if (Array.isArray(rec.mnv3Embs) && rec.mnv3Embs.length && !getProductMnv3Embeddings(p).length) {
      const validV3 = rec.mnv3Embs.filter(v => Array.isArray(v) && v.length >= 512);
      if (validV3.length) {
        p.mnv3Embs = validV3;
        p.mnv3Emb = validV3[0];
      }
    } else if (Array.isArray(rec.mnv3Emb) && rec.mnv3Emb.length >= 512 && !getProductMnv3Embeddings(p).length) {
      p.mnv3Emb = rec.mnv3Emb;
      p.mnv3Embs = [rec.mnv3Emb];
    }
    if (Array.isArray(rec.aiEmbs) && rec.aiEmbs.length && !getProductAiEmbeddings(p).length) {
      const validAi = rec.aiEmbs.filter(v => Array.isArray(v) && v.length >= 512);
      if (validAi.length) {
        p.aiEmbs = validAi;
        p.aiEmb = validAi[0];
      }
    } else if (Array.isArray(rec.aiEmb) && rec.aiEmb.length >= 512 && !getProductAiEmbeddings(p).length) {
      p.aiEmb = rec.aiEmb;
      p.aiEmbs = [rec.aiEmb];
    }
    if (Array.isArray(rec.hsvHists) && rec.hsvHists.length && !getProductHsvHists(p).length) {
      p.hsvHists = rec.hsvHists;
      p.hsvHist = rec.hsvHists[0];
    }
    if (Array.isArray(rec.visSigs) && rec.visSigs.length && (!Array.isArray(p.visSigs) || !p.visSigs.length)) {
      p.visSigs = rec.visSigs;
      if (!p.visSig) p.visSig = rec.visSigs[0];
    }
    return p.photo || rec.photo || "";
  })().finally(() => {
    idbInflightLoads.delete(prodId);
  });

  idbInflightLoads.set(prodId, prom);
  return prom;
}

export function hydrateLazyPhotoSlot(slotEl) {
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

export function observeLazyIdbImages(containerEl = document) {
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
export async function hydrateMediaFromIdb() {
  const idb = await openMediaVaultDb();
  if (!idb) {
    mediaHydrationDone = true;
    return;
  }
  try {
    const shop = getShop();
    const prods = Array.isArray(shop.products) ? shop.products : [];
    const targetIds = new Set();

    (S.cart || []).forEach(c => {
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

      (S.cart || []).forEach(c => {
        if (c && c.id && (!c.photo || String(c.photo).startsWith("idb:"))) {
          const p = prods.find(x => x.id === c.id);
          if (p && p.photo && !p.photo.startsWith("idb:")) c.photo = p.photo;
        }
      });

      if (hydrated) {
        if (S.activeViewName === "shop") renderMyShopCatalog();
        else if (S.activeViewName === "billing") renderBilling();
      }
    }
  } catch (e) {
  } finally {
    mediaHydrationDone = true;
  }
}

/* ==================== 3. 8 MULTI-BUSINESS PRESETS (WITH isDemo FLAG) & SINGLE-STORE MODEL ==================== */
export const BUSINESS_CATEGORY_PRESETS = {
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

export function isDemoSampleProduct(prod) {
  if (!prod) return false;
  return prod.isDemo === true || ALL_PRESET_DEMO_IDS.has(prod.id);
}

export const DEFAULT_SINGLE_STATE = {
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
    planCycle: "MONTHLY",
    planPaidAmount: 0,
    daysLeft: 14,
    planExpiresAt: "",
    createdAt: "",
    lastLoginAt: "",
    suspended: false,
    onHold: false,
    holdReason: "",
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
    aiVisionEngine: "MNV3_LARGE",
    cloudVisionEnabled: true,
    cloudVoiceMode: "OFF",
    beepVolume: "MEDIUM",
    usesSubcollections: false,
    subscriptionActive: true,
    subscriptionVerifiedAt: "",
    auditLog: [],
    todos: [],
    products: [],
    customers: [],
    suppliers: []
  }
};

export function loadAndMigrateState() {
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
  if (!["MNV3_LARGE", "MOBILENET_LITE"].includes(merged.aiVisionEngine)) merged.aiVisionEngine = "MNV3_LARGE";
  if (merged.cloudVisionEnabled === undefined) merged.cloudVisionEnabled = true;
  if (!["OFF", "AUTO", "GROQ", "SARVAM"].includes(merged.cloudVoiceMode)) merged.cloudVoiceMode = "OFF";
  if (!["LOW", "MEDIUM", "HIGH"].includes(merged.beepVolume)) merged.beepVolume = localStorage.getItem("dukaanBeepVolume") || "MEDIUM";
  if (!["LOW", "MEDIUM", "HIGH"].includes(merged.beepVolume)) merged.beepVolume = "MEDIUM";
  if (!Array.isArray(merged.auditLog)) merged.auditLog = [];
  if (!Array.isArray(merged.todos)) merged.todos = [];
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

S.appState = loadAndMigrateState();
export const getShop = () => S.appState.shop;

S.cart = [];
S.cartDiscount = 0;
S.cartBuyerGstin = "";
S.cartBuyerName = "";
S.cartBuyerAddress = "";
S.cartBuyerPhone = "";
S.cartBuyerState = "";
S.cartChargeValues = {};
S.draftChargeValues = {};
S.draftBargainDiscount = 0;
S.isLoyaltyRedeemed = false;
S.isLoyaltyDrawerOpen = false;
S.activeLoyaltyPhone = "";
let billStockWarnTimer = null;

const CART_DRAFT_STORAGE_KEY = "dukaanCartDraft_v43";

export function saveCartDraft() {
  try {
    if (!S.cart || S.cart.length === 0) {
      localStorage.removeItem(CART_DRAFT_STORAGE_KEY);
      return;
    }
    const payload = {
      shopPhone: S.OWNER_PHONE || "",
      savedAt: Date.now(),
      cart: S.cart,
      cartDiscount: Number(S.cartDiscount) || 0,
      cartChargeValues: S.cartChargeValues || {},
      activeLoyaltyPhone: S.activeLoyaltyPhone || "",
      isLoyaltyRedeemed: !!S.isLoyaltyRedeemed
    };
    localStorage.setItem(CART_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

export function clearCartDraft() {
  try { localStorage.removeItem(CART_DRAFT_STORAGE_KEY); } catch (e) {}
}

export function restoreCartDraft() {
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
    if (S.OWNER_PHONE && data.shopPhone && data.shopPhone !== S.OWNER_PHONE) return;
    S.cart = data.cart;
    S.cartDiscount = Number(data.cartDiscount) || 0;
    S.cartChargeValues = (data.cartChargeValues && typeof data.cartChargeValues === "object") ? data.cartChargeValues : {};
    S.activeLoyaltyPhone = data.activeLoyaltyPhone || "";
    S.isLoyaltyRedeemed = !!data.isLoyaltyRedeemed;
    const loyInp = document.getElementById("billingLoyaltyPhone");
    if (loyInp && S.activeLoyaltyPhone) loyInp.value = S.activeLoyaltyPhone;
  } catch (e) {}
}

export function hideLooseWeightQuickBar() {
  const bar = document.getElementById("looseWeightQuickBar");
  if (bar) bar.style.display = "none";
  S.selectedLooseQuickProd = null;
}

export function showBillStockWarning(prodName, stockLeft, unit) {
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
S.newlyAddedUid = null;
S.activeViewName = "shop";
S.lowStockOnlyFilter = false;

S.unifiedCustomerFilter = "ALL";
S.selectedLooseQuickProd = null;
S.calcStr = "";
S.calcMultiplier = null;
S.calcDirectCheckout = false;
S.activeJamaCustId = null;
S.activeSuppId = null;
S.selectedVaadaOffsetDays = 1;
S.lastCreatedBill = null;
S.receiptShareStatusTimer = null;
S.isGeneratingBillImage = false;
S.samplePreviewActiveMode = "UDHAAR";
S.samplePreviewLastBlob = null;
S.samplePreviewObjectUrl = "";
S.undoTimeout = null;
S.cashToastTimeout = null;
S.pinBuffer = "";
S.selectedOnboardCategory = "KIRANA";

export function applyCategoryThemeAttribute() {
  document.body.setAttribute("data-category", getShop().category || "KIRANA");
}

export function buildLightweightStorageCopy() {
  const copy = JSON.parse(JSON.stringify(S.appState));
  if ("indexedDB" in window && copy && copy.shop && Array.isArray(copy.shop.products)) {
    copy.shop.products.forEach(p => {
      if (p.photo && typeof p.photo === "string" && p.photo.startsWith("data:image")) {
        p.photo = "idb:" + p.id;
      }
      if (Array.isArray(p.mnv3Emb) && p.mnv3Emb.length > 0) {
        p.mnv3Emb = null;
      }
      if (Array.isArray(p.mnv3Embs) && p.mnv3Embs.length > 0) {
        p.mnv3Embs = null;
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
      if (Array.isArray(p.hsvHists) && p.hsvHists.length > 1) {
        p.hsvHists = null;
      }
      delete p._idbChecked;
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

export function markProductCloudDirty(prodId) {
  if (!prodId) return;
  deletedSubcollProdIds.delete(prodId);
  dirtySubcollProdIds.add(prodId);
}
export function markProductCloudDeleted(prodId) {
  if (!prodId) return;
  dirtySubcollProdIds.delete(prodId);
  deletedSubcollProdIds.add(prodId);
}
export function markCustomerCloudDirty(custId) {
  if (!custId) return;
  deletedSubcollCustIds.delete(custId);
  dirtySubcollCustIds.add(custId);
}
export function markCustomerCloudDeleted(custId) {
  if (!custId) return;
  dirtySubcollCustIds.delete(custId);
  deletedSubcollCustIds.add(custId);
}

export function sanitizeProductForSubcoll(p) {
  const c = { ...p };
  if (c.photo && typeof c.photo === "string" && c.photo.startsWith("data:image")) c.photo = "idb:" + c.id;
  c.mnv3Emb = null;
  c.mnv3Embs = null;
  c.aiEmb = null;
  c.aiEmbs = null;
  c.visSigs = null;
  c.hsvHists = null;
  delete c._idbChecked;
  return c;
}

export function sanitizeCustomerForSubcoll(c) {
  const copy = { ...c };
  if (copy.photo && typeof copy.photo === "string" && copy.photo.startsWith("data:image")) copy.photo = "";
  if (Array.isArray(copy.ledger) && copy.ledger.length > 60) copy.ledger = copy.ledger.slice(0, 60);
  return copy;
}

export async function commitBatchedOps(ops) {
  if (!S.db || !ops.length) return;
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = S.db.batch();
    const slice = ops.slice(i, i + CHUNK);
    slice.forEach(op => {
      if (op.type === "delete") batch.delete(op.ref);
      else batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }
}

export async function syncLargeStoreSubcollections(uid, shop) {
  if (!S.db || !uid || !shop) return;
  const storeRef = S.db.collection("stores").doc(uid);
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

export async function loadLargeStoreSubcollections(uid, stateObj) {
  if (!S.db || !uid || !stateObj || !stateObj.shop) return stateObj;
  const shop = stateObj.shop;
  if (!shop.usesSubcollections) return stateObj;
  try {
    const storeRef = S.db.collection("stores").doc(uid);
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
export function recordStoreAuditLog(action, details = {}) {
  const shop = getShop();
  if (!Array.isArray(shop.auditLog)) shop.auditLog = [];
  const entry = {
    id: "aud_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    action: String(action || "EVENT").slice(0, 40),
    actor: S.isStaffMode ? "STAFF" : "OWNER",
    deviceId: S.DEVICE_ID || "",
    atIso: new Date().toISOString(),
    date: getTodayKey(),
    ...details
  };
  shop.auditLog.unshift(entry);
  if (shop.auditLog.length > 200) shop.auditLog = shop.auditLog.slice(0, 200);

  if (S.db && isOwnerFirebaseAuthed() && navigator.onLine) {
    try {
      S.db.collection("stores").doc(S.auth.currentUser.uid)
        .collection("audit_logs").add({
          ...entry,
          at: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
    } catch (e) {}
  }
}

// Server-Side Trial & Paid Subscription Guard (reads authoritative stores/{uid}/meta/subscription)
let subscriptionSyncInFlight = false;
export async function syncSubscriptionFromServer(force = false) {
  if (subscriptionSyncInFlight || S.isStaffMode) return null;
  if (!navigator.onLine || !isOwnerFirebaseAuthed()) return null;
  const shop = getShop();
  if (!shop || !shop.isRegistered) return null;
  if (!force && shop.subscriptionVerifiedAt === getTodayKey()) return null;

  subscriptionSyncInFlight = true;
  try {
    let sub = null;
    if (S.cloudFn) {
      try {
        const fn = S.cloudFn.httpsCallable("syncStoreSubscription");
        const res = await fn({});
        if (res && res.data && res.data.ok) sub = res.data;
      } catch (e) {}
    }
    if (!sub && S.db) {
      try {
        const snap = await S.db.collection("stores").doc(S.auth.currentUser.uid)
          .collection("meta").doc("subscription").get();
        if (snap.exists) {
          const d = snap.data() || {};
          const todayMs = new Date(getTodayKey() + "T00:00:00").getTime();
          const expMs = new Date(String(d.expiresAt || getTodayKey()) + "T00:00:00").getTime();
          const daysLeft = Math.max(0, Math.ceil((expMs - todayMs) / 86400000));
          const isHold = !!(d.onHold || d.suspended || d.status === "halted" || d.status === "hold");
          const active = daysLeft > 0 && d.status !== "cancelled" && !isHold;
          sub = {
            planTier: d.planTier || "TRIAL",
            planName: isHold ? "Account on hold" : (active ? (d.planName || "Free trial active") : "Plan expired"),
            planCycle: d.planCycle || "MONTHLY",
            planPaidAmount: Number(d.planPaidAmount) || 0,
            maxStaffAllowed: active ? (Number(d.maxStaffAllowed) || 1) : 0,
            expiresAt: String(d.expiresAt || getTodayKey()),
            daysLeft,
            active,
            suspended: isHold,
            onHold: isHold,
            holdReason: String(d.holdReason || "")
          };
        }
      } catch (e) {}
    }

    if (sub) {
      shop.planTier = sub.planTier || "TRIAL";
      shop.planName = sub.planName || (sub.active ? "Free trial active" : "Plan expired");
      if (sub.planCycle) shop.planCycle = sub.planCycle;
      if (sub.planPaidAmount !== undefined) shop.planPaidAmount = Number(sub.planPaidAmount) || 0;
      shop.maxStaffAllowed = Number(sub.maxStaffAllowed) || 0;
      shop.planExpiresAt = sub.expiresAt || shop.planExpiresAt;
      shop.daysLeft = Number(sub.daysLeft) || 0;
      shop.subscriptionActive = !!sub.active;
      shop.suspended = !!(sub.suspended || sub.onHold);
      shop.onHold = !!(sub.onHold || sub.suspended);
      shop.holdReason = String(sub.holdReason || "");
      shop.subscriptionVerifiedAt = getTodayKey();
      saveState();
      syncAccountSuspendedOverlay();
      if (document.getElementById("profileModal")?.classList.contains("open")) {
        renderProfileModal();
      }
    }
    return sub;
  } finally {
    subscriptionSyncInFlight = false;
  }
}

export function getActivePlatformConfig() {
  return S.platformConfig || DEFAULT_PLATFORM_CONFIG;
}

export function getPlatformPlanRate(tier, cycle = "MONTHLY") {
  const cfg = getActivePlatformConfig();
  const p = (cfg.plans && cfg.plans[tier]) || DEFAULT_PLATFORM_CONFIG.plans[tier];
  if (!p) return 0;
  if (cycle === "YEARLY") return Number(p.yearly) || 0;
  if (cycle === "QUARTERLY") return Number(p.quarterly) || 0;
  return Number(p.monthly) || 0;
}

export function getPlatformPlanStaffLimit(tier) {
  const cfg = getActivePlatformConfig();
  const p = (cfg.plans && cfg.plans[tier]) || DEFAULT_PLATFORM_CONFIG.plans[tier];
  return p ? (Number(p.staffLimit) || 1) : 1;
}

export function computeProRataPlanUpgrade(shop, targetTier, targetCycle = "MONTHLY") {
  const CYCLE_DAYS = { MONTHLY: 30, QUARTERLY: 90, YEARLY: 365 };
  const tDays = CYCLE_DAYS[targetCycle] || 30;
  const grossPrice = getPlatformPlanRate(targetTier, targetCycle);
  const todayStr = getTodayKey();
  const todayMs = new Date(todayStr + "T00:00:00").getTime();
  let remDays = Number(shop.daysLeft) || 0;
  if (shop.planExpiresAt) {
    const expMs = new Date(String(shop.planExpiresAt).slice(0, 10) + "T00:00:00").getTime();
    if (!isNaN(expMs)) remDays = Math.max(0, Math.ceil((expMs - todayMs) / 86400000));
  }
  const curTier = shop.planTier || "TRIAL";
  const curCycle = shop.planCycle || "MONTHLY";
  const curCycleDays = CYCLE_DAYS[curCycle] || 30;
  const isPaidActive = curTier !== "TRIAL" && remDays > 0 && !shop.suspended;

  const fmtFuture = (daysAdd) => {
    const d = new Date(todayStr + "T00:00:00");
    d.setDate(d.getDate() + daysAdd);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  if (isPaidActive && curTier === targetTier) {
    const newTotalDays = remDays + tDays;
    return {
      mode: "RENEW",
      grossPrice,
      unusedCredit: 0,
      netPayable: grossPrice,
      remainingDays: remDays,
      cycleDays: tDays,
      newTotalDays,
      newExpiresAt: fmtFuture(newTotalDays),
      explanation: `Renewal extends your active ${curTier} plan by +${tDays} days (${newTotalDays}d total).`
    };
  }

  if (isPaidActive && curTier !== targetTier) {
    const curPaidAmt = Number(shop.planPaidAmount) > 0
      ? Number(shop.planPaidAmount)
      : getPlatformPlanRate(curTier, curCycle);
    const effectiveRem = Math.min(remDays, curCycleDays);
    const unusedCredit = Math.round((curPaidAmt / Math.max(1, curCycleDays)) * effectiveRem);
    if (grossPrice > unusedCredit) {
      const netPayable = Math.max(0, Math.round(grossPrice - unusedCredit));
      return {
        mode: "SWITCH_UPGRADE",
        grossPrice,
        unusedCredit,
        netPayable,
        remainingDays: remDays,
        curCycleDays,
        cycleDays: tDays,
        newTotalDays: tDays,
        newExpiresAt: fmtFuture(tDays),
        explanation: `Pro-rata credit ₹${unusedCredit} (${effectiveRem}/${curCycleDays} days left on ${curTier}) minus kiya gaya — sirf baki ₹${netPayable} pay karna hai.`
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
        cycleDays: tDays,
        newTotalDays: convertedDays,
        newExpiresAt: fmtFuture(convertedDays),
        explanation: `Aapke existing ${curTier} plan ka ₹${unusedCredit} credit naye plan ko poora cover karta hai (${convertedDays} days).`
      };
    }
  }

  return {
    mode: "NEW_PAID",
    grossPrice,
    unusedCredit: 0,
    netPayable: grossPrice,
    remainingDays: remDays,
    cycleDays: tDays,
    newTotalDays: tDays,
    newExpiresAt: fmtFuture(tDays),
    explanation: `Full ${tDays}-day ${targetTier} subscription starting on approval.`
  };
}

export function syncAccountSuspendedOverlay() {
  const ov = document.getElementById("accountSuspendedOverlay");
  if (!ov) return;
  const shop = getShop();
  const isHeld = !!(shop && shop.isRegistered && (shop.onHold || shop.suspended) && !S.isStaffMode);
  ov.style.display = isHeld ? "flex" : "none";
  if (isHeld) {
    const rPill = document.getElementById("accountHoldReasonPill");
    if (rPill) {
      const reason = String(shop.holdReason || "").trim();
      rPill.textContent = reason ? `Reason: ${reason}` : "";
      rPill.style.display = reason ? "block" : "none";
    }
  }
}

export function contactSupportForSuspended() {
  const cfg = getActivePlatformConfig();
  const ph = String((cfg.payment && cfg.payment.supportPhone) || "").replace(/\D/g, "").slice(-10);
  const shop = getShop();
  const msg = `Namaste DukaanSathi Support, mera store "${shop.name || ""}" (${S.OWNER_PHONE || ""}) On Hold show ho raha hai. Please help resume.`;
  safeOpenExternal(`https://wa.me/${ph.length === 10 ? "91" + ph : ""}?text=${encodeURIComponent(msg)}`);
}

// v105 Zero-Trace Remote Device Self-Wipe when Super Admin permanently deletes a store ID
let accountPurgeInFlight = false;
export async function executeDeviceFullWipe(uid = "") {
  if (accountPurgeInFlight) return;
  accountPurgeInFlight = true;
  try {
    // 1. Delete anonymous purge tombstone itself so literally zero doc remains in Firestore
    if (S.db && uid) {
      await S.db.collection("deleted_accounts").doc(uid).delete().catch(() => {});
    }
    // 2. Try deleting Firebase Auth user record if session is recent; otherwise sign out completely
    if (S.auth && S.auth.currentUser) {
      try {
        await S.auth.currentUser.delete();
      } catch (e) {
        try { await S.auth.signOut(); } catch (e2) {}
      }
    }
  } catch (e) {}

  // 3. Wipe ALL localStorage & sessionStorage (zero store name, phone, address, bills, customers, cache)
  try { localStorage.clear(); } catch (e) {}
  try { sessionStorage.clear(); } catch (e) {}

  // 4. Delete entire IndexedDB Media Vault (all product photos & local binary assets)
  try {
    if ("indexedDB" in window) {
      await new Promise((resolve) => {
        const delReq = indexedDB.deleteDatabase("DukaanSathiMediaDB");
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
        delReq.onblocked = () => resolve();
        setTimeout(resolve, 900);
      });
    }
  } catch (e) {}

  // 5. Hard reload cleanly to blank Sign-Up screen
  try {
    window.location.replace(window.location.pathname || "./");
  } catch (e) {
    window.location.reload();
  }
}

export async function checkAccountPurgedAndWipe() {
  if (accountPurgeInFlight || !S.db || !navigator.onLine || S.isStaffMode || !isOwnerFirebaseAuthed()) return false;
  const uid = S.auth.currentUser.uid;
  if (!uid) return false;
  try {
    const snap = await S.db.collection("deleted_accounts").doc(uid).get();
    if (snap.exists && snap.data() && snap.data().purged === true) {
      await executeDeviceFullWipe(uid);
      return true;
    }
  } catch (e) {}
  return false;
}

export function renderAppAnnouncementBanner() {
  const box = document.getElementById("appAnnouncementBanner");
  if (!box) return;
  const ann = (S.platformConfig && S.platformConfig.announcement) || null;
  if (!ann || !ann.enabled || (!ann.title && !ann.message)) {
    box.style.display = "none";
    return;
  }
  const dismissedId = localStorage.getItem("dukaanDismissedAnnId") || "";
  if (ann.id && dismissedId === ann.id) {
    box.style.display = "none";
    return;
  }
  const tone = ["info", "offer", "warn"].includes(ann.tone) ? ann.tone : "info";
  box.className = `v104-ann-banner is-${tone}`;
  const titleEl = document.getElementById("appAnnTitle");
  const msgEl = document.getElementById("appAnnMsg");
  const ctaBtn = document.getElementById("appAnnCtaBtn");
  if (titleEl) {
    titleEl.textContent = ann.title || "";
    titleEl.style.display = ann.title ? "block" : "none";
  }
  if (msgEl) msgEl.textContent = ann.message || "";
  if (ctaBtn) {
    if (ann.ctaLabel) {
      ctaBtn.textContent = ann.ctaLabel;
      ctaBtn.style.display = "inline-flex";
    } else {
      ctaBtn.style.display = "none";
    }
  }
  box.style.display = "flex";
}

export function dismissAppAnnouncement() {
  const ann = S.platformConfig && S.platformConfig.announcement;
  if (ann && ann.id) {
    try { localStorage.setItem("dukaanDismissedAnnId", ann.id); } catch (e) {}
  }
  const box = document.getElementById("appAnnouncementBanner");
  if (box) box.style.display = "none";
}

export function onAppAnnouncementCtaClick() {
  const ann = S.platformConfig && S.platformConfig.announcement;
  if (!ann || !ann.ctaUrl) {
    if (typeof window.openProfileModal === "function") window.openProfileModal("PLAN");
    return;
  }
  const url = String(ann.ctaUrl).trim();
  if (url === "#plans" || url === "#plan") {
    if (typeof window.openProfileModal === "function") window.openProfileModal("PLAN");
    return;
  }
  if (/^https?:\/\//i.test(url)) {
    safeOpenExternal(url);
  }
}

let platformConfigLoaded = false;
export async function fetchPlatformConfig(force = false) {
  // Hydrate cached platform config instantly for offline / fast boot
  try {
    const cached = localStorage.getItem("dukaanPlatformConfigCache");
    if (cached && !platformConfigLoaded) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.plans) {
        S.platformConfig = {
          plans: { ...DEFAULT_PLATFORM_CONFIG.plans, ...(parsed.plans || {}) },
          payment: { ...DEFAULT_PLATFORM_CONFIG.payment, ...(parsed.payment || {}) },
          announcement: { ...DEFAULT_PLATFORM_CONFIG.announcement, ...(parsed.announcement || {}) }
        };
      }
    }
  } catch (e) {}
  renderAppAnnouncementBanner();

  if (!S.db || !navigator.onLine || (platformConfigLoaded && !force)) return S.platformConfig;
  try {
    const snap = await S.db.collection("app_config").doc("platform").get();
    if (snap.exists) {
      const d = snap.data() || {};
      S.platformConfig = {
        plans: { ...DEFAULT_PLATFORM_CONFIG.plans, ...(d.plans || {}) },
        payment: { ...DEFAULT_PLATFORM_CONFIG.payment, ...(d.payment || {}) },
        announcement: { ...DEFAULT_PLATFORM_CONFIG.announcement, ...(d.announcement || {}) }
      };
      try { localStorage.setItem("dukaanPlatformConfigCache", JSON.stringify(S.platformConfig)); } catch (e) {}
    }
    platformConfigLoaded = true;
    renderAppAnnouncementBanner();
    if (document.getElementById("profileModal")?.classList.contains("open")) {
      renderProfileModal();
    }
  } catch (e) {}
  return S.platformConfig;
}

export async function syncAdminStoreSummary(explicitEvent = "") {
  if (!S.db || !navigator.onLine || S.isStaffMode || !isOwnerFirebaseAuthed()) return;
  const shop = getShop();
  if (!shop || !shop.isRegistered) return;
  try {
    const uid = S.auth.currentUser.uid;
    const today = getTodayKey();
    if (!shop.createdAt) shop.createdAt = today;
    const payload = {
      ownerUid: uid,
      ownerPhone: S.OWNER_PHONE || "",
      storeCode: encodeStoreCode(S.OWNER_PHONE || ""),
      shopName: shop.name || "My Store",
      city: shop.city || "",
      category: shop.category || "KIRANA",
      planTier: shop.planTier || "TRIAL",
      planName: shop.planName || "Free trial active",
      planCycle: shop.planCycle || "MONTHLY",
      planPaidAmount: Number(shop.planPaidAmount) || 0,
      planExpiresAt: shop.planExpiresAt || "",
      subscriptionActive: shop.subscriptionActive !== false,
      maxStaffAllowed: Number(shop.maxStaffAllowed) || 1,
      activeStaffCount: Array.isArray(shop.activeStaffDevices) ? shop.activeStaffDevices.length : 0,
      productsCount: Array.isArray(shop.products) ? shop.products.length : 0,
      customersCount: Array.isArray(shop.customers) ? shop.customers.length : 0,
      billsTodayCount: Array.isArray(shop.billsToday) ? shop.billsToday.length : 0,
      salesToday: Math.round(Number(shop.salesToday) || 0),
      gstEnabled: !!shop.gstEnabled,
      onlineOrdersEnabled: !!shop.onlineOrdersEnabled,
      createdAt: shop.createdAt || today,
      lastActiveDate: today,
      lastActiveAt: new Date().toISOString(),
      appVersion: "v112",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (explicitEvent === "LOGIN" || shop.lastLoginAt) {
      payload.lastLoginAt = shop.lastLoginAt || new Date().toISOString();
    }
    await S.db.collection("admin_stores").doc(uid).set(payload, { merge: true });
  } catch (e) {}
}

export function buildCloudLightweightCopy() {
  const copy = JSON.parse(JSON.stringify(S.appState));
  if (copy && copy.shop) {
    const prodLen = Array.isArray(copy.shop.products) ? copy.shop.products.length : 0;
    const custLen = Array.isArray(copy.shop.customers) ? copy.shop.customers.length : 0;
    if (prodLen > SUBCOLL_THRESHOLD || custLen > SUBCOLL_THRESHOLD || copy.shop.usesSubcollections) {
      if (!S.appState.shop.usesSubcollections) {
        S.appState.shop.usesSubcollections = true;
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
        if (Array.isArray(p.mnv3Emb) && p.mnv3Emb.length > 0) p.mnv3Emb = null;
        if (Array.isArray(p.mnv3Embs) && p.mnv3Embs.length > 0) p.mnv3Embs = null;
        if (Array.isArray(p.aiEmb) && p.aiEmb.length > 0) p.aiEmb = null;
        if (Array.isArray(p.aiEmbs) && p.aiEmbs.length > 0) p.aiEmbs = null;
        if (Array.isArray(p.visSigs) && p.visSigs.length > 0) p.visSigs = null;
        if (Array.isArray(p.hsvHists) && p.hsvHists.length > 0) p.hsvHists = null;
        delete p._idbChecked;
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

export function saveState() {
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
  if (!S.db) { setSyncDot(""); return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncToCloud(); }, 1000);
}

export function buildPublicCatalogDoc(shop, ownerUid, storeCode) {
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
    whatsappPhone: isOpen ? S.OWNER_PHONE : "",
    products: publicProducts,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
}

export function buildStaffWorkspaceDoc(shop, ownerUid, storeCode) {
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
    aiVisionEngine: String(shop.aiVisionEngine || "MNV3_LARGE"),
    cloudVoiceMode: String(shop.cloudVoiceMode || "OFF"),
    customBillCharges: Array.isArray(shop.customBillCharges) ? shop.customBillCharges : [],
    products: staffProducts,
    customers: staffCustomers,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
}

export async function pullPendingStaffBillsAndPublicOrders(uid, storeCode) {
  if (!S.db || !isOwnerFirebaseAuthed() || S.isStaffMode) return false;
  const shop = getShop();
  let changed = false;

  // 1. Pull & merge append-only bills created on Staff devices
  try {
    const snap = await S.db.collection("staff_workspaces").doc(uid).collection("staff_bills").limit(40).get();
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
      const osnap = await S.db.collection("public_orders").doc(storeCode).collection("orders").limit(30).get();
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

export async function syncToCloud() {
  if (!S.db || !navigator.onLine || S.OWNER_PHONE.length < 10) return;
  if (S.isStaffMode) {
    // Staff devices NEVER overwrite Owner's private store doc — staff bills push atomically in finalizeSale()
    setSyncDot(S.auth && S.auth.currentUser ? "ok" : "");
    return;
  }
  if (!isOwnerFirebaseAuthed()) {
    setSyncDot("off");
    return;
  }
  try {
    const uid = S.auth.currentUser.uid;
    if (await checkAccountPurgedAndWipe()) return;
    const liveShop = getShop();
    if (liveShop && (liveShop.onHold || liveShop.suspended)) {
      syncAccountSuspendedOverlay();
      return;
    }
    S.OWNER_UID = uid;
    localStorage.setItem("dukaanOwnerUid", uid);

    const clean = buildCloudLightweightCopy();
    const shop = clean.shop;
    const storeCode = encodeStoreCode(S.OWNER_PHONE);
    const today = getTodayKey();
    const fp = `${uid}|${shop.rev || 0}|${shop.name}|${shop.salesToday}|${shop.products.length}|${shop.customers.length}|${shop.onlineOrdersEnabled}|${shop.staffCodeDate}|${shop.staffCode}`;
    if (fp === S.lastSyncFingerprint) {
      setSyncDot("ok");
      return;
    }

    // 1. Private UID-Locked Store Document (strictly owner-only via Firestore Security Rules)
    await S.db.collection("stores").doc(uid).set({
      ownerUid: uid,
      ownerPhone: S.OWNER_PHONE,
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
    if (S.appState.shop && S.appState.shop.usesSubcollections) {
      await syncLargeStoreSubcollections(uid, S.appState.shop);
    }

    // 2. Separate Zero-Leak Public Online Catalog + Minimal Counter Preview
    if (storeCode) {
      await S.db.collection("public_catalogs").doc(storeCode).set(
        buildPublicCatalogDoc(shop, uid, storeCode)
      );
      const safeLogo = (shop.logo && typeof shop.logo === "string" && shop.logo.length <= 32000) ? shop.logo : "";
      await S.db.collection("counter_previews").doc(storeCode).set({
        ownerUid: uid,
        storeCode,
        shopName: String(shop.name || "My Store"),
        logo: safeLogo,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    // 3. Sanitized Staff Workspace (synced whenever today's Staff Code is active)
    if (shop.staffCode && shop.staffCodeDate === today) {
      await S.db.collection("staff_workspaces").doc(uid).set(
        buildStaffWorkspaceDoc(shop, uid, storeCode)
      );
    }

    S.lastSyncFingerprint = fp;
    setSyncDot("ok");

    // 3B. Lightweight Super Admin Telemetry Summary Sync (admin_stores/{uid})
    syncAdminStoreSummary();

    // 4. Merge any queued Staff bills or incoming Online Orders
    await pullPendingStaffBillsAndPublicOrders(uid, storeCode);
  } catch (e) { setSyncDot("off"); }
}

export function exportStoreJsonBackup() {
  const shop = getShop();
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), version: 63, ownerPhone: S.OWNER_PHONE, state: S.appState }, null, 2);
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

export function triggerImportStoreJsonBackup() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can restore a backup.");
    return;
  }
  const inp = document.getElementById("jsonBackupFileInput");
  if (!inp) return;
  inp.value = "";
  inp.click();
}

export function handleImportStoreJsonFile(ev) {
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
          S.OWNER_PHONE = String(parsed.ownerPhone).replace(/\D/g, "");
          localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
        }
        const tempCopy = JSON.parse(JSON.stringify(candidateState));
        tempCopy.shop.isRegistered = true;
        try {
          localStorage.setItem("dukaanSathiState", JSON.stringify({ hideProfit: !!tempCopy.hideProfit, shop: { ...tempCopy.shop, products: [] } }));
        } catch (e) {}
        S.appState = { ...loadAndMigrateState(), hideProfit: !!tempCopy.hideProfit };
        S.appState.shop = { ...S.appState.shop, ...tempCopy.shop, isRegistered: true };
        markAllProductMediaDirty();
        S.cart = [];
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

export async function linkAndRestorePhone() {
  const val = document.getElementById("ownerPhoneInput").value.replace(/\D/g, "");
  if (val.length < 10) { speak("10-digit mobile number daalein."); return; }
  S.OWNER_PHONE = val;
  localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
  renderProfileModal();
  if (!S.db || !S.auth) { speak("Mobile number saved locally."); return; }
  if (!isOwnerFirebaseAuthed()) {
    speak("Please log in with your password to sync with cloud.");
    return;
  }
  try {
    const uid = S.auth.currentUser.uid;
    const snap = await S.db.collection("stores").doc(uid).get();
    if (snap.exists && snap.data().state && (Number(snap.data().rev) || 0) > (Number(getShop().rev) || 0)) {
      const restoredObj = await loadLargeStoreSubcollections(uid, snap.data().state);
      localStorage.setItem("dukaanSathiState", JSON.stringify(restoredObj));
      S.appState = loadAndMigrateState();
      setSyncDot("ok");
      renderAll();
      renderProfileModal();
      speak("Latest store backup restored from cloud.");
    } else {
      S.lastSyncFingerprint = "";
      await syncToCloud();
      speak("Store backup synced securely to cloud.");
    }
  } catch (e) { setSyncDot("off"); }
}

const HINDI_WORD_MAP = {
  "चीनी": "chini", "तेल": "tel", "नमक": "namak", "पारले": "parle", "आटा": "aata",
  "दूध": "doodh", "साबुन": "sabun", "चाय": "chai", "आलू": "aalu", "प्याज": "pyaz",
  "टमाटर": "tamatar", "हींग": "hing", "बोतल": "bottle", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5",
  "पचास": "50", "सौ": "100", "रुपये": "ka"
};
export function normalizeHindiVoice(raw) {
  let t = raw.toLowerCase();
  Object.keys(HINDI_WORD_MAP).forEach(k => { t = t.split(k).join(" " + HINDI_WORD_MAP[k] + " "); });
  return t.replace(/\s+/g, " ").trim();
}

let bannerTimer = null;
export function speak(text) {
  const b = document.getElementById("soundboxBanner");
  document.getElementById("soundboxText").innerText = text;
  b.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove("show"), 2800);
  if (!S.isAudioMuted && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    window.speechSynthesis.speak(u);
  }
}

/* Parent-Child Drawer Stack + Conflict-Free Open/Close + Escape Recovery */
export function syncMotionBackdropState() {
  const anyOpen = document.querySelector(".modal-backdrop.open:not(.spotlight-backdrop)");
  const guard = document.getElementById("motionBackdropGuard");
  if (guard) guard.classList.toggle("active", !!anyOpen);
}

export function openModal(id) {
  playUiTick();
  const currentOpen = document.querySelector(".modal-backdrop.open:not(.spotlight-backdrop)");
  if (currentOpen && currentOpen.id !== id) {
    if (currentOpen.id === "profileModal" && (id === "planDetailsModal" || id === "featureInfoModal" || id === "editStoreProfileModal" || id === "appConfirmModal" || id === "sampleBillPreviewModal")) {
      if (!S.parentModalStack.includes("profileModal")) S.parentModalStack.push("profileModal");
    }
    if (currentOpen.id === "shopItemQuickModal" && id === "appConfirmModal") {
      if (!S.parentModalStack.includes("shopItemQuickModal")) S.parentModalStack.push("shopItemQuickModal");
    }
    if (currentOpen.id === "fullBillDrawerModal" && (id === "editCartItemModal" || id === "appConfirmModal")) {
      if (!S.parentModalStack.includes("fullBillDrawerModal")) S.parentModalStack.push("fullBillDrawerModal");
    }
    if (currentOpen.id === "customerMemoryModal" && (id === "addCustomerModal" || id === "jamaModal" || id === "billReceiptModal")) {
      if (!S.parentModalStack.includes("customerMemoryModal")) S.parentModalStack.push("customerMemoryModal");
    }
    if (currentOpen.id === "supplierTxnModal" && id === "addSupplierModal") {
      if (!S.parentModalStack.includes("supplierTxnModal")) S.parentModalStack.push("supplierTxnModal");
    }
    if (currentOpen.id === "productModal" && (id === "shopQrScannerModal" || id === "appConfirmModal")) {
      if (!S.parentModalStack.includes("productModal")) S.parentModalStack.push("productModal");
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

export function closeModal(id) {
  if (id === "calcModal") { stopCalcVoice(false); document.body.classList.remove("calc-spotlight-open"); syncSpotlightScrollLock(); }
  if (id === "productModal") {
    stopProdNameVoice();
    S.activeBarcodeLookupToken++;
    S.tempProdBarcode = "";
    S.parentModalStack = S.parentModalStack.filter(m => m !== "productModal");
    try { sessionStorage.removeItem("dsPendingScanBarcode"); } catch (e) {}
  }
  if (id === "deletePinModal") {
    S.deletePinBuffer = "";
    S.pendingPinActionCallback = null;
    updateDeletePinDots();
  }
  if (id === "shopQrScannerModal") {
    stopHybridScannerEnginesOnly();
  }
  const el = document.getElementById(id);
  // v84: Blur focused input inside closing modal so mobile keyboard dismisses cleanly without trapping 1-finger scroll
  const activeEl = document.activeElement;
  if (activeEl && el && el.contains(activeEl) && typeof activeEl.blur === "function") {
    try { activeEl.blur(); } catch (e) {}
  }
  if (el) el.classList.remove("open");

  if ((id === "shopQrScannerModal" || id === "appConfirmModal") && S.parentModalStack.includes("productModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "productModal");
    const prodMod = document.getElementById("productModal");
    if (prodMod) {
      prodMod.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if (id === "appConfirmModal" && S.parentModalStack.includes("shopItemQuickModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "shopItemQuickModal");
    const qm = document.getElementById("shopItemQuickModal");
    if (qm) {
      qm.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if ((id === "editCartItemModal" || id === "appConfirmModal") && S.parentModalStack.includes("fullBillDrawerModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "fullBillDrawerModal");
    if (S.cart.length > 0) {
      renderFullBillDrawer();
      const fm = document.getElementById("fullBillDrawerModal");
      if (fm) {
        fm.classList.add("open");
        syncMotionBackdropState();
        return;
      }
    }
  }

  if ((id === "addCustomerModal" || id === "jamaModal" || id === "billReceiptModal") && S.parentModalStack.includes("customerMemoryModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "customerMemoryModal");
    if (S.activePassbookCustId && getShop().customers.some(c => c.id === S.activePassbookCustId)) {
      openCustomerMemoryModal(S.activePassbookCustId);
      return;
    }
  }

  if (id === "addSupplierModal" && S.parentModalStack.includes("supplierTxnModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "supplierTxnModal");
    if (S.activeSuppId && (getShop().suppliers || []).some(s => s.id === S.activeSuppId)) {
      openSupplierTxnModal(S.activeSuppId);
      return;
    }
  }

  if ((id === "planDetailsModal" || id === "featureInfoModal" || id === "editStoreProfileModal" || id === "appConfirmModal" || id === "sampleBillPreviewModal") && S.parentModalStack.includes("profileModal")) {
    S.parentModalStack = S.parentModalStack.filter(m => m !== "profileModal");
    const prof = document.getElementById("profileModal");
    if (prof) {
      renderProfileModal();
      prof.classList.add("open");
      syncMotionBackdropState();
      return;
    }
  }

  if (id === "profileModal") {
    S.parentModalStack = [];
  }

  syncMotionBackdropState();

  // v84: Settle Android Visual Viewport after modal + keyboard close so 1-finger scroll & sticky header never stick
  if (!document.querySelector(".modal-backdrop.open:not(.spotlight-backdrop)")) {
    const settleScroll = () => {
      const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      try { window.scrollTo(0, y); } catch (e) {}
    };
    requestAnimationFrame(settleScroll);
    setTimeout(settleScroll, 180);
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const openModals = Array.from(document.querySelectorAll(".modal-backdrop.open:not(.spotlight-backdrop)"));
    if (openModals.length > 0) {
      closeModal(openModals[openModals.length - 1].id);
    }
  }
});

export function renderAll() {
  applyCategoryThemeAttribute();
  applyLiquidThemeUI();
  renderTopHeader();
  renderMyShopCatalog();
  renderBilling();
  renderSalesDataSheet();
  renderUnifiedCustomers();
  renderSuppliersTab();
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
  "quiet-luxury":     { label: "Quiet luxury",     shortName: "Quiet luxury",  sw: ["#F7E6CA", "#E8D59E", "#D9BBB0", "#AD9C8E"], metaHeroLight: "#F7E6CA", metaHeroDark: "#26201C", metaSolar: "#FAF6F0", metaLunar: "#0A0908" },
  "morning-dew":      { label: "Morning dew",      shortName: "Morning dew",   sw: ["#AFEEEE", "#ADEBB3", "#C4C4C4", "#D3D3D3"], metaHeroLight: "#D7F6F5", metaHeroDark: "#132628", metaSolar: "#F3F9F8", metaLunar: "#070C0D" },
  "beachfront-views": { label: "Beachfront views", shortName: "Beachfront",    sw: ["#EDE8D0", "#6E632E", "#DBD1ED", "#ABBEED"], metaHeroLight: "#EDE8D0", metaHeroDark: "#232116", metaSolar: "#F8F6EE", metaLunar: "#0B0B08" },
  "mossy-hollow":     { label: "Mossy hollow",     shortName: "Mossy hollow",  sw: ["#636B2F", "#BAC095", "#D4DE95", "#3D4127"], metaHeroLight: "#E3E8C8", metaHeroDark: "#222516", metaSolar: "#F6F7EE", metaLunar: "#0A0B07" },
  "eucalyptus-grove": { label: "Eucalyptus grove", shortName: "Eucalyptus",    sw: ["#B2AC88", "#898989", "#F2F0EF", "#4B6E48"], metaHeroLight: "#EBE8DE", metaHeroDark: "#1A271B", metaSolar: "#F5F4F2", metaLunar: "#080C09" },
  "ink-wash":         { label: "Ink wash",         shortName: "Ink wash",      sw: ["#4A4A4A", "#CBCBCB", "#FFFFE3", "#6D8196"], metaHeroLight: "#F4F4E6", metaHeroDark: "#1E242C", metaSolar: "#F7F7F0", metaLunar: "#090B0E" },
  "old-photograph":   { label: "Old photograph",   shortName: "Old photo",     sw: ["#FDFBD4", "#D9D7B6", "#878672", "#545333"], metaHeroLight: "#F7F4D1", metaHeroDark: "#242317", metaSolar: "#FAF9EC", metaLunar: "#0B0B08" },
  "golden-taupe":     { label: "Golden taupe",     shortName: "Golden taupe",  sw: ["#D4AF37", "#BDB76B", "#FDFBD4", "#CE8946"], metaHeroLight: "#FAF4CE", metaHeroDark: "#272014", metaSolar: "#FBF9EE", metaLunar: "#0C0A07" },
  "salt-and-pepper":  { label: "Salt and pepper",  shortName: "Salt & pepper", sw: ["#FFFFFF", "#D4D4D4", "#B3B3B3", "#2B2B2B"], metaHeroLight: "#F3F3F3", metaHeroDark: "#212121", metaSolar: "#F5F5F5", metaLunar: "#0A0A0A" },
  "peach-skyline":    { label: "Peach skyline",    shortName: "Peach skyline", sw: ["#FFDBBB", "#BADDFF", "#BAFFF5", "#496580"], metaHeroLight: "#FFEAD6", metaHeroDark: "#1A2633", metaSolar: "#F6F8FB", metaLunar: "#080C10" }
};

const LEGACY_PALETTE_MAP = {
  "obsidian-emerald": "quiet-luxury",
  "midnight-royal": "peach-skyline",
  "charcoal-amber": "mossy-hollow",
  "graphite-teal": "morning-dew",
  "espresso-terracotta": "golden-taupe",
  "ink-crimson": "beachfront-views"
};

function resolvePaletteKey(rawKey) {
  if (COLOR_PALETTES[rawKey]) return rawKey;
  if (LEGACY_PALETTE_MAP[rawKey]) return LEGACY_PALETTE_MAP[rawKey];
  return "quiet-luxury";
}

let activeColorPalette = resolvePaletteKey(localStorage.getItem("dukaanColorPalette") || "quiet-luxury");

export function closeColorPaletteDropdown() {
  const menu = document.getElementById("colorPaletteGrid");
  const trigger = document.getElementById("paletteDropdownTrigger");
  if (menu) menu.classList.remove("is-open");
  if (trigger) {
    trigger.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
  }
}

export function toggleColorPaletteDropdown(ev) {
  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  tapHaptic();
  playUiTick();
  const menu = document.getElementById("colorPaletteGrid");
  const trigger = document.getElementById("paletteDropdownTrigger");
  if (!menu) return;
  const nextOpen = !menu.classList.contains("is-open");
  menu.classList.toggle("is-open", nextOpen);
  if (trigger) {
    trigger.classList.toggle("is-open", nextOpen);
    trigger.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  }
}

document.addEventListener("click", (ev) => {
  const wrap = document.getElementById("colorPaletteDropdownWrap");
  if (wrap && !wrap.contains(ev.target)) {
    closeColorPaletteDropdown();
  }
});

export function applyColorPaletteUI() {
  const key = resolvePaletteKey(activeColorPalette);
  activeColorPalette = key;
  document.body.setAttribute("data-palette", key);
  const info = COLOR_PALETTES[key];

  const isLunar = liquidThemeMode === "lunar";
  const isHeroBleed = (S.activeViewName === "shop" && S.shopSubTab !== "CATALOG" && !S.isStaffMode) || (S.activeViewName === "sales");
  const isCatalogHeaderHero = (S.activeViewName === "shop" && (S.shopSubTab === "CATALOG" || S.isStaffMode));
  const isBillingHero = (S.activeViewName === "billing");
  document.body.classList.toggle("v91-hero-bleed-active", isHeroBleed);
  document.body.classList.toggle("v102-catalog-hero-header", isCatalogHeaderHero);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const heroMeta = isLunar ? info.metaHeroDark : info.metaHeroLight;
    metaTheme.setAttribute("content", (isHeroBleed || isCatalogHeaderHero || isBillingHero) ? heroMeta : (isLunar ? info.metaLunar : info.metaSolar));
  }

  const subLbl = document.getElementById("paletteActiveSubLabel");
  if (subLbl) subLbl.innerText = info.label;

  const shortEl = document.getElementById("paletteActiveShortName");
  if (shortEl) shortEl.innerText = info.shortName;

  const swEl = document.getElementById("paletteActiveSwatch");
  if (swEl && Array.isArray(info.sw) && info.sw.length === 4) {
    swEl.classList.add("is-quad");
    swEl.style.setProperty("--sw-1", info.sw[0]);
    swEl.style.setProperty("--sw-2", info.sw[1]);
    swEl.style.setProperty("--sw-3", info.sw[2]);
    swEl.style.setProperty("--sw-4", info.sw[3]);
  }

  document.querySelectorAll("#colorPaletteGrid .v42-pal-pill").forEach(btn => {
    const isMatch = btn.getAttribute("data-palette-key") === key;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-checked", isMatch ? "true" : "false");
  });
}

export function selectColorPalette(paletteKey) {
  const key = resolvePaletteKey(paletteKey);
  if (!COLOR_PALETTES[key]) return;
  tapHaptic();
  playUiTick();
  activeColorPalette = key;
  try { localStorage.setItem("dukaanColorPalette", key); } catch (e) {}
  if (S.appState && S.appState.shop) {
    S.appState.shop.colorPalette = key;
    saveState();
  }
  applyColorPaletteUI();
  closeColorPaletteDropdown();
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

S.activeAppLang = localStorage.getItem("dukaanAppLang") || "en";
if (!APP_LANGUAGES[S.activeAppLang]) S.activeAppLang = "en";
const i18nLoadedPacks = { en: {} };
let i18nDomBaselineCaptured = false;

export function t(key, fallback = "") {
  if (S.activeAppLang === "en") return fallback || key;
  const pack = i18nLoadedPacks[S.activeAppLang];
  if (pack && typeof pack[key] === "string" && pack[key].trim()) {
    return pack[key];
  }
  return fallback || key;
}

export function captureDefaultEnglishDom() {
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

export function applyTranslationsToDom() {
  captureDefaultEnglishDom();
  document.documentElement.lang = S.activeAppLang;

  const pack = S.activeAppLang === "en" ? null : (i18nLoadedPacks[S.activeAppLang] || null);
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
  if (sel) sel.value = S.activeAppLang;
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}

export async function loadLanguagePack(lang) {
  if (!APP_LANGUAGES[lang] || lang === "en") return true;
  if (i18nLoadedPacks[lang] && Object.keys(i18nLoadedPacks[lang]).length > 0) return true;

  // 1. Try instant offline localStorage cache first (0ms)
  const cacheKey = "dukaanLangPack_v112_" + lang;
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
    const resp = await fetch(`./lang/${lang}.json?v=112`, { cache: "default" });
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

export async function setAppLanguage(lang, silent = false) {
  const target = APP_LANGUAGES[lang] ? lang : "en";
  const subEl = document.getElementById("appLangSubLabel");

  if (target !== "en") {
    if (subEl && !silent) subEl.textContent = `Loading ${APP_LANGUAGES[target]}...`;
    const ok = await loadLanguagePack(target);
    if (!ok) {
      S.activeAppLang = "en";
      const sel = document.getElementById("appLanguageSelect");
      if (sel) sel.value = "en";
      if (subEl) subEl.textContent = "Upload lang/ folder with index.html to enable regional packs";
      if (!silent) playUndoTone();
      return false;
    }
  }

  S.activeAppLang = target;
  try { localStorage.setItem("dukaanAppLang", target); } catch (e) {}
  if (S.appState && S.appState.shop && !silent) {
    S.appState.shop.appLang = target;
    saveState();
  }

  applyTranslationsToDom();
  renderAll();
  if (!silent) {
    playAddChime();
  }
  return true;
}

export function onAppLanguageSelectChange() {
  const sel = document.getElementById("appLanguageSelect");
  if (!sel) return;
  setAppLanguage(sel.value, false);
}

export function syncHeroBleedTheme() {
  const isBleed = (S.activeViewName === "shop" && S.shopSubTab !== "CATALOG" && !S.isStaffMode) || (S.activeViewName === "sales");
  const isCatalogHeaderHero = (S.activeViewName === "shop" && (S.shopSubTab === "CATALOG" || S.isStaffMode));
  const isBillingHero = (S.activeViewName === "billing");
  document.body.classList.toggle("v91-hero-bleed-active", isBleed);
  document.body.classList.toggle("v102-catalog-hero-header", isCatalogHeaderHero);
  const key = resolvePaletteKey(activeColorPalette);
  const info = COLOR_PALETTES[key];
  const isLunar = liquidThemeMode === "lunar";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme && info) {
    const heroMeta = isLunar ? info.metaHeroDark : info.metaHeroLight;
    metaTheme.setAttribute("content", (isBleed || isCatalogHeaderHero || isBillingHero) ? heroMeta : (isLunar ? info.metaLunar : info.metaSolar));
  }
  const topbar = document.getElementById("ownerTopbar");
  if (topbar) {
    topbar.classList.toggle("v91-topbar-scrolled", (window.scrollY || document.documentElement.scrollTop || 0) > 14);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("scroll", () => {
    const topbar = document.getElementById("ownerTopbar");
    if (topbar) {
      topbar.classList.toggle("v91-topbar-scrolled", (window.scrollY || document.documentElement.scrollTop || 0) > 14);
    }
  }, { passive: true });
}

export function applyLiquidThemeUI() {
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
  if (swLbl) swLbl.innerText = isLunar ? "Dark Mode" : "Light Mode";
  if (subLbl) subLbl.innerText = isLunar ? "Dark Mode" : "Light Mode";
  applyColorPaletteUI();
}

export function toggleLiquidTheme() {
  tapHaptic();
  playUiTick();
  liquidThemeMode = liquidThemeMode === "lunar" ? "solar" : "lunar";
  try { localStorage.setItem("dukaanThemeMode", liquidThemeMode); } catch (e) {}
  applyLiquidThemeUI();
  requestAnimationFrame(() => syncLiquidGlidingTabs());
}

/* 1. Gliding Specular Capsule Tabs Controller */
const LG_TAB_CONTAINERS = ".sales-range-pills, .profile-seg-tabs, .welcome-seg-tabs, .lock-mode-switch, .sample-preview-tabs, .delivery-toggle, .bill-mode-switch";
const lgGlideTimers = new WeakMap();

export function syncSmartBottomDock() {
  const bottomNav = document.getElementById("mainBottomNav");
  if (!bottomNav) return;
  const isCustomerStore = S.activeViewName === "customer-store";
  if (isCustomerStore) {
    bottomNav.classList.add("hidden");
    return;
  }
  bottomNav.classList.remove("hidden");
  bottomNav.classList.remove("is-bill-compact");

  if (S.activeViewName === "billing") {
    bottomNav.classList.toggle("is-morphed-hidden", S.cart.length > 0);
  } else {
    bottomNav.classList.remove("is-morphed-hidden");
  }
  syncLiquidGlidingTabs(bottomNav);
}

/* v37 Lightweight 60fps Helpers: One-Shot Sheen + 250ms Rolling Numbers (Sales Only, Zero Billing Delay) */
const v37RollRafs = new WeakMap();
const v37SheenTimers = new WeakMap();

export function triggerOneShotWaveSheen(el) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("v37-sheen-once");
  void el.offsetWidth;
  el.classList.add("v37-sheen-once");
  clearTimeout(v37SheenTimers.get(el));
  v37SheenTimers.set(el, setTimeout(() => el.classList.remove("v37-sheen-once"), 680));
}

export function triggerPaneWave(el) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("v37-pane-wave");
  void el.offsetWidth;
  el.classList.add("v37-pane-wave");
}

export function animateMoneyRoll(el, targetVal) {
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

export function animateSalesHeroRoll() {
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  animateMoneyRoll(document.getElementById("sheetTotalSalesVal"), m.sales);
  animateMoneyRoll(document.getElementById("sheetCashVal"), m.cash);
  animateMoneyRoll(document.getElementById("sheetOnlineVal"), m.online);
  animateMoneyRoll(document.getElementById("sheetUdhaarVal"), m.udhaar);
  if (!S.isStaffMode && !S.appState.hideProfit) {
    animateMoneyRoll(document.getElementById("sheetProfitVal"), m.profit);
  }
}

export function syncLiquidGlidingTabs(root = document) {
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
export function updateLiquidSearchBud(inputId, rawQuery, count, singularUnit = "item") {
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
export function startLiveVoiceWaveTimer() {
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

export function stopLiveVoiceWaveTimer() {
  if (liveVoiceTimerInterval) {
    clearInterval(liveVoiceTimerInterval);
    liveVoiceTimerInterval = null;
  }
}

export function pulseLiquidVoiceWave(barsId) {
  const bars = document.getElementById(barsId);
  if (!bars) return;
  bars.style.setProperty("--wave-boost", "1.35");
  clearTimeout(bars._boostT);
  bars._boostT = setTimeout(() => {
    bars.style.setProperty("--wave-boost", "1");
  }, 260);
}

/* 4. Hold-to-Delete Molten Ruby Wave Controller (0% Accidental Deletes!) */
export function bindLiquidHoldButton(btn, onComplete, holdMs = 760) {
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

export function configureAppConfirmOkButton(okBtn, opts) {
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
export function bindLiquidSlideTrack(track, opts = {}) {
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

export function initCloseDaySlideToConfirm() {
  const track = document.getElementById("closeDaySlideTrack");
  if (!track) return;
  bindLiquidSlideTrack(track, {
    danger: false,
    getLabel: () => t("slide_close_day", "Slide to Close Day & Save →"),
    doneLabel: "✓ Closing Day...",
    guard: () => !S.isStaffMode,
    onConfirm: () => requestCloseDayAndRollover()
  });
}

export function initDangerDeleteSliders() {
  const prodTrack = document.getElementById("prodDeleteSlideTrack");
  if (prodTrack) {
    bindLiquidSlideTrack(prodTrack, {
      danger: true,
      label: "Slide to Delete",
      doneLabel: "✓ Deleting...",
      guard: () => !S.isStaffMode && !!S.editingProdId,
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
      guard: () => !S.isStaffMode && !!S.editingCustId,
      onConfirm: () => requestDeleteEditingCustomer(true)
    });
  }
  const suppTrack = document.getElementById("suppDeleteSlideTrack");
  if (suppTrack) {
    bindLiquidSlideTrack(suppTrack, {
      danger: true,
      label: "Slide to Delete Wholesaler →",
      doneLabel: "✓ Deleting...",
      guard: () => !S.isStaffMode && !!S.editingSuppId,
      onConfirm: () => requestDeleteEditingSupplier(true)
    });
  }
}

/* 6. Share Bloom Orbs Controller (Bill Receipt) */
export function toggleReceiptShareBloom(forceState = null) {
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

export function initLiquidGlassInteractions() {
  const shop = getShop();
  if (shop && shop.colorPalette && !localStorage.getItem("dukaanColorPalette")) {
    activeColorPalette = resolvePaletteKey(shop.colorPalette);
  }
  if (shop && shop.appLang && APP_LANGUAGES[shop.appLang] && !localStorage.getItem("dukaanAppLang")) {
    S.activeAppLang = shop.appLang;
  }
  applyLiquidThemeUI();
  captureDefaultEnglishDom();
  if (S.activeAppLang !== "en") {
    setAppLanguage(S.activeAppLang, true);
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

export function syncMorphCheckoutPillWidth() {
  const shell = document.getElementById("billingCheckoutBar");
  const amtSlot = document.getElementById("mpAmountSlot");
  if (!shell || !amtSlot || shell.classList.contains("is-pay-open")) return;
  const w = amtSlot.offsetWidth;
  if (w > 40) {
    shell.style.setProperty("--mp-amt-w", w + "px");
  }
}
window.addEventListener("resize", () => requestAnimationFrame(syncMorphCheckoutPillWidth));

export function setMorphPayOpen(open, silent = false) {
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
  if (next && S.voiceKeepAliveActive) {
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
  if (!next) requestAnimationFrame(syncMorphCheckoutPillWidth);
}

export function onMorphAmountTap() {
  tapHaptic();
  playUiTick();
  if (morphPayExpanded) {
    setMorphPayOpen(false, true);
    return;
  }
  openBargainModal();
}

export function moveMorphSubThumb(targetBtn, instant = false) {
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

export function selectMorphPayOption(mode, btnEl) {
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
export function renderGallaDotMatrix(counted, expected) {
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

export function renderPlanDotMatrix(daysLeft, planTier) {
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
export function releaseLiveHardwareOnBackground() {
  if (S.topScannerRunning) closeTopSplitScanner();
  if (S.unifiedScannerRunning) closeHybridScanner();
  if (S.voiceKeepAliveActive) stopDirectVoiceBilling();
  if (S.calcVoiceActive) stopCalcVoice(false);
  stopActiveVoiceSearch();
  stopProdNameVoice(false);
}
export function verifySessionAndDateOnForeground() {
  const today = getTodayKey();
  // Midnight Staff Session Auto-Expiry even if app stayed open in background overnight
  if (S.isStaffMode) {
    const sessDate = localStorage.getItem("dukaanStaffSessionDate") || "";
    if (sessDate && sessDate !== today) {
      S.isStaffMode = false;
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

/* ==================== v68 SMART SHOP TO-DO SOUND-BOX REMINDER WATCHER ==================== */
let todoReminderInterval = null;

export function checkDueShopTodos() {
  if (S.isStaffMode || !S.appState || !S.appState.shop) return;
  const shop = getShop();
  if (!shop.isRegistered || !Array.isArray(shop.todos) || shop.todos.length === 0) return;

  const now = new Date();
  const todayStr = getTodayKey();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const nowTime = `${hh}:${mm}`;

  let firedTask = null;
  let changed = false;

  for (const item of shop.todos) {
    if (!item || item.done || item.reminded || !item.time) continue;
    const itemDate = item.date || todayStr;
    if (itemDate < todayStr || (itemDate === todayStr && item.time <= nowTime)) {
      item.reminded = true;
      changed = true;
      if (!firedTask) firedTask = item;
    }
  }

  if (changed) {
    saveState();
    if (S.activeViewName === "shop") renderMyShopCatalog();
  }
  // Also check if any customer Udhaar promise date (vaadaDate) is due today or overdue (alert once per day)
  const customers = Array.isArray(shop.customers) ? shop.customers : [];
  const dueUdhaarCusts = customers.filter(c => (Number(c.balance) || 0) > 0 && c.vaadaDate && c.vaadaDate <= todayStr);
  let fireUdhaarAlert = false;
  if (!firedTask && dueUdhaarCusts.length > 0 && shop.lastUdhaarReminderDate !== todayStr) {
    shop.lastUdhaarReminderDate = todayStr;
    fireUdhaarAlert = true;
    changed = true;
  }

  if (changed) {
    saveState();
    if (S.activeViewName === "shop") renderMyShopCatalog();
  }
  if (firedTask) {
    playAttentionBell();
    speak(`Reminder: ${firedTask.text}`);
  } else if (fireUdhaarAlert) {
    const firstC = dueUdhaarCusts[0];
    playAttentionBell();
    speak(
      dueUdhaarCusts.length === 1
        ? `Udhaar reminder: ${firstC.name} ke ₹${Math.round(firstC.balance)} aaj due hain.`
        : `Udhaar reminder: ${dueUdhaarCusts.length} grahakon ka udhaar aaj due hai.`
    );
  }
}

export function startShopTodoReminderWatcher() {
  if (todoReminderInterval) clearInterval(todoReminderInterval);
  setTimeout(checkDueShopTodos, 2500);
  todoReminderInterval = setInterval(checkDueShopTodos, 20000);
}
