# Vercel & PWA Stability Report (Release 05)

## SPA Rewrites (`vercel.json`)
Preserved localized SPA rewrite rules for all 4 supported locales:
- `/vi/:path*` → `/index.html`
- `/en/:path*` → `/index.html`
- `/zh/:path*` → `/index.html`
- `/ja/:path*` → `/index.html`

## Hardened Service Worker (`public/sw.js` + `vite.config.ts`)
- **Unique Build ID Versioning**: `vite.config.ts` stamps `dist/sw.js` on `closeBundle` replacing `__SW_BUILD_ID__` with `VERCEL_GIT_COMMIT_SHA` (12 chars), `GITHUB_SHA` (12 chars), `CF_PAGES_COMMIT_SHA`, or UTC build timestamp.
- **Scoped Cache Cleanup**: `activate` deletes ONLY caches where `k.startsWith('ntrip-pro-static-') && k !== CACHE_NAME`. Unrelated origin caches are never deleted.
- **Strict Static Allowlist**: Precaches only verified shell assets (`/`, `/index.html`, `/manifest.json`, `/favicon.svg`, `/pwa-192x192.png`, `/pwa-512x512.png`, `/pwa-maskable-512x512.png`, `/apple-touch-icon.png`). Explicitly bypasses non-GET requests, `/api/*`, `/auth/*`, and all `.json` files except `/manifest.json`.
- **Visible Install Failures**: Uses `Promise.allSettled` and notifies active clients via `SW_INSTALL_WARNING`; fails install explicitly if `/index.html` cannot be cached.
- **Safe App Update Handshake**: Removed unconditional `self.skipWaiting()`; waits for explicit `SKIP_WAITING` `postMessage`.
- **Checkout-Safe Update Prompt (`src/components/common/PWAControls.tsx`)**: `<PWAUpdateBanner />` mounted in `src/App.tsx` warns users if an update arrives during `/cart` or `/checkout` and never auto-reloads unsaved work.
- **Offline Honesty**: `<OfflineIndicator />` clearly states mutations are NOT silently queued offline.
