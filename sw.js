/* DukaanSathi Smart Retail POS — Production Service Worker (v112 ES Modules) */
const CACHE = 'dukaansathi-modular-v112';
const CDN_CACHE = 'dukaansathi-cdn-v5';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=112',
  './app.js?v=112',
  './js/firebase-config.js?v=112',
  './js/state.js?v=112',
  './js/auth.js?v=112',
  './js/scanner.js?v=112',
  './js/billing.js?v=112',
  './js/sales.js?v=112',
  './barcode-worker.js?v=112'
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

  // Cache-first for versioned CDN libs (ZXing WASM, JsBarcode, html5-qrcode, TFJS/MobileNet)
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
  // Always keep Super Admin routes (/admin, /admin.html) & editable firebase-config.js network-fresh!
  if (isSameOrigin && (
    url.pathname.endsWith('/admin') ||
    url.pathname.endsWith('/admin/') ||
    url.pathname.endsWith('/admin.html') ||
    url.pathname.endsWith('/admin.css') ||
    url.pathname.endsWith('/js/admin.js')
  )) {
    return;
  }
  const isConfigFile = isSameOrigin && (
    url.pathname.endsWith('/js/firebase-config.js') ||
    url.pathname.endsWith('/firebase-config.js') ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/js/state.js')
  );
  const isLangPack = isSameOrigin && url.pathname.includes('/lang/') && url.pathname.endsWith('.json');
  const isJsModule = isSameOrigin && url.pathname.includes('/js/') && url.pathname.endsWith('.js');
  const isCoreAsset = isSameOrigin && (
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/style.css') ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/barcode-worker.js')
  );

  const isVersionedImmutable = isSameOrigin && !isConfigFile && url.search.includes('v=112') && (
    url.pathname.endsWith('.css') || url.pathname.endsWith('.js')
  );

  // Cache-first for immutable ?v=112 CSS/JS assets (0ms cold launch; automatically invalidated on next version bump!)
  if (isVersionedImmutable) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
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

  // Network-first for HTML navigation & language packs (picks up new deploys immediately with offline fallback)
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
