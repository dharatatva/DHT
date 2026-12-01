/* ==================== 0. FIREBASE CLOUD SYNC ENGINE ==================== */
// YAHAN_APNA_FIREBASE_CONFIG_DAALEIN
const firebaseConfig = {
  apiKey: "AIzaSyAstiYKLzuxMRrXlwdpj4jr7ooMrqNmwyY",
  authDomain: "dukaansathi-trial.firebaseapp.com",
  projectId: "dukaansathi-trial",
  storageBucket: "dukaansathi-trial.firebasestorage.app",
  messagingSenderId: "381595168245",
  appId: "1:381595168245:web:2430df859224f5d9f704bc"
};

let db = null;
if (firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YAHAN_APNA") && typeof firebase !== "undefined") {
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
  } catch (e) {}
}

let OWNER_PHONE = localStorage.getItem("dukaanOwnerPhone") || "9876543210";
let isStaffMode = localStorage.getItem("dukaanIsStaffMode") === "true";
let isAudioMuted = localStorage.getItem("dukaanAudioMuted") === "true";
let syncTimer = null;

function setSyncDot(status) {
  const dot = document.getElementById("syncDot");
  if (dot) dot.className = "sync-dot " + status;
}

function tapHaptic() {
  if (navigator.vibrate) navigator.vibrate(18);
}

/* ==================== 1. SOOTHING WEB AUDIO ENGINE & MUTE TOGGLE ==================== */
let audioCtx = null;
function playTone(freq, dur = 0.13, vol = 0.075, delay = 0) {
  if (isAudioMuted) return;
  try {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(vol, audioCtx.currentTime + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + delay);
    osc.stop(audioCtx.currentTime + delay + dur + 0.02);
  } catch (e) {}
}

const playUiTick = () => playTone(620, 0.06, 0.04, 0);
const playAddChime = () => { playTone(587.33, 0.13, 0.075, 0); playTone(880, 0.16, 0.075, 0.07); };
const playSuccessChord = () => {
  playTone(523.25, 0.2, 0.08, 0);
  playTone(659.25, 0.22, 0.08, 0.08);
  playTone(783.99, 0.28, 0.09, 0.16);
};
const playUndoTone = () => { playTone(520, 0.13, 0.065, 0); playTone(390, 0.16, 0.065, 0.08); };

function toggleGlobalAudio() {
  isAudioMuted = !isAudioMuted;
  localStorage.setItem("dukaanAudioMuted", String(isAudioMuted));
  updateMuteButtonUI();
  if (isAudioMuted && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  } else if (!isAudioMuted) {
    playAddChime();
  }
}

function updateMuteButtonUI() {
  const btn = document.getElementById("headerMuteBtn");
  if (!btn) return;
  btn.innerText = isAudioMuted ? "🔇" : "🔊";
  btn.className = "stat-pill mute-btn" + (isAudioMuted ? " muted" : "");
}

/* ==================== 2. MICRO-THUMBNAIL & VISUAL SIGNATURE ENGINE ==================== */
function computeVisualSignatureFromImage(img) {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, 4, 4);
  const data = ctx.getImageData(0, 0, 4, 4).data;
  const sig = [];
  for (let i = 0; i < data.length; i += 4) {
    sig.push(
      Math.round((data[i] / 255) * 100),
      Math.round((data[i + 1] / 255) * 100),
      Math.round((data[i + 2] / 255) * 100)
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

function compressImageFile(file, maxSize, cb) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let w = img.width, h = img.height;
      if (w > h) { if (w > maxSize) { h = Math.round((h * maxSize) / w); w = maxSize; } }
      else { if (h > maxSize) { w = Math.round((w * maxSize) / h); h = maxSize; } }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      cb(canvas.toDataURL("image/jpeg", 0.56), computeVisualSignatureFromImage(img));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

/* ==================== 3. SINGLE-STORE DATA MODEL & STATE ==================== */
const DEFAULT_PRODUCTS = [
  { id: "p1", name: "Chini (1 Kg)", emoji: "🍚", photo: "", buy: 40, sell: 45, stock: 25, unit: "Kg", tag: "NONE", alertLimit: 5, barcode: "890101", keywords: ["chini", "sugar"] },
  { id: "p2", name: "Tel (1 Ltr)", emoji: "🛢️", photo: "", buy: 118, sell: 130, stock: 3, unit: "Pcs", tag: "NONE", alertLimit: 5, barcode: "890102", keywords: ["tel", "oil"] },
  { id: "p3", name: "Tata Namak", emoji: "🧂", photo: "", buy: 22, sell: 28, stock: 0, unit: "Pcs", tag: "NONE", alertLimit: 5, barcode: "890103", keywords: ["tata", "salt", "namak"] },
  { id: "p4", name: "Parle-G", emoji: "🍪", photo: "", buy: 8, sell: 10, stock: 40, unit: "Pcs", tag: "NONE", alertLimit: 10, barcode: "890104", keywords: ["parle", "biscuit"] },
  { id: "p5", name: "Aata (5 Kg)", emoji: "🌾", photo: "", buy: 195, sell: 220, stock: 4, unit: "Pcs", tag: "NEW", alertLimit: 5, barcode: "890105", keywords: ["aata", "atta"] },
  { id: "p6", name: "Doodh", emoji: "🥛", photo: "", buy: 28, sell: 32, stock: 12, unit: "Pcs", tag: "NONE", alertLimit: 5, barcode: "890106", keywords: ["doodh", "milk"] },
  { id: "p7", name: "Sabun", emoji: "🧼", photo: "", buy: 30, sell: 36, stock: 18, unit: "Pcs", tag: "CLEARANCE", alertLimit: 5, barcode: "890107", keywords: ["sabun", "soap"] },
  { id: "p8", name: "Chai Patti", emoji: "🍵", photo: "", buy: 105, sell: 125, stock: 2, unit: "Pcs", tag: "NONE", alertLimit: 4, barcode: "890108", keywords: ["chai", "tea"] }
];

const DEFAULT_SINGLE_STATE = {
  hideProfit: false,
  shop: {
    name: "Sharma Kirana Store",
    logo: "",
    upiId: "sharmakirana@upi",
    staffCode: "",
    planName: "Free trial active",
    daysLeft: 29,
    billSerial: 2,
    loyaltyEnabled: true,
    loyaltySpendPerPoint: 100,
    loyaltyEarnPts: 2,
    onlineOrdersEnabled: true,
    deliveryOption: "BOTH",
    onlineOrdersCount: 0,
    onlineOrdersList: [],
    salesToday: 2450,
    profitToday: 420,
    cashToday: 1850,
    onlineToday: 600,
    udhaarToday: 0,
    sevenDaySales: [
      { day: "24 Nov", amt: 1800 },
      { day: "25 Nov", amt: 2150 },
      { day: "26 Nov", amt: 1620 },
      { day: "27 Nov", amt: 2890 },
      { day: "28 Nov", amt: 2340 },
      { day: "29 Nov", amt: 3100 }
    ],
    billsToday: [
      { id: "b1", billNo: "#001", time: "10:15 AM", total: 175, origTotal: 175, discount: 0, profit: 25, mode: "CASH", customerName: "Cash Grahak", items: [{ name: "Chini (1 Kg)", qty: 1, unit: "Kg", sell: 45 }, { name: "Tel (1 Ltr)", qty: 1, unit: "Pcs", sell: 130 }] }
    ],
    heldBills: [],
    products: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
    customers: [
      { id: "c1", name: "Ramesh Kumar", phone: "9876543210", address: "MG Road Gali 2", emoji: "👨", photo: "", balance: 650, vaadaDate: new Date().toISOString().slice(0, 10), points: 24, totalSpend: 1450, visits: 4, pastItems: ["Chini (1 Kg)", "Tel (1 Ltr)"] },
      { id: "c2", name: "Sunita Devi", phone: "9876543211", address: "Shanti Nagar", emoji: "👩", photo: "", balance: 320, vaadaDate: "", points: 12, totalSpend: 820, visits: 2, pastItems: ["Aata (5 Kg)", "Doodh"] }
    ],
    suppliers: [
      { id: "s1", name: "Mahavir Kirana Agency", phone: "9826012345", balance: 4500 }
    ]
  }
};

function loadAndMigrateState() {
  const raw = JSON.parse(localStorage.getItem("dukaanSathiState"));
  if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
  const s = raw.shop || (Array.isArray(raw.shops) && raw.shops[0]) || DEFAULT_SINGLE_STATE.shop;
  const base = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE.shop));
  const merged = { ...base, ...s };
  if (!Array.isArray(merged.heldBills)) merged.heldBills = [];
  if (!Array.isArray(merged.suppliers)) merged.suppliers = base.suppliers;
  merged.customers.forEach(c => {
    if (c.points === undefined) c.points = 0;
    if (!c.pastItems) c.pastItems = [];
    if (!c.totalSpend) c.totalSpend = 0;
    if (!c.visits) c.visits = 1;
  });
  return { hideProfit: !!raw.hideProfit, shop: merged };
}

let appState = loadAndMigrateState();
const getShop = () => appState.shop;

let cart = [];
let cartDiscount = 0;
let isLoyaltyRedeemed = false;
let activeLoyaltyPhone = "";
let newlyAddedUid = null;
let activeViewName = "shop";
let lowStockOnlyFilter = false;
let shopTagFilter = "ALL";
let calcStr = "";
let calcMultiplier = null;
let calcDirectCheckout = false;
let activeJamaCustId = null;
let activeSuppId = null;
let selectedVaadaOffsetDays = 1;
let lastCreatedBill = null;
let undoTimeout = null;

function saveState() {
  localStorage.setItem("dukaanSathiState", JSON.stringify(appState));
  if (!db) { setSyncDot(""); return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncToCloud(); }, 1200);
}

async function syncToCloud() {
  if (!db || !navigator.onLine || OWNER_PHONE.length < 10) return;
  try {
    const clean = JSON.parse(JSON.stringify(appState));
    await db.collection("dukaan_backups").doc(OWNER_PHONE).set({
      phone: OWNER_PHONE,
      shopName: clean.shop.name,
      totalSalesToday: clean.shop.salesToday || 0,
      state: clean,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    setSyncDot("ok");
  } catch (e) { setSyncDot("off"); }
}

async function linkAndRestorePhone() {
  const val = document.getElementById("ownerPhoneInput").value.replace(/\D/g, "");
  if (val.length < 10) { speak("10-digit mobile number daalein."); return; }
  OWNER_PHONE = val;
  localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
  document.getElementById("profilePhoneText").innerText = OWNER_PHONE;
  if (!db) { speak("Mobile number save ho gaya."); return; }
  try {
    const snap = await db.collection("dukaan_backups").doc(OWNER_PHONE).get();
    if (snap.exists && snap.data().state) {
      localStorage.setItem("dukaanSathiState", JSON.stringify(snap.data().state));
      appState = loadAndMigrateState();
      setSyncDot("ok");
      renderAll();
      renderProfileModal();
      speak("Cloud se data restore ho gaya.");
    } else {
      await syncToCloud();
      speak("Backup cloud par save ho gaya.");
    }
  } catch (e) { setSyncDot("off"); }
}

/* ==================== 4. AUTO CUSTOMER CRM CAPTURE & .VCF EXPORT ==================== */
function autoUpsertCustomer(phoneRaw, nameRaw = "", spentAmt = 0, itemsList = []) {
  const phone = (phoneRaw || "").replace(/\D/g, "");
  if (phone.length < 10) return null;
  const shop = getShop();
  let cust = shop.customers.find(c => c.phone === phone);
  if (!cust) {
    cust = {
      id: "c_" + Date.now() + Math.random().toString(36).slice(2, 5),
      name: nameRaw.trim() || ("Customer " + phone.slice(-4)),
      phone,
      address: "",
      emoji: "🧑",
      photo: "",
      balance: 0,
      vaadaDate: "",
      points: 0,
      totalSpend: 0,
      visits: 0,
      pastItems: []
    };
    shop.customers.unshift(cust);
  } else if (nameRaw && nameRaw.trim() && cust.name.startsWith("Customer ")) {
    cust.name = nameRaw.trim();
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
  const shop = getShop();
  if (!shop.customers.length) return;
  const vcfContent = shop.customers.map(c =>
    `BEGIN:VCARD\nVERSION:3.0\nFN:DS - ${c.name}\nTEL;TYPE=CELL:+91${c.phone}\nNOTE:${shop.name} Customer (Pts: ${c.points || 0})\nEND:VCARD`
  ).join("\n");
  const blob = new Blob([vcfContent], { type: "text/vcard" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${shop.name.replace(/\s+/g, "_")}_Customers.vcf`;
  a.click();
  playSuccessChord();
  speak(`${shop.customers.length} grahakon ke contacts download ho gaye. WhatsApp Broadcast mein jodein.`);
}

function openCustomerMemoryModal(custId) {
  const cust = getShop().customers.find(c => c.id === custId);
  if (!cust) return;
  document.getElementById("memCustTitle").innerText = cust.name;
  document.getElementById("memCustStats").innerHTML = `
    <div class="card-info">
      <h4>📱 ${cust.phone} • 🎁 ${cust.points || 0} Pts</h4>
      <p style="color:var(--emerald-deep);">Total Kharidari: ₹${cust.totalSpend || 0} (${cust.visits || 1} Visits)</p>
    </div>
    <button class="mini-btn wa" onclick="window.open('https://wa.me/91${cust.phone}?text=' + encodeURIComponent('Namaste ${cust.name} ji, ${getShop().name} mein naya stock aaya hai!'), '_blank')">💬 Offer</button>
  `;
  const items = cust.pastItems || [];
  document.getElementById("memCustItemsList").innerHTML = items.length === 0
    ? `<div class="parchi-empty">Abhi tak koi item history nahi hai.</div>`
    : items.map(it => `<div class="list-card" style="padding:8px 12px;"><strong>🛍️ ${it}</strong></div>`).join("");
  openModal("customerMemoryModal");
}

/* ==================== 5. HEADER, HOLD BILL & NAVIGATION ==================== */
function getStoreMonogram(name) {
  const w = (name || "DS").trim().split(/\s+/);
  return w.length >= 2 ? (w[0][0] + w[1][0]).toUpperCase() : w[0].slice(0, 2).toUpperCase();
}
const renderStoreLogoHtml = (shop) => shop.logo ? `<img src="${shop.logo}" alt="${shop.name}" />` : getStoreMonogram(shop.name);

function renderTopHeader() {
  const shop = getShop();
  document.getElementById("topStoreLogoBox").innerHTML = renderStoreLogoHtml(shop);
  document.getElementById("topShopName").innerText = shop.name;
  document.getElementById("headerBillCount").innerText = (shop.billsToday ? shop.billsToday.length : 0);
  document.getElementById("headerOrderCount").innerText = (shop.onlineOrdersCount || 0);
  document.getElementById("headerBackToShopBtn").className = "header-back-pill" + (activeViewName !== "shop" ? " show" : "");

  const rightPills = document.getElementById("headerRightPills");
  const holdPills = document.getElementById("headerHoldPills");
  const subStatus = document.getElementById("topSubStatus");

  if (activeViewName === "billing") {
    subStatus.innerText = "Make Bill";
    rightPills.style.display = "none";
    holdPills.style.display = "flex";
    const heldCount = (shop.heldBills || []).length;
    document.getElementById("holdCurrentBillBtn").style.display = cart.length > 0 ? "flex" : "none";
    document.getElementById("heldBillsBadgeBtn").style.display = heldCount > 0 ? "flex" : "none";
    document.getElementById("heldBillsCount").innerText = heldCount;
  } else {
    subStatus.innerText = isStaffMode ? "Staff Mode" : `${shop.daysLeft}d left • Profile`;
    rightPills.style.display = "flex";
    holdPills.style.display = "none";
  }
  updateMuteButtonUI();
}

function holdCurrentBill() {
  if (cart.length === 0) return;
  const shop = getShop();
  if (!shop.heldBills) shop.heldBills = [];
  const total = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0));
  shop.heldBills.unshift({
    id: "hold_" + Date.now(),
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    total,
    phone: activeLoyaltyPhone,
    items: JSON.parse(JSON.stringify(cart))
  });
  cart = [];
  cartDiscount = 0;
  isLoyaltyRedeemed = false;
  activeLoyaltyPhone = "";
  document.getElementById("billingLoyaltyPhone").value = "";
  saveState();
  renderAll();
  playUiTick();
  speak("Bill hold par rakh diya gaya hai.");
}

function openHeldBillsModal() {
  const held = getShop().heldBills || [];
  document.getElementById("heldBillsList").innerHTML = held.map((h, idx) => `
    <div class="list-card">
      <div class="card-info" onclick="restoreHeldBill(${idx})">
        <h4>₹${h.total} • ${h.items.length} Items</h4>
        <small>Held at ${h.time} ${h.phone ? '• 📱 ' + h.phone : ''}</small>
      </div>
      <button class="mini-btn wa" onclick="restoreHeldBill(${idx})">↩️ Restore</button>
    </div>
  `).join("");
  openModal("heldBillsModal");
}

function restoreHeldBill(idx) {
  const shop = getShop();
  const target = shop.heldBills[idx];
  if (!target) return;
  shop.heldBills.splice(idx, 1);
  if (cart.length > 0) holdCurrentBill();
  cart = target.items;
  activeLoyaltyPhone = target.phone || "";
  document.getElementById("billingLoyaltyPhone").value = activeLoyaltyPhone;
  closeModal("heldBillsModal");
  saveState();
  renderAll();
  playAddChime();
}

function switchBottomTab(tabName) {
  tapHaptic();
  playUiTick();
  if (tabName !== "billing") stopDirectVoiceBilling();
  activeViewName = tabName;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + tabName).classList.add("active");
  document.getElementById("navTabShop").className = "nav-tab" + (tabName === "shop" ? " active" : "");
  document.getElementById("navTabSales").className = "nav-tab" + (tabName === "sales" ? " active" : "");
  const bottomNav = document.getElementById("mainBottomNav");
  if (tabName === "billing") bottomNav.classList.add("hidden");
  else bottomNav.classList.remove("hidden");
  renderAll();
}

/* ==================== 6. MY SHOP CATALOG + OFFER POSTER MAKER ==================== */
function setShopTagFilter(tag) {
  playUiTick();
  shopTagFilter = tag;
  document.getElementById("shopTagAll").className = "sample-chip" + (tag === "ALL" ? " active" : "");
  document.getElementById("shopTagNew").className = "sample-chip" + (tag === "NEW" ? " active" : "");
  document.getElementById("shopTagClearance").className = "sample-chip" + (tag === "CLEARANCE" ? " active" : "");
  renderMyShopCatalog();
}

function toggleLowStockFilter() {
  tapHaptic();
  playUiTick();
  lowStockOnlyFilter = !lowStockOnlyFilter;
  renderMyShopCatalog();
}

function renderMyShopCatalog() {
  const shop = getShop();
  const query = normalizeHindiVoice(document.getElementById("shopSearchInput").value || "");
  const lowItems = shop.products.filter(p => p.stock <= (p.alertLimit || 5));

  const pillBtn = document.getElementById("floatingLowStockBtn");
  pillBtn.className = "floating-low-stock" + (lowStockOnlyFilter ? " active-filter" : "");
  document.getElementById("lowStockPillText").innerText = lowStockOnlyFilter ? `Showing Low (${lowItems.length}) ✕` : `Low stock (${lowItems.length})`;

  let list = shop.products;
  if (lowStockOnlyFilter) list = lowItems;
  if (shopTagFilter !== "ALL") list = list.filter(p => p.tag === shopTagFilter);
  if (query) list = list.filter(p => p.name.toLowerCase().includes(query));

  document.getElementById("shopCatalogTitle").innerText = `My Shop (${list.length})`;
  document.getElementById("shopCatalogGrid").innerHTML = list.map(p => `
    <div class="photo-tile" onclick="openShopItemQuickModal('${p.id}')">
      ${p.tag === "NEW" ? `<span class="tile-badge new">NEW</span>` : p.tag === "CLEARANCE" ? `<span class="tile-badge sale">SALE</span>` : ''}
      ${p.stock === 0 ? `<span class="out-pill">Out</span>` : ''}
      ${renderProductVisual(p, true)}
      <div class="name">${p.name}</div>
      <div class="rate">₹${p.sell}</div>
    </div>
  `).join("");
}

let activeQuickItemId = null;
function openShopItemQuickModal(prodId) {
  playUiTick();
  activeQuickItemId = prodId;
  const p = getShop().products.find(item => item.id === prodId);
  if (!p) return;
  document.getElementById("quickItemTitle").innerText = p.name;
  document.getElementById("quickItemSummaryCard").innerHTML = `
    <div class="avatar-circle" style="border-radius:12px;">${renderProductVisual(p, false)}</div>
    <div class="card-info"><h4>Rate: ₹${p.sell} / ${p.unit}</h4><p style="color:${p.stock === 0 ? 'var(--crimson)' : 'var(--emerald-deep)'};">Stock: ${p.stock} ${p.unit}</p></div>
  `;
  openModal("shopItemQuickModal");
}
function addQuickItemToBill() { closeModal("shopItemQuickModal"); switchBottomTab("billing"); addProductToCart(activeQuickItemId, 1); }
function editQuickItemFromShop() { closeModal("shopItemQuickModal"); openProductModal(activeQuickItemId); }

function voicePriceCheck() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const rec = new SR();
  rec.lang = "hi-IN";
  rec.onresult = (e) => {
    const spoken = normalizeHindiVoice(e.results[0][0].transcript);
    document.getElementById("shopSearchInput").value = spoken;
    renderMyShopCatalog();
    const match = getShop().products.find(p => p.name.toLowerCase().includes(spoken));
    if (match) speak(`${match.name} ka rate ${match.sell} rupaye hai.`);
  };
  rec.start();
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

/* ==================== 7. DIRECT VOICE BILLING & CAMERA HUB ==================== */
let directVoiceRec = null, voiceKeepAliveActive = false, voiceMaxDurationTimer = null;
function triggerDirectVoiceBilling() {
  tapHaptic();
  playUiTick();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    const t = prompt("Item likhein (jaise: 2 chini aur 1 tel):");
    if (t) parseAndAddVoiceItems(t);
    return;
  }
  if (voiceKeepAliveActive) { stopDirectVoiceBilling(); return; }
  voiceKeepAliveActive = true;
  document.getElementById("liveVoiceStrip").classList.add("active");
  document.getElementById("directVoiceMicBtn").classList.add("listening");
  clearTimeout(voiceMaxDurationTimer);
  voiceMaxDurationTimer = setTimeout(stopDirectVoiceBilling, 12000);
  startVoiceLoop(SR);
}

function startVoiceLoop(SR) {
  if (!voiceKeepAliveActive) return;
  try {
    directVoiceRec = new SR();
    directVoiceRec.lang = "hi-IN";
    directVoiceRec.continuous = true;
    directVoiceRec.onresult = (e) => {
      const spoken = e.results[e.results.length - 1][0].transcript;
      document.getElementById("liveVoiceStatusText").innerText = `Suna: "${spoken}"`;
      parseAndAddVoiceItems(spoken);
    };
    directVoiceRec.onerror = stopDirectVoiceBilling;
    directVoiceRec.onend = () => {
      if (voiceKeepAliveActive) { try { directVoiceRec.start(); } catch (e) { stopDirectVoiceBilling(); } }
      else cleanupVoiceUI();
    };
    directVoiceRec.start();
  } catch (e) { stopDirectVoiceBilling(); }
}

function stopDirectVoiceBilling() {
  voiceKeepAliveActive = false;
  clearTimeout(voiceMaxDurationTimer);
  if (directVoiceRec) { try { directVoiceRec.stop(); } catch (e) {} directVoiceRec = null; }
  cleanupVoiceUI();
}
function cleanupVoiceUI() {
  document.getElementById("liveVoiceStrip")?.classList.remove("active");
  document.getElementById("directVoiceMicBtn")?.classList.remove("listening");
}

function parseAndAddVoiceItems(raw) {
  const text = normalizeHindiVoice(raw);
  let count = 0;
  getShop().products.forEach(p => {
    const kw = p.name.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (kw && text.includes(kw)) {
      const m = text.match(new RegExp("(\\d+)\\s*(kilo|kg|pkt|packet)?\\s*" + kw));
      addProductToCart(p.id, m ? parseInt(m[1], 10) : 1);
      count++;
    }
  });
  const amtM = text.match(/(\d+)\s*(ka|rupaye|rs)/);
  if (count === 0 && amtM) {
    const amt = parseInt(amtM[1], 10);
    insertItemAtTopOfCart({ uid: "u_" + Date.now(), id: "voice_" + Date.now(), name: "Bol Kar Item", emoji: "🎤", photo: "", unit: "Pcs", buy: Math.round(amt * 0.82), sell: amt, qty: 1 });
  }
}

function voiceFillField(id) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const rec = new SR();
  rec.lang = "hi-IN";
  rec.onresult = (e) => {
    const s = e.results[0][0].transcript.trim();
    document.getElementById(id).value = s.charAt(0).toUpperCase() + s.slice(1);
    playAddChime();
  };
  rec.start();
}

let hubContext = "BILL", unifiedScanner = null, hubTorchOn = false, hubScanCooldown = 0, lastSnappedPhotoDataUrl = "", lastSnappedVisSig = null;
function openSmartCameraHub(mode = "SCAN", ctx = "BILL") {
  hubContext = ctx;
  document.getElementById("photoMatchResultArea").style.display = "none";
  openModal("smartCameraHubModal");
  switchHubMode(mode);
}
function closeSmartCameraHub() { stopUnifiedScanner(); closeModal("smartCameraHubModal"); }
function switchHubMode(mode) {
  playUiTick();
  document.getElementById("hubTabScan").className = "del-opt" + (mode === "SCAN" ? " active" : "");
  document.getElementById("hubTabPhoto").className = "del-opt" + (mode === "PHOTO" ? " active" : "");
  document.getElementById("hubTabLoose").className = "del-opt" + (mode === "LOOSE" ? " active" : "");
  document.getElementById("hubPaneScan").style.display = mode === "SCAN" ? "flex" : "none";
  document.getElementById("hubPanePhoto").style.display = mode === "PHOTO" ? "flex" : "none";
  document.getElementById("hubPaneLoose").style.display = mode === "LOOSE" ? "flex" : "none";
  if (mode === "SCAN") startUnifiedScanner(); else stopUnifiedScanner();
  if (mode === "PHOTO") setTimeout(() => document.getElementById("directPhotoMatchInput").click(), 150);
  if (mode === "LOOSE") {
    setLooseUnit("Kg");
    document.getElementById("looseNameInput").value = "";
    document.getElementById("looseQtyInput").value = "1";
    document.getElementById("looseRateInput").value = "";
    updateLoosePreview();
  }
}

function startUnifiedScanner() {
  if (unifiedScanner || typeof Html5Qrcode === "undefined") return;
  setTimeout(() => {
    try {
      unifiedScanner = new Html5Qrcode("unifiedQrReader");
      unifiedScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 195, height: 88 } }, (txt) => {
        if (Date.now() - hubScanCooldown < 1600) return;
        hubScanCooldown = Date.now();
        playAddChime();
        const m = getShop().products.find(p => p.barcode === txt.trim());
        if (m) { if (activeViewName !== "billing") switchBottomTab("billing"); addProductToCart(m.id, 1); }
        else { closeSmartCameraHub(); openProductModal(null, txt.trim()); }
      }, () => {}).catch(() => {});
    } catch (e) {}
  }, 180);
}
function stopUnifiedScanner() { hubTorchOn = false; if (unifiedScanner) { unifiedScanner.stop().then(() => { unifiedScanner.clear(); unifiedScanner = null; }).catch(() => { unifiedScanner = null; }); } }
async function toggleHubTorch() {
  if (!unifiedScanner) return;
  try {
    hubTorchOn = !hubTorchOn;
    await unifiedScanner.applyVideoConstraints({ advanced: [{ torch: hubTorchOn }] });
    document.getElementById("hubTorchBtn").className = "torch-btn" + (hubTorchOn ? " active" : "");
  } catch (e) {}
}

async function handlePhotoMatchCapture(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  document.getElementById("photoMatchResultArea").style.display = "flex";
  document.getElementById("photoMatchStatusBadge").innerText = "🔍 Matching...";
  compressImageFile(f, 96, async (url, sig) => {
    lastSnappedPhotoDataUrl = url;
    lastSnappedVisSig = sig;
    document.getElementById("snappedProdImg").src = url;
    let ocr = "";
    if (typeof Tesseract !== "undefined") {
      try { const r = await Tesseract.recognize(url, "eng"); ocr = (r?.data?.text || "").toLowerCase(); } catch (e) {}
    }
    const scored = getShop().products.map(p => {
      let sc = p.visSig ? compareVisualSignatures(p.visSig, sig) : 0;
      if (sc < 65) sc = 0;
      if (ocr && ocr.includes(p.name.split(" ")[0].toLowerCase())) sc += 45;
      return { p, sc: Math.min(99, sc) };
    }).filter(x => x.sc >= 45).sort((a, b) => b.sc - a.sc).slice(0, 3);
    const box = document.getElementById("photoMatchCardsList");
    if (!scored.length) { document.getElementById("photoMatchStatusBadge").innerText = "⚠️ Match nahi mila"; box.innerHTML = ""; return; }
    document.getElementById("photoMatchStatusBadge").innerText = `✅ Match: ${scored[0].p.name}`;
    playAddChime();
    box.innerHTML = scored.map(m => `<div class="list-card" style="background:var(--emerald-tint);"><div class="avatar-circle">${renderProductVisual(m.p, false)}</div><div class="card-info"><h4>${m.p.name}</h4><p>₹${m.p.sell}</p></div><button class="mini-btn wa" onclick="closeSmartCameraHub(); switchBottomTab('billing'); addProductToCart('${m.p.id}', 1);">➕ Add</button></div>`).join("");
  });
}

function createNewProductFromSnappedPhoto() {
  const u = lastSnappedPhotoDataUrl, s = lastSnappedVisSig;
  closeSmartCameraHub();
  openProductModal(null, "");
  if (u) { tempProdPhoto = u; tempProdVisSig = s; document.getElementById("prodPhotoPreview").innerHTML = `<img src="${u}" />`; }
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
  const name = document.getElementById("looseNameInput").value.trim() || "Khula Samaan";
  const qty = parseFloat(document.getElementById("looseQtyInput").value), rate = parseFloat(document.getElementById("looseRateInput").value);
  if (!qty || qty <= 0 || !rate || rate <= 0) return;
  if (activeViewName !== "billing") switchBottomTab("billing");
  insertItemAtTopOfCart({ uid: "u_" + Date.now(), id: "loose_" + Date.now(), name, emoji: looseUnitMode === "Kg" ? "🌾" : "🛍️", photo: "", unit: looseUnitMode, buy: Math.round(rate * 0.85), sell: rate, qty });
  closeSmartCameraHub();
}

/* ==================== 8. SPOTLIGHT CALCULATOR ==================== */
function openKachchaCalc(isDirect) {
  calcDirectCheckout = isDirect;
  calcStr = "";
  calcMultiplier = null;
  document.getElementById("calcCustomNameInput").value = "";
  document.getElementById("calcExprLabel").innerText = "";
  document.getElementById("calcDisplay").innerText = "₹ 0";
  document.getElementById("slipCalcPad").style.display = isDirect ? "none" : "grid";
  document.getElementById("directKachchaPayRow").style.display = isDirect ? "grid" : "none";
  if (!isDirect) document.body.classList.add("calc-spotlight-open");
  openModal("calcModal");
}
function closeSpotlightCalc() { document.body.classList.remove("calc-spotlight-open"); closeModal("calcModal"); }
function pressCalc(d) { playUiTick(); if (calcStr.length >= 6) return; calcStr += d; refreshCalcScreen(); }
function pressCalcMultiply() { playUiTick(); const v = Number(calcStr); if (!v) return; calcMultiplier = v; calcStr = ""; refreshCalcScreen(); }
function clearCalc() { playUiTick(); calcStr = ""; calcMultiplier = null; refreshCalcScreen(); }
function refreshCalcScreen() {
  const c = Number(calcStr) || 0;
  if (calcMultiplier !== null) {
    document.getElementById("calcExprLabel").innerText = `₹${calcMultiplier} × ${c || '?'}`;
    document.getElementById("calcDisplay").innerText = "₹ " + (calcMultiplier * c);
  } else {
    document.getElementById("calcExprLabel").innerText = "";
    document.getElementById("calcDisplay").innerText = "₹ " + c;
  }
}
function voiceFillKachchaCalc() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const rec = new SR();
  rec.lang = "hi-IN";
  rec.onresult = (e) => {
    const raw = e.results[0][0].transcript.trim(), m = normalizeHindiVoice(raw).match(/(\d+)/);
    if (m) { calcStr = m[1]; calcMultiplier = null; refreshCalcScreen(); }
    const nm = raw.replace(/\d+/g, "").replace(/(rupaye|ka|ki|ke)/gi, "").trim();
    if (nm) document.getElementById("calcCustomNameInput").value = nm.charAt(0).toUpperCase() + nm.slice(1);
  };
  rec.start();
}
function confirmCalc(mode) {
  const c = Number(calcStr) || 0;
  const unitPrice = calcMultiplier !== null ? calcMultiplier : c;
  const qty = calcMultiplier !== null ? (c > 0 ? c : 1) : 1;
  if (!unitPrice || unitPrice <= 0) { if (mode === "DONE") closeSpotlightCalc(); return; }
  const name = document.getElementById("calcCustomNameInput").value.trim() || "Kachcha Saman";
  const obj = { uid: "u_" + Date.now(), id: "kachcha_" + Date.now(), name, emoji: "🧾", photo: "", unit: "Pcs", buy: Math.round(unitPrice * 0.82), sell: unitPrice, qty };
  if (mode === "ADD_MORE") {
    insertItemAtTopOfCart(obj);
    calcStr = "";
    calcMultiplier = null;
    document.getElementById("calcCustomNameInput").value = "";
    refreshCalcScreen();
    return;
  }
  if (mode === "DONE") { insertItemAtTopOfCart(obj); closeSpotlightCalc(); return; }
  closeSpotlightCalc();
  cart = [obj];
  cartDiscount = 0;
  isLoyaltyRedeemed = false;
  if (mode === "ONLINE") startOnlineQrCheckout();
  else if (mode === "UDHAAR") openUdhaarCheckout();
  else finalizeSale("CASH");
}

/* ==================== 9. PARCHI, LOYALTY POINTS & RETAIL INVOICE ==================== */
const renderProductVisual = (p, isGrid) => p.photo
  ? (isGrid ? `<img src="${p.photo}" class="prod-thumb" />` : `<img src="${p.photo}" />`)
  : (isGrid ? `<div class="emoji">${p.emoji || '📦'}</div>` : (p.emoji || '📦'));

function insertItemAtTopOfCart(item) {
  tapHaptic();
  playAddChime();
  newlyAddedUid = item.uid;
  cart.unshift(item);
  renderBilling();
  document.getElementById("parchiBox").scrollTop = 0;
}

function addProductToCart(prodId, qtyToAdd = 1) {
  tapHaptic();
  playAddChime();
  const prod = getShop().products.find(p => p.id === prodId);
  if (!prod) return;
  const idx = cart.findIndex(c => c.id === prod.id && c.sell === prod.sell && !c.isExchange);
  if (idx !== -1) {
    const ex = cart[idx];
    ex.qty = Math.round((ex.qty + qtyToAdd) * 100) / 100;
    ex.photo = prod.photo || ex.photo || "";
    newlyAddedUid = ex.uid;
    cart.splice(idx, 1);
    cart.unshift(ex);
  } else {
    const uid = "u_" + Date.now() + Math.random();
    newlyAddedUid = uid;
    cart.unshift({ uid, id: prod.id, name: prod.name, emoji: prod.emoji, photo: prod.photo || "", unit: prod.unit || "Pcs", buy: prod.buy, sell: prod.sell, qty: qtyToAdd, isExchange: false });
  }
  renderBilling();
  document.getElementById("parchiBox").scrollTop = 0;
}

function onBillingLoyaltyPhoneChange() {
  activeLoyaltyPhone = document.getElementById("billingLoyaltyPhone").value.replace(/\D/g, "");
  isLoyaltyRedeemed = false;
  renderBilling();
}

function toggleRedeemLoyaltyPoints() {
  playUiTick();
  isLoyaltyRedeemed = !isLoyaltyRedeemed;
  renderBilling();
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

function renderBilling() {
  const shop = getShop();
  const parchi = document.getElementById("parchiBox");
  const checkoutBar = document.getElementById("billingCheckoutBar");
  const loyaltyStrip = document.getElementById("loyaltyCheckoutStrip");

  renderTopHeader();

  if (cart.length === 0) {
    cartDiscount = 0;
    isLoyaltyRedeemed = false;
    parchi.innerHTML = `<div class="parchi-empty">🧾 Parchi khali hai.<br/>Photo tap karein, <b>Scan / Photo</b> dabayein, ya <b>Bol Kar</b> bolein.</div>`;
    checkoutBar.classList.remove("show");
    loyaltyStrip.classList.remove("show");
  } else {
    if (activeViewName === "billing") {
      checkoutBar.classList.add("show");
      loyaltyStrip.classList.toggle("show", !!shop.loyaltyEnabled);
    }
    const rowsHtml = cart.map((item, idx) => {
      const lineTotal = Math.round(item.sell * item.qty * 10) / 10;
      const blink = item.uid && item.uid === newlyAddedUid ? " just-added" : "";
      const exCls = item.isExchange ? " exchange-row" : "";
      const thumb = item.photo ? `<img src="${item.photo}" />` : (item.emoji || '📦');
      return `
        <div class="parchi-row${blink}${exCls}">
          <div class="parchi-item-tap" onclick="openEditCartItem(${idx})">
            <div class="parchi-thumb">${thumb}</div>
            <span class="parchi-name-text">${item.isExchange ? '🔄 ' : ''}${item.name}</span>
            <span class="inline-edit-pen">✏️</span>
          </div>
          <div class="qty-stepper"><button onclick="changeCartQty(${idx}, -1)">-</button><span>${item.qty}</span><button onclick="changeCartQty(${idx}, 1)">+</button></div>
          <div class="parchi-price">${item.isExchange ? '-₹' + Math.abs(lineTotal) : '₹' + lineTotal}</div>
          <button class="del-only-btn" onclick="removeCartItem(${idx})">🗑️</button>
        </div>
      `;
    }).join("");
    parchi.innerHTML = `<div class="parchi-header-strip"><span class="section-tag">Parchi (${cart.length})</span><button class="saaf-mini-btn" onclick="clearCart()">🗑️ Saaf</button></div>${rowsHtml}`;
    newlyAddedUid = null;
  }

  const subtotal = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0) * 10) / 10;
  if (cartDiscount > subtotal) cartDiscount = 0;
  const afterDisc = Math.max(0, subtotal - cartDiscount);
  const loy = getLoyaltyCalculation(afterDisc);
  const finalTotal = Math.max(0, Math.round((afterDisc - loy.redeemRs) * 10) / 10);

  const infoEl = document.getElementById("loyaltyBalanceInfo");
  const redBtn = document.getElementById("loyaltyRedeemBtn");
  if (activeLoyaltyPhone.length < 10) {
    infoEl.innerText = "10-digit no. daalein";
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
  const origEl = document.getElementById("cartOrigTotalDisplay");
  if (subtotal > finalTotal) { origEl.style.display = "inline"; origEl.innerText = "₹ " + subtotal; }
  else origEl.style.display = "none";

  const q = normalizeHindiVoice(document.getElementById("billingGridSearchInput").value || "");
  document.getElementById("billingPhotoGrid").innerHTML = shop.products.filter(p => !q || p.name.toLowerCase().includes(q)).map(p => `
    <div class="photo-tile" onclick="addProductToCart('${p.id}')">${renderProductVisual(p, true)}<div class="name">${p.name}</div><div class="rate">₹${p.sell}</div></div>
  `).join("");
}

function changeCartQty(idx, d) {
  playUiTick();
  const n = Math.round((cart[idx].qty + d) * 100) / 100;
  if (n <= 0) cart.splice(idx, 1);
  else cart[idx].qty = n;
  renderBilling();
}
function removeCartItem(idx) { playUndoTone(); cart.splice(idx, 1); renderBilling(); }
function clearCart() { playUndoTone(); cart = []; cartDiscount = 0; isLoyaltyRedeemed = false; renderBilling(); }

let editingCartIdx = -1;
function openEditCartItem(idx) {
  editingCartIdx = idx;
  const it = cart[idx];
  document.getElementById("editCartName").value = it.name;
  document.getElementById("editCartQty").value = it.qty;
  document.getElementById("editCartRate").value = Math.abs(it.sell);
  document.getElementById("isExchangeReturnCheck").checked = !!it.isExchange;
  document.getElementById("updateMasterRateCheck").checked = false;
  openModal("editCartItemModal");
}

function saveCartItemEdit() {
  if (editingCartIdx < 0) return;
  const nm = document.getElementById("editCartName").value.trim();
  const qty = parseFloat(document.getElementById("editCartQty").value);
  const rt = parseFloat(document.getElementById("editCartRate").value);
  const isEx = document.getElementById("isExchangeReturnCheck").checked;
  if (!qty || qty <= 0 || isNaN(rt)) return;
  const it = cart[editingCartIdx];
  if (nm) it.name = nm;
  it.qty = qty;
  it.isExchange = isEx;
  it.sell = isEx ? -Math.abs(rt) : Math.abs(rt);
  if (document.getElementById("updateMasterRateCheck").checked && !isEx) {
    const p = getShop().products.find(x => x.id === it.id);
    if (p) { if (nm) p.name = nm; p.sell = Math.abs(rt); saveState(); }
  }
  closeModal("editCartItemModal");
  renderBilling();
  playAddChime();
}

function openBargainModal() {
  if (!cart.length) return;
  const sub = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0));
  document.getElementById("bargainOrigLabel").innerText = "₹ " + sub;
  document.getElementById("bargainFinalInput").value = Math.max(0, sub - cartDiscount);
  openModal("bargainModal");
}
function applyQuickBargain(m) {
  const sub = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0));
  const inp = document.getElementById("bargainFinalInput");
  const c = Number(inp.value) || sub;
  inp.value = m === "RESET" ? sub : m === "ROUND" ? Math.floor(c / 10) * 10 : Math.max(0, c - m);
}
function confirmBargainTotal() {
  const sub = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0));
  const f = parseFloat(document.getElementById("bargainFinalInput").value);
  if (!isNaN(f) && f >= 0) cartDiscount = Math.max(0, sub - f);
  closeModal("bargainModal");
  renderBilling();
}

/* ==================== 10. PRODUCT SAVE + RATE HIKE ALERT ==================== */
let editingProdId = null, tempProdPhoto = "", tempProdVisSig = null, prodModalUnit = "Pcs";
function setProdModalUnit(u) {
  prodModalUnit = u;
  document.getElementById("prodUnitPieceBtn").className = "v-unit-btn" + (u === "Pcs" ? " active" : "");
  document.getElementById("prodUnitKiloBtn").className = "v-unit-btn" + (u === "Kg" ? " active" : "");
}

function openProductModal(id = null, code = "") {
  editingProdId = id;
  tempProdPhoto = "";
  tempProdVisSig = null;
  document.getElementById("customBarcodePreviewBox").style.display = "none";
  document.getElementById("prodBuyFieldWrap").style.display = isStaffMode ? "none" : "flex";
  if (id) {
    const p = getShop().products.find(x => x.id === id);
    document.getElementById("prodModalHeading").innerText = "✏️ Edit Product";
    document.getElementById("prodNameInput").value = p.name;
    document.getElementById("prodBuyInput").value = p.buy;
    document.getElementById("prodSellInput").value = p.sell;
    document.getElementById("prodStockInput").value = p.stock;
    setProdModalUnit(p.unit === "Kg" ? "Kg" : "Pcs");
    document.getElementById("prodTagInput").value = p.tag || "NONE";
    document.getElementById("prodAlertLimitInput").value = p.alertLimit || 5;
    document.getElementById("prodBarcodeInput").value = p.barcode || "";
    tempProdPhoto = p.photo || "";
    tempProdVisSig = p.visSig || null;
    document.getElementById("prodPhotoPreview").innerHTML = p.photo ? `<img src="${p.photo}" />` : (p.emoji || "📦");
  } else {
    document.getElementById("prodModalHeading").innerText = "+ Add Product";
    document.getElementById("prodNameInput").value = "";
    document.getElementById("prodBuyInput").value = "";
    document.getElementById("prodSellInput").value = "";
    document.getElementById("prodStockInput").value = "10";
    setProdModalUnit("Pcs");
    document.getElementById("prodTagInput").value = "NONE";
    document.getElementById("prodAlertLimitInput").value = "5";
    document.getElementById("prodBarcodeInput").value = code;
    document.getElementById("prodPhotoPreview").innerHTML = "📸";
  }
  openModal("productModal");
}

function handleProductPhotoUpload(ev) {
  const f = ev.target.files[0];
  if (!f) return;
  compressImageFile(f, 96, (url, sig) => {
    tempProdPhoto = url;
    tempProdVisSig = sig;
    document.getElementById("prodPhotoPreview").innerHTML = `<img src="${url}" />`;
    playAddChime();
  });
}

function generateCustomProductBarcode() {
  let c = document.getElementById("prodBarcodeInput").value.trim();
  if (!c) { c = "890" + String(Math.floor(100000000 + Math.random() * 900000000)); document.getElementById("prodBarcodeInput").value = c; }
  document.getElementById("customBarcodePreviewBox").style.display = "block";
  if (typeof JsBarcode !== "undefined") try { JsBarcode("#generatedBarcodeSvg", c, { width: 2, height: 50, fontSize: 13 }); } catch (e) {}
}

function printGeneratedBarcode() {
  document.getElementById("printableArea").innerHTML = `<div style="text-align:center; padding:20px;"><div>${document.getElementById("prodNameInput").value}</div>${document.getElementById("generatedBarcodeSvg").outerHTML}</div>`;
  window.print();
}

function saveProductForm() {
  const name = document.getElementById("prodNameInput").value.trim();
  const sell = Number(document.getElementById("prodSellInput").value);
  const buy = Number(document.getElementById("prodBuyInput").value) || 0;
  const stock = Number(document.getElementById("prodStockInput").value) || 0;
  const tag = document.getElementById("prodTagInput").value;
  const alertLimit = Number(document.getElementById("prodAlertLimitInput").value) || 5;
  const barcode = document.getElementById("prodBarcodeInput").value.trim();
  if (!name || !sell || sell <= 0) return;

  const shop = getShop();
  let rateHikeProd = null, oldBuy = 0;

  if (editingProdId) {
    const p = shop.products.find(x => x.id === editingProdId);
    if (p) {
      if (buy > p.buy && p.buy > 0) { rateHikeProd = p; oldBuy = p.buy; }
      p.name = name; p.buy = buy; p.sell = sell; p.stock = stock; p.unit = prodModalUnit;
      p.tag = tag; p.alertLimit = alertLimit; p.barcode = barcode;
      if (tempProdPhoto) { p.photo = tempProdPhoto; p.visSig = tempProdVisSig; }
      cart.forEach(c => { if (c.id === p.id) { c.photo = p.photo || ""; c.name = p.name; } });
    }
  } else {
    const np = { id: "prod_" + Date.now(), name, emoji: prodModalUnit === "Kg" ? "🌾" : "📦", photo: tempProdPhoto, visSig: tempProdVisSig, buy, sell, stock, unit: prodModalUnit, tag, alertLimit, barcode };
    shop.products.unshift(np);
    if (activeViewName === "billing") addProductToCart(np.id, 1);
  }

  saveState();
  closeModal("productModal");
  renderAll();
  playAddChime();

  if (rateHikeProd) {
    const suggestedSell = sell + (buy - oldBuy);
    document.getElementById("rateHikeMsg").innerText = `⚠️ ${name} ka kharid rate ₹${oldBuy} se badh kar ₹${buy} ho gaya hai! Purana munafa bachane ke liye selling rate ₹${suggestedSell} karein.`;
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

/* ==================== 11. CHECKOUT, INVOICE, UDHAAR & WHOLESALER KHATA ==================== */
function startOnlineQrCheckout() {
  if (!cart.length) return;
  const shop = getShop();
  const sub = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0));
  const loy = getLoyaltyCalculation(Math.max(0, sub - cartDiscount));
  const tot = Math.max(0, sub - cartDiscount - loy.redeemRs);
  const upi = shop.upiId || "dukaansathi@upi";
  document.getElementById("qrPayAmountBig").innerText = "₹ " + tot;
  document.getElementById("checkoutQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(`upi://pay?pa=${upi}&pn=${shop.name}&am=${tot}&cu=INR`)}`;
  document.getElementById("checkoutUpiLabel").innerText = "UPI: " + upi;
  openModal("onlineQrModal");
}
function confirmOnlinePaymentReceived() { closeModal("onlineQrModal"); finalizeSale("ONLINE"); }

function finalizeSale(mode, customerId = null) {
  if (!cart.length) return;
  stopDirectVoiceBilling();
  const shop = getShop();
  const subtotal = Math.round(cart.reduce((s, i) => s + i.sell * i.qty, 0) * 10) / 10;
  const discount = Math.min(subtotal, cartDiscount);
  const afterDisc = Math.max(0, subtotal - discount);
  const loy = getLoyaltyCalculation(afterDisc);
  const total = Math.max(0, Math.round((afterDisc - loy.redeemRs) * 10) / 10);
  const profit = Math.round(cart.reduce((s, i) => s + (i.sell - i.buy) * i.qty, 0) - discount - loy.redeemRs);

  cart.forEach(c => {
    const p = shop.products.find(x => x.id === c.id);
    if (p) {
      p.stock = Math.max(0, Math.round((p.stock - (c.isExchange ? -c.qty : c.qty)) * 100) / 100);
      if (!c.isExchange) {
        p.soldCount = (p.soldCount || 0) + c.qty;
        p.totalProfitEarned = (p.totalProfitEarned || 0) + Math.round((c.sell - c.buy) * c.qty);
      }
    }
  });

  shop.salesToday = Math.round((shop.salesToday + total) * 10) / 10;
  shop.profitToday = Math.round(shop.profitToday + profit);

  let custName = "Walk-in Grahak", custPhone = activeLoyaltyPhone;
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
    }
  }

  let finalPtsBalance = 0;
  if (custPhone && custPhone.length === 10) {
    const crmCust = autoUpsertCustomer(custPhone, custName === "Walk-in Grahak" ? "" : custName, total, cart);
    if (crmCust && shop.loyaltyEnabled) {
      crmCust.points = Math.max(0, (crmCust.points || 0) - loy.redeemRs) + loy.earnedPts;
      finalPtsBalance = crmCust.points;
    }
  }

  const serialNum = shop.billSerial || ((shop.billsToday ? shop.billsToday.length : 0) + 1);
  const billNo = "#" + String(serialNum).padStart(3, "0");
  shop.billSerial = serialNum + 1;

  const billObj = {
    id: "bill_" + Date.now(),
    billNo,
    time: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    total,
    origTotal: subtotal,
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
  lastCreatedBill = billObj;
  cart = [];
  cartDiscount = 0;
  isLoyaltyRedeemed = false;
  activeLoyaltyPhone = "";
  document.getElementById("billingLoyaltyPhone").value = "";
  saveState();
  renderAll();
  openThermalReceiptModal(billObj);
  showUndoToast(billObj);
  playSuccessChord();
  speak(`${total} rupaye ${mode.toLowerCase()} bill ban gaya.`);
}

function openThermalReceiptModal(b) {
  const shop = getShop();
  document.getElementById("walkinSharePhone").value = b.customerPhone || "";
  const rows = b.items.map(i => `<div class="inv-table-row"><div style="font-weight:700;">${i.isExchange ? '🔄 ' : ''}${i.name}</div><div style="text-align:center;">${i.qty}</div><div style="text-align:right;">₹${Math.abs(i.sell)}</div><div style="text-align:right; font-weight:800;">${i.isExchange ? '-₹' : '₹'}${Math.abs(Math.round(i.sell * i.qty * 10) / 10)}</div></div>`).join("");
  const sub = b.origTotal || b.total, disc = b.discount || 0;

  document.getElementById("thermalPaperContent").innerHTML = `
    <div style="text-align:center; padding-bottom:6px;">
      <div style="font-weight:900; font-size:15.5px;">${shop.name.toUpperCase()}</div>
      <div style="font-size:10px; color:#475569;">RETAIL INVOICE • ${b.billNo || '#001'} • ${b.time}</div>
      <div style="font-size:10.5px; color:#334155; margin-top:2px;">To: ${b.customerName} (${b.mode})</div>
    </div>
    <div class="inv-table-head"><div>Item</div><div style="text-align:center;">Qty</div><div style="text-align:right;">Rate</div><div style="text-align:right;">Total</div></div>
    ${rows}
    <div style="margin-top:6px; padding-top:5px; border-top:1.5px dashed #0f172a;">
      <div class="inv-summary-line"><span>Items: ${b.items.length}</span><span>Subtotal: ₹${sub}</span></div>
      ${disc > 0 ? `<div class="inv-summary-line" style="color:#059669; font-weight:700;"><span>Chhoot (Discount)</span><span>- ₹${disc}</span></div>` : ''}
      ${b.pointsRedeemed > 0 ? `<div class="inv-summary-line" style="color:#d97706; font-weight:700;"><span>🎁 Points Redeemed</span><span>- ₹${b.pointsRedeemed}</span></div>` : ''}
      <div class="inv-summary-line" style="font-size:15.5px; font-weight:900; margin-top:4px; padding-top:4px; border-top:1.5px solid #0f172a;"><span>GRAND TOTAL</span><span>₹${b.total}</span></div>
      ${b.customerPhone && shop.loyaltyEnabled ? `<div style="margin-top:5px; padding:4px 6px; background:#fffbeb; border-radius:6px; font-size:10.5px; font-weight:800; color:#92400e; text-align:center;">🎁 Earned: +${b.pointsEarned || 0} Pts | Balance: ${b.pointsBalance || 0} Pts</div>` : ''}
    </div>
  `;
  openModal("billReceiptModal");
}

function shareLastBillOnWhatsApp() {
  if (!lastCreatedBill) return;
  const shop = getShop(), ph = document.getElementById("walkinSharePhone").value.replace(/\D/g, "");
  if (ph.length === 10) { autoUpsertCustomer(ph, "", lastCreatedBill.total, lastCreatedBill.items); saveState(); }
  const lines = lastCreatedBill.items.map(i => `• ${i.name} | ${i.qty} × ₹${Math.abs(i.sell)} = ₹${Math.round(i.sell * i.qty * 10) / 10}`).join("\n");
  const loyLine = (lastCreatedBill.customerPhone && shop.loyaltyEnabled) ? `\n🎁 Points Balance: ${lastCreatedBill.pointsBalance || 0} Pts` : "";
  const msg = `🧾 *${shop.name} - Invoice ${lastCreatedBill.billNo || ''}*\n${lines}\n\n*Grand Total: ₹${lastCreatedBill.total}* (${lastCreatedBill.mode})${loyLine}`;
  window.open(`https://wa.me/${ph.length >= 10 ? "91" + ph : ""}?text=${encodeURIComponent(msg)}`, "_blank");
}

function showUndoToast(b) {
  const bar = document.getElementById("undoBar");
  document.getElementById("undoText").innerText = `✅ ₹${b.total} ka bill bana`;
  bar.classList.add("show");
  clearTimeout(undoTimeout);
  undoTimeout = setTimeout(() => bar.classList.remove("show"), 5500);
}
function undoLastSale() {
  if (!lastCreatedBill) return;
  reverseBillRecord(lastCreatedBill.id);
  document.getElementById("undoBar").classList.remove("show");
  closeModal("billReceiptModal");
  lastCreatedBill = null;
  playUndoTone();
}
function reverseBillRecord(id) {
  const shop = getShop(), idx = shop.billsToday.findIndex(b => b.id === id);
  if (idx === -1) return;
  const b = shop.billsToday[idx];
  shop.salesToday = Math.max(0, shop.salesToday - b.total);
  shop.profitToday = Math.max(0, shop.profitToday - b.profit);
  if (b.mode === "CASH") shop.cashToday = Math.max(0, shop.cashToday - b.total);
  else if (b.mode === "ONLINE") shop.onlineToday = Math.max(0, (shop.onlineToday || 0) - b.total);
  else if (b.mode === "UDHAAR" && b.customerId) {
    const c = shop.customers.find(x => x.id === b.customerId);
    if (c) c.balance = Math.max(0, c.balance - b.total);
  }
  b.items?.forEach(it => { const p = shop.products.find(x => x.id === it.id); if (p) p.stock += (it.isExchange ? -it.qty : it.qty); });
  shop.billsToday.splice(idx, 1);
  saveState();
  renderAll();
}

function selectVaadaChip(btn, days) {
  selectedVaadaOffsetDays = days;
  document.querySelectorAll("#vaadaChipsRow .sample-chip").forEach(c => c.classList.remove("active"));
  btn.classList.add("active");
}
function openUdhaarCheckout() {
  if (!cart.length) return;
  selectedVaadaOffsetDays = 1;
  document.getElementById("udhaarPickList").innerHTML = getShop().customers.map(c => `
    <div class="list-card" style="cursor:pointer;" onclick="closeModal('udhaarPickModal'); finalizeSale('UDHAAR', '${c.id}')">
      <div class="avatar-circle">${c.photo ? `<img src="${c.photo}" />` : (c.emoji || '🧑')}</div>
      <div class="card-info"><h4>${c.name}</h4><p style="color:var(--crimson);">Baki: ₹${c.balance}</p></div>
      <span style="font-weight:800; color:var(--crimson);">Chunein →</span>
    </div>
  `).join("");
  openModal("udhaarPickModal");
}

/* ==================== 12. MY SALES: SHEET, KHATA, CUSTOMERS CRM, GALLA ==================== */
function switchSalesSubTab(tab) {
  playUiTick();
  ["Sheet", "Khata", "Customers", "Galla"].forEach(t => {
    document.getElementById("salesTab" + t).className = "del-opt" + (tab === t.toUpperCase() ? " active" : "");
    document.getElementById("salesPane" + t).style.display = tab === t.toUpperCase() ? "flex" : "none";
  });
  if (tab === "SHEET") renderSalesDataSheet();
  if (tab === "KHATA") renderKhata();
  if (tab === "CUSTOMERS") renderCustomerCrmList();
  if (tab === "GALLA") renderGalla();
}

function switchKhataLedgerMode(mode) {
  playUiTick();
  document.getElementById("khataModeCustBtn").className = "del-opt" + (mode === "CUSTOMER" ? " active" : "");
  document.getElementById("khataModeSuppBtn").className = "del-opt" + (mode === "WHOLESALER" ? " active" : "");
  document.getElementById("khataCustomerPane").style.display = mode === "CUSTOMER" ? "flex" : "none";
  document.getElementById("khataWholesalerPane").style.display = mode === "WHOLESALER" ? "flex" : "none";
  if (mode === "WHOLESALER") renderSuppliers();
}

function renderSalesDataSheet() {
  const shop = getShop();
  document.getElementById("sheetCashVal").innerText = "₹ " + Math.round(shop.cashToday || 0);
  document.getElementById("sheetOnlineVal").innerText = "₹ " + Math.round(shop.onlineToday || 0);
  document.getElementById("sheetUdhaarVal").innerText = "₹ " + Math.round(shop.udhaarToday || 0);
  document.getElementById("sheetTotalSalesVal").innerText = "₹ " + Math.round(shop.salesToday || 0).toLocaleString("en-IN");
  document.getElementById("sheetProfitVal").innerText = isStaffMode ? "🔒 Locked" : (appState.hideProfit ? "₹ ****" : "₹ " + Math.round(shop.profitToday || 0).toLocaleString("en-IN"));

  const days = [...(shop.sevenDaySales || []), { day: "Today", amt: Math.round(shop.salesToday), isToday: true }];
  const maxA = Math.max(...days.map(d => d.amt), 100);
  document.getElementById("sevenDayChartBox").innerHTML = days.map(d => `<div class="bar-col"><div class="bar-amt">₹${d.amt >= 1000 ? (d.amt/1000).toFixed(1)+'k' : d.amt}</div><div class="bar-fill ${d.isToday ? 'today' : ''}" style="height:${Math.max(8, Math.round((d.amt/maxA)*80))}%;"></div><div class="bar-day">${d.day}</div></div>`).join("");

  const list = shop.billsToday || [];
  document.getElementById("billHistoryList").innerHTML = !list.length ? `<div class="parchi-empty">Aaj koi bill nahi bana.</div>` : list.map(b => `
    <div class="list-card" style="padding:9px 11px;">
      <div class="card-info" onclick='lastCreatedBill = ${JSON.stringify(b).replace(/'/g, "&apos;")}; openThermalReceiptModal(lastCreatedBill);'>
        <h4>${b.billNo || ''} ₹${b.total} • <span style="color:${b.mode === 'UDHAAR' ? 'var(--crimson)' : b.mode === 'ONLINE' ? 'var(--emerald)' : 'var(--gold)'};">${b.mode}</span></h4>
        <small>${b.customerName} (${b.time})</small>
      </div>
      <button class="mini-btn" style="background:var(--crimson-tint); color:var(--crimson);" onclick="reverseBillRecord('${b.id}'); renderSalesDataSheet();">🗑️</button>
    </div>
  `).join("");
}

function shareTijoriReportWhatsApp() {
  const shop = getShop();
  const msg = `🏦 *${shop.name} - Dukaan Ki Tijori Report*\n\n💰 Kul Bikri: ₹${shop.salesToday}\n💵 Cash: ₹${shop.cashToday || 0}\n📱 Online (UPI): ₹${shop.onlineToday || 0}\n📕 Udhaar: ₹${shop.udhaarToday || 0}\n` + (isStaffMode ? "" : `📈 Net Munafa: ₹${shop.profitToday}`);
  window.open(`https://wa.me/91${OWNER_PHONE}?text=${encodeURIComponent(msg)}`, "_blank");
}

function renderKhata() {
  const shop = getShop(), q = normalizeHindiVoice(document.getElementById("khataSearchInput").value || "");
  const todayStr = new Date().toISOString().slice(0, 10);
  const dueToday = shop.customers.filter(c => c.balance > 0 && c.vaadaDate && c.vaadaDate <= todayStr);
  const banner = document.getElementById("vaadaDueBanner");
  if (dueToday.length > 0) {
    banner.style.display = "block";
    banner.innerText = `🔔 Aaj Ki Vasooli: ${dueToday.length} grahakon se ₹${dueToday.reduce((s, c) => s + c.balance, 0)} lena hai!`;
  } else banner.style.display = "none";

  document.getElementById("khataTotalDue").innerText = "₹ " + shop.customers.reduce((s, c) => s + c.balance, 0);
  const filtered = shop.customers.filter(c => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  document.getElementById("khataList").innerHTML = filtered.map(c => `
    <div class="list-card" style="padding:10px 12px;">
      <div class="avatar-circle" onclick="openCustomerMemoryModal('${c.id}')">${c.photo ? `<img src="${c.photo}" />` : (c.emoji || '🧑')}</div>
      <div class="card-info" onclick="openCustomerMemoryModal('${c.id}')">
        <h4>${c.name}</h4>
        <p style="color:${c.balance > 0 ? 'var(--crimson)' : 'var(--emerald)'};">${c.balance > 0 ? 'Baki: ₹ ' + c.balance : '✅ Clear'}</p>
        ${c.vaadaDate && c.balance > 0 ? `<small style="color:var(--gold); font-weight:700;">📅 Vaada: ${c.vaadaDate}</small>` : ''}
      </div>
      <div class="card-actions">
        <button class="mini-btn wa" onclick="sendWhatsAppReminder('${c.id}')">💬</button>
        <button class="mini-btn jama" onclick="openJamaModal('${c.id}')">₹ Jama</button>
      </div>
    </div>
  `).join("");
}

function renderSuppliers() {
  const shop = getShop();
  document.getElementById("supplierTotalDue").innerText = "₹ " + (shop.suppliers || []).reduce((s, x) => s + x.balance, 0);
  document.getElementById("supplierList").innerHTML = (shop.suppliers || []).map(s => `
    <div class="list-card">
      <div class="card-info"><h4>🚚 ${s.name}</h4><p style="color:var(--royal-deep);">Dena Hai: ₹${s.balance}</p><small>📞 ${s.phone}</small></div>
      <button class="mini-btn jama" onclick="openSupplierTxnModal('${s.id}')">₹ Entry</button>
    </div>
  `).join("");
}
function openAddSupplierModal() { document.getElementById("suppNameInput").value = ""; document.getElementById("suppPhoneInput").value = ""; document.getElementById("suppOpeningDueInput").value = ""; openModal("addSupplierModal"); }
function saveNewSupplier() {
  const name = document.getElementById("suppNameInput").value.trim(), phone = document.getElementById("suppPhoneInput").value.replace(/\D/g, ""), balance = Number(document.getElementById("suppOpeningDueInput").value) || 0;
  if (!name) return;
  getShop().suppliers.unshift({ id: "s_" + Date.now(), name, phone, balance });
  saveState(); closeModal("addSupplierModal"); renderSuppliers(); playAddChime();
}
function openSupplierTxnModal(id) { activeSuppId = id; const s = getShop().suppliers.find(x => x.id === id); document.getElementById("suppTxnTitle").innerText = `${s.name} (Baki: ₹${s.balance})`; document.getElementById("suppTxnAmountInput").value = ""; openModal("supplierTxnModal"); }
function updateSupplierBalance(type) {
  const amt = Number(document.getElementById("suppTxnAmountInput").value);
  if (!amt || amt <= 0) return;
  const s = getShop().suppliers.find(x => x.id === activeSuppId);
  if (s) s.balance = type === "ADD_BILL" ? s.balance + amt : Math.max(0, s.balance - amt);
  saveState(); closeModal("supplierTxnModal"); renderSuppliers(); playSuccessChord();
}

function renderCustomerCrmList() {
  const shop = getShop(), q = (document.getElementById("crmSearchInput").value || "").toLowerCase().trim();
  document.getElementById("crmTotalCountTitle").innerText = `${shop.customers.length} Regular Customers`;
  const list = shop.customers.filter(c => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  document.getElementById("crmCustomerList").innerHTML = list.map(c => `
    <div class="list-card" onclick="openCustomerMemoryModal('${c.id}')">
      <div class="avatar-circle">${c.photo ? `<img src="${c.photo}" />` : (c.emoji || '🧑')}</div>
      <div class="card-info">
        <h4>${c.name}</h4>
        <p style="color:var(--emerald-deep);">📱 ${c.phone} • 🎁 ${c.points || 0} Pts</p>
        <small>Spend: ₹${c.totalSpend || 0} • Visits: ${c.visits || 1}</small>
      </div>
      <span style="font-size:13px; font-weight:800; color:var(--royal);">History →</span>
    </div>
  `).join("");
}

/* Galla Match */
let lastGallaCounted = 0;
function renderGalla() { calcGalla(); }
function calcGalla() {
  const shop = getShop(), exp = Number(document.getElementById("gallaExpenseInput").value || 0);
  const expected = Math.max(0, Math.round((shop.cashToday || 0) - exp));
  document.getElementById("gallaExpected").innerText = "₹ " + expected;
  const denoms = [
    { id: "note500", sub: "sub500", val: 500 }, { id: "note200", sub: "sub200", val: 200 },
    { id: "note100", sub: "sub100", val: 100 }, { id: "note50", sub: "sub50", val: 50 },
    { id: "note20", sub: "sub20", val: 20 }, { id: "note10", sub: "sub10", val: 10 },
    { id: "coin5", sub: "sub5", val: 5 }, { id: "coin2", sub: "sub2", val: 2 }, { id: "coin1", sub: "sub1", val: 1 }
  ];
  let counted = 0;
  denoms.forEach(d => { const r = Number(document.getElementById(d.id).value || 0) * d.val; counted += r; document.getElementById(d.sub).innerText = "₹ " + r; });
  lastGallaCounted = counted;
  const diff = counted - expected, box = document.getElementById("gallaVerdict");
  if (diff === 0) { box.className = "verdict-box match"; box.innerText = `✅ GALLA MATCH HAI (Ginti: ₹ ${counted})`; }
  else if (diff < 0) { box.className = "verdict-box diff"; box.innerText = `⚠️ ₹ ${Math.abs(diff)} KAM HAIN (Ginti: ₹${counted})`; }
  else { box.className = "verdict-box diff"; box.innerText = `ℹ️ ₹ ${diff} ZYADA HAIN (Ginti: ₹${counted})`; }
}
function sendGallaReportToBusinessNumber() {
  const shop = getShop(), exp = Number(document.getElementById("gallaExpenseInput").value || 0), left = Number(document.getElementById("gallaNextOpeningInput").value || 0);
  const msg = `💰 *${shop.name} - Galla Report*\nCash: ₹${shop.cashToday || 0} | Online: ₹${shop.onlineToday || 0}\nKharcha: ₹${exp} | Ginti: ₹${lastGallaCounted}\nKal Opening: ₹${left}`;
  window.open(`https://wa.me/91${OWNER_PHONE}?text=${encodeURIComponent(msg)}`, "_blank");
}
function closeDayAndRollover() {
  const left = Number(document.getElementById("gallaNextOpeningInput").value || 0);
  if (!confirm(`Aaj ka hisaab close karke kal ke liye galle mein ₹${left} opening set karein?`)) return;
  const shop = getShop();
  shop.salesToday = 0; shop.profitToday = 0; shop.onlineToday = 0; shop.udhaarToday = 0;
  shop.cashToday = left; shop.billsToday = [];
  ["note500","note200","note100","note50","note20","note10","coin5","coin2","coin1","gallaExpenseInput","gallaNextOpeningInput"].forEach(id => document.getElementById(id).value = "");
  saveState(); renderAll(); playSuccessChord();
}

/* ==================== 13. PROFILE, LOYALTY SETTINGS, CUSTOMERS & ONLINE STORE ==================== */
function openProfileModal(tab = "PLAN") { openModal("profileModal"); renderProfileModal(); switchProfileTab(tab); }
function switchProfileTab(tab) {
  playUiTick();
  ["Plan", "Settings", "Staff"].forEach(t => {
    document.getElementById("profTab" + t).className = "del-opt" + (tab === t.toUpperCase() ? " active" : "");
    document.getElementById("profPane" + t).style.display = tab === t.toUpperCase() ? "flex" : "none";
  });
}
function renderProfileModal() {
  const shop = getShop();
  document.getElementById("profileLogoPreview").innerHTML = renderStoreLogoHtml(shop);
  document.getElementById("profileStoreNameText").innerText = shop.name;
  document.getElementById("profilePhoneText").innerText = OWNER_PHONE;
  document.getElementById("activePlanLabel").innerText = shop.planName || "Free trial active";
  document.getElementById("trialDaysLeftVal").innerText = shop.daysLeft;
  document.getElementById("loyaltyEnabledSelect").value = shop.loyaltyEnabled ? "ON" : "OFF";
  document.getElementById("loyaltySpendInput").value = shop.loyaltySpendPerPoint || 100;
  document.getElementById("loyaltyEarnPtsInput").value = shop.loyaltyEarnPts || 2;
  document.getElementById("profileUpiInput").value = shop.upiId || "";
  document.getElementById("ownerPhoneInput").value = OWNER_PHONE;
  document.getElementById("generatedStaffCodeBox").innerText = shop.staffCode || "------";
}
function saveLoyaltySettings() {
  const shop = getShop();
  shop.loyaltyEnabled = document.getElementById("loyaltyEnabledSelect").value === "ON";
  shop.loyaltySpendPerPoint = Math.max(1, Number(document.getElementById("loyaltySpendInput").value) || 100);
  shop.loyaltyEarnPts = Math.max(1, Number(document.getElementById("loyaltyEarnPtsInput").value) || 2);
  saveState(); renderBilling(); playAddChime();
}
function handleStoreLogoUpload(ev) { const f = ev.target.files[0]; if (!f) return; compressImageFile(f, 96, (u) => { getShop().logo = u; saveState(); renderProfileModal(); renderTopHeader(); }); }
function editStoreNameInline() { const n = prompt("Dukaan ka naam:", getShop().name); if (n && n.trim()) { getShop().name = n.trim(); saveState(); renderProfileModal(); renderTopHeader(); } }
function activateSubscriptionPlan(nm, d) { const s = getShop(); s.planName = nm + " active"; s.daysLeft = (Number(s.daysLeft) || 0) + d; saveState(); renderProfileModal(); renderTopHeader(); playSuccessChord(); }
function logoutShopAccount() {
  if (isStaffMode) { isStaffMode = false; localStorage.setItem("dukaanIsStaffMode", "false"); closeModal("profileModal"); renderAll(); return; }
  const p = prompt("Naya 10-digit Mobile Number:", OWNER_PHONE);
  if (p && p.replace(/\D/g, "").length >= 10) { document.getElementById("ownerPhoneInput").value = p.replace(/\D/g, ""); linkAndRestorePhone(); }
}
function deleteShopAccount() {
  if (!confirm("Saara data reset/delete karein?")) return;
  localStorage.removeItem("dukaanSathiState");
  appState = JSON.parse(JSON.stringify(DEFAULT_SINGLE_STATE));
  cart = [];
  saveState();
  closeModal("profileModal");
  renderAll();
}
function saveShopUpi() { getShop().upiId = document.getElementById("profileUpiInput").value.trim(); saveState(); playAddChime(); }
async function generateStaffJoiningCode() {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  getShop().staffCode = code;
  document.getElementById("generatedStaffCodeBox").innerText = code;
  saveState();
  playAddChime();
  if (db) try { await db.collection("staff_codes").doc(code).set({ ownerPhone: OWNER_PHONE }); } catch (e) {}
}
async function joinShopWithStaffCode() {
  const code = document.getElementById("joinStaffCodeInput").value.replace(/\D/g, "");
  if (code.length !== 6) return;
  if (getShop().staffCode === code) { isStaffMode = true; localStorage.setItem("dukaanIsStaffMode", "true"); closeModal("profileModal"); renderAll(); return; }
  if (!db) return;
  try {
    const s = await db.collection("staff_codes").doc(code).get();
    if (!s.exists) return;
    const o = await db.collection("dukaan_backups").doc(s.data().ownerPhone).get();
    if (o.exists && o.data().state) {
      OWNER_PHONE = s.data().ownerPhone;
      localStorage.setItem("dukaanOwnerPhone", OWNER_PHONE);
      localStorage.setItem("dukaanSathiState", JSON.stringify(o.data().state));
      appState = loadAndMigrateState();
      isStaffMode = true;
      localStorage.setItem("dukaanIsStaffMode", "true");
      closeModal("profileModal");
      renderAll();
    }
  } catch (e) {}
}

let tempCustPhoto = "";
function openAddCustomerModal() {
  tempCustPhoto = "";
  document.getElementById("custNameInput").value = "";
  document.getElementById("custPhoneInput").value = "";
  document.getElementById("custAddressInput").value = "";
  document.getElementById("custPhotoPreview").innerHTML = "🤳";
  openModal("addCustomerModal");
}
function handleCustomerPhotoUpload(ev) { const f = ev.target.files[0]; if (!f) return; compressImageFile(f, 96, (u) => { tempCustPhoto = u; document.getElementById("custPhotoPreview").innerHTML = `<img src="${u}" />`; }); }
function saveNewCustomer() {
  const nm = document.getElementById("custNameInput").value.trim(), ph = document.getElementById("custPhoneInput").value.replace(/\D/g, "") || "9999999999", ad = document.getElementById("custAddressInput").value.trim();
  if (!nm) return;
  getShop().customers.unshift({ id: "c_" + Date.now(), name: nm, phone: ph, address: ad, emoji: "🧑", photo: tempCustPhoto, balance: 0, vaadaDate: "", points: 0, totalSpend: 0, visits: 0, pastItems: [] });
  saveState(); closeModal("addCustomerModal"); renderAll(); playAddChime();
}
function openJamaModal(id) { activeJamaCustId = id; const c = getShop().customers.find(x => x.id === id); document.getElementById("jamaCustomerTitle").innerText = `${c.name} (Baki: ₹${c.balance})`; document.getElementById("jamaAmountInput").value = ""; openModal("jamaModal"); }
function confirmJamaPayment(mode) {
  const amt = Number(document.getElementById("jamaAmountInput").value);
  if (!amt || amt <= 0) return;
  const shop = getShop(), c = shop.customers.find(x => x.id === activeJamaCustId);
  if (c) {
    c.balance = Math.max(0, c.balance - amt);
    if (mode === "ONLINE") shop.onlineToday = (shop.onlineToday || 0) + amt;
    else shop.cashToday = (shop.cashToday || 0) + amt;
    saveState(); closeModal("jamaModal"); renderAll(); playSuccessChord();
  }
}
function sendWhatsAppReminder(id) { const c = getShop().customers.find(x => x.id === id); window.open(`https://wa.me/91${c.phone}?text=${encodeURIComponent(`Namaste ${c.name} ji, ${getShop().name} par aapka ₹${c.balance} baki hai.`)}`, "_blank"); }

function openParchaModal() {
  document.getElementById("parchaImgPreview").style.display = "none";
  document.getElementById("parchaQuickRestockList").innerHTML = getShop().products.map(p => `<div class="list-card" style="padding:8px 10px;"><div class="card-info"><h4>${p.name}</h4><small>Stock: ${p.stock}</small></div><div class="card-actions"><button class="mini-btn jama" onclick="adjustStock('${p.id}', 10)">+10</button><button class="mini-btn wa" onclick="adjustStock('${p.id}', 20)">+20</button></div></div>`).join("");
  openModal("parchaScanModal");
}
function handleParchaPhoto(ev) { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = (e) => { const im = document.getElementById("parchaImgPreview"); im.src = e.target.result; im.style.display = "block"; }; r.readAsDataURL(f); }
function adjustStock(id, d) { const p = getShop().products.find(x => x.id === id); if (p) { p.stock += d; saveState(); openParchaModal(); renderAll(); } }

function openTop50Modal() {
  const s = [...getShop().products].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0)).slice(0, 50);
  document.getElementById("topSellingList").innerHTML = s.map((p, i) => `<div class="list-card" style="padding:8px 10px;"><strong>#${i + 1}</strong><div class="card-info"><h4>${p.name}</h4><small>₹${p.sell}</small></div><strong>Sold ${p.soldCount || 0}</strong></div>`).join("");
  openModal("top50Modal");
}

function toggleProfitMask() { if (!isStaffMode) { appState.hideProfit = !appState.hideProfit; saveState(); renderSalesDataSheet(); } }
function openShareStoreModal() { document.getElementById("shareDirectPhoneInput").value = ""; openModal("shareStoreModal"); }
const getPublicStoreUrl = () => `${window.location.href.split("?")[0]}?store=${OWNER_PHONE}`;
function shareStoreToDirectNumber() {
  const num = document.getElementById("shareDirectPhoneInput").value.replace(/\D/g, "");
  if (num.length < 10) return;
  autoUpsertCustomer(num);
  saveState();
  window.open(`https://wa.me/91${num}?text=${encodeURIComponent(`🛒 *${getShop().name}* - Online Catalog:\n${getPublicStoreUrl()}`)}`, "_blank");
}
function shareStoreToWhatsAppGroup() { window.open(`https://wa.me/?text=${encodeURIComponent(`🛒 *${getShop().name}* - Online Catalog:\n${getPublicStoreUrl()}`)}`, "_blank"); }

function renderOrdersModal() {
  const shop = getShop();
  document.getElementById("storeOnlineToggle").value = shop.onlineOrdersEnabled ? "ON" : "OFF";
  document.getElementById("storeDeliveryModeSelect").value = shop.deliveryOption || "BOTH";
  const o = shop.onlineOrdersList || [];
  document.getElementById("onlineOrdersList").innerHTML = !o.length
    ? `<div class="parchi-empty">Koi online order nahi hai.</div>`
    : o.map(x => `<div class="list-card" style="padding:8px;"><div class="card-info"><h4>${x.customer} • ₹${x.total}</h4><small>${x.mode} • ${x.time}</small></div></div>`).join("");
}
function updateStoreSettings() { const s = getShop(); s.onlineOrdersEnabled = document.getElementById("storeOnlineToggle").value === "ON"; s.deliveryOption = document.getElementById("storeDeliveryModeSelect").value; saveState(); }

const HINDI_WORD_MAP = {
  "चीनी": "chini", "तेल": "tel", "नमक": "namak", "पारले": "parle", "आटा": "aata",
  "दूध": "doodh", "साबुन": "sabun", "चाय": "chai", "एक": "1", "दो": "2",
  "तीन": "3", "चार": "4", "पांच": "5", "पचास": "50", "सौ": "100", "रुपये": "ka"
};
function normalizeHindiVoice(raw) {
  let t = raw.toLowerCase();
  Object.keys(HINDI_WORD_MAP).forEach(k => { t = t.split(k).join(" " + HINDI_WORD_MAP[k] + " "); });
  return t.replace(/\s+/g, " ").trim();
}
function voiceFilterInput(id, cb) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const r = new SR();
  r.lang = "hi-IN";
  r.onresult = (e) => { document.getElementById(id).value = normalizeHindiVoice(e.results[0][0].transcript); cb(); };
  r.start();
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
function openModal(id) { playUiTick(); document.getElementById(id).classList.add("open"); if (id === "ordersModal") renderOrdersModal(); }
function closeModal(id) { if (id === "calcModal") document.body.classList.remove("calc-spotlight-open"); document.getElementById(id).classList.remove("open"); }

/* Public Customer Store */
let customerStoreShop = null, customerStoreOwnerPhone = OWNER_PHONE, customerCart = {}, customerDeliveryMode = "HOME";
function openCustomerStorePreview() {
  customerStoreShop = getShop();
  customerCart = {};
  document.getElementById("ownerTopbar").style.display = "none";
  document.getElementById("mainBottomNav").classList.add("hidden");
  document.getElementById("previewExitBanner").style.display = "flex";
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");
  renderCustomerStoreUI();
}
function exitCustomerStorePreview() {
  document.getElementById("ownerTopbar").style.display = "flex";
  document.getElementById("mainBottomNav").classList.remove("hidden");
  document.getElementById("previewExitBanner").style.display = "none";
  switchBottomTab("shop");
}
async function initPublicCustomerStore(ph) {
  customerStoreOwnerPhone = ph;
  document.getElementById("ownerTopbar").style.display = "none";
  document.getElementById("mainBottomNav").classList.add("hidden");
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-customer-store").classList.add("active");
  if (db) try { const s = await db.collection("dukaan_backups").doc(ph).get(); if (s.exists && s.data().state?.shop) customerStoreShop = s.data().state.shop; } catch (e) {}
  if (!customerStoreShop) customerStoreShop = getShop();
  renderCustomerStoreUI();
}
function setDeliveryType(m) {
  customerDeliveryMode = m;
  document.getElementById("delHomeBtn").className = "del-opt" + (m === "HOME" ? " active" : "");
  document.getElementById("delPickupBtn").className = "del-opt" + (m === "PICKUP" ? " active" : "");
  document.getElementById("custOrderAddress").style.display = m === "HOME" ? "block" : "none";
}
function renderCustomerStoreUI() {
  if (!customerStoreShop) return;
  document.getElementById("custStoreName").innerText = customerStoreShop.name;
  const isOpen = customerStoreShop.onlineOrdersEnabled !== false;
  document.getElementById("storeClosedBanner").style.display = isOpen ? "none" : "block";
  document.getElementById("storeOpenBody").style.display = isOpen ? "flex" : "none";
  document.getElementById("storeCheckoutFooter").style.display = isOpen ? "flex" : "none";
  if (!isOpen) return;
  const avail = customerStoreShop.products.filter(p => p.stock > 0);
  document.getElementById("custStoreCatalog").innerHTML = avail.map(p => `<div class="list-card"><div class="avatar-circle" style="border-radius:12px;">${renderProductVisual(p, false)}</div><div class="card-info"><h4>${p.tag === 'NEW' ? '🆕 ' : p.tag === 'CLEARANCE' ? '🏷️ ' : ''}${p.name}</h4><p style="color:var(--emerald-deep);">₹ ${p.sell}</p></div><div class="qty-stepper"><button onclick="updateCustomerCart('${p.id}', -1)">-</button><span>${customerCart[p.id] || 0}</span><button onclick="updateCustomerCart('${p.id}', 1)">+</button></div></div>`).join("");
  let ti = 0, ta = 0;
  avail.forEach(p => { const q = customerCart[p.id] || 0; ti += q; ta += q * p.sell; });
  document.getElementById("custOrderItemsCount").innerText = ti + " Items";
  document.getElementById("custOrderTotal").innerText = "₹ " + ta;
}
function updateCustomerCart(id, d) { customerCart[id] = Math.max(0, (customerCart[id] || 0) + d); renderCustomerStoreUI(); }
function submitCustomerWhatsAppOrder() {
  const items = customerStoreShop.products.filter(p => (customerCart[p.id] || 0) > 0);
  if (!items.length) return;
  const nm = document.getElementById("custOrderName").value.trim() || "Customer", ad = document.getElementById("custOrderAddress").value.trim() || "Not given";
  let tot = 0;
  const lines = items.map(p => { const q = customerCart[p.id]; tot += q * p.sell; return `• ${p.name} × ${q} = ₹${q * p.sell}`; }).join("\n");
  const ls = getShop();
  ls.onlineOrdersCount = (ls.onlineOrdersCount || 0) + 1;
  ls.onlineOrdersList.unshift({ customer: nm, total: tot, mode: customerDeliveryMode, time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) });
  saveState();
  renderTopHeader();
  window.open(`https://wa.me/91${customerStoreOwnerPhone}?text=${encodeURIComponent(`🛒 *Order - ${customerStoreShop.name}*\n👤 ${nm} (${customerDeliveryMode})\n📍 ${ad}\n\n${lines}\n\n*Total: ₹${tot}*`)}`, "_blank");
}

function renderAll() {
  renderTopHeader();
  renderMyShopCatalog();
  renderBilling();
  renderSalesDataSheet();
  renderKhata();
  renderGalla();
}

window.addEventListener("online", syncToCloud);
window.addEventListener("offline", () => setSyncDot("off"));

if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  const swCode = `
    const CACHE = 'dukaansathi-modular-v1';
    self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html', './style.css', './app.js']))); self.skipWaiting(); });
    self.addEventListener('fetch', e => { e.respondWith(fetch(e.request).catch(() => caches.match(e.request))); });
  `;
  navigator.serviceWorker.register(URL.createObjectURL(new Blob([swCode], { type: "application/javascript" }))).catch(() => {});
}

const storeParam = new URLSearchParams(window.location.search).get("store");
if (storeParam && storeParam.replace(/\D/g, "").length >= 10) initPublicCustomerStore(storeParam.replace(/\D/g, ""));
else {
  renderAll();
  if (db) { setSyncDot("ok"); syncToCloud(); }
}
