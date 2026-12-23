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


---

## Mega Release 08 Known Limitations
1. **No `.git` metadata or remote CI access in AI Studio sandbox:** Could not fetch remote GitHub Actions logs for baseline commit `5e3885e0ca3918aa352a08eccb82ca24e253b3d3`.
2. **No Chromium binary in sandbox:** Playwright E2E suites (`bun run test:e2e`) remain unexecuted locally and must pass in GitHub Actions CI.
3. **No live Vercel smoke check from sandbox:** `https://ntrip-pro.vercel.app/` must be validated after pushing.
4. **Client-side DEMO RBAC only:** `ACTIVE_DEMO_POSTURE.authMode` is explicitly `CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC` (`productionSecurityActive: false`).
5. **Straight-line Haversine estimates:** Distance calculations in `SmartDiscoveryMap` and `geoProviderAdapters` are clearly labeled straight-line estimates, not live traffic/driving routes.
6. **Version intentionally held at `1.8.0`:** Will promote to `1.9.0` only after CI Chromium E2E and live Vercel smoke checks pass.


---

## Mega Release 09 Known Limitations
1. **No isolated Supabase test credentials in sandbox:** SQL migrations (`202612230001`–`202612230003`) are statically audited by unit tests but have not yet been executed against a live PostgreSQL instance inside this container. Run `.github/workflows/connected-pilot-tests.yml` after provisioning pilot secrets.
2. **Customer-row RLS refinement needed before public customer onboarding:** Generic tenant-scoped policies on `customers`, `booking_groups`, `orders`, and `operational_tasks` isolate across tenants, but before opening `CONNECTED_PILOT` to external public customers, add `auth_user_id = auth.uid()` / staff-role scoping so customers cannot read peer records in a shared tenant.
3. **No `.git`, Chromium binary, or live Vercel access in sandbox:** Playwright E2E, remote GitHub Actions logs, and live Vercel smoke checks remain external verification gates.
4. **Simulated payments & local intelligence:** `real_money_moved = false` is enforced both in TypeScript and PostgreSQL `CHECK` constraints; `externalAiEnabled` remains `false`.
5. **Version intentionally held at `1.8.0`:** Promotion to `1.9.0` awaits green remote CI, isolated connected-DB verification, and live Vercel smoke checks.


---

## Mega Release 10 Known Limitations
1. **Isolated Supabase migrations & Auth not yet executed live in sandbox:** Migrations `202612230001`–`202612230005` are verified statically; live execution requires running `.github/workflows/connected-pilot-tests.yml` with `PILOT_SUPABASE_*` secrets on an isolated test project.
2. **Playwright E2E & live Vercel smoke checks blocked in sandbox:** No Chromium binary or external deployment access inside this container.
3. **Simulated payment channels only:** `real_money_moved = false` is enforced in both TypeScript and PostgreSQL `CHECK` constraints; VNPay, MoMo, and Stripe adapters are contracts only.
4. **Version held at `1.8.0`:** Promotion to `1.9.0` or `2.0.0` is gated on green remote CI, isolated connected-pilot DB/Auth runs, and live Vercel smoke verification.


