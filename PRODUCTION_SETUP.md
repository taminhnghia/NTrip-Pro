# Production Setup Guide (NTrip Pro V1.9.0 Release Candidate)

Methodology: **Code First – Services Last – One-Time Setup – Go Live.**

> Do **not** switch `VITE_OPERATING_MODE` or `OPERATING_MODE` to `PRODUCTION` until every step below succeeds on an isolated staging/pilot project first.

## 1. Provision Supabase PostgreSQL & Auth
1. Create a dedicated Supabase project (separate from DEMO and NTrip consumer data).
2. Retrieve **URL**, **Publishable Key** (`sb_publishable_*`), and **Secret Key** (`sb_secret_*`) from https://supabase.com/dashboard/project/_/settings/api-keys.
3. Configure Auth Site URL & Redirect URLs for `/vi`, `/en`, `/zh`, `/ja`.
4. Verify Storage buckets: `ntrip-public-media` (public media) and `ntrip-private-docs` (private signed URLs only).

## 2. Apply All 9 Forward-Only Migrations (`0001`–`0009`)
Execute in order via Supabase SQL Editor or `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <file>`:
1. `202612230001_ntrip_pro_foundation.sql`
2. `202612230002_rls_and_security.sql`
3. `202612230003_pilot_constraints_and_triggers.sql`
4. `202612230004_security_hardening_and_tracking.sql`
5. `202612230005_atomic_booking_v2_and_finance.sql`
6. `202612230006_storage_notifications_and_payos.sql`
7. `202612230007_release12_security_and_workers.sql`
8. `202612230008_release13_supabase_keys_and_go_live.sql`
9. `202612230009_ultra01_unified_ops_and_diagnostics.sql`

Verify zero unprotected tables:
```sql
SELECT version, name FROM public.schema_migrations ORDER BY version;
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;
```

## 3. Configure `pg_cron` (Vercel Hobby Compatible)
Vercel Hobby limits HTTP cron (`/api/cron/operations`) to once per day (`0 0 * * *`). Enable `pg_cron` in Supabase → Database → Extensions and run `supabase/cron/expire_holds_pg_cron.sql` to expire held reservations **every minute**.

## 4. Configure payOS (Server-Side Only)
1. Set `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, and `PAYOS_CHECKSUM_KEY` in Vercel Project Environment Variables.
2. Register webhook URL `https://<your-domain>/api/payments/payos/webhook` in https://my.payos.vn/.
3. Confirm verification probe returns HTTP `200` (`probe: true`).
4. Note: payOS v2 does **not** expose automated refunds for standard QR links. Use the 2-step manual workflow: `POST /api/payments/payos/refund` (`MANUAL_PENDING_BANK`) → bank transfer → `PATCH /api/payments/payos/refund` with verified `refundReference` (>= 4 chars).

## 5. Configure Resend Email & Monitoring
1. Verify sending domain (SPF/DKIM/DMARC) in https://resend.com/domains and set `RESEND_API_KEY` + `EMAIL_FROM`.
2. Optionally configure `VITE_SENTRY_DSN` and `SENTRY_DSN` for redacted error reporting.
3. Map layer uses **OpenStreetMap** free default tiles with attribution — **no paid map API key required**.

## 6. Configure Vercel & Run Diagnostics
1. Set all required variables from `ENVIRONMENT_VARIABLES.md` in Vercel Project Settings (Production scope).
2. Confirm `vercel.json` excludes `/api/*` from SPA rewrites and includes `Strict-Transport-Security`.
3. Open `https://<your-domain>/vi/admin/setup-wizard` as `PLATFORM_ADMIN` and run `/api/admin/setup-diagnostics`.

## 7. Vietnamese Owner Setup Guide
See `docs/OWNER_GO_LIVE_SETUP_VI.md` for step-by-step Vietnamese instructions.
