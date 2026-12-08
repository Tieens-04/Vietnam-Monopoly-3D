/* Service Worker for Cờ Tỷ Phú Việt Nam 3D (PWA offline/asset cache) */
const CACHE_VERSION = 'bt-vn-3d-v1';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/assets/models/pawn_car.glb',
  '/assets/models/pawn_crown.glb',
  '/assets/models/pawn_jet.glb',
  '/assets/models/pawn_yacht.glb',
  '/assets/models/trophy_podium.glb',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableStaticAsset(url) {
  const p = url.pathname;
  return (
    p.startsWith('/assets/') ||
    p.startsWith('/icons/') ||
    p.endsWith('.glb') ||
    p.endsWith('.gltf') ||
    p.endsWith('.woff2') ||
    p.endsWith('.woff') ||
    p.endsWith('.png') ||
    p.endsWith('.jpg') ||
    p.endsWith('.webp') ||
    p.endsWith('.svg') ||
    p.endsWith('.js') ||
    p.endsWith('.mjs') ||
    p.endsWith('.css')
  );
}

function isValidStaticAssetResponse(url, res) {
  if (!res || res.status !== 200) return false;
  if (res.type && res.type !== 'basic' && res.type !== 'cors') {
    return false;
  }
  const contentType =
    res.headers && typeof res.headers.get === 'function'
      ? String(res.headers.get('content-type') || '').toLowerCase()
      : '';
  if (!url.pathname.endsWith('.html') && contentType.includes('text/html')) {
    return false;
  }
  return true;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/sw.js') {
    return;
  }

  // Navigation requests: network-first with cached shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && url.search === '') {
            const ct =
              res.headers && typeof res.headers.get === 'function'
                ? String(res.headers.get('content-type') || '').toLowerCase()
                : '';
            if (!ct || ct.includes('text/html')) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
            }
          }
          return res;
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error()))
    );
    return;
  }

  // Static models, icons, fonts, and hashed bundles: validate MIME before caching
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const validCached =
            cached && isValidStaticAssetResponse(url, cached) ? cached : undefined;
          if (cached && !validCached) {
            cache.delete(req).catch(() => {});
          }
          const networkFetch = fetch(req)
            .then((res) => {
              if (isValidStaticAssetResponse(url, res)) {
                cache.put(req, res.clone()).catch(() => {});
              } else {
                cache.delete(req).catch(() => {});
              }
              return res;
            })
            .catch(() => validCached || Response.error());
          return validCached || networkFetch;
        })
      )
    );
  }
});
