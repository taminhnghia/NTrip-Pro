# Known Limitations (Release 06 — Version `1.8.0` Retained)

1. **No Headless Chromium in AI Studio Sandbox:** `~/.cache/ms-playwright` does not contain a Chromium binary. All 86 Playwright tests (`release04`, `release05`, `release06`) are authored and wired to GitHub Actions CI, not executed locally.
2. **GitHub Actions CI Run Pending Push:** `.github/workflows/ci.yml` has been migrated from `npm ci` to Bun `1.4.5` (`bun install --frozen-lockfile`), resolving the root cause of run `51063781831`, but a live remote run has not yet been executed in this container.
3. **Client-Side DEMO Persistence & Role Selector:** Data persists locally in IndexedDB. Role enforcement in UI is for DEMO separation only and is not server-authenticated RBAC.
4. **Simulated Payments, FX & Travel Times:** Payments, refunds, deposits, exchange rates (`VND/USD/CNY/JPY`), and inter-supplier transfer times (`25 min`) are explicit DEMO simulations.
5. **Preparation Task Override Persistence:** Station status overrides toggled inside `OperationsCommandCenterPage.tsx` currently live in component state; wiring them into a dedicated IndexedDB slice is planned for the next release.


---

## Mega Release 07 Known Limitations
1. **No local Chromium binary in sandbox:** Playwright E2E suites (`e2e/release04.spec.ts`, `e2e/release05.spec.ts`, `e2e/release06.spec.ts`) could not be executed locally and remain pending live GitHub Actions CI execution.
2. **OpenStreetMap tile connectivity:** `SmartDiscoveryMap` renders live OpenStreetMap tiles without paid API keys; in offline/sandboxed networks tiles show a graceful fallback warning while pins remain interactive.
3. **Straight-line distance estimates:** Haversine distance-based travel buffers (`estimateTravelBufferMinutes`) are clearly labeled DEMO estimates, not live traffic routing.
4. **Local-only Navi Pro V4:** `externalAiEnabled` is `false`; insights are strictly deterministic `RULE_BASED_LOCAL`.
5. **Version held at `1.8.0`:** Promotion to `1.9.0` is intentionally gated on green CI Chromium E2E and live Vercel deployment smoke tests.
6. **Illustrative media & synthetic data:** All catalog listings, coordinates, reviews, and media metadata represent fictional demo content (`noindex` enforced on demo detail routes).
