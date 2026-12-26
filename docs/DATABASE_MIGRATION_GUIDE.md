# Database Migration, Verification & Backup Guide

NTrip Pro uses **9 forward-only, additive PostgreSQL migrations** under `supabase/migrations/`. No migration drops existing production tables.

## Complete Migration Inventory (`202612230001`–`202612230009`)

| # | Version | File | Primary Scope |
| --- | --- | --- | --- |
| 1 | `202612230001` | `202612230001_ntrip_pro_foundation.sql` | Core multi-tenant organizations, venues, services, inventory, bookings, customers, orders, ledger |
| 2 | `202612230002` | `202612230002_rls_and_security.sql` | Row-Level Security enablement, membership helpers, tenant isolation policies |
| 3 | `202612230003` | `202612230003_pilot_constraints_and_triggers.sql` | Referential/state integrity constraints and audit triggers |
| 4 | `202612230004` | `202612230004_security_hardening_and_tracking.sql` | `schema_migrations` tracking and additional security constraints |
| 5 | `202612230005` | `202612230005_atomic_booking_v2_and_finance.sql` | Atomic booking RPC v2, idempotency, financial ledger consistency |
| 6 | `202612230006` | `202612230006_storage_notifications_and_payos.sql` | Storage buckets (`ntrip-public-media`, `ntrip-private-docs`), payOS webhook events, notifications, cron job runs |
| 7 | `202612230007` | `202612230007_release12_security_and_workers.sql` | Live payOS modes, `booking_vouchers`, `EMAIL_RESEND`, worker leases, `reconcile_payos_webhook_tx`, `expire_holds_worker_tx` |
| 8 | `202612230008` | `202612230008_release13_supabase_keys_and_go_live.sql` | `payos_order_code_seq` + `allocate_payos_order_code()`, manual refund tracking (`MANUAL_PENDING_BANK`), order expiry alignment, `REVOKE ALL` hardening |
| 9 | `202612230009` | `202612230009_ultra01_unified_ops_and_diagnostics.sql` | `setup_verification_runs` (`FORCE RLS`), `payment_refunds_manual_evidence_check`, `complete_manual_refund_tx()`, `create_booking_hold_v3_tx()`, performance indexes |

## Generating SHA-256 Checksums Before Live Apply
```bash
sha256sum supabase/migrations/20261223000*.sql > supabase/migrations/checksums.sha256
```

## Applying Migrations & Verifying Full History
Execute files sequentially in **Supabase SQL Editor** or via `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <file>`.

After applying, verify **all 9 versions** (do not check only the latest version):
```sql
SELECT version, name
FROM public.schema_migrations
ORDER BY version ASC;

-- Must return 0 rows (every public table MUST have RLS enabled):
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public' AND rowsecurity = false;

-- Verify key RPCs exist:
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'allocate_payos_order_code',
    'reconcile_payos_webhook_tx',
    'expire_holds_worker_tx',
    'complete_manual_refund_tx',
    'create_booking_hold_v3_tx'
  );
```

## Enabling Per-Minute Hold Expiry (`pg_cron`)
Vercel Hobby limits HTTP crons to daily execution. Enable `pg_cron` in Supabase → Database → Extensions and execute:
`supabase/cron/expire_holds_pg_cron.sql`.

## Backup & Restore Drill Procedure
1. Enable automated daily backups (and PITR on Pro plans) in Supabase Dashboard → Database → Backups.
2. Export a logical backup before every production migration:
   `pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --file=backup-$(date +%F).dump`
3. Test restore into a **separate disposable database** (never overwrite production):
   `pg_restore --clean --if-exists --no-owner --dbname="$STAGING_DB_URL" backup-YYYY-MM-DD.dump`
4. Verify row counts, `schema_migrations` completeness, RLS policies, and `allocate_payos_order_code()` sequence alignment (`setval` ahead of max existing `order_code`).
5. Record drill date, executor, and result in `docs/COMMERCIAL_ACCEPTANCE_CHECKLIST.md`.
