/* DukaanSathi Smart Retail POS — My Sales, Customers/Khata, Galla Match, Profile/Settings, CSV & Online Store (v107 ES Module) */
import {
  CALC_LOCKED_SVG,
  DEFAULT_SINGLE_STATE,
  MINI_EYE_OFF_SVG,
  MINI_EYE_OPEN_SVG,
  MINI_TRASH_SVG,
  S,
  animateSalesHeroRoll,
  applyColorPaletteUI,
  backfillProductVisualEmbeddings,
  buildLightweightStorageCopy,
  buildStaffWorkspaceDoc,
  checkAiModelOfflineCache,
  clearCartDraft,
  closeModal,
  compressImageFile,
  computeProRataPlanUpgrade,
  ensureAiVisionModelLoaded,
  getActivePlatformConfig,
  getPlatformPlanRate,
  getPlatformPlanStaffLimit,
  escapeHtml,
  formatDateDDMMYYYY,
  getAiVisionEnginePreference,
  getScannerTone,
  getShop,
  getTodayKey,
  isFuzzyProductMatch,
  isOwnerFirebaseAuthed,
  markCustomerCloudDeleted,
  markCustomerCloudDirty,
  normalizeHindiVoice,
  openModal,
  playAddChime,
  playDeleteSweepSound,
  playErrorThump,
  playSuccessChord,
  playUiTick,
  playUndoTone,
  recordStoreAuditLog,
  renderAll,
  renderGallaDotMatrix,
  renderPlanDotMatrix,
  resetAiVisionEngineState,
  safeImageUrl,
  safeOpenExternal,
  saveState,
  speak,
  syncLiquidGlidingTabs,
  syncAdminStoreSummary,
  syncSubscriptionFromServer,
  syncToCloud,
  t,
  tapHaptic,
  toHinglishText,
  triggerOneShotWaveSheen,
  triggerPaneWave,
  updateAiVisionSettingsStatusUi,
  updateLiquidSearchBud
} from "./state.js?v=107";
import { cleanStaffUrlParams, openAppConfirmModal, openWelcomeAuth, showPinOverlay } from "./auth.js?v=107";
import {
  formatInrAmount,
  generateOfflineQrDataUrl,
  getBillQrRuleMode,
  getCalcVoiceMode,
  getCalcVoiceOrder,
  getCloudVoiceMode,
  hasValidStoreUpi,
  openOwnerPinVerifyModal,
  openThermalReceiptModal,
  renderBillChargesSettingsList,
  renderBilling,
  renderMyShopCatalog,
  renderProductVisual,
  renderShopDashboardWidgets,
  renderStoreLogoHtml,
  renderTopHeader,
  reverseBillRecord,
  round2Money,
  switchBottomTab
} from "./billing.js?v=107";

/* ==================== 5. AUTO CUSTOMER CRM CAPTURE & .VCF EXPORT ==================== */
export function autoUpsertCustomer(phoneRaw, nameRaw = "", spentAmt = 0, itemsList = []) {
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

export function exportCustomersVcf() {
  if (S.isStaffMode) {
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


export function pushCustomerLedgerEntry(cust, entry) {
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

export function openCustomerMemoryModal(custId) {
  const shop = getShop();
  const cust = shop.customers.find(c => c.id === custId);
  if (!cust) return;
  S.activePassbookCustId = cust.id;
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
        ${cust.address ? `<div style="color:var(--ink-soft); font-weight:600; font-size:11px;">📍 ${escapeHtml(cust.address)}</div>` : ""}
        <div style="color:var(--ink-muted); font-weight:600;">Billed ₹${Math.round(cust.totalSpend || 0).toLocaleString("en-IN")} • ${cust.visits || 0} visits</div>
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
        const isPaidBill = lg.type === "BILL_PAID";
        const title = lg.note || (isPaidBill ? `Paid Bill (${lg.mode || "CASH"})` : (isCredit ? `${lg.mode || "Cash"} Payment` : "Credit Bill"));
        const amtStr = isPaidBill ? `₹${lg.amount}` : (isCredit ? `−₹${lg.amount}` : `+₹${lg.amount}`);
        const amtCls = isPaidBill ? "v101-paid-bill" : (isCredit ? "credit" : "debit");
        const subLbl = isPaidBill ? `${escapeHtml(lg.mode || "PAID")} ✓` : `Bal ₹${lg.balAfter}`;
        const isBillRow = !isCredit && (!!lg.billId || isPaidBill || lg.type === "UDHAAR" || /bill/i.test(title));
        const safeLgBillId = escapeHtml(lg.billId || "");
        const safeCustId = escapeHtml(cust.id || "");
        const safeLgId = escapeHtml(lg.id || "");
        const tapAttrs = isBillRow
          ? ` class="ledger-row v102-ledger-clickable" role="button" tabindex="0" onclick="openCustomerLedgerBill('${safeLgBillId}', '${safeCustId}', '${safeLgId}')"`
          : ` class="ledger-row"`;
        return `
          <div${tapAttrs}>
            <div class="ledger-row-left">
              <div class="ledger-row-title">${escapeHtml(title)}${isBillRow ? ' <span class="v102-bill-open-hint">›</span>' : ''}</div>
              <div class="ledger-row-date">${escapeHtml(formatDateDDMMYYYY(lg.date))} • ${escapeHtml(lg.time || "")}</div>
            </div>
            <div class="ledger-row-right">
              <span class="ledger-amt ${amtCls}">${amtStr}</span>
              <span class="ledger-bal-after">${subLbl}</span>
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

export function callCustomerDirect(custId) {
  const c = getShop().customers.find(x => x.id === custId);
  if (!c || !c.phone || c.phone.length < 10 || c.phone === "9999999999") {
    speak("Is grahak ka sahi mobile number save nahi hai.");
    return;
  }
  window.location.href = `tel:+91${c.phone}`;
}

export function sendCustomerOfferWhatsApp(custId) {
  const c = getShop().customers.find(x => x.id === custId);
  if (!c) return;
  const ph = (c.phone && c.phone.length === 10 && c.phone !== "9999999999") ? "91" + c.phone : "";
  const msg = `Namaste ${c.name} ji, ${getShop().name} mein naya stock aaya hai!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
}

export function editActivePassbookCustomer() {
  if (!S.activePassbookCustId) return;
  openAddCustomerModal(S.activePassbookCustId);
}

/* ==================== 14. MY SALES (PHASE 1: CLEAN ACCOUNTING, ARCHIVE, KHARCHA BOOK, BILL FILTERS & SAFE LOCKS) ==================== */
let salesBillModeFilter = "ALL"; // "ALL" | "CASH" | "ONLINE" | "UDHAAR" | "GST"
let selectedTrendDate = null; // ISO YYYY-MM-DD when user taps any day bar in 7-Day Sales Trend

export function selectSalesTrendDay(isoDate) {
  tapHaptic();
  playUiTick();
  selectedTrendDate = (selectedTrendDate === isoDate) ? null : isoDate;
  S.billsListLimit = 50;
  renderSalesDataSheet();
}

export function clearSalesTrendDayFilter() {
  tapHaptic();
  playUiTick();
  selectedTrendDate = null;
  S.billsListLimit = 50;
  renderSalesDataSheet();
}
let selectedExpenseCategory = "Tea/Snacks";
let lastGallaCounted = 0;

export function getTodayExpensesTotal(shop = getShop()) {
  const list = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  return round2Money(list.reduce((s, e) => s + (Number(e.amount) || 0), 0));
}

export function getTodayChargesAndDiscountSummary(shop = getShop()) {
  let chargesNet = 0;
  let discountsTotal = 0;
  let gstSales = 0;
  let gstTax = 0;
  let gstTaxable = 0;
  let gstCgst = 0;
  let gstSgst = 0;
  let gstIgst = 0;
  let b2bCount = 0;
  let b2bTotal = 0;
  let b2cCount = 0;
  let b2cTotal = 0;
  let missingBuyItems = 0;
  const slabs = {};
  const hsnMap = {};

  (shop.billsToday || []).forEach(b => {
    (b.appliedCharges || []).forEach(ch => { chargesNet += Number(ch.delta) || 0; });
    discountsTotal += Number(b.discount) || 0;
    if (b.isGst) {
      const bTot = Number(b.total) || 0;
      const gb = b.gstBreakdown || {};
      const bTax = Number(gb.totalTax) || 0;
      const bTaxable = gb.taxable !== undefined ? Number(gb.taxable) : Math.max(0, bTot - bTax);
      const isInter = !!(gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0));
      const bIgst = isInter ? (Number(gb.igst) || bTax) : 0;
      const bCgst = isInter ? 0 : (Number(gb.cgst) || round2Money(bTax / 2));
      const bSgst = isInter ? 0 : (Number(gb.sgst) || round2Money(bTax - bCgst));

      gstSales += bTot;
      gstTax += bTax;
      gstTaxable += bTaxable;
      gstCgst += bCgst;
      gstSgst += bSgst;
      gstIgst += bIgst;

      if (b.buyerGstin && String(b.buyerGstin).trim().length === 15) {
        b2bCount++;
        b2bTotal += bTot;
      } else {
        b2cCount++;
        b2cTotal += bTot;
      }

      if (gb.slabs && typeof gb.slabs === "object" && Object.keys(gb.slabs).length > 0) {
        Object.values(gb.slabs).forEach(s => {
          const rk = String(s.rate || 0);
          if (!slabs[rk]) slabs[rk] = { rate: Number(s.rate) || 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 };
          slabs[rk].taxable += Number(s.taxable) || 0;
          slabs[rk].cgst += Number(s.cgst) || 0;
          slabs[rk].sgst += Number(s.sgst) || 0;
          slabs[rk].igst += Number(s.igst) || 0;
          slabs[rk].tax += Number(s.tax) || 0;
        });
      } else {
        const rateFallback = Number(shop.defaultGstRate) || 0;
        const rk = String(rateFallback);
        if (!slabs[rk]) slabs[rk] = { rate: rateFallback, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 };
        slabs[rk].taxable += bTaxable;
        slabs[rk].cgst += bCgst;
        slabs[rk].sgst += bSgst;
        slabs[rk].igst += bIgst;
        slabs[rk].tax += bTax;
      }

      (b.items || []).forEach(it => {
        if (it.isExchange) return;
        const hsn = String(it.hsn || "UNSPECIFIED").trim() || "UNSPECIFIED";
        const gross = Math.max(0, (Number(it.sell) || 0) * (Number(it.qty) || 0));
        const rate = Math.max(0, Number(it.gstRate) || 0);
        const tax = rate > 0 ? gross - (gross / (1 + rate / 100)) : 0;
        const txbl = Math.max(0, gross - tax);
        if (!hsnMap[hsn]) hsnMap[hsn] = { hsn, qty: 0, gross: 0, taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
        hsnMap[hsn].qty += Number(it.qty) || 0;
        hsnMap[hsn].gross += gross;
        hsnMap[hsn].taxable += txbl;
        hsnMap[hsn].tax += tax;
        if (isInter) hsnMap[hsn].igst += tax;
        else { hsnMap[hsn].cgst += tax / 2; hsnMap[hsn].sgst += tax / 2; }
      });
    }
    (b.items || []).forEach(it => { if (!it.isExchange && (!it.buy || it.buy <= 0)) missingBuyItems++; });
  });

  Object.values(slabs).forEach(s => {
    s.taxable = round2Money(s.taxable);
    s.cgst = round2Money(s.cgst);
    s.sgst = round2Money(s.sgst);
    s.igst = round2Money(s.igst);
    s.tax = round2Money(s.tax);
  });

  return {
    chargesNet: round2Money(chargesNet),
    discountsTotal: round2Money(discountsTotal),
    gstSales: round2Money(gstSales),
    gstTax: round2Money(gstTax),
    gstTaxable: round2Money(gstTaxable),
    gstCgst: round2Money(gstCgst),
    gstSgst: round2Money(gstSgst),
    gstIgst: round2Money(gstIgst),
    b2bCount,
    b2bTotal: round2Money(b2bTotal),
    b2cCount,
    b2cTotal: round2Money(b2cTotal),
    slabs,
    hsnMap,
    missingBuyItems
  };
}

export function getAggregatedSalesMetrics(rangeKey = "TODAY") {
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
    gstTaxable: todayExtra.gstTaxable,
    gstCgst: todayExtra.gstCgst,
    gstSgst: todayExtra.gstSgst,
    gstIgst: todayExtra.gstIgst,
    b2bCount: todayExtra.b2bCount,
    b2bTotal: todayExtra.b2bTotal,
    b2cCount: todayExtra.b2cCount,
    b2cTotal: todayExtra.b2cTotal,
    slabs: todayExtra.slabs,
    hsnMap: todayExtra.hsnMap,
    daysCount: 1
  };

  if (rangeKey === "TODAY") return todayObj;

  let hist = Array.isArray(shop.dailyHistory) ? shop.dailyHistory : [];
  if (rangeKey === "MONTH") {
    const curYm = getTodayKey().slice(0, 7);
    hist = hist.filter(d => d && String(d.date || "").startsWith(curYm));
  } else {
    const limitDays = rangeKey === "7D" ? 6 : 29;
    hist = hist.slice(0, limitDays);
  }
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
    const dGstSales = Number(d.gstSales) || 0;
    const dGstTax = Number(d.gstTax) || 0;
    agg.gstSales = round2Money(agg.gstSales + dGstSales);
    agg.gstTax = round2Money(agg.gstTax + dGstTax);
    agg.gstTaxable = round2Money(agg.gstTaxable + Math.max(0, dGstSales - dGstTax));
    const dIgst = Number(d.gstIgst) || 0;
    const dRemTax = Math.max(0, dGstTax - dIgst);
    agg.gstIgst = round2Money(agg.gstIgst + dIgst);
    agg.gstCgst = round2Money(agg.gstCgst + (Number(d.gstCgst) || round2Money(dRemTax / 2)));
    agg.gstSgst = round2Money(agg.gstSgst + (Number(d.gstSgst) || round2Money(dRemTax - round2Money(dRemTax / 2))));
    agg.daysCount += 1;
  });
  return agg;
}

function resolveBillIsoDate(billObj, fallbackIso) {
  if (billObj && billObj.createdAt) {
    const dt = new Date(Number(billObj.createdAt));
    if (!isNaN(dt.getTime())) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }
  }
  const timeStr = String((billObj && billObj.time) || "");
  const m = timeStr.match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
  if (m) {
    const yy = m[3].length === 2 ? ("20" + m[3]) : m[3];
    return `${yy}-${m[2]}-${m[1]}`;
  }
  return fallbackIso;
}

export function buildLast7DaysSalesSeries(shop = getShop()) {
  const todayIso = getTodayKey();
  const baseDate = new Date(todayIso + "T00:00:00");
  const slots = [];
  const slotMap = {};

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - offset);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const item = {
      date: iso,
      day: offset === 0 ? "Today" : getShortDayLabel(iso),
      amt: 0,
      isToday: offset === 0
    };
    slots.push(item);
    slotMap[iso] = item;
  }

  // 1. Fill archived dailyHistory entries within last 7 calendar days
  if (Array.isArray(shop.dailyHistory)) {
    shop.dailyHistory.forEach(h => {
      if (h && h.date && slotMap[h.date]) {
        slotMap[h.date].amt += Math.round(Number(h.sales) || 0);
      }
    });
  }

  // 2. Group live un-archived bills by their actual bill date so multi-day unarchived bills plot on their real days!
  const liveBills = Array.isArray(shop.billsToday) ? shop.billsToday : [];
  if (liveBills.length > 0) {
    const fallbackIso = shop.businessDate || todayIso;
    liveBills.forEach(b => {
      const bIso = resolveBillIsoDate(b, fallbackIso);
      if (slotMap[bIso]) {
        slotMap[bIso].amt += Math.round(Number(b.total) || 0);
      }
    });
  } else if ((Number(shop.salesToday) || 0) > 0) {
    const targetIso = slotMap[shop.businessDate] ? shop.businessDate : todayIso;
    if (slotMap[targetIso]) slotMap[targetIso].amt += Math.round(Number(shop.salesToday) || 0);
  }

  return slots;
}

export function getShortDayLabel(isoDate) {
  try {
    const d = new Date(isoDate + "T00:00:00");
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("en-IN", { weekday: "short" });
    }
  } catch (e) {}
  return isoDate ? isoDate.slice(8, 10) : "Day";
}

export function switchSalesSubTab(tab) {
  playUiTick();
  if (S.isStaffMode && tab === "SUPPLIERS") tab = "SHEET";
  const subDock = document.getElementById("salesFloatingSubNav");
  if (subDock) {
    subDock.setAttribute("data-active", tab);
    subDock.classList.toggle("is-staff-3", !!S.isStaffMode);
  }
  const suppTabEl = document.getElementById("salesTabSuppliers");
  if (suppTabEl) suppTabEl.style.display = S.isStaffMode ? "none" : "inline-flex";
  ["Sheet", "Customers", "Suppliers", "Galla"].forEach(t => {
    const btn = document.getElementById("salesTab" + t);
    const pane = document.getElementById("salesPane" + t);
    const isMatch = tab === t.toUpperCase();
    if (btn) btn.className = "v89-sub-pill" + (isMatch ? " active" : "");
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
  if (tab === "SUPPLIERS") renderSuppliersTab();
  if (tab === "GALLA") {
    renderGalla();
    triggerOneShotWaveSheen(document.querySelector(".galla-hero-card"));
  }
  syncLiquidGlidingTabs();
  try { window.scrollTo(0, 0); } catch (e) {}
  const topbar = document.getElementById("ownerTopbar");
  if (topbar) topbar.classList.remove("v91-topbar-scrolled");
}

export function setSalesRangeFilter(range) {
  playUiTick();
  S.salesRangeFilter = ["TODAY", "7D", "30D", "MONTH"].includes(range) ? range : "TODAY";
  const map = { TODAY: "salesRangeTodayBtn", "7D": "salesRange7dBtn", "30D": "salesRange30dBtn", MONTH: "salesRangeMonthBtn" };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === S.salesRangeFilter);
  });
  renderSalesDataSheet();
  syncLiquidGlidingTabs();
}

export function setSalesBillFilter(mode) {
  S.billsListLimit = 50;
  playUiTick();
  salesBillModeFilter = mode;
  ["ALL", "CASH", "ONLINE", "UDHAAR", "GST", "B2B"].forEach(m => {
    const id = "billFilter" + m.charAt(0) + m.slice(1).toLowerCase() + "Btn";
    const b = document.getElementById(id);
    if (b) b.classList.toggle("active", m === salesBillModeFilter);
  });
  renderSalesDataSheet();
}

let salesBillSearchDebounce = null;
export function debouncedSalesBillSearch() {
  S.billsListLimit = 50;
  clearTimeout(salesBillSearchDebounce);
  salesBillSearchDebounce = setTimeout(renderSalesDataSheet, 110);
}

let crmSearchDebounce = null;
export function debouncedCrmSearch() {
  S.customersListLimit = 60;
  clearTimeout(crmSearchDebounce);
  crmSearchDebounce = setTimeout(renderUnifiedCustomers, 110);
}

export function renderBusinessDateRolloverBanner() {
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
    btnEl.style.display = S.isStaffMode ? "none" : "inline-flex";
  }
  banner.style.display = "flex";
}

export function quickRolloverPreviousDay() {
  if (S.isStaffMode) {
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

export function clearSalesBillSearch() {
  playUiTick();
  const inp = document.getElementById("salesBillSearchInput");
  if (inp) inp.value = "";
  renderSalesDataSheet();
}

export function renderSalesDataSheet() {
  const shop = getShop();
  renderBusinessDateRolloverBanner();
  const csvBtn = document.getElementById("salesCsvExportBtn");
  if (csvBtn) csvBtn.style.display = S.isStaffMode ? "none" : "inline-flex";
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);

  const isTodayRange = S.salesRangeFilter === "TODAY";
  const aov = m.billsCount > 0 ? Math.round(m.sales / m.billsCount) : 0;
  const totVasooli = round2Money(m.cashVasooli + m.onlineVasooli);
  const suppPeriod = getSupplierPeriodTotals(shop, S.salesRangeFilter);
  const netCashFlow = Math.round(m.cash + m.cashVasooli - m.expenses - suppPeriod.cashPaid);
  const netAdj = Math.round(m.chargesNet - m.discountsTotal);

  const todayCard = document.getElementById("salesTodayPulseCard");
  const unifiedCard = document.getElementById("salesUnifiedTrendCard");
  const unifiedVdiv = document.getElementById("salesUnifiedVdiv");
  const periodCard = document.getElementById("salesPeriodHeroCard");
  if (todayCard) todayCard.style.display = isTodayRange ? "flex" : "none";
  if (unifiedVdiv) unifiedVdiv.style.display = isTodayRange ? "block" : "none";
  if (unifiedCard) unifiedCard.classList.toggle("is-split-today", isTodayRange);
  if (periodCard) periodCard.style.display = isTodayRange ? "none" : "flex";

  // Populate Today's clean 3-column summary
  const tAov = document.getElementById("salesTodayAovVal");
  const tBillsSub = document.getElementById("salesTodayBillsSub");
  const tVas = document.getElementById("salesTodayVasooliVal");
  const tCf = document.getElementById("salesTodayCashFlowVal");
  const tAdj = document.getElementById("salesTodayAdjVal");
  if (tAov) tAov.innerText = `₹${aov.toLocaleString("en-IN")}`;
  if (tBillsSub) tBillsSub.innerText = `${m.billsCount} ${m.billsCount === 1 ? "bill" : "bills"}`;
  if (tVas) tVas.innerText = totVasooli > 0 ? `+₹${Math.round(totVasooli).toLocaleString("en-IN")}` : "₹0";
  if (tCf) tCf.innerText = (netCashFlow < 0 ? "−₹" : "₹") + Math.abs(netCashFlow).toLocaleString("en-IN");
  if (tAdj) tAdj.innerText = netAdj === 0 ? "Vasooli" : `Adj ${netAdj > 0 ? "+₹" : "−₹"}${Math.abs(netAdj).toLocaleString("en-IN")}`;

  // Populate Period Executive P&L Card (7D / 30D / Month)
  const titleMap = {
    TODAY: t("sales_today_total", "Today's Revenue"),
    "7D": `Last 7 Days Revenue (${m.daysCount}d)`,
    "30D": `Last 30 Days Revenue (${m.daysCount}d)`,
    MONTH: `This Month Revenue (${m.daysCount}d)`
  };
  const titleEl = document.getElementById("sheetSalesTitleLabel");
  if (titleEl) titleEl.innerText = titleMap[S.salesRangeFilter] || "Revenue";

  document.getElementById("sheetCashVal").innerText = "₹" + Math.round(m.cash).toLocaleString("en-IN");
  document.getElementById("sheetOnlineVal").innerText = "₹" + Math.round(m.online).toLocaleString("en-IN");
  document.getElementById("sheetUdhaarVal").innerText = "₹" + Math.round(m.udhaar).toLocaleString("en-IN");
  document.getElementById("sheetTotalSalesVal").innerText = "₹ " + Math.round(m.sales).toLocaleString("en-IN");

  const mixDenom = Math.max(1, m.cash + m.online + m.udhaar);
  const cPct = m.sales > 0 ? Math.round((m.cash / mixDenom) * 100) : 34;
  const oPct = m.sales > 0 ? Math.round((m.online / mixDenom) * 100) : 33;
  const uPct = Math.max(0, 100 - cPct - oPct);
  const bCash = document.getElementById("salesMixBarCash");
  const bOnl = document.getElementById("salesMixBarOnline");
  const bCred = document.getElementById("salesMixBarCredit");
  if (bCash) bCash.style.width = `${cPct}%`;
  if (bOnl) bOnl.style.width = `${oPct}%`;
  if (bCred) bCred.style.width = `${uPct}%`;

  const pBills = document.getElementById("salesPeriodBillsVal");
  const pAov = document.getElementById("salesPeriodAovVal");
  const pExp = document.getElementById("salesPeriodExpVal");
  const pVas = document.getElementById("salesPeriodVasooliVal");
  if (pBills) pBills.innerText = `${m.billsCount} ${m.billsCount === 1 ? "bill" : "bills"}`;
  if (pAov) pAov.innerText = `₹${aov.toLocaleString("en-IN")}`;
  if (pExp) pExp.innerText = `₹${Math.round(m.expenses).toLocaleString("en-IN")}`;
  if (pVas) pVas.innerText = `₹${Math.round(totVasooli).toLocaleString("en-IN")}`;

  // Profit + Eye SVG + Margin % (Staff Mode locked)
  const profitEl = document.getElementById("sheetProfitVal");
  const eyeEl = document.getElementById("profitEyeIcon");
  const marginEl = document.getElementById("sheetMarginBadge");
  if (S.isStaffMode) {
    if (profitEl) profitEl.innerText = "Locked";
    if (eyeEl) eyeEl.innerHTML = CALC_LOCKED_SVG;
    if (marginEl) marginEl.style.display = "none";
  } else {
    if (eyeEl) eyeEl.innerHTML = S.appState.hideProfit ? MINI_EYE_OPEN_SVG : MINI_EYE_OFF_SVG;
    if (profitEl) {
      profitEl.innerText = S.appState.hideProfit
        ? "₹ ****"
        : "₹ " + Math.round(m.profit).toLocaleString("en-IN");
    }
    if (marginEl) {
      if (!S.appState.hideProfit && m.sales > 0 && m.profit > 0) {
        const pct = Math.round((m.profit / m.sales) * 100);
        marginEl.innerText = `${pct}% margin`;
        marginEl.style.display = "inline-block";
      } else {
        marginEl.style.display = "none";
      }
    }
  }

  // Contextual Purchases / Charges / Discount strip inside Period Card
  const extraStrip = document.getElementById("sheetExtraSummaryStrip");
  if (extraStrip) {
    const parts = [];
    if (suppPeriod.purchased > 0) parts.push(`Stock Purchased: ₹${Math.round(suppPeriod.purchased).toLocaleString("en-IN")}`);
    if (suppPeriod.totalPaid > 0) parts.push(`Supplier Paid: −₹${Math.round(suppPeriod.totalPaid).toLocaleString("en-IN")}`);
    if (Math.abs(m.chargesNet) >= 1) parts.push(`Charges: ${m.chargesNet > 0 ? "+₹" : "−₹"}${Math.round(Math.abs(m.chargesNet))}`);
    if (m.discountsTotal >= 1) parts.push(`Discounts: −₹${Math.round(m.discountsTotal)}`);
    if (parts.length > 0) {
      extraStrip.innerText = parts.join("  •  ");
      extraStrip.style.display = "flex";
    } else {
      extraStrip.style.display = "none";
    }
  }

  // 3. GST & Tax Compliance Card (Shown when GST enabled OR any GST sales exist)
  const showGstCard = !!(shop.gstEnabled || m.gstSales > 0 || m.gstTax > 0);
  const gstCard = document.getElementById("salesGstComplianceCard");
  if (gstCard) {
    gstCard.style.display = showGstCard ? "flex" : "none";
    if (showGstCard) {
      const storeMeta = document.getElementById("salesGstStoreMeta");
      if (storeMeta) storeMeta.innerText = `B2B / B2C & Slabs${shop.gstin ? " • " + shop.gstin : ""}`;
      const totBadge = document.getElementById("salesGstTotalBadge");
      if (totBadge) totBadge.innerText = `Tax ₹${round2Money(m.gstTax).toLocaleString("en-IN")}`;
      const txEl = document.getElementById("salesGstTaxableVal");
      const intraEl = document.getElementById("salesGstIntraVal");
      const igstEl = document.getElementById("salesGstIgstVal");
      if (txEl) txEl.innerText = `₹${Math.round(m.gstTaxable || 0).toLocaleString("en-IN")}`;
      if (intraEl) intraEl.innerText = `₹${round2Money((m.gstCgst || 0) + (m.gstSgst || 0)).toLocaleString("en-IN")}`;
      if (igstEl) igstEl.innerText = `₹${round2Money(m.gstIgst || 0).toLocaleString("en-IN")}`;
      const b2bEl = document.getElementById("salesGstB2bVal");
      const b2cEl = document.getElementById("salesGstB2cVal");
      if (b2bEl) b2bEl.innerText = `${m.b2bCount || 0} • ₹${Math.round(m.b2bTotal || 0).toLocaleString("en-IN")}`;
      if (b2cEl) b2cEl.innerText = `${m.b2cCount || 0} • ₹${Math.round(m.b2cTotal || 0).toLocaleString("en-IN")}`;

      const slabsWrap = document.getElementById("salesGstSlabsWrap");
      if (slabsWrap) {
        const activeSlabs = Object.values(m.slabs || {}).sort((a, b) => a.rate - b.rate);
        if (!activeSlabs.length) {
          slabsWrap.style.display = "none";
          slabsWrap.innerHTML = "";
        } else {
          slabsWrap.style.display = "block";
          slabsWrap.innerHTML = `
            <div class="v83-slab-head"><span>Slab</span><span>Taxable</span><span>CGST+SGST</span><span>IGST</span></div>
            ${activeSlabs.map(s => `
              <div class="v83-slab-row">
                <strong>${s.rate}%</strong>
                <span>₹${s.taxable.toLocaleString("en-IN")}</span>
                <span>₹${round2Money(s.cgst + s.sgst).toLocaleString("en-IN")}</span>
                <span>₹${s.igst.toLocaleString("en-IN")}</span>
              </div>
            `).join("")}
          `;
        }
      }
    }
  }
  const dupStockCard = document.getElementById("salesStockValueCard");
  if (dupStockCard) dupStockCard.style.display = "none";

  // v94 True 7-Day Calendar Chart (Always renders 7 real days from dailyHistory + date-grouped live bills!)
  const days = buildLast7DaysSalesSeries(shop);
  const maxA = Math.max(...days.map(d => d.amt), 100);
  const activeDays = days.filter(d => d.amt > 0);
  const avgVal = activeDays.length > 0
    ? Math.round(days.reduce((s, d) => s + d.amt, 0) / 7)
    : 0;
  const avgEl = document.getElementById("sevenDayAvgLabel");
  if (avgEl) avgEl.innerText = avgVal > 0 ? `Avg ₹${avgVal.toLocaleString("en-IN")}/day` : "Last 7 days";

  if (selectedTrendDate && !days.some(d => d.date === selectedTrendDate)) {
    selectedTrendDate = null;
  }

  document.getElementById("sevenDayChartBox").innerHTML = days.map(d => {
    const lbl = d.amt <= 0
      ? "₹0"
      : (d.amt >= 100000
          ? "₹" + (d.amt / 100000).toFixed(1) + "L"
          : (d.amt >= 1000 ? "₹" + (d.amt / 1000).toFixed(1) + "k" : "₹" + d.amt));
    const hPct = d.amt > 0 ? Math.max(14, Math.round((d.amt / maxA) * 78)) : 6;
    const isSel = selectedTrendDate === d.date;
    const isDim = !!(selectedTrendDate && !isSel);
    return `<button type="button" class="bar-col v98-bar-btn${d.isToday ? ' is-today-col' : ''}${d.amt <= 0 ? ' is-zero-col' : ''}${isSel ? ' is-selected-col' : ''}${isDim ? ' is-dim-col' : ''}" onclick="selectSalesTrendDay('${d.date}')" aria-pressed="${isSel ? 'true' : 'false'}" title="${escapeHtml(d.day)} (${escapeHtml(formatDateDDMMYYYY(d.date))})"><div class="bar-amt">${lbl}</div><div class="bar-fill ${d.isToday ? 'today' : ''}${isSel ? ' is-selected-bar' : ''}" style="height:${hPct}%;"></div><div class="bar-day">${d.day}</div></button>`;
  }).join("");

  // Smart Bills List + Selected Day Drilldown + Filter Chips + Inline Search + Owner-Protected Delete
  const liveBills = shop.billsToday || [];
  const fallbackIso = shop.businessDate || getTodayKey();
  const archivedDaySnap = selectedTrendDate && Array.isArray(shop.dailyHistory)
    ? shop.dailyHistory.find(h => h && h.date === selectedTrendDate)
    : null;

  let baseBills = liveBills;
  if (selectedTrendDate) {
    const matchingLive = liveBills.filter(b => resolveBillIsoDate(b, fallbackIso) === selectedTrendDate);
    const archivedBills = (archivedDaySnap && Array.isArray(archivedDaySnap.bills)) ? archivedDaySnap.bills : [];
    const seenIds = new Set(matchingLive.map(b => b.id));
    baseBills = [...matchingLive, ...archivedBills.filter(b => b && !seenIds.has(b.id))];
  }

  const headEl = document.getElementById("billsListHeading");
  if (headEl) {
    if (selectedTrendDate) {
      const selObj = days.find(d => d.date === selectedTrendDate);
      const dispDay = selObj ? `${selObj.day} • ${formatDateDDMMYYYY(selectedTrendDate).slice(0, 5)}` : formatDateDDMMYYYY(selectedTrendDate);
      headEl.innerHTML = `${escapeHtml(t("sales_today_bills", "Invoice Register"))} <button type="button" class="v98-day-filter-chip" onclick="clearSalesTrendDayFilter()" title="Show All">${escapeHtml(dispDay)} ✕</button>`;
    } else {
      headEl.textContent = t("sales_today_bills", "Invoice Register");
    }
  }

  const filterWrap = document.getElementById("billsFilterControls");
  const gstChip = document.getElementById("billFilterGstBtn");
  const b2bChip = document.getElementById("billFilterB2bBtn");
  if (gstChip) gstChip.style.display = shop.gstEnabled ? "inline-flex" : "none";
  if (b2bChip) b2bChip.style.display = shop.gstEnabled ? "inline-flex" : "none";
  if ((salesBillModeFilter === "GST" || salesBillModeFilter === "B2B") && !shop.gstEnabled) salesBillModeFilter = "ALL";
  if (filterWrap) filterWrap.style.display = (baseBills.length > 0 || liveBills.length > 0) ? "flex" : "none";

  const qRaw = (document.getElementById("salesBillSearchInput")?.value || "").trim().toLowerCase();
  const clearBtn = document.getElementById("salesBillSearchClearBtn");
  if (clearBtn) clearBtn.style.display = qRaw.length > 0 ? "flex" : "none";

  const filtered = baseBills.filter(b => {
    if (salesBillModeFilter === "GST" && !b.isGst) return false;
    if (salesBillModeFilter === "B2B" && !(b.isGst && b.buyerGstin && b.buyerGstin.length === 15)) return false;
    if (["CASH", "ONLINE", "UDHAAR"].includes(salesBillModeFilter) && b.mode !== salesBillModeFilter) return false;
    if (!qRaw) return true;
    const hay = `${b.billNo || ""} ${b.buyerName || ""} ${b.customerName || ""} ${b.buyerGstin || ""} ${b.customerPhone || ""} ${b.total || ""}`.toLowerCase();
    return hay.includes(qRaw);
  });

  const countSub = document.getElementById("billsCountSubLabel");
  if (countSub) {
    if (selectedTrendDate) {
      const selTot = baseBills.length > 0
        ? round2Money(filtered.reduce((s, b) => s + (Number(b.total) || 0), 0))
        : Math.round(Number(archivedDaySnap && archivedDaySnap.sales) || 0);
      const selCnt = baseBills.length > 0 ? filtered.length : (Number(archivedDaySnap && archivedDaySnap.billsCount) || 0);
      countSub.innerText = selCnt > 0 ? `${selCnt} ${selCnt === 1 ? "bill" : "bills"} • ₹${Math.round(selTot).toLocaleString("en-IN")}` : "0 bills";
    } else {
      countSub.innerText = filtered.length === baseBills.length
        ? `${baseBills.length} bills`
        : `${filtered.length} / ${baseBills.length}`;
    }
  }
  updateLiquidSearchBud("salesBillSearchInput", qRaw, filtered.length, "bill");

  const listEl = document.getElementById("billHistoryList");
  if (selectedTrendDate && !filtered.length) {
    if (archivedDaySnap && (Number(archivedDaySnap.sales) || 0) > 0 && !qRaw && salesBillModeFilter === "ALL") {
      listEl.innerHTML = `
        <div class="v83-minimal-card v98-archived-day-card">
          <div class="v98-arch-head">
            <strong>Archived Summary • ${escapeHtml(formatDateDDMMYYYY(selectedTrendDate))}</strong>
            <span>${archivedDaySnap.billsCount || 0} bills</span>
          </div>
          <div class="v88-kpi-3">
            <div class="v88-kpi-col"><span class="v83-kpi-lbl">Total Sales</span><strong class="v83-kpi-val">₹${Math.round(archivedDaySnap.sales || 0).toLocaleString("en-IN")}</strong></div>
            <div class="v87-supp-vdiv" aria-hidden="true"></div>
            <div class="v88-kpi-col"><span class="v83-kpi-lbl">Cash / Online</span><strong class="v83-kpi-val">₹${Math.round(archivedDaySnap.cash || 0)} / ₹${Math.round(archivedDaySnap.online || 0)}</strong></div>
            <div class="v87-supp-vdiv" aria-hidden="true"></div>
            <div class="v88-kpi-col"><span class="v83-kpi-lbl">Credit</span><strong class="v83-kpi-val is-neg">₹${Math.round(archivedDaySnap.udhaar || 0).toLocaleString("en-IN")}</strong></div>
          </div>
        </div>`;
    } else {
      listEl.innerHTML = `<div class="parchi-empty">No bills recorded on ${escapeHtml(formatDateDDMMYYYY(selectedTrendDate))}. <button type="button" class="v88-text-link-btn is-accent" onclick="clearSalesTrendDayFilter()">Show All</button></div>`;
    }
    return;
  }
  if (!liveBills.length) {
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

  const visibleBills = filtered.slice(0, S.billsListLimit);
  const remBills = filtered.length - visibleBills.length;
  const billsMoreHtml = remBills > 0
    ? `<div class="v54-load-more-wrap"><button type="button" class="v54-load-more-btn" onclick="loadMoreBillsList()">Show More Bills (${remBills} more)</button></div>`
    : "";

  listEl.innerHTML = visibleBills.map(b => {
    const isInter = !!(b.isGst && b.gstBreakdown && b.gstBreakdown.isInterState);
    const modeCls = b.isGst ? "gst" : (b.mode === "UDHAAR" ? "udhaar" : (b.mode === "ONLINE" ? "online" : "cash"));
    const modeText = b.isGst ? `${isInter ? "IGST" : "GST"} • ${escapeHtml(b.mode)}` : escapeHtml(b.mode);
    const partyDisp = (b.isGst && b.buyerName) ? b.buyerName : (b.customerName || "Walk-in");
    const gstTag = (b.isGst && b.buyerGstin) ? ` • ${escapeHtml(b.buyerGstin)}` : "";
    const safeBid = escapeHtml(b.id);
    const delBtnHtml = (S.isStaffMode || b.archived)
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
          <div class="sales-bill-meta">${escapeHtml(partyDisp)}${gstTag} • ${(b.items ? b.items.length : (b.itemsCount || 0))} items • ${escapeHtml(b.time || "")}</div>
        </div>
        ${delBtnHtml}
      </div>
    `;
  }).join("") + billsMoreHtml;
}

export function findStoredBillByIdOrNo(billId, billNoHint = "") {
  const shop = getShop();
  const live = Array.isArray(shop.billsToday) ? shop.billsToday : [];
  if (billId) {
    const mLive = live.find(x => x && x.id === billId);
    if (mLive) return mLive;
  }
  if (billNoHint) {
    const cleanNo = String(billNoHint).trim().toUpperCase();
    const mNo = live.find(x => x && String(x.billNo || "").trim().toUpperCase() === cleanNo);
    if (mNo) return mNo;
  }
  if (Array.isArray(shop.dailyHistory)) {
    for (const h of shop.dailyHistory) {
      const archList = (h && Array.isArray(h.bills)) ? h.bills : [];
      if (billId) {
        const mArch = archList.find(x => x && x.id === billId);
        if (mArch) return mArch;
      }
      if (billNoHint) {
        const cleanNo = String(billNoHint).trim().toUpperCase();
        const mArchNo = archList.find(x => x && String(x.billNo || "").trim().toUpperCase() === cleanNo);
        if (mArchNo) return mArchNo;
      }
    }
  }
  return null;
}

export function openBillReceiptById(billId) {
  const b = findStoredBillByIdOrNo(billId);
  if (!b) return;
  const safeBill = (Array.isArray(b.items) && b.items.length > 0)
    ? b
    : {
        ...b,
        items: [{
          name: `Bill ${b.billNo || ""} (${b.itemsCount || 1} items)`,
          qty: 1,
          sell: Number(b.total) || 0,
          unit: "Bill"
        }]
      };
  S.lastCreatedBill = safeBill;
  openThermalReceiptModal(safeBill);
}

export function openCustomerLedgerBill(billId, custId = "", ledgerId = "") {
  tapHaptic();
  playUiTick();
  const shop = getShop();
  const cust = (shop.customers || []).find(c => c.id === custId);
  const lg = (cust && Array.isArray(cust.ledger)) ? cust.ledger.find(x => x && x.id === ledgerId) : null;
  let billNoHint = "";
  if (lg && lg.note) {
    const m = String(lg.note).match(/(GST-\d+|#\d+)/i);
    if (m) billNoHint = m[1];
  }
  const found = findStoredBillByIdOrNo(billId, billNoHint);
  if (found) {
    openBillReceiptById(found.id);
    return;
  }
  // Fallback summary invoice if bill was from an older unarchived/legacy entry
  if (!lg) return;
  const syntheticBill = {
    id: billId || ("hist_" + (lg.id || Date.now())),
    billNo: billNoHint || "#HIST",
    isGst: false,
    time: `${formatDateDDMMYYYY(lg.date)} ${lg.time || ""}`.trim(),
    total: round2Money(lg.amount || 0),
    subtotal: round2Money(lg.amount || 0),
    discount: 0,
    appliedCharges: [],
    mode: lg.mode || (lg.type === "UDHAAR" ? "UDHAAR" : "CASH"),
    customerId: cust ? cust.id : "",
    customerName: cust ? cust.name : "Customer",
    customerPhone: (cust && cust.phone && cust.phone !== "9999999999") ? cust.phone : "",
    items: [{
      name: lg.note || "Invoice Entry",
      qty: 1,
      sell: round2Money(lg.amount || 0),
      unit: "Bill"
    }]
  };
  S.lastCreatedBill = syntheticBill;
  openThermalReceiptModal(syntheticBill);
}

export function requestDeleteBillRecord(billId) {
  if (S.isStaffMode) {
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

export function getOwnerWaPrefix() {
  const clean = String(S.OWNER_PHONE || "").replace(/\D/g, "");
  return clean.length === 10 ? ("91" + clean) : "";
}

export function shareGstCaReportWhatsApp() {
  const shop = getShop();
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  const periodLbl = S.salesRangeFilter === "TODAY" ? "Today" : (S.salesRangeFilter === "7D" ? "Last 7 Days" : (S.salesRangeFilter === "MONTH" ? "This Month" : "Last 30 Days"));
  const lines = [
    `📑 *${shop.name} - GST & CA Summary (${periodLbl})*`,
    `GSTIN: ${shop.gstin || "N/A"}`,
    `Taxable Value: ₹${round2Money(m.gstTaxable || 0)}`,
    `CGST: ₹${round2Money(m.gstCgst || 0)} | SGST: ₹${round2Money(m.gstSgst || 0)}`,
    `IGST (Inter-State): ₹${round2Money(m.gstIgst || 0)}`,
    `*Total GST Tax:* ₹${round2Money(m.gstTax || 0)}`,
    `Gross GST Sales: ₹${round2Money(m.gstSales || 0)}`,
    `B2B (GSTIN): ${m.b2bCount || 0} bills (₹${Math.round(m.b2bTotal || 0)})`,
    `B2C (Retail): ${m.b2cCount || 0} bills (₹${Math.round(m.b2cTotal || 0)})`
  ];
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(lines.join("\n"))}`);
}

export function shareTijoriReportWhatsApp() {
  const shop = getShop();
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  const periodLbl = S.salesRangeFilter === "TODAY" ? "Today" : (S.salesRangeFilter === "7D" ? "Last 7 Days" : "Last 30 Days");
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
  if (!S.isStaffMode) lines.push(`📈 Net Profit: ₹${m.profit}`);
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(lines.join("\n"))}`);
}


export function clearCrmSearch() {
  playUiTick();
  const inp = document.getElementById("crmSearchInput");
  if (inp) inp.value = "";
  renderUnifiedCustomers();
}

export function setUnifiedCustomerFilter(f) {
  S.customersListLimit = 60;
  playUiTick();
  if (f === "WHOLESALER") {
    switchSalesSubTab("SUPPLIERS");
    return;
  }
  S.unifiedCustomerFilter = ["ALL", "UDHAAR", "DUE"].includes(f) ? f : "ALL";
  const map = {
    ALL: "custFilterAllBtn",
    UDHAAR: "custFilterUdhaarBtn",
    DUE: "custFilterDueBtn"
  };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === S.unifiedCustomerFilter);
  });
  renderUnifiedCustomers();
}

export function renderUnifiedCustomers() {
  const shop = getShop();
  if (S.unifiedCustomerFilter === "WHOLESALER") S.unifiedCustomerFilter = "ALL";
  const vcfBtn = document.getElementById("khataVcfBtn");
  if (vcfBtn) vcfBtn.style.display = S.isStaffMode ? "none" : "inline-flex";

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
    if (dueToday.length > 0 && S.unifiedCustomerFilter !== "WHOLESALER" && S.unifiedCustomerFilter !== "DUE") {
      const dueAmt = round2Money(dueToday.reduce((s, c) => s + (Number(c.balance) || 0), 0));
      banner.style.display = "block";
      banner.innerText = `Due Today: ${dueToday.length} customers • ₹${dueAmt.toLocaleString("en-IN")} receivable →`;
    } else {
      banner.style.display = "none";
    }
  }

  const addBtn = document.getElementById("unifiedAddEntityBtn");
  const sumLabel = document.getElementById("unifiedSummaryLabel");
  const sumCount = document.getElementById("unifiedSummaryCount");
  const sumTotal = document.getElementById("unifiedSummaryTotal");
  const listEl = document.getElementById("unifiedCustomerList");

  const shareBtn = document.getElementById("khataShareBtn");
  if (shareBtn) shareBtn.style.display = S.isStaffMode ? "none" : "inline-flex";
  if (addBtn) {
    addBtn.innerText = t("btn_add_cust", "+ Customer");
    addBtn.className = "khata-add-btn is-crimson";
    addBtn.onclick = () => openAddCustomerModal(null);
  }
  if (sumLabel) {
    sumLabel.innerText = S.unifiedCustomerFilter === "DUE" ? "Due Today" : "Receivable";
  }

  const allCusts = Array.isArray(shop.customers) ? shop.customers : [];
  const allCreditCount = allCusts.filter(c => (Number(c.balance) || 0) > 0).length;
  const allBilled = round2Money(allCusts.reduce((s, c) => s + (Number(c.totalSpend) || 0), 0));
  const allVisits = allCusts.reduce((s, c) => s + (Number(c.visits) || 0), 0);

  let custs = allCusts.filter(c => !q || (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(rawQ) || (c.address || "").toLowerCase().includes(q) || (c.gstin || "").toLowerCase().includes(rawQ.toLowerCase()));
  if (S.unifiedCustomerFilter === "UDHAAR") custs = custs.filter(c => c.balance > 0);
  else if (S.unifiedCustomerFilter === "DUE") custs = custs.filter(c => c.balance > 0 && c.vaadaDate && c.vaadaDate <= todayStr);

  const totUdhaar = round2Money(custs.reduce((s, c) => s + (Number(c.balance) || 0), 0));
  const cValEl = document.getElementById("custSumCountVal");
  const bValEl = document.getElementById("custSumBilledVal");
  const vSubEl = document.getElementById("custSumVisitsSub");
  const dSubEl = document.getElementById("custSumDueTodaySub");
  if (cValEl) cValEl.innerText = String(allCusts.length);
  if (sumCount) sumCount.innerText = `${allCreditCount} credit`;
  if (bValEl) bValEl.innerText = `₹${Math.round(allBilled).toLocaleString("en-IN")}`;
  if (vSubEl) vSubEl.innerText = `${allVisits} ${allVisits === 1 ? "visit" : "visits"}`;
  if (dSubEl) dSubEl.innerText = `${dueToday.length} due today`;
  updateLiquidSearchBud("crmSearchInput", rawQ, custs.length, "customer");
  if (sumTotal) sumTotal.innerText = `₹${Math.round(totUdhaar).toLocaleString("en-IN")}`;

  const WA_MINI_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.96 1.38-.51.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.65-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.96.3.15.5.22.57.35.08.13.08.73-.16 1.41z"/></svg>`;

  const visibleCusts = custs.slice(0, S.customersListLimit);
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
      const phoneDisp = (c.phone && c.phone !== "9999999999") ? c.phone : "";
      const metaBits = [];
      if (c.vaadaDate && c.balance > 0) metaBits.push(`Due: ${formatDateDDMMYYYY(c.vaadaDate)}${isOverdue ? " (Overdue)" : ""}`);
      else if (phoneDisp) metaBits.push(phoneDisp);
      if (c.address) metaBits.push(c.address);
      const metaText = metaBits.length ? metaBits.join(" • ") : "No phone";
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

/* ==================== v87 DEDICATED SUPPLIERS / WHOLESALERS LEDGER & PART/SPLIT PAYMENT ENGINE ==================== */
let supplierListFilter = "ALL"; // "ALL" | "DUE" | "CLEAR"
let supplierSearchDebounce = null;
let activeSuppTxnTab = "BILL"; // "BILL" | "PAY"
let activeSuppBillPayMode = "CREDIT"; // "CREDIT" | "CASH" | "ONLINE" | "SPLIT"
let activeSuppPayBalMode = "CASH"; // "CASH" | "ONLINE" | "SPLIT"

export function computeSupplierTotals(s) {
  const ledger = Array.isArray(s && s.ledger) ? s.ledger : [];
  let purchased = 0;
  let paid = 0;
  let lastBillDate = "";
  ledger.forEach(lg => {
    if (!lg) return;
    const isBill = lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL";
    if (isBill) {
      const bAmt = Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0;
      const cPaid = Number(lg.cashPaid) || 0;
      const oPaid = Number(lg.onlinePaid) || 0;
      purchased += bAmt;
      paid += (cPaid + oPaid);
      if (lg.date && (!lastBillDate || lg.date > lastBillDate)) lastBillDate = lg.date;
    } else {
      const pAmt = Number(lg.amount) || ((Number(lg.cashPaid) || 0) + (Number(lg.onlinePaid) || 0));
      paid += pAmt;
    }
  });
  return {
    purchased: round2Money(purchased),
    paid: round2Money(paid),
    balance: Math.max(0, round2Money(Number(s && s.balance) || 0)),
    lastBillDate
  };
}

export function syncTodayWholesalerCashPaid(shop = getShop()) {
  const today = getTodayKey();
  let todayCash = 0;
  (shop.suppliers || []).forEach(s => {
    (s.ledger || []).forEach(lg => {
      if (!lg || lg.date !== today) return;
      if (typeof lg.cashPaid === "number") {
        todayCash += Math.max(0, lg.cashPaid);
      } else if (lg.type === "PAY_CASH" || lg.mode === "CASH") {
        todayCash += Math.max(0, Number(lg.amount) || 0);
      }
    });
  });
  shop.wholesalerCashPaidToday = round2Money(todayCash);
  return shop.wholesalerCashPaidToday;
}

export function getSupplierPeriodTotals(shop = getShop(), rangeKey = "TODAY") {
  const today = getTodayKey();
  const curYm = today.slice(0, 7);
  const cutoffDate = (() => {
    if (rangeKey === "TODAY") return today;
    if (rangeKey === "MONTH") return curYm + "-01";
    const d = new Date();
    d.setDate(d.getDate() - (rangeKey === "7D" ? 6 : 29));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  let purchased = 0, cashPaid = 0, onlinePaid = 0, billsCount = 0;
  (shop.suppliers || []).forEach(s => {
    (s.ledger || []).forEach(lg => {
      if (!lg || !lg.date) return;
      if (rangeKey === "TODAY" ? lg.date !== today : lg.date < cutoffDate) return;
      if (lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL") {
        purchased += Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0;
        cashPaid += Number(lg.cashPaid) || 0;
        onlinePaid += Number(lg.onlinePaid) || 0;
        billsCount++;
      } else {
        if (typeof lg.cashPaid === "number" || typeof lg.onlinePaid === "number") {
          cashPaid += Number(lg.cashPaid) || 0;
          onlinePaid += Number(lg.onlinePaid) || 0;
        } else if (lg.type === "PAY_CASH" || lg.mode === "CASH") {
          cashPaid += Number(lg.amount) || 0;
        } else {
          onlinePaid += Number(lg.amount) || 0;
        }
      }
    });
  });
  return {
    purchased: round2Money(purchased),
    cashPaid: round2Money(cashPaid),
    onlinePaid: round2Money(onlinePaid),
    totalPaid: round2Money(cashPaid + onlinePaid),
    billsCount
  };
}

export function setSupplierFilter(f) {
  playUiTick();
  supplierListFilter = ["ALL", "DUE", "CLEAR"].includes(f) ? f : "ALL";
  const map = { ALL: "suppFilterAllBtn", DUE: "suppFilterDueBtn", CLEAR: "suppFilterClearBtn" };
  Object.keys(map).forEach(k => {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle("active", k === supplierListFilter);
  });
  renderSuppliersTab();
}

export function debouncedSupplierSearch() {
  clearTimeout(supplierSearchDebounce);
  supplierSearchDebounce = setTimeout(renderSuppliersTab, 110);
}

export function clearSupplierSearch() {
  playUiTick();
  const inp = document.getElementById("suppSearchInput");
  if (inp) inp.value = "";
  renderSuppliersTab();
}

export function renderSuppliersTab() {
  const shop = getShop();
  const suppTabEl = document.getElementById("salesTabSuppliers");
  if (suppTabEl) suppTabEl.style.display = S.isStaffMode ? "none" : "inline-flex";

  const listEl = document.getElementById("suppliersList");
  if (!listEl) return;

  const allSupps = Array.isArray(shop.suppliers) ? shop.suppliers : [];
  let sumPurchased = 0, sumPaid = 0, sumPayable = 0, dueCount = 0;
  const enriched = allSupps.map(s => {
    const tStats = computeSupplierTotals(s);
    sumPurchased += tStats.purchased;
    sumPaid += tStats.paid;
    sumPayable += tStats.balance;
    if (tStats.balance > 0) dueCount++;
    return { s, ...tStats };
  });

  const todayCash = syncTodayWholesalerCashPaid(shop);
  const vEl = document.getElementById("suppSumVendorsVal");
  const dSub = document.getElementById("suppSumDueCountSub");
  const pEl = document.getElementById("suppSumPurchasedVal");
  const pSub = document.getElementById("suppSumPaidSub");
  const dueEl = document.getElementById("suppSumPayableVal");
  const tcSub = document.getElementById("suppSumTodayCashSub");
  if (vEl) vEl.innerText = String(allSupps.length);
  if (dSub) dSub.innerText = `${dueCount} due`;
  if (pEl) pEl.innerText = `₹${Math.round(sumPurchased).toLocaleString("en-IN")}`;
  if (pSub) pSub.innerText = `Paid ₹${Math.round(sumPaid).toLocaleString("en-IN")}`;
  if (dueEl) dueEl.innerText = `₹${Math.round(sumPayable).toLocaleString("en-IN")}`;
  if (tcSub) tcSub.innerText = todayCash > 0 ? `Cash today ₹${Math.round(todayCash)}` : "All accounts";

  const dueBtn = document.getElementById("suppFilterDueBtn");
  if (dueBtn) dueBtn.innerText = dueCount > 0 ? `Due (${dueCount})` : "Due";

  const rawQ = (document.getElementById("suppSearchInput")?.value || "").trim();
  const clearBtn = document.getElementById("suppSearchClearBtn");
  if (clearBtn) clearBtn.style.display = rawQ.length > 0 ? "flex" : "none";
  const q = normalizeHindiVoice(rawQ);

  let filtered = enriched.filter(({ s }) => {
    if (!q) return true;
    const hay = `${s.name || ""} ${s.phone || ""} ${s.gstin || ""} ${s.address || ""}`.toLowerCase();
    return hay.includes(q) || hay.includes(rawQ.toLowerCase());
  });
  if (supplierListFilter === "DUE") filtered = filtered.filter(x => x.balance > 0);
  else if (supplierListFilter === "CLEAR") filtered = filtered.filter(x => x.balance <= 0);

  if (!filtered.length) {
    listEl.innerHTML = `<div class="ds-empty-state">
      <span class="ds-empty-icon" aria-hidden="true">🚚</span>
      <div class="ds-empty-title">${allSupps.length ? "No matching suppliers" : "No suppliers added yet"}</div>
      <div class="ds-empty-sub">Track wholesaler bills, part payments (Cash / Online / Credit) &amp; running balance here.</div>
      ${allSupps.length ? "" : `<button type="button" class="ds-empty-cta" onclick="openAddSupplierModal(null)">+ Add Supplier</button>`}
    </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(({ s, purchased, paid, balance, lastBillDate }) => {
    const safeSid = escapeHtml(s.id);
    const metaBits = [];
    if (s.phone) metaBits.push(s.phone);
    if (s.address) metaBits.push(s.address);
    if (s.gstin) metaBits.push(s.gstin);
    if (lastBillDate) metaBits.push(`Last: ${formatDateDDMMYYYY(lastBillDate).slice(0, 5)}`);
    return `
      <div class="khata-row-card v87-supp-card" onclick="openSupplierTxnModal('${safeSid}')">
        <div class="avatar-circle v87-supp-ava">🚚</div>
        <div class="khata-row-main">
          <div class="khata-row-name">${escapeHtml(s.name)}</div>
          <div class="v87-supp-flow-line">
            <span>Liya ₹${Math.round(purchased).toLocaleString("en-IN")}</span>
            <span>•</span>
            <span>Diya ₹${Math.round(paid).toLocaleString("en-IN")}</span>
          </div>
          ${metaBits.length ? `<div class="khata-row-meta">${escapeHtml(metaBits.join(" • "))}</div>` : ""}
        </div>
        <div class="v87-supp-card-right">
          <strong class="v87-supp-bal ${balance > 0 ? "is-due" : "is-clear"}">${balance > 0 ? "₹" + Math.round(balance).toLocaleString("en-IN") : "Clear ✓"}</strong>
          <span class="v87-supp-bal-lbl">${balance > 0 ? "Payable" : "Settled"}</span>
        </div>
      </div>
    `;
  }).join("");
}

export function openAddSupplierModal(suppId = null) {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can manage suppliers.");
    return;
  }
  S.editingSuppId = suppId;
  const titleEl = document.getElementById("addSupplierTitle");
  const saveBtn = document.getElementById("saveSupplierBtn");
  const delBtn = document.getElementById("deleteSupplierBtn");
  const dueWrap = document.getElementById("suppOpeningDueFieldWrap");
  const dueInp = document.getElementById("suppOpeningDueInput");
  const gstInp = document.getElementById("suppGstinInput");
  const addrInp = document.getElementById("suppAddressInput");

  if (suppId) {
    const s = (getShop().suppliers || []).find(x => x.id === suppId);
    if (!s) return;
    if (titleEl) titleEl.innerText = "Edit Supplier";
    if (saveBtn) saveBtn.innerText = "Update Supplier";
    if (delBtn) delBtn.style.display = "block";
    document.getElementById("suppNameInput").value = s.name || "";
    document.getElementById("suppPhoneInput").value = s.phone || "";
    if (addrInp) addrInp.value = s.address || "";
    if (gstInp) gstInp.value = s.gstin || "";
    if (dueWrap) dueWrap.style.display = "none";
    if (dueInp) dueInp.value = s.balance || 0;
  } else {
    if (titleEl) titleEl.innerText = "+ New Supplier";
    if (saveBtn) saveBtn.innerText = "Save Supplier";
    if (delBtn) delBtn.style.display = "none";
    document.getElementById("suppNameInput").value = "";
    document.getElementById("suppPhoneInput").value = "";
    if (addrInp) addrInp.value = "";
    if (gstInp) gstInp.value = "";
    if (dueWrap) dueWrap.style.display = "flex";
    if (dueInp) dueInp.value = "";
  }
  openModal("addSupplierModal");
}

export function saveNewSupplier() {
  const name = toHinglishText((document.getElementById("suppNameInput")?.value || "").trim());
  const phone = (document.getElementById("suppPhoneInput")?.value || "").replace(/\D/g, "").slice(0, 10);
  const address = toHinglishText((document.getElementById("suppAddressInput")?.value || "").trim());
  const gstin = (document.getElementById("suppGstinInput")?.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
  if (!name) {
    document.getElementById("suppNameInput")?.focus();
    return;
  }

  const shop = getShop();
  if (!Array.isArray(shop.suppliers)) shop.suppliers = [];

  if (S.editingSuppId) {
    const s = shop.suppliers.find(x => x.id === S.editingSuppId);
    if (s) {
      s.name = name;
      s.phone = phone;
      s.address = address;
      s.gstin = gstin;
    }
    S.editingSuppId = null;
    saveState();
    closeModal("addSupplierModal");
    renderSuppliersTab();
    if (S.activeSuppId && s && s.id === S.activeSuppId) renderSupplierTxnModal(s);
    playAddChime();
    return;
  }

  const balance = Math.max(0, round2Money(Number(document.getElementById("suppOpeningDueInput")?.value) || 0));
  const ledger = balance > 0 ? [{
    id: "slg_" + Date.now(),
    date: getTodayKey(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type: "PURCHASE_BILL",
    mode: "CREDIT",
    billAmount: balance,
    cashPaid: 0,
    onlinePaid: 0,
    creditAmt: balance,
    amount: balance,
    note: "Opening Balance",
    balAfter: balance
  }] : [];
  shop.suppliers.unshift({ id: "s_" + Date.now(), name, phone, address, gstin, balance, ledger });
  saveState();
  closeModal("addSupplierModal");
  renderSuppliersTab();
  playAddChime();
}

export function requestDeleteEditingSupplier(fromSlider = false) {
  if (!S.editingSuppId) return;
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === S.editingSuppId);
  if (!s) return;
  const doDelete = () => {
    shop.suppliers = (shop.suppliers || []).filter(x => x.id !== s.id);
    S.editingSuppId = null;
    S.activeSuppId = null;
    syncTodayWholesalerCashPaid(shop);
    saveState();
    closeModal("addSupplierModal");
    closeModal("supplierTxnModal");
    renderSuppliersTab();
    renderGalla();
    renderSalesDataSheet();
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
    title: "Delete Supplier?",
    message: `"${s.name}" and its passbook history will be permanently removed.`,
    confirmText: "Delete",
    slideLabel: "Slide to Delete Supplier →",
    danger: true,
    onConfirm: doDelete
  });
}

export function setSupplierTxnTab(tab = "BILL", silent = false) {
  if (!silent) { tapHaptic(); playUiTick(); }
  activeSuppTxnTab = tab === "PAY" ? "PAY" : "BILL";
  document.getElementById("suppModeBillBtn")?.classList.toggle("active", activeSuppTxnTab === "BILL");
  document.getElementById("suppModePayBtn")?.classList.toggle("active", activeSuppTxnTab === "PAY");
  const billPane = document.getElementById("suppBillFormPane");
  const payPane = document.getElementById("suppPayFormPane");
  if (billPane) billPane.style.display = activeSuppTxnTab === "BILL" ? "flex" : "none";
  if (payPane) payPane.style.display = activeSuppTxnTab === "PAY" ? "flex" : "none";
  if (activeSuppTxnTab === "BILL") updateSupplierBillPreview();
  else updateSupplierPayPreview();
}

export function setSupplierBillPayMode(mode = "CREDIT", silent = false) {
  if (!silent) { tapHaptic(); playUiTick(); }
  activeSuppBillPayMode = ["CREDIT", "CASH", "ONLINE", "SPLIT"].includes(mode) ? mode : "CREDIT";
  document.querySelectorAll("#suppBillFormPane .v87-supp-chip").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-bmode") === activeSuppBillPayMode);
  });
  const splitWrap = document.getElementById("suppBillSplitWrap");
  if (splitWrap) splitWrap.style.display = activeSuppBillPayMode === "SPLIT" ? "grid" : "none";
  updateSupplierBillPreview();
}

export function setSupplierPayBalMode(mode = "CASH", silent = false) {
  if (!silent) { tapHaptic(); playUiTick(); }
  activeSuppPayBalMode = ["CASH", "ONLINE", "SPLIT"].includes(mode) ? mode : "CASH";
  document.querySelectorAll("#suppPayFormPane .v87-supp-chip").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-pmode") === activeSuppPayBalMode);
  });
  const singleWrap = document.getElementById("suppPaySingleWrap");
  const splitWrap = document.getElementById("suppPaySplitWrap");
  if (singleWrap) singleWrap.style.display = activeSuppPayBalMode === "SPLIT" ? "none" : "block";
  if (splitWrap) splitWrap.style.display = activeSuppPayBalMode === "SPLIT" ? "grid" : "none";
  updateSupplierPayPreview();
}

export function updateSupplierBillPreview() {
  const prev = document.getElementById("suppBillPreviewLine");
  if (!prev) return;
  const s = (getShop().suppliers || []).find(x => x.id === S.activeSuppId);
  const curBal = Number(s && s.balance) || 0;
  const billAmt = Math.max(0, round2Money(parseFloat(document.getElementById("suppBillTotalInput")?.value) || 0));
  if (billAmt <= 0) {
    prev.style.display = "none";
    return;
  }
  let cashPaid = 0, onlinePaid = 0;
  if (activeSuppBillPayMode === "CASH") cashPaid = billAmt;
  else if (activeSuppBillPayMode === "ONLINE") onlinePaid = billAmt;
  else if (activeSuppBillPayMode === "SPLIT") {
    cashPaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppBillCashInput")?.value) || 0));
    onlinePaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppBillOnlineInput")?.value) || 0));
  }
  const paidNow = round2Money(cashPaid + onlinePaid);
  const creditAdded = round2Money(billAmt - paidNow);
  const newBal = Math.max(0, round2Money(curBal + creditAdded));
  const parts = [];
  if (cashPaid > 0) parts.push(`Cash ₹${cashPaid}`);
  if (onlinePaid > 0) parts.push(`Online ₹${onlinePaid}`);
  if (creditAdded > 0) parts.push(`Credit ₹${creditAdded}`);
  else if (creditAdded < 0) parts.push(`Extra Paid ₹${Math.abs(creditAdded)}`);
  prev.innerHTML = `<span>${parts.join(" • ") || "Full Credit"}</span><strong>New Bal: ₹${newBal.toLocaleString("en-IN")}</strong>`;
  prev.style.display = "flex";
}

export function updateSupplierPayPreview() {
  const prev = document.getElementById("suppPayPreviewLine");
  if (!prev) return;
  const s = (getShop().suppliers || []).find(x => x.id === S.activeSuppId);
  const curBal = Number(s && s.balance) || 0;
  let cashPaid = 0, onlinePaid = 0;
  if (activeSuppPayBalMode === "SPLIT") {
    cashPaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayCashSplitInput")?.value) || 0));
    onlinePaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayOnlineSplitInput")?.value) || 0));
  } else {
    const a = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayAmountInput")?.value) || 0));
    if (activeSuppPayBalMode === "CASH") cashPaid = a;
    else onlinePaid = a;
  }
  const totPay = round2Money(cashPaid + onlinePaid);
  if (totPay <= 0) {
    prev.style.display = "none";
    return;
  }
  const remBal = Math.max(0, round2Money(curBal - totPay));
  const parts = [];
  if (cashPaid > 0) parts.push(`Cash ₹${cashPaid}`);
  if (onlinePaid > 0) parts.push(`Online ₹${onlinePaid}`);
  prev.innerHTML = `<span>Paying ${parts.join(" + ")}</span><strong>Baki: ₹${remBal.toLocaleString("en-IN")}</strong>`;
  prev.style.display = "flex";
}

export function saveSupplierBillEntry() {
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === S.activeSuppId);
  if (!s) return;
  const billInp = document.getElementById("suppBillTotalInput");
  const billAmt = round2Money(parseFloat(billInp?.value) || 0);
  if (!billAmt || billAmt <= 0) {
    billInp?.focus();
    return;
  }

  let cashPaid = 0, onlinePaid = 0;
  if (activeSuppBillPayMode === "CASH") cashPaid = billAmt;
  else if (activeSuppBillPayMode === "ONLINE") onlinePaid = billAmt;
  else if (activeSuppBillPayMode === "SPLIT") {
    cashPaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppBillCashInput")?.value) || 0));
    onlinePaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppBillOnlineInput")?.value) || 0));
  }
  const totalPaidNow = round2Money(cashPaid + onlinePaid);
  const creditAmt = round2Money(billAmt - totalPaidNow);
  const dateVal = document.getElementById("suppBillDateInput")?.value || getTodayKey();
  const note = toHinglishText((document.getElementById("suppBillNoteInput")?.value || "").trim());

  s.balance = Math.max(0, round2Money((Number(s.balance) || 0) + creditAmt));
  if (!Array.isArray(s.ledger)) s.ledger = [];
  s.ledger.unshift({
    id: "slg_" + Date.now() + Math.random().toString(36).slice(2, 5),
    date: dateVal,
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type: "PURCHASE_BILL",
    mode: activeSuppBillPayMode,
    billAmount: billAmt,
    cashPaid,
    onlinePaid,
    creditAmt: Math.max(0, creditAmt),
    amount: billAmt,
    note,
    balAfter: s.balance
  });
  s.ledger = s.ledger.slice(0, 120);

  syncTodayWholesalerCashPaid(shop);
  ["suppBillTotalInput", "suppBillNoteInput", "suppBillCashInput", "suppBillOnlineInput"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  setSupplierBillPayMode("CREDIT", true);
  saveState();
  renderSupplierTxnModal(s);
  renderSuppliersTab();
  renderGalla();
  renderSalesDataSheet();
  playSuccessChord();
  if (cashPaid > 0 && dateVal === getTodayKey()) {
    speak(`Bill ₹${billAmt} saved. ₹${cashPaid} cash deducted from Cash Box.`);
  }
}

export function saveSupplierPaymentEntry() {
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === S.activeSuppId);
  if (!s) return;

  let cashPaid = 0, onlinePaid = 0;
  if (activeSuppPayBalMode === "SPLIT") {
    cashPaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayCashSplitInput")?.value) || 0));
    onlinePaid = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayOnlineSplitInput")?.value) || 0));
  } else {
    const a = Math.max(0, round2Money(parseFloat(document.getElementById("suppPayAmountInput")?.value) || 0));
    if (activeSuppPayBalMode === "CASH") cashPaid = a;
    else onlinePaid = a;
  }
  const totalPay = round2Money(cashPaid + onlinePaid);
  if (!totalPay || totalPay <= 0) {
    (activeSuppPayBalMode === "SPLIT" ? document.getElementById("suppPayCashSplitInput") : document.getElementById("suppPayAmountInput"))?.focus();
    return;
  }

  const dateVal = document.getElementById("suppPayDateInput")?.value || getTodayKey();
  const note = toHinglishText((document.getElementById("suppPayNoteInput")?.value || "").trim());

  s.balance = Math.max(0, round2Money((Number(s.balance) || 0) - totalPay));
  if (!Array.isArray(s.ledger)) s.ledger = [];
  s.ledger.unshift({
    id: "slg_" + Date.now() + Math.random().toString(36).slice(2, 5),
    date: dateVal,
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    type: activeSuppPayBalMode === "CASH" ? "PAY_CASH" : (activeSuppPayBalMode === "ONLINE" ? "PAY_ONLINE" : "PAYMENT"),
    mode: activeSuppPayBalMode,
    billAmount: 0,
    cashPaid,
    onlinePaid,
    creditAmt: 0,
    amount: totalPay,
    note,
    balAfter: s.balance
  });
  s.ledger = s.ledger.slice(0, 120);

  syncTodayWholesalerCashPaid(shop);
  ["suppPayAmountInput", "suppPayNoteInput", "suppPayCashSplitInput", "suppPayOnlineSplitInput"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  updateSupplierPayPreview();
  saveState();
  renderSupplierTxnModal(s);
  renderSuppliersTab();
  renderGalla();
  renderSalesDataSheet();
  playSuccessChord();
  if (cashPaid > 0 && dateVal === getTodayKey()) {
    speak(`Paid ₹${cashPaid} cash to ${s.name}. Cash Box updated.`);
  }
}

export function deleteSupplierLedgerEntry(entryId) {
  if (S.isStaffMode) return;
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === S.activeSuppId);
  if (!s || !Array.isArray(s.ledger)) return;
  const idx = s.ledger.findIndex(x => x.id === entryId);
  if (idx === -1) return;
  const lg = s.ledger[idx];

  openAppConfirmModal({
    title: "Delete Ledger Entry?",
    message: "This will remove the entry and automatically adjust supplier balance & today's Cash Box.",
    confirmText: "Delete",
    danger: true,
    onConfirm: () => {
      const isBill = lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL";
      if (isBill) {
        const bAmt = Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0;
        const paidNow = (Number(lg.cashPaid) || 0) + (Number(lg.onlinePaid) || 0);
        const creditAdded = round2Money(bAmt - paidNow);
        s.balance = Math.max(0, round2Money((Number(s.balance) || 0) - creditAdded));
      } else {
        const pAmt = Number(lg.amount) || ((Number(lg.cashPaid) || 0) + (Number(lg.onlinePaid) || 0));
        s.balance = Math.max(0, round2Money((Number(s.balance) || 0) + pAmt));
      }
      s.ledger.splice(idx, 1);
      syncTodayWholesalerCashPaid(shop);
      saveState();
      renderSupplierTxnModal(s);
      renderSuppliersTab();
      renderGalla();
      renderSalesDataSheet();
      playUndoTone();
    }
  });
}

export function shareSupplierStatementWhatsApp() {
  const shop = getShop();
  const s = (shop.suppliers || []).find(x => x.id === S.activeSuppId);
  if (!s) return;
  const stats = computeSupplierTotals(s);
  const recent = (s.ledger || []).slice(0, 8).map(lg => {
    const dt = formatDateDDMMYYYY(lg.date).slice(0, 5);
    const isBill = lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL";
    if (isBill) {
      const bAmt = Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0;
      const parts = [];
      if ((lg.cashPaid || 0) > 0) parts.push(`Cash ₹${lg.cashPaid}`);
      if ((lg.onlinePaid || 0) > 0) parts.push(`Online ₹${lg.onlinePaid}`);
      if ((lg.creditAmt || 0) > 0) parts.push(`Credit ₹${lg.creditAmt}`);
      return `• ${dt}: Bill ₹${bAmt}${parts.length ? " (" + parts.join(", ") + ")" : ""}${lg.note ? " - " + lg.note : ""} | Bal ₹${lg.balAfter}`;
    }
    return `• ${dt}: Paid ₹${lg.amount} (${lg.mode || "PAY"})${lg.note ? " - " + lg.note : ""} | Bal ₹${lg.balAfter}`;
  });
  const lines = [
    `🚚 *${shop.name} — Supplier Statement*`,
    `Party: *${s.name}*${s.gstin ? ` (${s.gstin})` : ""}`,
    `Total Purchased: ₹${stats.purchased} | Paid: ₹${stats.paid}`,
    `*Balance Payable: ₹${stats.balance}*`,
    ...(recent.length ? ["", "*Recent Entries:*", ...recent] : [])
  ];
  const ph = String(s.phone || "").replace(/\D/g, "");
  safeOpenExternal(`https://wa.me/${ph.length === 10 ? "91" + ph : ""}?text=${encodeURIComponent(lines.join("\n"))}`);
}

export function renderSupplierTxnModal(s) {
  if (!s) return;
  const stats = computeSupplierTotals(s);
  document.getElementById("suppTxnTitle").innerText = s.name;
  const subEl = document.getElementById("suppTxnMetaSub");
  if (subEl) {
    const bits = [s.phone, s.address, s.gstin].filter(Boolean);
    subEl.innerText = bits.length ? bits.join(" • ") : "Wholesaler / Vendor Account";
  }
  const pEl = document.getElementById("suppTxnPurchasedDisplay");
  const pdEl = document.getElementById("suppTxnPaidDisplay");
  const balEl = document.getElementById("suppTxnBalDisplay");
  if (pEl) pEl.innerText = "₹ " + Math.round(stats.purchased).toLocaleString("en-IN");
  if (pdEl) pdEl.innerText = "₹ " + Math.round(stats.paid).toLocaleString("en-IN");
  if (balEl) balEl.innerText = "₹ " + Math.round(stats.balance).toLocaleString("en-IN");

  const callBtn = document.getElementById("suppCallBtn");
  if (callBtn) callBtn.style.display = (s.phone && s.phone.length >= 10) ? "inline-flex" : "none";

  const ledger = Array.isArray(s.ledger) ? s.ledger : [];
  const cntEl = document.getElementById("suppLedgerCount");
  if (cntEl) cntEl.innerText = `${ledger.length} ${ledger.length === 1 ? "entry" : "entries"}`;

  const listEl = document.getElementById("suppLedgerList");
  if (listEl) {
    listEl.innerHTML = ledger.length === 0
      ? `<div class="parchi-empty" style="padding:14px 8px;">No bills or payments recorded yet.</div>`
      : ledger.map(lg => {
        const isBill = lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL";
        const safeId = escapeHtml(lg.id || "");
        let title = "";
        let subSplit = "";
        let amtStr = "";
        if (isBill) {
          const bAmt = Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0;
          title = lg.note ? `Purchase Bill • ${lg.note}` : "Purchase Bill";
          const sp = [];
          if ((lg.cashPaid || 0) > 0) sp.push(`Cash ₹${lg.cashPaid}`);
          if ((lg.onlinePaid || 0) > 0) sp.push(`Online ₹${lg.onlinePaid}`);
          const cr = lg.creditAmt !== undefined ? lg.creditAmt : Math.max(0, round2Money(bAmt - (lg.cashPaid || 0) - (lg.onlinePaid || 0)));
          if (cr > 0) sp.push(`Credit ₹${cr}`);
          subSplit = sp.join(" • ") || "Full Credit";
          amtStr = `+₹${bAmt}`;
        } else {
          const modeLbl = lg.mode === "SPLIT" ? "Split Paid" : (lg.type === "PAY_CASH" || lg.mode === "CASH" ? "Cash Paid" : "Online Paid");
          title = lg.note ? `${modeLbl} • ${lg.note}` : modeLbl;
          const sp = [];
          if ((lg.cashPaid || 0) > 0) sp.push(`Cash ₹${lg.cashPaid}`);
          if ((lg.onlinePaid || 0) > 0) sp.push(`Online ₹${lg.onlinePaid}`);
          subSplit = sp.length > 1 ? sp.join(" + ") : "";
          amtStr = `−₹${lg.amount}`;
        }
        return `
          <div class="ledger-row v87-supp-ledger-row">
            <div class="ledger-row-left">
              <div class="ledger-row-title">${escapeHtml(title)}</div>
              <div class="ledger-row-date">${escapeHtml(formatDateDDMMYYYY(lg.date))}${subSplit ? ` • <span class="v87-split-meta">${escapeHtml(subSplit)}</span>` : ""}</div>
            </div>
            <div class="ledger-row-right">
              <div style="display:flex; align-items:center; gap:6px;">
                <span class="ledger-amt ${isBill ? "debit" : "credit"}">${amtStr}</span>
                ${safeId ? `<button type="button" class="v87-lg-del-btn" onclick="deleteSupplierLedgerEntry('${safeId}')" title="Delete Entry" aria-label="Delete Entry">✕</button>` : ""}
              </div>
              <span class="ledger-bal-after">Bal ₹${Math.round(lg.balAfter || 0).toLocaleString("en-IN")}</span>
            </div>
          </div>
        `;
      }).join("");
  }
}

export function openSupplierTxnModal(id) {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can access supplier ledger.");
    return;
  }
  S.activeSuppId = id;
  const s = (getShop().suppliers || []).find(x => x.id === id);
  if (!s) return;
  const today = getTodayKey();
  const bd = document.getElementById("suppBillDateInput");
  const pd = document.getElementById("suppPayDateInput");
  if (bd) bd.value = today;
  if (pd) pd.value = today;
  ["suppBillTotalInput", "suppBillNoteInput", "suppBillCashInput", "suppBillOnlineInput", "suppPayAmountInput", "suppPayNoteInput", "suppPayCashSplitInput", "suppPayOnlineSplitInput"].forEach(fid => {
    const el = document.getElementById(fid);
    if (el) el.value = "";
  });
  setSupplierBillPayMode("CREDIT", true);
  setSupplierPayBalMode("CASH", true);
  setSupplierTxnTab("BILL", true);
  renderSupplierTxnModal(s);
  openModal("supplierTxnModal");
}

export function callActiveSupplier() {
  const s = (getShop().suppliers || []).find(x => x.id === S.activeSuppId);
  if (!s || !s.phone || s.phone.length < 10) return;
  window.location.href = `tel:+91${s.phone}`;
}

export function editActiveSupplier() {
  if (!S.activeSuppId) return;
  openAddSupplierModal(S.activeSuppId);
}

export function exportSuppliersVcf() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can export supplier contacts.");
    return;
  }
  const shop = getShop();
  const validSupps = (shop.suppliers || []).filter(s => String(s.phone || "").replace(/\D/g, "").length === 10);
  if (!validSupps.length) {
    playUndoTone();
    speak("No suppliers with valid 10-digit mobile numbers to export.");
    return;
  }
  const vcfContent = validSupps.map(s => {
    const cleanName = String(s.name || "Supplier").replace(/[\r\n;]/g, " ");
    const cleanAddr = String(s.address || "").replace(/[\r\n;]/g, " ");
    const cleanShop = String(shop.name || "Store").replace(/[\r\n;]/g, " ");
    const noteParts = [`${cleanShop} Supplier`];
    if (s.gstin) noteParts.push(`GSTIN: ${s.gstin}`);
    if (cleanAddr) noteParts.push(`Addr: ${cleanAddr}`);
    return `BEGIN:VCARD\nVERSION:3.0\nFN:DS Supplier - ${cleanName}\nTEL;TYPE=CELL:+91${String(s.phone).replace(/\D/g, "")}\nNOTE:${noteParts.join(" | ")}\nEND:VCARD`;
  }).join("\n");
  const blob = new Blob([vcfContent], { type: "text/vcard" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(shop.name || "Store").replace(/[^a-zA-Z0-9]+/g, "_")}_Suppliers.vcf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  playSuccessChord();
  speak(`${validSupps.length} supplier contacts exported.`);
}

export function shareAllSuppliersSummaryWhatsApp() {
  const shop = getShop();
  const supps = Array.isArray(shop.suppliers) ? shop.suppliers : [];
  if (!supps.length) {
    playUndoTone();
    speak("No suppliers added yet.");
    return;
  }
  let totP = 0, totPd = 0, totDue = 0;
  const rows = supps.map(s => {
    const st = computeSupplierTotals(s);
    totP += st.purchased;
    totPd += st.paid;
    totDue += st.balance;
    return `• ${s.name}: Liya ₹${Math.round(st.purchased)} | Diya ₹${Math.round(st.paid)} | Baki ₹${Math.round(st.balance)}`;
  });
  const lines = [
    `🚚 *${shop.name} — Suppliers Payable Summary*`,
    `Suppliers: ${supps.length} | Purchased: ₹${Math.round(totP)} | Paid: ₹${Math.round(totPd)}`,
    `*Total Payable: ₹${Math.round(totDue)}*`,
    "",
    ...rows.slice(0, 20)
  ];
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(lines.join("\n"))}`);
}

export function shareCustomersCreditSummaryWhatsApp() {
  const shop = getShop();
  const custs = Array.isArray(shop.customers) ? shop.customers : [];
  const dueCusts = custs.filter(c => (Number(c.balance) || 0) > 0);
  const totDue = round2Money(dueCusts.reduce((s, c) => s + (Number(c.balance) || 0), 0));
  const totBilled = round2Money(custs.reduce((s, c) => s + (Number(c.totalSpend) || 0), 0));
  const lines = [
    `📒 *${shop.name} — Customer Credit Summary*`,
    `Customers: ${custs.length} (${dueCusts.length} with credit) | Total Billed: ₹${Math.round(totBilled)}`,
    `*Total Receivable: ₹${Math.round(totDue)}*`,
    ...(dueCusts.length ? ["", ...dueCusts.slice(0, 20).map(c => `• ${c.name}${c.phone ? " (" + c.phone + ")" : ""}: ₹${Math.round(c.balance)}`)] : [])
  ];
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(lines.join("\n"))}`);
}

// Legacy compatibility wrapper
export function updateSupplierBalance(type) {
  if (type === "ADD_BILL") saveSupplierBillEntry();
  else saveSupplierPaymentEntry();
}

/* ==================== KHARCHA BOOK (PERSISTENT DAILY EXPENSES) ==================== */
export function openAddExpenseModal() {
  if (S.isStaffMode) {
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

export function selectExpenseCategory(cat, silent = false) {
  if (!silent) playUiTick();
  selectedExpenseCategory = cat;
  document.querySelectorAll("#expenseCatChips .sales-chip").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-cat") === cat);
  });
}

export function saveNewExpense() {
  if (S.isStaffMode) {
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
  renderShopDashboardWidgets();
  renderGalla();
  renderSalesDataSheet();
  playAddChime();
}

export function deleteExpenseEntry(expId) {
  if (S.isStaffMode) {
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
      renderShopDashboardWidgets();
      renderGalla();
      renderSalesDataSheet();
      playUndoTone();
    }
  });
}

/* ==================== GALLA MATCH & CLEAN DAY ARCHIVE ==================== */
export function computeExpectedGallaCash(shop = getShop()) {
  const opening = Number(shop.openingCashToday) || 0;
  const cashSale = Number(shop.cashToday) || 0;
  const cashVasooli = Number(shop.cashVasooliToday) || 0;
  const expenses = getTodayExpensesTotal(shop);
  const suppCash = Number(shop.wholesalerCashPaidToday) || 0;
  // Preserve genuine negative cash-flow deficit instead of clamping silently to 0
  const expected = Math.round(opening + cashSale + cashVasooli - expenses - suppCash);
  return { opening, cashSale, cashVasooli, expenses, suppCash, expected };
}

export function renderGalla() {
  const shop = getShop();
  const list = Array.isArray(shop.expensesToday) ? shop.expensesToday : [];
  const expTot = getTodayExpensesTotal(shop);

  const addExpBtn = document.getElementById("gallaAddExpBtn");
  if (addExpBtn) addExpBtn.style.display = S.isStaffMode ? "none" : "inline-flex";

  const badge = document.getElementById("gallaKharchaTotalBadge");
  if (badge) {
    badge.innerText = list.length === 0
      ? `₹ 0 • View & manage in My Shop →`
      : `₹ ${expTot.toLocaleString("en-IN")} (${list.length}) • View in My Shop →`;
  }
  const listEl = document.getElementById("gallaExpensesList");
  if (listEl) {
    listEl.style.display = "none";
    listEl.innerHTML = "";
  }

  const closeBox = document.getElementById("gallaCloseDayBox");
  const lockNote = document.getElementById("gallaStaffLockNote");
  if (closeBox) closeBox.style.display = S.isStaffMode ? "none" : "flex";
  if (lockNote) lockNote.style.display = S.isStaffMode ? "block" : "none";

  calcGalla();
}

export function calcGalla() {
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

export function sendGallaReportToBusinessNumber() {
  const shop = getShop();
  const g = computeExpectedGallaCash(shop);
  const left = Math.max(0, Number(document.getElementById("gallaNextOpeningInput")?.value || 0));
  const expStr = g.expected < 0 ? `-₹${Math.abs(g.expected)}` : `₹${g.expected}`;
  const msg = `💰 *${shop.name} - Cash Box Report*\nOpening: ₹${g.opening} | Cash Sale: ₹${g.cashSale}\nCollections: ₹${g.cashVasooli} | Expenses: ₹${g.expenses}\nExpected: ${expStr} | Counted: ₹${lastGallaCounted}\nTomorrow Opening: ₹${left}`;
  safeOpenExternal(`https://wa.me/${getOwnerWaPrefix()}?text=${encodeURIComponent(msg)}`);
}

export function executeCloseDayAndRollover(leftCash) {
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
      discountsTotal: extra.discountsTotal,
      bills: (shop.billsToday || []).slice(0, 60).map(b => ({
        id: b.id, billNo: b.billNo, isGst: !!b.isGst, buyerName: b.buyerName || "",
        buyerGstin: b.buyerGstin || "", customerName: b.customerName || "Walk-in",
        customerPhone: b.customerPhone || "", total: b.total, mode: b.mode,
        time: b.time, createdAt: b.createdAt, itemsCount: (b.items || []).length,
        archived: true
      }))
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

export function requestCloseDayAndRollover() {
  if (S.isStaffMode) {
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

export function closeDayAndRollover() {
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
      "• Online WhatsApp Store + Supplier Ledger"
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

let selectedPlanTierForModal = "Starter";
let selectedPlanCycleForModal = "MONTHLY";
let latestProRataCalc = null;

export function setPlanModalStep(step = "OVERVIEW") {
  const s1 = document.getElementById("planDetailStepOverview");
  const s2 = document.getElementById("planDetailStepUpiPay");
  if (s1) s1.style.display = step === "OVERVIEW" ? "flex" : "none";
  if (s2) s2.style.display = step === "PAY" ? "flex" : "none";
}

export function selectPlanBillingCycle(cycle) {
  playUiTick();
  selectedPlanCycleForModal = ["MONTHLY", "QUARTERLY", "YEARLY"].includes(cycle) ? cycle : "MONTHLY";
  renderPlanModalPricingAndProRata();
}

function renderPlanModalPricingAndProRata() {
  const cfg = getActivePlatformConfig();
  const tier = selectedPlanTierForModal;
  const cycle = selectedPlanCycleForModal;
  const planObj = (cfg.plans && cfg.plans[tier]) || PLAN_CATALOG[tier] || {};
  const shop = getShop();
  const calc = computeProRataPlanUpgrade(shop, tier, cycle);
  latestProRataCalc = calc;

  ["Monthly", "Quarterly", "Yearly"].forEach(lbl => {
    const btn = document.getElementById("planCycle" + lbl + "Btn");
    if (btn) btn.classList.toggle("active", lbl.toUpperCase() === cycle);
  });

  const mRate = getPlatformPlanRate(tier, "MONTHLY");
  const qRate = getPlatformPlanRate(tier, "QUARTERLY");
  const yRate = getPlatformPlanRate(tier, "YEARLY");
  const staffLim = getPlatformPlanStaffLimit(tier);

  document.getElementById("planDetailTitle").innerText = `${planObj.title || (tier + " Plan")} (${staffLim} Staff)`;
  document.getElementById("planDetailPricing").innerText = `₹${mRate}/mo • ₹${qRate}/qtr • ₹${yRate}/yr`;

  const prBox = document.getElementById("planProRataBox");
  if (prBox) {
    if (calc.unusedCredit > 0 || calc.mode === "RENEW") {
      prBox.style.display = "flex";
      prBox.innerHTML = `
        <div class="v104-pr-row"><span>New Plan (${cycle.toLowerCase()} • ${calc.cycleDays}d)</span><strong>₹${calc.grossPrice}</strong></div>
        ${calc.unusedCredit > 0 ? `<div class="v104-pr-row is-credit"><span>Existing ${escapeHtml(shop.planTier)} Credit (${calc.remainingDays}d left)</span><strong>−₹${calc.unusedCredit}</strong></div>` : ""}
        <div class="v104-pr-row is-net"><span>Net Payable Due</span><strong>₹${calc.netPayable}</strong></div>
        <div class="v104-pr-note">${escapeHtml(calc.explanation)}</div>
      `;
    } else {
      prBox.style.display = "none";
      prBox.innerHTML = "";
    }
  }

  const feats = Array.isArray(planObj.features) && planObj.features.length
    ? planObj.features
    : (PLAN_CATALOG[tier] ? PLAN_CATALOG[tier].features : []);
  document.getElementById("planDetailFeaturesList").innerHTML = feats
    .map(line => `<div class="list-card" style="padding:8px 11px;"><span>${escapeHtml(line.startsWith("•") ? line : "• " + line)}</span></div>`)
    .join("");

  const btn = document.getElementById("confirmActivatePlanBtn");
  if (btn) {
    btn.innerText = calc.netPayable > 0
      ? `Pay ₹${calc.netPayable} & Upgrade`
      : `Switch Plan (₹0 Due)`;
    btn.onclick = () => openPlanUpiPaymentStep();
  }
}

export function openPlanDetailsModal(tierKey) {
  if (!PLAN_CATALOG[tierKey]) return;
  selectedPlanTierForModal = tierKey;
  selectedPlanCycleForModal = "MONTHLY";
  setPlanModalStep("OVERVIEW");
  renderPlanModalPricingAndProRata();
  openModal("planDetailsModal");
}

export function openPlanUpiPaymentStep() {
  tapHaptic();
  playUiTick();
  const cfg = getActivePlatformConfig();
  const pay = cfg.payment || {};
  const shop = getShop();
  const tier = selectedPlanTierForModal;
  const cycle = selectedPlanCycleForModal;
  const calc = latestProRataCalc || computeProRataPlanUpgrade(shop, tier, cycle);

  // Offline / Local Demo Mode (no Firebase configured): allow instant local sandbox switch
  if (!S.db || !isOwnerFirebaseAuthed()) {
    closeModal("planDetailsModal");
    activateSubscriptionPlan(tier, calc.newTotalDays, getPlatformPlanStaffLimit(tier), cycle, calc.grossPrice);
    return;
  }

  document.getElementById("planPayStepLabel").innerText = `${tier} (${cycle.toLowerCase()}) • Due Amount`;
  document.getElementById("planPayNetAmount").innerText = `₹${calc.netPayable}`;
  const noteEl = document.getElementById("planPayCreditNote");
  if (noteEl) {
    if (calc.unusedCredit > 0) {
      noteEl.style.display = "block";
      noteEl.innerText = `Plan ₹${calc.grossPrice} − Existing Credit ₹${calc.unusedCredit} = ₹${calc.netPayable} due`;
    } else {
      noteEl.style.display = "none";
    }
  }

  const upiId = String(pay.upiId || "").trim();
  const upiName = String(pay.upiName || "DukaanSathi").trim();
  const customQr = String(pay.qrImageDataUrl || "").trim();
  const qrImg = document.getElementById("planAdminQrImg");
  const fbBox = document.getElementById("planQrFallbackBox");
  const upiTxt = document.getElementById("planAdminUpiText");
  const copyBtn = document.getElementById("planCopyUpiBtn");
  const openUpiA = document.getElementById("planOpenUpiAppLink");

  if (upiTxt) upiTxt.innerText = upiId ? `UPI: ${upiId}` : "UPI: Scan QR below";
  if (copyBtn) copyBtn.style.display = upiId ? "inline-flex" : "none";

  const txnNote = `DukaanSathi ${tier} ${shop.name || ""}`.slice(0, 42);
  const upiUri = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${encodeURIComponent(String(calc.netPayable))}&cu=INR&tn=${encodeURIComponent(txnNote)}`
    : "";

  if (openUpiA) {
    if (upiUri && calc.netPayable > 0) {
      openUpiA.href = upiUri;
      openUpiA.style.display = "inline-flex";
    } else {
      openUpiA.style.display = "none";
    }
  }

  if (qrImg && fbBox) {
    if (customQr) {
      qrImg.src = customQr;
      qrImg.style.display = "block";
      fbBox.style.display = "none";
    } else if (upiUri) {
      const dynQr = generateOfflineQrDataUrl(upiUri, 220, "M", 3);
      if (dynQr) {
        qrImg.src = dynQr;
        qrImg.style.display = "block";
        fbBox.style.display = "none";
      } else {
        qrImg.style.display = "none";
        fbBox.style.display = "block";
      }
    } else {
      qrImg.style.display = "none";
      fbBox.style.display = "block";
    }
  }

  const utrInp = document.getElementById("planPaymentUtrInput");
  if (utrInp) utrInp.value = "";
  setPlanModalStep("PAY");
}

export async function copyPlanAdminUpiId() {
  const cfg = getActivePlatformConfig();
  const upiId = String((cfg.payment && cfg.payment.upiId) || "").trim();
  if (!upiId) return;
  try { await navigator.clipboard.writeText(upiId); } catch (e) {}
  playAddChime();
  const btn = document.getElementById("planCopyUpiBtn");
  if (btn) { btn.innerText = "Copied!"; setTimeout(() => { btn.innerText = "Copy"; }, 1800); }
}

export async function submitPlanPaymentForApproval() {
  const shop = getShop();
  const tier = selectedPlanTierForModal;
  const cycle = selectedPlanCycleForModal;
  const calc = latestProRataCalc || computeProRataPlanUpgrade(shop, tier, cycle);
  const utr = (document.getElementById("planPaymentUtrInput")?.value || "").trim();
  const cfg = getActivePlatformConfig();
  const supportPh = String((cfg.payment && cfg.payment.supportPhone) || "").replace(/\D/g, "").slice(-10);

  if (calc.netPayable > 0 && utr.length < 4) {
    playErrorThump();
    speak("Kripya payment ke baad UTR ya transaction reference number daalein.");
    document.getElementById("planPaymentUtrInput")?.focus();
    return;
  }

  const btn = document.getElementById("planSubmitPayBtn");
  if (btn) { btn.disabled = true; btn.innerText = "Submitting..."; }

  try {
    const uid = S.auth && S.auth.currentUser ? S.auth.currentUser.uid : "";
    const reqObj = {
      uid,
      storeName: shop.name || "My Store",
      ownerPhone: S.OWNER_PHONE || "",
      currentPlan: shop.planTier || "TRIAL",
      targetPlan: tier,
      cycle,
      cycleDays: calc.cycleDays,
      grossAmount: calc.grossPrice,
      proRataCredit: calc.unusedCredit,
      netPayable: calc.netPayable,
      utr: utr || (calc.netPayable === 0 ? "PRO_RATA_CREDIT" : ""),
      status: "PENDING",
      createdAt: new Date().toISOString()
    };

    if (S.db && uid) {
      await S.db.collection("payment_requests").doc("req_" + Date.now()).set(reqObj);
      syncAdminStoreSummary();
    }

    S.pendingPaymentRequest = reqObj;
    try { localStorage.setItem("dukaanPendingPayReq", JSON.stringify(reqObj)); } catch (e) {}
    closeModal("planDetailsModal");
    renderProfileModal();
    playSuccessChord();
    speak("Payment request submit ho gayi hai. Admin confirm karte hi plan active ho jayega.");

    if (supportPh.length === 10) {
      const waMsg = `Hi DukaanSathi Admin, maine ${tier} Plan (${cycle}) ke liye ₹${calc.netPayable} pay kar diya hai.\nStore: ${shop.name}\nMobile: ${S.OWNER_PHONE}\nUTR: ${reqObj.utr}\nPlease approve & activate.`;
      openAppConfirmModal({
        title: "Payment Request Submitted",
        message: `Aapki ₹${calc.netPayable} payment request Super Admin ko bhej di gayi hai. Jaldi approval ke liye WhatsApp par bhi notify karein?`,
        confirmText: "Notify on WhatsApp",
        onConfirm: () => safeOpenExternal(`https://wa.me/91${supportPh}?text=${encodeURIComponent(waMsg)}`)
      });
    }
  } catch (e) {
    playErrorThump();
    speak("Request submit nahi ho paayi. Internet check karein.");
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = "I Have Paid — Submit"; }
  }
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
  AI_VISION: {
    title: "Offline AI Product Scanner (MobileNetV3-Large)",
    body: "<b>MobileNetV3-Large (Full 1280-Dim + 2-View):</b> High-accuracy mobile GPU vision model saved permanently offline. Automatically indexes 2 scale views + position-invariant HSV color per photo for instant auto-add, fast suggestions, and reliable new-product detection.<br><br><b>MobileNet Lite:</b> Ultra-light ~3 MB fallback for very old or low-RAM phones.",
    voice: "MobileNetV3 Large runs smoothly offline on your phone GPU to recognize products accurately without lag."
  },
  CLOUD_AI: {
    title: "Optional Cloud Voice Fallback",
    body: "<b>Noisy Shop Voice (Groq Whisper / Sarvam):</b> Quick Tap stays 100% free browser speech. Press &amp; Hold mic uses WebRTC Noise Suppression and transcribes cleanly in loud shops.",
    voice: "Optional Cloud Voice fallback helps transcribe noisy shop voice cleanly using Groq Whisper or Sarvam."
  }
};

export async function saveAiVisionEngineSetting() {
  const shop = getShop();
  const sel = document.getElementById("aiVisionEngineSelect");
  const pref = sel ? sel.value : "MNV3_LARGE";
  shop.aiVisionEngine = ["MNV3_LARGE", "MOBILENET_LITE"].includes(pref) ? pref : "MNV3_LARGE";
  saveState();
  await resetAiVisionEngineState();
  renderProfileModal();
  playAddChime();
  ensureAiVisionModelLoaded().then(async (model) => {
    if (model) await backfillProductVisualEmbeddings();
    updateAiVisionSettingsStatusUi();
  });
}

export async function preloadAiVisionModel() {
  if (S.aiVisionDownloading) return;
  tapHaptic();
  playUiTick();
  const shop = getShop();
  if (shop.aiVisionEngine !== "MNV3_LARGE") {
    shop.aiVisionEngine = "MNV3_LARGE";
    saveState();
  }
  const alreadyCached = await checkAiModelOfflineCache();
  if (!alreadyCached && !navigator.onLine) {
    playErrorThump();
    speak("Connect to internet once to download the offline MobileNetV3 AI model.");
    return;
  }
  await resetAiVisionEngineState();
  const model = await ensureAiVisionModelLoaded();
  if (model && S.aiVisionEngineActive === "mnv3-large") {
    await backfillProductVisualEmbeddings();
    playSuccessChord();
    speak("MobileNetV3 Large offline AI scanner is ready and saved on this phone.");
  } else {
    playUndoTone();
    speak("MobileNet fallback is active.");
  }
  updateAiVisionSettingsStatusUi();
}

export function saveCloudAiSettings() {
  const shop = getShop();
  const sel = document.getElementById("cloudVoiceModeSelect");
  const mode = sel ? sel.value : "OFF";
  shop.cloudVoiceMode = ["OFF", "AUTO", "GROQ", "SARVAM"].includes(mode) ? mode : "OFF";
  saveState();
  renderProfileModal();
  playAddChime();
}



export function openFeatureInfo(key) {
  const g = FEATURE_INFO_GUIDES[key];
  if (!g) return;
  document.getElementById("featureInfoTitle").innerText = g.title;
  document.getElementById("featureInfoBody").innerHTML = g.body;
  document.getElementById("featureInfoSpeakBtn").onclick = () => speak(g.voice);
  openModal("featureInfoModal");
}

export function openProfileModal(tab = "PLAN") {
  // In Staff Mode, tapping header opens Unified Owner PIN Lock so Malik can switch back to Owner Mode
  if (S.isStaffMode) {
    showPinOverlay("Enter 4-Digit Owner PIN to unlock Owner Mode", "OWNER");
    return;
  }
  S.isStaffCodeRevealed = false;
  S.isUpiPinEditorOpen = false;
  S.isCloudBackupEditorOpen = false;
  S.isBillChargesEditorOpen = false;
  // Render data and activate tab BEFORE opening modal so there is ZERO blank flash or jump!
  renderProfileModal();
  switchProfileTab(tab, true);
  openModal("profileModal");
  syncSubscriptionFromServer(false);
}

export function switchProfileTab(tab, silent = false) {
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

export function toggleSoundMuteMinimal() {
  S.isAudioMuted = !S.isAudioMuted;
  localStorage.setItem("dukaanAudioMuted", String(S.isAudioMuted));
  if (S.isAudioMuted && "speechSynthesis" in window) window.speechSynthesis.cancel();
  else if (!S.isAudioMuted) playAddChime();
  renderProfileModal();
}

export function toggleOnlineOrderMinimal() {
  const shop = getShop();
  shop.onlineOrdersEnabled = !shop.onlineOrdersEnabled;
  saveState();
  renderTopHeader();
  renderProfileModal();
  playUiTick();
}

export function toggleUpiPinEditor() {
  playUiTick();
  S.isUpiPinEditorOpen = !S.isUpiPinEditorOpen;
  const el = document.getElementById("upiPinEditorBox");
  if (el) el.style.display = S.isUpiPinEditorOpen ? "flex" : "none";
  if (S.isUpiPinEditorOpen) {
    setTimeout(() => document.getElementById("profilePinInput")?.focus(), 80);
  }
}

export function toggleCloudBackupEditor() {
  playUiTick();
  S.isCloudBackupEditorOpen = !S.isCloudBackupEditorOpen;
  const el = document.getElementById("cloudBackupEditorBox");
  if (el) el.style.display = S.isCloudBackupEditorOpen ? "flex" : "none";
}

export function toggleRevealStaffCode() {
  playUiTick();
  const shop = getShop();
  const today = getTodayKey();
  if (!shop.staffCode || shop.staffCodeDate !== today) {
    speak("Pehle aaj ka code banane ke liye Generate Code dabayein.");
    return;
  }
  S.isStaffCodeRevealed = !S.isStaffCodeRevealed;
  renderProfileModal();
}

export function renderProfileModal() {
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
    const phonePart = S.OWNER_PHONE ? `${escapeHtml(S.OWNER_PHONE)} • ` : "";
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
    const pEl = document.getElementById("planPrice" + tier);
    const mEl = document.getElementById("planMeta" + tier);
    const moRate = getPlatformPlanRate(tier, "MONTHLY");
    const yrRate = getPlatformPlanRate(tier, "YEARLY");
    const stLim = getPlatformPlanStaffLimit(tier);
    if (pEl) pEl.innerText = `₹${moRate}`;
    if (mEl) mEl.innerText = tier === "Business" ? `${stLim} Staff + GST` : `${stLim} Staff • ₹${yrRate}/yr`;
  });

  // Show Pending Verification Badge if user recently submitted a UPI payment request
  const pendBox = document.getElementById("planPendingPayNotice");
  const pendTxt = document.getElementById("planPendingPayText");
  if (pendBox && pendTxt) {
    let pend = S.pendingPaymentRequest;
    if (!pend) {
      try { pend = JSON.parse(localStorage.getItem("dukaanPendingPayReq") || "null"); } catch (e) { pend = null; }
    }
    if (pend && shop.planTier === pend.targetPlan && shop.subscriptionActive && shop.planTier !== "TRIAL") {
      pend = null;
      S.pendingPaymentRequest = null;
      try { localStorage.removeItem("dukaanPendingPayReq"); } catch (e) {}
    }
    if (pend) {
      pendBox.style.display = "flex";
      pendTxt.innerText = `${pend.targetPlan} (₹${pend.netPayable}) — Waiting for Admin Approval`;
    } else {
      pendBox.style.display = "none";
    }
  }

  // Minimal Sound Pill Toggle (Matches Online Order & Loyalty Points)
  const sndOn = !S.isAudioMuted;
  const sndStrip = document.getElementById("soundSettingStrip");
  const sndBtn = document.getElementById("soundMuteIconBtn");
  const sndLabel = document.getElementById("soundMuteLabelText");
  applyColorPaletteUI();
  const langSel = document.getElementById("appLanguageSelect");
  if (langSel) langSel.value = S.activeAppLang;
  if (sndStrip) sndStrip.className = "setting-row-modern stacked" + (sndOn ? "" : " is-off");
  if (sndBtn) {
    sndBtn.className = "state-pill-toggle" + (sndOn ? " is-on" : "");
    sndBtn.innerText = sndOn ? "ON" : "OFF";
  }
  if (sndLabel) {
    sndLabel.innerText = t("set_sound", "Sound");
    sndLabel.style.color = "";
  }
  const beepRow = document.getElementById("beepVolumeRow");
  if (beepRow) beepRow.style.display = sndOn ? "flex" : "none";
  const curBeepVol = ["LOW", "MEDIUM", "HIGH"].includes(shop.beepVolume)
    ? shop.beepVolume
    : (["LOW", "MEDIUM", "HIGH"].includes(localStorage.getItem("dukaanBeepVolume")) ? localStorage.getItem("dukaanBeepVolume") : "MEDIUM");
  document.getElementById("beepVolLowBtn")?.classList.toggle("active", curBeepVol === "LOW");
  document.getElementById("beepVolMedBtn")?.classList.toggle("active", curBeepVol === "MEDIUM");
  document.getElementById("beepVolHighBtn")?.classList.toggle("active", curBeepVol === "HIGH");
  const toneRow = document.getElementById("scannerToneRow");
  if (toneRow) toneRow.style.display = sndOn ? "flex" : "none";
  const toneSel = document.getElementById("scannerToneSelect");
  if (toneSel) toneSel.value = getScannerTone();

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
  const gstApiInp = document.getElementById("shopGstApiKeyInput");
  if (gstApiInp) gstApiInp.value = shop.gstApiKey || "";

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
  if (upiBox) upiBox.style.display = S.isUpiPinEditorOpen ? "flex" : "none";

  // Cloud & Backup Summary
  const owPhInp = document.getElementById("ownerPhoneInput");
  if (owPhInp) owPhInp.value = S.OWNER_PHONE;
  const cloudSum = document.getElementById("cloudBackupSummaryText");
  if (cloudSum) cloudSum.innerText = S.OWNER_PHONE ? `Mobile: ${S.OWNER_PHONE}` : "Link mobile number for cloud sync";
  const cloudBox = document.getElementById("cloudBackupEditorBox");
  if (cloudBox) cloudBox.style.display = S.isCloudBackupEditorOpen ? "flex" : "none";
  const chgBox = document.getElementById("billChargesEditorBox");
  if (chgBox) chgBox.style.display = S.isBillChargesEditorOpen ? "flex" : "none";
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

  // Offline AI Product Scanner (MobileNetV3-Large / MobileNet Lite)
  const aiEngSel = document.getElementById("aiVisionEngineSelect");
  if (aiEngSel) aiEngSel.value = getAiVisionEnginePreference();
  updateAiVisionSettingsStatusUi();
  checkAiModelOfflineCache();

  // Optional Cloud Voice Fallback Settings
  const cVoiceMode = getCloudVoiceMode();
  const cVoiceSel = document.getElementById("cloudVoiceModeSelect");
  if (cVoiceSel) cVoiceSel.value = cVoiceMode;
  const cSum = document.getElementById("cloudAiSummaryText");
  if (cSum) {
    cSum.innerText = cVoiceMode === "OFF"
      ? "Voice: Browser Free"
      : (cVoiceMode === "SARVAM" ? "Hold Mic: Sarvam" : (cVoiceMode === "GROQ" ? "Hold Mic: Groq" : "Hold Mic: Auto Cloud"));
  }

  // Per-Day Staff Code (DD-MM-YYYY date + Eye / Eye-Off SVG icon)
  const codeValidToday = shop.staffCode && shop.staffCodeDate === today;
  const codeBox = document.getElementById("generatedStaffCodeBox");
  const eyeBtn = document.getElementById("revealStaffCodeBtn");
  const showingCode = !!(codeValidToday && S.isStaffCodeRevealed);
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

export function openEditStoreProfileModal() {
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
  if (ph) ph.value = S.OWNER_PHONE || "";
  const upi = document.getElementById("editStoreUpiInput");
  if (upi) upi.value = shop.upiId || "";

  openModal("editStoreProfileModal");
}

export function saveStoreProfileModal() {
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
    S.OWNER_PHONE = ph;
    localStorage.setItem("dukaanOwnerPhone", S.OWNER_PHONE);
  }

  saveState();
  renderProfileModal();
  renderTopHeader();
  closeModal("editStoreProfileModal");
  playAddChime();
  speak("Store profile saved.");
}

export function onBillingTypeSelectChange() {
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

export function saveGstSettings() {
  const shop = getShop();
  const mode = document.getElementById("billingTypeSelect").value;
  shop.billingTypeMode = mode;
  shop.gstEnabled = mode !== "KACHCHA";
  shop.gstin = document.getElementById("shopGstinInput").value.trim().toUpperCase();
  shop.defaultGstRate = Number(document.getElementById("shopDefaultGstRate").value) || 0;
  const apiInp = document.getElementById("shopGstApiKeyInput");
  if (apiInp) shop.gstApiKey = apiInp.value.trim();
  saveState();
  renderBilling();
  renderSalesDataSheet();
  playAddChime();
}

export function toggleLoyaltyMinimal() {
  const shop = getShop();
  shop.loyaltyEnabled = !shop.loyaltyEnabled;
  saveState();
  renderProfileModal();
  renderBilling();
  playUiTick();
}

export function saveLoyaltySettings() {
  const shop = getShop();
  shop.loyaltySpendPerPoint = Math.max(1, Number(document.getElementById("loyaltySpendInput").value) || 100);
  shop.loyaltyEarnPts = Math.max(1, Number(document.getElementById("loyaltyEarnPtsInput").value) || 2);
  saveState();
  renderProfileModal();
  renderBilling();
  playAddChime();
}

export function saveShopUpiAndPin() {
  const shop = getShop();
  const pinVal = (document.getElementById("profilePinInput")?.value || "").replace(/\D/g, "");
  if (pinVal.length !== 4) {
    document.getElementById("profilePinInput")?.focus();
    speak("Please enter a 4-digit PIN.");
    return;
  }
  const applyNewPin = () => {
    shop.appPin = pinVal;
    S.isUpiPinEditorOpen = false;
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

export function clearShopAppPin() {
  const shop = getShop();
  const doRemovePin = () => {
    shop.appPin = "";
    S.isUpiPinEditorOpen = false;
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

export function handleStoreLogoUpload(ev) {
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

export function computeLivePlanDaysLeft(shop = getShop()) {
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

export function activateSubscriptionPlan(planTier, daysToAdd, staffLimit, cycle = "MONTHLY", paidAmt = 0) {
  const s = getShop();
  // Local / Offline Demo Sandbox Fallback (when Firebase is not configured)
  const nextDays = Math.max(1, Number(daysToAdd) || 30);
  const exp = new Date(getTodayKey() + "T00:00:00");
  exp.setDate(exp.getDate() + nextDays);
  s.planTier = planTier;
  s.planName = `${planTier} Plan active`;
  s.planCycle = cycle || "MONTHLY";
  s.planPaidAmount = Number(paidAmt) || getPlatformPlanRate(planTier, cycle);
  s.daysLeft = nextDays;
  s.planExpiresAt = exp.toISOString().slice(0, 10);
  s.maxStaffAllowed = staffLimit;
  s.subscriptionActive = true;
  s.suspended = false;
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

export function removeStaffDevice(idx) {
  const shop = getShop();
  shop.activeStaffDevices.splice(idx, 1);
  saveState();
  renderProfileModal();
  playUndoTone();
}

export function openLogoutConfirmModal(fromSlider = false) {
  const shop = getShop();
  const executeLogout = async () => {
    if (S.db && navigator.onLine && S.OWNER_PHONE && S.OWNER_PHONE.length === 10) {
      try { await syncToCloud(); } catch (e) {}
    }
    if (S.OWNER_PHONE && S.OWNER_PHONE.length === 10 && getShop().isRegistered) {
      try {
        localStorage.setItem("dukaanStoreCache_" + S.OWNER_PHONE, JSON.stringify(buildLightweightStorageCopy()));
      } catch (e) {}
    }
    clearCartDraft();
    localStorage.removeItem("dukaanSathiState");
    localStorage.removeItem("dukaanIsStaffMode");
    localStorage.removeItem("dukaanStaffSessionDate");
    localStorage.removeItem("dukaanManualLocked");
    if (S.auth && S.auth.currentUser) {
      try { await S.auth.signOut(); } catch (e) {}
    }
    S.isStaffMode = false;
    S.OWNER_UID = "";
    S.STAFF_OWNER_UID = "";
    S.pendingCounterOwnerPhone = "";
    S.pendingCounterShopName = "";
    S.pendingCounterShopLogo = "";
    S.OWNER_PHONE = "";
    localStorage.removeItem("dukaanOwnerPhone");
    localStorage.removeItem("dukaanOwnerUid");
    localStorage.removeItem("dukaanStaffOwnerUid");
    cleanStaffUrlParams();
    S.appState = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
    S.cart = [];
    S.cartDiscount = 0;
    S.cartBuyerGstin = "";
    S.cartChargeValues = {};
    S.lastSyncFingerprint = "";
    S.parentModalStack = [];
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

export async function generateStaffJoiningCode() {
  const shop = getShop();
  if (S.db && isOwnerFirebaseAuthed()) {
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
  S.isStaffCodeRevealed = true;
  saveState();
  renderProfileModal();
  playAddChime();
  speak(`Aaj ka staff code ${code} ban gaya hai.`);
  if (S.db && isOwnerFirebaseAuthed()) {
    const uid = S.auth.currentUser.uid;
    const storeCode = encodeStoreCode(S.OWNER_PHONE);
    try {
      if (prevCode && prevCode !== code && /^\d{6}$/.test(prevCode)) {
        await S.db.collection("staff_invites").doc(prevCode).delete().catch(() => {});
      }
      await S.db.collection("staff_invites").doc(code).set({
        ownerUid: uid,
        storeCode,
        shopName: String(shop.name || "My Store"),
        date: today,
        maxStaffAllowed: Number(shop.maxStaffAllowed) || 1,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await S.db.collection("staff_workspaces").doc(uid).set(
        buildStaffWorkspaceDoc(shop, uid, storeCode)
      );
    } catch (e) {}
  }
}

export function getStaffCounterUrl() {
  const base = window.location.href.split("?")[0].split("#")[0];
  const shop = getShop();
  const slug = String((shop && shop.name) || "store")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "store";
  const code = encodeStoreCode(S.OWNER_PHONE);
  const sn = encodeURIComponent((shop && shop.name) || "Store");
  return code ? `${base}?counter=${slug}.${code}&sn=${sn}` : `${base}?counter=local&sn=${sn}`;
}

export function shareStaffCodeWhatsApp() {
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
let lastJamaReceiptMeta = null;

export function openAddCustomerModal(custId = null) {
  S.editingCustId = custId;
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
    if (delBtn) delBtn.style.display = S.isStaffMode ? "none" : "block";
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

export function handleCustomerPhotoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 96, (u) => {
    tempCustPhoto = u;
    document.getElementById("custPhotoPreview").innerHTML = `<img src="${u}" />`;
  });
}

export function saveNewCustomer() {
  const nm = toHinglishText((document.getElementById("custNameInput")?.value || "").trim());
  const phRaw = (document.getElementById("custPhoneInput")?.value || "").replace(/\D/g, "");
  const ph = phRaw.length >= 10 ? phRaw.slice(-10) : "";
  const ad = toHinglishText((document.getElementById("custAddressInput")?.value || "").trim());
  if (!nm) {
    document.getElementById("custNameInput")?.focus();
    return;
  }

  const shop = getShop();
  if (S.editingCustId) {
    const c = (shop.customers || []).find(x => x.id === S.editingCustId);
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
    const editedId = S.editingCustId;
    S.editingCustId = null;
    saveState();
    closeModal("addCustomerModal");
    renderUnifiedCustomers();
    playAddChime();
    if (S.activePassbookCustId === editedId) openCustomerMemoryModal(editedId);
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

export function requestDeleteEditingCustomer(fromSlider = false) {
  if (S.isStaffMode || !S.editingCustId) return;
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === S.editingCustId);
  if (!c) return;
  const doDelete = () => {
    markCustomerCloudDeleted(c.id);
    shop.customers = (shop.customers || []).filter(x => x.id !== c.id);
    S.editingCustId = null;
    S.activePassbookCustId = null;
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

export function openJamaModal(id) {
  S.activeJamaCustId = id;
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

export function fillFullJamaAmount() {
  playUiTick();
  const c = (getShop().customers || []).find(x => x.id === S.activeJamaCustId);
  if (!c || !c.balance) return;
  const inp = document.getElementById("jamaAmountInput");
  if (inp) inp.value = c.balance;
}

export function confirmJamaPayment(mode) {
  const amt = parseFloat(document.getElementById("jamaAmountInput")?.value);
  if (!amt || isNaN(amt) || amt <= 0) {
    document.getElementById("jamaAmountInput")?.focus();
    return;
  }
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === S.activeJamaCustId);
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

export function shareLastJamaReceiptWhatsApp() {
  if (!lastJamaReceiptMeta) return;
  const shop = getShop();
  const m = lastJamaReceiptMeta;
  const ph = (m.custPhone && m.custPhone.length === 10 && m.custPhone !== "9999999999") ? "91" + m.custPhone : "";
  const statusLine = m.remaining > 0 ? `Baki Rakam: *₹${m.remaining}*` : `Hisaab: *Clear ✓*`;
  const msg = `✅ *${shop.name} - Jama Parchi*\nNamaste ${m.custName} ji,\nAapke *₹${m.amount}* (${m.mode}) jama ho gaye hain.\n${statusLine}\nDhanyavaad!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
  closeModal("jamaModal");
}

export function sendWhatsAppReminder(id) {
  const shop = getShop();
  const c = (shop.customers || []).find(x => x.id === id);
  if (!c) return;
  const ph = (c.phone && c.phone.length === 10 && c.phone !== "9999999999") ? "91" + c.phone : "";
  const upiLine = hasValidStoreUpi() ? `\n💳 UPI Pay: ${(shop.upiId || "").trim()}` : "";
  const vaadaLine = c.vaadaDate ? `\n📅 Vaada Tarikh: ${formatDateDDMMYYYY(c.vaadaDate)}` : "";
  const msg = `Namaste ${c.name} ji,\n*${shop.name}* par aapka *₹${c.balance}* udhaar baki hai.${vaadaLine}${upiLine}\nDhanyavaad!`;
  safeOpenExternal(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`);
}



let activeInsightsTab = "SELLING"; // "SELLING" | "PROFIT" | "DEAD"

export function computeStoreStockValuation(shop = getShop()) {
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

export function renderSalesStockValueStrip() {
  const card = document.getElementById("salesStockValueCard");
  if (!card) return;
  const shop = getShop();
  const sv = computeStoreStockValuation(shop);

  // Stock Valuation is showcased directly on My Shop -> Store Pulse; keep My Sales lightweight
  if (S.isStaffMode || sv.skuCount === 0 || S.salesRangeFilter === "TODAY") {
    card.style.display = "none";
    return;
  }

  card.style.display = "flex";
  const sellEl = document.getElementById("salesStockSellVal");
  const costEl = document.getElementById("salesStockCostSub");
  const alertBtn = document.getElementById("salesStockAlertPill");

  if (sellEl) sellEl.innerText = "₹ " + sv.sellValue.toLocaleString("en-IN");
  if (costEl) {
    if (S.appState.hideProfit) costEl.innerText = "Cost ₹ ****";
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

export function jumpToLowStockShop() {
  tapHaptic();
  playUiTick();
  S.lowStockOnlyFilter = true;
  switchBottomTab("shop");
}

export function openTop50Modal(initialTab = "SELLING") {
  activeInsightsTab = (S.isStaffMode && initialTab === "PROFIT") ? "SELLING" : initialTab;
  renderStoreInsightsModal();
  openModal("top50Modal");
  requestAnimationFrame(() => syncLiquidGlidingTabs(document.getElementById("top50Modal")));
}

export function switchInsightsTab(tab) {
  playUiTick();
  if (S.isStaffMode && tab === "PROFIT") tab = "SELLING";
  activeInsightsTab = ["SELLING", "PROFIT", "DEAD"].includes(tab) ? tab : "SELLING";
  renderStoreInsightsModal();
  syncLiquidGlidingTabs();
}



export function renderStoreInsightsModal() {
  const shop = getShop();
  const sv = computeStoreStockValuation(shop);

  // Stock Valuation Summary inside Insights (Owner-Only)
  const stockBox = document.getElementById("insightsStockSummaryBox");
  if (stockBox) {
    if (S.isStaffMode) {
      stockBox.style.display = "none";
    } else {
      stockBox.style.display = "grid";
      const costStr = S.appState.hideProfit ? "₹ ****" : (sv.costValue > 0 ? `₹${sv.costValue.toLocaleString("en-IN")}` : "—");
      stockBox.innerHTML = `
        <div class="insights-stat-box">
          <small>Sell Value</small>
          <strong>₹${sv.sellValue.toLocaleString("en-IN")}</strong>
        </div>
        <div class="v95-card-vdiv" aria-hidden="true"></div>
        <div class="insights-stat-box is-emerald">
          <small>Buy Cost</small>
          <strong>${costStr}</strong>
        </div>
        <div class="v95-card-vdiv" aria-hidden="true"></div>
        <div class="insights-stat-box ${(sv.lowCount + sv.outCount) > 0 ? 'is-crimson' : ''}" onclick="closeModal('top50Modal'); jumpToLowStockShop();" style="cursor:pointer;">
          <small>Low / Out</small>
          <strong>${sv.lowCount} / ${sv.outCount}</strong>
        </div>
      `;
    }
  }

  // Tabs visibility & active state
  const profTab = document.getElementById("insightTabProfit");
  if (profTab) profTab.style.display = S.isStaffMode ? "none" : "flex";
  const tabBar = document.getElementById("insightsTabBar");
  if (tabBar) tabBar.style.gridTemplateColumns = S.isStaffMode ? "repeat(2, 1fr)" : "repeat(3, 1fr)";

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
              <span class="insight-val profit">${S.appState.hideProfit ? '₹ ****' : '₹' + x.earned.toLocaleString("en-IN")}</span>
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
    : dead.map((d, i) => `
        <div class="insight-row">
          <span class="insight-rank">${i + 1}</span>
          <div class="insight-main">
            <div class="insight-name">${escapeHtml(d.p.name)}</div>
            <div class="insight-meta">Stock ${d.p.stock} ${escapeHtml(d.p.unit || "Pcs")} • Value ₹${d.lockedVal.toLocaleString("en-IN")}</div>
          </div>
        </div>
      `).join("");
}

/* ==================== 1-TAP EXCEL / CA-READY CSV EXPORT (UTF-8 BOM) ==================== */
export function csvEscapeCell(val) {
  let s = String(val === undefined || val === null ? "" : val);
  if (/^[=+\-@\t\r]/.test(s) && typeof val !== "number") {
    s = "'" + s;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return '"' + s.split('"').join('""') + '"';
  }
  return s;
}

export function exportSalesCsvReport() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can export CSV reports.");
    return;
  }
  tapHaptic();
  const shop = getShop();
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  const periodTag = S.salesRangeFilter === "TODAY" ? "Today" : (S.salesRangeFilter === "7D" ? "Last_7_Days" : "Last_30_Days");
  const rows = [];
  const pushRow = (arr) => rows.push(arr.map(csvEscapeCell).join(","));

  // Section 1: Business & Period Summary
  pushRow(["DUKAANSATHI SALES & CA REPORT"]);
  pushRow(["Store Name", shop.name, "GSTIN", shop.gstin || "N/A", "Period", periodTag, "Date", formatDateDDMMYYYY(getTodayKey())]);
  pushRow([]);
  const sumHeaders = ["Total Sales (Rs)", "Cash Sale (Rs)", "Online Sale (Rs)", "Udhaar Sale (Rs)", "Udhaar Vasooli (Rs)", "Expenses (Rs)", "GST Sales (Rs)", "Total GST Tax (Rs)", "Bills Count"];
  const sumVals = [m.sales, m.cash, m.online, m.udhaar, round2Money(m.cashVasooli + m.onlineVasooli), m.expenses, m.gstSales, m.gstTax, m.billsCount];
  if (!S.isStaffMode) {
    sumHeaders.push("Net Profit (Rs)");
    sumVals.push(m.profit);
  }
  pushRow(sumHeaders);
  pushRow(sumVals);
  pushRow([]);

  // Section 2: Today's Bills & GST Breakup Register
  pushRow(["BILLS & GST REGISTER (TODAY)"]);
  pushRow(["Bill No", "Date & Time", "Type", "Supply", "Mode", "Party / Customer", "Phone", "Buyer GSTIN", "Place of Supply", "HSN Codes", "Items", "Subtotal", "Extra Charges", "Round/Discount", "Taxable Value", "CGST", "SGST", "IGST", "Total GST", "Grand Total"]);
  (shop.billsToday || []).forEach(b => {
    const chgNet = round2Money((b.appliedCharges || []).reduce((s, c) => s + (Number(c.delta) || 0), 0));
    const sub = b.subtotal !== undefined ? b.subtotal : b.total;
    const gb = b.isGst && b.gstBreakdown ? b.gstBreakdown : null;
    const isInter = !!(gb && (gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0)));
    const taxVal = gb ? gb.taxable : b.total;
    const cgst = gb && !isInter ? (gb.cgst || 0) : 0;
    const sgst = gb && !isInter ? (gb.sgst || 0) : 0;
    const igst = gb && isInter ? (gb.igst || gb.totalTax || 0) : 0;
    const totGst = gb ? (gb.totalTax || 0) : 0;
    pushRow([
      b.billNo || "",
      b.time || "",
      b.isGst ? (b.buyerGstin ? "GST-B2B" : "GST-B2C") : "STANDARD",
      b.isGst ? (isInter ? "INTER-STATE" : "INTRA-STATE") : "-",
      b.mode || "CASH",
      b.buyerName || b.customerName || "Walk-in",
      (b.customerPhone && b.customerPhone !== "9999999999") ? b.customerPhone : "",
      b.buyerGstin || "",
      b.buyerState || "",
      Array.from(new Set((b.items || []).map(i => i.hsn).filter(Boolean))).join(" / "),
      (b.items || []).length,
      sub,
      chgNet,
      round2Money(b.discount || 0),
      taxVal,
      cgst,
      sgst,
      igst,
      totGst,
      b.total || 0
    ]);
  });
  pushRow([]);

  // Section 3: Daily Archived Summary (for 7D / 30D CA tracking)
  const histSlice = S.salesRangeFilter === "TODAY" ? [] : (shop.dailyHistory || []).slice(0, S.salesRangeFilter === "7D" ? 6 : 29);
  if (histSlice.length > 0) {
    pushRow(["DAILY ARCHIVE HISTORY"]);
    const hCols = ["Date", "Bills", "Sales", "Cash", "Online", "Credit", "Collections", "Expenses", "GST Sales", "GST Tax"];
    if (!S.isStaffMode) hCols.push("Profit");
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
      if (!S.isStaffMode) r.push(d.profit || 0);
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

  // Section 4B: Supplier Purchase & Payment Ledger
  const allSupps = Array.isArray(shop.suppliers) ? shop.suppliers : [];
  if (allSupps.length > 0) {
    pushRow(["SUPPLIER PURCHASE & PAYMENT LEDGER"]);
    pushRow(["Supplier", "Phone", "Address", "GSTIN", "Date", "Type", "Bill Amount", "Cash Paid", "Online Paid", "Credit Added", "Balance After", "Note"]);
    allSupps.forEach(s => {
      const lgs = Array.isArray(s.ledger) ? s.ledger : [];
      if (!lgs.length) {
        pushRow([s.name || "", s.phone || "", s.address || "", s.gstin || "", "", "SUMMARY", 0, 0, 0, 0, s.balance || 0, ""]);
      } else {
        lgs.forEach(lg => {
          const isBill = lg.type === "PURCHASE_BILL" || lg.type === "ADD_BILL";
          const bAmt = isBill ? (Number(lg.billAmount !== undefined ? lg.billAmount : lg.amount) || 0) : 0;
          const cPaid = typeof lg.cashPaid === "number" ? lg.cashPaid : (lg.type === "PAY_CASH" ? Number(lg.amount) || 0 : 0);
          const oPaid = typeof lg.onlinePaid === "number" ? lg.onlinePaid : (lg.type === "PAY_ONLINE" ? Number(lg.amount) || 0 : 0);
          const crAmt = isBill ? (lg.creditAmt !== undefined ? lg.creditAmt : Math.max(0, round2Money(bAmt - cPaid - oPaid))) : 0;
          pushRow([s.name || "", s.phone || "", s.address || "", s.gstin || "", formatDateDDMMYYYY(lg.date || ""), isBill ? "PURCHASE_BILL" : "PAYMENT", bAmt, cPaid, oPaid, crAmt, lg.balAfter || 0, lg.note || ""]);
        });
      }
    });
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

export function exportGstr1CsvReport() {
  if (S.isStaffMode) {
    playUndoTone();
    speak("Only Store Owner can export GSTR-1 reports.");
    return;
  }
  tapHaptic();
  const shop = getShop();
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  const periodTag = S.salesRangeFilter === "TODAY" ? "Today" : (S.salesRangeFilter === "7D" ? "Last_7_Days" : (S.salesRangeFilter === "MONTH" ? "This_Month" : "Last_30_Days"));
  const rows = [];
  const pushRow = (arr) => rows.push(arr.map(csvEscapeCell).join(","));

  pushRow(["GSTR-1 TAX FILING SUMMARY (CA READY)"]);
  pushRow(["Store Name", shop.name, "Seller GSTIN", shop.gstin || "UNREGISTERED", "Period", periodTag, "Generated", formatDateDDMMYYYY(getTodayKey())]);
  pushRow([]);
  pushRow(["Taxable Value (Rs)", "CGST (Rs)", "SGST (Rs)", "IGST (Rs)", "Total GST Tax (Rs)", "Gross GST Sales (Rs)", "B2B Bills", "B2B Value", "B2C Bills", "B2C Value"]);
  pushRow([m.gstTaxable || 0, m.gstCgst || 0, m.gstSgst || 0, m.gstIgst || 0, m.gstTax || 0, m.gstSales || 0, m.b2bCount || 0, m.b2bTotal || 0, m.b2cCount || 0, m.b2cTotal || 0]);
  pushRow([]);

  const gstBills = (shop.billsToday || []).filter(b => b.isGst);
  const b2bBills = gstBills.filter(b => b.buyerGstin && b.buyerGstin.length === 15);
  const b2cBills = gstBills.filter(b => !(b.buyerGstin && b.buyerGstin.length === 15));

  pushRow(["SECTION A: B2B INVOICES (WITH BUYER GSTIN)"]);
  pushRow(["Invoice No", "Date", "Party Name", "Buyer GSTIN", "Place of Supply", "Supply Type", "Taxable", "CGST", "SGST", "IGST", "Invoice Total"]);
  b2bBills.forEach(b => {
    const gb = b.gstBreakdown || {};
    const isInter = !!(gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0));
    pushRow([b.billNo || "", b.time || "", b.buyerName || b.customerName || "", b.buyerGstin || "", b.buyerState || "", isInter ? "INTER" : "INTRA", gb.taxable || 0, isInter ? 0 : (gb.cgst || 0), isInter ? 0 : (gb.sgst || 0), isInter ? (gb.igst || gb.totalTax || 0) : 0, b.total || 0]);
  });
  pushRow([]);

  pushRow(["SECTION B: B2C RETAIL GST INVOICES"]);
  pushRow(["Invoice No", "Date", "Customer", "Place of Supply", "Supply Type", "Taxable", "CGST", "SGST", "IGST", "Invoice Total"]);
  b2cBills.forEach(b => {
    const gb = b.gstBreakdown || {};
    const isInter = !!(gb.isInterState || (Number(gb.igst) > 0 && Number(gb.cgst || 0) === 0));
    pushRow([b.billNo || "", b.time || "", b.buyerName || b.customerName || "Walk-in", b.buyerState || "", isInter ? "INTER" : "INTRA", gb.taxable || 0, isInter ? 0 : (gb.cgst || 0), isInter ? 0 : (gb.sgst || 0), isInter ? (gb.igst || gb.totalTax || 0) : 0, b.total || 0]);
  });
  pushRow([]);

  const activeSlabs = Object.values(m.slabs || {}).sort((a, b) => a.rate - b.rate);
  if (activeSlabs.length) {
    pushRow(["SECTION C: RATE-WISE GST SLAB SUMMARY"]);
    pushRow(["GST Rate (%)", "Taxable Value", "CGST", "SGST", "IGST", "Total Tax"]);
    activeSlabs.forEach(s => pushRow([s.rate + "%", s.taxable, s.cgst, s.sgst, s.igst, s.tax]));
    pushRow([]);
  }

  const hsnRows = Object.values(m.hsnMap || {});
  if (hsnRows.length) {
    pushRow(["SECTION D: HSN SUMMARY"]);
    pushRow(["HSN Code", "Total Qty", "Taxable Value", "CGST", "SGST", "IGST", "Total Value"]);
    hsnRows.forEach(h => pushRow([h.hsn, round2Money(h.qty), round2Money(h.taxable), round2Money(h.cgst), round2Money(h.sgst), round2Money(h.igst), round2Money(h.gross)]));
  }

  const csvContent = "\uFEFF" + rows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const slug = (shop.name || "DukaanSathi").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "Store";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}_GSTR1_${periodTag}_${getTodayKey()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  playSuccessChord();
  speak("GSTR-1 CA CSV report download ho gayi.");
}

export function printSalesBusinessReport(mode = "ALL") {
  tapHaptic();
  playUiTick();
  const shop = getShop();
  const m = getAggregatedSalesMetrics(S.salesRangeFilter);
  const periodLbl = S.salesRangeFilter === "TODAY" ? "Today" : (S.salesRangeFilter === "7D" ? "Last 7 Days" : (S.salesRangeFilter === "MONTH" ? "This Month" : "Last 30 Days"));
  const area = document.getElementById("salesReportPrintArea");
  if (!area) return;

  const isGstOnly = mode === "GST";
  const billsSrc = (shop.billsToday || []).filter(b => !isGstOnly || b.isGst);
  const activeSlabs = Object.values(m.slabs || {}).sort((a, b) => a.rate - b.rate);
  const totVasooli = round2Money(m.cashVasooli + m.onlineVasooli);

  const slabTableHtml = activeSlabs.length ? `
    <h4>Rate-Wise GST Slab Breakup</h4>
    <table class="v83-rep-tbl">
      <thead><tr><th>Rate</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total Tax</th></tr></thead>
      <tbody>${activeSlabs.map(s => `<tr><td>${s.rate}%</td><td>₹${s.taxable}</td><td>₹${s.cgst}</td><td>₹${s.sgst}</td><td>₹${s.igst}</td><td><strong>₹${s.tax}</strong></td></tr>`).join("")}</tbody>
    </table>
  ` : "";

  const billsTableHtml = billsSrc.length ? `
    <h4>${isGstOnly ? "GST Tax Invoices" : "Invoice Register"} (${billsSrc.length})</h4>
    <table class="v83-rep-tbl">
      <thead><tr><th>Bill No</th><th>Party / Buyer</th><th>GSTIN</th><th>Mode</th><th>Taxable</th><th>Tax</th><th>Total</th></tr></thead>
      <tbody>${billsSrc.map(b => {
        const gb = b.isGst && b.gstBreakdown ? b.gstBreakdown : null;
        return `<tr><td>${escapeHtml(b.billNo || "")}</td><td>${escapeHtml(b.buyerName || b.customerName || "Walk-in")}</td><td>${escapeHtml(b.buyerGstin || "-")}</td><td>${escapeHtml(b.mode || "")}</td><td>₹${gb ? gb.taxable : b.total}</td><td>₹${gb ? gb.totalTax : 0}</td><td><strong>₹${b.total}</strong></td></tr>`;
      }).join("")}</tbody>
    </table>
  ` : `<p style="color:#64748b; font-size:12px;">No invoices recorded for this selection.</p>`;

  area.innerHTML = `
    <div class="v83-print-doc">
      <div class="v83-print-doc-head">
        <div>
          <h2>${escapeHtml(shop.name || "DukaanSathi Store")}</h2>
          <p>${shop.gstin ? `GSTIN: ${escapeHtml(shop.gstin)} • ` : ""}${isGstOnly ? "GST Compliance & Tax Report" : "Business Sales & P&L Statement"}</p>
        </div>
        <div style="text-align:right;">
          <strong>Period: ${escapeHtml(periodLbl)}</strong>
          <div>Printed: ${escapeHtml(formatDateDDMMYYYY(getTodayKey()))}</div>
        </div>
      </div>

      ${isGstOnly ? `
        <div class="v83-print-kpi-row">
          <div><span>Taxable Value</span><strong>₹${round2Money(m.gstTaxable || 0).toLocaleString("en-IN")}</strong></div>
          <div><span>CGST + SGST</span><strong>₹${round2Money((m.gstCgst || 0) + (m.gstSgst || 0)).toLocaleString("en-IN")}</strong></div>
          <div><span>IGST</span><strong>₹${round2Money(m.gstIgst || 0).toLocaleString("en-IN")}</strong></div>
          <div><span>Total Tax</span><strong>₹${round2Money(m.gstTax || 0).toLocaleString("en-IN")}</strong></div>
        </div>
      ` : `
        <div class="v83-print-kpi-row">
          <div><span>Total Sales (${m.billsCount})</span><strong>₹${Math.round(m.sales).toLocaleString("en-IN")}</strong></div>
          <div><span>Cash / Online / Credit</span><strong>₹${Math.round(m.cash)} / ₹${Math.round(m.online)} / ₹${Math.round(m.udhaar)}</strong></div>
          <div><span>Expenses / Vasooli</span><strong>₹${Math.round(m.expenses)} / ₹${Math.round(totVasooli)}</strong></div>
          ${S.isStaffMode ? "" : `<div><span>Net Profit</span><strong>₹${Math.round(m.profit).toLocaleString("en-IN")}</strong></div>`}
        </div>
      `}
      ${slabTableHtml}
      ${billsTableHtml}
      ${(!isGstOnly && (shop.suppliers || []).length > 0) ? `
        <h4>Supplier Payables Summary (${shop.suppliers.length})</h4>
        <table class="v83-rep-tbl">
          <thead><tr><th>Supplier</th><th>GSTIN / Phone</th><th>Total Purchased</th><th>Total Paid</th><th>Balance Payable</th></tr></thead>
          <tbody>${shop.suppliers.map(s => {
            const st = computeSupplierTotals(s);
            return `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.gstin || s.phone || "-")}</td><td>₹${st.purchased}</td><td>₹${st.paid}</td><td><strong>₹${st.balance}</strong></td></tr>`;
          }).join("")}</tbody>
        </table>
      ` : ""}
    </div>
  `;

  let pageStyle = document.getElementById("v83DynamicPrintPageStyle");
  if (!pageStyle) {
    pageStyle = document.createElement("style");
    pageStyle.id = "v83DynamicPrintPageStyle";
    document.head.appendChild(pageStyle);
  }
  pageStyle.textContent = `@media print { @page { size: A4 portrait; margin: 12mm; } }`;

  document.body.classList.add("printing-sales-report");
  const cleanup = () => {
    document.body.classList.remove("printing-sales-report");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  setTimeout(() => window.print(), 120);
}

export function toggleProfitMask() {
  if (!S.isStaffMode) {
    tapHaptic();
    playUiTick();
    S.appState.hideProfit = !S.appState.hideProfit;
    saveState();
    renderShopDashboardWidgets();
    renderSalesDataSheet();
  }
}
export function openShareStoreModal() { document.getElementById("shareDirectPhoneInput").value = ""; openModal("shareStoreModal"); }
export function encodeStoreCode(phoneRaw) {
  const ph = String(phoneRaw || "").replace(/\D/g, "");
  if (ph.length < 10) return "";
  const num = Number(ph.slice(-10));
  if (!Number.isFinite(num) || num <= 0) return "";
  return num.toString(36);
}
export function decodeStoreCode(rawParam) {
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
export function getPublicStoreUrl() {
  const base = window.location.href.split("?")[0].split("#")[0];
  const shop = getShop();
  const slug = String((shop && shop.name) || "store")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "store";
  const code = encodeStoreCode(S.OWNER_PHONE);
  return code ? `${base}?s=${slug}.${code}` : base;
}
export function shareStoreToDirectNumber() {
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
export function shareStoreToWhatsAppGroup() { safeOpenExternal(`https://wa.me/?text=${encodeURIComponent(`🛒 *${getShop().name}* - Online Catalog:\n${getPublicStoreUrl()}`)}`); }

export function renderOrdersModal() {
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

export function completeOnlineOrder(idx) {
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

export function clearAllOnlineOrders() {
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

export function updateStoreSettings() {
  const s = getShop();
  s.onlineOrdersEnabled = document.getElementById("storeOnlineToggle").value === "ON";
  s.deliveryOption = document.getElementById("storeDeliveryModeSelect").value;
  saveState();
  renderTopHeader();
  renderProfileModal();
}

/* Public Customer Store */
let customerStoreShop = null, customerStoreOwnerPhone = "", customerCart = {}, customerDeliveryMode = "HOME", customerStoreIsPreview = false;

export function clearCustStoreSearch() {
  playUiTick();
  const inp = document.getElementById("custStoreSearchInput");
  if (inp) inp.value = "";
  renderCustomerStoreUI();
}

export function openCustomerStorePreview() {
  customerStoreIsPreview = true;
  customerStoreShop = getShop();
  customerStoreOwnerPhone = S.OWNER_PHONE;
  customerCart = {};
  const sInp = document.getElementById("custStoreSearchInput");
  if (sInp) sInp.value = "";
  document.getElementById("ownerTopbar").style.display = "none";
  document.getElementById("mainBottomNav").classList.add("hidden");
  const bd = document.getElementById("billingBottomDock"); if (bd) bd.style.display = "none";
  const bf = document.getElementById("billingFloatingTools"); if (bf) bf.style.display = "none";
  const sSub = document.getElementById("salesFloatingSubNav"); if (sSub) sSub.style.display = "none";
  const shT = document.getElementById("shopFloatingToggle"); if (shT) shT.style.display = "none";
  const shD = document.getElementById("shopThumbDock"); if (shD) shD.style.display = "none";
  document.getElementById("previewExitBanner").style.display = "flex";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");
  renderCustomerStoreUI();
}

export function exitCustomerStorePreview() {
  customerStoreIsPreview = false;
  document.getElementById("ownerTopbar").style.display = "flex";
  document.getElementById("mainBottomNav").classList.remove("hidden");
  document.getElementById("previewExitBanner").style.display = "none";
  switchBottomTab("shop");
}

export async function initPublicCustomerStore(ph) {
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
  const sSub = document.getElementById("salesFloatingSubNav"); if (sSub) sSub.style.display = "none";
  const shT = document.getElementById("shopFloatingToggle"); if (shT) shT.style.display = "none";
  const shD = document.getElementById("shopThumbDock"); if (shD) shD.style.display = "none";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");

  const pubCode = encodeStoreCode(ph);
  if (S.db && pubCode) {
    try {
      const s = await S.db.collection("public_catalogs").doc(pubCode).get();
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
  if (!customerStoreShop && S.OWNER_PHONE && ph === S.OWNER_PHONE && getShop().isRegistered) {
    customerStoreShop = getShop();
  }
  renderCustomerStoreUI();
}

export function setDeliveryType(m) {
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

export function renderCustomerStoreUI() {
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
      const tagPrefix = "";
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

export function updateCustomerCart(id, d) {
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

export function submitCustomerWhatsAppOrder() {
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
  if (customerStoreIsPreview || (S.OWNER_PHONE && cleanTargetPhone === S.OWNER_PHONE && getShop().isRegistered)) {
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
  if (S.db && navigator.onLine && pubStoreCode && !customerStoreIsPreview && (!S.OWNER_PHONE || cleanTargetPhone !== S.OWNER_PHONE)) {
    try {
      S.db.collection("public_orders").doc(pubStoreCode).collection("orders").add({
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

