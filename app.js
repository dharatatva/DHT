/* DukaanSathi Smart Retail POS — ES Module Entry Point & Window Bridge (v106) */
import * as stateMod from "./js/state.js?v=106";
import * as authMod from "./js/auth.js?v=106";
import * as scannerMod from "./js/scanner.js?v=106";
import * as billingMod from "./js/billing.js?v=106";
import * as salesMod from "./js/sales.js?v=106";

const { S } = stateMod;
window.__dsAppBooted = true;

// Bridge all module exports onto window for inline HTML onclick / oninput / onchange handlers
Object.assign(window, stateMod, authMod, scannerMod, billingMod, salesMod);

// Clean obsolete older language pack cache keys from localStorage
try {
  Object.keys(localStorage).forEach(k => {
    if (k.startsWith("dukaanLangPack_") && !k.startsWith("dukaanLangPack_v106_")) {
      localStorage.removeItem(k);
    }
  });
} catch (e) {}

scannerMod.initHandheldBarcodeWedge();
billingMod.initHoldToTalkVoiceButton();

// Sync automatically once Firebase Auth restores persisted owner session on boot
if (S.auth) {
  S.auth.onAuthStateChanged((user) => {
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
    }
  });
}

// Real HTTPS/localhost Service Worker (sw.js) for true offline PWA caching
if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js?v=106", { updateViaCache: "none" })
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
  stateMod.restoreCartDraft();
  stateMod.initLiquidGlassInteractions();
  stateMod.renderAll();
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
