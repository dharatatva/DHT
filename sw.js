/* DukaanSathi Smart Retail POS — Production Service Worker (v58) */
const CACHE = 'dukaansathi-modular-v58';
const WASM_CACHE = 'dukaansathi-wasm-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=58',
  './app.js?v=58',
  './barcode-worker.js?v=58'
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
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE && k !== WASM_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept non-HTTP(S), Firestore, Firebase Auth, or Cloud Functions endpoints
  if (!url.protocol.startsWith('http')) return;
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('googleapis.com/google.firestore') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('securetoken.googleapis.com') ||
    url.hostname.includes('cloudfunctions.net') ||
    url.hostname.endsWith('.run.app')
  ) {
    return;
  }

  // Cache-first for versioned zxing-wasm JS & WASM binaries so offline scanning stays instant
  const isZxingWasmAsset = (
    (url.hostname.includes('cdn.jsdelivr.net') || url.hostname.includes('unpkg.com')) &&
    url.pathname.includes('zxing-wasm@')
  );
  if (isZxingWasmAsset) {
    event.respondWith(
      caches.open(WASM_CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
            return res;
          });
        })
      )
    );
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isLangPack = isSameOrigin && url.pathname.includes('/lang/') && url.pathname.endsWith('.json');
  const isCoreAsset = isSameOrigin && (
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/style.css') ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/barcode-worker.js')
  );

  // Network-first with cache fallback (including ignoreSearch fallback for offline query-param resilience)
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
        .catch(() =>
          caches.match(req)
            .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
            .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        )
    );
  }
});
