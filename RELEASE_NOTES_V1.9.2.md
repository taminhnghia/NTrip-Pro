# NTrip Pro — Release Notes V1.9.2 (Commercial Release Candidate)

**Version:** `1.9.2` (Commercial Release Candidate — held before `2.0.0` commercial activation)  
**Previous Baseline:** `1.9.0` (commit `07643dc`)  
**Date:** 2026-12-26  
**Methodology:** `Code First – Services Last – One-Time Setup – Go Live.`

---

## Summary
V1.9.2 completes final QA hardening, fixes confirmed server/routing/documentation inconsistencies from V1.9.0, adds direct `/admin/setup` routing with Vercel SPA rewrite support, introduces explicit `DEMO`-only email simulation, and delivers the complete 11-document commercial readiness & one-time setup package—without activating live payments or altering production data.

---

## Confirmed Fixes & Improvements
- **Direct `/admin/setup` route & Vercel rewrite (`src/App.tsx`, `vercel.json`):** Added `/admin/setup` redirect and `/:locale/admin/setup` alias guarded by `PlatformAdminGuard` pointing to `SystemSetupWizardPage`, plus `/admin/:path*` → `/index.html` rewrite so direct refresh works on Vercel.
- **Consistent server runtime mode (`api/health.ts`):** Reads `OPERATING_MODE || VITE_OPERATING_MODE || 'DEMO'` consistently with `setup-diagnostics.ts` and `payos/create.ts`.
- **Fail-closed `payos/status` error handling (`api/payments/payos/status.ts`):** POST cancel now returns `502 DB_ERROR` (instead of `404 NOT_FOUND`) when `payment_intents` lookup fails, and GET/POST return `502 DB_ERROR` (instead of masking as `403 FORBIDDEN`) when `booking_groups` ownership lookup fails.
- **Accurate rejected-webhook audit trail (`api/payments/payos/webhook.ts`):** Patches `payos_webhook_events.processing_status` to `'INVALID_AMOUNT'` when rejecting zero/negative/non-safe-integer settled amounts with HTTP `400`.
- **`DEMO`-only safe email simulation (`api/notifications/email.ts`):** Simulates email cleanly (`simulated: true`, `provider: 'DEMO_SIMULATED'`, never calling Resend) **only** when `OPERATING_MODE` is `DEMO` and Resend is unconfigured; keeps strict `503 NOT_CONFIGURED` fail-closed in `CONNECTED_PILOT` and `PRODUCTION`.
- **Wizard & health alignment (`SystemSetupWizardPage.tsx`, `SystemHealthCenterPage.tsx`, `setup-diagnostics.ts`):** Removed stale `1.8.0` strings in the 17-step setup wizard, dynamically interpolated `APP_CONFIG.version` in Gate 17 diagnostics, updated release channel readout to `RC (1.9.2)`, and added OSM map/HSTS hints.
- **New regression tests (`src/tests/v192.qa.test.ts`):** Added 5 targeted tests verifying every fix above (`26/26` test files, `693/693` tests passing, `0` skipped).
- **Complete 11-document release pack:** Updated `README.md`, `ENVIRONMENT_VARIABLES.md`, `PRODUCTION_SETUP.md`, `PRODUCTION_CHECKLIST.md`, `GO_LIVE_RUNBOOK.md`, `ROLLBACK_PLAN.md`, `SECURITY_AUDIT.md`, `TEST_REPORT.md`, `RELEASE_NOTES_V1.9.2.md`, `NTRIP_INTEGRATION_CONTRACT.md`, and `SERVICE_SETUP_MASTER.md` plus `.env.example`.

---

## Verified Local Metrics
- `bun audit`: **0 vulnerabilities** (`323` packages)
- `bun run check:i18n`: **`358` keys verified** (`vi`, `en`, `zh`, `ja`)
- `bun run test:run`: **`26/26` files, `693/693` tests passed, `0` skipped**
- `compile_applet` & `lint_applet`: **Passed**

## External Items Holding V2.0.0
- Git commit/push & GitHub Actions CI run (`86` Playwright Chromium E2E scenarios).
- Live Supabase setup, migrations `0001`–`0009`, two-tenant RLS test, and backup restore drill.
- Live payOS webhook & VND 10,000 payment/manual refund test.
- Live Resend SPF/DKIM/DMARC verification & 4-locale delivery test.
- Live Vercel preview smoke test & TIM's written approval.
