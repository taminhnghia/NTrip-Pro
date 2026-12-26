# Test Report (NTrip Pro V1.9.0 Release Candidate)

- **Version:** `1.9.0` (Release Candidate)
- **Date:** 2026-12-26

## Actually Executed & Passed

| Check | Command / Tool | Status | Output Summary |
| --- | --- | --- | --- |
| Dependency Security Audit | `bun audit` | **PASS** | `0` vulnerabilities found (`323` packages checked) |
| i18n Parity Check | `bun run check:i18n` | **PASS** | `358` keys verified across `vi`, `en`, `zh`, `ja` |
| Unit & Integration Suite | `bun run test:run` | **PASS** | **`25/25` test files, `688/688` tests passed** (60.13s) |
| TypeScript Type Check | `tsc --noEmit` (`lint_applet`) | **PASS** | Zero errors |
| Production Build | `compile_applet` / Vite build | **PASS** | Build succeeded cleanly |

### New V1.9.0 RC Regression Suite (`src/tests/v190.rc.test.ts` — 6/6 Passed)
1. Pins `package.json`, `APP_CONFIG.version`, `/api/health` (`mapProvider: 'NOT_VERIFIED'`), and `vercel.json` HSTS header to `1.9.0`.
2. Verifies `isSafePublicWebhookUrl` blocks HTTP, localhost, loopback, link-local metadata, and private IPv4 targets, and verifies outbound outbox dispatch sends HMAC-SHA256 `x-ntrip-signature` + `x-ntrip-timestamp`.
3. Verifies `api/payments/payos/create.ts` fails closed (`502 DB_ERROR`) when paid-balance lookup fails (prevents double charge).
4. Verifies `api/payments/payos/webhook.ts` rejects settled non-probe callbacks with zero/negative amount (`400 INVALID_AMOUNT`).
5. Verifies `api/payments/payos/status.ts` returns `502 DB_ERROR` on DB failure and `api/notifications/email.ts` fails closed before calling Resend when delivery row persistence fails.
6. Verifies `api/_lib/structuredLogger.ts` redacts secrets, opaque keys, JWTs, and emails, and verifies `SmartDiscoveryMap.tsx` escapes all HTML special characters in marker attributes.

### Version-Pin Test Updates
- Updated only hardcoded `'1.8.0'` version-string assertions to `'1.9.0'` in 11 prior release test files (`release02`, `release05`, `release07`, `release08`, `release09`, `release10`, `release11`, `release12`, `release13`, `ultra01`, `multiService360`). Zero business or security assertions were removed or weakened.

## Mocked vs Live External Status (Not Executed / Blocked)
All serverless API tests run against mocked `fetch` responses for Supabase, payOS, and Resend because live service credentials are not configured in this sandbox.

| Test / Gate | Status | Reason |
| --- | --- | --- |
| Playwright E2E (Desktop + Mobile Chromium) | **BLOCKED** | No Chromium binary installed in sandbox (`NO_CHROMIUM_CACHE`) |
| Git commit/push & GitHub Actions | **BLOCKED** | Workspace has no `.git` directory |
| Clean live Supabase migrations `0001`–`0009` & 2-tenant RLS | **BLOCKED** | Live Supabase project credentials not provisioned |
| Live payOS VND 10,000 payment, webhook & manual refund | **BLOCKED** | Live payOS credentials and HTTPS webhook URL not configured |
| Live Resend email delivery (`vi`, `en`, `zh`, `ja`) | **PENDING** | Verified sending domain and `RESEND_API_KEY` required |
| Live Vercel deployment & direct route hard-refresh | **PENDING** | Requires connected Vercel deployment |
| Live cross-repo NTrip sync | **PENDING** | Separate `NTrip` repository not mounted in sandbox |
| Supabase backup & restore drill | **BLOCKED** | Requires hosted Supabase database |
