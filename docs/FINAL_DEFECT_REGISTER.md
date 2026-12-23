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
| R11-016 | P1 | Connected-Pilot CI | CI workflow skipped `release11.commercial.test.ts` and printed RLS status without failing | CLOSED | Runs R09–R12 tests, fails build if any `public` table lacks RLS, verifies anonymous REST denials |
| R12-001 | P0 | Server Authentication | Privileged APIs used superficial Bearer length checks instead of real Supabase Auth verification | CLOSED | Created `api/_lib/serverAuth.ts` verifying GoTrue `/auth/v1/user` + active `organization_memberships` + suspended account rejection |
| R12-002 | P0 | Authoritative Payments | `api/payments/payos/create.ts` accepted client amounts, orderCodes, and unvalidated origins | CLOSED | Redesigned around `bookingId` with `.strict()` Zod schema, DB balance computation, required `APP_URL` origin, and pre-call `payment_intents` persistence |
| R12-003 | P0 | Payment Ownership | `api/payments/payos/status.ts` lacked authoritative DB lookup, ownership checks, and state guards | CLOSED | Verifies real auth, tenant/booking ownership, `CANCEL_ROLES`, and cancellable state transitions before calling payOS |
| R12-004 | P0 | Webhook Processing | `api/payments/payos/webhook.ts` lacked atomic DB reconciliation, probe handling, and fail-closed DB guard | CLOSED | Fails closed (`503`/`500`) if DB unavailable; handles official probes cleanly; calls atomic SQL RPC `reconcile_payos_webhook_tx` (ledger, audit, outbox, voucher, notification, late-payment exception) |
| R12-005 | P0 | Background Workers | `api/cron/operations.ts` recorded `SKIPPED` without executing real workers | CLOSED | Implemented all 7 DB-backed workers (`expire_holds`, `reconcile_pending_payments`, `retry_failed_webhooks`, `process_outbox`, `send_booking_reminders`, `send_settlement_reminders`, `cleanup_orphaned_files`) with lease locking & metrics |
| R12-006 | P0 | SQL Schema Constraints | `payment_intents` / `financial_ledger_entries` / `notifications` rejected live payment modes and emails | CLOSED | Forward-only migration `0007` unlocks live/test payOS modes, vouchers table, `EMAIL_RESEND`, and service-role reconciliation/worker RPCs |
| R12-007 | P1 | NTrip API v1.2 | Shared server endpoint for NTrip customer app lacked live DB route | CLOSED (Code) / NOT VERIFIED (Cross-Repo) | Created `api/ntrip/v1-2.ts`; cross-repo sync requires live verification with NTrip repository |
