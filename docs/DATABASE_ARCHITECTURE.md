# NTrip Pro — Database Architecture (Mega Release 09)

## Overview
NTrip Pro supports two explicit operating modes (`src/config/runtimeMode.ts`):
- **`DEMO`**: Browser-local IndexedDB storage (`ntrip_pro_db`) seeded deterministically with fictional demo data. Zero remote credentials required.
- **`CONNECTED_PILOT`**: Hosted Supabase PostgreSQL database backing all 10 repository domains via typed PostgREST + GoTrue HTTP transports (`src/repositories/supabaseClientAdapter.ts`, `src/repositories/dualRepositoryFactory.ts`).

When `CONNECTED_PILOT` is explicitly selected and environment configuration is missing or invalid, the app fails visibly with `CONFIG_INVALID` and **never silently falls back to `DEMO` data**.

## Conventions (`supabase/migrations/202612230001_ntrip_pro_foundation.sql`)
- **Primary keys**: `UUID` generated via `gen_random_uuid()` (except `user_profiles.id`, matching `auth.users(id)`).
- **Money representation**: Integer minor currency units (`BIGINT`) with explicit `currency` (`VND | USD | CNY | JPY`) and non-negative `CHECK` constraints.
- **Multi-tenancy**: Every business table carries `tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT`.
- **Optimistic concurrency**: Mutable entities track `revision INTEGER NOT NULL DEFAULT 1`, bumped automatically by `public.touch_updated_at_and_revision()`.
- **Idempotency**: Database-level `UNIQUE (tenant_id, idempotency_key)` constraints on `inventory_reservations`, `booking_groups`, `orders`, `payment_intents`, `financial_ledger_entries`, `settlement_records`, and `integration_outbox_events` (and `UNIQUE (source_system, event_id)` on `integration_inbox_events`).
- **Simulated payments safeguard**: `payment_intents` and `financial_ledger_entries` enforce `CHECK (real_money_moved = false)` for Release 09.

## Table Inventory (27 Tables across 17 Domain Groups)
1. `organizations` — Tenant root with default locale/currency and `is_synthetic_demo` flag.
2. `user_profiles` — Profile tied to Supabase `auth.users(id)`.
3. `organization_memberships` — Tenant-to-user assignments with 9 canonical roles and optional `branch_id`.
4. `partners` — Partner entities, verification status, commission bps.
5. `business_branches` — Branch records scoped to tenant and partner.
6. `venues` — Physical locations with optional coordinates and open/close hours.
7. `service_categories` — Booking model taxonomy (`ACCOMMODATION`, `TIME_SLOT`, `QUANTITY_EVENT`, `VEHICLE_RENTAL`, `TABLE_SEATING`, `RETAIL_ITEM`).
8. `services` — Sellable services with durations and `base_price_minor`.
9. `service_variants` — Variant overrides and `price_delta_minor`.
10. `inventory_buckets` — Time-slotted resource capacities with `reserved_capacity <= total_capacity`.
11. `inventory_reservations` — Idempotent holds/confirmations linked to buckets.
12. `customers` — Tenant-scoped customer records with `is_synthetic_demo`.
13. `customer_consents` — Recorded policy consent trail.
14. `booking_groups` — Unified multi-service booking headers with hold expiry.
15. `booking_items` — Individual service lines with `end_at > start_at`.
16. `orders` — Commercial order headers with gross/discount/net totals.
17. `order_items` — Line items feeding station tasks and ledger postings.
18. `payment_intents` — Simulated payment intent records (`provider_mode = 'DEMO_SIMULATED'`).
19. `financial_ledger_entries` — Append-only immutable double-entry records (`DEBIT`/`CREDIT`).
20. `commission_rules` — Partner/category commission rates in basis points.
21. `settlement_records` — Periodic payout calculations per partner.
22. `reviews` — Verified/synthetic reviews with rating `1..5`.
23. `operational_tasks` — Station fulfillment queue (`FRONT_DESK`, `KITCHEN`, `COFFEE_BAR`, etc.).
24. `notifications` — In-app and simulated channel messages.
25. `audit_events` — Append-only immutable security and state audit log.
26. `integration_outbox_events` — Transactional NTrip API v1.1 outbound event queue with retry metadata.
27. `integration_inbox_events` — Deduplicated NTrip API v1.1 inbound event store.

## Atomic Transactional Operations (`202612230003_pilot_constraints_and_triggers.sql`)
- `public.prevent_immutable_mutation()` blocks `UPDATE` and `DELETE` on `financial_ledger_entries` and `audit_events`.
- `public.confirm_booking_atomic(p_booking_group_id, p_expected_revision, p_idempotency_key)` locks the booking row `FOR UPDATE` strictly within `public.current_user_tenant_ids()`, verifies revision and hold expiration, returns idempotent confirmation if already `CONFIRMED`, updates `booking_groups` and `booking_items`, and appends an `audit_events` record.
