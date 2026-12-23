# Data Migration Plan (IndexedDB DEMO → Supabase PostgreSQL)

## Core Principle: Zero Auto-Migration of Synthetic Demo Data
Synthetic browser data stored in IndexedDB (`ntrip_pro_db`) represents fictional venues, bookings, and simulated revenue. **It must NEVER be automatically imported into a production or real-partner database.**

## Phase 1: Schema Bootstrap (Completed on Disk)
Apply forward-only migrations in order:
1. `202612230001_ntrip_pro_foundation.sql` (27 tables, indexes, constraints)
2. `202612230002_rls_and_security.sql` (RLS helpers, forced RLS, `anon` revocations)
3. `202612230003_pilot_constraints_and_triggers.sql` (immutability triggers, revision bumps, `confirm_booking_atomic`)

## Phase 2: Pilot Tenant Provisioning (Manual / Scripted Outside Client Bundle)
1. Create a real or explicitly labeled pilot `organizations` row (`is_synthetic_demo = true` for test tenants, `false` for verified pilot businesses).
2. Create `user_profiles` rows matching verified Supabase `auth.users(id)` values.
3. Grant explicit `organization_memberships` with least-privilege `role_code`.

## Phase 3: Optional Catalog Import (Dry-Run First)
When onboarding a pilot business from spreadsheet/JSON export:
1. Validate every record against Zod schemas (`services`, `service_variants`, `venues`).
2. Convert all monetary values to integer minor units (`BIGINT`) with explicit currency code.
3. Check `validateTenantAndFinancialIntegrity` invariants before committing: zero orphaned `venueId`, zero duplicate idempotency keys, non-negative totals.
4. Load in a single transaction with `ON CONFLICT DO NOTHING` using deterministic `sku` / `slug` keys.

## Phase 4: Verification & Rollback Strategy
- Verify row counts, foreign key integrity, and RLS isolation using a second test tenant account.
- Migrations are forward-only (zero `DROP TABLE` statements). If a pilot import contains bad catalog data, deactivate affected rows via `active = false` / `status = 'ARCHIVED'` rather than hard-deleting audited history.
