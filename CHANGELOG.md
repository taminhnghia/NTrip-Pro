# Changelog

## [1.8.0] — Ultra Engineering Prompt 01: Unified Ops, Admin Diagnostics & Hardening (HOLD)

Status: **HOLD at `1.8.0`** — code complete and locally verified; do NOT promote to `2.0.0 Commercial Ready` until all live external gates pass with explicit owner approval.

### Fixed (P0 / Security)
- **Minimal Public `/api/health` & Protected Admin Diagnostics** (`api/health.ts`, `api/admin/setup-diagnostics.ts`): Removed `missingEnvVars`, `keySources`, and DB/Storage probe leaks from public `/api/health` (`?probe=1` now returns `401 ADMIN_DIAGNOSTICS_MOVED`). Moved all 17 Setup Wizard V4 probes behind `PLATFORM_ADMIN`-authenticated `GET /api/admin/setup-diagnostics`, verifying all 9 migration versions (`202612230001`–`202612230009`).
- **NTrip v1.2 Hardening** (`api/ntrip/v1-2.ts`): Strict inner join on `venues.published=eq.true` and `organizations.status=eq.ACTIVE`, pagination, PostgREST-safe `q` sanitization, server-authoritative `POST quote`, atomic `POST booking-initiate` via `create_booking_hold_v3_tx`, `POST cancel-request`, sliding-window rate limiting (`429`), and honest `502 DB_ERROR` instead of silent empty-200 responses.
- **Manual Refund Evidence Enforcement** (`api/payments/payos/refund.ts`, migration `0009`): Added `PATCH` completion handler invoking `complete_manual_refund_tx` (requires `refundReference` >= 4 chars) backed by DB CHECK constraint `payment_refunds_manual_evidence_check`.

### Added
- **Forward-Only Migration `0009`** (`supabase/migrations/202612230009_ultra01_unified_ops_and_diagnostics.sql`): `setup_verification_runs` (`FORCE ROW LEVEL SECURITY`), `payment_refunds_manual_evidence_check`, `complete_manual_refund_tx`, `create_booking_hold_v3_tx`, and 6 performance indexes.
- **Shared Rate Limiter** (`api/_lib/rateLimit.ts`) and **13-Code Multilingual Email Templates** (`api/_lib/emailTemplates.ts`, `vi`/`en`/`zh`/`ja`) wired into `api/notifications/email.ts`.
- **17-Step Vietnamese System Setup Wizard V4** (`src/pages/admin/SystemSetupWizardPage.tsx`) with 7 honest statuses (`NOT_CONFIGURED | CONFIGURED | VERIFYING | VERIFIED | ERROR | BLOCKED | NOT_APPLICABLE`) and in-memory admin JWT input.
- **Updated OpenAPI Contract & Operational Docs**: `docs/openapi/ntrip-pro-v1.2.yaml`, `docs/SERVICE_CONFIGURATION_MATRIX.md`, `docs/DATABASE_MIGRATION_GUIDE.md`, `docs/DEPLOYMENT_AND_ROLLBACK.md`, `docs/COMMERCIAL_ACCEPTANCE_CHECKLIST.md`, `docs/FINAL_TEST_REPORT.md`, plus updated `docs/FINAL_PRODUCTION_READINESS.md`, `docs/FINAL_DEFECT_REGISTER.md`, `docs/NTRIP_INTEGRATION_CONTRACT.md`, and `docs/OWNER_GO_LIVE_SETUP_VI.md`.
- **Ultra 01 Regression Suite** (`src/tests/ultra01.readiness.test.ts`).

### Changed
- **Vite Config Cleanup** (`vite.config.ts`): Migrated `__dirname` → `import.meta.dirname` and added `manualChunks` splitting `recharts`, `leaflet`, `react-router`, `lucide-react`, and `zod`.

## [1.8.0] — Release 13: New Supabase API Keys, Durable Order Codes, Manual Refunds & Setup Wizard V3 (HOLD)

Status: **HOLD at `1.8.0`** — code complete and locally verified; do NOT promote to `2.0.0` until live database, payment, webhook, email, tenant isolation, and Vercel deployment acceptance pass with explicit owner approval.

### Fixed (P0)
- **Supabase New API Key Compatibility** (`api/_lib/supabaseAdmin.ts`, `api/_lib/serverAuth.ts`, `src/config/runtimeMode.ts`, `src/repositories/supabaseClientAdapter.ts`, `src/services/storageService.ts`, `api/health.ts`): Prioritizes `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_*`) and `SUPABASE_SECRET_KEY` (`sb_secret_*`) with legacy fallbacks (`VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Opaque keys are sent strictly in the `apikey` header and are **never** treated as JWT `Authorization: Bearer` tokens. Blocks `VITE_SUPABASE_SECRET_KEY` from browser builds.
- **Durable Unique payOS Order Codes** (`api/_lib/supabaseAdmin.ts`, `api/payments/payos/create.ts`, migration `0008`): Replaced unsafe `Date.now() + Math.random()` fallback with service-role PostgreSQL RPC `public.allocate_payos_order_code()` backed by `public.payos_order_code_seq`; fails closed (`503`) if unavailable.
- **Order/Intent Expiry & Reconciler Consistency** (migration `0008`): Hardened `reconcile_payos_webhook_tx` (rejects non-positive amounts, routes settled webhooks for cancelled/expired intents to `LATE_PAYMENT_EXCEPTION`, syncs `payment_intents.real_money_moved`) and `expire_holds_worker_tx` (expires linked `orders` alongside `booking_groups`).

### Added
- **Forward-Only Migration `0008`** (`supabase/migrations/202612230008_release13_supabase_keys_and_go_live.sql`) and belt-and-suspenders `REVOKE ALL ... FROM PUBLIC, anon` on private tables.
- **Manual payOS Refund Endpoint** (`api/payments/payos/refund.ts`): Matches actual payOS v2 capability (`MANUAL_BANK_TRANSFER_ONLY`, `MANUAL_PENDING_BANK`) with real auth, tenant role checks, paid-amount cap, and immutable audit trail.
- **Supabase `pg_cron` Alternative** (`supabase/cron/expire_holds_pg_cron.sql`): Runs per-minute hold expiration inside PostgreSQL independent of Vercel Hobby's daily cron limit.
- **Vietnamese System Setup Wizard V3** (`src/pages/admin/SystemSetupWizardPage.tsx` + `GET /api/health?probe=1`): 12 real-check items with `NOT_CONFIGURED` / `CONFIGURED` / `VERIFIED` / `ERROR` status badges and exact missing variable names (zero secrets exposed).
- **Release 13 Regression Suite** (`src/tests/release13.supabase-keys.test.ts`).

## [1.8.0] — Release 12: Final Security Hotfix, Live Integration & Go-Live Preparation (HOLD)

Status: **HOLD at `1.8.0`** — source code ready; awaiting live external Supabase, payOS, Resend, Playwright E2E, and Vercel cutover evidence.

### Fixed (P0 Security Hotfixes)
- **Real Server Authentication Middleware** (`api/_lib/serverAuth.ts`, `api/_lib/supabaseAdmin.ts`): Replaced superficial Bearer length checks across all privileged APIs with live Supabase GoTrue JWT verification, active organization membership checks, suspended-account rejection, and booking ownership validation.
- **Authoritative Server-Side Payment Creation** (`api/payments/payos/create.ts`): Strict schema rejects client amounts, currencies, orderCodes, and tenantIds; requires explicit `APP_URL`/`VITE_PUBLIC_APP_URL`; computes balance strictly from PostgreSQL; persists `payment_intents` before calling payOS v2.
- **Payment Ownership & Cancellation Enforcement** (`api/payments/payos/status.ts`): Resolves payments from DB, blocks cross-tenant access and unauthorized cancellations, and enforces allowed state transitions.
- **Atomic payOS Webhook Processing** (`api/payments/payos/webhook.ts`): Fails closed (`503`/`500`) if DB is unavailable, handles official probes without fictitious payments, persists durably, and calls atomic SQL RPC `reconcile_payos_webhook_tx`.
- **Real Background Workers** (`api/cron/operations.ts`): Replaced placeholder cron with 7 real DB-backed workers (`expire_holds`, `reconcile_pending_payments`, `retry_failed_webhooks`, `process_outbox`, `send_booking_reminders`, `send_settlement_reminders`, `cleanup_orphaned_files`) with lease locking and real processed counts.

### Added
- **Migration `0007`** (`supabase/migrations/202612230007_release12_security_and_workers.sql`): Unlocks live/test payOS modes, `booking_vouchers`, `EMAIL_RESEND`, cron lease columns, `reconcile_payos_webhook_tx`, and `expire_holds_worker_tx`.
- **NTrip Customer API v1.2 Route** (`api/ntrip/v1-2.ts`): Authoritative shared endpoint for catalog, booking status, and payment status.
- **Vietnamese Owner Go-Live Guide** (`docs/OWNER_GO_LIVE_SETUP_VI.md`).
- **Release 12 Security Test Suite** (`src/tests/release12.security.test.ts`): Total **`22/22` suites, `668/668` tests passing**.

## [1.8.0] — Mega Release 11: Final Stabilization, Hosting & Commercial Readiness (HOLD)

Status: **HOLD at `1.8.0`** pending external live Supabase, payOS, Resend, Playwright E2E, and Vercel cutover gates.

### Added
- **SQL Migration `0006`** (`supabase/migrations/202612230006_storage_notifications_and_payos.sql`): `payment_provider_configs`, `payos_webhook_events`, `notification_deliveries`, `scheduled_job_runs`, `media_assets`, and guarded `storage.buckets` setup for `ntrip-public-media` and `ntrip-private-docs`.
- **Official payOS v2 Server Integration** (`src/services/payosServerService.ts`): `https://api-merchant.payos.vn` request signing, constant-time HMAC-SHA256 webhook verification, deduplication, amount/currency checks, and late-payment exception routing.
- **Vercel Serverless API Routes (`api/`)**: `/api/health`, `/api/payments/payos/create` (with strict redirect-origin guard), `/api/payments/payos/status` (`GET` lookup, `POST` cancel), `/api/payments/payos/webhook` (HMAC + idempotent Supabase insert), `/api/notifications/email` (Resend), and `/api/cron/operations` (`CRON_SECRET` + honest lock row).
- **Auth & Storage Modules**: Added `signUpWithPassword` and TOTP MFA helpers (`enrollTotpMfa`/`verifyTotpMfa`) to `supabaseClientAdapter.ts`, and created `src/services/storageService.ts` enforcing public/private bucket separation, MIME/size checks, tenant-scoped paths, and signed URLs.
- **3-Mode Runtime Architecture** (`src/config/runtimeMode.ts`): Explicit `DEMO`, `CONNECTED_PILOT`, and `PRODUCTION` modes with strict HTTPS & public-env secret guards and zero silent fallback.
- **Error Monitoring Wrapper** (`src/monitoring/errorMonitoring.ts`): Sentry-ready redacted logging and 6-status canonical badge helper.
- **Admin Consoles** (`PlatformAdminGuard`): `PaymentAdminCenterPage` (`/:locale/admin/payments`) and 10-step `SystemSetupWizardPage` (`/:locale/admin/setup-wizard`).
- **Release 11 Test Suite** (`src/tests/release11.commercial.test.ts`): Total **`21/21` suites, `662/662` tests passing**.
- **Connected-Pilot CI** (`.github/workflows/connected-pilot-tests.yml`): Runs R09/R10/R11 tests, fails build if any `public` table lacks RLS, and verifies anonymous REST denial on private tables.
- **Complete Operational Documentation Package** (20 deliverables including `.env.example`, `README.md`, and `docs/*`).

### Fixed
- Fixed `SupabaseHttpTransport` rejecting `mode === 'PRODUCTION'` with `CONFIG_INVALID`.

### Changed
- Upgraded `SystemHealthCenterPage` with live `/api/health` probing and canonical 6-status readiness matrix.
- Updated `vercel.json` with Hobby-compatible daily cron (`/api/cron/operations`) and Sentry CSP ingest rule while preserving all 4 locale SPA rewrites.
- Expanded `SENSITIVE_KEY_PATTERN` and CSP policy in `src/security/securityHardening.ts`.
- Updated `dualRepositoryFactory.ts` to route `PRODUCTION` strictly through Supabase transport with zero fallback to `DEMO`.

## [1.8.0] — Mega Releases 01–10 (Consolidated Baseline)
- Multi-industry marketplace, Storefront 360, Universal Cart, Customer Super App, Business Studio, Operations Command Center, Financial Operations Center, Dual Backend Foundation (`0001`–`0005`), NTrip API v1.2, and NaviPro V4.1–V4.3.
