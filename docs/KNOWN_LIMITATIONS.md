# Known Limitations (Release 06 — Version `1.8.0` Retained)

1. **No Headless Chromium in AI Studio Sandbox:** `~/.cache/ms-playwright` does not contain a Chromium binary. All 86 Playwright tests (`release04`, `release05`, `release06`) are authored and wired to GitHub Actions CI, not executed locally.
2. **GitHub Actions CI Run Pending Push:** `.github/workflows/ci.yml` has been migrated from `npm ci` to Bun `1.4.5` (`bun install --frozen-lockfile`), resolving the root cause of run `51063781831`, but a live remote run has not yet been executed in this container.
3. **Client-Side DEMO Persistence & Role Selector:** Data persists locally in IndexedDB. Role enforcement in UI is for DEMO separation only and is not server-authenticated RBAC.
4. **Simulated Payments, FX & Travel Times:** Payments, refunds, deposits, exchange rates (`VND/USD/CNY/JPY`), and inter-supplier transfer times (`25 min`) are explicit DEMO simulations.
5. **Preparation Task Override Persistence:** Station status overrides toggled inside `OperationsCommandCenterPage.tsx` currently live in component state; wiring them into a dedicated IndexedDB slice is planned for the next release.
