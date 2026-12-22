# Vercel Stability Report (Release 06)

- **SPA Rewrites:** Preserved localized routes (`/vi/`, `/en/`, `/zh/`, `/ja/`) in `vercel.json`.
- **PWA Service Worker:** `public/sw.js` retains build-ID cache versioning stamped by `vite.config.ts` (`__SW_BUILD_ID__`), prefix-scoped cleanup, static allowlist, and checkout-safe `SKIP_WAITING` banner (`PWAUpdateBanner`).
- **Persistence:** Non-destructive IndexedDB migrations (`500` / `600` / `700` / `800`) preserved; zero reset on startup.
- **Zero External Production Requirements:** Runs completely locally in DEMO mode with synthetic data, simulated payments, and explicit DEMO exchange rates (`VND`, `USD`, `CNY`, `JPY`).
- **Build & Type Verification:** Verified with `bun run check:i18n`, `compile_applet` (`vite build`), and `lint_applet` (`tsc --noEmit`).
- **Live Vercel Gate:** A fresh deployment on `https://ntrip-pro.vercel.app/` after pushing Release 06 remains required before promoting to `1.9.0`.
