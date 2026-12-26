# NTrip Pro — Production Setup Guide (V1.9.2 RC)

Non-destructive production setup procedure. Never run destructive `DROP TABLE`, `TRUNCATE`, or automatic resets on existing production data.

---

## 1. Environments & Strict Isolation
| Mode | Data Store | Auth | Payments | Emails | Fallback Allowed |
| --- | --- | --- | --- | --- | --- |
| `DEMO` | Local IndexedDB | Demo roles | Simulated (`real_money_moved=false`) | Safe simulation (`DEMO_SIMULATED`) | N/A |
| `CONNECTED_PILOT` | Isolated Supabase project | Real Supabase JWT | payOS sandbox / test | Resend test domain | **No** (fails loudly) |
| `PRODUCTION` | Production Supabase project | Real Supabase JWT | Live payOS v2 (owner-approved) | Live Resend verified domain | **No** (fails loudly) |

---

## 2. Supabase Database Initialization (Non-Destructive)
1. Create a **dedicated Supabase project** for NTrip Pro (keep separate from the NTrip consumer app and separate from `pilot-staging`).
2. Apply all **9 forward-only migrations** in order from `supabase/migrations/`:
   1. `202612230001_ntrip_pro_foundation.sql`
   2. `202612230002_rls_and_security.sql`
   3. `202612230003_pilot_constraints_and_triggers.sql`
   4. `202612230004_security_hardening_and_tracking.sql`
   5. `202612230005_atomic_booking_v2_and_finance.sql`
   6. `202612230006_storage_notifications_and_payos.sql`
   7. `202612230007_release12_security_and_workers.sql`
   8. `202612230008_release13_supabase_keys_and_go_live.sql`
   9. `202612230009_ultra01_unified_ops_and_diagnostics.sql`
3. Record each migration version in `public.schema_migrations` with checksum (matches `.github/workflows/connected-pilot-tests.yml`).
4. Confirm:
   - Row-Level Security (`rowsecurity = true`) on **every** public table (`UNPROTECTED = 0`).
   - Storage buckets `ntrip-public-media` (public) and `ntrip-private-docs` (private, signed URLs) exist.
   - Required RPCs exist: `allocate_payos_order_code`, `reconcile_payos_webhook_tx`, `expire_holds_worker_tx`, `complete_manual_refund_tx`, `create_booking_hold_v3_tx`.
   - Anonymous reads are denied on `orders`, `payos_webhook_events`, `financial_ledger_entries`, `payment_provider_configs`, `payment_refunds`, `booking_vouchers`, and `setup_verification_runs`.

---

## 3. Supabase Authentication Setup
1. Enable Email/Password authentication with **Email Confirmation** enabled.
2. Configure **Site URL**: `https://<your-production-domain>`.
3. Add **Redirect URLs** for all 4 locales:
   - `https://<your-production-domain>/vi/**`
   - `https://<your-production-domain>/en/**`
   - `https://<your-production-domain>/zh/**`
   - `https://<your-production-domain>/ja/**`
4. Provision the initial `PLATFORM_ADMIN` user and link its membership record cleanly before running `/admin/setup`.

---

## 4. Background Jobs & Cron
- Vercel Cron (`vercel.json`) runs `/api/cron/operations` daily (`0 0 * * *`) protected by `CRON_SECRET`.
- For 1-minute hold expiry on Vercel Hobby/Pro, run `supabase/cron/expire_holds_pg_cron.sql` inside the Supabase SQL Editor to enable `pg_cron`.
- Verify outbound webhook URLs use public HTTPS only (`localhost`, private IPv4, and link-local metadata addresses are blocked).

---

## 5. Map Provider
- Uses **OpenStreetMap** default tiles via Leaflet and Haversine distance estimates—**zero paid API keys required** for V1.9.2 RC.
- `vercel.json` CSP already allows `https://*.tile.openstreetmap.org` and `https://nominatim.openstreetmap.org`.
