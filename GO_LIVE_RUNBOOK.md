# NTrip Pro — Go-Live Runbook (V1.9.0 RC → V2.0.0)

Follow this sequence strictly in order. Do not skip a gate or enable live payments before completing prior checks and receiving explicit owner approval.

**Current Target:** `V1.9.0 Release Candidate`  
**Mode Default:** `DEMO` (or `CONNECTED_PILOT` during staging verification)  
**Commercial Target:** `V2.0.0` (only after Step 9 sign-off)

---

## Step 1 — Provision Supabase Project
1. Create a production Supabase project in the target region (recommended: Singapore `ap-southeast-1` for Vietnam latency).
2. Enable **Email/Password Auth** (and any required OAuth providers) and record:
   - Project URL (`VITE_SUPABASE_URL` / `SUPABASE_URL`)
   - Publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY`, preferred) or legacy anon key (`VITE_SUPABASE_ANON_KEY`)
   - Secret key (`SUPABASE_SECRET_KEY`, preferred, server-only) or legacy service role key (`SUPABASE_SERVICE_ROLE_KEY`)
3. Confirm the secret key is **never** prefixed with `VITE_` or exposed in client code.

## Step 2 — Apply Forward-Only Database Migrations & Verify RLS
1. Apply all 9 migrations in strict chronological order:
   - `202612230001` through `202612230009` in `supabase/migrations/`
2. Confirm all expected tables, indexes, and RPCs exist:
   - `allocate_payos_order_code`
   - `reconcile_payos_webhook_tx`
   - `expire_holds_worker_tx`
   - `complete_manual_refund_tx`
   - `create_booking_hold_v3_tx`
   - `setup_verification_runs`
3. Verify Row Level Security (RLS) is enabled on all tenant and financial tables.
4. Create the initial `PLATFORM_ADMIN` user record and verify unauthorized users receive `403` on `/api/admin/setup-diagnostics`.

## Step 3 — Enable Scheduled Operations (`pg_cron` / External Cron)
1. Enable `pg_cron` (or configure Vercel Cron / external scheduler) to invoke `/api/cron/operations` with the shared `CRON_SECRET`.
2. Verify outbound partner webhook targets use `HTTPS` and public hostnames only (private/loopback/metadata hosts are blocked automatically).
3. Configure webhook signing secret (`OUTBOUND_WEBHOOK_SECRET` / `CRON_SECRET` per `ENVIRONMENT_VARIABLES.md`) so receivers verify `x-ntrip-signature` and `x-ntrip-timestamp`.

## Step 4 — Configure Vercel Environment Variables
1. Set all required server and client variables documented in `ENVIRONMENT_VARIABLES.md`.
2. Keep `OPERATING_MODE=CONNECTED_PILOT` and `VITE_OPERATING_MODE=CONNECTED_PILOT` for staging verification first.
3. Verify **no** `PAYOS_*`, `RESEND_API_KEY`, `SUPABASE_SECRET_KEY`, or `CRON_SECRET` value uses the `VITE_` prefix.
4. Verify security headers in `vercel.json` (including `Strict-Transport-Security: max-age=31536000; includeSubDomains`).

## Step 5 — Configure payOS Webhook & Resend Email Domain
1. **payOS:**
   - Set webhook URL to `https://<your-domain>/api/payments/payos/webhook`.
   - Store `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, and `PAYOS_CHECKSUM_KEY` as server-only Vercel variables.
   - Start with sandbox/test credentials before switching to live merchant credentials.
2. **Resend:**
   - Verify sending domain DNS records (**SPF**, **DKIM**, and **DMARC**).
   - Store `RESEND_API_KEY` and sender address in Vercel server-only variables.
   - Confirm email delivery logs populate correctly without leaking API keys or raw PII.

## Step 6 — Deploy V1.9.0 Release Candidate to Vercel
1. Commit and push from a clean Git checkout connected to the NTrip Pro repository.
2. Confirm CI passes lint, typecheck, unit/integration tests (`688/688`), i18n check (`358` keys), production build, and Playwright E2E suite on Desktop and Mobile Chromium.
3. Deploy the verified commit to Vercel staging/production in `CONNECTED_PILOT` mode.

## Step 7 — Post-Deploy Smoke Tests
1. `GET /api/health` → HTTP `200`, version `1.9.0`, minimal public payload (no secrets or tenant counts).
2. `POST /api/payments/payos/webhook?probe=1` without valid auth/signature → rejected (`401` / non-2xx).
3. `GET /api/admin/setup-diagnostics` without admin token → HTTP `401`/`403`.
4. Load localized routes in browser: `/vi`, `/en`, `/zh`, `/ja` — confirm no console errors and working language switch.
5. Open `/vi/admin/setup-wizard` as `PLATFORM_ADMIN` and run the 17-step readiness verification; check `/vi/admin/system-health` shows `RC (1.9.0)` and `Map & Geo Layer (OSM)`.
6. Confirm OpenStreetMap tile loading and interactive map markers render properly on Desktop and Mobile viewports.
7. Run a sandbox booking + payOS checkout + cancel/expiry + email notification cycle.

## Step 8 — Live VND 10,000 Payment & Refund Test (Owner-Approved)
1. Only after Step 7 passes 100%, switch `OPERATING_MODE` to `PRODUCTION` with live payOS credentials during a supervised window.
2. Perform **one live VND 10,000 test booking** and pay via QR/bank transfer.
3. Confirm webhook reconciliation transitions booking and payment intent to `PAID` exactly once (verify idempotency on replay).
4. Execute the **2-step manual refund** workflow (`POST` initiate + `PATCH` complete with bank reference evidence).
5. Confirm finance ledger, audit log, and customer email match the bank receipt.
6. Execute a Supabase backup/snapshot verification drill on a non-production restore target to confirm RPO/RTO readiness.

## Step 9 — Owner Approval to Promote to V2.0.0
1. Review all completed items in `PRODUCTION_CHECKLIST.md`, `SECURITY_AUDIT.md`, and `TEST_REPORT.md`.
2. Obtain written owner approval confirming live payment test, backup drill, and legal/merchant readiness.
3. Only then tag and bump the platform version from `1.9.0` RC to **`2.0.0` Commercial Ready**.
