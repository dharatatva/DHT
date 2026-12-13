/* DukaanSathi Smart Retail POS — ES Module Entry Point & Window Bridge (v107) */
import * as stateMod from "./js/state.js?v=107";
import * as authMod from "./js/auth.js?v=107";
import * as scannerMod from "./js/scanner.js?v=107";
import * as billingMod from "./js/billing.js?v=107";
import * as salesMod from "./js/sales.js?v=107";

const { S } = stateMod;
window.__dsAppBooted = true;

// Bridge all module exports onto window for inline HTML onclick / oninput / onchange handlers
Object.assign(window, stateMod, authMod, scannerMod, billingMod, salesMod);

// Clean obsolete older language pack cache keys from localStorage
try {
  Object.keys(localStorage).forEach(k => {
    if (k.startsWith("dukaanLangPack_") && !k.startsWith("dukaanLangPack_v107_")) {
      localStorage.removeItem(k);
    }
  });
} catch (e) {}

scannerMod.initHandheldBarcodeWedge();
billingMod.initHoldToTalkVoiceButton();

// Sync automatically once Firebase Auth restores persisted owner session on boot;
// If online with Firebase enabled and user is NOT signed in, cleanly route to Login / Create Account!
let unauthedLogoutTimer = null;
if (S.auth) {
  S.auth.onAuthStateChanged((user) => {
    clearTimeout(unauthedLogoutTimer);
    if (user && !user.isAnonymous && !S.isStaffMode && stateMod.getShop().isRegistered) {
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
    } else if (!user && S.db && !S.isStaffMode) {
      stateMod.setSyncDot("off");
      const shop = stateMod.getShop();
      const welcomeOpen = document.getElementById("welcomeAuthOverlay")?.style.display === "flex";
      const isPublicUrl = !!(new URLSearchParams(window.location.search).get("s") || new URLSearchParams(window.location.search).get("store"));
      if (!isPublicUrl && !welcomeOpen && navigator.onLine && shop && shop.isRegistered) {
        unauthedLogoutTimer = setTimeout(() => {
          if (S.auth && !S.auth.currentUser && !S.isStaffMode && navigator.onLine) {
            authMod.forceLogoutToWelcomeAuth("Aapka account login nahi hai — kripya Login karein ya naya Account Create karein.");
          }
        }, 1600);
      }
    }
  });
}

// Real HTTPS/localhost Service Worker (sw.js) for true offline PWA caching
if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js?v=107", { updateViaCache: "none" })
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
