# NTrip Pro v1.4.0 — Hospitality Multi-Service & Mobility

## Changelog Summary
- Upgraded NTrip Pro from `1.3.2` to `1.4.0` while preserving PMS, Marketplace, Partner Website, Guest Portal, B2B Network, Restaurant/Workshop/Sports bookings, and 4-locale (`vi`/`en`/`zh`/`ja`) parity.
- Added 18 configurable hospitality service capabilities (`ACCOMMODATION`, `MOTORBIKE_RENTAL`, `BICYCLE_RENTAL`, `ELECTRIC_VEHICLE_RENTAL`, `SELF_DRIVE_CAR`, `CHAUFFEUR_CAR`, `AIRPORT_TRANSFER`, `LOCAL_TRANSPORT`, `LOCAL_TOUR`, `RESTAURANT`, `COFFEE_SHOP`, `MINIBAR`, `LAUNDRY`, `SPA_WELLNESS`, `ATTRACTION_TICKET`, `WORKSHOP`, `SPORTS`, `TRAVEL_EQUIPMENT`).
- Upgraded `PartnerFleetPage` with strict tenant/property/partner/owner scoping, removed `.slice(0, 30)` cap, added CRUD, search, filters, pagination, detail drawer, and utilization metrics.
- Added full 16-status vehicle rental lifecycle, flexible 8-mode pricing engine (`HOURLY`, `HALF_DAY`, `CALENDAR_DAY`, `PER_24H`, `OVERNIGHT`, `WEEKLY`, `MONTHLY`, `CUSTOM`), hybrid internal+partner allocation, handover/return checklists, damage disputes, and maintenance conflict detection.
- Added unified multi-service Guest Folios, separate refundable deposit escrow ledger, checkout warnings for active/overdue rentals, partner & owner settlements (6 revenue models), and real 17-KPI revenue dashboard.
- Fixed v1.3.2 integrity issues: shared `Math.floor` voucher validation with `minSpendVnd` recheck, expired `HELD` resource/sports hold rejection on checkout, consolidated `bookWorkshopSession` onto `holdWorkshopInCart`, and stable checkout `idempotencyKey`.
- Added deterministic non-destructive `v140Seed.ts` migration (130 vehicles, 10 external suppliers, 12 owners, 69 rentals, folios, disputes, settlements).


## [1.8.0] — Mega Release 08 (Experience Excellence, System Integrity & Vercel Stabilization)
*Status: Demo-ready locally; version held at `1.8.0` pending external GitHub Actions Chromium E2E & live Vercel smoke verification.*

### Added
- `src/contracts/ntripIntegrationContract.ts`: Versioned (`1.0.0`) NTrip ↔ NTrip Pro Zod schemas across all 12 integration domains and compatibility-preserving `createDemoNTripContractAdapter`.
- `src/repositories/backendRepositoryInterfaces.ts`: Future hosted PostgreSQL repository interfaces, explicit `ACTIVE_DEMO_POSTURE`, and read-only `validateTenantAndFinancialIntegrity(db)`.
- `src/components/common/LoadingSkeleton.tsx`: Accessible loading skeleton honoring `--nt-*` tokens and `prefers-reduced-motion`.
- `src/tests/release08.integrity.test.ts`: 8 new integrity & contract tests (total `18/18` files, `639/639` tests passing).
- Documentation deliverables: `MEGA_RELEASE_08_PROGRESS.md`, `RELEASE_08_TEST_REPORT.md`, `USER_EXPERIENCE_AUDIT.md`, `NTRIP_INTEGRATION_CONTRACT.md`, `PRODUCTION_TRANSITION_PLAN.md`.

### Changed
- **Smart Map V2 (`SmartDiscoveryMap.tsx`):** Added configurable `tileProvider`, quick category chips, retry-tiles button, Escape & scroll-lock fullscreen, keyboard-accessible pin labels, SVG fallback on preview image error, and explicit straight-line Haversine disclaimer.
- **Catalog UX (`SearchCatalogPage.tsx`):** Synced localized SEO head metadata on navigation and replaced hardcoded VND formatting with `money()` currency helper.
- **Business Studio (`BusinessStudioPage.tsx`):** Replaced `dangerouslySetInnerHTML` QR SVG injection with safe data-URI `<img>`, added accessible readiness progress bar, venue opening hours/service count in mobile preview, and workspace links.
- **Operations Command Center (`OperationsCommandCenterPage.tsx`):** Added `await refresh()` after saving `preparationTaskOverrides` and linked all operational workspaces.
- **NaviPro Intelligence V4.1 (`naviProV4Service.ts`, `NaviProPage.tsx`):** Added revenue trends, cancellation risk, partner performance, itinerary feasibility, plus `calculationBasis`, `scope`, and `recommendedAction` on every insight (`externalAiEnabled: false`).
