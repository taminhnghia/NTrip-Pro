# E2E Browser Test Report (Release 05)

## Environment Status
- `@playwright/test`: **Installed** (`1.66.1` in `package.json` `devDependencies`).
- Local Chromium binary in AI Studio sandbox: **`NO_CHROMIUM_CACHE`** (Playwright browser binaries are not installed in this container).
- Execution Result in Sandbox: **`BLOCKED / PENDING CI`** (never fabricated as passed).

## Authored Test Suites (56 Total Scenarios)
1. `e2e/release04.spec.ts` — **30 smoke scenarios** preserved from Release 04.
2. `e2e/release05.spec.ts` — **26 transactional & multi-supplier scenarios** added in Release 05:
   - Localized deep-links and reloads across `/vi/`, `/en/`, `/zh/`, `/ja/`
   - Command Center Release 05 KPIs (`Calendar Conflicts`, `Reconciliation Exceptions`, scoped filters, separated DEMO role selector)
   - Multi-Service Builder multi-supplier itinerary orchestration
   - Universal Cart customer/operator boundary checks
   - PMS (`room-board`, `front-desk`, `reservations`), Fleet, Equipment/Tours, Kitchen, Super Admin V3, Scenarios, Business Studio, Partner Acquisition, Commercial Plans
   - Live `/manifest.json` and `/sw.js` hardening contract assertions.

## GitHub Actions CI Configuration
`.github/workflows/ci.yml` has been upgraded to **Node 22 LTS** and executes:
1. `actions/checkout@v4`
2. `actions/setup-node@v4` (`node-version: '22'`, npm cache)
3. `npm ci`
4. `npm run check:i18n`
5. `npm run lint`
6. `npm run test:run`
7. `npm run build`
8. `npx playwright install --with-deps chromium`
9. `npm run test:e2e`
10. `actions/upload-artifact@v4` (uploads `playwright-report/` & `test-results/`, `if: always()`)
