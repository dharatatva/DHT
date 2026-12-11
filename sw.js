/* DukaanSathi Smart Retail POS — Production Service Worker (v87 ES Modules) */
const CACHE = 'dukaansathi-modular-v87';
const CDN_CACHE = 'dukaansathi-cdn-v5';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=87',
  './app.js?v=87',
  './js/state.js?v=87',
  './js/auth.js?v=87',
  './js/scanner.js?v=87',
  './js/billing.js?v=87',
  './js/sales.js?v=87',
  './barcode-worker.js?v=87'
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
        keys.filter((k) => k !== CACHE && k !== CDN_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!url.protocol.startsWith('http')) return;

  // Never intercept Firestore, Firebase Auth, or Cloud Functions API traffic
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

  // Cache-first for versioned CDN libs (ZXing WASM, JsBarcode, html5-qrcode, TFJS/MobileNet, Tesseract)
  const isTrustedCdn = (
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('unpkg.com') ||
    url.hostname.includes('storage.googleapis.com') ||
    url.hostname.includes('tfhub.dev') ||
    url.hostname.includes('gstatic.com')
  );
  const isCacheableLib = isTrustedCdn && (
    url.pathname.includes('zxing-wasm') ||
    url.pathname.includes('jsbarcode') ||
    url.pathname.includes('html5-qrcode') ||
    url.pathname.includes('tesseract') ||
    url.pathname.includes('tensorflow') ||
    url.pathname.includes('mobilenet') ||
    url.pathname.includes('tfhub-tfjs-modules') ||
    url.pathname.includes('firebasejs/10.')
  );
  if (isCacheableLib) {
    event.respondWith(
      caches.open(CDN_CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.ok && res.type !== 'opaque') {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
        })
      )
    );
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isLangPack = isSameOrigin && url.pathname.includes('/lang/') && url.pathname.endsWith('.json');
  const isJsModule = isSameOrigin && url.pathname.includes('/js/') && url.pathname.endsWith('.js');
  const isCoreAsset = isSameOrigin && (
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/style.css') ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/barcode-worker.js')
  );

  // Network-first with cache fallback (including ignoreSearch fallback for offline resilience)
  if (isCoreAsset || isJsModule || isLangPack) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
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
