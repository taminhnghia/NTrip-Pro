# NTrip Pro — Rollback Plan (V1.9.0 RC)

Use this plan if a severe defect, payment discrepancy, authentication issue, or outage occurs during staging or go-live.

---

## 1. Severity Triggers
Initiate rollback or payment circuit-breaking immediately if any of the following occur:
- Double-charging, unverified webhook state transitions, or incorrect payment amounts.
- Unauthorized cross-tenant data access or `PLATFORM_ADMIN` endpoint exposure.
- Sustained `5xx` error spike (> 2% of requests over 5 minutes) on `/api/payments/*`, `/api/cron/operations`, or `/api/notifications/email`.
- Broken login, checkout, or blank screen on `/vi`, `/en`, `/zh`, or `/ja`.

---

## 2. Instant Application Rollback (Vercel)
**Target time:** < 2 minutes  
1. Open the Vercel project dashboard → **Deployments**.
2. Locate the last known-good production deployment (baseline `1.8.0` or previous verified `1.9.0` RC build).
3. Select **Promote to Production** (Instant Rollback) — do **not** wait for a rebuild during an active outage.
4. Immediately verify:
   - `GET /api/health` returns HTTP `200`.
   - Localized home routes (`/vi`, `/en`, `/zh`, `/ja`) load cleanly.
   - Admin access and auth sign-in succeed.

---

## 3. Payment Circuit Breaker (Stop New Charges Safely)
**Target time:** < 2 minutes  
If the issue affects payments or payOS webhook syncing while the rest of the site should stay online:
1. In Vercel **Environment Variables**, switch `OPERATING_MODE` (and `VITE_OPERATING_MODE`) from `PRODUCTION` back to `CONNECTED_PILOT` (or `DEMO` for read-only storefront operation).
2. If immediate hard stop is required, unset `PAYOS_API_KEY` / `PAYOS_CLIENT_ID` (keeping `PAYOS_CHECKSUM_KEY` if you still want already-initiated webhooks to be verified and logged).
3. Redeploy so the updated environment configuration takes effect.
4. Do **not** drop pending payment intent records — let operations reconcile any `RECOVERY_PENDING` or `DB_SYNC_PENDING_RECONCILIATION` items against the payOS merchant dashboard before re-enabling checkout.

---

## 4. Database Rollback Policy (Forward-Only Rule)
**Critical Rule:** **Never** execute destructive `DROP TABLE`, `TRUNCATE`, or down-migrations on production data.

- V1.9.0 RC adds **no new SQL migrations** over the existing 9 migrations (`202612230001`–`202612230009`).
- If a future database change causes a defect:
  1. Roll back the application deployment first (Section 2).
  2. Fix the schema or RPC with a **new forward-only migration** (`202612230010+`).
  3. Reconcile any partial financial records via the ledger and audit logs instead of deleting rows.
- **Snapshot / Point-in-Time Restore (Last Resort Only):**
  - Requires **explicit written owner approval**.
  - Always restore into an **isolated temporary project first** to inspect data integrity and export reconciled transactions before cutting over traffic.
  - Record the exact cutoff timestamp and list all payments received after the snapshot so none are lost.

---

## 5. External Integrations Containment
- **Outbound Webhooks (`/api/cron/operations`):** Pause the cron trigger or rotate `CRON_SECRET` if suspicious webhook targets or retry storms appear.
- **Email Dispatch (`/api/notifications/email`):** Revoke/rotate `RESEND_API_KEY` if unexpected email volume occurs; inspect delivery queue status before resuming.
- **Credentials Compromise:** Immediately rotate affected keys in Supabase (`SUPABASE_SECRET_KEY`), payOS (`PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`), Resend, and Vercel.

---

## 6. Incident Logging & Recovery Verification
1. Capture structured redacted JSON logs (confirm zero secrets, JWTs, or raw emails are shared in public tickets).
2. Document timeline: detection time, trigger, rollback action taken, affected booking/payment IDs, and customer communication sent.
3. Reconcile all `PENDING` and `RECOVERY_PENDING` bookings against payOS bank settlements and manual refund records.
4. Write a regression test covering the root cause, verify locally (`bun run test:run`, `compile_applet`, `lint_applet`), and re-run `GO_LIVE_RUNBOOK.md` Step 7 smoke tests before promoting again.
