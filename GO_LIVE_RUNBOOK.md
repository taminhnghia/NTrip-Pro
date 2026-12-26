# NTrip Pro — Go-Live Runbook (V1.9.2 RC → V2.0.0)

Execute strictly in order. Do **not** enable live payments, send real customer emails, or bump to `2.0.0` until all prior gates pass and TIM gives explicit approval.

---

## Step 1 — Push V1.9.2 RC & Verify GitHub Actions CI
1. From a clean Git checkout of `https://github.com/taminhnghia/NTrip-Pro`, commit and push V1.9.2 RC.
2. Confirm **`NTrip Pro CI`** passes every step:
   - `bun install --frozen-lockfile`
   - `bun run check:i18n` (`358` keys)
   - `bun run lint` (`tsc --noEmit`)
   - `bun run test:run` (`26/26` files, `693/693` tests)
   - `bun run build`
   - `bun run test:e2e` (`86` Playwright scenarios on Chromium)

## Step 2 — Provision Isolated Pilot Supabase & Apply Migrations
1. Create a dedicated Supabase project (never share directly with the NTrip consumer app).
2. Run `.github/workflows/connected-pilot-tests.yml` (non-production target) OR apply `supabase/migrations/202612230001`–`202612230009` in strict order.
3. Verify:
   - `public.schema_migrations` contains all 9 versions.
   - Zero public tables without RLS (`UNPROTECTED=0`).
   - Anonymous REST reads fail on private/financial tables.
   - Both buckets exist: `ntrip-public-media`, `ntrip-private-docs`.
   - Complete one two-tenant isolation test (`Tenant A` cannot read or mutate `Tenant B`).

## Step 3 — Configure Vercel Environment Variables (Preview / `CONNECTED_PILOT`)
1. Copy all required variable names from `ENVIRONMENT_VARIABLES.md`.
2. Set `OPERATING_MODE=CONNECTED_PILOT`, `VITE_OPERATING_MODE=CONNECTED_PILOT`, and `VITE_APP_MODE=STAGING`.
3. Confirm zero server secrets (`SUPABASE_SECRET_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `NTRIP_API_SIGNING_SECRET`) use a `VITE_` prefix.
4. Deploy preview build to Vercel.

## Step 4 — Enable Scheduled Workers & Email Provider
1. Set `CRON_SECRET` in Vercel and optionally run `supabase/cron/expire_holds_pg_cron.sql` in Supabase SQL Editor.
2. Verify sender domain DNS in Resend (**SPF, DKIM, DMARC**), set `RESEND_API_KEY` + `EMAIL_FROM`.
3. Send test emails in `vi`, `en`, `zh`, and `ja` and confirm delivery status rows in `notification_deliveries`.

## Step 5 — Configure payOS Webhook (Sandbox First)
1. Register `https://<your-domain>/api/payments/payos/webhook` on `my.payos.vn`.
2. Verify bad signature returns HTTP `401`.
3. Verify valid probe returns HTTP `200` with `probe: true` and creates no fake ledger entries.
4. Verify duplicate webhook replay returns HTTP `200` with `duplicate: true`.
5. Verify zero/negative settled amount returns HTTP `400 INVALID_AMOUNT` and marks the webhook row `INVALID_AMOUNT`.

## Step 6 — Post-Deploy Smoke Tests
1. `GET /api/health` → HTTP `200`, `version: "1.9.2"`, `mode: "CONNECTED_PILOT"`, HSTS header present (`max-age=31536000; includeSubDomains`).
2. `GET /api/health?probe=1` → HTTP `401 ADMIN_DIAGNOSTICS_MOVED`.
3. Direct browser refresh on `/vi`, `/en`, `/zh`, `/ja`, `/vi/map`, **`/admin/setup`**, and `/vi/admin/setup-wizard` → no 404s.
4. Sign in as `PLATFORM_ADMIN`, open **`/admin/setup`**, and run `/api/admin/setup-diagnostics`.

## Step 7 — Backup Restore Drill
1. Verify scheduled Supabase backups are enabled.
2. Restore a snapshot into an **isolated temporary project** and confirm row counts and RPCs match.

## Step 8 — Supervised VND 10,000 Live Payment & Refund Round-Trip
1. Only with written owner approval, switch `OPERATING_MODE=PRODUCTION` and live payOS credentials.
2. Complete **one VND 10,000 booking → payment → webhook → ledger/voucher**.
3. Execute **2-step manual bank refund** (`POST` request → bank transfer → `PATCH` with `refundReference` ≥ 4 chars).
4. Verify ledger debit, audit log, and customer email match bank receipt.

## Step 9 — Promote to V2.0.0 Commercial Ready
1. Mark all gates `PASS` in `PRODUCTION_CHECKLIST.md`.
2. Obtain TIM's written approval, then bump version from `1.9.2` to `2.0.0`.
