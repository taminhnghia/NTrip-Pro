# NTrip Pro — Rollback Plan (V1.9.2 RC)

Use immediately if a severe payment discrepancy, auth/isolation failure, webhook loop, or sustained outage occurs.

---

## 1. Trigger Conditions
- Double-charging, wrong settled amounts, or unverified webhook state transitions.
- Cross-tenant data exposure or unauthorized `PLATFORM_ADMIN` access.
- Sustained `5xx` error rate (> 2% over 5 min) on `/api/payments/*`, `/api/cron/operations`, or `/api/notifications/email`.
- Blank screen or broken login/checkout on `/vi`, `/en`, `/zh`, `/ja`, or `/admin/setup`.

## 2. Instant Application Rollback (Vercel — < 2 min)
1. Vercel Dashboard → **Deployments** → pick last verified deployment (`1.9.0` or prior good `1.9.2` build).
2. Click **Promote to Production** (Instant Rollback — do not wait for a rebuild).
3. Verify `GET /api/health` (`200`), `/vi`, `/en`, `/zh`, `/ja`, and `/admin/setup`.

## 3. Payment & Email Circuit Breaker (< 2 min)
- Set `OPERATING_MODE=CONNECTED_PILOT` and `VITE_OPERATING_MODE=CONNECTED_PILOT` (or `DEMO` for read-only storefront + simulated email/payments) and redeploy.
- To halt new payOS link creation immediately while continuing to verify/log in-flight callbacks, unset `PAYOS_API_KEY` and `PAYOS_CLIENT_ID` (keep `PAYOS_CHECKSUM_KEY`).
- Reconcile any `RECOVERY_PENDING` or `DB_SYNC_PENDING_RECONCILIATION` intents against `my.payos.vn` before re-enabling checkout.
- If email anomalies occur, revoke/rotate `RESEND_API_KEY` and inspect `notification_deliveries`.

## 4. Database Safety Policy (Forward-Only Rule)
- **Never** execute `DROP TABLE`, `TRUNCATE`, or destructive down-migrations against production data.
- V1.9.2 RC adds **zero new SQL migrations** beyond the existing 9 (`202612230001`–`202612230009`).
- Fix future schema issues only with a **new forward-only migration** (`202612230010+`).
- Point-in-time / snapshot restore is a last resort, requires **explicit owner approval**, and must be tested into an **isolated temporary project** first.

## 5. Credential Rotation & Incident Postmortem
- If any secret may be exposed, rotate immediately: `SUPABASE_SECRET_KEY`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `RESEND_API_KEY`, `CRON_SECRET`, `NTRIP_API_SIGNING_SECRET`.
- Export only **redacted** structured JSON logs (never raw JWTs, secrets, or emails).
- Add a regression test for the root cause, verify all checks, and re-run `GO_LIVE_RUNBOOK.md` Step 6 before re-promoting.
