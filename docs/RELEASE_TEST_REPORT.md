# NTrip Pro — Release 03 Test Report

**Current App Version:** `1.8.0` (kept pending manual browser QA before proposing `1.9.0`)  
**Strategy:** `VERCEL FIRST — DEMO FIRST — PRODUCTION LATER`

## Release 03 Executed Verification (2026-12-22)

- **`npm run check:i18n`**: **PASSED** (`326` matching keys verified across `vi`, `en`, `zh`, `ja`; up from `290` baseline keys with 36 new Release 03 keys).
- **`npm run test:run`**: **PASSED** (`13/13` test files, `471/471` tests).
  - `src/tests/release03.v3.test.ts`: **105/105 passed** (zero-trust pricing & vouchers, hierarchical deposit policy, booking item validation, 15 canonical item adapters, holds & expiration, partial supplier rejection, idempotent order retry, 15-bucket canonical ledger, earned vs deferred revenue, deposit liability, capped refunds & deferred release on full refund, reconciliation variance detection, 16 industry layout profiles, 32 templates, 4 mobility rental modes, Room QR PII guard, CSV/JSON catalog import & idempotent rollback, venue readiness score, 5 commercial plans & entitlements, affiliate attribution & reversal, Navi Pro V3 `RULE_BASED_LOCAL` insights, non-destructive migration `500→600`, hard-locked safety flags, 4-locale parity, simulated FX config, unique slugs, balanced initial ledger).
  - Prior regression suites (12 files): **366/366 passed** (including `release02.integrity.test.ts` and `multiService360.test.ts`, preserved unchanged).
- **`lint_applet` (`tsc --noEmit`)**: **PASSED** (0 TypeScript errors after final fixes).
- **`compile_applet` (`vite build`)**: **PASSED** (production bundle built cleanly; pre-existing benign `__dirname` warning in `vite.config.ts:22:40` remains).

## Release 02 Baseline (Preserved)

- `check:i18n`: `290` keys across `vi`, `en`, `zh`, `ja`.
- `test:run`: `12/12` files, `366/366` tests (`release02.integrity.test.ts`: `17/17`; `multiService360.test.ts`: `24/24`; legacy suites: `325/325`).
- Release 02 seed fix retained (`bed-5` linked to `rm-msg-1`).

## Real Bugs Caught & Fixed During Release 03 Testing

Initial run of `release03.v3.test.ts` reported 4 failures (`460` passed, `4` failed out of `464` before splitting adapter assertions with `it.each` to `471`):
1. **`deriveSupplierOrderStatus` missed `QUOTED` state** (`src/services/universalTransactionEngineV3.ts`): all-`QUOTED` lines fell through to `'REJECTED'`. Added an explicit `QUOTED` return branch.
2. **Full refund on a `CONFIRMED` line left stale `DEFERRED_REVENUE`** (`src/services/financialIntegrityV3.ts` & `src/services/universalTransactionEngineV3.ts`): `postRefundLedger` did not reverse deferred revenue when transitioning a confirmed line to `REFUNDED`. Added `releaseDeferredAmountVnd` handling and wired it from `refundV3OrderLine`.
3. **Deposit hierarchy test unit mismatch** (`src/tests/release03.v3.test.ts`): two tests passed `businessUnitId: 'bu-bev'`, which correctly matched the seeded `dep-bu-bev` (`BUSINESS_UNIT` override with `securityDepositVnd: 0`) instead of falling through to `VEHICLE_RENTAL` (`1,500,000` VND). Updated those tests to pass `businessUnitId: 'bu-fleet'`.

## Not Executed / Environment Scope

- Headless Playwright / browser E2E smoke tests were **not executed** in this environment; manual browser QA is recommended across `/:locale/super-app`, `/:locale/app/business-studio`, `/:locale/app/commercial-plans`, `/:locale/app/super-admin-v3`, `Storefront360Page`, `UniversalCartPage`, and the 30 scenarios in `DemoScenarioCenterPage` before bumping the app version to `1.9.0`.
- Real payments, real notifications, external databases, production RBAC/auth, and live FX rates are intentionally out of scope under DEMO-first policy.
