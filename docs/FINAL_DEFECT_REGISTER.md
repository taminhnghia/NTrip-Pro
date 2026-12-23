# Final Defect Register (Mega Release 11)

Severity definitions: **P0** (Critical blocker / security / data loss), **P1** (Major commercial blocker), **P2** (Operational improvement), **P3** (Low / cosmetic).

| ID | Severity | Area | Summary | Status | Resolution / Owner Action |
| --- | --- | --- | --- | --- | --- |
| R11-001 | P0 | Runtime Config | Needed explicit 3rd mode (`PRODUCTION`) distinct from `CONNECTED_PILOT` | CLOSED | Implemented in `src/config/runtimeMode.ts` with HTTPS & private-key guards |
| R11-002 | P0 | Secret Hygiene | Prevent `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL` under `VITE_*` | CLOSED | Enforced in `readRuntimeModeConfig` and covered by `release11.commercial.test.ts` |
| R11-003 | P0 | Payment Security | Replace simulated-only payment posture with real server-side payOS v2 API | CLOSED (Code) / BLOCKED (Live) | `src/services/payosServerService.ts` + `api/payments/payos/*`; needs live merchant keys |
| R11-004 | P1 | Health Monitoring | Avoid reporting green `CONNECTED` solely from env var presence | CLOSED | `api/health.ts` + `SystemHealthCenterPage.tsx` use canonical 6-status honest model |
| R11-005 | P1 | Hosting / Cron | Schedule maintenance sweeps without catching `/api/*` in SPA rewrites | CLOSED | Added `crons` entry in `vercel.json` (`0 0 * * *` Hobby-compatible); `/vi,/en,/zh,/ja` rewrites intact |
| R11-006 | P1 | Admin UX | Provide privileged masked Payment Admin Center & 10-step Setup Wizard | CLOSED | Added `/admin/payments` & `/admin/setup-wizard` strictly inside `PlatformAdminGuard` |
| R11-007 | P1 | External DB | Hosted Supabase migrations `0001`–`0006` not yet executed on live DB | OPEN (External) | Owner must provision Supabase project and run migrations |
| R11-008 | P1 | Webhook Persistence | `api/payments/payos/webhook.ts` persists verified receipts into `public.payos_webhook_events` with `409` duplicate guard when server DB creds exist | CLOSED (Code) / BLOCKED (Live) | Needs live `SUPABASE_SERVICE_ROLE_KEY` & `VITE_SUPABASE_URL` |
| R11-009 | P2 | Vite Config | Vite warns about `__dirname` in `vite.config.ts:22` under future native config loader | OPEN | Migrate to `import.meta.dirname` in a future maintenance pass |
| R11-010 | P2 | Cron Frequency | Vercel Hobby plan caps cron at daily (`0 0 * * *`) | OPEN | Upgrade to Vercel Pro for hourly/15-min hold expiry sweeps |
| R11-011 | P3 | Bundle Chunks | Lazy-loading keeps initial shell lean; monitor chunk warnings on Vercel | OPEN | Review Vite build stats post-cutover |
| R11-012 | P0 | Production Transport | `SupabaseHttpTransport` rejected `mode === 'PRODUCTION'` with `CONFIG_INVALID` | CLOSED | Fixed constructor to accept `CONNECTED_PILOT` and `PRODUCTION`; added regression test |
| R11-013 | P1 | Payment Redirect Guard | `api/payments/payos/create.ts` accepted arbitrary client `returnUrl`/`cancelUrl` origins | CLOSED | Enforced origin match against `APP_URL`/`VITE_PUBLIC_APP_URL`; returns `400 INVALID_REDIRECT_ORIGIN` |
| R11-014 | P1 | Payment Lifecycle API | Missing serverless endpoints for payOS status lookup and link cancellation | CLOSED | Added `api/payments/payos/status.ts` (`GET` lookup, `POST` cancel) with Bearer auth |
| R11-015 | P1 | Auth & Storage Modules | Missing `signUpWithPassword`, TOTP MFA helpers, and Supabase Storage validation helper | CLOSED | Added to `supabaseClientAdapter.ts` and created `src/services/storageService.ts` |
| R11-016 | P1 | Connected-Pilot CI | CI workflow skipped `release11.commercial.test.ts` and printed RLS status without failing | CLOSED | Runs R11 tests, fails build if any `public` table lacks RLS, verifies anonymous REST denials |
