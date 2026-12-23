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
