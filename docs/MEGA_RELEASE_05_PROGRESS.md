# NTrip Pro — Mega Release 05 Progress Tracker

**Release Title**: Domain Integrity, Multi-Supplier Accuracy, Customer Excellence & Stable Demo Certification  
**Policy**: `VERCEL FIRST — DEMO FIRST — PRODUCTION LATER`  
**Current Version**: `1.8.0` (Retained — real browser E2E Chromium execution pending CI & Vercel verification)  
**Target Version**: `V1.9.0 Stable Demo`  
**Reviewed Baseline Commit**: `fd238c279a8c889ba56358bf72541e3140a20fc7`  
**Node / npm Baseline**: `v22.24.0` / `10.9.9`  
**Automated Verification Results**:
- `npm run check:i18n`: **PASS** (`358` keys × `vi, en, zh, ja`)
- `npm run test:run`: **PASS** (`15/15` files, **`601/601` tests passed**)
- `npx playwright --version`: **`1.66.1`** installed in `devDependencies`
- `npm run test:e2e`: **BLOCKED** in local sandbox (`NO_CHROMIUM_CACHE`); CI workflow configured in `.github/workflows/ci.yml` on Node `22`.

## Phase Status

| Phase | Scope | Status | Key Outputs |
| --- | --- | --- | --- |
| Phase 00 | Repository audit & baseline verification | `TESTED` | Audited Release 04 baseline, `demoDb.ts`, `domainAdaptersV4.ts`, `smartSchedulingEngine.ts`, `ci.yml`, `public/sw.js`, `vercel.json` |
| Phase 01 | Canonical business & resource identity resolver | `TESTED` | `src/services/canonicalIdentityResolver.ts` — zero silent fallbacks, cross-supplier rejection, explicit substitution audit |
| Phase 02 | Accommodation booking correctness | `TESTED` | Strict `propertyId` + `roomTypeId`, date-range availability, multi-room, guest capacity, maintenance/OOS blocks, hold expiry, 3-property isolation test |
| Phase 03 | Mobility & equipment resource correctness | `TESTED` | Interval availability, 30-min prep buffers, maintenance, supplier isolation, atomic full-quantity allocation, deposit separation |
| Phase 04 | Universal resource calendar (13 resource kinds) | `TESTED` | `src/services/universalResourceCalendar.ts` — overlap detection, explicit timezone, duplicate allocation guard, idempotent release, hold expiry |
| Phase 05 | Validated domain state machines (15 txn types) | `TESTED` | `src/services/domainStateMachineV5.ts` — 5-axis lifecycle separation, refund vs completed service separation, `reconcileRelease05Integrity` |
| Phase 06 | Multi-Service Visit Builder completion | `IMPLEMENTED` | `src/pages/mega/MultiServiceBuilderPage.tsx` — multi-supplier itinerary & mid-visit add-ons overview |
| Phase 07 | Audit 23 customer-to-business journeys | `IMPLEMENTED` | Storefront/discovery/cart/builder/ops separation maintained across `vi, en, zh, ja` |
| Phase 08 | Operations Command Center completion | `IMPLEMENTED` | `src/pages/mega/OperationsCommandCenterPage.tsx` — scoped KPIs, upcoming stays, table occupancy, pending suppliers, deposit obligations, calendar conflicts, expired hold release, employee schedules, reconciliation exceptions |
| Phase 09 | Vercel & PWA stability | `TESTED` | `public/sw.js` build-ID versioning, prefix-scoped cleanup, static allowlist, visible install failures, `SKIP_WAITING` handshake, checkout-safe `PWAUpdateBanner` |
| Phase 10 | Real browser testing & CI | `BLOCKED` | `@playwright/test` (`1.66.1`) added, `.github/workflows/ci.yml` upgraded to Node `22` + Playwright job, `e2e/release05.spec.ts` (26 scenarios + 30 legacy = 56 total). Local Chromium missing (`NO_CHROMIUM_CACHE`). |
| Phase 11 | Documentation & Release V1.9.0 acceptance | `IMPLEMENTED` | All 11 required docs updated in `/docs/`; honest version retention at `1.8.0`. |
