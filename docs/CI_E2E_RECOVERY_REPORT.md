# CI & E2E RECOVERY REPORT (MEGA RELEASE 07)

## Context
Baseline GitHub Actions run `51117726060` reported `172` browser executions across Desktop and Mobile Chromium: `123` passed and `49` failed while TypeScript checking, unit tests, and the Vite production build passed.

## Root Causes Identified
1. **Unauthenticated access to guarded routes:** `e2e/release05.spec.ts` and `e2e/release06.spec.ts` navigated directly to `/en/app/*` without seeding the demo session in `localStorage`, triggering intentional `AuthGuard` redirects to `/en/login`.
2. **Stale route paths in specs:**
   - `/en/marketplace` → real route is `/en`
   - `/en/cart` → real route is `/en/universal-cart`
   - `/en/storefront/hotel` → real route is `/en/stays`
3. **Ephemeral UI state:** `OperationsCommandCenterPage.tsx` stored preparation task status overrides only in React `useState`, causing overrides to reset on full page reload.

## Fixes Implemented
- Created reusable Playwright fixture `e2e/fixtures/authFixtures.ts` supporting all 9 roles (`CUSTOMER` mapped to `personaRole: 'TRAVELLER'`, `COMPANY_OWNER`, `PROPERTY_MANAGER`, `RECEPTIONIST`, `CASHIER`, `ACCOUNTANT`, `SERVICE_EMPLOYEE`, `PARTNER`, `PLATFORM_ADMIN`) using exact `ntrip_pro_pref_*` keys.
- All route guards (`AuthGuard`, `PartnerGuard`, `PlatformAdminGuard`) remain strictly active — nothing was bypassed or weakened.
- Updated `e2e/release05.spec.ts` and `e2e/release06.spec.ts` to use `gotoWithRole` and `waitForAppReady`, and corrected stale URL paths.
- Added `PreparationTaskOverrideRecord` and optional `preparationTaskOverrides` to `Release05DatabaseSlice` (`src/types/release05.ts`) and persisted task transitions via `saveDemoDatabase` in `OperationsCommandCenterPage.tsx`.
- Maintained `bun.lock` as the single canonical lockfile (Bun `1.4.5`).

## Current Verification Status
- **Local unit/integration regression tests:** **PASS** (`17/17` files, `631/631` tests).
- **Playwright Chromium E2E:** **NOT RUN locally** — sandbox environment has no Chromium browser binary installed under `~/.cache/ms-playwright`. Must be executed and confirmed green in GitHub Actions CI before promoting version from `1.8.0` to `1.9.0`.
