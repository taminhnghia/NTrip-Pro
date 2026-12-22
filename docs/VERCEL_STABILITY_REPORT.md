# NTrip Pro — Vercel Stability & PWA Readiness Report (Release 04)

## Vercel Compatibility
- **`vercel.json`**: Preserved intact with localized React Router SPA rewrites so direct deep-links and refreshes work cleanly.
- **Production Build**: `npm run build` (`vite build`) succeeded with zero errors.
- **Environment Policy**: Defaults strictly to `DEMO` mode (zero paid services, zero required production environment variables, zero live payments or external messaging).
- **CI Workflow**: Added `.github/workflows/ci.yml` running `npm run check:i18n`, `npm run lint`, `npm run test:run`, and `npm run build` on GitHub Actions free tier.

## PWA Readiness & Offline Safety
- **Manifest (`public/manifest.json`)**:
  - `id: "/"`, `start_url: "/"`, `scope: "/"`
  - `short_name: "NTrip Pro"`, `display: "standalone"`
  - Separated icon purposes: `pwa-192x192.png` (`any`), `pwa-512x512.png` (`any`), `pwa-maskable-512x512.png` (`maskable`), `apple-touch-icon.png` (`180x180`).
- **Service Worker (`public/sw.js`)**:
  - Zero-dependency static-only shell caching.
  - Explicitly bypasses all non-GET requests and `/api/*` / `/auth/*` routes.
  - **NEVER** accesses IndexedDB, caches financial/customer data, or silently queues offline bookings/payments.
- **UI Controls (`src/components/common/PWAControls.tsx`, `src/hooks/usePWAInstall.ts`)**:
  - `OfflineIndicator` warns users when offline that transactions are **NOT** queued silently.
  - `PWAInstallButton` supports Chromium `beforeinstallprompt` and iOS Safari tip.
- **Storage Concurrency (`src/repositories/demoDb.ts`)**:
  - Non-destructive migration chain `500 → 600 → 700` preserves all existing user data.
  - Optional Web Locks API (`navigator.locks.request('ntrip_pro_db_lock', ...)`) wraps serialized IndexedDB writes with automatic FIFO fallback.
  - `previewBackupJsonSummary()` validates backup JSON payloads before restore.
