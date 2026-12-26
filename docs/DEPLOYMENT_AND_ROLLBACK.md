# Deployment & Rollback Runbook (Vercel + Supabase)

## Architecture & Routing
- **Frontend:** React 19 + Vite 6 SPA (code-split vendor chunks: `recharts`, `leaflet`, `react-router`, `lucide-react`, `zod`).
- **Serverless API:** Vercel Functions under `/api/*` (`health`, `admin/setup-diagnostics`, `ntrip/v1-2`, `payments/payos/{create,status,webhook,refund}`, `notifications/email`, `cron/operations`).
- **Rewrites & CSP:** `vercel.json` excludes `/api/*` from SPA fallback rewrites, routes `/vi`, `/en`, `/zh`, `/ja` cleanly, and enforces security headers.

## Environment Separation
1. **Preview / Demo:** `VITE_OPERATING_MODE=DEMO` (IndexedDB local storage, simulated payments, no live secrets required).
2. **Connected Pilot:** `VITE_OPERATING_MODE=CONNECTED_PILOT` with a dedicated staging Supabase project (simulated payments).
3. **Production:** `VITE_OPERATING_MODE=PRODUCTION` with isolated production Supabase project, live payOS merchant keys, verified Resend domain, `CRON_SECRET`, and `APP_URL` set to the exact HTTPS origin.

## Pre-Deploy Verification
```bash
bun run check:i18n
bun run test:run
bun run lint
bun run build
```

## Cron Scheduling
- `vercel.json` includes a daily Hobby-compatible cron targeting `/api/cron/operations` (requires `CRON_SECRET`).
- Run `supabase/cron/expire_holds_pg_cron.sql` in Supabase to expire holds **every minute** independently of Vercel Hobby limits.

## Post-Deploy Smoke Checks
1. `GET https://<domain>/api/health` → HTTP `200`, minimal payload (`ok: true`, `version: "1.8.0"`, no `missingEnvVars` or `keySources`).
2. `GET https://<domain>/api/health?probe=1` → HTTP `401 ADMIN_DIAGNOSTICS_MOVED`.
3. Hard-refresh `/vi`, `/en`, `/zh`, `/ja` → HTTP `200`.
4. Open `/vi/admin/setup-wizard` as `PLATFORM_ADMIN`, paste ephemeral JWT, run diagnostics → verify `/api/admin/setup-diagnostics` returns all 17 steps and 9 migrations (`0001`–`0009`).

## Rollback Procedure
1. **Application Rollback (Instant):** In Vercel Dashboard → Deployments, select the previous known-good deployment and click **Instant Rollback**.
2. **Disable Live Payments Immediately (Circuit Breaker):** Switch `VITE_OPERATING_MODE` back to `CONNECTED_PILOT` or unset `PAYOS_*` credentials in Vercel and redeploy; server endpoints fail closed (`503`) without charging customers.
3. **Database Rollback:** Migrations `0001`–`0009` are **additive and forward-only** so older deployments remain schema-compatible. Never run destructive `DROP TABLE` rollbacks on production data; fix forward or restore from verified snapshot only under owner approval.
4. **Incident Logging:** Record timestamp, affected `requestId`, root cause, and mitigation in `docs/FINAL_DEFECT_REGISTER.md`.
