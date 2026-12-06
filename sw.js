/* DukaanSathi Smart Retail POS — Production Service Worker (v47) */
const CACHE = 'dukaansathi-modular-v47';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=47',
  './app.js?v=47'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip non-HTTP(S) schemes and live Firebase/API mutations
  if (!url.protocol.startsWith('http')) return;
  if (url.hostname.includes('firestore.googleapis.com') || url.hostname.includes('googleapis.com/google.firestore')) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isLangPack = isSameOrigin && url.pathname.includes('/lang/') && url.pathname.endsWith('.json');
  const isCoreAsset = isSameOrigin && (
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/style.css') ||
    url.pathname.endsWith('/app.js')
  );

  // Network-first with cache fallback for HTML/CSS/JS & Language Packs so updates roll out cleanly while staying 100% offline-capable
  if (isCoreAsset || isLangPack) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
  }
});
