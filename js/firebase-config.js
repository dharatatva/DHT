/* DukaanSathi Smart Retail POS + Super Admin — Shared Firebase Config (v107)
   SIRF NICHE APNA FIREBASE CONFIG AUR ADMIN EMAIL DAALEIN.
   (Store App aur Super Admin dono automatic yahin se read kar lenge!) */

const firebaseConfig = {
  apiKey: "AIzaSyAstiYKLzuxMRrXlwdpj4jr7ooMrqNmwyY",
  authDomain: "dukaansathi-trial.firebaseapp.com",
  projectId: "dukaansathi-trial",
  storageBucket: "dukaansathi-trial.firebasestorage.app",
  messagingSenderId: "381595168245",
  appId: "1:381595168245:web:2430df859224f5d9f704bc"
};

window.DUKAAN_CLOUD_FUNCTIONS_REGION = "asia-south1";

// Apna Super Admin Email ID (lowercase mein — yahi same email firestore.rules mein bhi daalein!)
window.DUKAAN_SUPER_ADMIN_EMAILS = [
  "dipeshksuryavanshi@gmail.com"
];

// Default Super Admin Security PIN (Permanent Store Delete ke liye — Admin Panel se kabhi bhi change kar sakte hain)
window.DUKAAN_SUPER_ADMIN_PIN = "2580";
