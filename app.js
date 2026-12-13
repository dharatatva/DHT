/* DukaanSathi Smart Retail POS — ES Module Entry Point & Window Bridge (v112) */
import * as stateMod from "./js/state.js?v=112";
import * as authMod from "./js/auth.js?v=112";
import * as scannerMod from "./js/scanner.js?v=112";
import * as billingMod from "./js/billing.js?v=112";
import * as salesMod from "./js/sales.js?v=112";

const { S } = stateMod;
window.__dsAppBooted = true;

// Bridge all module exports onto window for inline HTML onclick / oninput / onchange handlers
Object.assign(window, stateMod, authMod, scannerMod, billingMod, salesMod);

// Clean obsolete older language pack cache keys from localStorage
try {
  Object.keys(localStorage).forEach(k => {
    if (k.startsWith("dukaanLangPack_") && !k.startsWith("dukaanLangPack_v112_")) {
      localStorage.removeItem(k);
    }
  });
} catch (e) {}

scannerMod.initHandheldBarcodeWedge();
billingMod.initHoldToTalkVoiceButton();

// Sync automatically once Firebase Auth is ready & restores persisted store session on boot;
// If online with Firebase enabled and store is NOT cloud-signed-in yet (e.g. created offline), route cleanly to Login to auto-sync!
let unauthedLogoutTimer = null;
let storeAuthBound = false;
function bindStoreFirebaseAuthListener() {
  if (storeAuthBound || !S.auth) return;
  storeAuthBound = true;
  S.auth.onAuthStateChanged((user) => {
    clearTimeout(unauthedLogoutTimer);
    const uEmail = String((user && user.email) || "").toLowerCase();
    const isStoreUser = !!(user && !user.isAnonymous && (!uEmail || uEmail.endsWith("@store.dukaansathi.app")));
    if (isStoreUser && !S.isStaffMode && stateMod.getShop().isRegistered) {
      stateMod.checkAccountPurgedAndWipe().then((wasPurged) => {
        if (wasPurged) return;
        S.OWNER_UID = user.uid;
        localStorage.setItem("dukaanOwnerUid", user.uid);
        stateMod.setSyncDot("ok");
        stateMod.fetchPlatformConfig(true);
        stateMod.syncSubscriptionFromServer(true);
        stateMod.syncToCloud();
        stateMod.syncAdminStoreSummary("LOGIN");
      });
    } else if (!isStoreUser && S.db && !S.isStaffMode) {
      stateMod.setSyncDot("off");
      const shop = stateMod.getShop();
      const welcomeOpen = document.getElementById("welcomeAuthOverlay")?.style.display === "flex";
      const isPublicUrl = !!(new URLSearchParams(window.location.search).get("s") || new URLSearchParams(window.location.search).get("store"));
      if (!isPublicUrl && !welcomeOpen && navigator.onLine && shop && shop.isRegistered) {
        unauthedLogoutTimer = setTimeout(() => {
          const curU = S.auth && S.auth.currentUser;
          const curEm = String((curU && curU.email) || "").toLowerCase();
          const curIsStore = !!(curU && !curU.isAnonymous && (!curEm || curEm.endsWith("@store.dukaansathi.app")));
          if (S.auth && !curIsStore && !S.isStaffMode && navigator.onLine) {
            authMod.forceLogoutToWelcomeAuth("Cloud sync ke liye apna Mobile aur Password daal kar ek baar Login karein (aapka data cloud & Admin par sync ho jayega).");
          }
        }, 1600);
      }
    }
  });
}

stateMod.ensureStoreFirebaseReady().then((ready) => {
  if (ready) {
    bindStoreFirebaseAuthListener();
    stateMod.fetchPlatformConfig(true);
  }
});

// Real HTTPS/localhost Service Worker (sw.js) for true offline PWA caching
if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js?v=112", { updateViaCache: "none" })
    .then((reg) => { if (reg && typeof reg.update === "function") reg.update().catch(() => {}); })
    .catch(() => {});
}

const urlParams = new URLSearchParams(window.location.search);
const storeParam = urlParams.get("s") || urlParams.get("store");
const resolvedStorePhone = salesMod.decodeStoreCode(storeParam);
const counterParam = urlParams.get("counter");
const snParam = urlParams.get("sn") || "";
const staffParam = urlParams.get("staff");

if (resolvedStorePhone && resolvedStorePhone.length === 10) {
  authMod.clearBootShield();
  salesMod.initPublicCustomerStore(resolvedStorePhone);
} else {
  if (S.appState && S.appState.shop && S.appState.shop._needsExpiryPersist) {
    delete S.appState.shop._needsExpiryPersist;
    if (S.appState.shop.isRegistered) stateMod.saveState();
  }
  try {
    stateMod.restoreCartDraft();
    stateMod.initLiquidGlassInteractions();
    stateMod.renderAll();
  } catch (bootErr) {
    console.error("Boot render error:", bootErr);
    authMod.forceLogoutToWelcomeAuth("Session reset — kripya dobara Login ya Sign Up karein.");
  }
  stateMod.fetchPlatformConfig(false);
  stateMod.syncAccountSuspendedOverlay();
  stateMod.startShopTodoReminderWatcher();
  stateMod.hydrateMediaFromIdb();
  stateMod.checkAiModelOfflineCache();
  if (counterParam) {
    authMod.openStaffCounterFromLink(counterParam, snParam, false);
  } else if (staffParam) {
    // Legacy ?staff= URLs are stripped immediately and routed to Lock Screen (ZERO auto-login bypass!)
    authMod.openStaffCounterFromLink("", snParam, true);
  } else {
    authMod.checkPinLockOnBoot();
  }
  if (S.db && stateMod.getShop().isRegistered) {
    stateMod.setSyncDot("ok");
    stateMod.syncToCloud();
  }
  // Silently pre-warm AI Vision model & embeddings 1.5s after boot so My Shop Scan is instant (<1s)
  if (stateMod.getShop().isRegistered) {
    setTimeout(billingMod.prewarmBillingAiVision, 1500);
  }
}
