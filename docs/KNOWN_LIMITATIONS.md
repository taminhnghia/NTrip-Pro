# Known Limitations (Release 05 — Version `1.8.0` DEMO)

1. **Browser E2E Not Yet Executed in Sandbox**: `@playwright/test` (`1.66.1`) is installed and 56 scenarios are authored (`e2e/release04.spec.ts` + `e2e/release05.spec.ts`), but Chromium binaries are not cached in the AI Studio container (`NO_CHROMIUM_CACHE`). Execute via GitHub Actions CI (`.github/workflows/ci.yml` on Node 22).
2. **Local Demo Persistence Only**: All records persist in browser `IndexedDB` (`ntrip_pro_db`) via non-destructive migrations (`500` → `600` → `700` → `800`). No multi-device backend sync, live PostgreSQL, or cross-browser locking is enabled in DEMO mode.
3. **Simulated Payments & Notifications**: No live payment gateway, commercial billing, SMS/email delivery, or webhook integrations are active.
4. **Client-Side Role Guard**: The DEMO role switcher in Operations Command Center enforces UI and state-machine UX guards only; production RBAC requires server-side JWT/OAuth verification.
5. **Legacy Vite `__dirname` Warning**: `vite.config.ts` emits a benign warning in Vite 8 about `__dirname` vs `import.meta.dirname`.
6. **Vercel Production Deploy Gate**: Live post-push verification against `https://ntrip-pro.vercel.app/` must be executed after pushing to GitHub.
