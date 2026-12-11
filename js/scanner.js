/* DukaanSathi Smart Retail POS — Hybrid Barcode/AI Camera, Inline Split Scanner & HID Wedge (v87 ES Module) */
import {
  S,
  backfillProductVisualEmbeddings,
  closeModal,
  compressImageFile,
  compareVisualSignatures,
  computeHsvColorHistogram,
  computeVisualSignatureFromSource,
  cosineSimilarityIntVec,
  encodeCanvasSmartWebp,
  ensureAiVisionModelLoaded,
  ensureQrScannerLoaded,
  escapeHtml,
  extractAiEmbeddingAsync,
  extractInnerCoreEmbedding,
  extractMultiViewAiEmbeddings,
  extractTightCenterLabelEmbedding,
  getShop,
  markProductMediaDirty,
  mergeProductAngleSample,
  openModal,
  playAddChime,
  playAttentionBell,
  playMarimbaScanMatch,
  playUiTick,
  playUndoTone,
  prepareAiVisionCanvas,
  renderAll,
  renderCleanDisplayProductCanvas,
  safeImageUrl,
  saveState,
  scoreProductMultiAngle,
  speak,
  t,
  tapHaptic,
  toHinglishText
} from "./state.js?v=87";
import { openAppConfirmModal } from "./auth.js?v=87";
import {
  addProductToCart,
  applyCapturedPhotoToProductForm,
  checkProductFormBarcodeDuplicate,
  openProductModal,
  openShopItemQuickModal,
  prewarmBillingAiVision,
  renderBilling,
  renderBillingGrid,
  renderMyShopCatalog,
  renderProductVisual,
  stopDirectVoiceBilling,
  switchBottomTab,
  syncSmartReadBarVisibility
} from "./billing.js?v=87";

/* ==================== 7. HYBRID TOP SCANNER (BARCODE + LIVE AI VISUAL PRODUCT SCAN) ==================== */
export function openShopSmartAddMenu() {
  openModal("shopSmartAddModal");
}

export function clearShopSearchInput() {
  playUiTick();
  const inp = document.getElementById("shopSearchInput");
  inp.value = "";
  renderMyShopCatalog();
  inp.focus();
}

export function clearBillingSearchInput() {
  playUiTick();
  const inp = document.getElementById("billingGridSearchInput");
  inp.value = "";
  renderBilling();
  inp.focus();
}

// High-Accuracy Retail Barcode Normalizer, Checksum Validator & Lookup
export function normalizeBarcodeStr(raw) {
  return String(raw || "")
    .replace(/[\r\n\t\s\u0000-\u001F\u007F-\u009F]/g, "")
    .trim();
}

export function stripLeadingZeroBarcode(code) {
  const c = normalizeBarcodeStr(code);
  return /^\d+$/.test(c) ? c.replace(/^0+/, "") : c.toLowerCase();
}

export function isValidGtinChecksum(digitsStr) {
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

export function isReliableScannedCode(raw) {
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

export function resetBarcodeStability(scope = null) {
  if (!scope || scope === "TOP") barcodeStabilityState.TOP = { code: "", count: 0, lastAt: 0 };
  if (!scope || scope === "SHOP") barcodeStabilityState.SHOP = { code: "", count: 0, lastAt: 0 };
}

export function verifyBarcodeStability(rawCode, scope = "TOP") {
  const code = normalizeBarcodeStr(rawCode);
  if (!isReliableScannedCode(code)) return null;

  // Known product in store -> instant Frame 1 match (zero delay!)
  if (findProductByBarcode(code)) {
    resetBarcodeStability(scope);
    return code;
  }

  // Standard retail EAN-13 / EAN-8 / UPC-A / UPC-E with valid checksum, or QR text/URL -> instant Frame 1 match!
  const isStandardRetail = /^\d{8}$|^\d{12,14}$/.test(code) && isValidGtinChecksum(code);
  const isQrPayload = /[:\/{}\s]/.test(code) || code.length >= 15;
  if (isStandardRetail || isQrPayload) {
    resetBarcodeStability(scope);
    return code;
  }

  // Short / custom unknown code -> require 2 identical reads within 1.5s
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

export function findProductByBarcode(rawCode) {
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

export function getHighAccuracyScannerConfig() {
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

export function getResponsiveBarcodeBox(vw, vh) {
  if (!vw || !vh || vw < 120 || vh < 80) {
    return { width: 210, height: 95 };
  }
  const w = Math.max(50, Math.min(Math.floor(vw * 0.84), vw - 16, 300));
  const h = Math.max(50, Math.min(Math.floor(vh * 0.56), vh - 16, 130));
  return { width: w, height: h };
}

export function getActiveVideoTrackFromContainer(containerId) {
  const video = document.querySelector(`#${containerId} video`) || document.getElementById(containerId);
  if (!video || !video.srcObject || !video.srcObject.getVideoTracks) return null;
  const tracks = video.srcObject.getVideoTracks();
  return tracks && tracks.length ? tracks[0] : null;
}

export async function applySmartTrackFocusAndZoom(track, desiredZoom = null) {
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

export async function createAndStartBestScanner(containerId, onDecode) {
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

export function startNativeVideoBarcodeWatcher(containerId, onCode) {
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

// Universal Product Lookup for Scanned QR / Barcode (v80: Fast Cache + Smart QR Parser + 4.5s Multi-DB Race + Indian Prefix Fallback)
const universalBarcodeCache = {};

function parseStructuredQrPayload(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return null;
  // 1. JSON QR payload
  if (txt.startsWith("{") && txt.endsWith("}")) {
    try {
      const obj = JSON.parse(txt);
      const qName = (obj.name || obj.product_name || obj.title || obj.item || "").trim();
      if (qName) {
        return {
          name: toHinglishText(qName),
          price: Number(obj.price || obj.sell || obj.mrp || obj.rate) || 0,
          unit: /kg|kilogram/i.test(String(obj.unit || "")) ? "Kg" : "Pcs",
          imageUrl: obj.imageUrl || obj.image || obj.photo || ""
        };
      }
    } catch (e) {}
  }
  // 2. URL query QR payload (?name=...&price=...)
  if (/^https?:\/\//i.test(txt)) {
    try {
      const u = new URL(txt);
      const qName = (u.searchParams.get("name") || u.searchParams.get("product") || u.searchParams.get("title") || u.searchParams.get("item") || "").trim();
      const qPrice = Number(u.searchParams.get("price") || u.searchParams.get("mrp") || u.searchParams.get("rate") || 0) || 0;
      const qImg = (u.searchParams.get("img") || u.searchParams.get("image") || "").trim();
      if (qName) {
        return { name: toHinglishText(qName), price: qPrice, unit: "Pcs", imageUrl: qImg };
      }
    } catch (e) {}
  }
  // 3. Key-value or pipe-delimited retail QR (e.g. "Name: Parle G | MRP: 10")
  if ((txt.includes(":") || txt.includes("|") || txt.includes("\n")) && !/^\d{6,14}$/.test(txt)) {
    const nameM = txt.match(/(?:name|product|item|title)\s*[:=-]\s*([^|\n,;]+)/i);
    const priceM = txt.match(/(?:mrp|price|rate|rs\.?|₹)\s*[:=-]?\s*(\d+(?:\.\d{1,2})?)/i);
    if (nameM && nameM[1].trim().length >= 2) {
      return {
        name: toHinglishText(nameM[1].trim()),
        price: priceM ? Number(priceM[1]) || 0 : 0,
        unit: /\bkg\b/i.test(txt) ? "Kg" : "Pcs",
        imageUrl: ""
      };
    }
  }
  return null;
}

export async function fetchUniversalBarcodeData(code) {
  const cleanCode = (code || "").trim();
  if (!cleanCode) return null;

  if (universalBarcodeCache[cleanCode]) {
    return universalBarcodeCache[cleanCode];
  }

  const qrParsed = parseStructuredQrPayload(cleanCode);
  if (qrParsed) {
    universalBarcodeCache[cleanCode] = qrParsed;
    return qrParsed;
  }

  const prefixFallback = () => {
    const p7 = cleanCode.slice(0, 7);
    if (typeof INDIAN_BARCODE_PREFIXES !== "undefined" && INDIAN_BARCODE_PREFIXES[p7]) {
      return { name: INDIAN_BARCODE_PREFIXES[p7], price: 0, unit: "Pcs", imageUrl: "" };
    }
    return null;
  };

  if (!navigator.onLine) return prefixFallback();

  const endpoints = [
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`,
    `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`,
    `https://world.openbeautyfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`,
    `https://world.openproductsfacts.org/api/v0/product/${encodeURIComponent(cleanCode)}.json`
  ];

  // First-match-wins parallel race (4.5s timeout so Indian mobile networks never drop valid matches!)
  return new Promise((resolve) => {
    let settled = false;
    let remaining = endpoints.length;
    const controllers = endpoints.map(() => new AbortController());

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(globalTimer);
      controllers.forEach(c => { try { c.abort(); } catch (e) {} });
      const finalRes = result || prefixFallback();
      if (finalRes && finalRes.name) {
        universalBarcodeCache[cleanCode] = finalRes;
      }
      resolve(finalRes);
    };

    const globalTimer = setTimeout(() => finish(null), 4500);

    endpoints.forEach((url, idx) => {
      fetch(url, { signal: controllers[idx].signal, mode: "cors" })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (settled) return;
          if (data && (data.status === 1 || data.status === "1") && data.product) {
            const p = data.product;
            const rawName = (p.product_name_en || p.product_name || p.product_name_hi || p.generic_name_en || p.generic_name || "").trim();
            const brand = (p.brands || "").split(",")[0].trim();
            const qtyStr = (p.quantity || "").trim();
            let combined = rawName
              ? (brand && !rawName.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${rawName}` : rawName)
              : brand;
            if (combined && qtyStr && !combined.toLowerCase().includes(qtyStr.toLowerCase()) && qtyStr.length <= 14) {
              combined = `${combined} ${qtyStr}`;
            }
            if (combined) {
              const imgUrl = p.image_front_small_url || p.image_front_url || p.image_small_url || p.image_url || "";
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
let quickSnapPreloadedInfo = null;
let shopCountdownTimer = null;

export function hideShopBarcodeCountdownOverlay() {
  clearTimeout(shopCountdownTimer);
  shopCountdownTimer = null;
  const ov = document.getElementById("shopBarcodeCountdownOverlay");
  const fill = document.getElementById("shopCountdownBarFill");
  if (ov) ov.style.display = "none";
  if (fill) fill.classList.remove("is-filling", "is-draining");
}
let unifiedNativeDetector = null;
let unifiedFallbackQr = null;
let unifiedFallbackDiv = null;
let unifiedBarcodeCanvas = null;

export function setScannerHudStatus(text) {
  const el = document.getElementById("shopScanStatusText");
  if (el && el.innerText !== text) el.innerText = text;
}

export function resetQuickSnapUiState() {
  hideShopBarcodeCountdownOverlay();
  isQuickSnapMode = false;
  quickSnapBarcode = "";
  quickSnapPreloadedInfo = null;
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

export function dismissShopLockedBarcode(ev) {
  if (ev) ev.stopPropagation();
  tapHaptic();
  playUiTick();
  S.activeBarcodeLookupToken++;
  resetQuickSnapUiState();
  unifiedScanCooldown = Date.now();
  if (S.unifiedScannerRunning) {
    setScannerHudStatus(`${unifiedZoomLevel}x Zoom • Show barcode or tap Click Photo`);
  }
}

export function updateUnifiedZoomUI(level) {
  unifiedZoomLevel = level;
  [1, 2, 3].forEach(z => {
    const btn = document.getElementById("uniZoom" + z + "Btn");
    if (btn) btn.classList.toggle("active", z === level);
  });
}

export async function setUnifiedScannerZoom(level, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  updateUnifiedZoomUI(level);
  const track = unifiedStream ? unifiedStream.getVideoTracks()[0] : null;
  if (track) {
    await applySmartTrackFocusAndZoom(track, level);
    if (!silent) {
      if (S.hybridScannerContext === "FORM_BARCODE") {
        setScannerHudStatus(`${level}x Zoom • Barcode box mein rakhein`);
      } else if (isQuickSnapMode) {
        setScannerHudStatus(`${level}x Zoom • Product ka photo click karein`);
      } else {
        setScannerHudStatus(`${level}x Zoom • Barcode dikhayein ya Click Photo`);
      }
    }
  }
}

export async function triggerUnifiedScannerTapFocus() {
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

export async function toggleUnifiedScannerTorch() {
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

export function openHybridScanner(mode = "UNIFIED", ctx = "SHOP") {
  tapHaptic();
  playUiTick();
  closeTopSplitScanner();
  resetQuickSnapUiState();

  // Contexts: "SHOP" | "BILL" | "FORM_BARCODE" | "FORM_PHOTO"
  S.hybridScannerContext = (ctx === "BILL" || ctx === "FORM_BARCODE" || ctx === "FORM_PHOTO") ? ctx : "SHOP";
  S.hybridScannerMode = S.hybridScannerContext === "FORM_PHOTO" ? "PHOTO" : "UNIFIED";

  const isFormBarcode = S.hybridScannerContext === "FORM_BARCODE";
  const isFormPhoto = S.hybridScannerContext === "FORM_PHOTO";
  const hideShutter = isFormBarcode || (S.isStaffMode && !isFormPhoto);
  const reticle = document.getElementById("unifiedReticleBox");
  const shutterWrap = document.getElementById("visualShutterWrap");
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  const fbBox = document.getElementById("fsScanFallbackBox");
  const manualBcBtn = document.getElementById("fsManualBarcodeBtn");
  const galleryBtn = document.getElementById("fsGalleryPickBtn");
  const laserEl = document.getElementById("unifiedScanLaser");

  if (reticle) {
    reticle.classList.toggle("barcode-only-mode", isFormBarcode);
    reticle.classList.toggle("v87-photo-only-reticle", isFormPhoto);
  }
  if (laserEl) laserEl.style.display = isFormPhoto ? "none" : "";
  if (shutterWrap) shutterWrap.style.visibility = hideShutter ? "hidden" : "visible";
  if (manualBcBtn) manualBcBtn.style.display = isFormPhoto ? "none" : "inline-flex";
  if (galleryBtn) galleryBtn.style.display = isFormPhoto ? "inline-flex" : "none";
  if (fbBox) fbBox.style.display = "none";
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }

  openModal("shopQrScannerModal");
  startUnifiedCameraEngine(isFormBarcode ? 2 : 1);
}

export function scanShopBarcodeLookup() {
  openHybridScanner("UNIFIED", "SHOP");
}

export function ensureUnifiedFloatingMatchesStyle(matchesBox) {
  if (!matchesBox || matchesBox.dataset.floatStyled === "1") return;
  matchesBox.dataset.floatStyled = "1";
  matchesBox.style.position = "absolute";
  matchesBox.style.left = "14px";
  matchesBox.style.right = "14px";
  matchesBox.style.bottom = "calc(100% + 4px)";
  matchesBox.style.width = "auto";
  matchesBox.style.zIndex = "30";
}

export function clearUnifiedVisualMatchesUI(resetHud = false) {
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  lastVisualBestId = null;
  lastRenderedUnifiedMatchIds = "";
  unifiedStickyMatchesUntil = 0;
  if (matchesBox) {
    matchesBox.style.display = "none";
    matchesBox.innerHTML = "";
  }
  if (resetHud && S.unifiedScannerRunning && !isQuickSnapMode && S.hybridScannerContext !== "FORM_BARCODE") {
    setScannerHudStatus(`${unifiedZoomLevel}x Zoom • Show barcode or tap Click Photo`);
  }
}

export function stopHybridScannerEnginesOnly() {
  S.unifiedScannerRunning = false;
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

export function closeHybridScanner() {
  S.activeBarcodeLookupToken++;
  resetQuickSnapUiState();
  stopHybridScannerEnginesOnly();
  closeModal("shopQrScannerModal");
}

export function closeShopQrScanner() {
  closeHybridScanner();
}

export function getUnifiedBarcodeDetector() {
  if (unifiedNativeDetector) return unifiedNativeDetector;
  if (!("BarcodeDetector" in window)) return null;
  try {
    unifiedNativeDetector = new window.BarcodeDetector({
      formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code", "data_matrix"]
    });
  } catch (e) {
    try {
      unifiedNativeDetector = new window.BarcodeDetector({
        formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"]
      });
    } catch (e2) {
      try { unifiedNativeDetector = new window.BarcodeDetector(); } catch (e3) { unifiedNativeDetector = null; }
    }
  }
  return unifiedNativeDetector;
}

let barcodeWasmWorker = null;
let barcodeWasmReady = false;
let barcodeWasmInitPromise = null;
let barcodeWasmReqSeq = 1;
const barcodeWasmPending = new Map();

export function initBarcodeWasmWorker() {
  if (barcodeWasmReady && barcodeWasmWorker) return Promise.resolve(true);
  if (barcodeWasmInitPromise) return barcodeWasmInitPromise;
  if (typeof Worker === "undefined" || !window.location.protocol.startsWith("http")) {
    return Promise.resolve(false);
  }

  barcodeWasmInitPromise = new Promise((resolve) => {
    try {
      const worker = new Worker("./barcode-worker.js?v=87");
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
          if (msg.err) {
            // Worker decode threw -> disable WASM immediately and auto-load html5-qrcode backup!
            barcodeWasmReady = false;
            getUnifiedFallbackQrScanner().catch(() => {});
            entry.resolve("__WASM_ERR__");
            return;
          }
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

export function decodeCanvasWithWasmWorker(canvas) {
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

export async function decodeCanvasBestSecondaryEngine(canvas, filename = "barcode.jpg") {
  // Primary Off-Thread Engine: zxing-cpp WASM Web Worker (60fps, tryHarder + tryRotate + tryInvert)
  if (barcodeWasmReady && barcodeWasmWorker) {
    const wasmCode = await decodeCanvasWithWasmWorker(canvas);
    if (wasmCode && wasmCode !== "__WASM_ERR__") return wasmCode;
    if (wasmCode !== "__WASM_ERR__") return "";
    // Fell through due to WASM runtime error -> ensure html5-qrcode runs on this same frame!
    await getUnifiedFallbackQrScanner();
  }
  // Automatic reliable fallback: html5-qrcode JS decoder
  if (unifiedFallbackQr) {
    const blob = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.88));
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

export async function getUnifiedFallbackQrScanner() {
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

export async function ensureSecondaryBarcodeEngineReady() {
  const wasmOk = await initBarcodeWasmWorker();
  if (wasmOk) return "WASM";
  const qr = await getUnifiedFallbackQrScanner();
  return qr ? "JS" : null;
}

let nativeBarcodeCropCanvas = null;
// Fast, zero-distortion GPU crop aligned to the reticle (no destructive contrast clipping, no main-thread pixel lag!)
export function buildContrastBarcodeCanvas(videoEl, cropWFrac = 0.88, cropHFrac = 0.56, maxOutW = 720, centerYFrac = 0.5, useNativeBuf = false) {
  const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
  if (!vw || !vh) return null;
  const cropW = Math.min(vw, Math.round(vw * cropWFrac));
  const cropH = Math.min(vh, Math.round(vh * cropHFrac));
  const sx = Math.max(0, Math.min(vw - cropW, Math.round((vw - cropW) / 2)));
  const sy = Math.max(0, Math.min(vh - cropH, Math.round(vh * centerYFrac - cropH / 2)));

  let canvas = useNativeBuf ? nativeBarcodeCropCanvas : unifiedBarcodeCanvas;
  if (!canvas) {
    canvas = document.createElement("canvas");
    if (useNativeBuf) nativeBarcodeCropCanvas = canvas;
    else unifiedBarcodeCanvas = canvas;
  }
  const outW = Math.min(maxOutW, cropW);
  const outH = Math.max(64, Math.round(outW * (cropH / cropW)));
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(videoEl, sx, sy, cropW, cropH, 0, 0, outW, outH);
  return canvas;
}

export async function startUnifiedCameraEngine(initialZoom = 1) {
  stopHybridScannerEnginesOnly();
  S.unifiedScannerRunning = true;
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

  const isFormBarcode = S.hybridScannerContext === "FORM_BARCODE";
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

    if (!S.unifiedScannerRunning) {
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
  } else if (S.isStaffMode) {
    setScannerHudStatus(`${initialZoom}x Zoom • Show barcode or product to match`);
  } else {
    setScannerHudStatus(`${initialZoom}x Zoom • Show barcode or tap Click Photo`);
  }

  const isFormPhoto = S.hybridScannerContext === "FORM_PHOTO";

  // 1. Barcode engines (skip in pure FORM_PHOTO capture mode!)
  if (!isFormPhoto) {
    const nativeDet = getUnifiedBarcodeDetector();
    if (nativeDet) {
      unifiedBarcodeTimer = setInterval(scanUnifiedBarcodeNativeFrame, 170);
    }
    ensureSecondaryBarcodeEngineReady().then((eng) => {
      if (eng && S.unifiedScannerRunning && S.hybridScannerContext !== "FORM_PHOTO") {
        clearInterval(unifiedZxingTimer);
        const intervalMs = eng === "WASM" ? (nativeDet ? 680 : 180) : (nativeDet ? 1050 : 340);
        unifiedZxingTimer = setInterval(scanUnifiedBarcodeFallbackFrame, intervalMs);
      }
    });
  }

  // 2. Pre-warm MobileNetV3-Large (run live visual matcher only in SHOP/BILL scanner, not FORM_BARCODE or FORM_PHOTO)
  if (!isFormBarcode) {
    ensureAiVisionModelLoaded().then(async (model) => {
      if (model && !isFormPhoto) await backfillProductVisualEmbeddings();
    });
    if (!isFormPhoto) {
      backfillProductVisualEmbeddings();
      clearInterval(unifiedVisualTimer);
      unifiedVisualTimer = setInterval(scanUnifiedVisualFrame, 340);
    }
  }
}

export async function scanUnifiedBarcodeNativeFrame() {
  if (unifiedBarcodeBusy || !S.unifiedScannerRunning || !unifiedStream || isQuickSnapMode) return;
  const videoEl = document.getElementById("unifiedScannerVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  const det = getUnifiedBarcodeDetector();
  if (!det) return;

  unifiedBarcodeBusy = true;
  try {
    unifiedNativeTick++;
    // Alternate between full raw video frame and clean reticle-aligned crop (0ms main-thread pixel loop!)
    const target = (unifiedNativeTick % 2 === 1)
      ? videoEl
      : (buildContrastBarcodeCanvas(videoEl, 0.88, 0.54, 800, 0.44, true) || videoEl);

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

export async function scanUnifiedBarcodeFallbackFrame() {
  if (unifiedZxingBusy || !S.unifiedScannerRunning || !unifiedStream || isQuickSnapMode) return;
  if (!barcodeWasmReady && !unifiedFallbackQr) return;
  const videoEl = document.getElementById("unifiedScannerVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;

  unifiedZxingBusy = true;
  try {
    unifiedZxingTick++;
    // Alternate between reticle-aligned 1D horizontal band (pens/sachets) and full square crop (QR/angled codes)
    const isBand = (unifiedZxingTick % 2 === 1);
    const maxW = getUnifiedBarcodeDetector() ? 560 : 720;
    const enhanced = buildContrastBarcodeCanvas(
      videoEl,
      isBand ? 0.90 : 0.82,
      isBand ? 0.50 : 0.76,
      maxW,
      0.44,
      false
    );
    if (!enhanced) return;

    const sentAt = Date.now();
    const decoded = await decodeCanvasBestSecondaryEngine(enhanced, "barcode.jpg");
    if ((Date.now() - sentAt) > 450) return; // Discard stale delayed worker result
    if (decoded && S.unifiedScannerRunning && !isQuickSnapMode) {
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

export async function handleShopBarcodeDetected(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code) return;
  const ctx = S.hybridScannerContext;
  tapHaptic();

  // Mode 1: Scanning directly into an open Add/Edit Product form (preserves all entered fields!)
  if (ctx === "FORM_BARCODE") {
    playMarimbaScanMatch();
    closeHybridScanner(); // Automatically restores #productModal via parentModalStack!
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = code;
    S.tempProdBarcode = code;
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
      if (S.activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(found.id, 1, { isScan: true });
      speak(`${found.name} added to bill.`);
    } else {
      openShopItemQuickModal(found.id);
    }
    return;
  }

  // Staff Mode security: Staff cannot add new unknown products to catalog
  if (S.isStaffMode) {
    playUndoTone();
    setScannerHudStatus(`Unknown barcode (${code}) • Ask Store Owner to add`);
    speak("Item not found in store. Only Store Owner can add new products.");
    return;
  }

  // Mode 3: Brand new barcode -> Lock on SAME live camera (ZERO restart!), auto zoom-out to 1x, prompt photo click!
  playAttentionBell();
  isQuickSnapMode = true;
  quickSnapBarcode = code;
  quickSnapPreloadedInfo = null;
  unifiedUnmatchedSince = 0;

  const lookupToken = ++S.activeBarcodeLookupToken;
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

  // v87 Show exact same "New Barcode / QR Found -> Click photo" 2s dialog as Make Bill!
  const cdOv = document.getElementById("shopBarcodeCountdownOverlay");
  const cdChip = document.getElementById("shopCountdownCodeChip");
  const cdFill = document.getElementById("shopCountdownBarFill");
  if (cdChip) {
    cdChip.innerText = code;
    cdChip.style.display = "inline-flex";
  }
  if (cdOv) cdOv.style.display = "flex";
  if (cdFill) {
    cdFill.classList.remove("is-filling", "is-draining");
    void cdFill.offsetWidth;
    cdFill.classList.add("is-filling");
  }
  clearTimeout(shopCountdownTimer);
  shopCountdownTimer = setTimeout(() => {
    hideShopBarcodeCountdownOverlay();
  }, 2000);

  setScannerHudStatus("Barcode locked • Ab product ka photo click karein");

  // Silent background universal/prefix lookup pre-fills Product Modal AFTER owner clicks photo (or skips) — NEVER skips photo step!
  const universalInfo = await fetchUniversalBarcodeData(code);
  if (lookupToken !== S.activeBarcodeLookupToken) return;
  if (!S.unifiedScannerRunning || !isQuickSnapMode || quickSnapBarcode !== code) return;

  if (universalInfo && universalInfo.name) {
    quickSnapPreloadedInfo = universalInfo;
  }
}

export function captureCenterCropFromLiveVideo(outSize = 224, cropRatio = 0.64) {
  const videoEl = document.getElementById("unifiedScannerVideo");
  const canvas = document.getElementById("unifiedScannerCanvas");
  if (!videoEl || !canvas || videoEl.readyState < 2 || !videoEl.videoWidth) return null;

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const cropSide = Math.min(vw, vh) * cropRatio;
  const sx = Math.max(0, Math.min(vw - cropSide, (vw - cropSide) / 2));
  const sy = Math.max(0, Math.min(vh - cropSide, vh * 0.44 - cropSide / 2));

  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(videoEl, sx, sy, cropSide, cropSide, 0, 0, outSize, outSize);
  return canvas;
}

let shopScannerShutterBusy = false;

async function collectSmartBurstEmbeddings(captureFn, baseEmbs, onStep) {
  const merged = Array.isArray(baseEmbs) ? [...baseEmbs] : [];
  if (!S.aiVisionModel) return merged;

  // v86 Guided Tilt Burst: 2 live micro-tilt frames (~420ms apart) so Day-1 saves both front & angled views!
  const prompts = { 2: "Tilt ↻", 3: "Tilt ↺" };
  for (let step = 2; step <= 3; step++) {
    if (typeof onStep === "function") onStep(step, 3, prompts[step] || "Tilt");
    await new Promise(r => setTimeout(r, 420));
    const rawBurst = captureFn(320, 0.72);
    if (!rawBurst) continue;
    const { canvas: normBurst } = prepareAiVisionCanvas(rawBurst);
    const emb = await extractAiEmbeddingAsync(normBurst);
    if (emb) {
      let maxSim = 0;
      for (const prev of merged) {
        const sc = cosineSimilarityIntVec(prev, emb);
        if (sc > maxSim) maxSim = sc;
      }
      if (maxSim < 96 && merged.length < 5) {
        merged.push(emb);
      }
    }
  }
  return merged;
}

export async function onScannerShutterClick() {
  if (S.hybridScannerContext === "FORM_BARCODE" || shopScannerShutterBusy) return;
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  shopScannerShutterBusy = true;
  const shutterBtn = document.getElementById("visualAddNewFromFrameBtn");
  const topLbl = document.getElementById("shutterTopLabel");
  const mainLbl = document.getElementById("shutterMainLabel");

  try {
    tapHaptic();
    playAddChime();

    const lockedCode = isQuickSnapMode ? quickSnapBarcode : "";
    const preInfo = quickSnapPreloadedInfo;
    S.activeBarcodeLookupToken++;

    if (shutterBtn) shutterBtn.classList.add("v85-burst-active");
    if (topLbl) topLbl.innerText = "Hold";
    if (mainLbl) mainLbl.innerText = "1/3";

    // High-res raw frame for OCR / MRP Smart Read
    const hiResCanvas = captureCenterCropFromLiveVideo(640, 0.78);
    let capturedSmartReadUrl = "";
    if (hiResCanvas) {
      try { capturedSmartReadUrl = hiResCanvas.toDataURL("image/jpeg", 0.84); } catch (e) {}
    }

    // Frame 1: Display Clean Crop (320px WebP) + Smart Tight-Cropped Normalized AI Multi-View
    const rawFrame = captureCenterCropFromLiveVideo(360, 0.72);
    let capturedUrl = "";
    let capturedVis = null;
    let capturedHsv = null;
    let capturedEmb = [];

    if (rawFrame) {
      const cleanDisp = renderCleanDisplayProductCanvas(rawFrame, 320);
      capturedUrl = encodeCanvasSmartWebp(cleanDisp, 0.76);

      const { canvas: normAiCanvas } = prepareAiVisionCanvas(rawFrame);
      capturedVis = computeVisualSignatureFromSource(normAiCanvas);
      capturedHsv = computeHsvColorHistogram(normAiCanvas);
      if (S.aiVisionModel) {
        capturedEmb = await extractMultiViewAiEmbeddings(rawFrame);
        capturedEmb = await collectSmartBurstEmbeddings(
          captureCenterCropFromLiveVideo,
          capturedEmb,
          (step, tot, cue) => {
            if (topLbl) topLbl.innerText = cue || "Tilt";
            if (mainLbl) mainLbl.innerText = `${step}/${tot}`;
            tapHaptic(8);
          }
        );
      }
    }

    if (mainLbl) mainLbl.innerText = "Done ✓";
    const isFormPhoto = S.hybridScannerContext === "FORM_PHOTO";
    closeHybridScanner();

    if (isFormPhoto) {
      applyCapturedPhotoToProductForm({
        url: capturedUrl,
        smartReadUrl: capturedSmartReadUrl || capturedUrl,
        visSig: capturedVis,
        hsvHist: capturedHsv,
        aiEmb: capturedEmb.length ? capturedEmb : null
      });
      return;
    }

    openProductModal(null, lockedCode, {
      scannedCode: lockedCode,
      autoName: preInfo ? (preInfo.name || "") : "",
      autoSell: preInfo ? (preInfo.price || "") : "",
      autoUnit: preInfo ? (preInfo.unit || "Pcs") : "Pcs",
      autoImageUrl: capturedUrl || (preInfo ? (preInfo.imageUrl || "") : ""),
      autoSmartReadUrl: capturedSmartReadUrl || capturedUrl,
      autoVisSig: capturedVis,
      autoHsvHist: capturedHsv,
      autoAiEmb: capturedEmb.length ? capturedEmb : null,
      photoCaptured: !!capturedUrl,
      dataFound: !!(preInfo && preInfo.name),
      checkingOnline: !!(lockedCode && !(preInfo && preInfo.name)),
      origin: lockedCode ? "BARCODE" : "VISUAL"
    });
    if (lockedCode && !(preInfo && preInfo.name)) {
      lookupManualBarcodeIntoProductModal(lockedCode);
    }
  } finally {
    shopScannerShutterBusy = false;
    if (shutterBtn) shutterBtn.classList.remove("v85-burst-active");
    if (topLbl) topLbl.innerText = "Click";
    if (mainLbl) mainLbl.innerText = "Photo";
  }
}

export function skipQuickSnapToProductForm() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playUiTick();
  const lockedCode = quickSnapBarcode;
  const preInfo = quickSnapPreloadedInfo;
  closeHybridScanner();
  openProductModal(null, lockedCode, {
    scannedCode: lockedCode,
    autoName: preInfo ? (preInfo.name || "") : "",
    autoSell: preInfo ? (preInfo.price || "") : "",
    autoUnit: preInfo ? (preInfo.unit || "Pcs") : "Pcs",
    autoImageUrl: preInfo ? (preInfo.imageUrl || "") : "",
    dataFound: !!(preInfo && preInfo.name),
    checkingOnline: !!(lockedCode && !(preInfo && preInfo.name)),
    origin: "BARCODE"
  });
  if (lockedCode && !(preInfo && preInfo.name)) {
    lookupManualBarcodeIntoProductModal(lockedCode);
  }
}

/* ==================== v77 LIVE AI VISUAL ENGINE (64x64 SOBEL FOREGROUND + FULL 1280-DIM + HSV COLOR) ==================== */
let fgScratchCanvas = null;

export function analyzeReticleForeground(canvas) {
  try {
    const S_DIM = 48;
    if (!fgScratchCanvas) {
      fgScratchCanvas = document.createElement("canvas");
      fgScratchCanvas.width = S_DIM;
      fgScratchCanvas.height = S_DIM;
    }
    const ctx = fgScratchCanvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, S_DIM, S_DIM);
    const d = ctx.getImageData(0, 0, S_DIM, S_DIM).data;
    const n = S_DIM * S_DIM;
    const lums = new Float32Array(n);
    const centerSats = [];

    // Center object zone (12..35 x 12..35) vs outer border ring (0..5 / 42..47)
    let cR = 0, cG = 0, cB = 0, cLum = 0, cLumSq = 0, cSat = 0, cCount = 0;
    let bR = 0, bG = 0, bB = 0, bLum = 0, bLumSq = 0, bSat = 0, bCount = 0;

    for (let y = 0, p = 0; y < S_DIM; y++) {
      for (let x = 0; x < S_DIM; x++, p++) {
        const i = p * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        lums[p] = lum;

        if (x >= 12 && x <= 35 && y >= 12 && y <= 35) {
          cR += r; cG += g; cB += b; cLum += lum; cLumSq += lum * lum; cSat += sat; cCount++;
          centerSats.push(sat);
        } else if (x <= 5 || x >= 42 || y <= 5 || y >= 42) {
          bR += r; bG += g; bB += b; bLum += lum; bLumSq += lum * lum; bSat += sat; bCount++;
        }
      }
    }

    const cMean = cLum / Math.max(1, cCount);
    const centerStd = Math.sqrt(Math.max(0, cLumSq / Math.max(1, cCount) - cMean * cMean));
    const bMean = bLum / Math.max(1, bCount);
    const borderStd = Math.sqrt(Math.max(0, bLumSq / Math.max(1, bCount) - bMean * bMean));

    // v86 Sobel gradient energy + directional anisotropy (rejects uniform bare wooden tables / fabric grain!)
    let cEdgeSum = 0, cEdgeCnt = 0, cGxSum = 0, cGySum = 0;
    let bEdgeSum = 0, bEdgeCnt = 0;
    for (let y = 1; y < S_DIM - 1; y++) {
      for (let x = 1; x < S_DIM - 1; x++) {
        const idx = y * S_DIM + x;
        const gx = -lums[idx - S_DIM - 1] + lums[idx - S_DIM + 1]
          - 2 * lums[idx - 1] + 2 * lums[idx + 1]
          - lums[idx + S_DIM - 1] + lums[idx + S_DIM + 1];
        const gy = -lums[idx - S_DIM - 1] - 2 * lums[idx - S_DIM] - lums[idx - S_DIM + 1]
          + lums[idx + S_DIM - 1] + 2 * lums[idx + S_DIM] + lums[idx + S_DIM + 1];
        const absGx = Math.abs(gx);
        const absGy = Math.abs(gy);
        const mag = (absGx + absGy) * 0.25;
        if (x >= 12 && x <= 35 && y >= 12 && y <= 35) {
          cEdgeSum += mag; cGxSum += absGx; cGySum += absGy; cEdgeCnt++;
        } else if (x <= 5 || x >= 42 || y <= 5 || y >= 42) {
          bEdgeSum += mag; bEdgeCnt++;
        }
      }
    }

    const centerEdgeEnergy = cEdgeSum / Math.max(1, cEdgeCnt);
    const borderEdgeEnergy = bEdgeSum / Math.max(1, bEdgeCnt);
    const edgeRatio = centerEdgeEnergy / Math.max(0.8, borderEdgeEnergy);
    const directionalRatio = Math.max(cGxSum, cGySum) / Math.max(1, Math.min(cGxSum, cGySum));
    centerSats.sort((a, b) => a - b);
    const p85Sat = centerSats[Math.floor(centerSats.length * 0.85)] || 0;

    const colorDiff = Math.abs(cR / cCount - bR / bCount)
      + Math.abs(cG / cCount - bG / bCount)
      + Math.abs(cB / cCount - bB / bCount);
    const satDiff = Math.abs(cSat / cCount - bSat / bCount);
    const lumDiff = Math.abs(cMean - bMean);
    const stdDiff = centerStd - borderStd;
    const edgeSalient = centerEdgeEnergy >= borderEdgeEnergy * 1.28 + 1.4;
    const isUniformSurface = (edgeRatio < 1.24 && colorDiff < 22 && lumDiff < 12 && satDiff < 10 && stdDiff < 6.5);
    const isWoodGrain = (directionalRatio >= 2.05 && edgeRatio < 1.42 && colorDiff < 26 && lumDiff < 14);
    const hasSalientCenter = ((colorDiff >= 20) || (satDiff >= 10) || (lumDiff >= 11) || edgeSalient) && !isUniformSurface && !isWoodGrain;

    return {
      std: centerStd,
      centerStd,
      borderStd,
      edgeEnergy: centerEdgeEnergy,
      centerEdgeEnergy,
      borderEdgeEnergy,
      edgeRatio,
      directionalRatio,
      isUniformSurface,
      isWoodGrain,
      p85Sat,
      colorDiff,
      lumDiff,
      satDiff,
      hasSalientCenter
    };
  } catch (e) {
    return {
      std: 30, centerStd: 30, borderStd: 10,
      edgeEnergy: 12, centerEdgeEnergy: 12, borderEdgeEnergy: 4,
      edgeRatio: 3, directionalRatio: 1, isUniformSurface: false, isWoodGrain: false,
      p85Sat: 50, colorDiff: 30, lumDiff: 15, satDiff: 15, hasSalientCenter: true
    };
  }
}

export function hasEnoughVisualContrast(canvas) {
  const f = analyzeReticleForeground(canvas);
  const hasColorObj = f.p85Sat >= 32 && f.centerEdgeEnergy >= 4.2;
  const hasTextureObj = f.centerStd >= 15 && f.centerEdgeEnergy >= 5.5;
  const hasNeutralObj = (f.centerEdgeEnergy >= f.borderEdgeEnergy * 1.32 + 1.6 && f.centerEdgeEnergy >= 4.4)
    || (f.centerEdgeEnergy >= 5.0 && (f.colorDiff >= 12 || f.lumDiff >= 7 || f.centerStd >= 11.5));
  return hasColorObj || hasTextureObj || hasNeutralObj;
}

export async function scanUnifiedVisualFrame() {
  if (unifiedVisualBusy || !unifiedStream || !S.unifiedScannerRunning || isQuickSnapMode || S.hybridScannerContext === "FORM_BARCODE") return;
  const photoProducts = getShop().products.filter(p => !!p.photo);
  const matchesBox = document.getElementById("liveVisualMatchesBox");
  ensureUnifiedFloatingMatchesStyle(matchesBox);
  if (!photoProducts.length) {
    clearUnifiedVisualMatchesUI(false);
    return;
  }

  // v85 Smart Auto-Crop + Auto White-Balance Lighting Normalization
  const rawCanvas = captureCenterCropFromLiveVideo(260, 0.72);
  if (!rawCanvas) return;

  const now = Date.now();
  if (!hasEnoughVisualContrast(rawCanvas)) {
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
    const { canvas: aiCanvas } = prepareAiVisionCanvas(rawCanvas);
    const frameVisSig = computeVisualSignatureFromSource(aiCanvas);
    const frameHsvHist = computeHsvColorHistogram(aiCanvas);
    const frameAiEmb = S.aiVisionModel ? await extractAiEmbeddingAsync(aiCanvas) : null;
    if (!S.unifiedScannerRunning || isQuickSnapMode) return;
    lastUnifiedFrameSample = { visSig: frameVisSig, hsvHist: frameHsvHist, aiEmb: frameAiEmb, at: Date.now() };

    const scored = [];
    let anyNeedsBackfill = false;
    for (const p of photoProducts) {
      const { rawScore, aiScore, colorScore, usedAi, engine, needsBackfill } = scoreProductMultiAngle(p, frameVisSig, frameAiEmb, frameHsvHist);
      if (needsBackfill) { anyNeedsBackfill = true; continue; }
      scored.push({ p, score: Math.min(99, rawScore), aiScore, colorScore, usedAi, engine });
    }
    if (anyNeedsBackfill) backfillProductVisualEmbeddings();

    scored.sort((a, b) => b.score - a.score);

    // v86 Live 0.58x Inner-Core Fallback: when background changes sharply (borderline 46%-72%), re-score pure object core!
    if (frameAiEmb && scored.length > 0 && scored[0].aiScore >= 46 && scored[0].aiScore < 72) {
      const coreEmb = await extractInnerCoreEmbedding(rawCanvas);
      if (coreEmb && S.unifiedScannerRunning && !isQuickSnapMode) {
        lastUnifiedFrameSample.coreEmb = coreEmb;
        const limit = Math.min(20, scored.length);
        for (let k = 0; k < limit; k++) {
          const rc = scoreProductMultiAngle(scored[k].p, frameVisSig, coreEmb, frameHsvHist);
          if (rc.aiScore > scored[k].aiScore) {
            scored[k].aiScore = rc.aiScore;
            scored[k].score = Math.min(99, Math.max(scored[k].score, rc.rawScore));
          }
        }
        scored.sort((a, b) => b.score - a.score);
      }
    }

    // v85 Layer-2 Close-Match Tie-Breaker: tight center label crop resolves look-alike brand variants!
    if (frameAiEmb && scored.length >= 2 && scored[0].aiScore >= 57 && (scored[0].score - scored[1].score) < 6) {
      const labelEmb = await extractTightCenterLabelEmbedding(aiCanvas);
      if (labelEmb && S.unifiedScannerRunning && !isQuickSnapMode) {
        const finalists = Math.min(3, scored.length);
        for (let k = 0; k < finalists; k++) {
          const r2 = scoreProductMultiAngle(scored[k].p, frameVisSig, frameAiEmb, frameHsvHist, labelEmb);
          scored[k].score = Math.min(99, r2.rawScore);
          scored[k].aiScore = r2.aiScore;
        }
        scored.sort((a, b) => b.score - a.score);
      }
    }
    const best = scored[0];
    const second = scored[1];
    const margin = (best && second) ? (best.score - second.score) : 99;
    const isV3 = !!(best && best.engine === "mnv3");
    const isSingle = scored.length === 1;

    // v86 Zero-Dead-Zone Calibrated Thresholds
    const passesBest = best && (isV3
      ? (best.aiScore >= 57 && best.score >= 57 && (isSingle ? best.aiScore >= 59 : (margin >= 4 || best.aiScore >= 68)))
      : (best.usedAi
          ? (best.aiScore >= 61 && best.score >= 61 && (isSingle ? best.aiScore >= 63 : (margin >= 4 || best.aiScore >= 72)))
          : (best.score >= 84 && (isSingle || margin >= 5))));

    let confidentMatches = [];
    if (passesBest) {
      confidentMatches = scored
        .filter((m, idx) => idx === 0 || (
          (!best.usedAi || m.usedAi) &&
          m.score >= (isV3 ? 55 : 59) &&
          (best.score - m.score) <= 5 &&
          (!m.usedAi || m.aiScore >= (isV3 ? 55 : 59))
        ))
        .slice(0, 2);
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
    const actionText = S.hybridScannerContext === "BILL" ? "+ Bill" : "View →";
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

export function onLiveVisualMatchSelected(prodId) {
  const ctx = S.hybridScannerContext;
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  // Auto-Learn: save confirmed new background/angle (both full & inner-core) into product's multi-angle AI vault
  if (!S.isStaffMode && lastUnifiedFrameSample && (Date.now() - lastUnifiedFrameSample.at) <= 6000) {
    const learnEmbs = [];
    if (lastUnifiedFrameSample.aiEmb) learnEmbs.push(lastUnifiedFrameSample.aiEmb);
    if (lastUnifiedFrameSample.coreEmb) learnEmbs.push(lastUnifiedFrameSample.coreEmb);
    if (mergeProductAngleSample(prod, lastUnifiedFrameSample.visSig, learnEmbs.length ? learnEmbs : null, { hsvHist: lastUnifiedFrameSample.hsvHist, forceAdd: true })) {
      saveState();
    }
  }
  closeHybridScanner();
  if (ctx === "BILL") {
    if (S.activeViewName !== "billing") switchBottomTab("billing");
    addProductToCart(prod.id, 1, { isScan: true });
    speak(`${prod.name} bill mein jud gaya.`);
  } else {
    speak(`${prod.name} ka rate ${prod.sell} rupaye hai.`);
    openShopItemQuickModal(prod.id);
  }
}

/* ==================== 8. UNIFIED INLINE TOP SPLIT-SCREEN SCANNER (v65 CLEAN VIEWFINDER + SUPERMARKET SPEED + 1-HAND BOTTOM AI + HYBRID AUTO-PHOTO) ==================== */
let topUnifiedStream = null;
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
let topLastAddedBarcode = "";
let topLastAddedBarcodeAt = 0;
let topLastBarcodeSeenAt = 0;
let topSameCodeCleared = true;
let topScanFlashTimer = null;
let topBillLastVisualId = null;
let topBillAiStreakId = null;
let topBillAiStreakCount = 0;
let topBillAiCooldowns = {};
let topBillStickyMatchesUntil = 0;
let topBillLastRenderedMatchIds = "";
let topBillScoreHistory = {};
let topBillIsQuickSnapMode = false;
let topBillIsFullscreenSnap = false;
let topBillQuickSnapBarcode = "";
let topBillLookupToken = 0;
let topBillPendingTimer = null;
let topBillCountdownTimer = null;
let topBillUnknownCooldowns = {};
let topBillPreloadedInfo = null;

// Stage 2B Smooth Option-1 Unknown Object State (1.05s Steady Hold + Instant Auto-Hide When Product Removed!)
let topBillUnknownAnchorSig = null;
let topBillUnknownPrevSig = null;
let topBillUnknownShownSig = null;
let topBillUnknownSteadySince = 0;
let topBillUnknownPromptVisible = false;
let topBillUnknownStickyUntil = 0;
let topBillUnknownEmptyStreak = 0;
let topBillUnknownGoneStreak = 0;
let topBillUnknownDismissUntil = 0;
let topBillManualDismissUntil = 0;
let topBillShutterBusy = false;
let topBillJustAddedHideUntil = {};
let topBillUnknownAiChecks = 0;
let topBillLastFrameSig = null;

export function syncTopBillBottomAiDockVisibility() {
  const dock = document.getElementById("topBillBottomAiDock");
  const matches = document.getElementById("topBillVisualMatches");
  const pill = document.getElementById("topBillUnknownAutoPill");
  if (!dock) return;
  const hasMatches = !!(matches && matches.style.display !== "none" && matches.children.length > 0);
  // Strict 3-State Mutex: NEVER allow Click Photo pill to appear alongside a Match Suggestion chip!
  if (hasMatches && pill) {
    pill.classList.remove("is-visible");
    pill.style.display = "none";
  }
  const hasPill = !hasMatches && !!(pill && pill.classList.contains("is-visible") && pill.style.display !== "none");
  dock.style.display = (S.topScannerRunning && !topBillIsFullscreenSnap && (hasMatches || hasPill)) ? "flex" : "none";
}

export function flashTopBillReticleMatch() {
  const reticle = document.getElementById("topBillReticleBox");
  if (!reticle) return;
  clearTimeout(topScanFlashTimer);
  reticle.classList.remove("is-new-product");
  reticle.classList.add("is-match-flash");
  topScanFlashTimer = setTimeout(() => {
    reticle.classList.remove("is-match-flash");
  }, 520);
}

export function setTopBillHudStatus(text, isMatchFlash = false) {
  if (isMatchFlash) flashTopBillReticleMatch();
  const el = document.getElementById("topScanStatusText");
  if (!el) return;
  el.innerText = text;
}

export function resetTopBillUnknownObjectState(setCooldownMs = 0) {
  topBillUnknownAnchorSig = null;
  topBillUnknownPrevSig = null;
  topBillUnknownShownSig = null;
  topBillUnknownSteadySince = 0;
  topBillUnknownAiChecks = 0;
  topBillUnknownPromptVisible = false;
  topBillUnknownStickyUntil = 0;
  topBillUnknownEmptyStreak = 0;
  topBillUnknownGoneStreak = 0;
  if (setCooldownMs > 0) {
    topBillUnknownDismissUntil = Math.max(topBillUnknownDismissUntil, Date.now() + setCooldownMs);
  }
  const pill = document.getElementById("topBillUnknownAutoPill");
  const badge = document.getElementById("topScanNewProdBadge");
  const reticle = document.getElementById("topBillReticleBox");
  if (pill) {
    pill.classList.remove("is-visible");
    pill.style.display = "none";
  }
  if (badge) badge.style.display = "none";
  if (reticle) reticle.classList.remove("is-new-product");
  syncTopBillBottomAiDockVisibility();
}

export function handleTopBillUnknownEmptyFrame(now) {
  topBillUnknownAnchorSig = null;
  topBillUnknownPrevSig = null;
  topBillUnknownSteadySince = 0;
  topBillUnknownAiChecks = 0;
  // Instant 1-frame reset when product is removed from reticle (zero sticky red corners!)
  if (topBillUnknownPromptVisible) {
    resetTopBillUnknownObjectState(0);
  }
}

export function showTopBillUnknownAutoPill() {
  if (S.isStaffMode || !S.topScannerRunning || topBillIsQuickSnapMode || topBillIsFullscreenSnap) return;
  // Strict 3-State Mutex: never show Click Photo while a known product suggestion chip is visible
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (topBillLastVisualId || (matchesStrip && matchesStrip.style.display !== "none" && matchesStrip.children.length > 0)) {
    return;
  }
  const pill = document.getElementById("topBillUnknownAutoPill");
  if (!pill) return;

  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
  topBillUnknownPromptVisible = true;
  topBillUnknownShownSig = topBillUnknownAnchorSig ? topBillUnknownAnchorSig.slice() : null;
  topBillUnknownStickyUntil = Date.now() + 2000;
  topBillUnknownEmptyStreak = 0;
  topBillUnknownGoneStreak = 0;
  pill.style.display = "block";
  pill.classList.add("is-visible");

  const badge = document.getElementById("topScanNewProdBadge");
  const reticle = document.getElementById("topBillReticleBox");
  if (badge) badge.style.display = "inline-flex";
  if (reticle) {
    reticle.classList.remove("is-match-flash");
    reticle.classList.add("is-new-product");
  }

  syncTopBillBottomAiDockVisibility();
  playUiTick();
}

export async function onTopBillUnknownPillClick() {
  if (S.isStaffMode || !S.topScannerRunning || topBillShutterBusy) return;
  // v67 Direct 1-Tap Instant Capture: Snap live frame immediately & open Add Product (zero extra camera screen!)
  resetTopBillUnknownObjectState(0);
  await onTopBillShutterClick();
}

export function dismissTopBillUnknownObject(ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  tapHaptic();
  playUiTick();
  topBillManualDismissUntil = Date.now() + 4000;
  resetTopBillUnknownObjectState(4000);
  topBillStickyMatchesUntil = 0;
  topBillLastVisualId = null;
  topBillLastRenderedMatchIds = "";
}

export function hideTopBillCountdownOverlay() {
  clearTimeout(topBillCountdownTimer);
  topBillCountdownTimer = null;
  const ov = document.getElementById("topBillCountdownOverlay");
  const fill = document.getElementById("topBillCountdownBarFill");
  if (ov) ov.style.display = "none";
  if (fill) fill.classList.remove("is-filling", "is-draining");
}

export function resetTopBillQuickSnapUI(resetHud = false) {
  clearTimeout(topBillPendingTimer);
  topBillPendingTimer = null;
  hideTopBillCountdownOverlay();
  resetTopBillUnknownObjectState(0);
  topBillIsQuickSnapMode = false;
  topBillIsFullscreenSnap = false;
  topBillQuickSnapBarcode = "";
  topBillPreloadedInfo = null;
  document.body.classList.remove("top-scanner-fullscreen");

  const reticle = document.getElementById("topBillReticleBox");
  const fsShutter = document.getElementById("topBillFsShutterBtn");
  const fsSkip = document.getElementById("topFsSkipBtn");
  const fsLockedPill = document.getElementById("topBillFsLockedBarcodePill");

  if (reticle) reticle.classList.remove("barcode-locked");
  if (fsShutter) fsShutter.classList.remove("pulse-shutter");
  if (fsSkip) fsSkip.style.display = "inline-flex";
  if (fsLockedPill) fsLockedPill.style.display = "none";
  syncTopBillBottomAiDockVisibility();
}

export function enterTopBillFullscreenSnapMode(isManualNoBarcode = false) {
  if (!S.topScannerRunning || !topUnifiedStream) return;
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  hideTopBillCountdownOverlay();
  resetTopBillUnknownObjectState(0);
  clearTimeout(topBillPendingTimer);
  topBillPendingTimer = null;

  topBillIsQuickSnapMode = true;
  topBillIsFullscreenSnap = true;
  if (isManualNoBarcode) {
    topBillQuickSnapBarcode = "";
    topBillPreloadedInfo = null;
  }

  // Smoothly reset zoom to 1x so full product front fits cleanly in the frame
  if (topUnifiedZoomLevel !== 1) {
    setTopBillUnifiedZoom(1, true);
  }

  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
  syncTopBillBottomAiDockVisibility();

  const fsSkip = document.getElementById("topFsSkipBtn");
  const fsShutter = document.getElementById("topBillFsShutterBtn");
  const fsLockedPill = document.getElementById("topBillFsLockedBarcodePill");
  const fsLockedTxt = document.getElementById("topBillFsLockedCodeText");
  if (fsSkip) fsSkip.style.display = "inline-flex";
  if (fsShutter) fsShutter.classList.add("pulse-shutter");
  if (fsLockedPill && fsLockedTxt) {
    if (topBillQuickSnapBarcode) {
      fsLockedTxt.innerText = topBillQuickSnapBarcode;
      fsLockedPill.style.display = "inline-flex";
    } else {
      fsLockedPill.style.display = "none";
    }
  }

  document.body.classList.add("top-scanner-fullscreen");
  updateTopBillUnifiedZoomUI(topUnifiedZoomLevel);
  const fsTorch = document.getElementById("topFsTorchBtn");
  if (fsTorch) fsTorch.classList.toggle("active", topTorchOn);
}

export function exitTopBillFullscreenSnapMode(resumeScan = true) {
  tapHaptic();
  playUiTick();
  if (topBillQuickSnapBarcode) {
    topBillUnknownCooldowns[topBillQuickSnapBarcode] = Date.now();
  }
  topBillLookupToken++;
  resetBarcodeStability("TOP");
  resetTopBillQuickSnapUI(resumeScan);
  topBillUnknownDismissUntil = Date.now() + 2500;
}

export function openTopBillManualPhotoSnap() {
  tapHaptic();
  playUiTick();
  enterTopBillFullscreenSnapMode(true);
}

export function dismissTopBillPendingBarcode(ev) {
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

export function updateTopBillUnifiedZoomUI(level) {
  topUnifiedZoomLevel = level;
  [1, 2, 3].forEach(z => {
    const b = document.getElementById("topUniZoom" + z + "Btn");
    if (b) b.classList.toggle("active", z === level);
    const fb = document.getElementById("topFsZoom" + z + "Btn");
    if (fb) fb.classList.toggle("active", z === level);
  });
}

export async function setTopBillUnifiedZoom(level, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  updateTopBillUnifiedZoomUI(level);
  const track = topUnifiedStream ? topUnifiedStream.getVideoTracks()[0] : null;
  if (track) {
    await applySmartTrackFocusAndZoom(track, level);
  }
}

export async function triggerTopBillScannerTapFocus() {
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
        }, 260);
      }
    }
  } catch (e) {}
}

export function toggleTopSplitScanner() {
  tapHaptic();
  playUiTick();
  if (S.topScannerRunning) closeTopSplitScanner();
  else openTopSplitScanner();
}

const TOP_SCANNER_ICON_SVG = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"></path><path d="M17 3h2a2 2 0 0 1 2 2v2"></path><path d="M21 17v2a2 2 0 0 1-2 2h-2"></path><path d="M7 21H5a2 2 0 0 1-2-2v-2"></path><line x1="7" y1="8" x2="7" y2="16"></line><line x1="11" y1="8" x2="11" y2="16"></line><line x1="15" y1="8" x2="15" y2="16"></line><line x1="17" y1="8" x2="17" y2="16"></line></svg>`;
const TOP_SCANNER_CLOSE_SVG = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

let spotlightSavedScrollY = null;

export function syncSpotlightScrollLock() {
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

export function syncTopScannerFabAndFocus(isOpen) {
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

export function openTopSplitScanner() {
  stopDirectVoiceBilling();
  closeHybridScanner();
  prewarmBillingAiVision();
  initBarcodeWasmWorker();
  resetTopBillQuickSnapUI();
  const fbBar = document.getElementById("topScanFallbackBar");
  if (fbBar) fbBar.style.display = "none";
  const box = document.getElementById("topSplitScannerBox");
  if (box) box.style.display = "flex";
  syncTopScannerFabAndFocus(true);
  startTopBillUnifiedEngine(1);
}

export function retryTopBillScannerCamera() {
  tapHaptic();
  playUiTick();
  const fbBar = document.getElementById("topScanFallbackBar");
  if (fbBar) fbBar.style.display = "none";
  startTopBillUnifiedEngine(topUnifiedZoomLevel || 1);
}

export function retryFullScannerCamera() {
  tapHaptic();
  playUiTick();
  const fbBox = document.getElementById("fsScanFallbackBox");
  if (fbBox) fbBox.style.display = "none";
  startUnifiedCameraEngine(unifiedZoomLevel || 1);
}

export async function lookupManualBarcodeIntoProductModal(code) {
  const token = ++S.activeBarcodeLookupToken;
  const setBanner = (cls, htmlStr) => {
    const prodMod = document.getElementById("productModal");
    if (!prodMod || !prodMod.classList.contains("open") || S.editingProdId) return;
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
  if (token !== S.activeBarcodeLookupToken) return;
  const prodMod = document.getElementById("productModal");
  if (!prodMod || !prodMod.classList.contains("open") || S.editingProdId) return;
  if (normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value) !== code) return;

  if (info && info.name) {
    const nameEl = document.getElementById("prodNameInput");
    if (nameEl && !nameEl.value.trim()) nameEl.value = info.name;
    const sellEl = document.getElementById("prodSellInput");
    if (sellEl && !sellEl.value.trim() && info.price > 0) sellEl.value = String(info.price);
    if (info.imageUrl && !S.tempProdPhoto) {
      S.tempProdPhoto = info.imageUrl;
      const prev = document.getElementById("prodPhotoPreview");
      const sImg = safeImageUrl(info.imageUrl);
      if (prev && sImg) prev.innerHTML = `<img src="${escapeHtml(sImg)}" />`;
      document.getElementById("prodPhotoThumbLabel")?.classList.add("has-photo");
    }
    setBanner("found", `<span>✅ Auto-detected: <strong>${escapeHtml(info.name)}</strong></span>`);
  } else {
    const photoBtnHtml = S.tempProdPhoto ? "" : `<button type="button" class="mini-btn wa" style="padding:5px 9px; font-size:11px; white-space:nowrap;" onclick="triggerProductModalCamera()">📸 Photo</button>`;
    setBanner("manual", `<span>Barcode locked: <strong>${escapeHtml(code)}</strong> • Naam aur Rate daalein</span>${photoBtnHtml}`);
  }
}

export function handleManualBarcodeSubmitted(rawCode, ctx = "BILL", prevHybridCtx = "SHOP") {
  const clean = normalizeBarcodeStr(rawCode);
  if (!clean) return;
  tapHaptic();

  // Case 1: Linking barcode directly into an open Add / Edit Product form
  if (ctx !== "BILL" && prevHybridCtx === "FORM_BARCODE") {
    playMarimbaScanMatch();
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = clean;
    S.tempProdBarcode = clean;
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
      if (S.activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(matched.id, 1, { isScan: true });
      if (S.topScannerRunning) flashTopBillReticleMatch();
      speak(`${matched.name} added to bill.`);
      return;
    }
    if (S.isStaffMode) {
      playUndoTone();
      speak("Item not found in store. Only Store Owner can add new products.");
      return;
    }
    if (S.topScannerRunning) closeTopSplitScanner();
    playAttentionBell();
    openProductModal(null, clean, {
      scannedCode: clean,
      checkingOnline: navigator.onLine,
      dataFound: false,
      origin: "BILL_SCAN"
    });
    lookupManualBarcodeIntoProductModal(clean);
    return;
  }

  // Case 3: My Shop Scanner -> Manual Barcode Entry
  if (matched) {
    playMarimbaScanMatch();
    openShopItemQuickModal(matched.id);
    return;
  }
  if (S.isStaffMode) {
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

export function promptManualBarcodeEntry(ctx = "BILL") {
  tapHaptic();
  playUiTick();
  const isBill = ctx === "BILL";
  const prevHybridCtx = S.hybridScannerContext;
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

export function stopTopBillUnifiedEnginesOnly() {
  S.topScannerRunning = false;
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
  topBillLastFrameSig = null;
  topBillManualDismissUntil = 0;
  topLastAddedBarcode = "";
  topLastAddedBarcodeAt = 0;
  topLastBarcodeSeenAt = 0;
  topSameCodeCleared = true;
  resetBarcodeStability("TOP");
  resetTopBillUnknownObjectState(0);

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
  const fsTBtn = document.getElementById("topFsTorchBtn");
  if (fsTBtn) fsTBtn.classList.remove("active");
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
  syncTopBillBottomAiDockVisibility();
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

export function closeTopSplitScanner() {
  topBillLookupToken++;
  clearTimeout(topScanFlashTimer);
  resetTopBillQuickSnapUI();
  stopTopBillUnifiedEnginesOnly();
  const box = document.getElementById("topSplitScannerBox");
  if (box) box.style.display = "none";
  document.body.classList.remove("top-scanner-fullscreen");
  syncTopScannerFabAndFocus(false);
}

export async function toggleTopScannerTorch() {
  if (!topUnifiedStream) return;
  const track = topUnifiedStream.getVideoTracks()[0];
  if (!track || !track.applyConstraints) return;
  try {
    topTorchOn = !topTorchOn;
    await track.applyConstraints({ advanced: [{ torch: topTorchOn }] });
    const tBtn = document.getElementById("topTorchBtn");
    if (tBtn) tBtn.classList.toggle("active", topTorchOn);
    const fsTBtn = document.getElementById("topFsTorchBtn");
    if (fsTBtn) fsTBtn.classList.toggle("active", topTorchOn);
  } catch (e) {}
}

export async function startTopBillUnifiedEngine(initialZoom = 1) {
  stopTopBillUnifiedEnginesOnly();
  S.topScannerRunning = true;
  topUnifiedNativeTick = 0;
  topUnifiedZxingTick = 0;
  topBillUnknownDismissUntil = Date.now() + 900; // Brief settle grace right after camera opens
  updateTopBillUnifiedZoomUI(initialZoom);

  const bootShimmer = document.getElementById("topScanBootShimmer");
  if (bootShimmer) bootShimmer.style.display = "flex";
  const videoEl = document.getElementById("topBillUnifiedVideo");
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return;
    }
    try {
      topUnifiedStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });
    } catch (e1) {
      topUnifiedStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    if (!S.topScannerRunning) {
      stopTopBillUnifiedEnginesOnly();
      return;
    }

    if (videoEl) {
      videoEl.srcObject = topUnifiedStream;
      await videoEl.play().catch(() => {});
    }
    if (bootShimmer) bootShimmer.style.display = "none";

    const track = topUnifiedStream.getVideoTracks()[0];
    await applySmartTrackFocusAndZoom(track, initialZoom);
  } catch (e) {
    const errText = String(e && (e.name || e.message || e) || "");
    const msg = /NotAllowedError|PermissionDenied/i.test(errText)
      ? "Camera permission blocked • Allow camera or type code"
      : "Camera unavailable • Retry or type barcode manually";
    const fbBar = document.getElementById("topScanFallbackBar");
    const fbMsg = document.getElementById("topScanFallbackMsg");
    if (bootShimmer) bootShimmer.style.display = "none";
    if (fbMsg) fbMsg.innerText = msg;
    if (fbBar) fbBar.style.display = "flex";
    return;
  }

  const fbBarOk = document.getElementById("topScanFallbackBar");
  if (fbBarOk) fbBarOk.style.display = "none";

  // 1A. Supermarket-Speed Native Hardware BarcodeDetector (120ms, GPU zero-copy!)
  const nativeDet = getUnifiedBarcodeDetector();
  if (nativeDet) {
    topUnifiedBarcodeTimer = setInterval(scanTopBillBarcodeNativeFrame, 120);
  }

  // 1B. Lightweight zxing-cpp WASM Assist (800ms @ 520px when native exists -> zero UI lag; 160ms when primary)
  ensureSecondaryBarcodeEngineReady().then((eng) => {
    if (eng && S.topScannerRunning) {
      clearInterval(topUnifiedZxingTimer);
      const intervalMs = eng === "WASM" ? (nativeDet ? 800 : 160) : (nativeDet ? 1150 : 280);
      topUnifiedZxingTimer = setInterval(scanTopBillBarcodeFallbackFrame, intervalMs);
    }
  });

  // 2. Snappy 240ms Full-1280 MobileNetV3-Large Visual Recognition + Reliable Unknown Object Detector
  ensureAiVisionModelLoaded().then(async (model) => {
    if (model) await backfillProductVisualEmbeddings();
  });

  clearInterval(topUnifiedVisualTimer);
  topUnifiedVisualTimer = setInterval(scanTopBillVisualFrame, 240);
}

export async function scanTopBillBarcodeNativeFrame() {
  if (topUnifiedBarcodeBusy || !S.topScannerRunning || !topUnifiedStream || topBillIsQuickSnapMode || topBillIsFullscreenSnap) return;
  const videoEl = document.getElementById("topBillUnifiedVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  const det = getUnifiedBarcodeDetector();
  if (!det) return;

  topUnifiedBarcodeBusy = true;
  try {
    topUnifiedNativeTick++;
    // 2 out of 3 frames: zero-copy full video read (instant angled/edge lock); 1 out of 3: center crop (tiny/curved codes)
    const target = (topUnifiedNativeTick % 4 !== 0)
      ? videoEl
      : (buildContrastBarcodeCanvas(videoEl, 0.86, 0.56, 640, 0.50, true) || videoEl);

    const results = await det.detect(target);
    const now = Date.now();
    if (results && results.length > 0 && results[0].rawValue) {
      const stableCode = verifyBarcodeStability(results[0].rawValue, "TOP");
      if (stableCode) {
        maybeAcceptTopBillBarcode(stableCode, now);
      }
    } else if (topLastAddedBarcode && (now - topLastBarcodeSeenAt) >= 850) {
      topSameCodeCleared = true;
    }
  } catch (e) {}
  topUnifiedBarcodeBusy = false;
}

export async function scanTopBillBarcodeFallbackFrame() {
  if (topUnifiedZxingBusy || !S.topScannerRunning || !topUnifiedStream || topBillIsQuickSnapMode || topBillIsFullscreenSnap) return;
  if (!barcodeWasmReady && !unifiedFallbackQr) return;
  const videoEl = document.getElementById("topBillUnifiedVideo");
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;

  topUnifiedZxingBusy = true;
  try {
    topUnifiedZxingTick++;
    const isBand = (topUnifiedZxingTick % 2 === 1);
    const maxW = getUnifiedBarcodeDetector() ? 520 : 680;
    const enhanced = buildContrastBarcodeCanvas(
      videoEl,
      isBand ? 0.90 : 0.80,
      isBand ? 0.54 : 0.78,
      maxW,
      0.50,
      false
    );
    if (!enhanced) return;

    const sentAt = Date.now();
    const decoded = await decodeCanvasBestSecondaryEngine(enhanced, "bill_barcode.jpg");
    const now = Date.now();
    // Stale-Frame Guard: discard late worker decodes (>420ms old) so removing a product NEVER causes a phantom add!
    if ((now - sentAt) > 420) return;

    if (decoded && S.topScannerRunning && !topBillIsQuickSnapMode && !topBillIsFullscreenSnap) {
      const stableCode = verifyBarcodeStability(decoded, "TOP");
      if (stableCode) {
        maybeAcceptTopBillBarcode(stableCode, now, true);
      }
    } else if (topLastAddedBarcode && (now - topLastBarcodeSeenAt) >= 850) {
      topSameCodeCleared = true;
    }
  } catch (e) {
    // No barcode in frame — expected
  } finally {
    topUnifiedZxingBusy = false;
  }
}

export function captureTopBillCenterCrop(outSize = 224, cropRatio = 0.62) {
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

// Supermarket POS Anti-Repeat Gate:
// - Different barcode -> instant (280ms)
// - Same barcode held continuously -> ZERO duplicate machine-gun adds!
export function maybeAcceptTopBillBarcode(stableCode, now = Date.now(), fromAsyncWorker = false) {
  const isKnown = !!findProductByBarcode(stableCode);
  if (isKnown && stableCode === topLastAddedBarcode) {
    topLastBarcodeSeenAt = now;
    if (!topSameCodeCleared || (now - topLastAddedBarcodeAt) < 1600) {
      return;
    }
  }
  const minGap = (stableCode === topLastAddedBarcode) ? 1600 : 300;
  if ((now - topScanCooldown) < minGap) return;

  // Live-Presence Guard for async worker decodes: verify product is still physically in front of camera (blocks phantom adds on empty desk!)
  if (fromAsyncWorker) {
    const liveFrame = captureTopBillCenterCrop(96, 0.72);
    if (!liveFrame || !hasEnoughVisualContrast(liveFrame)) {
      return;
    }
  }

  topScanCooldown = now;
  if (isKnown) {
    topLastAddedBarcode = stableCode;
    topLastAddedBarcodeAt = now;
    topLastBarcodeSeenAt = now;
    topSameCodeCleared = false;
  }
  handleTopBarcodeScanned(stableCode);
}

export async function handleTopBarcodeScanned(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code) return;
  tapHaptic();

  // Any barcode read immediately cancels Stage 2B steady unknown-object hold
  resetTopBillUnknownObjectState(4500);

  const matched = findProductByBarcode(code);
  if (matched) {
    const nowMatch = Date.now();
    topBillLookupToken++;
    topBillAiCooldowns[matched.id] = nowMatch + 6000;
    topBillJustAddedHideUntil[matched.id] = nowMatch + 6000;
    topBillUnknownDismissUntil = Math.max(topBillUnknownDismissUntil, nowMatch + 5200);
    topBillAiStreakId = null;
    topBillAiStreakCount = 0;
    topBillStickyMatchesUntil = 0;
    topBillLastVisualId = null;
    topBillLastRenderedMatchIds = "";
    const mStrip = document.getElementById("topBillVisualMatches");
    if (mStrip) {
      mStrip.style.display = "none";
      mStrip.innerHTML = "";
    }
    if (topBillIsQuickSnapMode) resetTopBillQuickSnapUI(false);
    addProductToCart(matched.id, 1, { isScan: true });
    flashTopBillReticleMatch();
    syncTopBillBottomAiDockVisibility();
    return;
  }

  // Cooldown same unknown code for 5.5s
  const now = Date.now();
  if (topBillUnknownCooldowns[code] && (now - topBillUnknownCooldowns[code]) < 5500) {
    return;
  }
  topBillUnknownCooldowns[code] = now;

  // Staff Mode security: Staff cannot add new unknown catalog items from billing scanner
  if (S.isStaffMode) {
    playUndoTone();
    speak("Item not found in store. Only Store Owner can add new products.");
    return;
  }

  // Stage 1 Unknown Barcode -> Freeze Code + Double-Bell Chime + Clean Center Progress Card (2s) -> Full-Screen Photo Camera!
  playAttentionBell();
  clearTimeout(topBillPendingTimer);
  hideTopBillCountdownOverlay();
  topBillIsQuickSnapMode = true;
  topBillQuickSnapBarcode = code;
  topBillPreloadedInfo = null;

  const token = ++topBillLookupToken;
  const reticle = document.getElementById("topBillReticleBox");
  const matchesStrip = document.getElementById("topBillVisualMatches");

  if (reticle) reticle.classList.add("barcode-locked");
  if (matchesStrip) { matchesStrip.style.display = "none"; matchesStrip.innerHTML = ""; }
  syncTopBillBottomAiDockVisibility();

  // Show clean Unknown Barcode Alert Card with 2s left-to-right progress bar & automatic full-screen photo camera jump
  const cdOv = document.getElementById("topBillCountdownOverlay");
  const cdChip = document.getElementById("topBillCountdownCodeChip");
  const cdFill = document.getElementById("topBillCountdownBarFill");
  if (cdChip) {
    cdChip.innerText = code;
    cdChip.style.display = "inline-flex";
  }
  if (cdOv) cdOv.style.display = "flex";
  if (cdFill) {
    cdFill.classList.remove("is-filling", "is-draining");
    void cdFill.offsetWidth;
    cdFill.classList.add("is-filling");
  }
  clearTimeout(topBillCountdownTimer);
  topBillCountdownTimer = setTimeout(() => {
    if (S.topScannerRunning && topBillIsQuickSnapMode && topBillQuickSnapBarcode === code && !topBillIsFullscreenSnap) {
      enterTopBillFullscreenSnapMode(false);
    }
  }, 2000);

  // Silent background lookup pre-fills Name in the full Add Product form
  const prefix7 = code.slice(0, 7);
  if (INDIAN_BARCODE_PREFIXES[prefix7]) {
    topBillPreloadedInfo = { name: INDIAN_BARCODE_PREFIXES[prefix7], price: "", unit: "Pcs", imageUrl: "" };
    return;
  }

  const info = await fetchUniversalBarcodeData(code);
  if (token !== topBillLookupToken) return;
  if (!S.topScannerRunning || !topBillIsQuickSnapMode || topBillQuickSnapBarcode !== code) return;

  if (info && info.name) {
    topBillPreloadedInfo = info;
  }
}

export async function onTopBillShutterClick() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  if (topBillShutterBusy) return;
  topBillShutterBusy = true;

  const fsShutter = document.getElementById("topBillFsShutterBtn");
  const inlineShutter = document.getElementById("topBillUnknownShutterBtn");
  const setBurstLabel = (topTxt, mainTxt, active) => {
    [fsShutter, inlineShutter].forEach(btn => {
      if (!btn) return;
      btn.classList.toggle("v85-burst-active", !!active);
      const sp = btn.querySelector("span > span");
      const st = btn.querySelector("span > strong");
      if (sp) sp.innerText = topTxt;
      if (st) st.innerText = mainTxt;
    });
  };

  try {
    tapHaptic();
    playAddChime();
    topBillLookupToken++;
    const lockedCode = topBillIsQuickSnapMode ? topBillQuickSnapBarcode : "";
    const preInfo = topBillPreloadedInfo;

    setBurstLabel("Hold", "1/3", true);

    const hiResCanvas = captureTopBillCenterCrop(640, 0.78);
    let capturedSmartReadUrl = "";
    if (hiResCanvas) {
      try { capturedSmartReadUrl = hiResCanvas.toDataURL("image/jpeg", 0.84); } catch (e) {}
    }

    // Frame 1: Display Clean Crop (320px WebP) + Smart Tight-Cropped Normalized AI Multi-View + 3-Frame Burst
    const rawFrame = captureTopBillCenterCrop(360, 0.72);
    let capturedUrl = "";
    let capturedVis = null;
    let capturedHsv = null;
    let capturedEmb = [];

    if (rawFrame) {
      const cleanDisp = renderCleanDisplayProductCanvas(rawFrame, 320);
      capturedUrl = encodeCanvasSmartWebp(cleanDisp, 0.76);

      const { canvas: normAiCanvas } = prepareAiVisionCanvas(rawFrame);
      capturedVis = computeVisualSignatureFromSource(normAiCanvas);
      capturedHsv = computeHsvColorHistogram(normAiCanvas);
      if (S.aiVisionModel) {
        capturedEmb = await extractMultiViewAiEmbeddings(rawFrame);
        capturedEmb = await collectSmartBurstEmbeddings(
          captureTopBillCenterCrop,
          capturedEmb,
          (step, tot, cue) => {
            setBurstLabel(cue || "Tilt", `${step}/${tot}`, true);
            tapHaptic(8);
          }
        );
      }
    }

    setBurstLabel("Smart", "Done ✓", true);
    closeTopSplitScanner();
    // Always open the FULL Add Product form (Photo + Name + Selling Price + Buy Price + Stock + Barcode)
    openProductModal(null, lockedCode, {
      scannedCode: lockedCode,
      autoName: preInfo ? (preInfo.name || "") : "",
      autoSell: preInfo ? (preInfo.price || "") : "",
      autoUnit: preInfo ? (preInfo.unit || "Pcs") : "Pcs",
      autoImageUrl: capturedUrl || (preInfo ? (preInfo.imageUrl || "") : ""),
      autoSmartReadUrl: capturedSmartReadUrl || capturedUrl,
      autoVisSig: capturedVis,
      autoHsvHist: capturedHsv,
      autoAiEmb: capturedEmb.length ? capturedEmb : null,
      photoCaptured: !!capturedUrl,
      dataFound: !!(preInfo && preInfo.name),
      checkingOnline: !!(lockedCode && !(preInfo && preInfo.name)),
      origin: "BILL_SCAN"
    });
    if (lockedCode && !(preInfo && preInfo.name)) {
      lookupManualBarcodeIntoProductModal(lockedCode);
    }
  } finally {
    topBillShutterBusy = false;
    setBurstLabel("Click", "Photo", false);
  }
}

export function skipTopBillQuickSnap() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  tapHaptic();
  playUiTick();
  const lockedCode = topBillQuickSnapBarcode;
  const preInfo = topBillPreloadedInfo;
  closeTopSplitScanner();
  // Skip Photo ALSO opens the SAME consistent FULL Add Product form (blank photo, barcode locked)
  openProductModal(null, lockedCode, {
    scannedCode: lockedCode,
    autoName: preInfo ? (preInfo.name || "") : "",
    autoSell: preInfo ? (preInfo.price || "") : "",
    autoUnit: preInfo ? (preInfo.unit || "Pcs") : "Pcs",
    autoImageUrl: preInfo ? (preInfo.imageUrl || "") : "",
    photoCaptured: false,
    dataFound: !!(preInfo && preInfo.name),
    checkingOnline: !!(lockedCode && !(preInfo && preInfo.name)),
    origin: "BILL_SCAN"
  });
  if (lockedCode && !(preInfo && preInfo.name)) {
    lookupManualBarcodeIntoProductModal(lockedCode);
  }
}

// v86 Sobel Foreground Detector (rejects bare wooden tables / cloth grain while detecting white/colored products cleanly!)
export function hasRealProductInReticle(canvas) {
  const f = analyzeReticleForeground(canvas);
  if (f.isUniformSurface || f.isWoodGrain || !f.hasSalientCenter) return false;
  const hasColorObj = f.p85Sat >= 34 && f.centerEdgeEnergy >= 4.6 && (f.colorDiff >= 18 || f.edgeRatio >= 1.24);
  const hasTextureObj = f.centerStd >= 16 && f.centerEdgeEnergy >= 6.0 && (f.edgeRatio >= 1.25 || f.colorDiff >= 20 || f.lumDiff >= 11);
  const hasNeutralObj = (f.centerEdgeEnergy >= f.borderEdgeEnergy * 1.35 + 1.8 && f.centerEdgeEnergy >= 4.8)
    || (f.centerEdgeEnergy >= 5.4 && (f.colorDiff >= 18 || f.lumDiff >= 10));
  return hasColorObj || hasTextureObj || hasNeutralObj;
}

export function trackTopBillSteadyUnknownObject(canvas, frameVisSig, now, aiEvaluated = true) {
  if (S.isStaffMode || !S.topScannerRunning || topBillIsQuickSnapMode || topBillIsFullscreenSnap) {
    resetTopBillUnknownObjectState(0);
    return;
  }
  if (now < topBillManualDismissUntil || now < topBillUnknownDismissUntil) return;

  if (!hasRealProductInReticle(canvas)) {
    handleTopBillUnknownEmptyFrame(now);
    return;
  }

  // If New Product pill is already visible, hide on Frame 1 the instant object moves/changes!
  if (topBillUnknownPromptVisible) {
    const simShown = topBillUnknownShownSig ? compareVisualSignatures(topBillUnknownShownSig, frameVisSig) : 100;
    if (simShown < 76) {
      resetTopBillUnknownObjectState(0);
      return;
    }
    topBillUnknownGoneStreak = 0;
    topBillUnknownEmptyStreak = 0;
    topBillUnknownStickyUntil = now + 1500;
    topBillUnknownPrevSig = frameVisSig;
    return;
  }

  if (!topBillUnknownAnchorSig) {
    topBillUnknownAnchorSig = frameVisSig;
    topBillUnknownPrevSig = frameVisSig;
    topBillUnknownSteadySince = now;
    topBillUnknownAiChecks = aiEvaluated ? 1 : 0;
    return;
  }

  const simAnchor = compareVisualSignatures(topBillUnknownAnchorSig, frameVisSig);
  const simPrev = compareVisualSignatures(topBillUnknownPrevSig, frameVisSig);
  topBillUnknownPrevSig = frameVisSig;

  if (simAnchor < 74 || simPrev < 76) {
    topBillUnknownAnchorSig = frameVisSig;
    topBillUnknownSteadySince = now;
    topBillUnknownAiChecks = aiEvaluated ? 1 : 0;
    return;
  }

  if (aiEvaluated) topBillUnknownAiChecks++;

  // Confirm 2 AI passes returned 0 match AND object stayed steady for ~850ms -> fast & reliable New Product Prompt!
  const minAiPasses = aiEvaluated ? 2 : 0;
  if (topBillUnknownAiChecks >= minAiPasses && (now - topBillUnknownSteadySince) >= 850) {
    showTopBillUnknownAutoPill();
  }
}

export async function scanTopBillVisualFrame() {
  if (topUnifiedVisualBusy || !topUnifiedStream || !S.topScannerRunning || topBillIsQuickSnapMode || topBillIsFullscreenSnap) return;
  const photoProducts = getShop().products.filter(p => !!p.photo);
  const matchesStrip = document.getElementById("topBillVisualMatches");

  // v85 Smart Tight Auto-Crop + Auto White-Balance Lighting Normalization
  const canvas = captureTopBillCenterCrop(260, 0.72);
  if (!canvas) return;

  const now = Date.now();
  if (!hasEnoughVisualContrast(canvas)) {
    topBillAiStreakId = null;
    topBillAiStreakCount = 0;
    topBillLastFrameSig = null;
    topBillStickyMatchesUntil = 0;
    handleTopBillUnknownEmptyFrame(now);
    if (matchesStrip && (matchesStrip.style.display !== "none" || topBillLastVisualId)) {
      topBillLastVisualId = null;
      topBillLastRenderedMatchIds = "";
      matchesStrip.style.display = "none";
      matchesStrip.innerHTML = "";
      syncTopBillBottomAiDockVisibility();
    }
    return;
  }

  topUnifiedVisualBusy = true;
  try {
    const { canvas: aiCanvas } = prepareAiVisionCanvas(canvas);
    const frameVisSig = computeVisualSignatureFromSource(aiCanvas);
    const frameHsvHist = computeHsvColorHistogram(aiCanvas);

    // Scene-Change Instant Reset: swapping from Product A to Product B clears stale chips & auto-cooldown immediately!
    if (topBillLastFrameSig && compareVisualSignatures(topBillLastFrameSig, frameVisSig) < 74) {
      topBillStickyMatchesUntil = 0;
      topBillAiStreakId = null;
      topBillAiStreakCount = 0;
      topBillUnknownDismissUntil = 0;
      if (topBillUnknownPromptVisible) {
        resetTopBillUnknownObjectState(0);
      }
      if (matchesStrip && matchesStrip.style.display !== "none") {
        topBillLastVisualId = null;
        topBillLastRenderedMatchIds = "";
        matchesStrip.style.display = "none";
        matchesStrip.innerHTML = "";
        syncTopBillBottomAiDockVisibility();
      }
    }
    topBillLastFrameSig = frameVisSig;

    // Store has 0 product photos yet -> steady unknown-object detection works seamlessly
    if (!photoProducts.length) {
      if (matchesStrip) { matchesStrip.style.display = "none"; matchesStrip.innerHTML = ""; }
      trackTopBillSteadyUnknownObject(canvas, frameVisSig, now, false);
      return;
    }

    const frameAiEmb = S.aiVisionModel ? await extractAiEmbeddingAsync(aiCanvas) : null;
    if (!S.topScannerRunning || topBillIsQuickSnapMode || topBillIsFullscreenSnap) return;
    lastTopBillFrameSample = { visSig: frameVisSig, hsvHist: frameHsvHist, aiEmb: frameAiEmb, at: Date.now() };

    const scored = [];
    let anyNeedsBackfill = false;
    for (const p of photoProducts) {
      const { rawScore, aiScore, colorScore, usedAi, engine, needsBackfill } = scoreProductMultiAngle(p, frameVisSig, frameAiEmb, frameHsvHist);
      if (needsBackfill) { anyNeedsBackfill = true; continue; }
      scored.push({ p, score: Math.min(99, rawScore), aiScore, colorScore, usedAi, engine });
    }
    if (anyNeedsBackfill) backfillProductVisualEmbeddings();

    scored.sort((a, b) => b.score - a.score);

    // v86 Live 0.58x Inner-Core Fallback: rescues matches when product moves to a totally different background/counter!
    if (frameAiEmb && scored.length > 0 && scored[0].aiScore >= 46 && scored[0].aiScore < 72) {
      const coreEmb = await extractInnerCoreEmbedding(canvas);
      if (coreEmb && S.topScannerRunning && !topBillIsQuickSnapMode && !topBillIsFullscreenSnap) {
        lastTopBillFrameSample.coreEmb = coreEmb;
        const limit = Math.min(20, scored.length);
        for (let k = 0; k < limit; k++) {
          const rc = scoreProductMultiAngle(scored[k].p, frameVisSig, coreEmb, frameHsvHist);
          if (rc.aiScore > scored[k].aiScore) {
            scored[k].aiScore = rc.aiScore;
            scored[k].score = Math.min(99, Math.max(scored[k].score, rc.rawScore));
          }
        }
        scored.sort((a, b) => b.score - a.score);
      }
    }

    // v85 Layer-2 Close-Match Tie-Breaker: tight center label crop separates same-brand look-alike variants!
    if (frameAiEmb && scored.length >= 2 && scored[0].aiScore >= 57 && (scored[0].score - scored[1].score) < 6) {
      const labelEmb = await extractTightCenterLabelEmbedding(aiCanvas);
      if (labelEmb && S.topScannerRunning && !topBillIsQuickSnapMode && !topBillIsFullscreenSnap) {
        const finalists = Math.min(3, scored.length);
        for (let k = 0; k < finalists; k++) {
          const r2 = scoreProductMultiAngle(scored[k].p, frameVisSig, frameAiEmb, frameHsvHist, labelEmb);
          scored[k].score = Math.min(99, r2.rawScore);
          scored[k].aiScore = r2.aiScore;
        }
        scored.sort((a, b) => b.score - a.score);
      }
    }
    const best = scored[0];
    const second = scored[1];
    const margin = (best && second) ? (best.score - second.score) : 99;
    const isV3 = !!(best && best.engine === "mnv3");
    const isSingle = scored.length === 1;

    // v79 Tier 1: Dual-Path Auto-Add (Fast >=78% in 2 frames OR Steady-Lock >=71% with clear margin in 3 frames + silent Auto-Learn!)
    const isFastAutoAdd = best && (isV3
      ? (best.aiScore >= 78 && best.score >= 78 && (isSingle ? best.aiScore >= 81 : margin >= 5))
      : (best.usedAi
          ? (best.aiScore >= 80 && best.score >= 80 && (isSingle ? best.aiScore >= 83 : margin >= 5))
          : (best.score >= 90 && (isSingle || margin >= 7))));

    const isSteadyAutoAdd = best && best.usedAi && (isV3
      ? (best.aiScore >= 71 && best.score >= 71 && (isSingle ? best.aiScore >= 74 : margin >= 5))
      : (best.aiScore >= 74 && best.score >= 74 && (isSingle ? best.aiScore >= 77 : margin >= 5)));

    if (isFastAutoAdd || isSteadyAutoAdd) {
      resetTopBillUnknownObjectState(0);
      if (topBillAiStreakId === best.p.id) topBillAiStreakCount++;
      else { topBillAiStreakId = best.p.id; topBillAiStreakCount = 1; }

      const requiredStreak = isFastAutoAdd ? 2 : 3;
      const lastAddedAt = topBillAiCooldowns[best.p.id] || 0;
      if (topBillAiStreakCount >= requiredStreak && (now - lastAddedAt) >= 3000) {
        const liveCheck = captureTopBillCenterCrop(224, 0.62);
        if (!liveCheck || !hasEnoughVisualContrast(liveCheck)) {
          topBillAiStreakId = null;
          topBillAiStreakCount = 0;
          return;
        }
        // Silently Auto-Learn this confirmed real-world angle/lighting so future scans lock even faster!
        if (!S.isStaffMode && frameAiEmb && best.aiScore >= 72 && best.aiScore < 93) {
          if (mergeProductAngleSample(best.p, frameVisSig, frameAiEmb, { hsvHist: frameHsvHist })) {
            saveState();
          }
        }
        topBillAiCooldowns[best.p.id] = now;
        topBillJustAddedHideUntil[best.p.id] = now + 3000;
        topBillAiStreakId = null;
        topBillAiStreakCount = 0;
        topBillStickyMatchesUntil = 0;
        topBillLastVisualId = null;
        topBillLastRenderedMatchIds = "";
        if (topBillIsQuickSnapMode) { topBillLookupToken++; resetTopBillQuickSnapUI(false); }
        addProductToCart(best.p.id, 1, { isScan: true });
        flashTopBillReticleMatch();
        if (matchesStrip) {
          matchesStrip.style.display = "none";
          matchesStrip.innerHTML = "";
          syncTopBillBottomAiDockVisibility();
        }
        return;
      }
    } else {
      topBillAiStreakId = null;
      topBillAiStreakCount = 0;
    }

    // v86 Tier 2: Zero-Dead-Zone Suggestion Pill (V3 >=56% / V2 >=60% — 1 tap teaches new background/angle immediately!)
    const isLockedSameProd = !!(best && best.p.id === topBillLastVisualId);
    const passesSuggestion = best && (isV3
      ? (isSingle
          ? (best.aiScore >= (isLockedSameProd ? 56 : 58) && best.score >= (isLockedSameProd ? 56 : 58))
          : (best.aiScore >= (isLockedSameProd ? 55 : 57) && best.score >= (isLockedSameProd ? 55 : 57) && (margin >= 4 || best.aiScore >= 68)))
      : (best.usedAi
          ? (isSingle
              ? (best.aiScore >= (isLockedSameProd ? 60 : 62) && best.score >= (isLockedSameProd ? 60 : 62))
              : (best.aiScore >= (isLockedSameProd ? 59 : 61) && best.score >= (isLockedSameProd ? 59 : 61) && (margin >= 4 || best.aiScore >= 72)))
          : (best.score >= (isSingle ? (isLockedSameProd ? 84 : 88) : (isLockedSameProd ? 80 : 84)) && (isSingle || margin >= 5))));

    if (!matchesStrip) return;
    if (!passesSuggestion) {
      if (now > topBillStickyMatchesUntil) {
        topBillLastVisualId = null;
        topBillLastRenderedMatchIds = "";
        matchesStrip.style.display = "none";
        matchesStrip.innerHTML = "";
        syncTopBillBottomAiDockVisibility();
        // v86 Tier 3 False-Unknown Guard aligned right below Tier 2 (52% V3 / 56% V2) — zero silent dead zone!
        const hasNearCatalogCandidate = !!(best && best.usedAi && best.aiScore >= (isV3 ? 52 : 56));
        if (hasNearCatalogCandidate) {
          resetTopBillUnknownObjectState(0);
        } else {
          trackTopBillSteadyUnknownObject(canvas, frameVisSig, now, !!frameAiEmb && scored.length > 0);
        }
      }
      return;
    }

    // State 2 (MATCH_FOUND): Strict Mutex -> ALWAYS hide Click Photo & red New product badge (no blind 4.5s sleep!)
    resetTopBillUnknownObjectState(0);

    // Suppress re-showing suggestion chip right after this exact product was just auto-added
    if (now < (topBillJustAddedHideUntil[best.p.id] || 0)) {
      topBillLastVisualId = null;
      topBillLastRenderedMatchIds = "";
      matchesStrip.style.display = "none";
      matchesStrip.innerHTML = "";
      syncTopBillBottomAiDockVisibility();
      return;
    }

    // Secondary suggestion filter: aligned with v86 zero-dead-zone threshold
    const rawMatches = scored
      .filter((m, idx) => idx === 0 || (
        (!best.usedAi || m.usedAi) &&
        m.score >= (isV3 ? 55 : 59) &&
        (best.score - m.score) <= 5 &&
        (!m.usedAi || m.aiScore >= (isV3 ? 55 : 59))
      ))
      .slice(0, 3);

    // Place highest-% probable match in center when 3 items exist ([2nd, 1st, 3rd]), or leading centered for 1-2 items
    const orderedMatches = rawMatches.length === 3
      ? [rawMatches[1], rawMatches[0], rawMatches[2]]
      : rawMatches;

    topBillStickyMatchesUntil = now + 550;
    if (best.p.id !== topBillLastVisualId) {
      topBillLastVisualId = best.p.id;
      playUiTick();
    }

    const idsKey = orderedMatches.map(m => m.p.id).join("|");
    matchesStrip.style.display = "flex";
    syncTopBillBottomAiDockVisibility();
    if (idsKey === topBillLastRenderedMatchIds && matchesStrip.children.length === orderedMatches.length) {
      // Update live % in place without DOM rebuild
      orderedMatches.forEach((m, idx) => {
        const chip = matchesStrip.children[idx];
        const sm = chip ? chip.querySelector(".bill-ai-match-info small") : null;
        if (sm) sm.innerText = `₹${m.p.sell} • ${m.score}%`;
      });
      return;
    }
    topBillLastRenderedMatchIds = idsKey;

    const PLUS_CIRCLE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
    matchesStrip.innerHTML = orderedMatches.map(m => {
      const isPrimary = m.p.id === best.p.id;
      return `
      <button type="button" class="bill-ai-match-chip${isPrimary ? ' is-primary-match' : ''}" onclick="quickAddTopBillAiMatch('${escapeHtml(m.p.id)}')">
        <span class="bill-ai-match-thumb">${renderProductVisual(m.p, false)}</span>
        <span class="bill-ai-match-info">
          <strong>${escapeHtml(m.p.name)}</strong>
          <small>₹${m.p.sell} • ${m.score}%</small>
        </span>
        <span class="bill-ai-add-circle" aria-hidden="true">${PLUS_CIRCLE_SVG}</span>
      </button>
    `;
    }).join("");
  } finally {
    topUnifiedVisualBusy = false;
  }
}

export function quickAddTopBillAiMatch(prodId) {
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  if (!S.isStaffMode && lastTopBillFrameSample && (Date.now() - lastTopBillFrameSample.at) <= 6000) {
    const learnEmbs = [];
    if (lastTopBillFrameSample.aiEmb) learnEmbs.push(lastTopBillFrameSample.aiEmb);
    if (lastTopBillFrameSample.coreEmb) learnEmbs.push(lastTopBillFrameSample.coreEmb);
    if (mergeProductAngleSample(prod, lastTopBillFrameSample.visSig, learnEmbs.length ? learnEmbs : null, { hsvHist: lastTopBillFrameSample.hsvHist, forceAdd: true })) {
      saveState();
    }
  }
  const nowTap = Date.now();
  topBillAiCooldowns[prodId] = nowTap;
  topBillJustAddedHideUntil[prodId] = nowTap + 3200;
  topBillAiStreakId = null;
  topBillAiStreakCount = 0;
  topBillStickyMatchesUntil = 0;
  topBillLastVisualId = null;
  topBillLastRenderedMatchIds = "";
  resetTopBillUnknownObjectState(4500);
  if (topBillIsQuickSnapMode) { topBillLookupToken++; resetTopBillQuickSnapUI(false); }
  addProductToCart(prod.id, 1, { isScan: true });
  flashTopBillReticleMatch();
  const matchesStrip = document.getElementById("topBillVisualMatches");
  if (matchesStrip) {
    matchesStrip.style.display = "none";
    matchesStrip.innerHTML = "";
  }
  syncTopBillBottomAiDockVisibility();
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

let expressPhotoVisSig = null;
let expressPhotoHsvHist = null;
let expressPhotoAiEmb = null;
let expressLookupToken = 0;

const EXPRESS_PHOTO_PLACEHOLDER_HTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg><span>Photo</span>`;

export async function lookupBarcodeProductName(code) {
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
    if (info.imageUrl && !S.expressPhotoDataUrl) {
      S.expressPhotoDataUrl = info.imageUrl;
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

export function openExpressBarcodeModal(code, sourceCtx = "BILL") {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  const cleanCode = normalizeBarcodeStr(code);
  const dup = findProductByBarcode(cleanCode);
  if (dup) {
    playMarimbaScanMatch();
    if (sourceCtx === "BILL") {
      if (S.activeViewName !== "billing") switchBottomTab("billing");
      addProductToCart(dup.id, 1, { isScan: true });
    } else {
      openShopItemQuickModal(dup.id);
    }
    return;
  }

  S.expressBarcodeContext = sourceCtx;
  S.activeExpressBarcode = cleanCode;
  S.expressPhotoDataUrl = "";
  S.expressSmartReadImg = "";
  expressPhotoVisSig = null;
  expressPhotoHsvHist = null;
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

export function handleExpressBarcodePhoto(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 320, (url, sig, emb, smartUrl, hsvHist) => {
    S.expressPhotoDataUrl = url;
    S.expressSmartReadImg = smartUrl || url;
    expressPhotoVisSig = sig;
    expressPhotoHsvHist = hsvHist || null;
    expressPhotoAiEmb = emb;
    document.getElementById("expressPhotoThumb").innerHTML = `<img src="${url}" />`;
    syncSmartReadBarVisibility("EXPRESS");
    playAddChime();
    setTimeout(() => {
      document.getElementById("expressSellPriceInput").focus();
    }, 120);
  });
}

export function confirmExpressBarcodeItem() {
  if (S.isStaffMode) {
    closeModal("expressBarcodeModal");
    playUndoTone();
    speak("Only Store Owner can add new products.");
    return;
  }
  // Duplicate guard: if barcode already exists in store, reuse it cleanly!
  const existingProd = findProductByBarcode(S.activeExpressBarcode);
  if (existingProd) {
    closeModal("expressBarcodeModal");
    if (S.expressBarcodeContext === "SHOP") {
      openShopItemQuickModal(existingProd.id);
    } else {
      if (S.activeViewName !== "billing") switchBottomTab("billing");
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
  const finalName = typedName || S.activeExpressBarcode || "Barcode Item";

  const newProd = {
    id: "prod_" + Date.now(),
    name: finalName,
    emoji: "📦",
    photo: S.expressPhotoDataUrl,
    visSig: expressPhotoVisSig,
    visSigs: expressPhotoVisSig ? [expressPhotoVisSig] : null,
    hsvHist: expressPhotoHsvHist,
    hsvHists: expressPhotoHsvHist ? [expressPhotoHsvHist] : null,
    mnv3Emb: null,
    mnv3Embs: null,
    aiEmb: null,
    aiEmbs: null,
    buy: 0,
    sell,
    stock: 20,
    unit: "Pcs",
    tag: "NONE",
    gstRate: shop.gstEnabled ? (shop.defaultGstRate || 5) : 0,
    alertLimit: 5,
    barcode: S.activeExpressBarcode,
    isDemo: false
  };
  if (expressPhotoAiEmb || expressPhotoHsvHist || expressPhotoVisSig) {
    mergeProductAngleSample(newProd, expressPhotoVisSig, expressPhotoAiEmb, { forceAdd: true, hsvHist: expressPhotoHsvHist });
  }

  shop.products.unshift(newProd);
  if (newProd.photo || newProd.mnv3Emb || newProd.aiEmb) markProductMediaDirty(newProd.id);
  saveState();
  closeModal("expressBarcodeModal");

  if (S.expressBarcodeContext === "SHOP") {
    renderAll();
    playAddChime();
    speak(`${finalName} store mein save ho gaya.`);
    return;
  }

  if (S.activeViewName !== "billing") switchBottomTab("billing");
  addProductToCart(newProd.id, 1, { isScan: true });
  renderAll();
}

/* ==================== v54 USB / BLUETOOTH HANDHELD BARCODE SCANNER (HID KEYBOARD WEDGE) ==================== */
let hwScanBuffer = "";
let hwScanLastKeyTime = 0;
let hwScanResetTimer = null;

export function isHandheldScannerBlockedByOverlay() {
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

export function handleHandheldBarcodeScanned(rawCode) {
  const code = normalizeBarcodeStr(rawCode);
  if (!code || code.length < 3) return;
  tapHaptic();

  // 1. If Add/Edit Product modal is open -> directly fill Barcode field
  const prodMod = document.getElementById("productModal");
  if (prodMod && prodMod.classList.contains("open")) {
    playMarimbaScanMatch();
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = code;
    S.tempProdBarcode = code;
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
  if (S.activeViewName === "billing") {
    if (matched) {
      addProductToCart(matched.id, 1, { isScan: true });
      if (S.topScannerRunning) setTopBillHudStatus(`+1 ${matched.name} • ₹${matched.sell}`, true);
      return;
    }
    if (S.isStaffMode) {
      playUndoTone();
      speak("Item not found in store. Ask Store Owner to add.");
      return;
    }
    playAttentionBell();
    openExpressBarcodeModal(code, "BILL");
    return;
  }

  // 3. My Shop view -> Instant Product Details or Quick Add!
  if (S.activeViewName === "shop") {
    if (matched) {
      playMarimbaScanMatch();
      openShopItemQuickModal(matched.id);
      return;
    }
    if (S.isStaffMode) {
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

export function initHandheldBarcodeWedge() {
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

