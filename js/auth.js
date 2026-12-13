/* DukaanSathi Smart Retail POS — Welcome Auth, Recovery, Owner PIN & Daily Staff Lock (v112 ES Module) */
import {
  BUSINESS_CATEGORY_PRESETS,
  DEFAULT_SINGLE_STATE,
  MINI_EYE_OFF_SVG,
  MINI_EYE_OPEN_SVG,
  S,
  bindLiquidSlideTrack,
  buildLightweightStorageCopy,
  clearCartDraft,
  closeModal,
  configureAppConfirmOkButton,
  deriveFirebaseAuthPassword,
  ensureStoreFirebaseReady,
  errorHaptic,
  formatDateDDMMYYYY,
  getShop,
  getSyntheticStoreEmail,
  getTodayKey,
  hydrateMediaFromIdb,
  isOwnerFirebaseAuthed,
  loadAndMigrateState,
  loadLargeStoreSubcollections,
  markAllProductMediaDirty,
  openModal,
  placeCaretAtEnd,
  playAddChime,
  playErrorThump,
  playLockLatchSound,
  playSuccessChord,
  playUiTick,
  playUndoTone,
  renderAll,
  safeOpenExternal,
  sanitizeDecimalInput,
  saveState,
  speak,
  successHaptic,
  syncLiquidGlidingTabs,
  syncToCloud,
  t,
  tapHaptic,
  toHinglishText
} from "./state.js?v=112";
import { renderStoreLogoHtml, switchBottomTab } from "./billing.js?v=112";
import { decodeStoreCode, encodeStoreCode, openProfileModal, renderProfileModal, switchProfileTab } from "./sales.js?v=112";

/* ==================== 4. REUSABLE IN-APP CONFIRM MODAL + ZERO-PANIC WELCOME AUTH + UNIFIED PIN/STAFF LOCK ==================== */
export function openAppConfirmModal(opts = {}) {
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

  S.appConfirmCallback = typeof opts.onConfirm === "function" ? opts.onConfirm : null;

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

export function runAppConfirmAction() {
  const inpWrap = document.getElementById("appConfirmInputWrap");
  const inpEl = document.getElementById("appConfirmInput");
  const isInputOpen = !!(inpWrap && !inpWrap.classList.contains("v51-hidden") && inpWrap.style.display !== "none");
  const val = (isInputOpen && inpEl) ? inpEl.value : true;
  const cb = S.appConfirmCallback;
  S.appConfirmCallback = null;
  closeModal("appConfirmModal");
  if (cb) cb(val);
}

export function setWelcomeInlineMsg(id, text, isOk = false) {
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

export function cleanStaffUrlParams() {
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

export async function hashAuthSecret(raw) {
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

export function toggleAuthPasswordVis(inputId, btnEl) {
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

export function setOnboardRecoveryMode(mode, silent = false) {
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

export function openWelcomeAuth(tab = "SIGNUP", allowClose = false) {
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

  S.selectedOnboardCategory = "KIRANA";
  selectBusinessCategory("KIRANA", true);
  const sampleChk = document.getElementById("onboardLoadSampleCheck");
  if (sampleChk) sampleChk.checked = false;

  if (overlay) overlay.style.display = "flex";
  clearBootShield();
  switchWelcomeAuthTab(tab, true);
  requestAnimationFrame(() => syncLiquidGlidingTabs(overlay));
}

export async function forceLogoutToWelcomeAuth(reasonMsg = "") {
  try {
    const shop = getShop();
    if (shop && shop.isRegistered && S.OWNER_PHONE && S.OWNER_PHONE.length === 10) {
      try {
        localStorage.setItem("dukaanStoreCache_" + S.OWNER_PHONE, JSON.stringify(buildLightweightStorageCopy(S.appState)));
      } catch (e) {}
    }
    if (S.auth && S.auth.currentUser) {
      try { await S.auth.signOut(); } catch (e) {}
    }
  } catch (e) {}

  S.isStaffMode = false;
  S.OWNER_UID = "";
  localStorage.setItem("dukaanIsStaffMode", "false");
  localStorage.removeItem("dukaanManualLocked");
  localStorage.removeItem("dukaanStaffOwnerUid");
  localStorage.removeItem("dukaanStaffSessionDate");
  localStorage.removeItem("dukaanOwnerUid");

  const pinOv = document.getElementById("pinLockOverlay");
  if (pinOv) pinOv.style.display = "none";
  const suspOv = document.getElementById("accountSuspendedOverlay");
  if (suspOv) suspOv.style.display = "none";

  clearBootShield();
  openWelcomeAuth("LOGIN", false);
  if (reasonMsg) {
    setWelcomeInlineMsg("loginStatusHint", reasonMsg, false);
  }
}

export function closeWelcomeAuth() {
  const canReturnToLock = welcomeOpenedFromPinLock && (getShop().isRegistered || !!S.pendingCounterOwnerPhone || !!S.pendingCounterShopName);
  if (!getShop().isRegistered && !canReturnToLock) return;
  const overlay = document.getElementById("welcomeAuthOverlay");
  if (overlay) overlay.style.display = "none";
  const shop = getShop();
  if (welcomeOpenedFromPinLock) {
    welcomeOpenedFromPinLock = false;
    if (S.pendingCounterOwnerPhone || S.pendingCounterShopName) {
      showPinOverlay(
        `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`,
        "STAFF",
        { name: S.pendingCounterShopName, logo: S.pendingCounterShopLogo }
      );
      return;
    }
    if (S.isStaffMode) {
      showPinOverlay("Enter 4-Digit Owner PIN to unlock Owner Mode", "OWNER");
      return;
    }
    if (localStorage.getItem("dukaanManualLocked") === "true" || (shop.appPin && shop.appPin.length === 4)) {
      showPinOverlay("Enter 4-Digit Owner PIN to unlock", "OWNER");
      return;
    }
  }
  if (localStorage.getItem("dukaanManualLocked") === "true") {
    showPinOverlay("Enter 4-Digit Owner PIN to unlock", "OWNER");
  }
}

export function switchWelcomeAuthTab(tab, silent = false) {
  if (!silent) playUiTick();
  S.welcomeAuthTab = tab === "LOGIN" ? "LOGIN" : "SIGNUP";

  if (S.welcomeAuthTab === "LOGIN") closeForgotPasswordBox(true);

  const tabs = [
    { key: "SIGNUP", btn: "authTabSignup", pane: "authPaneSignup" },
    { key: "LOGIN", btn: "authTabLogin", pane: "authPaneLogin" }
  ];
  tabs.forEach(t => {
    const b = document.getElementById(t.btn);
    const p = document.getElementById(t.pane);
    if (b) b.classList.toggle("active", t.key === S.welcomeAuthTab);
    if (p) p.style.display = t.key === S.welcomeAuthTab ? "flex" : "none";
  });

  setWelcomeInlineMsg("onboardStep1Err", "");
  setWelcomeInlineMsg("onboardStep2Err", "");
  setWelcomeInlineMsg("loginStatusHint", "");
  setWelcomeInlineMsg("resetPhoneHint", "");
  setWelcomeInlineMsg("resetStatusHint", "");
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("welcomeAuthOverlay")));
}

export function nextOnboardStep() {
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

export function prevOnboardStep(silent = false) {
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

export function selectBusinessCategory(catKey, silent = false) {
  if (!silent) playUiTick();
  S.selectedOnboardCategory = catKey;
  document.querySelectorAll("#businessCategoryGrid .cat-choice-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-cat") === catKey);
  });
}

export async function completeStoreOnboarding() {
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
  if ((!S.auth || !S.db) && navigator.onLine) {
    await ensureStoreFirebaseReady();
  }
  let createdUid = "";
  if (S.auth && navigator.onLine) {
    setWelcomeInlineMsg("onboardStep2Err", "Creating secure store account...", true);
    try {
      const synthEmail = getSyntheticStoreEmail(ph);
      const fbPass = await deriveFirebaseAuthPassword(passRaw, ph);
      const cred = await S.auth.createUserWithEmailAndPassword(synthEmail, fbPass);
      createdUid = cred && cred.user ? cred.user.uid : "";
      if (createdUid) {
        S.OWNER_UID = createdUid;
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

  const preset = BUSINESS_CATEGORY_PRESETS[S.selectedOnboardCategory] || BUSINESS_CATEGORY_PRESETS.KIRANA;
  S.OWNER_PHONE = ph;
  S.STAFF_OWNER_UID = "";
  localStorage.removeItem("dukaanStaffOwnerUid");
  S.isStaffMode = false;
  welcomeOpenedFromPinLock = false;
  S.pendingCounterOwnerPhone = "";
  S.pendingCounterShopName = "";
  S.pendingCounterShopLogo = "";
  S.parentModalStack = [];
  localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
  localStorage.setItem("dukaanIsStaffMode", "false");
  localStorage.removeItem("dukaanStaffSessionDate");
  localStorage.removeItem("dukaanManualLocked");
  cleanStaffUrlParams();

  const fresh = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
  fresh.shop.isRegistered = true;
  fresh.shop.createdAt = getTodayKey();
  fresh.shop.lastLoginAt = new Date().toISOString();
  fresh.shop.name = name;
  fresh.shop.category = S.selectedOnboardCategory;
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

  S.appState = fresh;
  markAllProductMediaDirty();
  S.cart = [];
  S.cartDiscount = 0;
  S.cartChargeValues = {};
  clearCartDraft();
  S.lastSyncFingerprint = "";
  saveState();
  syncToCloud();

  const overlay = document.getElementById("welcomeAuthOverlay");
  if (overlay) overlay.style.display = "none";

  switchBottomTab("shop");
  renderAll();
  playSuccessChord();
  speak(`${name} is ready! Your 14-day free trial has started.`);
}

export async function fetchStoredStateForPhone(ph) {
  // Security Phase 2: Cloud private store is ONLY readable via authenticated stores/{uid} (never by unauthenticated phone lookup!)
  if (S.db && isOwnerFirebaseAuthed() && navigator.onLine && S.OWNER_PHONE === ph) {
    try {
      const snap = await S.db.collection("stores").doc(S.auth.currentUser.uid).get();
      if (snap.exists && snap.data().state) {
        return { source: "cloud", rawJson: JSON.stringify(snap.data().state), stateObj: snap.data().state };
      }
    } catch (e) {}
  }
  // 2. Active same-device store
  if (S.OWNER_PHONE && ph === S.OWNER_PHONE && getShop().isRegistered) {
    return { source: "active", rawJson: JSON.stringify(S.appState), stateObj: S.appState };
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

export async function handleLoginPrimaryAction() {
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
  if ((!S.auth || !S.db) && navigator.onLine) {
    await ensureStoreFirebaseReady();
  }
  if (S.auth && S.db && navigator.onLine) {
    const synthEmail = getSyntheticStoreEmail(ph);
    const fbPass = await deriveFirebaseAuthPassword(passRaw, ph);
    try {
      const cred = await S.auth.signInWithEmailAndPassword(synthEmail, fbPass);
      const uid = cred && cred.user ? cred.user.uid : "";
      if (uid) {
        S.OWNER_UID = uid;
        localStorage.setItem("dukaanOwnerUid", uid);
        const snap = await S.db.collection("stores").doc(uid).get();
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
              const migCred = await S.auth.createUserWithEmailAndPassword(synthEmail, fbPass);
              if (migCred && migCred.user) {
                S.OWNER_UID = migCred.user.uid;
                localStorage.setItem("dukaanOwnerUid", S.OWNER_UID);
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
              const migCred = await S.auth.createUserWithEmailAndPassword(synthEmail, fbPass);
              if (migCred && migCred.user) {
                S.OWNER_UID = migCred.user.uid;
                localStorage.setItem("dukaanOwnerUid", S.OWNER_UID);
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

  S.OWNER_PHONE = ph;
  S.isStaffMode = false;
  S.STAFF_OWNER_UID = "";
  welcomeOpenedFromPinLock = false;
  S.pendingCounterOwnerPhone = "";
  S.pendingCounterShopName = "";
  S.pendingCounterShopLogo = "";
  localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
  localStorage.setItem("dukaanIsStaffMode", "false");
  localStorage.removeItem("dukaanStaffOwnerUid");
  localStorage.removeItem("dukaanStaffSessionDate");
  localStorage.removeItem("dukaanManualLocked");
  cleanStaffUrlParams();

  if (found.source !== "active") {
    localStorage.setItem("dukaanSathiState", found.rawJson);
    S.appState = loadAndMigrateState();
  }
  S.appState.shop.isRegistered = true;
  if (!S.appState.shop.createdAt) S.appState.shop.createdAt = getTodayKey();
  S.appState.shop.lastLoginAt = new Date().toISOString();
  S.appState.shop.passwordHash = enteredHash;
  S.cart = [];
  S.cartDiscount = 0;
  S.cartChargeValues = {};
  clearCartDraft();
  S.lastSyncFingerprint = "";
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

export function showResetStep(step) {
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

export function onResetBackTap() {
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

export function openForgotPasswordBox() {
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

export function closeForgotPasswordBox(silent = false) {
  if (!silent) playUiTick();
  activeResetRecord = null;
  const norm = document.getElementById("loginNormalBox");
  const rst = document.getElementById("loginResetBox");
  if (norm) norm.style.display = "flex";
  if (rst) rst.style.display = "none";
  showResetStep("PHONE");
}

let isPasswordResetBusy = false;

export function renderPasswordResetVerifyStep(ph, targetShop) {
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

export async function findAccountForPasswordReset() {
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
    if (S.cloudFn && navigator.onLine) {
      try {
        const lookupCall = S.cloudFn.httpsCallable("lookupPasswordRecovery");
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

export async function submitPasswordReset() {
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
    if (mode === "cloud" && S.cloudFn) {
      if (!navigator.onLine) {
        playErrorThump();
        errorHaptic();
        setWelcomeInlineMsg("resetStatusHint", "Internet connection required to reset cloud store password");
        return;
      }
      setWelcomeInlineMsg("resetStatusHint", "Verifying & updating password securely...", true);
      try {
        const resetCall = S.cloudFn.httpsCallable("resetStorePassword");
        await resetCall({ phone: ph, recoveryAnswer: recRaw, newPassword: newPass });

        // Also update local same-device cache if present for seamless instant login
        const newPassHash = await hashAuthSecret(newPass);
        if (S.OWNER_PHONE === ph && getShop().isRegistered) {
          S.appState.shop.passwordHash = newPassHash;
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
      S.appState.shop.passwordHash = newPassHash;
      if (S.auth && isOwnerFirebaseAuthed() && S.OWNER_PHONE === ph) {
        try {
          const fbPass = await deriveFirebaseAuthPassword(newPass, ph);
          await S.auth.currentUser.updatePassword(fbPass);
        } catch (e) {}
      }
      saveState();
    } else if (found && found.stateObj) {
      try {
        localStorage.setItem("dukaanStoreCache_" + ph, JSON.stringify(found.stateObj));
      } catch (e) {}
      if (S.auth && isOwnerFirebaseAuthed() && S.OWNER_PHONE === ph) {
        try {
          const fbPass = await deriveFirebaseAuthPassword(newPass, ph);
          await S.auth.currentUser.updatePassword(fbPass);
          if (S.db && navigator.onLine) {
            await S.db.collection("stores").doc(S.auth.currentUser.uid).set({ state: found.stateObj }, { merge: true });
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

export function openPasswordSupportWhatsApp() {
  tapHaptic();
  playUiTick();
  const ph = (document.getElementById("resetPhoneInput")?.value || document.getElementById("loginPhoneInput")?.value || "").replace(/\D/g, "");
  const msg = `Hello DukaanSathi Support, I need help resetting my store password.${ph ? " Registered mobile: " + ph : ""}`;
  safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(msg)}`);
}

export function clearBootShield() {
  document.documentElement.classList.remove("v51-boot-shield", "v51-boot-lock", "v51-boot-auth", "v51-boot-lunar", "v103-boot-app");
}

export async function openStaffCounterFromLink(counterParam, snParam = "", isLegacyStaffParam = false) {
  // Security: NEVER auto-login from URL! Always require 6-digit Staff Code or 4-digit Owner PIN on Lock Screen.
  if (isLegacyStaffParam) {
    cleanStaffUrlParams();
  }
  localStorage.setItem("dukaanManualLocked", "true");

  const resolvedPhone = decodeStoreCode(counterParam);
  S.pendingCounterOwnerPhone = resolvedPhone || "";
  S.pendingCounterShopName = (snParam || "").trim();
  S.pendingCounterShopLogo = "";

  const shop = getShop();
  let previewName = S.pendingCounterShopName || (shop.isRegistered ? shop.name : "Staff Counter");
  let previewLogo = (shop.isRegistered && (!resolvedPhone || S.OWNER_PHONE === resolvedPhone)) ? (shop.logo || "") : "";

  // Check local same-device cache for instant logo/name
  if (resolvedPhone && resolvedPhone !== S.OWNER_PHONE) {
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

  S.pendingCounterShopName = previewName;
  S.pendingCounterShopLogo = previewLogo;

  showPinOverlay(
    `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`,
    "STAFF",
    { name: previewName, logo: previewLogo }
  );
  clearBootShield();

  // Quietly fetch ONLY safe store name & logo from counter_previews/{storeCode} (ZERO private data exposed!)
  const sc = resolvedPhone ? encodeStoreCode(resolvedPhone) : "";
  if (sc && S.db && navigator.onLine) {
    try {
      const snap = await S.db.collection("counter_previews").doc(sc).get();
      if (snap.exists) {
        const d = snap.data() || {};
        const cName = d.shopName || previewName;
        const cLogo = d.logo || previewLogo;
        S.pendingCounterShopName = cName;
        S.pendingCounterShopLogo = cLogo;
        const pinOv = document.getElementById("pinLockOverlay");
        if (pinOv && pinOv.style.display === "flex") {
          document.getElementById("pinLockLogo").innerHTML = renderStoreLogoHtml({ name: cName, logo: cLogo });
          document.getElementById("pinLockShopName").innerText = cName;
        }
      }
    } catch (e) {}
  }
}

export function checkPinLockOnBoot() {
  const shop = getShop();
  const today = getTodayKey();
  const staffSessionDate = localStorage.getItem("dukaanStaffSessionDate") || "";
  const isManualLocked = localStorage.getItem("dukaanManualLocked") === "true";

  if (!shop.isRegistered && !S.isStaffMode) {
    localStorage.removeItem("dukaanManualLocked");
    openWelcomeAuth("SIGNUP", false);
    clearBootShield();
    return;
  }

  if (S.isStaffMode && staffSessionDate !== today) {
    S.isStaffMode = false;
    localStorage.setItem("dukaanIsStaffMode", "false");
    localStorage.setItem("dukaanManualLocked", "true");
    showPinOverlay("Yesterday's staff session expired — enter today's 6-digit code", "STAFF");
    clearBootShield();
    return;
  }

  if (isManualLocked) {
    const startMode = (shop.appPin && shop.appPin.length === 4) ? "OWNER" : (S.isStaffMode ? "OWNER" : "STAFF");
    const subMsg = startMode === "OWNER"
      ? (S.isStaffMode ? "Enter 4-Digit Owner PIN or switch to Staff Code" : "Counter Locked • Owner (4-PIN) or Staff (6-Code)")
      : `Enter today's (${formatDateDDMMYYYY(today)}) 6-digit staff code`;
    showPinOverlay(subMsg, startMode);
    clearBootShield();
    return;
  }

  // v88: Stay smoothly unlocked across app switches & home-screen icon launches;
  // lock ONLY when user explicitly taps Lock (dukaanManualLocked) or Staff session expires!
  clearBootShield();
}

export function setPinLockMode(mode) {
  playUiTick();
  S.pinLockMode = mode === "STAFF" ? "STAFF" : "OWNER";
  S.pinBuffer = "";
  const ownerBtn = document.getElementById("lockModeOwnerBtn");
  const staffBtn = document.getElementById("lockModeStaffBtn");
  if (ownerBtn) ownerBtn.classList.toggle("active", S.pinLockMode === "OWNER");
  if (staffBtn) staffBtn.classList.toggle("active", S.pinLockMode === "STAFF");

  const dotsWrap = document.getElementById("pinDotsDisplay");
  if (dotsWrap) {
    const count = S.pinLockMode === "STAFF" ? 6 : 4;
    dotsWrap.className = "pin-dots-row" + (count === 6 ? " six-dots" : "");
    dotsWrap.innerHTML = "<span></span>".repeat(count);
  }

  const sub = document.getElementById("pinLockSubtitle");
  if (sub) {
    sub.innerText = S.pinLockMode === "STAFF"
      ? `Enter today's (${formatDateDDMMYYYY(getTodayKey())}) 6-digit staff code`
      : "Enter Owner 4-Digit PIN";
  }
  syncLiquidGlidingTabs();
}

export function showPinOverlay(subtitle = "Enter 4-Digit Owner PIN to unlock", mode = "OWNER", brandOverride = null) {
  const shop = getShop();
  const displayShop = {
    name: (brandOverride && brandOverride.name) ? brandOverride.name : (S.pendingCounterShopName || shop.name),
    logo: (brandOverride && brandOverride.logo !== undefined) ? brandOverride.logo : (S.pendingCounterShopLogo || shop.logo)
  };
  document.getElementById("pinLockLogo").innerHTML = renderStoreLogoHtml(displayShop);
  document.getElementById("pinLockShopName").innerText = displayShop.name;
  document.getElementById("pinLockOverlay").style.display = "flex";
  clearBootShield();
  setPinLockMode(mode);
  if (subtitle) document.getElementById("pinLockSubtitle").innerText = subtitle;
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("pinLockOverlay")));
}

export function lockAppFromHeader() {
  tapHaptic(10);
  cleanStaffUrlParams();
  try { sessionStorage.removeItem("dukaanSessionUnlocked"); } catch (e) {}
  if (S.isStaffMode) {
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
  S.isUpiPinEditorOpen = true;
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

export function lockAppPinNow() {
  const shop = getShop();
  if (!shop.appPin || shop.appPin.length !== 4) {
    S.isUpiPinEditorOpen = true;
    renderProfileModal();
    switchProfileTab("SETTINGS", true);
    setTimeout(() => document.getElementById("profilePinInput")?.focus(), 100);
    speak("Please set a 4-digit PIN first.");
    return;
  }
  cleanStaffUrlParams();
  try { sessionStorage.removeItem("dukaanSessionUnlocked"); } catch (e) {}
  localStorage.setItem("dukaanManualLocked", "true");
  S.parentModalStack = [];
  closeModal("profileModal");
  showPinOverlay("Counter Locked • Owner (4-PIN) or Staff (6-Code)", "OWNER");
}

let pinLockoutUntil = 0;

export function checkPinCooldown(subElId) {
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

export function triggerPinDotsShake(dotsId) {
  const row = document.getElementById(dotsId);
  if (!row) return;
  row.classList.remove("is-shake");
  void row.offsetWidth;
  row.classList.add("is-shake");
  setTimeout(() => row.classList.remove("is-shake"), 360);
}

export function recordPinFailure(subElId, baseMsg) {
  S.pinFailedAttempts++;
  playErrorThump();
  errorHaptic();
  triggerPinDotsShake(subElId === "deletePinSubtitle" ? "deletePinDotsDisplay" : "pinDotsDisplay");
  const el = document.getElementById(subElId);
  if (S.pinFailedAttempts >= 5) {
    S.pinFailedAttempts = 0;
    pinLockoutUntil = Date.now() + 30000;
    if (el) el.innerText = "Too many wrong attempts • Locked for 30s";
  } else {
    const left = 5 - S.pinFailedAttempts;
    if (el) el.innerText = `${baseMsg} (${left} tries left)`;
  }
}

export async function pressPinKey(d) {
  if (checkPinCooldown("pinLockSubtitle")) return;
  tapHaptic();
  playUiTick();
  const maxLen = S.pinLockMode === "STAFF" ? 6 : 4;
  if (S.pinBuffer.length >= maxLen) return;
  S.pinBuffer += d;
  updatePinDots();

  if (S.pinBuffer.length === maxLen) {
    const entered = S.pinBuffer;
    if (S.pinLockMode === "OWNER") {
      // If opened via ?counter= link for another store on this phone, verify against that store!
      if (S.pendingCounterOwnerPhone && S.pendingCounterOwnerPhone !== S.OWNER_PHONE) {
        const found = await fetchStoredStateForPhone(S.pendingCounterOwnerPhone);
        const targetShop = found && found.stateObj && (found.stateObj.shop || (Array.isArray(found.stateObj.shops) && found.stateObj.shops[0]));
        if (targetShop && targetShop.appPin && targetShop.appPin.length === 4 && entered === targetShop.appPin) {
          S.pinFailedAttempts = 0;
          S.OWNER_PHONE = S.pendingCounterOwnerPhone;
          S.isStaffMode = false;
          S.pendingCounterOwnerPhone = "";
          S.pendingCounterShopName = "";
          S.pendingCounterShopLogo = "";
          localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
          localStorage.setItem("dukaanIsStaffMode", "false");
          localStorage.removeItem("dukaanManualLocked");
          localStorage.setItem("dukaanSathiState", found.rawJson);
          cleanStaffUrlParams();
          S.appState = loadAndMigrateState();
          S.appState.shop.isRegistered = true;
          document.getElementById("pinLockOverlay").style.display = "none";
          S.pinBuffer = "";
          renderAll();
          await hydrateMediaFromIdb();
          playLockLatchSound(false);
          successHaptic();
          return;
        }
        S.pinBuffer = "";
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
        if (S.isStaffMode || localStorage.getItem("dukaanManualLocked") === "true" || !getShop().isRegistered) {
          playUndoTone();
          S.pinBuffer = "";
          updatePinDots();
          document.getElementById("pinLockSubtitle").innerText = "Owner PIN not set • Use Password Login below to unlock Owner Mode";
          return;
        }
        S.pinFailedAttempts = 0;
        localStorage.removeItem("dukaanManualLocked");
        cleanStaffUrlParams();
        document.getElementById("pinLockOverlay").style.display = "none";
        S.pinBuffer = "";
        renderAll();
        playAddChime();
        return;
      }
      if (entered === expected) {
        S.pinFailedAttempts = 0;
        S.isStaffMode = false;
        S.pendingCounterOwnerPhone = "";
        S.pendingCounterShopName = "";
        S.pendingCounterShopLogo = "";
        localStorage.setItem("dukaanIsStaffMode", "false");
        localStorage.removeItem("dukaanManualLocked");
        try { sessionStorage.setItem("dukaanSessionUnlocked", "1"); } catch (e) {}
        cleanStaffUrlParams();
        document.getElementById("pinLockOverlay").style.display = "none";
        S.pinBuffer = "";
        renderAll();
        playLockLatchSound(false);
        successHaptic();
      } else {
        S.pinBuffer = "";
        updatePinDots();
        recordPinFailure("pinLockSubtitle", "Incorrect Owner PIN");
      }
    } else {
      verifyAndLoginStaffCode(entered);
    }
  }
}

export async function verifyAndLoginStaffCode(code) {
  const cleanCode = String(code || "").replace(/\D/g, "");
  if (cleanCode.length !== 6) return;
  const today = getTodayKey();
  const shop = getShop();
  const subEl = document.getElementById("pinLockSubtitle");

  const completeStaffUnlock = async (targetShopRef, loadedFromExternal = false) => {
    const maxS = targetShopRef.maxStaffAllowed || 1;
    if (!targetShopRef.activeStaffDevices) targetShopRef.activeStaffDevices = [];
    targetShopRef.activeStaffDevices = targetShopRef.activeStaffDevices.filter(d => d.date === today);
    const exists = targetShopRef.activeStaffDevices.some(d => d.deviceId === S.DEVICE_ID);
    if (!exists && targetShopRef.activeStaffDevices.length >= maxS) {
      playUndoTone();
      S.pinBuffer = "";
      updatePinDots();
      const msg = `Active staff limit (${maxS}) reached on this plan.`;
      if (subEl) subEl.innerText = msg;
      speak(msg);
      return false;
    }
    if (!exists) targetShopRef.activeStaffDevices.push({ deviceId: S.DEVICE_ID, date: today });
    S.isStaffMode = true;
    S.pendingCounterOwnerPhone = "";
    S.pendingCounterShopName = "";
    S.pendingCounterShopLogo = "";
    localStorage.setItem("dukaanIsStaffMode", "true");
    localStorage.setItem("dukaanStaffSessionDate", today);
    localStorage.removeItem("dukaanManualLocked");
    cleanStaffUrlParams();
    saveState();
    S.pinFailedAttempts = 0;
    document.getElementById("pinLockOverlay").style.display = "none";
    const wOv = document.getElementById("welcomeAuthOverlay");
    if (wOv) wOv.style.display = "none";
    S.pinBuffer = "";
    renderAll();
    if (loadedFromExternal) await hydrateMediaFromIdb();
    playSuccessChord();
    speak(`${targetShopRef.name} opened in Staff Mode.`);
    return true;
  };

  // 1. Check same-device active store code for today
  if ((!S.pendingCounterOwnerPhone || S.pendingCounterOwnerPhone === S.OWNER_PHONE) && shop.staffCode === cleanCode && shop.staffCodeDate === today) {
    await completeStaffUnlock(shop, false);
    return;
  }

  // 2. Check local device snapshot for pendingCounterOwnerPhone (e.g. testing another store on same phone)
  if (S.pendingCounterOwnerPhone) {
    try {
      const cachedRaw = localStorage.getItem("dukaanStoreCache_" + S.pendingCounterOwnerPhone);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        const cs = parsed && (parsed.shop || (Array.isArray(parsed.shops) && parsed.shops[0]));
        if (cs && cs.staffCode === cleanCode && cs.staffCodeDate === today) {
          S.OWNER_PHONE = S.pendingCounterOwnerPhone;
          localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
          localStorage.setItem("dukaanSathiState", cachedRaw);
          S.appState = loadAndMigrateState();
          S.appState.shop.isRegistered = true;
          await completeStaffUnlock(getShop(), true);
          return;
        }
      }
    } catch (e) {}
  }

  // 3. Secure Cloud Staff Flow: Anonymous Firebase Auth -> staff_invites/{code} -> staff_grants -> sanitized staff_workspaces/{ownerUid}
  if (S.db && S.auth && navigator.onLine) {
    if (subEl) subEl.innerText = "Verifying staff code...";
    try {
      if (!S.auth.currentUser) {
        await S.auth.signInAnonymously();
      }
      const staffUid = S.auth.currentUser ? S.auth.currentUser.uid : "";
      if (staffUid) {
        const invSnap = await S.db.collection("staff_invites").doc(cleanCode).get();
        if (invSnap.exists) {
          const inv = invSnap.data() || {};
          if (inv.date === today && inv.ownerUid) {
            // Cryptographically register grant — Firestore Rules verify staff_invites/{code} server-side!
            await S.db.collection("staff_grants").doc(`${inv.ownerUid}_${staffUid}`).set({
              ownerUid: inv.ownerUid,
              staffUid,
              code: cleanCode,
              date: today,
              deviceId: S.DEVICE_ID,
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            // Load ONLY sanitized Staff Workspace (buy prices, profit, appPin, passwordHash, suppliers are PHYSICALLY ABSENT!)
            const wsSnap = await S.db.collection("staff_workspaces").doc(inv.ownerUid).get();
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

              S.STAFF_OWNER_UID = inv.ownerUid;
              localStorage.setItem("dukaanStaffOwnerUid", S.STAFF_OWNER_UID);
              if (inv.storeCode) {
                const decodedPh = decodeStoreCode(inv.storeCode);
                if (decodedPh) {
                  S.OWNER_PHONE = decodedPh;
                  localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
                }
              }
              localStorage.setItem("dukaanSathiState", JSON.stringify(freshStaffState));
              S.appState = loadAndMigrateState();
              S.appState.shop.isRegistered = true;
              await completeStaffUnlock(getShop(), true);
              return;
            }
          }
        }
      }
    } catch (e) {}
  }

  S.pinBuffer = "";
  updatePinDots();
  recordPinFailure("pinLockSubtitle", "Invalid or expired staff code");
}

export function clearPinInput() {
  tapHaptic();
  playUiTick();
  S.pinBuffer = "";
  updatePinDots();
}

export function backspacePinKey() {
  tapHaptic();
  playUiTick();
  if (!S.pinBuffer.length) return;
  S.pinBuffer = S.pinBuffer.slice(0, -1);
  updatePinDots();
}

export function updatePinDots() {
  const spans = document.querySelectorAll("#pinDotsDisplay span");
  spans.forEach((s, idx) => {
    if (idx < S.pinBuffer.length) s.classList.add("filled");
    else s.classList.remove("filled");
  });
}

// Legacy alias kept safely in case any external reference calls it
export function openOnboardingWizard() {
  openWelcomeAuth("SIGNUP", true);
}

