# Changelog

## [1.8.0] — Mega Release 11: Final Stabilization, Hosting & Commercial Readiness (HOLD)

Status: **HOLD at `1.8.0`** pending external live Supabase, payOS, Resend, Playwright E2E, and Vercel cutover gates.

### Added
- **SQL Migration `0006`** (`supabase/migrations/202612230006_storage_notifications_and_payos.sql`): `payment_provider_configs`, `payos_webhook_events`, `notification_deliveries`, `scheduled_job_runs`, `media_assets`, and guarded `storage.buckets` setup for `ntrip-public-media` and `ntrip-private-docs`.
- **Official payOS v2 Server Integration** (`src/services/payosServerService.ts`): `https://api-merchant.payos.vn` request signing, constant-time HMAC-SHA256 webhook verification, deduplication, amount/currency checks, and late-payment exception routing.
- **Vercel Serverless API Routes (`api/`)**: `/api/health`, `/api/payments/payos/create`, `/api/payments/payos/webhook`, `/api/notifications/email` (Resend), and `/api/cron/operations` (`CRON_SECRET`).
- **3-Mode Runtime Architecture** (`src/config/runtimeMode.ts`): Explicit `DEMO`, `CONNECTED_PILOT`, and `PRODUCTION` modes with strict HTTPS & public-env secret guards and zero silent fallback.
- **Error Monitoring Wrapper** (`src/monitoring/errorMonitoring.ts`): Sentry-ready redacted logging and 6-status canonical badge helper.
- **Admin Consoles** (`PlatformAdminGuard`): `PaymentAdminCenterPage` (`/:locale/admin/payments`) and 10-step `SystemSetupWizardPage` (`/:locale/admin/setup-wizard`).
- **Release 11 Test Suite** (`src/tests/release11.commercial.test.ts`): Total **`21/21` suites, `661/661` tests passing**.
- **Complete Operational Documentation Package** (20 deliverables including `.env.example`, `README.md`, and `docs/*`).

### Changed
- Upgraded `SystemHealthCenterPage` with live `/api/health` probing and canonical 6-status readiness matrix.
- Updated `vercel.json` with Hobby-compatible daily cron (`/api/cron/operations`) and Sentry CSP ingest rule while preserving all 4 locale SPA rewrites.
- Expanded `SENSITIVE_KEY_PATTERN` and CSP policy in `src/security/securityHardening.ts`.
- Updated `dualRepositoryFactory.ts` to route `PRODUCTION` strictly through Supabase transport with zero fallback to `DEMO`.

## [1.8.0] — Mega Releases 01–10 (Consolidated Baseline)
- Multi-industry marketplace, Storefront 360, Universal Cart, Customer Super App, Business Studio, Operations Command Center, Financial Operations Center, Dual Backend Foundation (`0001`–`0005`), NTrip API v1.2, and NaviPro V4.1–V4.3.
