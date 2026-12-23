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


## [1.8.0] — Mega Release 09 (Backend Foundation, Data Integrity & Secure Operations)
*Status: Foundation complete locally (`19/19` test suites, `650/650` tests passing); version intentionally held at `1.8.0` pending isolated Supabase test execution, CI Chromium E2E, and live Vercel smoke checks.*

### Added
- `supabase/migrations/202612230001_ntrip_pro_foundation.sql`: 27 multi-tenant PostgreSQL tables with UUID PKs, `BIGINT` minor currency units, `revision` columns, unique idempotency constraints, and `real_money_moved = false` checks.
- `supabase/migrations/202612230002_rls_and_security.sql`: `auth.uid()` helpers, `ENABLE`/`FORCE ROW LEVEL SECURITY` on all 27 tables, role-scoped finance/audit policies, and `anon` revocations.
- `supabase/migrations/202612230003_pilot_constraints_and_triggers.sql`: Revision/timestamp trigger, append-only immutability trigger on ledger/audit tables, and `public.confirm_booking_atomic(...)` PL/pgSQL RPC.
- `src/config/runtimeMode.ts`: Dual-mode (`DEMO` / `CONNECTED_PILOT`) validator rejecting privileged keys under `VITE_*` with zero silent fallback to `DEMO`.
- `src/repositories/supabaseClientAdapter.ts`: Dependency-free GoTrue + PostgREST HTTP transport holding session tokens in JS memory only.
- `src/repositories/dualRepositoryFactory.ts`: 10-domain `PlatformRepositoryBundle` across `DEMO` IndexedDB and `CONNECTED_PILOT` Supabase with pagination, optimistic locking, idempotent ledger, and explicit error handling.
- `src/security/securityHardening.ts`: Log redaction, sliding-window rate limiter, safe error payloads, 9 canonical role permission maps synced with SQL, and CSP header policy.
- `src/pages/admin/SystemHealthCenterPage.tsx`: Platform-admin-guarded readiness center at `/:locale/admin/system-health` displaying zero secrets or PII.
- `.github/workflows/connected-pilot-tests.yml`: Secret-gated workflow skeleton for isolated connected-pilot SQL validation.
- `src/tests/release09.foundation.test.ts`: 11 new foundation tests (total `19/19` suites, `650/650` tests).
- Documentation deliverables: `MEGA_RELEASE_09_PROGRESS.md`, `RELEASE_09_TEST_REPORT.md`, `DATABASE_ARCHITECTURE.md`, `SUPABASE_SETUP_GUIDE.md`, `SECURITY_AND_RLS_MATRIX.md`, `API_INTEGRATION_GUIDE.md`, `DATA_MIGRATION_PLAN.md`, `VERCEL_DEPLOYMENT_GUIDE.md`.

### Changed
- `src/contracts/ntripIntegrationContract.ts`: Extended with backward-compatible v1.1.0 correlation headers, standardized error envelope, outbox/inbox schemas, exponential retry backoff, and idempotent inbox processor.
- `src/services/naviProV4Service.ts` & `src/pages/NaviProPage.tsx`: Added `generateNaviProInsightsV42` (`4.2.0`) with `periodLabel`, `tenantScope`, open tasks, and financial reconciliation alerts while preserving V4.1 (`4.1.0`).
- `vercel.json`: Added baseline HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`) while preserving all 4 localized SPA rewrites.
- `.env.example`: Documented complete public `VITE_*` and server-only placeholder variables with zero real secrets.


## [1.8.0] — Mega Release 10 (Secure Transaction Engine, Connected Pilot & Financial Operations)
*Status: Implemented locally (`20/20` suites, `656/656` tests after R08 compatibility restore); version held at `1.8.0` pending remote CI, isolated Supabase test run, and live Vercel smoke checks.*

### Added
- `supabase/migrations/202612230004_security_hardening_and_tracking.sql`: `schema_migrations`, hardened `SECURITY DEFINER` search paths (`public, pg_temp`), `PUBLIC`/`anon` execute revokes, self-privilege escalation trigger, 4 cross-tenant FK triggers, customer-row RLS, fixed append-only exception message, and `idempotency_keys` payload hash table.
- `supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql`: Full lifecycle statuses, `confirmation_policy`, `payment_refunds`, `affiliate_commissions`, `webhook_replay_guard`, `transition_booking_lifecycle_v2`, and `release_expired_holds_v2` RPCs.
- `src/services/atomicBookingEngineV2.ts`: Server-authoritative pricing, payload hash mismatch checks, rollback on `ALL_OR_NOTHING`, hold expiry sweep, rescheduling, and capacity alerts.
- `src/services/paymentOrchestrationService.ts`: 7 simulated payment adapters (`real_money_moved = false`), safe refund math, and reconciliation checks.
- `src/services/financialOpsService.ts` & `src/pages/mega/FinancialOperationsCenterPage.tsx`: Integer minor-unit KPIs, settlement schedules, and formula-safe CSV export at `/:locale/app/financial-ops`.
- `src/services/affiliateCommissionService.ts`: Attribution windows, duplicate commission guard, and role-restricted payout approval.
- `docs/openapi/ntrip-pro-v1.2.yaml`: OpenAPI 3.1 contract for NTrip Integration API v1.2.0.
- `src/tests/release10.transactions.test.ts`: Comprehensive test suite covering R10 security, transaction, payment, financial, affiliate, webhook replay, and NaviPro V4.3 invariants.
- Documentation deliverables: `MEGA_RELEASE_10_PROGRESS.md`, `RELEASE_10_TEST_REPORT.md`, `TRANSACTION_ENGINE_ARCHITECTURE.md`, `INVENTORY_MANAGEMENT_GUIDE.md`, `FINANCIAL_OPERATIONS_GUIDE.md`, `PAYMENT_PROVIDER_CONTRACTS.md`, `NTRIP_API_V1_2_GUIDE.md`, `CONNECTED_PILOT_TEST_GUIDE.md`.

### Changed
- `src/contracts/ntripIntegrationContract.ts`: Added v1.2.0 12-endpoint registry, constant-time webhook signature/timestamp/replay guard, and outbox dead-letter retries (preserving v1.0 & v1.1).
- `src/services/naviProV4Service.ts` & `src/pages/NaviProPage.tsx`: Added `generateNaviProInsightsV43` (`4.3.0`) preserving V4.1 & V4.2.
- `src/pages/admin/SystemHealthCenterPage.tsx`: Upgraded to V2 separating observed probes from expected configuration.
- `src/pages/mega/OperationsCommandCenterPage.tsx`: Added Financial Ops & NaviPro V4.3 links (keeping V4.1 compatibility).
- `.github/workflows/connected-pilot-tests.yml`: Added production safety guard, `BLOCKED/SKIPPED` warning when secrets missing, and repeatable `schema_migrations` checksum tracking.
- `src/config/runtimeMode.ts`: Updated `EXPECTED_SCHEMA_MIGRATION` to `202612230005_atomic_booking_v2_and_finance`.


