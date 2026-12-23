# NTrip Pro — Release Test Report (Release 04 Audit)

- **Date**: `2026-12-22`
- **Version**: **`1.8.0`** (retained pending browser E2E gate)
- **Baseline**: `471/471` tests across `13` files, `326` i18n keys

## Verification Results

| Gate | Command | Result | Details |
|---|---|---|---|
| 4-Locale i18n Parity | `npm run check:i18n` | **PASS** | `358` keys verified identically across `vi`, `en`, `zh`, `ja` (+32 `r4_*` keys) |
| Unit & Integration Tests | `npm run test:run` | **PASS** | **`14/14` files, `581/581` tests passed** (`471` legacy + **`110` new Release 04 tests**) |
| TypeScript Check | `npm run lint` (`tsc --noEmit`) | **PASS** | Exit 0 (app & Vitest suites; `e2e/` and `playwright.config.ts` excluded due to missing `@playwright/test`) |
| Production Build | `npm run build` (`vite build`) | **PASS** | Build succeeded cleanly for Vercel deployment |
| Browser E2E Suite | `npm run test:e2e` | **BLOCKED** | `sh: 1: playwright: not found` — 30 scenarios scripted in `e2e/release04.spec.ts` |

## Real Bugs Caught & Fixed During Verification

1. **Duplicate Type Export (`TableReservationRecord`)**: `src/types/release04.ts` collided with `src/types/v13.ts` when re-exported from `src/types/domain.ts`. Renamed Release 04 interface to `TableReservationRecordV4`.
2. **Fleet Slice Property Mismatch (`db.v14.vehicles` vs `db.v14.fleetVehicles`)**: Both `src/services/domainAdaptersV4.ts` and `src/pages/mega/OperationsCommandCenterPage.tsx` referenced `db.v14.vehicles`. Fixed to the real `db.v14.fleetVehicles` property.
3. **Workshop Seat Field Mismatch (`seatsBooked` vs `bookedCount`)**: `src/services/domainAdaptersV4.ts` referenced `seatsBooked` instead of `WorkshopSessionRecord.bookedCount`. Fixed across availability, booking, and cancel/release transitions.
4. **Package Wallet Terminal Status (`DEPLETED` vs `EXHAUSTED`)**: Aligned `servicePackageAdapter` to real `CustomerPackageWallet.status` (`'EXHAUSTED'`).
5. **POS Order Status Mismatch (`SENT_TO_KITCHEN`/`VOID` vs `OPEN`/`CANCELLED`)**: Aligned `fnbAdapter` and `OperationsCommandCenterPage` to real `PosOrder.status` literals.
6. **Vitest Discovering Playwright Specs**: Vitest attempted to import `e2e/release04.spec.ts`. Added `test.exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**']` in `vite.config.ts`.
7. **Status Union Narrowing**: Added explicit union annotations in `domainAdaptersV4.ts` (`Reservation['status']`, `TableReservationRecordV4['status']`, `EquipmentContractRecord['status']`, `SportsCourtReservation['status']`, `EventHallReservation['status']`, `RetailOrderRecord['status']`) and `useMultiServiceStore.ts` (`'APPROVED' as const`).

## Test Breakdown (`14` Files, `581` Tests)
- `src/tests/release04.excellence.test.ts`: **110 tests** (new)
- `src/tests/release03.v3.test.ts`: 105 tests
- `src/tests/mega.p1_p3.test.ts`: 72 tests
- `src/tests/mega.p4_p6.test.ts`: 52 tests
- `src/tests/v13.platform.test.ts`: 52 tests
- `src/tests/mega.p7_p8.test.ts`: 36 tests
- `src/tests/v12.integrity.test.ts`: 35 tests
- `src/tests/v132.integrity.test.ts`: 30 tests
- `src/tests/multiService360.test.ts`: 24 tests
- `src/tests/v14.mobility.test.ts`: 20 tests
- `src/tests/release02.integrity.test.ts`: 17 tests
- `src/tests/v131.diversity.test.ts`: 10 tests
- `src/tests/v11.marketplace.test.ts`: 10 tests
- `src/tests/ntrip.test.ts`: 8 tests

## Notes
- Pre-existing benign Vite warning: `__dirname` in `vite.config.ts:22:40` (future-default native loader notice).
- All client-side permission checks are DEMO UX guards only, NOT production backend security.


---

## Mega Release 07 Verification Results
- **Version:** `1.8.0` (retained pending live CI Chromium E2E & Vercel deploy confirmation).
- **i18n Parity (`bun run check:i18n`):** **PASS** — `358` keys verified across `vi, en, zh, ja`.
- **Unit & Integration Tests (`bun run test:run`):** **PASS** — `17/17` test files, **`631/631`** tests passed (all `618` prior tests + `13` new tests in `src/tests/release07.excellence.test.ts`).
- **Playwright Chromium E2E:** **NOT RUN locally** — sandbox has no Chromium browser binary in `~/.cache/ms-playwright`. Specs updated with 9-role auth fixtures (`e2e/fixtures/authFixtures.ts`) and corrected routes; must be verified in GitHub Actions CI.
- **Production Build & Type Check:** Verified via `compile_applet` (`vite build`) and `lint_applet` (`tsc --noEmit`).
