# PRODUCTION TRANSITION PLAN (HOSTED POSTGRESQL & AUTH)

## Current Active Posture (`ACTIVE_DEMO_POSTURE`)
Defined in `src/repositories/backendRepositoryInterfaces.ts`:
- `storageBackend`: `INDEXED_DB_LOCAL`
- `authMode`: `CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC` (**not production security**)
- `paymentsMode`: `SIMULATED_DEMO_NO_REAL_MONEY`
- `productionSecurityActive`: `false`

## Future Migration Interfaces
Replace browser-local repositories with server-side PostgreSQL implementations behind:
- `TenantScopedRepository<T>` — enforces server-verified `TenantContext` (`tenantId`, `actorId`, `actorRole`, `partnerId`).
- `BookingRepository` — `findByIdempotencyKey` + `saveWithOptimisticLock` (`expectedRevision`).
- `FinancialLedgerRepository` — `appendIdempotentEntry` backed by unique database constraint on `idempotency_key`.
- `AuditLogRepository` — append-only immutable server audit log.
- `DatabaseMigrationGuard` — enforces non-destructive forward migrations.

## Integrity Checker
`validateTenantAndFinancialIntegrity(db)` verifies orphaned services, duplicate ledger idempotency keys, duplicate booking keys, and non-negative order totals in read-only mode.

## Go-Live Gate Checklist
1. Green GitHub Actions CI run including full Desktop + Mobile Chromium Playwright E2E matrix.
2. Live Vercel deployment smoke checks across localized routes (`/vi`, `/en`, `/zh`, `/ja`).
3. Replace client-side demo auth with server-verified sessions/JWT + row-level tenant isolation.
4. Integrate PCI-compliant payment gateway + signed webhook idempotency verification.
5. Configure licensed tile/routing/geocoding APIs via `geoProviderAdapters.ts`.
6. Replace illustrative media and synthetic demo records; keep `noindex` on non-verified pages.
7. Explicit commercial launch approval before flipping `productionSecurityActive` or bumping beyond `1.8.0` pilot gates.

---

## Mega Release 09 Update — Foundation Implemented on Disk
- **Dual runtime mode**: `src/config/runtimeMode.ts` (`DEMO` vs `CONNECTED_PILOT`) enforces strict env validation, rejects privileged keys under `VITE_*`, and refuses silent fallback to `DEMO`.
- **SQL migrations**: `supabase/migrations/202612230001–202612230003` provide 27 multi-tenant tables, `FORCE ROW LEVEL SECURITY`, append-only triggers on ledger/audit tables, and `public.confirm_booking_atomic(...)`.
- **Typed repository bundle**: `src/repositories/dualRepositoryFactory.ts` backs all 10 domains over IndexedDB (`DEMO`) or PostgREST (`CONNECTED_PILOT`) using in-memory GoTrue tokens (`src/repositories/supabaseClientAdapter.ts`).
- **System Health Center**: `/:locale/admin/system-health` (`PlatformAdminGuard`) surfaces redacted readiness diagnostics.
- **Security hardening**: `src/security/securityHardening.ts` + HTTP security headers in `vercel.json` (preserving 4-locale rewrites).
- **Remaining before `1.9.0` / live pilot**: Execute migrations against an isolated Supabase project, run `.github/workflows/connected-pilot-tests.yml`, tighten per-row `CUSTOMER` RLS policies prior to public customer sign-ups, verify Playwright E2E in CI, and smoke-test `https://ntrip-pro.vercel.app/` with CSP headers active.

---

## Mega Release 10 Update — Atomic Booking V2, Hardened RLS & Financial Ops
- Completed corrective migrations `202612230004` & `202612230005` (`schema_migrations`, cross-tenant FK triggers, customer-row RLS, `prevent_self_privilege_escalation`, `transition_booking_lifecycle_v2`, `release_expired_holds_v2`, `payment_refunds`, `affiliate_commissions`, `webhook_replay_guard`).
- Implemented `atomicBookingEngineV2.ts`, `paymentOrchestrationService.ts`, `financialOpsService.ts`, `affiliateCommissionService.ts`, `FinancialOperationsCenterPage.tsx`, NTrip API v1.2 + OpenAPI 3.1 spec, NaviPro V4.3, and System Health Center V2.
- Version remains **held at `1.8.0`** pending live Supabase connected-pilot runs, remote CI verification, and live Vercel smoke checks before promoting to `1.9.0` / `2.0.0`.


