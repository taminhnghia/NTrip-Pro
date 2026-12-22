// NTrip Pro — Hardened Static-Only Service Worker (Release 05)
// SAFETY POLICY:
// - Unique cache version per build/commit (__SW_BUILD_ID__).
// - Cleans up ONLY caches owned by NTrip Pro (CACHE_PREFIX).
// - Precaches ONLY verified static app shell assets (NO arbitrary JSON, auth, API, or customer financial data).
// - NEVER auto-reloads active checkout/unsaved tabs; waits for explicit SKIP_WAITING message.
// - NEVER silently queues offline bookings, payments, or mutations.

const CACHE_PREFIX = 'ntrip-pro-static-';
const BUILD_ID = '__SW_BUILD_ID__';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;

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

const ALLOWED_STATIC_EXT = /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?|ico)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const results = await Promise.allSettled(
        STATIC_SHELL.map((asset) => cache.add(asset))
      );
      const failed = STATIC_SHELL.filter((_, idx) => results[idx].status === 'rejected');
      if (failed.length > 0) {
        const errMessage = `NTrip Pro SW precache failed for: ${failed.join(', ')}`;
        console.warn(errMessage);
        const clients = await self.clients.matchAll({ includeUncontrolled: true });
        for (const client of clients) {
          client.postMessage({ type: 'SW_INSTALL_WARNING', failed });
        }
        // Fail install explicitly if core HTML shell could not be cached
        if (failed.includes('/index.html')) {
          throw new Error(errMessage);
        }
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Never intercept non-GET requests (mutations/payments/bookings)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only handle same-origin static requests
  if (url.origin !== self.location.origin) return;
  // Explicitly bypass API, financial, auth, and arbitrary JSON data endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    (url.pathname.endsWith('.json') && url.pathname !== '/manifest.json')
  ) {
    return;
  }

  // Navigation requests: network-first, fall back to cached shell when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('/index.html').then((cached) => cached || Response.error())
      )
    );
    return;
  }

  // Explicit static allowlist only
  const isAllowedStatic =
    url.pathname === '/manifest.json' ||
    url.pathname.startsWith('/assets/') ||
    ALLOWED_STATIC_EXT.test(url.pathname);

  if (!isAllowedStatic) return;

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
