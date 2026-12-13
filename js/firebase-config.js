/* DukaanSathi Smart Retail POS + Super Admin — Shared Firebase & Platform Config (v106 ES Module) */

// 1. YAHAN APNA FIREBASE PROJECT CONFIG DAALEIN (Store App aur Super Admin dono yahin se read karenge!)
const firebaseConfig = {
  apiKey: "AIzaSyAstiYKLzuxMRrXlwdpj4jr7ooMrqNmwyY",
  authDomain: "dukaansathi-trial.firebaseapp.com",
  projectId: "dukaansathi-trial",
  storageBucket: "dukaansathi-trial.firebasestorage.app",
  messagingSenderId: "381595168245",
  appId: "1:381595168245:web:2430df859224f5d9f704bc"
};

export const CLOUD_FUNCTIONS_REGION = "asia-south1";

// 2. YAHAN APNA GOOGLE SUPER ADMIN EMAIL DAALEIN (Lowercase mein — same email firestore.rules mein bhi daalein!)
export const SUPER_ADMIN_EMAILS = [
  "dipesh@example.com"
];

// 2B. Default Super Admin Security PIN (Permanent Store Delete ke liye — Admin Panel -> Plans & QR tab se kabhi bhi change kar sakte hain!)
export const SUPER_ADMIN_DEFAULT_PIN = "2580";

// 3. Default Fallback Platform Config (Jab tak Super Admin se custom rate / UPI / banner save nahi hota)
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
