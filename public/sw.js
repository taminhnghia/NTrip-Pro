// NTrip Pro — Static-Only Service Worker (Release 04)
// SAFETY POLICY:
// - Caches ONLY static app shell files (HTML/manifest/icons/static assets).
// - NEVER caches /api/* requests, non-GET requests, financial data, or customer IndexedDB records.
// - NEVER silently queues offline bookings, payments, or mutations.

const CACHE_NAME = 'ntrip-pro-static-v1-8-0';
const STATIC_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_SHELL).catch(() => undefined))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Never intercept non-GET requests (mutations/payments/bookings)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only handle same-origin static requests
  if (url.origin !== self.location.origin) return;
  // Explicitly bypass API, financial, and auth endpoints
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;

  // Navigation requests: network-first, fall back to cached shell when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('/index.html').then((cached) => cached || Response.error())
      )
    );
    return;
  }

  // Static assets: cache-first with safe background update
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?|ico|json)$/i.test(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => Response.error());
    })
  );
});
