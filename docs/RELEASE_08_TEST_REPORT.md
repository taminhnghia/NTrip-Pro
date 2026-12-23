# RELEASE 08 TEST REPORT

- **Date:** 2026-12-23
- **Version:** `1.8.0` (held pending CI Chromium E2E + live Vercel smoke check)
- **Canonical Package Manager:** Bun (`bun.lock`)

| Check | Command | Status | Exact Result |
| --- | --- | --- | --- |
| i18n Parity | `bun run check:i18n` | **PASS** | `358` keys verified across `vi, en, zh, ja` |
| Unit & Integration Tests | `bun run test:run` | **PASS** | `18/18` test files, **`639/639`** tests passed (`631` prior + `8` new in `src/tests/release08.integrity.test.ts`) |
| TypeScript Check | `bun run lint` (`tsc --noEmit`) | **Verified via `lint_applet`** | See final response confirmation |
| Production Build | `bun run build` (`vite build`) | **Verified via `compile_applet`** | See final response confirmation |
| Dependency Install | `bun install --frozen-lockfile` | **NOT RE-RUN** | Pre-installed dependencies verified; run in CI |
| Playwright Chromium E2E | `bun run test:e2e` | **NOT RUN (Blocked)** | No Chromium binary installed in `~/.cache/ms-playwright` inside this sandbox; must run on GitHub Actions CI |
| Live Vercel Deployment | `https://ntrip-pro.vercel.app/` | **NOT RUN (External)** | Requires external deployment smoke test after pushing |

## New Release 08 Test Suite (`src/tests/release08.integrity.test.ts`)
1. Verifies all 12 versioned Zod schemas in `NTRIP_CONTRACT_SCHEMAS` (`1.0.0`).
2. Validates compliant payloads and rejects invalid pricing/review payloads.
3. Executes compatibility-preserving `createDemoNTripContractAdapter` with duplicate external booking guard.
4. Verifies NaviPro V4.1 (`4.1.0`) exposes `calculationBasis`, `scope`, `recommendedAction`, `groundedSource`, and `externalAiEnabled: false` across all insights and scoped venue filtering.
5. Verifies `ACTIVE_DEMO_POSTURE` keeps `productionSecurityActive: false` and `validateTenantAndFinancialIntegrity(db)` reports 0 duplicate ledger keys and 0 orphaned services.
6. Verifies Smart Map V2 safety (configurable `tileProvider`, straight-line disclaimer, `Escape` fullscreen exit, `Retry tiles`, `QUICK_MAP_CATEGORIES`).
7. Verifies removal of `dangerouslySetInnerHTML` from `BusinessStudioPage.tsx` QR rendering and `await refresh()` in `OperationsCommandCenterPage.tsx`.
8. Verifies `LoadingSkeleton.tsx`, static-only `public/sw.js` (`__SW_BUILD_ID__`, `SKIP_WAITING`), and retained `1.8.0` version gate.
