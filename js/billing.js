/* DukaanSathi Smart Retail POS — My Shop Catalog, Voice Billing, Spotlight Calc, Parchi, GST & Invoices (v88 ES Module) */
import {
  CALC_LOCKED_SVG,
  MAX_PRODUCT_AI_ANGLES,
  MINI_EYE_OFF_SVG,
  MINI_EYE_OPEN_SVG,
  MINI_TRASH_SVG,
  S,
  animateSalesHeroRoll,
  backfillProductVisualEmbeddings,
  checkAiModelOfflineCache,
  clearCartDraft,
  closeModal,
  compareVisualSignatures,
  compressImageFile,
  computeAiEmbeddingFromDataUrl,
  computeMultiViewAiSampleFromDataUrl,
  cosineSimilarityIntVec,
  ensureAiVisionModelLoaded,
  ensureBarcodeGeneratorLoaded,
  ensureOcrLoaded,
  ensureProductMediaLoaded,
  escapeHtml,
  formatDateDDMMYYYY,
  getProductAiEmbeddings,
  getProductAngleCount,
  getProductMnv3Embeddings,
  getProductVisSigs,
  getShop,
  getTodayKey,
  hideLooseWeightQuickBar,
  isDemoSampleProduct,
  isFuzzyProductMatch,
  loadImageElementFromUrl,
  markCustomerCloudDirty,
  markProductCloudDeleted,
  markProductCloudDirty,
  markProductMediaDeleted,
  markProductMediaDirty,
  mergeProductAngleSample,
  normalizeHindiVoice,
  observeLazyIdbImages,
  openModal,
  playAddChime,
  playDeleteSweepSound,
  playErrorThump,
  playMarimbaScanMatch,
  playRepeatScanChime,
  playSuccessChord,
  playUiTick,
  playUndoTone,
  pulseLiquidVoiceWave,
  recordStoreAuditLog,
  renderAll,
  safeImageUrl,
  safeOpenExternal,
  saveCartDraft,
  saveState,
  scoreProductMultiAngle,
  setMorphPayOpen,
  showBillStockWarning,
  syncMorphCheckoutPillWidth,
  speak,
  startLiveVoiceWaveTimer,
  stopLiveVoiceWaveTimer,
  syncLiquidGlidingTabs,
  syncSmartBottomDock,
  t,
  tapHaptic,
  toHinglishText,
  toPhoneticKey,
  toggleReceiptShareBloom,
  triggerOneShotWaveSheen,
  updateLiquidSearchBud
} from "./state.js?v=88";
import { checkPinCooldown, openAppConfirmModal, recordPinFailure } from "./auth.js?v=88";
import {
  closeHybridScanner,
  closeTopSplitScanner,
  findProductByBarcode,
  normalizeBarcodeStr,
  openHybridScanner,
  openTopSplitScanner,
  syncSpotlightScrollLock
} from "./scanner.js?v=88";
import {
  autoUpsertCustomer,
  computeExpectedGallaCash,
  computeStoreStockValuation,
  getPublicStoreUrl,
  getTodayExpensesTotal,
  openProfileModal,
  pushCustomerLedgerEntry,
  renderProfileModal,
  renderSalesDataSheet,
  renderUnifiedCustomers
} from "./sales.js?v=88";

/* ==================== 6. HEADER, HOLD BILL & NAVIGATION ==================== */
export function getStoreMonogram(name) {
  const w = (name || "DS").trim().split(/\s+/);
  return w.length >= 2 ? (w[0][0] + w[1][0]).toUpperCase() : w[0].slice(0, 2).toUpperCase();
}
export function renderStoreLogoHtml(shop) { const safeLogo = safeImageUrl(shop && shop.logo); return safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="${escapeHtml((shop && shop.name) || "Store")}" />` : escapeHtml(getStoreMonogram(shop && shop.name)); }

export function renderTopHeader() {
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

  document.getElementById("headerBackToShopBtn").className = "header-back-pill" + (S.activeViewName !== "shop" ? " show" : "");

  const lockBtn = document.getElementById("headerLockBtn");
  if (lockBtn) {
    const hasPin = !!(shop.appPin && shop.appPin.length === 4);
    lockBtn.classList.toggle("is-pin-active", hasPin || S.isStaffMode);
    lockBtn.title = S.isStaffMode ? "Unlock Owner Mode" : (hasPin ? "Lock App Now" : "Set App Lock PIN");
  }

  const rightPills = document.getElementById("headerRightPills");
  const holdPills = document.getElementById("headerHoldPills");
  const subStatus = document.getElementById("topSubStatus");

  document.body.classList.toggle("tab-billing", S.activeViewName === "billing");
  if (S.activeViewName === "billing") {
    subStatus.innerText = S.isStaffMode ? "Staff • Make Bill" : "Make Bill";
    rightPills.style.display = "none";
    holdPills.style.display = "flex";
    const heldCount = (shop.heldBills || []).length;
    document.getElementById("holdCurrentBillBtn").style.display = S.cart.length > 0 ? "flex" : "none";
    document.getElementById("heldBillsBadgeBtn").style.display = heldCount > 0 ? "flex" : "none";
    document.getElementById("heldBillsCount").innerText = heldCount;
  } else {
    subStatus.innerText = S.isStaffMode ? "Staff Mode (Owner PIN)" : "My Profile";
    rightPills.style.display = "flex";
    holdPills.style.display = "none";
  }
}

export function holdCurrentBill() {
  if (S.cart.length === 0) return;
  const shop = getShop();
  if (!shop.heldBills) shop.heldBills = [];
  const bd = computeCartBillingBreakdown();
  shop.heldBills.unshift({
    id: "hold_" + Date.now(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    total: bd.finalTotal,
    phone: S.activeLoyaltyPhone,
    buyerGstin: S.cartBuyerGstin || "",
    buyerName: S.cartBuyerName || "",
    buyerAddress: S.cartBuyerAddress || "",
    buyerPhone: S.cartBuyerPhone || "",
    buyerState: S.cartBuyerState || "",
    discount: S.cartDiscount,
    chargeValues: JSON.parse(JSON.stringify(S.cartChargeValues || {})),
    items: JSON.parse(JSON.stringify(S.cart))
  });
  S.cart = [];
  S.cartDiscount = 0;
  S.cartBuyerGstin = "";
  S.cartBuyerName = "";
  S.cartBuyerAddress = "";
  S.cartBuyerPhone = "";
  S.cartBuyerState = "";
  S.cartChargeValues = {};
  S.isLoyaltyRedeemed = false;
  S.isLoyaltyDrawerOpen = false;
  S.activeLoyaltyPhone = "";
  document.getElementById("billingLoyaltyPhone").value = "";
  hideLooseWeightQuickBar();
  clearCartDraft();
  saveState();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  playUiTick();
  speak("Bill placed on hold.");
}

export function renderHeldBillsList() {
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

export function openHeldBillsModal() {
  renderHeldBillsList();
  openModal("heldBillsModal");
}

export function deleteHeldBill(idx) {
  const shop = getShop();
  if (!shop.heldBills || !shop.heldBills[idx]) return;
  tapHaptic();
  playUndoTone();
  shop.heldBills.splice(idx, 1);
  saveState();
  renderTopHeader();
  renderHeldBillsList();
}

export function restoreHeldBill(idx) {
  const shop = getShop();
  const target = shop.heldBills[idx];
  if (!target) return;
  shop.heldBills.splice(idx, 1);
  if (S.cart.length > 0) holdCurrentBill();
  S.cart = target.items;
  S.cartDiscount = Number(target.discount) || 0;
  S.cartBuyerGstin = target.buyerGstin || "";
  S.cartBuyerName = target.buyerName || "";
  S.cartBuyerAddress = target.buyerAddress || "";
  S.cartBuyerPhone = target.buyerPhone || "";
  S.cartBuyerState = target.buyerState || "";
  S.cartChargeValues = target.chargeValues ? JSON.parse(JSON.stringify(target.chargeValues)) : {};
  S.activeLoyaltyPhone = target.phone || "";
  document.getElementById("billingLoyaltyPhone").value = S.activeLoyaltyPhone;
  closeModal("heldBillsModal");
  saveCartDraft();
  saveState();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  playAddChime();
}

let billingAiPrewarmStarted = false;
export async function prewarmBillingAiVision() {
  if (billingAiPrewarmStarted) return;
  const hasPhotoProducts = (getShop().products || []).some(p => !!p.photo);
  if (!hasPhotoProducts) return;
  const offlineCached = await checkAiModelOfflineCache();
  if (!navigator.onLine && !offlineCached) return;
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

export function switchBottomTab(tabName) {
  tapHaptic();
  playUiTick();
  stopActiveVoiceSearch();
  closeHybridScanner();
  if (tabName !== "billing") {
    stopDirectVoiceBilling();
    closeTopSplitScanner();
    hideLooseWeightQuickBar();
    S.isLoyaltyDrawerOpen = false;
  }
  S.activeViewName = tabName;
  document.body.classList.toggle("tab-billing", tabName === "billing");
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const targetView = document.getElementById("view-" + tabName);
  if (targetView) targetView.classList.add("active");
  document.getElementById("navTabShop").className = "nav-tab mp-nav-pill" + (tabName === "shop" ? " active" : "");
  document.getElementById("navTabBill").className = "nav-tab mp-nav-pill mp-nav-bill" + (tabName === "billing" ? " active" : "");
  document.getElementById("navTabSales").className = "nav-tab mp-nav-pill" + (tabName === "sales" ? " active" : "");
  const shopToggle = document.getElementById("shopFloatingToggle");
  const shopDock = document.getElementById("shopThumbDock");
  if (shopToggle) {
    shopToggle.style.display = (tabName === "shop" && !S.isStaffMode) ? "inline-flex" : "none";
  }
  if (shopDock) {
    shopDock.style.display = (tabName === "shop" && (S.isStaffMode || S.shopSubTab === "CATALOG")) ? "flex" : "none";
  }
  const billDock = document.getElementById("billingBottomDock");
  const billFab = document.getElementById("billingFloatingTools");
  if (tabName === "billing") {
    if (billDock) {
      billDock.style.display = "flex";
      billDock.classList.toggle("has-cart", S.cart.length > 0);
    }
    if (billFab) {
      billFab.style.display = "flex";
      billFab.classList.toggle("has-cart", S.cart.length > 0);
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

/* ==================== 7B. MY SHOP CATALOG, SAFE DEMO CLEAR & PRO PRODUCT DETAIL CARD ==================== */
export function setShopTagFilter(tag) {
  playUiTick();
  shopGridLimit = 60;
  S.shopTagFilter = tag;
  document.getElementById("shopTagAll").className = "filter-pill" + (tag === "ALL" ? " active" : "");
  document.getElementById("shopTagNew").className = "filter-pill" + (tag === "NEW" ? " active" : "");
  document.getElementById("shopTagClearance").className = "filter-pill" + (tag === "CLEARANCE" ? " active" : "");
  renderMyShopCatalog();
}

export function toggleLowStockFilter() {
  tapHaptic();
  playUiTick();
  shopGridLimit = 60;
  S.lowStockOnlyFilter = !S.lowStockOnlyFilter;
  renderMyShopCatalog();
}

// SAFE Saaf Demo: removes ONLY pre-seeded demo items, preserves all user-added real products, hides button permanently
export function clearSampleDemoItems() {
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

export function renderMyShopCatalog() {
  renderShopDashboardWidgets();
  const shop = getShop();
  const rawQuery = document.getElementById("shopSearchInput").value || "";
  const clearBtn = document.getElementById("shopSearchClearBtn");
  if (clearBtn) clearBtn.style.display = rawQuery.trim().length > 0 ? "flex" : "none";

  // Staff Mode guard: hide Clear Demo button from staff
  const demoBtn = document.getElementById("clearDemoItemsBtn");
  if (demoBtn) {
    const hasDemoItems = !S.isStaffMode && !shop.demoCleared && (shop.products || []).some(isDemoSampleProduct);
    demoBtn.style.display = hasDemoItems ? "inline-flex" : "none";
  }

  const lowItems = shop.products.filter(p => p.stock <= (p.alertLimit || 5));

  const pillBtn = document.getElementById("floatingLowStockBtn");
  if (pillBtn) pillBtn.className = "filter-pill low-stock-pill" + (S.lowStockOnlyFilter ? " active-filter" : "");
  const lowTxt = document.getElementById("lowStockPillText");
  if (lowTxt) lowTxt.innerText = S.lowStockOnlyFilter ? `${t("filter_low", "Low")} (${lowItems.length}) ✕` : `${t("filter_low", "Low")} (${lowItems.length})`;

  const isFiltered = !!(S.lowStockOnlyFilter || S.shopTagFilter !== "ALL" || rawQuery.trim());
  let list = shop.products;
  if (S.lowStockOnlyFilter) list = lowItems;
  if (S.shopTagFilter !== "ALL") list = list.filter(p => p.tag === S.shopTagFilter);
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

export function loadMoreShopGrid() {
  tapHaptic();
  playUiTick();
  shopGridLimit += 60;
  renderMyShopCatalog();
}
export function loadMoreBillingGrid() {
  tapHaptic();
  playUiTick();
  billingGridLimit += 60;
  renderBillingGrid();
}
export function loadMoreCustomersList() {
  tapHaptic();
  playUiTick();
  S.customersListLimit += 60;
  renderUnifiedCustomers();
}
export function loadMoreBillsList() {
  tapHaptic();
  playUiTick();
  S.billsListLimit += 50;
  renderSalesDataSheet();
}

let isQuickBuyPriceVisible = false;
let pendingDeleteProdId = null;

const BARCODE_MINI_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5v14"></path><path d="M8 5v14"></path><path d="M12 5v14"></path><path d="M17 5v14"></path><path d="M21 5v14"></path></svg>`;

export function renderQuickItemStatsGrid(p) {
  const statsGrid = document.getElementById("quickItemStatsGrid");
  if (!statsGrid || !p) return;

  const isLow = p.stock <= (p.alertLimit || 5);
  const actualBuy = (p.buy && p.buy > 0) ? `₹${p.buy}` : "—";
  const buyDisplay = isQuickBuyPriceVisible ? actualBuy : "****";

  if (S.isStaffMode) {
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

export function toggleQuickBuyPriceReveal(ev) {
  if (ev) ev.stopPropagation();
  playUiTick();
  isQuickBuyPriceVisible = !isQuickBuyPriceVisible;
  const p = getShop().products.find(item => item.id === S.activeQuickItemId);
  if (p) renderQuickItemStatsGrid(p);
}

export function openShopItemQuickModal(prodId) {
  playUiTick();
  S.activeQuickItemId = prodId;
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
  const hasV3Vec = getProductMnv3Embeddings(p).length > 0;
  const aiChip = hasRealPhoto
    ? `<span class="quick-ai-badge"><span class="quick-ai-dot"></span>${hasV3Vec ? "AI v3" : "AI"} Ready • ${angleCount}/${MAX_PRODUCT_AI_ANGLES}</span>`
    : "";
  const addAngleChip = (!S.isStaffMode && hasRealPhoto && angleCount < MAX_PRODUCT_AI_ANGLES)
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
  if (editBtn) editBtn.style.display = S.isStaffMode ? "none" : "inline-flex";
  if (actionsWrap) actionsWrap.classList.toggle("is-staff-only", !!S.isStaffMode);

  renderQuickItemStatsGrid(p);
  openModal("shopItemQuickModal");
  if (p.photo && String(p.photo).startsWith("idb:")) {
    ensureProductMediaLoaded(p.id).then((u) => {
      if (u && S.activeQuickItemId === p.id && document.getElementById("shopItemQuickModal")?.classList.contains("open")) {
        openShopItemQuickModal(p.id);
      }
    });
  }
}

export function triggerQuickAddAnglePhoto(ev) {
  if (ev) ev.stopPropagation();
  if (S.isStaffMode || !S.activeQuickItemId) return;
  tapHaptic();
  playUiTick();
  const inp = document.getElementById("quickAddAnglePhotoInput");
  if (!inp) return;
  inp.value = "";
  inp.click();
}

export function handleQuickAddAnglePhoto(ev) {
  const f = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
  if (!f || !S.activeQuickItemId) return;
  const p = getShop().products.find(item => item.id === S.activeQuickItemId);
  if (!p) return;

  compressImageFile(f, 320, async (dataUrl, visSig, aiEmb, _sr, hsvHist) => {
    let finalEmb = aiEmb;
    let finalHsv = hsvHist || null;
    if (!finalEmb || (Array.isArray(finalEmb) && !finalEmb.length)) {
      const model = await ensureAiVisionModelLoaded();
      if (model) {
        const mv = await computeMultiViewAiSampleFromDataUrl(dataUrl);
        finalEmb = mv.embs;
        if (!finalHsv) finalHsv = mv.hsvHist;
      }
    }
    mergeProductAngleSample(p, visSig, finalEmb, { forceAdd: true, hsvHist: finalHsv });
    saveState();
    playSuccessChord();
    const count = getProductAngleCount(p);
    openShopItemQuickModal(p.id);
    speak(`Angle ${count} of ${MAX_PRODUCT_AI_ANGLES} saved for ${p.name}.`);
  });
}

let photoViewerContext = "QUICK"; // "QUICK" | "FORM"

export function openPhotoViewerModal(ctx = "QUICK") {
  photoViewerContext = ctx;
  let imgSrc = "";
  let title = "Product Photo";
  let sub = "";

  if (ctx === "FORM") {
    imgSrc = (S.tempProdPhoto && !S.tempProdPhoto.startsWith("idb:")) ? S.tempProdPhoto : "";
    const nm = (document.getElementById("prodNameInput")?.value || "").trim();
    const pr = (document.getElementById("prodSellInput")?.value || "").trim();
    title = nm || "Product Photo";
    sub = pr ? `₹${pr} / ${prodModalUnit}` : "Tap below to change or remove";
  } else {
    const p = getShop().products.find(item => item.id === S.activeQuickItemId);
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

export function closePhotoViewerModal() {
  playUiTick();
  const modal = document.getElementById("photoViewerModal");
  if (modal) modal.classList.remove("open");
}

export function onProductModalPhotoTap() {
  if (S.tempProdPhoto && !S.tempProdPhoto.startsWith("idb:")) {
    openPhotoViewerModal("FORM");
  } else {
    triggerProductModalCamera();
  }
}

export function changeProductPhotoFromViewer() {
  closePhotoViewerModal();
  setTimeout(() => triggerProductModalCamera(), 80);
}

let tempProdPhotoRemoved = false;
export function removeProductPhotoFromViewer() {
  tapHaptic();
  playUndoTone();
  S.tempProdPhoto = "";
  tempProdSmartReadImg = "";
  tempProdVisSig = null;
  tempProdHsvHist = null;
  tempProdAiEmb = null;
  tempProdPhotoRemoved = true;
  syncSmartReadBarVisibility("PRODUCT");
  const prev = document.getElementById("prodPhotoPreview");
  if (prev) prev.innerHTML = PROD_PHOTO_PLACEHOLDER_HTML;
  const picker = document.getElementById("prodPhotoThumbLabel");
  if (picker) picker.classList.remove("has-photo");
  closePhotoViewerModal();
}

export function quickRestockActiveItem(delta) {
  if (!S.activeQuickItemId || !delta || delta <= 0) return;
  const p = getShop().products.find(item => item.id === S.activeQuickItemId);
  if (!p) return;
  tapHaptic();
  playAddChime();
  p.stock = Math.round(((Number(p.stock) || 0) + Number(delta)) * 100) / 100;
  saveState();
  renderQuickItemStatsGrid(p);
  renderAll();
}

export function promptCustomRestockActiveItem() {
  if (S.isStaffMode || !S.activeQuickItemId) return;
  const p = getShop().products.find(item => item.id === S.activeQuickItemId);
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

export function addQuickItemToBill() {
  closeModal("shopItemQuickModal");
  switchBottomTab("billing");
  addProductToCart(S.activeQuickItemId, 1);
}

export function editQuickItemFromShop() {
  closeModal("shopItemQuickModal");
  openProductModal(S.activeQuickItemId);
}

export function requestDeleteEditingProduct(fromSlider = false) {
  if (S.isStaffMode || !S.editingProdId) return;
  S.activeQuickItemId = S.editingProdId;
  pendingDeleteProdId = S.editingProdId;
  requestDeleteQuickItem(fromSlider);
}

export function requestDeleteQuickItem(fromSlider = false) {
  if (S.isStaffMode || !S.activeQuickItemId) return;
  const shop = getShop();
  const item = shop.products.find(p => p.id === S.activeQuickItemId);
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

export function openOwnerPinVerifyModal(title, subtitle, onSuccess) {
  S.deletePinBuffer = "";
  S.pendingPinActionCallback = typeof onSuccess === "function" ? onSuccess : null;
  updateDeletePinDots();
  const titleEl = document.getElementById("deletePinTitle");
  if (titleEl) titleEl.innerText = title || "Malik PIN Confirm Karein";
  const subEl = document.getElementById("deletePinSubtitle");
  if (subEl) subEl.innerText = subtitle || "Aage badhne ke liye 4-Digit Malik PIN daalein";
  openModal("deletePinModal");
}

export function pressDeletePinKey(d) {
  if (checkPinCooldown("deletePinSubtitle")) return;
  tapHaptic();
  playUiTick();
  if (S.deletePinBuffer.length >= 4) return;
  S.deletePinBuffer += d;
  updateDeletePinDots();

  if (S.deletePinBuffer.length === 4) {
    const expected = getShop().appPin;
    if (expected && S.deletePinBuffer === expected) {
      S.pinFailedAttempts = 0;
      const cb = S.pendingPinActionCallback;
      S.pendingPinActionCallback = null;
      S.deletePinBuffer = "";
      updateDeletePinDots();
      closeModal("deletePinModal");
      if (cb) cb();
      else executeDeleteQuickItem();
    } else {
      playUndoTone();
      S.deletePinBuffer = "";
      updateDeletePinDots();
      recordPinFailure("deletePinSubtitle", "Incorrect Owner PIN");
    }
  }
}

export function clearDeletePinInput() {
  tapHaptic();
  playUiTick();
  S.deletePinBuffer = "";
  updateDeletePinDots();
}

export function backspaceDeletePinKey() {
  tapHaptic();
  playUiTick();
  if (!S.deletePinBuffer.length) return;
  S.deletePinBuffer = S.deletePinBuffer.slice(0, -1);
  updateDeletePinDots();
}

export function updateDeletePinDots() {
  const spans = document.querySelectorAll("#deletePinDotsDisplay span");
  spans.forEach((s, idx) => {
    if (idx < S.deletePinBuffer.length) s.classList.add("filled");
    else s.classList.remove("filled");
  });
}

export function executeDeleteQuickItem() {
  const targetId = pendingDeleteProdId || S.activeQuickItemId;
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

export function deleteQuickItemFromShop() {
  requestDeleteQuickItem();
}

/* ==================== CLEAN INLINE VOICE SEARCH (NO EXTRA STRIP; TAP RED MIC TO STOP) ==================== */
let activeVoiceSearchRec = null;
let activeVoiceSearchCleanup = null;
let activeVoiceSafetyTimer = null;

export function stopActiveVoiceSearch() {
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

export function startVisualVoiceSearch(inputId, onRecognized) {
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

export function voicePriceCheck() {
  startVisualVoiceSearch("shopSearchInput", (hinglish) => {
    renderMyShopCatalog();
    const match = getShop().products.find(p => isFuzzyProductMatch(p.name, hinglish));
    if (match) speak(`${match.name} ka rate ${match.sell} rupaye hai.`);
  });
}

export function voiceFilterInput(id, cb) {
  startVisualVoiceSearch(id, () => {
    if (cb) cb();
  });
}



/* ==================== 9. PAUSE-TOLERANT CONTINUOUS MULTI-ITEM VOICE BILLING (EN-IN + HINGLISH) ==================== */
let directVoiceRec = null;
let voiceSilenceTimer = null;
let voiceMaxDurationTimer = null;
let voiceRestartTimer = null;
let voiceBillFinalizedIndex = -1;
let voiceBillLastAddedKey = "";
let voiceBillLastAddedAt = 0;

export function onSpotlightDarkLayerClick() {
  // Never dismiss Calculator via backdrop tap (closes only via X); smoothly dismiss Voice Spotlight on backdrop tap
  if (document.body.classList.contains("calc-spotlight-open")) return;
  if (document.body.classList.contains("voice-spotlight-open")) {
    tapHaptic();
    playUiTick();
    stopDirectVoiceBilling();
  }
}

export function syncBillingStatusRow() {
  const shop = getShop();
  const isBilling = S.activeViewName === "billing";
  const bMode = shop.billingTypeMode || "KACHCHA";
  const isGstActive = (bMode === "ONLY_GST") || (bMode === "BOTH" && shop.currentBillMode === "GST");
  const showGstParty = !!(isBilling && S.cart.length > 0 && isGstActive);
  const showLoyalty = !!(isBilling && S.cart.length > 0 && shop.loyaltyEnabled);
  const showVoice = !!(isBilling && S.voiceKeepAliveActive);

  const row = document.getElementById("mpPtsFloatRow");
  const gstBtn = document.getElementById("checkoutGstPartyBtn");
  const gstLbl = document.getElementById("checkoutGstPartyLabel");
  const ptsBtn = document.getElementById("checkoutPtsToggleBtn");
  const ptsLbl = document.getElementById("checkoutPtsLabel");
  const voiceStrip = document.getElementById("liveVoiceStrip");
  const billView = document.getElementById("view-billing");

  if (row) {
    row.style.display = (showGstParty || showLoyalty || showVoice) ? "flex" : "none";
    row.classList.toggle("has-both", (showGstParty || showLoyalty) && showVoice);
  }
  if (gstBtn) {
    const hasParty = !!(S.cartBuyerGstin || S.cartBuyerName);
    gstBtn.style.display = showGstParty ? "inline-flex" : "none";
    gstBtn.className = "pts-mini-pill mp-pts-chip v82-gst-party-chip" + (hasParty ? " is-filled" : "");
    if (gstLbl) {
      if (S.cartBuyerName && S.cartBuyerGstin) {
        const shortN = S.cartBuyerName.length > 14 ? S.cartBuyerName.slice(0, 14) + "…" : S.cartBuyerName;
        gstLbl.innerText = `✓ ${shortN} • ${S.cartBuyerGstin.slice(0, 6)}…`;
      } else if (S.cartBuyerName) {
        const shortN = S.cartBuyerName.length > 18 ? S.cartBuyerName.slice(0, 18) + "…" : S.cartBuyerName;
        gstLbl.innerText = `✓ ${shortN}`;
      } else if (S.cartBuyerGstin) {
        gstLbl.innerText = `✓ GSTIN ${S.cartBuyerGstin.slice(0, 8)}…`;
      } else {
        gstLbl.innerText = "+ GST Party";
      }
    }
  }
  if (ptsBtn) {
    ptsBtn.style.display = showLoyalty ? "inline-flex" : "none";
    ptsBtn.className = "pts-mini-pill mp-pts-chip v40-pts-chip" + (S.isLoyaltyDrawerOpen ? " active" : "");
  }
  if (ptsLbl) {
    ptsLbl.innerText = (showLoyalty && (showVoice || showGstParty)) ? "Pts" : t("lbl_loyalty_pts", "Loyalty Pts");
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

export function syncBillingFabVoiceOffset() {
  const billFab = document.getElementById("billingFloatingTools");
  if (billFab) billFab.classList.toggle("has-voice", !!S.voiceKeepAliveActive);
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

export function getCloudVoiceMode() {
  const m = getShop().cloudVoiceMode || "OFF";
  return ["OFF", "AUTO", "GROQ", "SARVAM"].includes(m) ? m : "OFF";
}

export function canUseCloudHoldToTalk() {
  const mode = getCloudVoiceMode();
  if (mode === "OFF") return false;
  if (!S.cloudFn || !navigator.onLine) return false;
  if (!S.auth || !S.auth.currentUser) return false;
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return false;
  }
  return true;
}

export function getBestRecorderMimeType() {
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

export function blobToBase64String(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function releaseCloudVoiceMediaHandles() {
  clearTimeout(cloudVoiceAutoStopTimer);
  cloudVoiceRecordingActive = false;
  if (cloudVoiceStream) {
    cloudVoiceStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
    cloudVoiceStream = null;
  }
  cloudVoiceRecorder = null;
}

export async function startCloudHoldToTalkRecording() {
  const btn = document.getElementById("directVoiceMicBtn");
  if (S.topScannerRunning) closeTopSplitScanner();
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
  S.voiceKeepAliveActive = true;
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
      S.voiceKeepAliveActive = false;
      cleanupVoiceUI();
      return;
    }

    const stEl = document.getElementById("liveVoiceStatusText");
    if (stEl) stEl.innerText = "Transcribing cleanly...";

    try {
      const audioBlob = new Blob(chunksCopy, { type: recMime });
      const dataUrl = await blobToBase64String(audioBlob);
      const catalogHints = (getShop().products || []).slice(0, 25).map(p => p.name).filter(Boolean);
      const sttCall = S.cloudFn.httpsCallable("transcribeRetailVoice");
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
            S.voiceKeepAliveActive = false;
            cleanupVoiceUI();
          }
        }, 1600);
      } else {
        if (stEl) stEl.innerText = "No speech detected • Hold & speak again";
        setTimeout(() => {
          if (!cloudVoiceRecordingActive && !directVoiceRec) {
            S.voiceKeepAliveActive = false;
            cleanupVoiceUI();
          }
        }, 1200);
      }
    } catch (err) {
      playErrorThump();
      if (stEl) stEl.innerText = (err && err.message) ? String(err.message) : "Cloud voice unavailable • Try tap mode";
      setTimeout(() => {
        if (!cloudVoiceRecordingActive && !directVoiceRec) {
          S.voiceKeepAliveActive = false;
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

export function stopCloudHoldToTalkRecording() {
  clearTimeout(cloudVoiceAutoStopTimer);
  if (cloudVoiceRecorder && cloudVoiceRecorder.state === "recording") {
    try { cloudVoiceRecorder.stop(); } catch (e) {
      releaseCloudVoiceMediaHandles();
      S.voiceKeepAliveActive = false;
      cleanupVoiceUI();
    }
  } else {
    releaseCloudVoiceMediaHandles();
  }
}

export function initHoldToTalkVoiceButton() {
  const btn = document.getElementById("directVoiceMicBtn");
  if (!btn || btn.dataset.httWired === "1") return;
  btn.dataset.httWired = "1";

  btn.addEventListener("contextmenu", (ev) => ev.preventDefault());

  btn.addEventListener("pointerdown", (ev) => {
    if (ev.button && ev.button !== 0) return;
    if (S.voiceKeepAliveActive || cloudVoiceRecordingActive) return;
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
      if (statusEl && S.voiceKeepAliveActive) {
        statusEl.innerText = "Finishing voice...";
      }
      // Small 420ms tail lets browser deliver the final recognized word cleanly before stopping
      clearTimeout(voiceHoldReleaseTailTimer);
      voiceHoldReleaseTailTimer = setTimeout(() => {
        if (S.voiceKeepAliveActive) stopDirectVoiceBilling();
      }, 420);
    }
  };

  btn.addEventListener("pointerup", finishHoldRelease);
  btn.addEventListener("pointercancel", finishHoldRelease);
  window.addEventListener("pointerup", finishHoldRelease);
}

export function onDirectVoiceMicClick(ev) {
  if (Date.now() < voiceHoldSuppressClickUntil) {
    if (ev) ev.preventDefault();
    return;
  }
  triggerDirectVoiceBilling({ holdMode: false });
}

export function triggerDirectVoiceBilling(opts = {}) {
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
  if (S.voiceKeepAliveActive) {
    stopDirectVoiceBilling();
    return;
  }

  if (S.topScannerRunning) closeTopSplitScanner();
  setMorphPayOpen(false, true);

  S.voiceKeepAliveActive = true;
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

export function resetBillingVoiceSilenceTimer(ms) {
  clearTimeout(voiceSilenceTimer);
  voiceSilenceTimer = setTimeout(() => {
    if (S.voiceKeepAliveActive) stopDirectVoiceBilling();
  }, ms);
}

export function startVoiceLoop(SR) {
  if (!S.voiceKeepAliveActive) return;
  voiceBillFinalizedIndex = -1;

  try {
    const rec = new SR();
    directVoiceRec = rec;
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      if (!S.voiceKeepAliveActive) return;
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
      if (!S.voiceKeepAliveActive) return;
      const err = ev && ev.error ? ev.error : "";
      if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
        stopDirectVoiceBilling();
        speak("Mic permission allow karein.");
      }
    };

    rec.onend = () => {
      if (!S.voiceKeepAliveActive) {
        cleanupVoiceUI();
        return;
      }
      // Keep mic silently alive if Android drops recognition during a short pause
      clearTimeout(voiceRestartTimer);
      voiceRestartTimer = setTimeout(() => {
        if (S.voiceKeepAliveActive) startVoiceLoop(SR);
      }, 140);
    };

    rec.start();
  } catch (e) {
    stopDirectVoiceBilling();
  }
}

export function stopDirectVoiceBilling() {
  if (cloudVoiceRecordingActive) {
    cloudVoiceChunks = [];
    if (cloudVoiceRecorder) {
      try { cloudVoiceRecorder.onstop = null; cloudVoiceRecorder.stop(); } catch (e) {}
    }
    releaseCloudVoiceMediaHandles();
  }
  S.voiceKeepAliveActive = false;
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

export function cleanupVoiceUI() {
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

export function extractVoiceQtyFromClause(clauseNorm) {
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

export function levenshteinDistance(a, b) {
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

export function expandVoiceAliases(rawText) {
  return String(rawText || "")
    .split(/\s+/)
    .filter(Boolean)
    .map(tok => VOICE_RETAIL_ALIASES[tok] || tok)
    .join(" ");
}

export function fuzzyTokenSimilarity(a, b) {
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

export function findBestProductForVoiceClause(clauseRaw) {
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

export function parseAndAddVoiceItems(raw) {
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

export function getOrCreateProdVoiceHintEl() {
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

export function showProdVoiceGuideHint(text, mode = "listening") {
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

export function hideProdVoiceGuideHint(delayMs = 0) {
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

export function flashVoiceFilledField(targetEl) {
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

export function stopProdNameVoice(keepDoneHint = false) {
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

export function voiceFillExpenseInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const noteEl = document.getElementById("expenseNoteInput");
  const amtEl = document.getElementById("expenseAmountInput");
  const micBtn = document.getElementById("expenseVoiceMicBtn");
  const origPh = noteEl ? noteEl.placeholder : "";
  if (noteEl) noteEl.placeholder = "Listening... (e.g. Chai 50)";
  if (micBtn) micBtn.classList.add("voice-active");

  const cleanup = () => {
    if (noteEl) noteEl.placeholder = origPh;
    if (micBtn) micBtn.classList.remove("voice-active");
  };

  try {
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      const raw = String(e.results[0][0].transcript || "").trim();
      const text = toHinglishText(raw);
      const amtMatch = text.match(/(?:rs\.?|₹|rupaye|rupees|rupee)?\s*(\d+(?:\.\d{1,2})?)\s*(?:rs\.?|₹|rupaye|rupees|rupee)?/i);
      if (amtMatch && amtEl) {
        amtEl.value = amtMatch[1];
        const cleanedNote = text.replace(amtMatch[0], " ").replace(/\s+/g, " ").trim();
        if (noteEl && cleanedNote) noteEl.value = cleanedNote;
      } else if (noteEl) {
        noteEl.value = text;
      }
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

export function voiceFillField(id, mode = "text") {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const inputEl = document.getElementById(id);
  if (!inputEl) return;
  const origPh = inputEl.placeholder || "";
  const row = inputEl.closest(".name-input-row");
  const micBtn = row ? row.querySelector(".inline-mic-btn") : null;
  inputEl.placeholder = "Listening... speak now";
  if (micBtn) micBtn.classList.add("voice-active");

  const cleanup = () => {
    inputEl.placeholder = origPh;
    if (micBtn) micBtn.classList.remove("voice-active");
  };

  try {
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      const raw = String(e.results[0][0].transcript || "").trim();
      let val = toHinglishText(raw);
      if (mode === "phone") {
        const digits = val.replace(/\D/g, "");
        val = digits.length >= 10 ? digits.slice(-10) : digits;
      } else if (mode === "gstin") {
        val = val.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
      } else if (mode === "number") {
        const m = val.match(/\d+(?:\.\d{1,2})?/);
        val = m ? m[0] : val.replace(/[^\d.]/g, "");
      }
      inputEl.value = val;
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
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

export function isPrecededByDigit(str, idx) {
  const before = str.slice(0, idx).replace(/\s+$/, "");
  return /\d$/.test(before);
}

export function mergeSpeechSegments(segments) {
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

export function parseSmartProductVoice(rawInput) {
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

export function applyParsedProductVoice(rawTranscript, isLiveUpdate = false, lastApplied = null) {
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
  if (!S.isStaffMode && parsed.buy !== null && parsed.buy > 0 && buyInp) {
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

export function finishProdVoiceSession(playChimeIfFilled = true) {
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
export function voiceFillProductNameAndRate() {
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
  const defaultTip = S.isStaffMode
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

let hubContext = "BILL", lastSnappedPhotoDataUrl = "", lastSnappedVisSig = null, lastSnappedHsvHist = null, lastSnappedAiEmb = null;
let tempLoosePhoto = "", tempLooseVisSig = null, tempLooseHsvHist = null, tempLooseAiEmb = null;

export function ensureLoosePhotoPickerWired() {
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
      compressImageFile(f, 320, (url, sig, emb, _sr, hsvHist) => {
        tempLoosePhoto = url;
        tempLooseVisSig = sig;
        tempLooseHsvHist = hsvHist || null;
        tempLooseAiEmb = emb;
        iconBox.innerHTML = `<img src="${url}" />`;
        playAddChime();
      });
    };
    document.body.appendChild(fileInp);
  }
  iconBox.onclick = () => fileInp.click();
}

export function openSmartCameraHub(mode = "PHOTO", ctx = "BILL") {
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

export function closeSmartCameraHub() { closeModal("smartCameraHubModal"); }
export function switchHubMode(mode) {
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

export async function handlePhotoMatchCapture(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  document.getElementById("photoMatchResultArea").style.display = "flex";
  document.getElementById("photoMatchStatusBadge").innerText = "🔍 Checking existing items...";
  compressImageFile(f, 320, async (url, sig, emb, _sr, hsvHist) => {
    lastSnappedPhotoDataUrl = url;
    lastSnappedVisSig = sig;
    lastSnappedHsvHist = hsvHist || null;
    lastSnappedAiEmb = emb;
    const primaryEmb = (Array.isArray(emb) && Array.isArray(emb[0])) ? emb[0] : emb;
    document.getElementById("snappedProdImg").src = url;
    let ocr = "";
    await ensureOcrLoaded();
    if (typeof Tesseract !== "undefined") {
      try { const r = await Tesseract.recognize(url, "eng"); ocr = (r?.data?.text || "").toLowerCase(); } catch (e) {}
    }
    const scored = getShop().products.map(p => {
      const m = scoreProductMultiAngle(p, sig, primaryEmb, hsvHist);
      let sc = m.rawScore;
      const minCut = m.engine === "mnv3" ? 68 : 65;
      if (sc < minCut) sc = 0;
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

export function createNewProductFromSnappedPhoto() {
  const u = lastSnappedPhotoDataUrl, s = lastSnappedVisSig, h = lastSnappedHsvHist, e = lastSnappedAiEmb;
  closeSmartCameraHub();
  openProductModal(null, "", { autoImageUrl: u, autoVisSig: s, autoHsvHist: h, autoAiEmb: e, origin: "VISUAL" });
}

let looseUnitMode = "Kg";
export function setLooseUnit(u) {
  looseUnitMode = u;
  document.getElementById("looseUnitKiloBtn").className = "v-unit-btn" + (u === "Kg" ? " active" : "");
  document.getElementById("looseUnitPieceBtn").className = "v-unit-btn" + (u === "Pcs" ? " active" : "");
  document.getElementById("looseGramChips").style.display = u === "Kg" ? "flex" : "none";
  document.getElementById("looseQtyLabel").innerText = u === "Kg" ? "How many kilos?" : "How many Pieces?";
  document.getElementById("looseRateLabel").innerText = u === "Kg" ? "Selling price of 1 Kg (₹)" : "Selling price of 1 Piece (₹)";
  updateLoosePreview();
}
export function setLooseQty(v) { document.getElementById("looseQtyInput").value = v; updateLoosePreview(); }
export function updateLoosePreview() {
  const q = parseFloat(document.getElementById("looseQtyInput").value) || 0, r = parseFloat(document.getElementById("looseRateInput").value) || 0;
  document.getElementById("looseConfirmBtn").innerText = `OK (Add ₹ ${Math.round(q * r * 10) / 10})`;
}
export function confirmAddLooseItem() {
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
      visSigs: chosenSig ? [chosenSig] : null,
      hsvHist: tempLooseHsvHist || null,
      hsvHists: tempLooseHsvHist ? [tempLooseHsvHist] : null,
      mnv3Emb: null,
      mnv3Embs: null,
      aiEmb: null,
      aiEmbs: null,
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
    if (chosenEmb || tempLooseHsvHist || chosenSig) {
      mergeProductAngleSample(linkedProd, chosenSig, chosenEmb, { forceAdd: true, hsvHist: tempLooseHsvHist });
    }
    shop.products.unshift(linkedProd);
    if (linkedProd.photo || linkedProd.mnv3Emb || linkedProd.aiEmb) markProductMediaDirty(linkedProd.id);
    saveState();
  }

  if (hubContext === "SHOP") {
    closeSmartCameraHub();
    renderAll();
    playAddChime();
    return;
  }
  if (S.activeViewName !== "billing") switchBottomTab("billing");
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

export function onBillingGridTileTap(prodId) {
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  if (prod.unit === "Kg") {
    S.selectedLooseQuickProd = prod;
    document.getElementById("looseQuickItemLabel").innerText = `🌾 ${prod.name} (₹${prod.sell}/Kg):`;
    document.getElementById("looseWeightQuickBar").style.display = "flex";
    playUiTick();
  } else {
    document.getElementById("looseWeightQuickBar").style.display = "none";
    addProductToCart(prod.id, 1);
  }
}

export function applyQuickLooseWeight(kgQty) {
  if (!S.selectedLooseQuickProd) return;
  addProductToCart(S.selectedLooseQuickProd.id, kgQty);
  document.getElementById("looseWeightQuickBar").style.display = "none";
  S.selectedLooseQuickProd = null;
}

export function promptLooseRupeeAmount() {
  if (!S.selectedLooseQuickProd) return;
  const prod = S.selectedLooseQuickProd;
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
      S.selectedLooseQuickProd = null;
    }
  });
}

/* ==================== 10. MODERN SPOTLIGHT CALCULATOR & SMART VOICE ENGINE (v29) ==================== */
let calcNameLocked = false;
let calcVoiceRec = null;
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

const CALC_UNLOCKED_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`;

export function getCalcVoiceMode() {
  const m = getShop().calcVoiceMode || "SIMPLE";
  return ["SIMPLE", "MULTI_ITEM", "LOCK_BURST"].includes(m) ? m : "SIMPLE";
}

export function getCalcVoiceOrder() {
  const o = getShop().calcVoiceOrder || "RATE_QTY";
  return ["RATE_QTY", "QTY_RATE"].includes(o) ? o : "RATE_QTY";
}

export function saveCalcVoiceSettings() {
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

export function syncCalcHeaderAndLockUI() {
  const mode = getCalcVoiceMode();
  const order = getCalcVoiceOrder();
  const pill = document.getElementById("calcVoiceModePill");
  const lockBtn = document.getElementById("calcNameLockBtn");
  const capsule = document.getElementById("calcNameCapsule");
  const nameInp = document.getElementById("calcCustomNameInput");

  const isLockMode = !S.calcDirectCheckout && mode === "LOCK_BURST";
  const isMultiMode = !S.calcDirectCheckout && mode === "MULTI_ITEM";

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

  if (nameInp && !S.calcVoiceActive) {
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

export function cycleCalcVoiceOrderQuick() {
  tapHaptic();
  playUiTick();
  const shop = getShop();
  shop.calcVoiceOrder = getCalcVoiceOrder() === "RATE_QTY" ? "QTY_RATE" : "RATE_QTY";
  saveState();
  syncCalcHeaderAndLockUI();
  const isQtyFirst = shop.calcVoiceOrder === "QTY_RATE";
  showCalcVoiceStrip(
    isQtyFirst ? "Order: Qty × Rate (e.g. 3 nag 250 ke)" : "Order: Rate × Qty (e.g. 250 ke 3)",
    S.calcVoiceActive ? "listening" : "done",
    S.calcVoiceActive ? 0 : 2400
  );
}

export function toggleCalcNameLock() {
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

export function onCalcNameManualInput() {
  const inp = document.getElementById("calcCustomNameInput");
  if (!inp) return;
  if (calcNameLocked && !inp.value.trim()) {
    calcNameLocked = false;
    syncCalcHeaderAndLockUI();
  }
}

export function showCalcVoiceStrip(text, state = "listening", autoHideMs = 0) {
  clearTimeout(calcVoiceFadeTimer);
  const strip = document.getElementById("calcVoiceStrip");
  if (strip) strip.style.display = "none";

  const inp = document.getElementById("calcCustomNameInput");
  const capsule = document.getElementById("calcNameCapsule");

  if (!text) {
    if (capsule) capsule.classList.remove("v39-voice-flash");
    if (!S.calcVoiceActive) syncCalcHeaderAndLockUI();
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
    showCalcHeaderUndoPill(S.calcVoiceActive ? 0 : 3800);
  }

  if (autoHideMs > 0) {
    calcVoiceFadeTimer = setTimeout(() => {
      if (!S.calcVoiceActive) syncCalcHeaderAndLockUI();
    }, autoHideMs);
  }
}

let calcHeaderUndoTimer = null;

export function hideCalcHeaderUndoPill() {
  clearTimeout(calcHeaderUndoTimer);
  const btn = document.getElementById("calcHeaderUndoBtn");
  if (btn) btn.style.display = "none";
}

export function showCalcHeaderUndoPill(autoHideMs = 3500) {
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

export function undoLastCalcManualEntry() {
  if (!calcVoiceAddedUids.length) {
    hideCalcHeaderUndoPill();
    return;
  }
  tapHaptic();
  playUndoTone();
  const uid = calcVoiceAddedUids.pop();
  const idx = S.cart.findIndex(c => c.uid === uid);
  if (idx !== -1) {
    S.cart.splice(idx, 1);
    renderBilling();
  }
  if (calcVoiceAddedUids.length > 0) {
    showCalcHeaderUndoPill(3200);
  } else {
    hideCalcHeaderUndoPill();
  }
}

export function openKachchaCalc(isDirect) {
  stopDirectVoiceBilling();
  if (S.topScannerRunning) closeTopSplitScanner();
  stopCalcVoice(false);
  hideCalcHeaderUndoPill();
  S.calcDirectCheckout = isDirect;
  S.calcStr = "";
  S.calcMultiplier = null;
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

export function closeSpotlightCalc() {
  stopCalcVoice(false);
  hideCalcHeaderUndoPill();
  document.body.classList.remove("calc-spotlight-open");
  syncSpotlightScrollLock();
  closeModal("calcModal");
}
export function pressCalc(d) {
  playUiTick();
  if (d === ".") {
    if (S.calcStr.includes(".")) return;
    S.calcStr = S.calcStr === "" ? "0." : (S.calcStr + ".");
    refreshCalcScreen();
    return;
  }
  if (S.calcStr.length >= 8) return;
  if (S.calcStr.includes(".")) {
    const decPart = S.calcStr.split(".")[1] || "";
    if (decPart.length >= 2) return;
  }
  S.calcStr += d;
  refreshCalcScreen();
}
export function pressCalcMultiply() {
  playUiTick();
  const v = parseFloat(S.calcStr);
  if (!v || isNaN(v)) return;
  S.calcMultiplier = v;
  S.calcStr = "";
  refreshCalcScreen();
}
export function clearCalc() { playUiTick(); S.calcStr = ""; S.calcMultiplier = null; refreshCalcScreen(); }
export function backspaceCalc() {
  playUiTick();
  if (S.calcStr.length > 0) {
    S.calcStr = S.calcStr.slice(0, -1);
  } else if (S.calcMultiplier !== null) {
    S.calcStr = String(S.calcMultiplier);
    S.calcMultiplier = null;
  }
  refreshCalcScreen();
}
export function refreshCalcScreen() {
  const c = parseFloat(S.calcStr) || 0;
  const rawShow = S.calcStr.endsWith(".") ? S.calcStr : String(c);
  if (S.calcMultiplier !== null) {
    document.getElementById("calcExprLabel").innerText = `₹${S.calcMultiplier} × ${S.calcStr ? rawShow : '?'}`;
    document.getElementById("calcDisplay").innerText = "₹ " + (Math.round(S.calcMultiplier * c * 100) / 100);
  } else {
    document.getElementById("calcExprLabel").innerText = "";
    document.getElementById("calcDisplay").innerText = "₹ " + (S.calcStr ? rawShow : "0");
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

export function normalizeCalcSpeechText(raw) {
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

export function isCalcNumToken(tok) {
  return /^\d+(?:\.\d+)?$/.test(tok);
}

export function resolveCalcPairFromTokens(tokens, defaultOrder = "RATE_QTY") {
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

export function cleanCalcItemName(wordsArr) {
  const cleaned = wordsArr
    .filter(w => w && w !== "," && !CALC_CONNECTOR_RE.test(w) && !CALC_COUNT_UNIT_RE.test(w))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? toHinglishText(cleaned) : "";
}

export function extractWeightTagAndStrip(segText) {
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

export function splitImplicitMultiItemSegments(normText) {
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

export function parseCalcMultiItems(raw, defaultOrder = "RATE_QTY") {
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

export function parseCalcLockBurst(raw, activeLockedName = "", defaultOrder = "RATE_QTY") {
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

export function parseCalcSimpleEntry(raw, defaultOrder = "RATE_QTY") {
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

export function addCalcVoiceItemToParchi(entry) {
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
    S.calcMultiplier = entry.sell;
    S.calcStr = String(entry.qty);
  } else {
    S.calcMultiplier = null;
    S.calcStr = String(entry.sell);
  }
  refreshCalcScreen();
  return uid;
}

export function undoLastCalcVoiceEntry() {
  if (!calcVoiceAddedUids.length) return;
  tapHaptic();
  playUndoTone();
  const uid = calcVoiceAddedUids.pop();
  const idx = S.cart.findIndex(c => c.uid === uid);
  let removedName = "Entry";
  if (idx !== -1) {
    removedName = `${S.cart[idx].name} (₹${round2Money(S.cart[idx].sell * S.cart[idx].qty)})`;
    S.cart.splice(idx, 1);
    renderBilling();
  }
  showCalcVoiceStrip(
    `↩️ Wapas liya: ${removedName}`,
    S.calcVoiceActive ? "listening" : "done",
    S.calcVoiceActive ? 0 : 2400
  );
}

export function resetCalcVoiceSilenceTimer(ms) {
  clearTimeout(calcVoiceSilenceTimer);
  calcVoiceSilenceTimer = setTimeout(() => {
    if (S.calcVoiceActive) stopCalcVoice(true);
  }, ms);
}

export function stopCalcVoice(fromSilenceOrDone = false) {
  const wasActive = S.calcVoiceActive;
  const mode = getCalcVoiceMode();
  const simpleText = (wasActive && mode === "SIMPLE")
    ? mergeSpeechSegments([...calcVoiceSimpleCommitted, calcVoiceSimpleFinal, calcVoiceSimpleInterim])
    : "";

  S.calcVoiceActive = false;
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

export function applySimpleCalcVoiceText(rawText, isFinal = false) {
  const parsed = parseCalcSimpleEntry(rawText, getCalcVoiceOrder());
  const nameInp = document.getElementById("calcCustomNameInput");
  if (parsed.name && nameInp) {
    nameInp.value = parsed.name;
  }
  if (parsed.sell !== null && parsed.sell > 0) {
    if (parsed.qty !== 1) {
      S.calcMultiplier = parsed.sell;
      S.calcStr = String(parsed.qty);
    } else {
      S.calcMultiplier = null;
      S.calcStr = String(parsed.sell);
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

export function processCalcVoiceFinalChunk(cleanSpoken) {
  const mode = S.calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
  const order = getCalcVoiceOrder();

  if (mode === "MULTI_ITEM") {
    const items = parseCalcMultiItems(cleanSpoken, order);
    if (items.length > 0) {
      items.forEach(it => addCalcVoiceItemToParchi(it));
      const summary = items.map(it => it.qty !== 1 ? `${it.name} ${it.qty}×₹${it.sell}` : `${it.name} ₹${it.sell}`).join(", ");
      showCalcVoiceStrip(`✅ Added: ${summary} • Parchi: ${S.cart.length}`, "listening");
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
      showCalcVoiceStrip(`🔒 ${last.name}: +${lbl} • Parchi: ${S.cart.length}`, "listening");
    } else {
      showCalcVoiceStrip(`Suna: "${toHinglishText(cleanSpoken)}"`, "listening");
    }
  }
}

export function voiceFillKachchaCalc() {
  tapHaptic();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speak("Is browser mein voice support nahi hai.");
    return;
  }

  // Tapping active red mic again stops cleanly
  if (S.calcVoiceActive) {
    playUiTick();
    stopCalcVoice(true);
    return;
  }

  // Stop any other active mic first
  stopDirectVoiceBilling();
  stopActiveVoiceSearch();

  playUiTick();
  S.calcVoiceActive = true;
  calcVoiceLastKey = "";
  calcVoiceLastAt = 0;
  calcVoiceSimpleCommitted = [];
  calcVoiceSimpleFinal = "";
  calcVoiceSimpleInterim = "";

  const mode = S.calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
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
    if (S.calcVoiceActive) stopCalcVoice(true);
  }, 45000);

  const launchCalcRecognizer = () => {
    if (!S.calcVoiceActive) return;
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
        if (!S.calcVoiceActive) return;
        const activeMode = S.calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();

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
        if (!S.calcVoiceActive) return;
        const err = ev && ev.error ? ev.error : "";
        if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
          stopCalcVoice(false);
          speak("Mic permission allow karein.");
        }
      };

      rec.onend = () => {
        if (!S.calcVoiceActive) return;
        const activeMode = S.calcDirectCheckout ? "SIMPLE" : getCalcVoiceMode();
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
          if (S.calcVoiceActive) launchCalcRecognizer();
        }, 130);
      };

      rec.start();
    } catch (e) {
      stopCalcVoice(true);
    }
  };

  launchCalcRecognizer();
}

export function confirmCalc(mode) {
  const c = Number(S.calcStr) || 0;
  const unitPrice = S.calcMultiplier !== null ? S.calcMultiplier : c;
  const qty = S.calcMultiplier !== null ? (c > 0 ? c : 1) : 1;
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
    S.calcStr = "";
    S.calcMultiplier = null;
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
  S.cart = [obj];
  S.cartDiscount = 0;
  S.cartChargeValues = {};
  S.isLoyaltyRedeemed = false;
  if (mode === "ONLINE") startOnlineQrCheckout();
  else if (mode === "UDHAAR") openUdhaarCheckout();
  else finalizeSale("CASH");
}

/* ==================== 11. PARCHI, DUAL KACHCHA/GST SWITCH & LOYALTY ==================== */
export function renderProductVisual(p, isGrid) {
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
}

let shopSearchDebounceTimer = null;
export function debouncedShopSearch() {
  shopGridLimit = 60;
  clearTimeout(shopSearchDebounceTimer);
  shopSearchDebounceTimer = setTimeout(renderMyShopCatalog, 110);
}

let billingSearchDebounceTimer = null;
export function debouncedBillingSearch() {
  billingGridLimit = 60;
  clearTimeout(billingSearchDebounceTimer);
  billingSearchDebounceTimer = setTimeout(renderBillingGrid, 110);
}

export function resetAllShopFilters() {
  playUiTick();
  S.lowStockOnlyFilter = false;
  S.shopTagFilter = "ALL";
  const inp = document.getElementById("shopSearchInput");
  if (inp) inp.value = "";
  ["shopTagAll", "shopTagNew", "shopTagClearance"].forEach((id, i) => {
    const el = document.getElementById(id);
    if (el) el.className = "filter-pill" + (i === 0 ? " active" : "");
  });
  renderMyShopCatalog();
}

export function setCurrentBillMode(mode) {
  const shop = getShop();
  if (shop.billingTypeMode === "ONLY_GST") return;
  playUiTick();
  shop.currentBillMode = mode;
  saveState();
  renderBilling();
}

export function toggleLoyaltyDrawerStrip() {
  playUiTick();
  S.isLoyaltyDrawerOpen = !S.isLoyaltyDrawerOpen;
  renderBilling();
}

export function insertItemAtTopOfCart(item) {
  tapHaptic();
  playAddChime();
  if (item.origSell === undefined) item.origSell = item.sell;
  S.newlyAddedUid = item.uid;
  S.cart.unshift(item);
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
  const parchiBox = document.getElementById("parchiBox");
  if (parchiBox) parchiBox.scrollTop = 0;
}

export function addProductToCart(prodId, qtyToAdd = 1, opts = {}) {
  const shop = getShop();
  const prod = shop.products.find(p => p.id === prodId);
  if (!prod) return;

  tapHaptic();
  const idx = S.cart.findIndex(c => c.id === prod.id && c.sell === prod.sell && !c.isExchange);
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
    const ex = S.cart[idx];
    ex.qty = Math.round((ex.qty + qtyToAdd) * 100) / 100;
    ex.photo = prod.photo || ex.photo || "";
    nextQtyInCart = ex.qty;
    S.newlyAddedUid = ex.uid;
    S.cart.splice(idx, 1);
    S.cart.unshift(ex);
  } else {
    const uid = "u_" + Date.now() + Math.random();
    S.newlyAddedUid = uid;
    S.cart.unshift({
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

export function onBillingLoyaltyPhoneChange() {
  S.activeLoyaltyPhone = document.getElementById("billingLoyaltyPhone").value.replace(/\D/g, "");
  S.isLoyaltyRedeemed = false;
  saveCartDraft();
  renderParchiAndCheckout();
}

export function toggleRedeemLoyaltyPoints() {
  playUiTick();
  S.isLoyaltyRedeemed = !S.isLoyaltyRedeemed;
  saveCartDraft();
  renderParchiAndCheckout();
}

export function getLoyaltyCalculation(subtotalAfterDiscount) {
  const shop = getShop();
  if (!shop.loyaltyEnabled) return { availablePts: 0, redeemRs: 0, earnedPts: 0, cust: null };
  const cust = S.activeLoyaltyPhone.length === 10 ? shop.customers.find(c => c.phone === S.activeLoyaltyPhone) : null;
  const availablePts = cust ? (cust.points || 0) : 0;
  const redeemRs = (S.isLoyaltyRedeemed && availablePts > 0) ? Math.min(availablePts, Math.floor(subtotalAfterDiscount)) : 0;
  const netPayable = Math.max(0, subtotalAfterDiscount - redeemRs);
  const spendStep = Number(shop.loyaltySpendPerPoint) || 100;
  const earnRate = Number(shop.loyaltyEarnPts) || 2;
  const earnedPts = S.activeLoyaltyPhone.length === 10 ? Math.floor(netPayable / spendStep) * earnRate : 0;
  return { availablePts, redeemRs, earnedPts, cust };
}

export function extractStateCodeFromValue(val = "") {
  const raw = String(val || "").trim();
  if (!raw) return "";
  const lead2 = raw.match(/^(\d{2})\b/) || raw.match(/^(\d{2})[A-Za-z]/);
  if (lead2 && INDIAN_GST_STATE_CODES[lead2[1]]) return lead2[1];
  const lower = raw.toLowerCase();
  for (const [code, name] of Object.entries(INDIAN_GST_STATE_CODES)) {
    if (lower.includes(name.toLowerCase())) return code;
  }
  return "";
}

export function getGstSupplySplitInfo(buyerGstin = "", buyerState = "", shopRef = getShop()) {
  const sellerCode = extractStateCodeFromValue(shopRef && shopRef.gstin ? shopRef.gstin : "");
  const buyerCode = extractStateCodeFromValue(buyerGstin) || extractStateCodeFromValue(buyerState);
  const isInterState = !!(sellerCode && buyerCode && sellerCode !== buyerCode);
  return {
    isInterState,
    sellerStateCode: sellerCode,
    sellerStateName: sellerCode ? (INDIAN_GST_STATE_CODES[sellerCode] || "") : "",
    buyerStateCode: buyerCode,
    buyerStateName: buyerCode ? (INDIAN_GST_STATE_CODES[buyerCode] || "") : "",
    supplyType: isInterState ? "INTER" : "INTRA",
    taxLabel: isInterState ? "IGST" : "CGST + SGST"
  };
}

export function computeInclusiveGstSummary(itemsArr, discountAmt, redeemAmt, chargesNet = 0, buyerGstin = "", buyerState = "") {
  const subtotal = round2Money((itemsArr || []).reduce((s, i) => s + i.sell * i.qty, 0));
  const netAdjustment = round2Money((Number(chargesNet) || 0) - (Number(discountAmt) || 0) - (Number(redeemAmt) || 0));
  const netGross = Math.max(0, round2Money(subtotal + netAdjustment));
  const posGrossTotal = (itemsArr || []).reduce((s, i) => s + Math.max(0, i.sell * i.qty), 0);
  const splitInfo = getGstSupplySplitInfo(buyerGstin, buyerState);
  const slabs = {};
  let totalTax = 0;

  (itemsArr || []).forEach(i => {
    const lineGross = i.sell * i.qty;
    if (lineGross <= 0 || netGross <= 0) return;
    const rate = Math.max(0, Number(i.gstRate) || 0);
    const shareRatio = posGrossTotal > 0 ? (lineGross / posGrossTotal) : 0;
    const adjustedGross = Math.max(0, netGross * shareRatio);
    const taxPart = rate > 0 ? Math.max(0, adjustedGross - (adjustedGross / (1 + rate / 100))) : 0;
    const taxablePart = Math.max(0, adjustedGross - taxPart);
    totalTax += taxPart;
    const rKey = String(rate);
    if (!slabs[rKey]) slabs[rKey] = { rate, taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
    slabs[rKey].taxable += taxablePart;
    slabs[rKey].tax += taxPart;
  });

  Object.keys(slabs).forEach(k => {
    const s = slabs[k];
    s.taxable = round2Money(s.taxable);
    s.tax = round2Money(s.tax);
    if (splitInfo.isInterState) {
      s.igst = s.tax;
      s.cgst = 0;
      s.sgst = 0;
    } else {
      s.cgst = round2Money(s.tax / 2);
      s.sgst = round2Money(s.tax - s.cgst);
      s.igst = 0;
    }
  });

  totalTax = Math.round(totalTax * 100) / 100;
  const taxable = Math.max(0, Math.round((netGross - totalTax) * 100) / 100);
  const igst = splitInfo.isInterState ? totalTax : 0;
  const cgst = splitInfo.isInterState ? 0 : Math.round((totalTax / 2) * 100) / 100;
  const sgst = splitInfo.isInterState ? 0 : Math.round((totalTax - cgst) * 100) / 100;
  return {
    taxable,
    totalTax,
    cgst,
    sgst,
    igst,
    isInterState: splitInfo.isInterState,
    supplyType: splitInfo.supplyType,
    sellerStateCode: splitInfo.sellerStateCode,
    buyerStateCode: splitInfo.buyerStateCode,
    slabs
  };
}


export function getCartQtyMap() {
  const map = {};
  S.cart.forEach(c => {
    if (!c.isExchange && c.id) {
      map[c.id] = Math.round(((map[c.id] || 0) + (Number(c.qty) || 0)) * 100) / 100;
    }
  });
  return map;
}

// Fast O(N) in-place badge update on existing Make Bill tiles (zero innerHTML rebuild, zero image flicker!)
export function syncBillingGridBadges() {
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
export function renderParchiAndCheckout() {
  const shop = getShop();
  const parchi = document.getElementById("parchiBox");
  const checkoutBar = document.getElementById("billingCheckoutBar");
  const loyaltyStrip = document.getElementById("loyaltyCheckoutStrip");
  const billDock = document.getElementById("billingBottomDock");
  const billFab = document.getElementById("billingFloatingTools");

  renderTopHeader();
  syncSmartBottomDock();

  const isLoyOpen = !!(S.cart.length > 0 && shop.loyaltyEnabled && S.isLoyaltyDrawerOpen);
  if (billDock) {
    billDock.style.display = S.activeViewName === "billing" ? "flex" : "none";
    billDock.classList.toggle("has-cart", S.cart.length > 0);
  }
  if (billFab) {
    billFab.style.display = S.activeViewName === "billing" ? "flex" : "none";
    billFab.classList.toggle("has-cart", S.cart.length > 0);
    billFab.classList.toggle("has-loyalty", isLoyOpen);
    billFab.classList.toggle("has-voice", !!S.voiceKeepAliveActive);
  }

  const bMode = shop.billingTypeMode || "KACHCHA";
  const isGstActive = (bMode === "ONLY_GST") || (bMode === "BOTH" && shop.currentBillMode === "GST");
  const modeToggleHtml = bMode === "BOTH" ? `
    <div class="bill-mode-switch">
      <button type="button" class="mode-pill-opt ${!isGstActive ? 'active' : ''}" onclick="setCurrentBillMode('KACHCHA')">Standard</button>
      <button type="button" class="mode-pill-opt gst ${isGstActive ? 'active' : ''}" onclick="setCurrentBillMode('GST')">GST</button>
    </div>
  ` : (bMode === "ONLY_GST" ? `<span class="barcode-chip-badge" style="color:var(--royal-deep);">GST BILL</span>` : "");

  parchi.classList.toggle("is-empty", S.cart.length === 0);

  const heldCount = Array.isArray(shop.heldBills) ? shop.heldBills.length : 0;
  if (S.cart.length === 0) {
    S.cartDiscount = 0;
    S.cartChargeValues = {};
    S.isLoyaltyRedeemed = false;
    S.isLoyaltyDrawerOpen = false;
    const heldPillHtml = heldCount > 0
      ? `<button type="button" class="parchi-empty-held-btn" onclick="openHeldBillsModal()">Held (${heldCount})</button>`
      : "";
    const BACK_ARROW_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>`;
    parchi.innerHTML = `<div class="parchi-empty-bar"><button type="button" class="parchi-back-btn is-empty-back" onclick="switchBottomTab('shop')" title="Back to My Shop" aria-label="Back to My Shop">${BACK_ARROW_SVG}</button><div class="parchi-empty">${t("parchi_empty", "Bill is empty • Tap items below or use Scan / Mic")}</div>${heldPillHtml}</div>`;
    checkoutBar.classList.remove("show");
    loyaltyStrip.classList.remove("show");
    setMorphPayOpen(false, true);
  } else {
    if (S.activeViewName === "billing") {
      checkoutBar.classList.add("show");
      loyaltyStrip.classList.toggle("show", !!(shop.loyaltyEnabled && S.isLoyaltyDrawerOpen));
    }
    const rowsHtml = S.cart.map((item, idx) => {
      const lineTotal = Math.round(item.sell * item.qty * 10) / 10;
      const blink = item.uid && item.uid === S.newlyAddedUid ? " just-added" : "";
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
    const BACK_ARROW_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>`;
    const heldMiniTag = heldCount > 0 ? ` (${heldCount})` : "";
    const viewAllBtnHtml = S.cart.length > 5
      ? `<button type="button" class="parchi-viewall-btn" onclick="openFullBillDrawer()">${t("btn_view_all", "View All")}</button>`
      : "";
    parchi.innerHTML = `<div class="parchi-header-strip"><div class="parchi-head-left"><button type="button" class="parchi-back-btn" onclick="switchBottomTab('shop')" title="Back to My Shop" aria-label="Back to My Shop">${BACK_ARROW_SVG}</button><span class="section-tag">${t("bill_items", "BILL ITEMS")} (${S.cart.length})</span></div>${modeToggleHtml}<div class="parchi-head-actions"><button type="button" class="parchi-hold-btn" onclick="holdCurrentBill()" title="Hold Current Bill">${t("btn_hold", "Hold")}${heldMiniTag}</button>${viewAllBtnHtml}<button type="button" class="saaf-mini-btn" onclick="clearCart()">${t("btn_clear", "Clear")}</button></div></div>${rowsHtml}`;
    S.newlyAddedUid = null;
  }
  syncBillingStatusRow();

  const bd = computeCartBillingBreakdown();
  if (S.cartDiscount > bd.afterCharges) S.cartDiscount = 0;
  const loy = bd.loy;
  const finalTotal = bd.finalTotal;
  const chargesNet = round2Money(bd.appliedCharges.reduce((s, ch) => s + (Number(ch.delta) || 0), 0));

  const taxHintEl = document.getElementById("checkoutTaxHint");
  if (isGstActive && finalTotal > 0) {
    const gstSum = computeInclusiveGstSummary(S.cart, bd.discount, loy.redeemRs, chargesNet, S.cartBuyerGstin, S.cartBuyerState);
    taxHintEl.innerText = `(Incl. ₹${gstSum.totalTax} ${gstSum.isInterState ? "IGST" : "GST"})`;
  } else if (bd.appliedCharges.length > 0 || Math.abs(bd.discount) > 0.001) {
    const parts = [];
    if (bd.appliedCharges.length > 0) parts.push(`${bd.appliedCharges.length} Charge`);
    if (Math.abs(bd.discount) > 0.001) parts.push("Round");
    taxHintEl.innerText = `(${parts.join(" • ")})`;
  } else {
    taxHintEl.innerText = S.isStaffMode ? t("lbl_total", "Total") : t("lbl_charges_round", "(Charges/Round)");
  }

  const infoEl = document.getElementById("loyaltyBalanceInfo");
  const redBtn = document.getElementById("loyaltyRedeemBtn");
  if (S.activeLoyaltyPhone.length < 10) {
    infoEl.innerText = "Enter 10-digit no.";
    redBtn.style.display = "none";
  } else {
    infoEl.innerText = `Bal: ${loy.availablePts} Pts • +${loy.earnedPts} new`;
    if (loy.availablePts > 0) {
      redBtn.style.display = "inline-block";
      redBtn.className = "redeem-pill-btn" + (S.isLoyaltyRedeemed ? " active" : "");
      redBtn.innerText = S.isLoyaltyRedeemed ? `✔ -₹${loy.redeemRs}` : `Redeem ₹${loy.availablePts}`;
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
  requestAnimationFrame(syncMorphCheckoutPillWidth);

  // Keep Full-Height View All Bill Drawer live-synced whenever open
  const fullMod = document.getElementById("fullBillDrawerModal");
  if (fullMod && fullMod.classList.contains("open")) {
    if (S.cart.length === 0) closeModal("fullBillDrawerModal");
    else renderFullBillDrawer();
  }
}

export function openFullBillDrawer() {
  if (!S.cart.length) return;
  tapHaptic();
  playUiTick();
  renderFullBillDrawer();
  openModal("fullBillDrawerModal");
}

export function renderFullBillDrawer() {
  const listEl = document.getElementById("fullBillItemsList");
  const cntEl = document.getElementById("fullBillCountBadge");
  const totEl = document.getElementById("fullBillTotalVal");
  const subEl = document.getElementById("fullBillSubHint");
  if (!listEl) return;

  if (cntEl) cntEl.innerText = String(S.cart.length);
  const bd = computeCartBillingBreakdown();
  if (totEl) totEl.innerText = "₹ " + formatInrAmount(bd.finalTotal);
  if (subEl) {
    const qtySum = Math.round(S.cart.reduce((s, i) => s + (i.isExchange ? 0 : (Number(i.qty) || 0)), 0) * 100) / 100;
    subEl.innerText = `${S.cart.length} item${S.cart.length === 1 ? "" : "s"} • Qty ${qtySum}`;
  }

  if (!S.cart.length) {
    listEl.innerHTML = `<div class="parchi-empty">Bill is empty.</div>`;
    return;
  }

  listEl.innerHTML = S.cart.map((item, idx) => {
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
export function renderBillingGrid() {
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

export function renderBilling() {
  renderParchiAndCheckout();
  renderBillingGrid();
}

let lastQtyKick = null;
export function changeCartQty(idx, d) {
  tapHaptic();
  playUiTick();
  const item = S.cart[idx];
  if (!item) return;
  const n = Math.round((item.qty + d) * 100) / 100;
  lastQtyKick = { uid: item.uid, dir: d > 0 ? 1 : -1, at: Date.now() };
  if (n <= 0) {
    S.cart.splice(idx, 1);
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
export function removeCartItem(idx) {
  playUndoTone();
  S.cart.splice(idx, 1);
  saveCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
}

export function executeClearCartNow() {
  playDeleteSweepSound();
  S.cart = [];
  S.cartDiscount = 0;
  S.cartBuyerGstin = "";
  S.cartBuyerName = "";
  S.cartBuyerAddress = "";
  S.cartBuyerPhone = "";
  S.cartBuyerState = "";
  S.cartChargeValues = {};
  S.isLoyaltyRedeemed = false;
  S.isLoyaltyDrawerOpen = false;
  hideLooseWeightQuickBar();
  clearCartDraft();
  renderParchiAndCheckout();
  syncBillingGridBadges();
}

export function clearCart() {
  if (!S.cart.length) return;
  // Require clean confirmation when clearing 2+ items so accidental rush-hour taps never wipe a whole bill
  if (S.cart.length >= 2) {
    openAppConfirmModal({
      title: t("warn_clear_bill", "Clear Entire Bill?"),
      message: `All ${S.cart.length} items in the current bill will be removed.`,
      confirmText: t("btn_clear", "Clear"),
      danger: true,
      onConfirm: executeClearCartNow
    });
    return;
  }
  executeClearCartNow();
}

let editingCartIdx = -1;
export function openEditCartItem(idx) {
  editingCartIdx = idx;
  const it = S.cart[idx];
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
    nameInp.readOnly = !!S.isStaffMode;
    nameInp.classList.toggle("v43-field-locked", !!S.isStaffMode);
  }
  if (qtyInp) qtyInp.value = it.qty;
  if (rateInp) {
    rateInp.value = Math.abs(it.sell);
    rateInp.readOnly = !!S.isStaffMode;
    rateInp.classList.toggle("v43-field-locked", !!S.isStaffMode);
  }
  if (exChk) exChk.checked = !!it.isExchange;
  if (masterChk) masterChk.checked = false;
  if (exRow) exRow.style.display = S.isStaffMode ? "none" : "flex";
  if (masterRow) masterRow.style.display = S.isStaffMode ? "none" : "flex";
  if (staffNote) staffNote.style.display = S.isStaffMode ? "block" : "none";

  openModal("editCartItemModal");
}

export function saveCartItemEdit() {
  if (editingCartIdx < 0) return;
  const it = S.cart[editingCartIdx];
  if (!it) return;

  const qty = parseFloat(document.getElementById("editCartQty").value);
  if (!qty || isNaN(qty) || qty <= 0) {
    document.getElementById("editCartQty")?.focus();
    return;
  }

  // Staff Mode strict enforcement: allow quantity edit ONLY (block name/rate/return/catalog tampering)
  if (S.isStaffMode) {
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

export function round2Money(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function formatInrAmount(n) {
  const num = round2Money(n);
  const isInt = Math.abs(num - Math.round(num)) < 0.005;
  return num.toLocaleString("en-IN", isInt
    ? { maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function getCartOriginalSubtotal() {
  return round2Money(S.cart.reduce((s, i) => s + i.sell * i.qty, 0));
}

export function computeCartBillingBreakdown(customValsOverride = null, discountOverride = null) {
  const shop = getShop();
  const subtotal = getCartOriginalSubtotal();
  const defs = Array.isArray(shop.customBillCharges) ? shop.customBillCharges : [];
  const vals = customValsOverride !== null ? customValsOverride : (S.cartChargeValues || {});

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
  const rawDisc = discountOverride !== null ? (Number(discountOverride) || 0) : (Number(S.cartDiscount) || 0);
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

export function toggleBillChargesEditor() {
  playUiTick();
  S.isBillChargesEditorOpen = !S.isBillChargesEditorOpen;
  const el = document.getElementById("billChargesEditorBox");
  if (el) el.style.display = S.isBillChargesEditorOpen ? "flex" : "none";
  if (S.isBillChargesEditorOpen) {
    renderBillChargesSettingsList();
    setTimeout(() => document.getElementById("newChargeNameInput")?.focus(), 90);
  }
}

export function renderBillChargesSettingsList() {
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

export function addCustomBillChargeSetting() {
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

export function quickAddPresetBillCharge(name, op) {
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

export function deleteCustomBillChargeSetting(chargeId) {
  const shop = getShop();
  shop.customBillCharges = (shop.customBillCharges || []).filter(c => c.id !== chargeId);
  if (S.cartChargeValues && S.cartChargeValues[chargeId] !== undefined) {
    delete S.cartChargeValues[chargeId];
  }
  saveState();
  renderBillChargesSettingsList();
  renderBilling();
  playUndoTone();
}

export function openBillChargesFromModal() {
  closeModal("bargainModal");
  if (S.isStaffMode) {
    speak("Bill charges sirf Malik Settings se add kar sakte hain.");
    return;
  }
  openProfileModal("SETTINGS");
  S.isBillChargesEditorOpen = true;
  renderProfileModal();
  const el = document.getElementById("billChargesEditorBox");
  if (el) {
    el.style.display = "flex";
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

export function renderBargainCustomCharges() {
  const wrap = document.getElementById("billChargesLiveSection");
  if (!wrap) return;
  const defs = Array.isArray(getShop().customBillCharges) ? getShop().customBillCharges : [];
  if (!defs.length) {
    wrap.innerHTML = S.isStaffMode
      ? ""
      : `<button type="button" class="bargain-empty-link" onclick="openBillChargesFromModal()">+ Settings mein Transport / Packing / Commission jodein</button>`;
    return;
  }
  const bd = computeCartBillingBreakdown(S.draftChargeValues, S.draftBargainDiscount);
  wrap.innerHTML = defs.map(ch => {
    const meta = BILL_CHARGE_OP_META[ch.op] || BILL_CHARGE_OP_META.ADD_RS;
    const curVal = S.draftChargeValues[ch.id] !== undefined && S.draftChargeValues[ch.id] !== "" ? S.draftChargeValues[ch.id] : "";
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

export function updateBargainRoundDiffBadge(afterCharges, targetVal) {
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

export function onBargainChargeInput(chargeId, rawVal) {
  const cleaned = String(rawVal || "").trim();
  if (cleaned === "") delete S.draftChargeValues[chargeId];
  else S.draftChargeValues[chargeId] = cleaned;

  const bd = computeCartBillingBreakdown(S.draftChargeValues, S.draftBargainDiscount);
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

export function onBargainFinalManualInput() {
  const bd = computeCartBillingBreakdown(S.draftChargeValues, 0);
  const target = parseFloat(document.getElementById("bargainFinalInput")?.value);
  if (isNaN(target) || target < 0) return;
  S.draftBargainDiscount = round2Money(bd.afterCharges - target);
  updateBargainRoundDiffBadge(bd.afterCharges, target);
}

export function openBargainModal(bypassStaffGate = false) {
  if (!S.cart.length) return;
  if (S.isStaffMode && !bypassStaffGate) {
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
  S.draftChargeValues = JSON.parse(JSON.stringify(S.cartChargeValues || {}));
  S.draftBargainDiscount = Number(S.cartDiscount) || 0;
  const bd = computeCartBillingBreakdown(S.draftChargeValues, S.draftBargainDiscount);

  document.getElementById("bargainOrigLabel").innerText = "₹ " + bd.subtotal;
  const hint = document.getElementById("bargainRatioHint");
  if (hint) hint.innerText = "Item unit prices stay unchanged";

  const shopB = getShop();
  const bModeB = shopB.billingTypeMode || "KACHCHA";
  const isGstActiveB = (bModeB === "ONLY_GST") || (bModeB === "BOTH" && shopB.currentBillMode === "GST");
  const bgRow = document.getElementById("billBuyerGstinRow");
  const bgInp = document.getElementById("billBuyerGstinInput");
  if (bgRow) bgRow.style.display = isGstActiveB ? "flex" : "none";
  if (bgInp) bgInp.value = S.cartBuyerGstin || "";

  renderBargainCustomCharges();
  document.getElementById("bargainFinalInput").value = bd.afterDisc;
  updateBargainRoundDiffBadge(bd.afterCharges, bd.afterDisc);
  openModal("bargainModal");
}

export function applyQuickBargain(m) {
  tapHaptic();
  playUiTick();
  const inp = document.getElementById("bargainFinalInput");
  const bdBase = computeCartBillingBreakdown(S.draftChargeValues, 0);

  if (m === "RESET") {
    S.draftChargeValues = {};
    S.draftBargainDiscount = 0;
    const bd = computeCartBillingBreakdown(S.draftChargeValues, 0);
    renderBargainCustomCharges();
    if (inp) inp.value = bd.subtotal;
    updateBargainRoundDiffBadge(bd.afterCharges, bd.subtotal);
    return;
  }

  if (m === "ROUND") {
    // Smart Round Off Toggle: if already rounded/adjusted -> restore exact total; else round cleanly down!
    const curVal = parseFloat(inp?.value);
    const curDiff = isNaN(curVal) ? S.draftBargainDiscount : round2Money(bdBase.afterCharges - curVal);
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
    S.draftBargainDiscount = round2Money(bdBase.afterCharges - nextVal);
    updateBargainRoundDiffBadge(bdBase.afterCharges, nextVal);
    return;
  }

  const c = parseFloat(inp?.value);
  const base = isNaN(c) ? bdBase.afterCharges : c;
  const nextVal = Math.max(0, round2Money(base - m));
  if (inp) inp.value = nextVal;
  S.draftBargainDiscount = round2Money(bdBase.afterCharges - nextVal);
  updateBargainRoundDiffBadge(bdBase.afterCharges, nextVal);
}

export function confirmBargainTotal() {
  if (!S.cart.length) { closeModal("bargainModal"); return; }
  const bdBase = computeCartBillingBreakdown(S.draftChargeValues, 0);
  const target = parseFloat(document.getElementById("bargainFinalInput")?.value);

  // Store clean custom charges + exact Round Off / Chhoot separately — NEVER alter actual item prices!
  S.cartChargeValues = JSON.parse(JSON.stringify(S.draftChargeValues || {}));
  if (!isNaN(target) && target >= 0) {
    S.cartDiscount = round2Money(bdBase.afterCharges - target);
  } else {
    S.cartDiscount = 0;
  }

  const bgInp = document.getElementById("billBuyerGstinInput");
  if (bgInp) {
    S.cartBuyerGstin = String(bgInp.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  }
  closeModal("bargainModal");
  saveCartDraft();
  renderParchiAndCheckout();
  playAddChime();
}

const INDIAN_GST_STATE_CODES = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
  "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan",
  "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh",
  "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura",
  "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand",
  "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra", "29": "Karnataka",
  "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "35": "Andaman & Nicobar", "36": "Telangana", "37": "Andhra Pradesh",
  "38": "Ladakh", "97": "Other Territory"
};

const GST_PAN_ENTITY_MAP = {
  C: "Company", P: "Proprietorship", F: "Partnership Firm", H: "HUF",
  T: "Trust", A: "AOP", B: "BOI", G: "Government", L: "Local Authority"
};

export function validateIndianGstin(raw) {
  const g = String(raw || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (g.length !== 15) return { valid: false, gstin: g, reason: "15 characters required" };
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) {
    return { valid: false, gstin: g, reason: "Invalid GSTIN pattern" };
  }
  const stCode = g.slice(0, 2);
  const stateName = INDIAN_GST_STATE_CODES[stCode] || "";
  if (!stateName) return { valid: false, gstin: g, reason: "Unknown state code" };
  // Official GSTIN Mod-36 checksum verification
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const val = alphabet.indexOf(g[i]);
    if (val < 0) return { valid: false, gstin: g, reason: "Invalid character" };
    const prod = val * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  const expectedCheck = alphabet[(36 - (sum % 36)) % 36];
  const checksumOk = expectedCheck === g[14];
  const entityType = GST_PAN_ENTITY_MAP[g[5]] || "Business";
  return {
    valid: checksumOk,
    gstin: g,
    stateCode: stCode,
    stateName,
    pan: g.slice(2, 12),
    entityType,
    reason: checksumOk ? "" : "Check digit mismatch (verify last letter)"
  };
}

function setGstPartyStatusBanner(msg, kind = "info") {
  const el = document.getElementById("gstPartyGstinStatus");
  if (!el) return;
  if (!msg) {
    el.style.display = "none";
    el.textContent = "";
    return;
  }
  el.className = "v82-gst-status is-" + kind;
  el.textContent = msg;
  el.style.display = "block";
}

function findLocalSavedGstParty(gstin, nameQuery = "") {
  const shop = getShop();
  const cleanG = String(gstin || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const customers = Array.isArray(shop.customers) ? shop.customers : [];
  if (cleanG.length === 15) {
    const custHit = customers.find(c => String(c.gstin || "").toUpperCase() === cleanG);
    if (custHit) {
      return {
        gstin: cleanG,
        name: custHit.name || "",
        address: custHit.address || "",
        phone: custHit.phone || "",
        state: custHit.state || (INDIAN_GST_STATE_CODES[cleanG.slice(0, 2)] || "")
      };
    }
    const billHit = (shop.billsToday || []).find(b => String(b.buyerGstin || "").toUpperCase() === cleanG);
    if (billHit) {
      return {
        gstin: cleanG,
        name: billHit.buyerName || (billHit.customerName !== "Walk-in Customer" ? billHit.customerName : ""),
        address: billHit.buyerAddress || "",
        phone: billHit.customerPhone || "",
        state: billHit.buyerState || (INDIAN_GST_STATE_CODES[cleanG.slice(0, 2)] || "")
      };
    }
  }
  return null;
}

export function renderSavedGstPartySuggestions() {
  const box = document.getElementById("gstSavedPartiesChips");
  if (!box) return;
  const shop = getShop();
  const q = String(document.getElementById("gstPartyNameInput")?.value || "").trim().toLowerCase();
  const b2bList = (shop.customers || []).filter(c => c && (c.gstin && c.gstin.length >= 10));
  const filtered = q
    ? b2bList.filter(c => (c.name || "").toLowerCase().includes(q) || (c.gstin || "").toLowerCase().includes(q))
    : b2bList;
  const top = filtered.slice(0, 6);
  if (!top.length) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  box.style.display = "flex";
  box.innerHTML = top.map(c => `
    <button type="button" class="v82-saved-party-chip" onclick="selectSavedGstParty('${escapeHtml(c.id)}')">
      <strong>${escapeHtml(c.name)}</strong>
      <span>${escapeHtml((c.gstin || "").slice(0, 15))}</span>
    </button>
  `).join("");
}

export function selectSavedGstParty(custId) {
  const c = (getShop().customers || []).find(x => x.id === custId);
  if (!c) return;
  tapHaptic();
  playUiTick();
  const gInp = document.getElementById("gstPartyGstinInput");
  const nInp = document.getElementById("gstPartyNameInput");
  const sInp = document.getElementById("gstPartyStateInput");
  const pInp = document.getElementById("gstPartyPhoneInput");
  const aInp = document.getElementById("gstPartyAddressInput");
  if (gInp) gInp.value = (c.gstin || "").toUpperCase();
  if (nInp) nInp.value = c.name || "";
  if (sInp) sInp.value = c.state || (c.gstin ? (INDIAN_GST_STATE_CODES[c.gstin.slice(0, 2)] || "") : "");
  if (pInp) pInp.value = (c.phone && c.phone !== "9999999999") ? c.phone : "";
  if (aInp) aInp.value = c.address || "";
  setGstPartyStatusBanner(`Loaded saved party: ${c.name}`, "ok");
}

export function updateGstPartyTaxSplitBadge() {
  const badge = document.getElementById("gstPartyTaxSplitBadge");
  if (!badge) return;
  const gVal = String(document.getElementById("gstPartyGstinInput")?.value || "").trim();
  const sVal = String(document.getElementById("gstPartyStateInput")?.value || "").trim();
  const info = getGstSupplySplitInfo(gVal, sVal);
  if (!info.buyerStateCode) {
    badge.style.display = "none";
    return;
  }
  badge.style.display = "flex";
  if (info.isInterState) {
    badge.className = "v83-tax-split-badge is-inter";
    badge.innerText = `Inter-State (${info.sellerStateCode} → ${info.buyerStateCode}) • Auto Tax: IGST (100%)`;
  } else if (info.sellerStateCode) {
    badge.className = "v83-tax-split-badge is-intra";
    badge.innerText = `Intra-State (${info.buyerStateCode} ${info.buyerStateName}) • Auto Tax: CGST + SGST (50/50)`;
  } else {
    badge.className = "v83-tax-split-badge is-intra";
    badge.innerText = `Place of Supply: ${info.buyerStateCode} - ${info.buyerStateName} • Set Store GSTIN in Settings for auto IGST`;
  }
}

function parseExternalGstinApiResponse(jsonObj, fallbackState) {
  if (!jsonObj || typeof jsonObj !== "object") return null;
  const d = jsonObj.data || jsonObj.taxpayerInfo || jsonObj.result || jsonObj;
  if (!d || typeof d !== "object") return null;
  const tradeName = String(d.tradeNam || d.tradeName || d.trade_name || d.lgnm || d.legalName || d.legal_name || d.name || "").trim();
  if (!tradeName) return null;
  let addr = "";
  if (typeof d.address === "string" && d.address.trim()) {
    addr = d.address.trim();
  } else if (d.pradr && typeof d.pradr === "object") {
    if (typeof d.pradr.adr === "string" && d.pradr.adr.trim()) {
      addr = d.pradr.adr.trim();
    } else if (d.pradr.addr && typeof d.pradr.addr === "object") {
      const a = d.pradr.addr;
      addr = [a.bno, a.bnm, a.st, a.loc, a.dst, a.stcd, a.pncd].filter(Boolean).join(", ");
    }
  }
  const st = String(d.stj || d.state || d.stateName || (d.pradr && d.pradr.addr && d.pradr.addr.stcd) || fallbackState || "").trim();
  const statusStr = String(d.sts || d.status || "").trim();
  return { name: tradeName, address: addr, state: st || fallbackState, status: statusStr };
}

const gstinLiveLookupCache = {};

export function openGstPartyModal() {
  tapHaptic();
  playUiTick();
  const gInp = document.getElementById("gstPartyGstinInput");
  const nInp = document.getElementById("gstPartyNameInput");
  const sInp = document.getElementById("gstPartyStateInput");
  const pInp = document.getElementById("gstPartyPhoneInput");
  const aInp = document.getElementById("gstPartyAddressInput");
  if (gInp) gInp.value = S.cartBuyerGstin || "";
  if (nInp) nInp.value = S.cartBuyerName || "";
  if (sInp) sInp.value = S.cartBuyerState || (S.cartBuyerGstin ? (INDIAN_GST_STATE_CODES[S.cartBuyerGstin.slice(0, 2)] || "") : "");
  if (pInp) pInp.value = S.cartBuyerPhone || S.activeLoyaltyPhone || "";
  if (aInp) aInp.value = S.cartBuyerAddress || "";
  setGstPartyStatusBanner("");
  if (S.cartBuyerGstin && S.cartBuyerGstin.length === 15) {
    const v = validateIndianGstin(S.cartBuyerGstin);
    if (v.valid) setGstPartyStatusBanner(`Valid GSTIN ✓ • ${v.stateCode}-${v.stateName} (${v.entityType})`, "ok");
  }
  updateGstPartyTaxSplitBadge();
  renderSavedGstPartySuggestions();
  openModal("gstPartyModal");
}

export function onGstPartyGstinChange(inp) {
  if (!inp) return;
  const clean = String(inp.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  if (inp.value !== clean) inp.value = clean;
  const stEl = document.getElementById("gstPartyStateInput");
  if (clean.length >= 2 && INDIAN_GST_STATE_CODES[clean.slice(0, 2)] && stEl) {
    stEl.value = `${clean.slice(0, 2)} - ${INDIAN_GST_STATE_CODES[clean.slice(0, 2)]}`;
  }
  updateGstPartyTaxSplitBadge();
  if (clean.length === 15) {
    fetchGstPartyByGstin(true);
  } else {
    setGstPartyStatusBanner("");
  }
}

export async function fetchGstPartyByGstin(silentAuto = false) {
  const gInp = document.getElementById("gstPartyGstinInput");
  const nInp = document.getElementById("gstPartyNameInput");
  const sInp = document.getElementById("gstPartyStateInput");
  const pInp = document.getElementById("gstPartyPhoneInput");
  const aInp = document.getElementById("gstPartyAddressInput");
  const fetchBtn = document.getElementById("gstPartyFetchBtn");
  const clean = String(gInp?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  if (gInp) gInp.value = clean;

  if (clean.length !== 15) {
    if (!silentAuto) {
      playUndoTone();
      setGstPartyStatusBanner("Enter a complete 15-character GSTIN first.", "warn");
    }
    return;
  }

  const v = validateIndianGstin(clean);
  const defaultStateStr = v.stateName ? `${v.stateCode} - ${v.stateName}` : "";
  if (defaultStateStr && sInp) {
    sInp.value = defaultStateStr;
  }
  updateGstPartyTaxSplitBadge();

  // 1. Instant 0ms Local Store CRM / Session Cache Match
  const cachedHit = gstinLiveLookupCache[clean] || findLocalSavedGstParty(clean);
  if (cachedHit && cachedHit.name) {
    if (nInp && !nInp.value.trim()) nInp.value = cachedHit.name;
    if (aInp && !aInp.value.trim() && cachedHit.address) aInp.value = cachedHit.address;
    if (pInp && !pInp.value.trim() && cachedHit.phone) pInp.value = cachedHit.phone;
    if (sInp && cachedHit.state) sInp.value = cachedHit.state;
    updateGstPartyTaxSplitBadge();
    setGstPartyStatusBanner(`Matched ✓ • ${cachedHit.name} (${v.stateName || cachedHit.state})`, "ok");
    if (!silentAuto) playAddChime();
    return;
  }

  if (!v.valid) {
    setGstPartyStatusBanner(`Check GSTIN: ${v.reason}${v.stateName ? " • State: " + v.stateName : ""}`, "warn");
    if (!silentAuto) playUndoTone();
    return;
  }

  setGstPartyStatusBanner(`Valid GSTIN ✓ (${v.stateCode}-${v.stateName}) • Fetching live party details...`, "info");
  if (fetchBtn) { fetchBtn.disabled = true; fetchBtn.innerText = "..."; }

  const shop = getShop();
  const apiCfg = String(shop.gstApiKey || "").trim();
  let fetched = null;

  const fetchJsonWithTimeout = async (url, timeoutMs = 4200) => {
    const ctrl = new AbortController();
    const tmr = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeoutMs);
    try {
      const resp = await fetch(url, { signal: ctrl.signal, mode: "cors" });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (e) {
      return null;
    } finally {
      clearTimeout(tmr);
    }
  };

  if (navigator.onLine) {
    // 2. Direct Configured Live GSTIN API (Custom URL template with {gstin} OR GSTINCheck API Key)
    if (apiCfg) {
      const liveUrl = /^https?:\/\//i.test(apiCfg)
        ? (apiCfg.includes("{gstin}") ? apiCfg.replace(/\{gstin\}/g, encodeURIComponent(clean)) : `${apiCfg}${apiCfg.includes("?") ? "&" : "?"}gstin=${encodeURIComponent(clean)}`)
        : `https://sheet.gstincheck.co.in/check/${encodeURIComponent(apiCfg)}/${encodeURIComponent(clean)}`;
      const apiJson = await fetchJsonWithTimeout(liveUrl, 4500);
      fetched = parseExternalGstinApiResponse(apiJson, defaultStateStr);
    }

    // 3. Firebase Cloud Function `lookupGstinPublic` (CORS-free server proxy)
    if (!fetched && S.cloudFn && typeof S.cloudFn.httpsCallable === "function") {
      try {
        const fn = S.cloudFn.httpsCallable("lookupGstinPublic");
        const res = await Promise.race([
          fn({ gstin: clean }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))
        ]);
        fetched = parseExternalGstinApiResponse(res && res.data, defaultStateStr);
      } catch (e) {}
    }

    // 4. Built-in Public Live Directory Fallback (CORS-safe, graceful timeout)
    if (!fetched) {
      const pubEndpoints = [
        `https://appyflow.in/api/verifyGST?gstNo=${encodeURIComponent(clean)}`,
        `https://gst-api.vercel.app/api/gstin/${encodeURIComponent(clean)}`
      ];
      for (const ep of pubEndpoints) {
        const j = await fetchJsonWithTimeout(ep, 3200);
        const parsed = parseExternalGstinApiResponse(j, defaultStateStr);
        if (parsed && parsed.name) {
          fetched = parsed;
          break;
        }
      }
    }
  }

  if (fetchBtn) { fetchBtn.disabled = false; fetchBtn.innerText = "Fetch"; }

  if (fetched && fetched.name) {
    gstinLiveLookupCache[clean] = fetched;
    if (nInp) nInp.value = fetched.name;
    if (aInp && fetched.address) aInp.value = fetched.address;
    if (sInp && fetched.state) sInp.value = fetched.state;
    updateGstPartyTaxSplitBadge();
    setGstPartyStatusBanner(`Live Fetched ✓ • ${fetched.name}${fetched.status ? " (" + fetched.status + ")" : ""}`, "ok");
    playAddChime();
  } else {
    setGstPartyStatusBanner(`GSTIN Verified ✓ • ${v.stateCode}-${v.stateName} (${v.entityType}) • Type or Speak Name`, "ok");
    if (!silentAuto) playUiTick();
  }
}

export function voiceFillGstPartyDetails() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    setGstPartyStatusBanner("Voice input is not supported on this browser.", "warn");
    return;
  }
  const btn = document.getElementById("gstPartySmartVoiceBtn");
  const txtEl = document.getElementById("gstPartyVoiceText");
  const origTxt = "Tap & Speak Party Name, GSTIN, Address or Mobile";
  if (btn) btn.classList.add("is-listening");
  if (txtEl) txtEl.innerText = "Listening... speak Name, GSTIN, Address, Mobile";

  const cleanup = () => {
    if (btn) btn.classList.remove("is-listening");
    if (txtEl) txtEl.innerText = origTxt;
  };

  try {
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      const raw = String(e.results[0][0].transcript || "").trim();
      let working = raw;

      // 1. Extract 15-char GSTIN (even if spoken with spaces/dashes like "23 AABCS 1429 B 1 Z 5")
      const gstMatch = working.match(/\b([0-9]{2}[\s-]*[a-zA-Z]{5}[\s-]*[0-9]{4}[\s-]*[a-zA-Z][\s-]*[0-9a-zA-Z][\s-]*[zZ][\s-]*[0-9a-zA-Z])\b/);
      if (gstMatch) {
        const cleanG = gstMatch[1].replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        const gInp = document.getElementById("gstPartyGstinInput");
        if (gInp) {
          gInp.value = cleanG;
          onGstPartyGstinChange(gInp);
        }
        working = working.replace(gstMatch[0], " ");
      }

      // 2. Extract 10-digit Indian mobile number
      const phMatch = working.match(/(?:\+91[\s-]*)?\b([6-9]\d[\s-]?\d{4}[\s-]?\d{4}|[6-9]\d{9})\b/);
      if (phMatch) {
        const cleanPh = phMatch[1].replace(/\D/g, "").slice(-10);
        const pInp = document.getElementById("gstPartyPhoneInput");
        if (pInp && cleanPh.length === 10) pInp.value = cleanPh;
        working = working.replace(phMatch[0], " ");
      }

      // 3. Clean filler labels & split Name vs Address if "address" keyword spoken
      working = working.replace(/\b(gstin|gst number|gst no|gst|mobile|phone|number|party name|company name|name)\b\s*[:=-]?/gi, " ").replace(/\s+/g, " ").trim();
      const addrSplit = working.split(/\b(?:address|pata|location)\b\s*[:=-]?/i);
      const namePart = toHinglishText((addrSplit[0] || "").replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, ""));
      const addrPart = addrSplit.length > 1 ? toHinglishText(addrSplit.slice(1).join(" ").replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, "")) : "";

      const nInp = document.getElementById("gstPartyNameInput");
      const aInp = document.getElementById("gstPartyAddressInput");
      if (namePart && nInp) nInp.value = namePart;
      if (addrPart && aInp) aInp.value = addrPart;

      cleanup();
      playAddChime();
      renderSavedGstPartySuggestions();
    };
    rec.onerror = cleanup;
    rec.onend = cleanup;
    rec.start();
  } catch (e) {
    cleanup();
  }
}

export function clearGstPartyDetails() {
  tapHaptic();
  playUndoTone();
  S.cartBuyerGstin = "";
  S.cartBuyerName = "";
  S.cartBuyerAddress = "";
  S.cartBuyerPhone = "";
  S.cartBuyerState = "";
  ["gstPartyGstinInput", "gstPartyNameInput", "gstPartyStateInput", "gstPartyPhoneInput", "gstPartyAddressInput", "billBuyerGstinInput"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  setGstPartyStatusBanner("");
  saveCartDraft();
  renderParchiAndCheckout();
  closeModal("gstPartyModal");
}

export function saveGstPartyDetails() {
  tapHaptic();
  const gVal = String(document.getElementById("gstPartyGstinInput")?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  const nVal = toHinglishText(String(document.getElementById("gstPartyNameInput")?.value || "").trim());
  const sVal = String(document.getElementById("gstPartyStateInput")?.value || "").trim();
  const pVal = String(document.getElementById("gstPartyPhoneInput")?.value || "").replace(/\D/g, "").slice(-10);
  const aVal = toHinglishText(String(document.getElementById("gstPartyAddressInput")?.value || "").trim());

  if (gVal && gVal.length > 0 && gVal.length < 15) {
    playUndoTone();
    setGstPartyStatusBanner("GSTIN must be 15 characters (or leave blank for unregistered party).", "warn");
    return;
  }

  S.cartBuyerGstin = gVal;
  S.cartBuyerName = nVal;
  S.cartBuyerState = sVal || (gVal.length === 15 && INDIAN_GST_STATE_CODES[gVal.slice(0, 2)] ? `${gVal.slice(0, 2)} - ${INDIAN_GST_STATE_CODES[gVal.slice(0, 2)]}` : "");
  S.cartBuyerPhone = pVal.length === 10 ? pVal : "";
  S.cartBuyerAddress = aVal;

  const bgInp = document.getElementById("billBuyerGstinInput");
  if (bgInp) bgInp.value = gVal;

  saveCartDraft();
  renderParchiAndCheckout();
  closeModal("gstPartyModal");
  playAddChime();
}

export function onBillBuyerGstinInput(inp) {
  if (!inp) return;
  const clean = String(inp.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  if (inp.value !== clean) inp.value = clean;
  S.cartBuyerGstin = clean;
  if (clean.length === 15 && INDIAN_GST_STATE_CODES[clean.slice(0, 2)] && !S.cartBuyerState) {
    S.cartBuyerState = `${clean.slice(0, 2)} - ${INDIAN_GST_STATE_CODES[clean.slice(0, 2)]}`;
  }
  syncBillingStatusRow();
}

/* ==================== 12. PRODUCT SAVE (AUTO-EXPAND ON EDIT + SAVE & NEXT + AI EMBEDDING) ==================== */
let tempProdSmartReadImg = "", tempProdVisSig = null, tempProdHsvHist = null, tempProdAiEmb = null, prodModalUnit = "Pcs";
let isSmartReadBusy = false;

export function syncSmartReadBarVisibility(ctx = "PRODUCT") {
  if (ctx === "EXPRESS") {
    const row = document.getElementById("expressSmartReadRow");
    const hasImg = !!(S.expressSmartReadImg || (S.expressPhotoDataUrl && !S.expressPhotoDataUrl.startsWith("idb:")));
    if (row) row.style.display = (!S.isStaffMode && hasImg) ? "flex" : "none";
    const hint = document.getElementById("expressSmartReadHint");
    if (hint && hasImg && !isSmartReadBusy) hint.innerText = "Read Name & MRP from photo";
    return;
  }
  const row = document.getElementById("prodSmartReadRow");
  const hasImg = !!(tempProdSmartReadImg || (S.tempProdPhoto && !S.tempProdPhoto.startsWith("idb:")));
  if (row) row.style.display = (!S.isStaffMode && hasImg) ? "flex" : "none";
  const hint = document.getElementById("prodSmartReadHint");
  if (hint && hasImg && !isSmartReadBusy) {
    hint.innerText = getShop().cloudVisionEnabled !== false
      ? "Local OCR + Gemini Auto-MRP ready"
      : "Local OCR Auto-MRP ready";
  }
}

// Stage 1: Free Local Indian Retail MRP & Product Name Parser (runs on Tesseract.js output)
export function parseIndianRetailPacketOcr(rawText) {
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

export async function smartReadProductFromForm(ctx = "PRODUCT") {
  if (isSmartReadBusy || S.isStaffMode) return;
  const isExpress = ctx === "EXPRESS";
  const imgDataUrl = isExpress
    ? (S.expressSmartReadImg || S.expressPhotoDataUrl)
    : (tempProdSmartReadImg || S.tempProdPhoto);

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

    if (needsCloudFallback && cloudVisionAllowed && S.cloudFn && navigator.onLine && S.auth && S.auth.currentUser) {
      if (hintEl) hintEl.innerText = "Low local clarity • Asking Gemini Vision...";
      try {
        const readCall = S.cloudFn.httpsCallable("smartReadProductPacket");
        const bcVal = isExpress
          ? S.activeExpressBarcode
          : normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value || S.tempProdBarcode);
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

export function setProdModalUnit(u) {
  prodModalUnit = u;
  const pcsBtn = document.getElementById("prodUnitPieceBtn");
  const kgBtn = document.getElementById("prodUnitKiloBtn");
  if (pcsBtn) pcsBtn.className = "prod-unit-opt" + (u === "Pcs" ? " active" : "");
  if (kgBtn) kgBtn.className = "prod-unit-opt" + (u === "Kg" ? " active" : "");
  syncProdKgQuickWrap();
}

export function syncProdKgQuickWrap() {
  const kgWrap = document.getElementById("prodKgQuickWrap");
  const sellLbl = document.querySelector('label[for="prodSellInput"]');
  if (sellLbl) {
    sellLbl.innerText = prodModalUnit === "Kg" ? "Rate / Kg (₹)" : "Selling Price (₹)";
  }
  const showKgBillHelper = !S.editingProdId && prodModalUnit === "Kg" && (S.activeViewName === "billing" || S.productAddOrigin === "BILL_ADD");
  if (kgWrap) {
    kgWrap.style.display = showKgBillHelper ? "flex" : "none";
  }
  if (showKgBillHelper) updateProdKgBillPreview();
}

export function setProdBillKgQty(kgVal) {
  playUiTick();
  const inp = document.getElementById("prodBillQtyInput");
  if (inp) inp.value = kgVal;
  updateProdKgBillPreview();
}

export function updateProdKgBillPreview() {
  const previewEl = document.getElementById("prodKgBillPreview");
  if (!previewEl) return;
  const sell = parseFloat(document.getElementById("prodSellInput")?.value) || 0;
  const qty = parseFloat(document.getElementById("prodBillQtyInput")?.value) || 0;
  const total = Math.round(sell * qty * 10) / 10;
  previewEl.innerText = `₹ ${total}`;
}

export function syncProdModalExtraFields() {
  const shop = getShop();
  const drawer = document.getElementById("prodExtraDetailsDrawer");
  if (drawer) drawer.style.display = "flex";

  const gstWrap = document.getElementById("prodGstSlabWrap");
  if (gstWrap) gstWrap.style.display = shop.gstEnabled ? "grid" : "none";

  const buyWrap = document.getElementById("prodBuyFieldWrap");
  const priceGrid = document.getElementById("prodPriceGrid");
  if (buyWrap) buyWrap.style.display = S.isStaffMode ? "none" : "flex";
  if (priceGrid) priceGrid.style.gridTemplateColumns = S.isStaffMode ? "1fr" : "1fr 1fr";
}

export function triggerProductModalCamera(forceGallery = false) {
  if (!forceGallery && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    // v87: Open our fast in-app photo camera with Smart 3-Frame Guided Tilt Burst & Gallery fallback!
    openHybridScanner("PHOTO", "FORM_PHOTO");
    return;
  }
  const fileInp = document.getElementById("prodPhotoFileInput");
  if (!fileInp) return;
  try {
    fileInp.value = "";
    fileInp.click();
  } catch (e) {}
}

export function pickProductPhotoFromGallery() {
  tapHaptic();
  playUiTick();
  closeHybridScanner();
  setTimeout(() => triggerProductModalCamera(true), 90);
}

export function applyCapturedPhotoToProductForm({ url = "", smartReadUrl = "", visSig = null, hsvHist = null, aiEmb = null } = {}) {
  if (!url) return;
  S.tempProdPhoto = url;
  tempProdSmartReadImg = smartReadUrl || url;
  tempProdVisSig = visSig || null;
  tempProdHsvHist = hsvHist || null;
  tempProdAiEmb = aiEmb || null;
  tempProdPhotoRemoved = false;

  const prevEl = document.getElementById("prodPhotoPreview");
  if (prevEl) prevEl.innerHTML = `<img src="${url}" />`;
  syncSmartReadBarVisibility("PRODUCT");
  const photoLabel = document.getElementById("prodPhotoThumbLabel");
  if (photoLabel) {
    photoLabel.classList.remove("pulse-photo");
    photoLabel.classList.add("has-photo");
  }
  const scanBanner = document.getElementById("prodScanContextBanner");
  let codeVal = normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value || S.tempProdBarcode);
  if (!codeVal) {
    try { codeVal = normalizeBarcodeStr(sessionStorage.getItem("dsPendingScanBarcode") || ""); } catch (e) {}
  }
  if (codeVal) {
    S.tempProdBarcode = codeVal;
    const bcInp = document.getElementById("prodBarcodeInput");
    if (bcInp) bcInp.value = codeVal;
  }
  if (scanBanner && (scanBanner.classList.contains("show") || codeVal)) {
    scanBanner.className = "prod-scan-banner show found";
    scanBanner.innerHTML = `<span>✅ Photo attach ho gaya • Naam aur Rate daalein</span>`;
  }
}

export function openProductModal(id = null, code = "", scanMeta = null) {
  if (id && S.isStaffMode) {
    speak("Only the Store Owner can edit existing products.");
    return;
  }
  stopProdNameVoice();
  S.editingProdId = id;
  S.tempProdPhoto = "";
  tempProdSmartReadImg = "";
  tempProdVisSig = null;
  tempProdHsvHist = null;
  tempProdAiEmb = null;
  tempProdPhotoRemoved = false;
  S.productAddOrigin = (scanMeta && scanMeta.origin) ? scanMeta.origin : "MANUAL";

  const cleanCode = normalizeBarcodeStr(code || (scanMeta && scanMeta.scannedCode) || "");
  S.tempProdBarcode = cleanCode;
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
    document.getElementById("prodBuyInput").value = (!S.isStaffMode && p.buy && p.buy > 0) ? p.buy : "";
    document.getElementById("prodStockInput").value = p.stock;
    setProdModalUnit(p.unit === "Kg" ? "Kg" : "Pcs");
    document.getElementById("prodTagInput").value = p.tag || "NONE";
    document.getElementById("prodGstSlabInput").value = p.gstRate !== undefined ? String(p.gstRate) : "";
    const hsnEl = document.getElementById("prodHsnInput");
    if (hsnEl) hsnEl.value = p.hsn || "";
    document.getElementById("prodBarcodeInput").value = p.barcode || "";
    S.tempProdBarcode = normalizeBarcodeStr(p.barcode || "");
    S.tempProdPhoto = p.photo || "";
    tempProdVisSig = p.visSig || null;
    tempProdHsvHist = p.hsvHist || null;
    tempProdAiEmb = (getProductMnv3Embeddings(p).length ? getProductMnv3Embeddings(p) : (getProductAiEmbeddings(p).length ? getProductAiEmbeddings(p) : null));
    const hasEditPhoto = !!(p.photo && !p.photo.startsWith("idb:"));
    document.getElementById("prodPhotoPreview").innerHTML = hasEditPhoto ? `<img src="${p.photo}" />` : PROD_PHOTO_PLACEHOLDER_HTML;
    if (photoLabel) photoLabel.classList.toggle("has-photo", hasEditPhoto);
    if (p.photo && String(p.photo).startsWith("idb:")) {
      ensureProductMediaLoaded(p.id).then((u) => {
        if (u && S.editingProdId === p.id) {
          S.tempProdPhoto = u;
          const prevEl = document.getElementById("prodPhotoPreview");
          if (prevEl) prevEl.innerHTML = `<img src="${u}" />`;
          if (photoLabel) photoLabel.classList.add("has-photo");
          syncSmartReadBarVisibility("PRODUCT");
        }
      });
    }

    const delSlideWrap = document.getElementById("prodDeleteSlideWrap");
    if (delSlideWrap) delSlideWrap.style.display = S.isStaffMode ? "none" : "block";
    const prodDelTrack = document.getElementById("prodDeleteSlideTrack");
    if (prodDelTrack && prodDelTrack._lgSlideReset) prodDelTrack._lgSlideReset();
    if (actionsRow) actionsRow.className = S.isStaffMode ? "prod-save-actions single-col" : "prod-save-actions is-edit-inline-row";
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
      S.tempProdPhoto = scanMeta.autoImageUrl;
      tempProdSmartReadImg = scanMeta.autoSmartReadUrl || scanMeta.autoImageUrl;
      tempProdVisSig = scanMeta.autoVisSig || null;
      tempProdHsvHist = scanMeta.autoHsvHist || null;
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
    } else if (scanMeta && (scanMeta.origin === "VISUAL" || scanMeta.photoCaptured) && scanMeta.autoImageUrl && scanBanner) {
      scanBanner.className = "prod-scan-banner show found";
      scanBanner.innerHTML = `<span>✅ Live Photo attach ho gaya • Naam aur Rate daalein</span>`;
    }

    if (actionsRow) actionsRow.className = "prod-save-actions";
    if (saveNextBtn) saveNextBtn.style.display = "inline-flex";
    if (saveNextLbl) saveNextLbl.innerText = S.productAddOrigin === "BARCODE" ? "Save & Next Scan" : "Save & Next";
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
  }
  // v80: Never auto-focus inputs on Add Product modal open so mobile keyboard doesn't jump the drawer up!
}

export function handleProductPhotoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 320, (url, sig, emb, smartUrl, hsvHist) => {
    S.tempProdPhoto = url;
    tempProdSmartReadImg = smartUrl || url;
    tempProdVisSig = sig;
    tempProdHsvHist = hsvHist || null;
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
    let codeVal = normalizeBarcodeStr(document.getElementById("prodBarcodeInput")?.value || S.tempProdBarcode);
    if (!codeVal) {
      try { codeVal = normalizeBarcodeStr(sessionStorage.getItem("dsPendingScanBarcode") || ""); } catch (e) {}
    }
    if (codeVal) {
      S.tempProdBarcode = codeVal;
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

export function scanBarcodeIntoProductForm() {
  tapHaptic();
  playUiTick();
  stopProdNameVoice();
  // Open unified scanner in barcode-only mode while preserving all entered product form fields via parentModalStack
  openHybridScanner("BARCODE", "FORM_BARCODE");
}

export function checkProductFormNameDuplicate() {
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
    p.id !== S.editingProdId && (p.name || "").trim().toLowerCase() === clean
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

export function checkProductFormBarcodeDuplicate() {
  const hintEl = document.getElementById("prodBarcodeDupHint");
  const inp = document.getElementById("prodBarcodeInput");
  if (!hintEl || !inp) return;
  const code = normalizeBarcodeStr(inp.value);
  S.tempProdBarcode = code;
  if (!code) {
    hintEl.style.display = "none";
    hintEl.innerHTML = "";
    return;
  }
  const existing = findProductByBarcode(code);
  if (existing && existing.id !== S.editingProdId) {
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

export function openDuplicateProductFromForm(prodId) {
  closeModal("productModal");
  openShopItemQuickModal(prodId);
}

export async function generateCustomProductBarcode() {
  let c = document.getElementById("prodBarcodeInput").value.trim();
  if (!c) { c = "890" + String(Math.floor(100000000 + Math.random() * 900000000)); document.getElementById("prodBarcodeInput").value = c; }
  checkProductFormBarcodeDuplicate();
  document.getElementById("customBarcodePreviewBox").style.display = "block";
  await ensureBarcodeGeneratorLoaded();
  if (typeof JsBarcode !== "undefined") try { JsBarcode("#generatedBarcodeSvg", c, { width: 2, height: 50, fontSize: 13 }); } catch (e) {}
}

export function printGeneratedBarcode() {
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

export function saveProductForm(continueNext = false) {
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
  const barcode = normalizeBarcodeStr(document.getElementById("prodBarcodeInput").value || S.tempProdBarcode || (!S.editingProdId ? pendingBc : ""));

  let rateHikeProd = null, oldBuy = 0;
  let savedProdRef = null;
  const prevOrigin = S.productAddOrigin;

  if (S.editingProdId) {
    const p = shop.products.find(x => x.id === S.editingProdId);
    if (p) {
      const safeBuy = S.isStaffMode ? (p.buy || 0) : buy;
      const safeStock = isNaN(parsedStock) ? (Number(p.stock) || 0) : Math.max(0, parsedStock);
      if (!S.isStaffMode && safeBuy > 0 && p.buy > 0 && safeBuy > p.buy) { rateHikeProd = p; oldBuy = p.buy; }
      p.name = finalName; p.buy = safeBuy; p.sell = sell; p.stock = safeStock;
      p.unit = prodModalUnit; p.tag = tag; p.gstRate = gstRate; p.hsn = hsn; p.barcode = barcode;
      p.isDemo = false;
      markProductCloudDirty(p.id);
      if (tempProdPhotoRemoved && !S.tempProdPhoto) {
        p.photo = "";
        p.visSig = null;
        p.visSigs = null;
        p.hsvHist = null;
        p.hsvHists = null;
        p.mnv3Emb = null;
        p.mnv3Embs = null;
        p.aiEmb = null;
        p.aiEmbs = null;
        markProductMediaDeleted(p.id);
      } else if (S.tempProdPhoto) {
        const photoChanged = p.photo !== S.tempProdPhoto;
        p.photo = S.tempProdPhoto;
        if (photoChanged) {
          p.mnv3Emb = null;
          p.mnv3Embs = null;
          p.aiEmb = null;
          p.aiEmbs = null;
          p.hsvHist = null;
          p.hsvHists = null;
          p.visSig = null;
          p.visSigs = null;
        }
        if (tempProdAiEmb || tempProdHsvHist || tempProdVisSig) {
          mergeProductAngleSample(p, tempProdVisSig, tempProdAiEmb, { forceAdd: true, hsvHist: tempProdHsvHist });
          p.aiVer = 86;
        }
        markProductMediaDirty(p.id);
      }
      savedProdRef = p;
      S.cart.forEach(c => { if (c.id === p.id) { c.photo = p.photo || ""; c.name = p.name; c.buy = safeBuy; c.gstRate = gstRate; c.hsn = hsn; } });
    }
  } else {
    const np = {
      id: "prod_" + Date.now(),
      name: finalName,
      emoji: prodModalUnit === "Kg" ? "🌾" : "📦",
      photo: S.tempProdPhoto,
      visSig: tempProdVisSig,
      visSigs: tempProdVisSig ? [tempProdVisSig] : null,
      hsvHist: tempProdHsvHist,
      hsvHists: tempProdHsvHist ? [tempProdHsvHist] : null,
      mnv3Emb: null,
      mnv3Embs: null,
      aiEmb: null,
      aiEmbs: null,
      aiVer: tempProdAiEmb ? 86 : 0,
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
    if (tempProdAiEmb || tempProdHsvHist || tempProdVisSig) {
      mergeProductAngleSample(np, tempProdVisSig, tempProdAiEmb, { forceAdd: true, hsvHist: tempProdHsvHist });
    }
    shop.products.unshift(np);
    markProductCloudDirty(np.id);
    if (np.photo || np.mnv3Emb || np.aiEmb) markProductMediaDirty(np.id);
    savedProdRef = np;
    if (S.activeViewName === "billing") {
      const billQty = prodModalUnit === "Kg"
        ? (parseFloat(document.getElementById("prodBillQtyInput")?.value) || 1)
        : 1;
      addProductToCart(np.id, billQty > 0 ? billQty : 1);
    }
  }

  // Guaranteed 2-View AI Fingerprint & HSV Save: auto-enrolls standard + tight label crops right after save!
  const needsSavedEmb = savedProdRef && savedProdRef.photo && (
    S.aiVisionEngineActive === "mnv3-large"
      ? getProductMnv3Embeddings(savedProdRef).length === 0
      : (getProductMnv3Embeddings(savedProdRef).length === 0 && getProductAiEmbeddings(savedProdRef).length === 0)
  );
  if (needsSavedEmb) {
    ensureAiVisionModelLoaded().then(async (model) => {
      if (!model) return;
      const mv = await computeMultiViewAiSampleFromDataUrl(savedProdRef.photo);
      if (mv.embs.length || mv.hsvHist) {
        mergeProductAngleSample(savedProdRef, mv.visSig || savedProdRef.visSig || null, mv.embs, { forceAdd: true, hsvHist: mv.hsvHist });
        saveState();
      }
    });
  }

  S.activeBarcodeLookupToken++;
  S.tempProdBarcode = "";
  try { sessionStorage.removeItem("dsPendingScanBarcode"); } catch (e) {}
  saveState();
  renderAll();
  playAddChime();

  if (continueNext && !S.editingProdId) {
    if (prevOrigin === "BILL_SCAN") {
      closeModal("productModal");
      setTimeout(() => openTopSplitScanner(), 150);
    } else if (prevOrigin === "BARCODE" || prevOrigin === "VISUAL") {
      closeModal("productModal");
      setTimeout(() => openHybridScanner("UNIFIED", S.activeViewName === "billing" ? "BILL" : "SHOP"), 150);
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

export function getCurrentCartFinalTotal() {
  return computeCartBillingBreakdown().finalTotal;
}

export function onOnlineQrImgLoad() {
  const img = document.getElementById("checkoutQrImg");
  const fb = document.getElementById("onlineQrOfflineBox");
  if (img) img.style.display = "block";
  if (fb) fb.style.display = "none";
}

export function onOnlineQrImgError() {
  const img = document.getElementById("checkoutQrImg");
  const fb = document.getElementById("onlineQrOfflineBox");
  const upiEl = document.getElementById("onlineQrOfflineUpi");
  const upi = (getShop().upiId || "").trim();
  if (img) img.style.display = "none";
  if (upiEl) upiEl.innerText = upi || "Not configured";
  if (fb) fb.style.display = "flex";
}

export function copyStoreUpiId() {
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

export function renderOnlineQrState(forceEdit = false) {
  const shop = getShop();
  const tot = getCurrentCartFinalTotal();
  const upi = (shop.upiId || "").trim();
  const hasValidUpi = upi.includes("@") && upi.length >= 5;

  // Staff Mode strict security: NEVER allow staff to edit or hijack Store UPI ID!
  const allowEdit = !S.isStaffMode && !!forceEdit;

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
  if (editBtn) editBtn.style.display = S.isStaffMode ? "none" : "inline-block";

  if (!hasValidUpi || allowEdit) {
    if (readyBox) readyBox.style.display = "none";
    if (setupBox) setupBox.style.display = "flex";
    if (recvBtn) recvBtn.style.display = (S.isStaffMode && !hasValidUpi) ? "inline-flex" : "none";
    if (cancelBtn) cancelBtn.style.display = hasValidUpi ? "inline-flex" : "none";

    if (S.isStaffMode) {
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

export function startOnlineQrCheckout() {
  if (!S.cart.length) return;
  if (getCurrentCartFinalTotal() <= 0) {
    playUndoTone();
    speak(t("warn_zero_bill", "This payment option is not available for a ₹0 bill."));
    return;
  }
  renderOnlineQrState(false);
  openModal("onlineQrModal");
}

export function toggleInlineUpiSetup(show) {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can change the Store UPI ID.");
    return;
  }
  playUiTick();
  renderOnlineQrState(!!show);
}

export function saveInlineUpiAndShowQr() {
  if (S.isStaffMode) {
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

export function confirmOnlinePaymentReceived() { closeModal("onlineQrModal"); finalizeSale("ONLINE"); }

export function finalizeSale(mode, customerId = null) {
  if (!S.cart.length || isCheckoutProcessing) return;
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
    const rawProfit = S.cart.reduce((s, i) => {
      const unitBuy = Number(i.buy) || 0;
      if (unitBuy <= 0) return s;
      const unitSell = Math.abs(Number(i.sell) || 0);
      const margin = (unitSell - unitBuy) * i.qty;
      return s + (i.isExchange ? -margin : margin);
    }, 0);
    const profit = Math.max(0, Math.round(rawProfit - Math.max(0, discount) - loy.redeemRs));
    const gstBreakdown = isGstBill
      ? computeInclusiveGstSummary(S.cart, discount, loy.redeemRs, chargesNet, S.cartBuyerGstin || "", S.cartBuyerState || "")
      : null;

    S.cart.forEach(c => {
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

    let custName = (isGstBill && S.cartBuyerName) ? S.cartBuyerName : "Walk-in Customer";
    let custPhone = S.activeLoyaltyPhone || (isGstBill && S.cartBuyerPhone ? S.cartBuyerPhone : "");
    let buyerGstin = S.cartBuyerGstin || "";
    let buyerName = isGstBill ? (S.cartBuyerName || "") : "";
    let buyerAddress = isGstBill ? (S.cartBuyerAddress || "") : "";
    let buyerState = isGstBill ? (S.cartBuyerState || "") : "";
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
        vd.setDate(vd.getDate() + S.selectedVaadaOffsetDays);
        c.vaadaDate = vd.toISOString().slice(0, 10);
        custName = c.name;
        custPhone = c.phone;
        if (!buyerGstin && c.gstin) buyerGstin = c.gstin;
        markCustomerCloudDirty(c.id);
      }
    }

    let finalPtsBalance = 0;
    if (custPhone && custPhone.length === 10) {
      const crmCust = autoUpsertCustomer(custPhone, custName === "Walk-in Customer" ? "" : custName, total, S.cart);
      if (crmCust) {
        if (isGstBill && buyerGstin) crmCust.gstin = buyerGstin;
        if (isGstBill && buyerAddress) crmCust.address = buyerAddress;
        if (isGstBill && buyerState) crmCust.state = buyerState;
        if (shop.loyaltyEnabled) {
          crmCust.points = Math.max(0, (crmCust.points || 0) - loy.redeemRs) + loy.earnedPts;
          finalPtsBalance = crmCust.points;
        }
      }
    } else if (isGstBill && buyerGstin && buyerGstin.length === 15 && buyerName) {
      // Auto-save B2B GST party by GSTIN even without phone so repeat GST invoices auto-fill in 1 tap!
      const existingB2b = shop.customers.find(c => String(c.gstin || "").toUpperCase() === buyerGstin);
      if (existingB2b) {
        if (buyerName) existingB2b.name = buyerName;
        if (buyerAddress) existingB2b.address = buyerAddress;
        if (buyerState) existingB2b.state = buyerState;
        existingB2b.totalSpend = Math.round((existingB2b.totalSpend || 0) + total);
        existingB2b.visits = (existingB2b.visits || 0) + 1;
        markCustomerCloudDirty(existingB2b.id);
      } else {
        const b2bCust = {
          id: "cust_b2b_" + Date.now(),
          name: buyerName,
          phone: "",
          gstin: buyerGstin,
          address: buyerAddress,
          state: buyerState,
          balance: 0,
          points: 0,
          visits: 1,
          totalSpend: Math.round(total),
          ledger: []
        };
        shop.customers.unshift(b2bCust);
        markCustomerCloudDirty(b2bCust.id);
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
      buyerName: isGstBill ? buyerName : "",
      buyerAddress: isGstBill ? buyerAddress : "",
      buyerState: isGstBill ? buyerState : "",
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
      items: JSON.parse(JSON.stringify(S.cart))
    };

    shop.billsToday.unshift(billObj);
    // In Staff Mode, push new bill atomically to append-only staff_bills subcollection (Owner merges automatically!)
    if (S.isStaffMode && S.db && S.auth && S.auth.currentUser && S.STAFF_OWNER_UID && navigator.onLine) {
      try {
        S.db.collection("staff_workspaces").doc(S.STAFF_OWNER_UID)
          .collection("staff_bills").doc(billObj.id)
          .set({
            ...billObj,
            staffUid: S.auth.currentUser.uid,
            deviceId: S.DEVICE_ID,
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
          note: `Udhaar Bill ${billNo} (${S.cart.length} items)`,
          billId: billObj.id
        });
      }
    }
    S.lastCreatedBill = billObj;
    S.cart = [];
    S.cartDiscount = 0;
    S.cartBuyerGstin = "";
    S.cartBuyerName = "";
    S.cartBuyerAddress = "";
    S.cartBuyerPhone = "";
    S.cartBuyerState = "";
    S.cartChargeValues = {};
    S.isLoyaltyRedeemed = false;
    S.isLoyaltyDrawerOpen = false;
    S.activeLoyaltyPhone = "";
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

export function showQuickCashToast(b) {
  const bar = document.getElementById("quickCashToast");
  document.getElementById("quickCashToastText").innerText = `💵 ₹${b.total} Done`;
  bar.classList.add("show");
  clearTimeout(S.cashToastTimeout);
  S.cashToastTimeout = setTimeout(() => bar.classList.remove("show"), 6000);
}

export function reopenLastBillReceipt() {
  if (!S.lastCreatedBill) return;
  document.getElementById("quickCashToast").classList.remove("show");
  openThermalReceiptModal(S.lastCreatedBill);
}

export function showReceiptShareStatus(text, type = "ok", autoHideMs = 3400) {
  const el = document.getElementById("receiptShareStatusHint");
  if (!el) return;
  clearTimeout(S.receiptShareStatusTimer);
  if (!text) {
    el.style.display = "none";
    el.innerText = "";
    return;
  }
  el.className = "receipt-share-status" + (type === "info" ? " is-info" : (type === "error" ? " is-error" : ""));
  el.innerText = text;
  el.style.display = "block";
  if (autoHideMs > 0) {
    S.receiptShareStatusTimer = setTimeout(() => {
      el.style.display = "none";
    }, autoHideMs);
  }
}

export function hasValidStoreUpi() {
  const upi = (getShop().upiId || "").trim();
  return upi.includes("@") && upi.length >= 5;
}

export function getBillQrRuleMode() {
  const mode = getShop().billQrMode || "UDHAAR";
  return ["OFF", "UDHAAR", "ONLINE_UDHAAR", "ALL"].includes(mode) ? mode : "UDHAAR";
}

export function shouldShowQrOnBill(billObj) {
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

export function saveBillQrRuleSetting() {
  const sel = document.getElementById("billQrModeSelect");
  const mode = sel ? sel.value : "UDHAAR";
  getShop().billQrMode = ["OFF", "UDHAAR", "ONLINE_UDHAAR", "ALL"].includes(mode) ? mode : "UDHAAR";
  saveState();
  renderProfileModal();
  playAddChime();
}

export function openThermalReceiptModal(b) {
  const shop = getShop();
  S.lastCreatedBill = b;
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
    undoBtn.style.display = (!S.isStaffMode && isLatestBill) ? "inline-flex" : "none";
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
  const isInterTax = !!(b.gstBreakdown && (b.gstBreakdown.isInterState || (Number(b.gstBreakdown.igst) > 0 && Number(b.gstBreakdown.cgst || 0) === 0)));
  const gstSplitHtml = (b.isGst && b.gstBreakdown) ? `
    <div class="inv-summary-line"><span>Taxable Value</span><span>₹${b.gstBreakdown.taxable}</span></div>
    ${isInterTax
      ? `<div class="inv-summary-line"><span>IGST (Inter-State)</span><span>₹${b.gstBreakdown.igst || b.gstBreakdown.totalTax}</span></div>`
      : `<div class="inv-summary-line"><span>CGST + SGST</span><span>₹${b.gstBreakdown.cgst} + ₹${b.gstBreakdown.sgst}</span></div>`}
  ` : "";

  document.getElementById("thermalPaperContent").innerHTML = `
    <div style="text-align:center; padding-bottom:6px;">
      <div style="font-weight:900; font-size:15.5px;">${escapeHtml((shop.name || "").toUpperCase())}</div>
      ${gstHeaderHtml}
      <div style="font-size:10px; color:#475569;">${b.isGst ? 'TAX INVOICE' : 'CASH MEMO'} • ${escapeHtml(b.billNo || '#001')} • ${escapeHtml(b.time || '')}</div>
      <div style="font-size:10.5px; color:#334155; margin-top:2px;">To: ${escapeHtml(b.buyerName || b.customerName || 'Walk-in Customer')} (${escapeHtml(b.mode || 'CASH')})</div>
      ${b.isGst && b.buyerGstin ? `<div style="font-size:10px; font-weight:800; color:#1e40af; margin-top:1px;">Buyer GSTIN: ${escapeHtml(b.buyerGstin)}</div>` : ''}
      ${b.isGst && b.buyerState ? `<div style="font-size:9.5px; color:#475569; margin-top:1px;">Place of Supply: ${escapeHtml(b.buyerState)}</div>` : ''}
      ${b.isGst && b.buyerAddress ? `<div style="font-size:9.5px; color:#475569; margin-top:1px;">${escapeHtml(b.buyerAddress)}</div>` : ''}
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

export function formatBillWhatsAppDateTime(billObj) {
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

export function buildBillTextSummary(billObj) {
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
    ...(billObj.isGst && (billObj.buyerName || (billObj.customerName && billObj.customerName !== "Walk-in Customer")) ? [`🏢 Party: ${billObj.buyerName || billObj.customerName}`] : []),
    ...(billObj.isGst && billObj.buyerGstin ? [`🧾 Buyer GSTIN: ${billObj.buyerGstin}`] : []),
    ...(billObj.isGst && billObj.buyerState ? [`📍 State: ${billObj.buyerState}`] : []),
    ...(billObj.isGst && billObj.buyerAddress ? [`🏠 Address: ${billObj.buyerAddress}`] : []),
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

  if (billObj.isGst && billObj.gstBreakdown) {
    const gb = billObj.gstBreakdown;
    const isInterWa = !!(gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0));
    parts.push(isInterWa
      ? `Taxable: ₹${gb.taxable} | IGST: ₹${gb.igst || gb.totalTax}`
      : `Taxable: ₹${gb.taxable} | CGST: ₹${gb.cgst} + SGST: ₹${gb.sgst}`);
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

export function shareLastBillOnWhatsApp() {
  if (!S.lastCreatedBill) return;
  const ph = (document.getElementById("walkinSharePhone")?.value || "").replace(/\D/g, "");
  if (ph.length === 10) {
    autoUpsertCustomer(ph, "", S.lastCreatedBill.total, S.lastCreatedBill.items);
    saveState();
  }
  const msg = buildBillTextSummary(S.lastCreatedBill);
  safeOpenExternal(`https://wa.me/${ph.length >= 10 ? "91" + ph : ""}?text=${encodeURIComponent(msg)}`);
}

export function wrapCanvasTextLines(ctx, text, maxWidth, maxLines = 2) {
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

export function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

export function generateOfflineQrCanvas(text, sizePx = 260, eccLevel = "H", marginModules = 2) {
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

export function generateOfflineQrDataUrl(text, sizePx = 220, eccLevel = "M", marginModules = 3) {
  const c = generateOfflineQrCanvas(text, sizePx, eccLevel, marginModules);
  return c ? c.toDataURL("image/png") : "";
}

export async function fetchCorsSafeQrImage(upiId, shopName, amount) {
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName || "Store")}&am=${encodeURIComponent(String(amount))}&cu=INR`;
  // 100% offline instant ECC-H QR canvas (30% error correction keeps QR scannable with centered Store Logo!)
  return generateOfflineQrCanvas(upiUri, 260, "H", 2);
}

export async function renderBillToPngBlob(billObj, forceIncludeQr = null) {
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
  if (S.OWNER_PHONE) subParts.push(`Ph: ${S.OWNER_PHONE}`);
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

  const partyDisplay = (billObj.isGst && billObj.buyerName) ? billObj.buyerName : (billObj.customerName || "Walk-in Customer");
  const custLabel = `${billObj.isGst ? "Bill To" : "Customer"}: ${partyDisplay}`;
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
    ly += 21;
  }
  if (billObj.isGst && billObj.buyerState) {
    ctx.fillStyle = "#475569";
    ctx.font = `700 13.5px ${fontSans}`;
    ctx.fillText(`State: ${billObj.buyerState}`, innerL, ly);
    ly += 19;
  }
  if (billObj.isGst && billObj.buyerAddress) {
    ctx.fillStyle = "#475569";
    ctx.font = `600 13px ${fontSans}`;
    const addrLines = wrapCanvasTextLines(ctx, billObj.buyerAddress, leftColW, 2);
    addrLines.forEach((ln, idx) => ctx.fillText(ln, innerL, ly + idx * 17));
    ly += addrLines.length * 17 + 2;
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
    const gb = billObj.gstBreakdown;
    const isInterPng = !!(gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0));
    summaryRows.push({ label: "Taxable Value", value: `₹${gb.taxable}`, color: "#475569", bold: false });
    if (isInterPng) {
      summaryRows.push({ label: "IGST (Inter-State)", value: `₹${gb.igst || gb.totalTax}`, color: "#1e40af", bold: false });
    } else {
      summaryRows.push({ label: "CGST + SGST", value: `₹${gb.cgst} + ₹${gb.sgst}`, color: "#475569", bold: false });
    }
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

export function getBillPngFileName(billObj) {
  const shopSlug = (getShop().name || "DukaanSathi").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "Bill";
  const numSlug = (billObj.billNo || "001").replace(/[^a-zA-Z0-9-]+/g, "");
  return `${shopSlug}_Bill_${numSlug}.png`;
}

export function triggerPngDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function setBillShareBusyState(busy) {
  S.isGeneratingBillImage = !!busy;
  const shareBtn = document.getElementById("shareBillImageBtn");
  const dlBtn = document.getElementById("downloadBillImageBtn");
  if (shareBtn) shareBtn.classList.toggle("is-busy", !!busy);
  if (dlBtn) dlBtn.classList.toggle("is-busy", !!busy);
}

export async function shareLastBillAsImage() {
  if (!S.lastCreatedBill || S.isGeneratingBillImage) return;
  tapHaptic();
  playUiTick();

  const ph = (document.getElementById("walkinSharePhone")?.value || "").replace(/\D/g, "");
  if (ph.length === 10) {
    autoUpsertCustomer(ph, "", S.lastCreatedBill.total, S.lastCreatedBill.items);
    saveState();
  }

  setBillShareBusyState(true);
  showReceiptShareStatus("Generating HD Bill Image...", "info", 0);

  try {
    const blob = await renderBillToPngBlob(S.lastCreatedBill);
    if (!blob) {
      showReceiptShareStatus("Image nahi ban paayi — WhatsApp Text use karein", "error");
      return;
    }

    const fileName = getBillPngFileName(S.lastCreatedBill);
    const file = new File([blob], fileName, { type: "image/png" });
    const shop = getShop();
    const shareTitle = `${shop.name} - Bill ${S.lastCreatedBill.billNo || ""}`;
    const shareCaption = `${shop.name} • Bill ${S.lastCreatedBill.billNo || ""} • Total ₹${S.lastCreatedBill.total} (${S.lastCreatedBill.mode})`;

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

export async function downloadLastBillImage() {
  if (!S.lastCreatedBill || S.isGeneratingBillImage) return;
  tapHaptic();
  playUiTick();

  setBillShareBusyState(true);
  showReceiptShareStatus("Saving HD Bill Image...", "info", 0);

  try {
    const blob = await renderBillToPngBlob(S.lastCreatedBill);
    if (!blob) {
      showReceiptShareStatus("Image save nahi ho paayi", "error");
      return;
    }
    triggerPngDownload(blob, getBillPngFileName(S.lastCreatedBill));
    playSuccessChord();
    showReceiptShareStatus("HD Bill Image (PNG) saved to device!", "ok");
  } finally {
    setBillShareBusyState(false);
  }
}

export function buildSampleBillObject(mode = "CASH") {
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

export function openSampleBillPreviewModal() {
  tapHaptic();
  playUiTick();
  const rule = getBillQrRuleMode();
  const startMode = rule === "UDHAAR" ? "UDHAAR" : "CASH";
  openModal("sampleBillPreviewModal");
  renderSampleBillPreview(startMode);
}

export async function renderSampleBillPreview(mode = "CASH") {
  S.samplePreviewActiveMode = mode;
  S.samplePreviewLastBlob = null;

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

  S.samplePreviewLastBlob = blob;
  if (S.samplePreviewObjectUrl) URL.revokeObjectURL(S.samplePreviewObjectUrl);
  S.samplePreviewObjectUrl = URL.createObjectURL(blob);

  if (imgEl) {
    imgEl.src = S.samplePreviewObjectUrl;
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

export async function downloadSampleBillPreview() {
  tapHaptic();
  playUiTick();
  let blob = S.samplePreviewLastBlob;
  if (!blob) {
    blob = await renderBillToPngBlob(buildSampleBillObject(S.samplePreviewActiveMode));
  }
  if (!blob) return;
  triggerPngDownload(blob, `Sample_${S.samplePreviewActiveMode}_Bill.png`);
  playSuccessChord();
}

export function showUndoToast(b) {
  const bar = document.getElementById("undoBar");
  document.getElementById("undoText").innerText = `✅ ₹${b.total} ka bill bana`;
  bar.classList.add("show");
  clearTimeout(S.undoTimeout);
  S.undoTimeout = setTimeout(() => bar.classList.remove("show"), 5500);
}
export function undoLastSale() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can undo a bill.");
    return;
  }
  if (!S.lastCreatedBill) return;
  reverseBillRecord(S.lastCreatedBill.id, "BILL_UNDO");
  document.getElementById("undoBar").classList.remove("show");
  document.getElementById("quickCashToast").classList.remove("show");
  closeModal("billReceiptModal");
  S.lastCreatedBill = null;
  playUndoTone();
}
export function reverseBillRecord(id, reason = "BILL_DELETED") {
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

export function selectVaadaChip(btn, days) {
  playUiTick();
  S.selectedVaadaOffsetDays = days;
  document.querySelectorAll("#vaadaChipsRow .filter-pill, #vaadaChipsRow .sample-chip").forEach(c => c.classList.remove("active"));
  if (btn) btn.classList.add("active");
}

export function renderUdhaarPickList() {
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

export function openUdhaarCheckout() {
  if (!S.cart.length) return;
  if (getCurrentCartFinalTotal() <= 0) {
    playUndoTone();
    speak(t("warn_zero_bill", "This payment option is not available for a ₹0 bill."));
    return;
  }
  S.selectedVaadaOffsetDays = 1;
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

export function quickCreateAndUdhaar() {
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

/* ==================== v70 MY SHOP: FROSTED LIQUID GLASS DATA + REMINDERS/UDHAAR | PRODUCT ==================== */
let hideCompletedShopTodos = false;
let shopTodoDateMode = "TODAY"; // "TODAY" | "TOMORROW" | "CUSTOM"
let shopTodoCustomDate = "";

export function switchShopSubTab(tab, silent = false) {
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  const target = (S.isStaffMode || tab === "CATALOG") ? "CATALOG" : "PULSE";
  S.shopSubTab = target;

  const isOnShopView = S.activeViewName === "shop";
  const toggleWrap = document.getElementById("shopFloatingToggle");
  if (toggleWrap) {
    toggleWrap.style.display = (!S.isStaffMode && isOnShopView) ? "inline-flex" : "none";
    toggleWrap.setAttribute("data-active", target);
    toggleWrap.classList.toggle("is-catalog", target === "CATALOG");
  }

  const btnPulse = document.getElementById("shopSubTabPulse");
  const btnCat = document.getElementById("shopSubTabCatalog");
  const panePulse = document.getElementById("shopPanePulse");
  const paneCat = document.getElementById("shopPaneCatalog");
  const thumbDock = document.getElementById("shopThumbDock");

  if (btnPulse) btnPulse.classList.toggle("active", target === "PULSE");
  if (btnCat) btnCat.classList.toggle("active", target === "CATALOG");
  if (panePulse) panePulse.style.display = target === "PULSE" ? "flex" : "none";
  if (paneCat) paneCat.style.display = target === "CATALOG" ? "flex" : "none";
  // Show Scan & + circles ONLY on My Shop -> Product tab (never on Data tab or other views)
  if (thumbDock) thumbDock.style.display = (isOnShopView && target === "CATALOG") ? "flex" : "none";
}

export function openLowStockFromPulse() {
  tapHaptic();
  playUiTick();
  S.lowStockOnlyFilter = true;
  switchShopSubTab("CATALOG", true);
  renderMyShopCatalog();
}

function getTomorrowKey() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatShortTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

function parseSmartTodoVoiceText(rawText) {
  let clean = toHinglishText(String(rawText || "").trim());
  let detectedDate = null;
  let detectedTime = null;

  if (/\b(kal|tomorrow)\b/i.test(clean)) {
    detectedDate = "TOMORROW";
  } else if (/\b(aaj|today)\b/i.test(clean)) {
    detectedDate = "TODAY";
  }

  const isEveningWord = /\b(shaam|sham|raat|evening|night|dopahar|afternoon)\b/i.test(clean);
  const isMorningWord = /\b(subah|morning)\b/i.test(clean);

  const timeMatch = clean.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)\b/i)
    || (isEveningWord || isMorningWord ? clean.match(/\b(?:shaam|sham|raat|subah|dopahar)\s*(\d{1,2})(?::(\d{2}))?\b/i) : null);

  if (timeMatch) {
    let hr = parseInt(timeMatch[1], 10);
    const min = timeMatch[2] ? Math.min(59, parseInt(timeMatch[2], 10)) : 0;
    const meridiem = String(timeMatch[3] || "").toLowerCase();
    const isPm = meridiem === "pm" || (meridiem !== "am" && isEveningWord);
    const isAm = meridiem === "am" || (meridiem !== "pm" && isMorningWord);
    if (hr >= 1 && hr <= 23) {
      if (isPm && hr < 12) hr += 12;
      if (isAm && hr === 12) hr = 0;
      detectedTime = `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
    }
  }

  return { text: clean, detectedDate, detectedTime };
}

function autoGrowTodoTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = Math.min(96, Math.max(40, el.scrollHeight)) + "px";
}

export function onShopTodoTextChange() {
  const inp = document.getElementById("shopTodoTextInput");
  const saveBtn = document.getElementById("shopTodoRoundSaveBtn");
  if (!inp || !saveBtn) return;
  autoGrowTodoTextarea(inp);
  const hasText = inp.value.trim().length > 0;
  saveBtn.classList.toggle("is-ready", hasText);
}

// Single tap on "Today" opens the native calendar picker directly
export function openShopTodoDatePicker() {
  tapHaptic();
  playUiTick();
  const picker = document.getElementById("shopTodoDatePicker");
  if (!picker) return;
  if (!picker.value) {
    picker.value = shopTodoCustomDate || (shopTodoDateMode === "TOMORROW" ? getTomorrowKey() : getTodayKey());
  }
  if (typeof picker.showPicker === "function") {
    try { picker.showPicker(); return; } catch (e) {}
  }
  picker.click();
}

export function onShopTodoDatePicked() {
  const picker = document.getElementById("shopTodoDatePicker");
  const btn = document.getElementById("todoDatePresetBtn");
  if (!picker || !picker.value) return;
  const todayStr = getTodayKey();
  const tomorrowStr = getTomorrowKey();
  if (picker.value === todayStr) {
    shopTodoDateMode = "TODAY";
    shopTodoCustomDate = "";
    if (btn) btn.textContent = "📅 Today";
  } else if (picker.value === tomorrowStr) {
    shopTodoDateMode = "TOMORROW";
    shopTodoCustomDate = "";
    if (btn) btn.textContent = "📅 Tomorrow";
  } else {
    shopTodoDateMode = "CUSTOM";
    shopTodoCustomDate = picker.value;
    if (btn) btn.textContent = `📅 ${formatDateDDMMYYYY(picker.value).slice(0, 5)}`;
  }
}

export function onShopTodoTimePicked() {
  const picker = document.getElementById("shopTodoTimePicker");
  const lbl = document.getElementById("todoTimeChipLabel");
  if (!picker || !lbl) return;
  lbl.textContent = picker.value ? `⏰ ${formatShortTime12h(picker.value)}` : "⏰ Time";
}

// Calculator-Style Live Continuous Voice Typing + Pause Auto-Timeout for Tasks & Reminders
let activeTodoVoiceRec = null;
let todoVoiceActive = false;
let todoVoiceSilenceTimer = null;
let todoVoiceMaxTimer = null;
let todoVoiceRestartTimer = null;
let todoVoiceCommitted = [];
let todoVoiceFinal = "";
let todoVoiceInterim = "";
let todoVoiceOrigPlaceholder = "";

export function stopTodoVoiceInput(applyFinal = true) {
  const wasActive = todoVoiceActive;
  const combined = wasActive
    ? mergeSpeechSegments([...todoVoiceCommitted, todoVoiceFinal, todoVoiceInterim])
    : "";

  todoVoiceActive = false;
  clearTimeout(todoVoiceSilenceTimer);
  clearTimeout(todoVoiceMaxTimer);
  clearTimeout(todoVoiceRestartTimer);

  if (activeTodoVoiceRec) {
    const r = activeTodoVoiceRec;
    activeTodoVoiceRec = null;
    try { r.onresult = null; r.onerror = null; r.onend = null; r.stop(); } catch (e) {}
  }

  const inp = document.getElementById("shopTodoTextInput");
  const btn = document.getElementById("shopTodoVoiceBtn");
  if (btn) btn.classList.remove("voice-active", "is-listening");
  if (inp && todoVoiceOrigPlaceholder) inp.placeholder = todoVoiceOrigPlaceholder;

  if (wasActive && applyFinal && combined) {
    applyTodoLiveTranscript(combined, true);
  }
}

function applyTodoLiveTranscript(rawText, isFinal = false) {
  const inp = document.getElementById("shopTodoTextInput");
  const parsed = parseSmartTodoVoiceText(rawText);
  if (inp && parsed.text) {
    inp.value = parsed.text;
    onShopTodoTextChange();
  }
  if (parsed.detectedDate === "TOMORROW") {
    shopTodoDateMode = "TOMORROW";
    shopTodoCustomDate = "";
    const dBtn = document.getElementById("todoDatePresetBtn");
    const dPick = document.getElementById("shopTodoDatePicker");
    if (dBtn) dBtn.textContent = "📅 Tomorrow";
    if (dPick) dPick.value = getTomorrowKey();
  }
  if (parsed.detectedTime) {
    const tPick = document.getElementById("shopTodoTimePicker");
    const tLbl = document.getElementById("todoTimeChipLabel");
    if (tPick) tPick.value = parsed.detectedTime;
    if (tLbl) tLbl.textContent = `⏰ ${formatShortTime12h(parsed.detectedTime)}`;
  }
  if (isFinal && parsed.text) {
    playAddChime();
  }
}

export function voiceFillTodoInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speak("Voice input is not supported on this browser.");
    return;
  }

  if (todoVoiceActive) {
    tapHaptic();
    playUiTick();
    stopTodoVoiceInput(true);
    return;
  }

  stopDirectVoiceBilling();
  stopActiveVoiceSearch();
  stopCalcVoice(false);

  tapHaptic();
  playUiTick();

  const inp = document.getElementById("shopTodoTextInput");
  const btn = document.getElementById("shopTodoVoiceBtn");
  todoVoiceOrigPlaceholder = inp ? inp.placeholder : "Write or speak a task (e.g. Call Sharma at 5 PM)...";
  if (inp) {
    inp.value = "";
    onShopTodoTextChange();
    inp.placeholder = "Listening... speak task or reminder";
  }
  if (btn) btn.classList.add("voice-active", "is-listening");

  todoVoiceActive = true;
  todoVoiceCommitted = [];
  todoVoiceFinal = "";
  todoVoiceInterim = "";

  const resetTodoSilence = (ms) => {
    clearTimeout(todoVoiceSilenceTimer);
    todoVoiceSilenceTimer = setTimeout(() => {
      if (todoVoiceActive) stopTodoVoiceInput(true);
    }, ms);
  };

  resetTodoSilence(7000);
  clearTimeout(todoVoiceMaxTimer);
  todoVoiceMaxTimer = setTimeout(() => {
    if (todoVoiceActive) stopTodoVoiceInput(true);
  }, 40000);

  const launchTodoRecognizer = () => {
    if (!todoVoiceActive) return;
    todoVoiceFinal = "";
    todoVoiceInterim = "";

    try {
      const rec = new SR();
      activeTodoVoiceRec = rec;
      rec.lang = "en-IN";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (ev) => {
        if (!todoVoiceActive) return;
        const finals = [];
        const interims = [];
        for (let i = 0; i < ev.results.length; i++) {
          const txt = (ev.results[i][0]?.transcript || "").trim();
          if (!txt) continue;
          if (ev.results[i].isFinal) finals.push(txt);
          else interims.push(txt);
        }
        todoVoiceFinal = mergeSpeechSegments(finals);
        todoVoiceInterim = mergeSpeechSegments(interims);

        const combined = mergeSpeechSegments([...todoVoiceCommitted, todoVoiceFinal, todoVoiceInterim]);
        if (!combined) return;

        resetTodoSilence(3400);
        const stopReq = PROD_VOICE_STOP_RE.test(combined);
        const clean = stopReq ? combined.replace(PROD_VOICE_STOP_RE, "").trim() : combined;
        applyTodoLiveTranscript(clean, false);

        if (stopReq) {
          todoVoiceCommitted = [clean];
          todoVoiceFinal = "";
          todoVoiceInterim = "";
          stopTodoVoiceInput(true);
        }
      };

      rec.onerror = (ev) => {
        if (!todoVoiceActive) return;
        const err = ev && ev.error ? ev.error : "";
        if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
          stopTodoVoiceInput(false);
          speak("Please allow microphone permission.");
        }
      };

      rec.onend = () => {
        if (!todoVoiceActive) return;
        const piece = mergeSpeechSegments([todoVoiceFinal, todoVoiceInterim]);
        if (piece) {
          const last = todoVoiceCommitted[todoVoiceCommitted.length - 1] || "";
          if (piece.toLowerCase() !== last.toLowerCase()) todoVoiceCommitted.push(piece);
        }
        todoVoiceFinal = "";
        todoVoiceInterim = "";
        clearTimeout(todoVoiceRestartTimer);
        todoVoiceRestartTimer = setTimeout(() => {
          if (todoVoiceActive) launchTodoRecognizer();
        }, 130);
      };

      rec.start();
    } catch (e) {
      stopTodoVoiceInput(true);
    }
  };

  launchTodoRecognizer();
}

export function saveNewShopTodo() {
  if (todoVoiceActive) stopTodoVoiceInput(false);
  const inp = document.getElementById("shopTodoTextInput");
  const raw = (inp?.value || "").trim();
  if (!raw) {
    playUndoTone();
    if (inp) inp.focus();
    return;
  }
  const parsed = parseSmartTodoVoiceText(raw);
  const timeVal = document.getElementById("shopTodoTimePicker")?.value || parsed.detectedTime || "";
  let dateVal = getTodayKey();
  if (shopTodoDateMode === "TOMORROW" || (!timeVal && shopTodoDateMode === "TODAY" && parsed.detectedDate === "TOMORROW")) {
    dateVal = getTomorrowKey();
  } else if (shopTodoDateMode === "CUSTOM" && shopTodoCustomDate) {
    dateVal = shopTodoCustomDate;
  }

  const shop = getShop();
  if (!Array.isArray(shop.todos)) shop.todos = [];
  shop.todos.unshift({
    id: "td_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
    text: parsed.text,
    date: dateVal,
    time: timeVal,
    done: false,
    reminded: false,
    createdAt: Date.now()
  });

  if (inp) {
    inp.value = "";
    inp.style.height = "";
  }
  onShopTodoTextChange();
  shopTodoDateMode = "TODAY";
  shopTodoCustomDate = "";
  const dateBtn = document.getElementById("todoDatePresetBtn");
  const datePicker = document.getElementById("shopTodoDatePicker");
  if (dateBtn) dateBtn.textContent = "📅 Today";
  if (datePicker) datePicker.value = "";
  const timePicker = document.getElementById("shopTodoTimePicker");
  const timeLbl = document.getElementById("todoTimeChipLabel");
  if (timePicker) timePicker.value = "";
  if (timeLbl) timeLbl.textContent = "⏰ Time";

  saveState();
  renderShopDashboardWidgets();
  playAddChime();
  tapHaptic();
}

export function toggleShopTodoDone(todoId) {
  const shop = getShop();
  const item = (shop.todos || []).find(t => t.id === todoId);
  if (!item) return;
  item.done = !item.done;
  tapHaptic();
  playUiTick();
  saveState();
  renderShopDashboardWidgets();
}

let lastDeletedShopTodo = null;
let todoUndoTimer = null;

export function showTodoUndoToast(todoText = "") {
  const bar = document.getElementById("todoUndoBar");
  const txt = document.getElementById("todoUndoText");
  if (!bar) return;
  const preview = String(todoText || "").trim();
  const shortLabel = preview.length > 28 ? preview.slice(0, 28) + "…" : preview;
  if (txt) txt.innerText = shortLabel ? `Deleted: "${shortLabel}"` : "Task deleted";
  bar.classList.add("show");
  clearTimeout(todoUndoTimer);
  todoUndoTimer = setTimeout(() => {
    bar.classList.remove("show");
    lastDeletedShopTodo = null;
  }, 4000);
}

export function undoDeleteShopTodo() {
  if (!lastDeletedShopTodo || !lastDeletedShopTodo.item) return;
  const shop = getShop();
  if (!Array.isArray(shop.todos)) shop.todos = [];
  const insertAt = Math.max(0, Math.min(lastDeletedShopTodo.index, shop.todos.length));
  shop.todos.splice(insertAt, 0, lastDeletedShopTodo.item);
  lastDeletedShopTodo = null;
  clearTimeout(todoUndoTimer);
  const bar = document.getElementById("todoUndoBar");
  if (bar) bar.classList.remove("show");
  tapHaptic();
  playAddChime();
  saveState();
  renderShopDashboardWidgets();
}

export function deleteShopTodo(todoId) {
  const shop = getShop();
  const list = Array.isArray(shop.todos) ? shop.todos : [];
  const idx = list.findIndex(item => item.id === todoId);
  if (idx === -1) return;
  const [removed] = list.splice(idx, 1);
  shop.todos = list;
  lastDeletedShopTodo = { item: removed, index: idx };
  tapHaptic();
  playUndoTone();
  saveState();
  renderShopDashboardWidgets();
  showTodoUndoToast(removed ? removed.text : "");
}

export function toggleHideCompletedTodos() {
  tapHaptic();
  playUiTick();
  hideCompletedShopTodos = !hideCompletedShopTodos;
  const btn = document.getElementById("shopTodoHideDoneBtn");
  if (btn) btn.classList.toggle("is-active", hideCompletedShopTodos);
  renderShopDashboardWidgets();
}

function buildSalesSparklineSvg(daysArr) {
  const vals = daysArr.map(d => Math.max(0, Number(d.amt) || 0));
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = Math.max(1, maxV - minV);
  const w = 240;
  const h = 42;
  const padX = 5;
  const padY = 6;

  const pts = vals.map((v, idx) => {
    const x = padX + (idx / Math.max(1, vals.length - 1)) * (w - padX * 2);
    const norm = maxV === 0 ? 0.18 : (v - minV) / span;
    const y = (h - padY) - norm * (h - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaD = `${lineD} L${pts[pts.length - 1].x},${h} L${pts[0].x},${h} Z`;
  const last = pts[pts.length - 1];

  return `
    <defs>
      <linearGradient id="v70SparkFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0.0"/>
      </linearGradient>
    </defs>
    <path d="${areaD}" fill="url(#v70SparkFill)"/>
    <path d="${lineD}" fill="none" stroke="#2dd4bf" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${last.x}" cy="${last.y}" r="3.5" fill="#5eead4"/>
    <circle cx="${last.x}" cy="${last.y}" r="7.2" fill="#2dd4bf" fill-opacity="0.26"/>
  `;
}

export function renderShopDashboardWidgets() {
  const shop = getShop();
  switchShopSubTab(S.shopSubTab || "PULSE", true);
  if (S.isStaffMode) return;

  const todayStr = getTodayKey();
  const tomorrowStr = getTomorrowKey();

  // 1. Hero Sales, Profit & Staff Pill
  const salesVal = Math.round(shop.salesToday || 0);
  const profitVal = Math.round(shop.profitToday || 0);
  const salesEl = document.getElementById("bentoSalesTodayVal");
  if (salesEl) salesEl.textContent = `₹ ${salesVal.toLocaleString("en-IN")}`;

  const billsBadgeEl = document.getElementById("bentoBillsCountBadge");
  const todayBillsCount = Array.isArray(shop.billsToday) ? shop.billsToday.length : 0;
  if (billsBadgeEl) billsBadgeEl.textContent = `${todayBillsCount}`;

  const activeDevices = Array.isArray(shop.activeStaffDevices) ? shop.activeStaffDevices : [];
  const maxStaff = Math.max(1, Number(shop.maxStaffAllowed) || 1);
  const staffHeroPill = document.getElementById("bentoStaffHeroPill");
  const staffCountValEl = document.getElementById("bentoStaffCountVal");
  if (staffCountValEl) staffCountValEl.textContent = `${activeDevices.length}/${maxStaff}`;
  if (staffHeroPill) {
    staffHeroPill.classList.toggle("is-live", activeDevices.length > 0);
  }

  const eyeEl = document.getElementById("bentoProfitEyeIcon");
  if (eyeEl) eyeEl.innerHTML = S.appState.hideProfit ? MINI_EYE_OPEN_SVG : MINI_EYE_OFF_SVG;

  const profEl = document.getElementById("bentoProfitTodayVal");
  if (profEl) {
    profEl.textContent = S.appState.hideProfit ? "₹ ****" : `₹ ${profitVal.toLocaleString("en-IN")}`;
  }
  const marginEl = document.getElementById("bentoMarginPill");
  if (marginEl) {
    if (!S.appState.hideProfit && salesVal > 0 && profitVal > 0) {
      marginEl.style.display = "inline-block";
      marginEl.textContent = `${Math.round((profitVal / salesVal) * 100)}% margin`;
    } else {
      marginEl.style.display = "none";
    }
  }

  const cashEl = document.getElementById("bentoCashTodayVal");
  if (cashEl) cashEl.textContent = `₹ ${Math.round(shop.cashToday || 0).toLocaleString("en-IN")}`;
  const onlineEl = document.getElementById("bentoOnlineTodayVal");
  if (onlineEl) onlineEl.textContent = `₹ ${Math.round(shop.onlineToday || 0).toLocaleString("en-IN")}`;
  const udhaarEl = document.getElementById("bentoUdhaarTodayVal");
  if (udhaarEl) udhaarEl.textContent = `₹ ${Math.round(shop.udhaarToday || 0).toLocaleString("en-IN")}`;

  const sparkSvg = document.getElementById("bentoSalesSparklineSvg");
  if (sparkSvg) {
    const hist6 = (Array.isArray(shop.dailyHistory) && shop.dailyHistory.length > 0)
      ? shop.dailyHistory.slice(0, 6).reverse().map(d => ({ amt: Math.round(d.sales || 0) }))
      : (shop.sevenDaySales || []).slice(-6).map(d => ({ amt: Math.round(d.amt || 0) }));
    while (hist6.length < 6) hist6.unshift({ amt: 0 });
    const sparkDays = [...hist6, { amt: salesVal }];
    sparkSvg.innerHTML = buildSalesSparklineSvg(sparkDays);
  }

  // 2. 3-Column Bento Grid: Cash Box | Stock Value | Market Due
  const gallaInfo = computeExpectedGallaCash(shop);
  const gallaEl = document.getElementById("bentoGallaVal");
  if (gallaEl) {
    const exp = gallaInfo.expected;
    gallaEl.textContent = (exp < 0 ? "−₹" : "₹") + Math.abs(exp).toLocaleString("en-IN");
  }
  const expBadgeEl = document.getElementById("bentoExpBadge");
  if (expBadgeEl) {
    expBadgeEl.textContent = gallaInfo.expenses > 0 ? `−₹${Math.round(gallaInfo.expenses)} exp` : "Drawer";
    expBadgeEl.classList.toggle("is-warn", gallaInfo.expenses > 0);
  }

  const sv = computeStoreStockValuation(shop);
  const stockValEl = document.getElementById("bentoStockVal");
  if (stockValEl) stockValEl.textContent = `₹${sv.sellValue.toLocaleString("en-IN")}`;
  const lowCount = sv.lowCount + sv.outCount;
  const lowBadgeEl = document.getElementById("bentoLowStockBadge");
  if (lowBadgeEl) {
    lowBadgeEl.textContent = lowCount > 0 ? `${lowCount} Low` : `${sv.skuCount} items`;
    lowBadgeEl.classList.toggle("is-warn", lowCount > 0);
  }

  const customers = Array.isArray(shop.customers) ? shop.customers : [];
  let totalDue = 0;
  let dueCustCount = 0;
  const udhaarDueRows = [];
  customers.forEach(c => {
    const bal = Number(c.balance) || 0;
    if (bal > 0) {
      totalDue += bal;
      dueCustCount++;
      udhaarDueRows.push(c);
    }
  });
  const dueValEl = document.getElementById("bentoDueTotalVal");
  if (dueValEl) dueValEl.textContent = `₹${Math.round(totalDue).toLocaleString("en-IN")}`;
  const dueBadgeEl = document.getElementById("bentoDueCustBadge");
  if (dueBadgeEl) {
    dueBadgeEl.textContent = `${dueCustCount} due`;
    dueBadgeEl.classList.toggle("is-warn", dueCustCount > 0);
  }

  // Card 4: Today's Bills + vs Kal Summary (from My Sales dailyHistory)
  const billsTileValEl = document.getElementById("bentoBillsTileVal");
  if (billsTileValEl) {
    billsTileValEl.textContent = `${todayBillsCount} ${todayBillsCount === 1 ? "Bill" : "Bills"}`;
  }
  const vsKalEl = document.getElementById("bentoVsKalBadge");
  if (vsKalEl) {
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yKey = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, "0")}-${String(yDate.getDate()).padStart(2, "0")}`;
    const histArr = Array.isArray(shop.dailyHistory) ? shop.dailyHistory : [];
    const yEntry = histArr.find(d => d && d.date === yKey) || histArr[0] || null;
    const ySales = yEntry ? Math.round(Number(yEntry.sales) || 0) : 0;
    vsKalEl.classList.remove("is-warn", "is-up");
    if (ySales > 0) {
      const pct = Math.round(((salesVal - ySales) / ySales) * 100);
      if (pct > 0) {
        vsKalEl.textContent = `+${pct}% vs Kal`;
        vsKalEl.classList.add("is-up");
      } else if (pct < 0) {
        vsKalEl.textContent = `${pct}% vs Kal`;
        vsKalEl.classList.add("is-warn");
      } else {
        vsKalEl.textContent = `Same vs Kal`;
      }
    } else if (salesVal > 0) {
      vsKalEl.textContent = `Kal ₹0 • Up`;
      vsKalEl.classList.add("is-up");
    } else {
      vsKalEl.textContent = `vs Kal: ₹0`;
    }
  }

  // Sort Udhaar due entries: earliest vaadaDate first, then highest balance
  udhaarDueRows.sort((a, b) => {
    const da = a.vaadaDate || "9999-12-31";
    const db = b.vaadaDate || "9999-12-31";
    if (da !== db) return da.localeCompare(db);
    return (Number(b.balance) || 0) - (Number(a.balance) || 0);
  });

  // 2B. Today's Expenses Card inside My Shop Data Tab (Show top 5 newest + View All when > 5)
  const shopExpList = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  const shopExpTot = getTodayExpensesTotal(shop);
  const shopExpBadge = document.getElementById("shopKharchaTotalBadge");
  if (shopExpBadge) {
    shopExpBadge.textContent = shopExpList.length === 0
      ? `₹ 0 • ${t("empty_no_exp", "No expenses yet")}`
      : `₹ ${shopExpTot.toLocaleString("en-IN")} • ${shopExpList.length} ${shopExpList.length === 1 ? "entry" : "entries"}`;
  }
  const shopExpAddBtn = document.getElementById("shopAddExpBtn");
  if (shopExpAddBtn) shopExpAddBtn.style.display = S.isStaffMode ? "none" : "inline-flex";
  const shopExpViewAllBtn = document.getElementById("shopExpViewAllBtn");
  if (shopExpViewAllBtn) {
    shopExpViewAllBtn.style.display = shopExpList.length > 5 ? "inline-flex" : "none";
  }

  const buildExpenseRowsHtml = (arr) => arr.map(e => `
    <div class="kharcha-row v80-exp-row">
      <div class="kharcha-row-left">
        <span class="kharcha-cat-pill">${escapeHtml(e.category)}</span>
        <span class="kharcha-note-txt">${escapeHtml(e.note || e.time || "")}</span>
      </div>
      <div class="kharcha-row-right">
        <span class="kharcha-row-amt">−₹${e.amount}</span>
        ${S.isStaffMode ? "" : `<button type="button" class="kharcha-del-x" onclick="deleteExpenseEntry('${escapeHtml(e.id)}')" aria-label="Delete">✕</button>`}
      </div>
    </div>
  `).join("");

  const shopExpListEl = document.getElementById("shopExpensesList");
  if (shopExpListEl) {
    if (!shopExpList.length) {
      shopExpListEl.style.display = "none";
      shopExpListEl.innerHTML = "";
    } else {
      shopExpListEl.style.display = "flex";
      shopExpListEl.innerHTML = buildExpenseRowsHtml(shopExpList.slice(0, 5));
    }
  }

  // Keep View All Expenses modal live-synced if open
  const expMod = document.getElementById("shopAllExpensesModal");
  if (expMod && expMod.classList.contains("open")) {
    const expModList = document.getElementById("shopAllExpensesList");
    const expModSub = document.getElementById("shopAllExpModalSub");
    if (expModSub) expModSub.textContent = `₹ ${shopExpTot.toLocaleString("en-IN")} • ${shopExpList.length} ${shopExpList.length === 1 ? "entry" : "entries"}`;
    if (expModList) {
      expModList.innerHTML = shopExpList.length ? buildExpenseRowsHtml(shopExpList) : `<div class="v70-todo-empty">No expenses today.</div>`;
    }
  }

  // 3. Always-Open Tasks, Reminders & Customer Udhaar Due Checklist (Top 5 newest + View All when > 5)
  const dtEl = document.getElementById("shopTodoDateTimeLabel");
  if (dtEl) {
    const now = new Date();
    const dayFmt = now.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    const timeFmt = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    dtEl.textContent = `${dayFmt} • ${timeFmt}`;
  }

  const allTodos = Array.isArray(shop.todos) ? shop.todos : [];
  const pendingCount = allTodos.filter(t => !t.done).length + udhaarDueRows.length;
  const totalTodoEntries = allTodos.length + udhaarDueRows.length;
  const dueBadge = document.getElementById("shopTodoDueBadge");
  if (dueBadge) {
    dueBadge.style.display = pendingCount > 0 ? "inline-flex" : "none";
    dueBadge.textContent = `${pendingCount} due`;
  }
  const todoViewAllBtn = document.getElementById("shopTodoViewAllBtn");
  if (todoViewAllBtn) {
    todoViewAllBtn.style.display = totalTodoEntries > 5 ? "inline-flex" : "none";
  }

  const WA_ICON = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.96 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.65-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.96.3.15.5.22.57.35.08.13.08.73-.16 1.41z"/></svg>`;

  const renderTaskRow = (item) => {
    const dateTag = item.date === tomorrowStr
      ? "Tomorrow"
      : (item.date && item.date !== todayStr ? formatDateDDMMYYYY(item.date).slice(0, 5) : "");
    const timeTag = item.time ? formatShortTime12h(item.time) : "";
    const metaStr = [dateTag, timeTag].filter(Boolean).join(" • ");
    return `
      <div class="v70-todo-row${item.done ? " is-done" : ""}">
        <button type="button" class="v70-todo-check" onclick="toggleShopTodoDone('${escapeHtml(item.id)}')" aria-label="Toggle Done">
          ${item.done ? `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ""}
        </button>
        <div class="v70-todo-text-wrap" onclick="toggleShopTodoDone('${escapeHtml(item.id)}')">
          <span class="v70-todo-text">${escapeHtml(item.text)}</span>
          ${metaStr ? `<span class="v70-todo-time-tag">⏰ ${escapeHtml(metaStr)}</span>` : ""}
        </div>
        <button type="button" class="v70-todo-del" onclick="deleteShopTodo('${escapeHtml(item.id)}')" title="Remove" aria-label="Remove">✕</button>
      </div>
    `;
  };

  const renderUdhaarRow = (c) => {
    const safeId = escapeHtml(c.id);
    const hasPhone = c.phone && c.phone.length >= 10 && c.phone !== "9999999999";
    const phoneTxt = hasPhone ? escapeHtml(c.phone) : "No mobile";
    const isOverdue = !!(c.vaadaDate && c.vaadaDate < todayStr);
    const isTodayDue = c.vaadaDate === todayStr;
    const dateLbl = isOverdue
      ? `Overdue (${formatDateDDMMYYYY(c.vaadaDate).slice(0, 5)})`
      : (isTodayDue ? "Due Today" : (c.vaadaDate ? `Due ${formatDateDDMMYYYY(c.vaadaDate).slice(0, 5)}` : "Credit Due"));
    return `
      <div class="v70-todo-row is-udhaar${(isOverdue || isTodayDue) ? " is-urgent" : ""}" onclick="closeModal('shopAllTodosModal'); openCustomerMemoryModal('${safeId}')">
        <span class="v70-udhaar-tag">UDHAAR</span>
        <div class="v70-udhaar-info">
          <div class="v70-udhaar-top">
            <strong class="v70-todo-text">${escapeHtml(c.name)}</strong>
            <span class="v70-udhaar-amt">₹${Math.round(c.balance).toLocaleString("en-IN")}</span>
          </div>
          <div class="v70-udhaar-sub">
            <span>📞 ${phoneTxt}</span>
            <span>•</span>
            <span class="v70-udhaar-date">${escapeHtml(dateLbl)}</span>
          </div>
        </div>
        <button type="button" class="v70-udhaar-wa-btn" onclick="event.stopPropagation(); sendWhatsAppReminder('${safeId}');" title="Send WhatsApp Reminder" aria-label="Send WhatsApp Reminder">${WA_ICON}</button>
      </div>
    `;
  };

  // Newest added tasks appear at the very top, followed by Udhaar dues — inline list capped strictly at 5 rows!
  const combinedInlineRows = [
    ...allTodos.map(item => ({ kind: "TASK", data: item })),
    ...udhaarDueRows.map(c => ({ kind: "UDHAAR", data: c }))
  ];

  const listEl = document.getElementById("shopTodoList");
  if (listEl) {
    if (!combinedInlineRows.length) {
      listEl.innerHTML = `<div class="v70-todo-empty">No pending tasks or Udhaar dues — type or speak above to add a reminder.</div>`;
    } else {
      listEl.innerHTML = combinedInlineRows.slice(0, 5).map(r => r.kind === "TASK" ? renderTaskRow(r.data) : renderUdhaarRow(r.data)).join("");
    }
  }

  // Keep View All Tasks modal live-synced if open
  const todoMod = document.getElementById("shopAllTodosModal");
  if (todoMod && todoMod.classList.contains("open")) {
    const todoModList = document.getElementById("shopAllTodosList");
    const todoModSub = document.getElementById("shopAllTodoModalSub");
    if (todoModSub) todoModSub.textContent = `${totalTodoEntries} ${totalTodoEntries === 1 ? "item" : "items"}`;
    if (todoModList) {
      todoModList.innerHTML = combinedInlineRows.length
        ? combinedInlineRows.map(r => r.kind === "TASK" ? renderTaskRow(r.data) : renderUdhaarRow(r.data)).join("")
        : `<div class="v70-todo-empty">No pending tasks or Udhaar dues.</div>`;
    }
  }
}

export function openShopExpensesModal() {
  tapHaptic();
  playUiTick();
  openModal("shopAllExpensesModal");
  renderShopDashboardWidgets();
}

export function openShopTodosModal() {
  tapHaptic();
  playUiTick();
  openModal("shopAllTodosModal");
  renderShopDashboardWidgets();
}


/* ==================== v83 BARCODE STUDIO (SET / GENERATE / SINGLE & MULTI LABEL PRINT + PNG SHEET) ==================== */
const BC_STUDIO_SIZES = {
  SMALL_38x25: { label: "Small (38×25mm)", dimText: "38 × 25 mm (Thermal)", wMm: 38, hMm: 25, cols: 1, mode: "THERMAL", barH: 26, barW: 1.3, fontPx: 8.5 },
  MED_50x25:   { label: "Medium (50×25mm)", dimText: "50 × 25 mm (Thermal)", wMm: 50, hMm: 25, cols: 1, mode: "THERMAL", barH: 30, barW: 1.5, fontPx: 9.5 },
  LARGE_64x34: { label: "Large (64×34mm)", dimText: "64 × 34 mm (Thermal)", wMm: 64, hMm: 34, cols: 1, mode: "THERMAL", barH: 40, barW: 1.8, fontPx: 11 },
  A4_24:       { label: "A4 Sheet (24/page)", dimText: "A4 • 3 × 8 Grid (63.5×33.9mm)", wMm: 63.5, hMm: 33.9, cols: 3, mode: "A4", barH: 36, barW: 1.6, fontPx: 10 },
  A4_40:       { label: "A4 Mini (40/page)", dimText: "A4 • 4 × 10 Grid (48×25mm)", wMm: 48, hMm: 25, cols: 4, mode: "A4", barH: 26, barW: 1.35, fontPx: 8.5 }
};

let bcStudioSelectedSize = "MED_50x25";
let bcStudioQtyMap = {}; // prodId -> copy count (0 = unselected)

function generateUniqueShopBarcodeCode() {
  const existing = new Set((getShop().products || []).map(p => String(p.barcode || "").trim()).filter(Boolean));
  for (let i = 0; i < 40; i++) {
    const base12 = "890" + String(Math.floor(100000000 + Math.random() * 900000000));
    // Compute valid EAN-13 check digit so every barcode scanner reads it cleanly on Frame 1!
    let sum = 0;
    for (let k = 0; k < 12; k++) {
      sum += Number(base12[k]) * (k % 2 === 0 ? 1 : 3);
    }
    const chk = (10 - (sum % 10)) % 10;
    const candidate = base12 + String(chk);
    if (!existing.has(candidate)) return candidate;
  }
  return "890" + String(Date.now()).slice(-10);
}

function getBarcodeStudioOptions() {
  return {
    shopName: document.getElementById("bcOptShopName")?.checked !== false,
    prodName: document.getElementById("bcOptProdName")?.checked !== false,
    price: document.getElementById("bcOptPrice")?.checked !== false,
    showCode: document.getElementById("bcOptCode")?.checked !== false
  };
}

function buildFallbackBarcodeSvgMarkup(codeStr, barH = 34) {
  // Deterministic crisp SVG bar pattern fallback if JsBarcode CDN hasn't loaded offline yet
  const str = String(codeStr || "8900000000000");
  let bars = "";
  let x = 8;
  const drawBar = (w, black) => {
    if (black) bars += `<rect x="${x}" y="2" width="${w}" height="${barH}" fill="#000"/>`;
    x += w;
  };
  drawBar(2, true); drawBar(1, false); drawBar(2, true); drawBar(2, false);
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    drawBar(1 + (ch % 3), true);
    drawBar(1 + ((ch >> 2) % 2), false);
    drawBar(1 + ((ch >> 3) % 2), true);
    drawBar(1 + ((ch >> 4) % 2), false);
  }
  drawBar(2, true); drawBar(1, false); drawBar(2, true);
  const totalW = x + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${barH + 4}" width="100%" height="${barH}">${bars}</svg>`;
}

function renderBarcodeToSvgString(codeStr, sizeCfg) {
  const cleanCode = String(codeStr || "").trim();
  if (!cleanCode) return "";
  if (typeof JsBarcode !== "undefined") {
    try {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      JsBarcode(svg, cleanCode, {
        format: "CODE128",
        width: sizeCfg.barW || 1.5,
        height: sizeCfg.barH || 30,
        displayValue: false,
        margin: 2,
        background: "#ffffff",
        lineColor: "#000000"
      });
      svg.style.maxWidth = "100%";
      svg.style.height = "auto";
      svg.style.display = "block";
      return svg.outerHTML;
    } catch (e) {}
  }
  return buildFallbackBarcodeSvgMarkup(cleanCode, sizeCfg.barH || 30);
}

export async function openBarcodeStudioModal(preselectProdId = null) {
  tapHaptic();
  playUiTick();
  const prods = getShop().products || [];
  bcStudioQtyMap = {};
  if (preselectProdId) {
    bcStudioQtyMap[preselectProdId] = 2;
  } else if (prods.length > 0) {
    // Pre-select first product (preferring one with an existing barcode) with 2 copies so preview is instant
    const firstWithBc = prods.find(p => p.barcode) || prods[0];
    if (firstWithBc) bcStudioQtyMap[firstWithBc.id] = 2;
  }
  const searchEl = document.getElementById("bcStudioSearchInput");
  if (searchEl) searchEl.value = "";
  openModal("barcodeStudioModal");
  setBarcodeStudioSize(bcStudioSelectedSize, true);
  renderBarcodeStudioProductList();
  await ensureBarcodeGeneratorLoaded();
  renderBarcodeStudioPreview();
}

export function setBarcodeStudioSize(sizeKey, silent = false) {
  if (!BC_STUDIO_SIZES[sizeKey]) sizeKey = "MED_50x25";
  bcStudioSelectedSize = sizeKey;
  if (!silent) {
    tapHaptic();
    playUiTick();
  }
  document.querySelectorAll(".v83-bc-size-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-bc-size") === sizeKey);
  });
  const hint = document.getElementById("bcSizeDimHint");
  if (hint) hint.textContent = BC_STUDIO_SIZES[sizeKey].dimText;
  renderBarcodeStudioPreview();
}

export function toggleBarcodeStudioProduct(prodId) {
  tapHaptic();
  playUiTick();
  const cur = Number(bcStudioQtyMap[prodId]) || 0;
  if (cur > 0) delete bcStudioQtyMap[prodId];
  else bcStudioQtyMap[prodId] = 1;
  renderBarcodeStudioProductList();
  renderBarcodeStudioPreview();
}

export function changeBarcodeStudioQty(prodId, delta) {
  tapHaptic();
  playUiTick();
  const cur = Number(bcStudioQtyMap[prodId]) || 0;
  const next = Math.max(0, Math.min(200, cur + delta));
  if (next <= 0) delete bcStudioQtyMap[prodId];
  else bcStudioQtyMap[prodId] = next;
  renderBarcodeStudioProductList();
  renderBarcodeStudioPreview();
}

export function setBarcodeStudioQtyInput(prodId, rawVal) {
  const n = Math.max(0, Math.min(200, parseInt(rawVal, 10) || 0));
  if (n <= 0) delete bcStudioQtyMap[prodId];
  else bcStudioQtyMap[prodId] = n;
  updateBarcodeStudioFooterTotals();
  renderBarcodeStudioPreview();
}

export function selectAllBarcodeStudioProducts(selectAll = true) {
  tapHaptic();
  playUiTick();
  const prods = getShop().products || [];
  if (!selectAll) {
    bcStudioQtyMap = {};
  } else {
    prods.forEach(p => {
      if (!bcStudioQtyMap[p.id]) bcStudioQtyMap[p.id] = 1;
    });
  }
  renderBarcodeStudioProductList();
  renderBarcodeStudioPreview();
}

export function autoAssignBarcodeForProduct(prodId) {
  const shop = getShop();
  const p = (shop.products || []).find(x => x.id === prodId);
  if (!p) return;
  tapHaptic();
  playAddChime();
  p.barcode = generateUniqueShopBarcodeCode();
  markProductCloudDirty(p.id);
  if (!bcStudioQtyMap[p.id]) bcStudioQtyMap[p.id] = 1;
  saveState();
  renderMyShopCatalog();
  renderBarcodeStudioProductList();
  renderBarcodeStudioPreview();
}

export function autoAssignMissingBarcodesSelected() {
  const shop = getShop();
  const prods = shop.products || [];
  let updated = 0;
  const selectedIds = Object.keys(bcStudioQtyMap).filter(id => (bcStudioQtyMap[id] || 0) > 0);
  const targets = selectedIds.length ? prods.filter(p => selectedIds.includes(p.id)) : prods;
  targets.forEach(p => {
    if (!String(p.barcode || "").trim()) {
      p.barcode = generateUniqueShopBarcodeCode();
      markProductCloudDirty(p.id);
      updated++;
    }
  });
  if (updated > 0) {
    saveState();
    renderMyShopCatalog();
    renderBarcodeStudioProductList();
    renderBarcodeStudioPreview();
    playAddChime();
    speak(`${updated} products ke barcode generate ho gaye.`);
  } else {
    playUiTick();
  }
}

export function editBarcodeInlineInStudio(prodId, rawVal) {
  const shop = getShop();
  const p = (shop.products || []).find(x => x.id === prodId);
  if (!p) return;
  const clean = String(rawVal || "").replace(/[\r\n\t\s]/g, "").trim();
  p.barcode = clean;
  markProductCloudDirty(p.id);
  saveState();
  renderBarcodeStudioPreview();
}

function getSelectedBarcodeStudioItems() {
  const prods = getShop().products || [];
  const list = [];
  prods.forEach(p => {
    const qty = Number(bcStudioQtyMap[p.id]) || 0;
    if (qty > 0) list.push({ prod: p, qty });
  });
  return list;
}

function updateBarcodeStudioFooterTotals() {
  const sel = getSelectedBarcodeStudioItems();
  const totalLabels = sel.reduce((s, x) => s + x.qty, 0);
  const sub = document.getElementById("bcStudioSubSummary");
  if (sub) {
    sub.textContent = sel.length
      ? `${sel.length} ${sel.length === 1 ? "product" : "products"} • ${totalLabels} total ${totalLabels === 1 ? "label" : "labels"}`
      : "Select 1 or more products below";
  }
  const btn = document.getElementById("bcStudioPrintBtn");
  if (btn) btn.textContent = `Print Labels (${totalLabels})`;
}

export function renderBarcodeStudioProductList() {
  const listEl = document.getElementById("bcStudioProductList");
  if (!listEl) return;
  const prods = getShop().products || [];
  const q = String(document.getElementById("bcStudioSearchInput")?.value || "").trim().toLowerCase();
  const filtered = q
    ? prods.filter(p => (p.name || "").toLowerCase().includes(q) || String(p.barcode || "").toLowerCase().includes(q))
    : prods;

  updateBarcodeStudioFooterTotals();

  if (!filtered.length) {
    listEl.innerHTML = `<div class="v70-todo-empty">No products found. Add products first to print barcodes.</div>`;
    return;
  }

  listEl.innerHTML = filtered.slice(0, 80).map(p => {
    const qty = Number(bcStudioQtyMap[p.id]) || 0;
    const isSel = qty > 0;
    const safeId = escapeHtml(p.id);
    const hasBc = !!String(p.barcode || "").trim();
    return `
      <div class="v83-bc-prod-row${isSel ? " is-selected" : ""}">
        <button type="button" class="v83-bc-check" onclick="toggleBarcodeStudioProduct('${safeId}')" aria-label="Select ${escapeHtml(p.name)}">
          ${isSel ? `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ""}
        </button>
        <div class="v83-bc-prod-info">
          <div class="v83-bc-prod-top">
            <strong>${escapeHtml(p.name)}</strong>
            <span class="v83-bc-prod-price">₹${p.sell}</span>
          </div>
          <div class="v83-bc-code-line">
            <input type="text" class="v83-bc-inline-inp" value="${escapeHtml(p.barcode || "")}" placeholder="No barcode" onchange="editBarcodeInlineInStudio('${safeId}', this.value)" />
            ${hasBc ? "" : `<button type="button" class="v83-bc-gen-link" onclick="autoAssignBarcodeForProduct('${safeId}')">Gen</button>`}
          </div>
        </div>
        <div class="v83-bc-qty-ctrl">
          <button type="button" onclick="changeBarcodeStudioQty('${safeId}', -1)">−</button>
          <input type="number" min="0" max="200" inputmode="numeric" value="${qty}" onchange="setBarcodeStudioQtyInput('${safeId}', this.value)" aria-label="Copies" />
          <button type="button" onclick="changeBarcodeStudioQty('${safeId}', 1)">+</button>
        </div>
      </div>
    `;
  }).join("");
}

export function renderBarcodeStudioPreview() {
  updateBarcodeStudioFooterTotals();
  const box = document.getElementById("bcLivePreviewCard");
  if (!box) return;
  const shop = getShop();
  const opts = getBarcodeStudioOptions();
  const sizeCfg = BC_STUDIO_SIZES[bcStudioSelectedSize] || BC_STUDIO_SIZES.MED_50x25;
  const sel = getSelectedBarcodeStudioItems();
  const sampleProd = (sel[0] && sel[0].prod) || (shop.products || [])[0] || { name: "Sample Product", sell: 99, barcode: "8901234567893" };
  const sampleCode = String(sampleProd.barcode || "").trim() || "8901234567893";
  const svgHtml = renderBarcodeToSvgString(sampleCode, sizeCfg);

  box.className = "v83-bc-preview-sticker is-" + bcStudioSelectedSize.toLowerCase();
  box.innerHTML = `
    ${opts.shopName ? `<div class="v83-bc-lbl-shop">${escapeHtml((shop.name || "MY STORE").toUpperCase())}</div>` : ""}
    ${opts.prodName ? `<div class="v83-bc-lbl-name">${escapeHtml(sampleProd.name || "Product")}</div>` : ""}
    <div class="v83-bc-lbl-svg">${svgHtml}</div>
    <div class="v83-bc-lbl-foot">
      ${opts.showCode ? `<span class="v83-bc-lbl-code">${escapeHtml(sampleCode)}</span>` : ""}
      ${opts.price ? `<strong class="v83-bc-lbl-price">MRP ₹${sampleProd.sell}</strong>` : ""}
    </div>
  `;
}

export async function printBarcodeStudioLabels() {
  const sel = getSelectedBarcodeStudioItems();
  if (!sel.length) {
    playUndoTone();
    speak("Please select at least one product to print.");
    return;
  }
  await ensureBarcodeGeneratorLoaded();
  const shop = getShop();
  const opts = getBarcodeStudioOptions();
  const sizeCfg = BC_STUDIO_SIZES[bcStudioSelectedSize] || BC_STUDIO_SIZES.MED_50x25;

  // Auto-generate barcode for any selected product that is still missing a code so zero blank stickers print!
  let autoCount = 0;
  sel.forEach(({ prod }) => {
    if (!String(prod.barcode || "").trim()) {
      prod.barcode = generateUniqueShopBarcodeCode();
      markProductCloudDirty(prod.id);
      autoCount++;
    }
  });
  if (autoCount > 0) {
    saveState();
    renderMyShopCatalog();
    renderBarcodeStudioProductList();
  }

  const labelsHtml = [];
  sel.forEach(({ prod, qty }) => {
    const code = String(prod.barcode || "").trim();
    const svgHtml = renderBarcodeToSvgString(code, sizeCfg);
    const singleCard = `
      <div class="v83-print-sticker" style="width:${sizeCfg.wMm}mm; height:${sizeCfg.hMm}mm; font-size:${sizeCfg.fontPx}px;">
        ${opts.shopName ? `<div class="v83-ps-shop">${escapeHtml((shop.name || "").toUpperCase())}</div>` : ""}
        ${opts.prodName ? `<div class="v83-ps-name">${escapeHtml(prod.name)}</div>` : ""}
        <div class="v83-ps-svg">${svgHtml}</div>
        <div class="v83-ps-foot">
          ${opts.showCode ? `<span class="v83-ps-code">${escapeHtml(code)}</span>` : ""}
          ${opts.price ? `<strong class="v83-ps-price">₹${prod.sell}</strong>` : ""}
        </div>
      </div>
    `;
    for (let c = 0; c < qty; c++) labelsHtml.push(singleCard);
  });

  const bcArea = document.getElementById("barcodePrintArea");
  if (!bcArea) return;
  const gridClass = sizeCfg.mode === "A4" ? `v83-print-grid is-a4 cols-${sizeCfg.cols}` : "v83-print-grid is-thermal";
  bcArea.innerHTML = `<div class="${gridClass}">${labelsHtml.join("")}</div>`;

  // Inject temporary @page rule matching Thermal Roll vs A4 sheet
  let pageStyle = document.getElementById("v83DynamicPrintPageStyle");
  if (!pageStyle) {
    pageStyle = document.createElement("style");
    pageStyle.id = "v83DynamicPrintPageStyle";
    document.head.appendChild(pageStyle);
  }
  pageStyle.textContent = sizeCfg.mode === "A4"
    ? `@media print { @page { size: A4 portrait; margin: 8mm; } }`
    : `@media print { @page { size: ${sizeCfg.wMm}mm ${sizeCfg.hMm}mm; margin: 0; } }`;

  document.body.classList.add("printing-barcode");
  const cleanup = () => {
    document.body.classList.remove("printing-barcode");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  setTimeout(() => window.print(), 120);
}

export async function downloadBarcodeStudioPng() {
  const sel = getSelectedBarcodeStudioItems();
  if (!sel.length) {
    playUndoTone();
    speak("Please select at least one product first.");
    return;
  }
  await ensureBarcodeGeneratorLoaded();
  const shop = getShop();
  const opts = getBarcodeStudioOptions();
  const sizeCfg = BC_STUDIO_SIZES[bcStudioSelectedSize] || BC_STUDIO_SIZES.MED_50x25;

  let autoCount = 0;
  sel.forEach(({ prod }) => {
    if (!String(prod.barcode || "").trim()) {
      prod.barcode = generateUniqueShopBarcodeCode();
      markProductCloudDirty(prod.id);
      autoCount++;
    }
  });
  if (autoCount > 0) {
    saveState();
    renderMyShopCatalog();
    renderBarcodeStudioProductList();
  }

  const expanded = [];
  sel.forEach(({ prod, qty }) => {
    for (let i = 0; i < qty; i++) expanded.push(prod);
  });

  const pxPerMm = 6;
  const cellW = Math.round(sizeCfg.wMm * pxPerMm);
  const cellH = Math.round(sizeCfg.hMm * pxPerMm);
  const cols = sizeCfg.mode === "A4" ? sizeCfg.cols : Math.min(3, expanded.length);
  const rows = Math.ceil(expanded.length / cols);
  const gap = 14;
  const pad = 22;

  const sheet = document.createElement("canvas");
  sheet.width = pad * 2 + cols * cellW + (cols - 1) * gap;
  sheet.height = pad * 2 + rows * cellH + (rows - 1) * gap;
  const ctx = sheet.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const fontSans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontMono = '"Courier New", ui-monospace, monospace';

  expanded.forEach((prod, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = pad + c * (cellW + gap);
    const y = pad + r * (cellH + gap);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, cellW, cellH);

    let cy = y + 14;
    ctx.textAlign = "center";
    if (opts.shopName) {
      ctx.fillStyle = "#475569";
      ctx.font = `700 ${Math.max(10, Math.round(cellH * 0.085))}px ${fontSans}`;
      ctx.fillText(String(shop.name || "").toUpperCase().slice(0, 26), x + cellW / 2, cy);
      cy += Math.max(13, Math.round(cellH * 0.105));
    }
    if (opts.prodName) {
      ctx.fillStyle = "#0f172a";
      ctx.font = `800 ${Math.max(11, Math.round(cellH * 0.105))}px ${fontSans}`;
      ctx.fillText(String(prod.name || "").slice(0, 24), x + cellW / 2, cy);
      cy += Math.max(10, Math.round(cellH * 0.08));
    }

    const code = String(prod.barcode || "").trim();
    const bcH = Math.max(36, Math.round(cellH - (cy - y) - 28));
    if (typeof JsBarcode !== "undefined") {
      try {
        const tmp = document.createElement("canvas");
        JsBarcode(tmp, code, {
          format: "CODE128",
          width: 2,
          height: bcH,
          displayValue: false,
          margin: 2,
          background: "#ffffff",
          lineColor: "#000000"
        });
        const drawW = Math.min(cellW - 16, tmp.width);
        ctx.drawImage(tmp, x + (cellW - drawW) / 2, cy, drawW, bcH);
      } catch (e) {}
    }

    const fy = y + cellH - 10;
    ctx.fillStyle = "#0f172a";
    if (opts.showCode && opts.price) {
      ctx.textAlign = "left";
      ctx.font = `700 ${Math.max(10, Math.round(cellH * 0.09))}px ${fontMono}`;
      ctx.fillText(code, x + 10, fy);
      ctx.textAlign = "right";
      ctx.font = `900 ${Math.max(11, Math.round(cellH * 0.105))}px ${fontSans}`;
      ctx.fillText(`₹${prod.sell}`, x + cellW - 10, fy);
    } else if (opts.price) {
      ctx.textAlign = "center";
      ctx.font = `900 ${Math.max(11, Math.round(cellH * 0.11))}px ${fontSans}`;
      ctx.fillText(`MRP ₹${prod.sell}`, x + cellW / 2, fy);
    } else if (opts.showCode) {
      ctx.textAlign = "center";
      ctx.font = `700 ${Math.max(10, Math.round(cellH * 0.095))}px ${fontMono}`;
      ctx.fillText(code, x + cellW / 2, fy);
    }
  });

  sheet.toBlob((blob) => {
    if (!blob) return;
    const slug = (shop.name || "Store").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "Store";
    triggerPngDownload(blob, `${slug}_Barcodes_${expanded.length}labels.png`);
    playSuccessChord();
  }, "image/png");
}
