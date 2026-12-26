# NTrip Pro — Release Notes V1.9.0 (Release Candidate)

**Release Version:** `1.9.0` (Release Candidate — held before `2.0.0` commercial activation)  
**Previous Baseline:** `1.8.0` (commit `b125b2a`)  
**Development Strategy:** Code First — Services Last — One-Time Setup — Go Live  
**Release Date:** 2026-12-26  

---

## Summary

NTrip Pro V1.9.0 hardens the platform for staging, owner-guided setup, and final pre-launch verification while preserving all existing marketplace, storefront, operations, partner, finance, demo mode, and four-language (`vi`, `en`, `zh`, `ja`) capabilities.

No live payments are activated in this release, and no production data is altered. Promoting to **`2.0.0` Commercial Ready** requires completing the external setup and live verification gates documented in `GO_LIVE_RUNBOOK.md` and `PRODUCTION_CHECKLIST.md`.

---

## Key Changes & Hardening

### Security & Payment Integrity
- **Outbound webhook protection (`/api/cron/operations.ts`):** Added HTTPS-only public host validation (blocking localhost, loopback, link-local metadata, and private IPv4 ranges) plus HMAC-SHA256 request signing (`x-ntrip-signature` and `x-ntrip-timestamp`) for outbound partner webhooks.
- **Booking reminder window (`/api/cron/operations.ts`):** Narrowed the `send_booking_reminders` query window to the last 7 days to avoid processing stale historical bookings.
- **Fail-closed payOS checkout (`/api/payments/payos/create.ts`):** Returns `502 DB_ERROR` when idempotency or prior-payment lookups fail instead of silently proceeding, preventing accidental double charges. Added sliding-window rate limiting (`30/min`) and checks both `OPERATING_MODE` and `VITE_OPERATING_MODE`.
- **payOS webhook validation (`/api/payments/payos/webhook.ts`):** Added rate limiting (`120/min`) and rejects non-positive or non-integer settled amounts (`400 INVALID_AMOUNT`) on non-probe events.
- **Payment status reconciliation (`/api/payments/payos/status.ts`):** Added rate limiting (`60/min`), separates `502 DB_ERROR` from `404 NOT_FOUND`, and returns `status: 'RECOVERY_PENDING'` with `warning: 'DB_SYNC_PENDING_RECONCILIATION'` if database synchronization fails after cancelling a payOS link.
- **Manual refund rate limiting (`/api/payments/payos/refund.ts`):** Added sliding-window rate limiting (`25/min`).
- **Fail-closed email dispatch (`/api/notifications/email.ts`):** Added rate limiting (`30/min`), fails closed with `502 DB_ERROR` on non-conflict queue insert errors before calling Resend, and safely encodes filter values on delivery `PATCH` URLs.
- **Map marker escaping (`/src/components/marketplace/SmartDiscoveryMap.tsx`):** Escaped all 5 HTML special characters (`&`, `<`, `>`, `"`, `'`) in Leaflet marker `aria-label` attributes.
- **Transport security header (`/vercel.json`):** Added `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- **Structured redacted logging (`/api/_lib/structuredLogger.ts`):** Added JSON structured logger that automatically redacts secrets, `sb_secret_*`, `sb_publishable_*`, JWTs, and email addresses.

### Observability & Operations Center
- **Version & Health Endpoint (`/package.json`, `/src/config/app.ts`, `/api/health.ts`):** Updated version to `1.9.0` RC and added `mapProvider: 'NOT_VERIFIED'` to the minimal public health response.
- **Setup Diagnostics (`/api/admin/setup-diagnostics.ts`):** Updated Gate 17 readiness message to reflect `1.9.0 Release Candidate` held prior to `2.0.0`.
- **System Health Center (`/src/pages/admin/SystemHealthCenterPage.tsx`):** Added the `Map & Geo Layer (OSM)` readiness card, release channel indicator (`RC (1.9.0)`), build mode readout, and recent client error count sourced from `getRecentMonitoringEvents()`.
- **Environment Template (`/.env.example`):** Added server-side `OPERATING_MODE=DEMO` variable documentation.

### Database
- **No new migrations required.** Existing 9 forward-only SQL migrations (`202612230001` through `202612230009`) cover schema, RLS, `allocate_payos_order_code`, `reconcile_payos_webhook_tx`, `expire_holds_worker_tx`, `complete_manual_refund_tx`, `create_booking_hold_v3_tx`, and `setup_verification_runs`.

---

## Verified Local Results

| Check | Result |
| --- | --- |
| Dependency audit (`bun audit`) | **0 vulnerabilities** (323 packages checked) |
| Localization check (`bun run check:i18n`) | **358 keys verified** across `vi`, `en`, `zh`, `ja` |
| Unit & integration tests (`bun run test:run`) | **25/25 files passed, 688/688 tests passed** (includes 6 new V1.9.0 regression tests in `src/tests/v190.rc.test.ts`) |
| Production build (`compile_applet`) | **Passed** |
| Type checking (`lint_applet` / `tsc --noEmit`) | **Passed** |

---

## Known External Blockers (Holding V2.0.0)

These items cannot be executed inside the sandbox environment and remain pending before commercial launch:

- **Git commit & push:** No `.git` directory is present in this workspace.
- **Playwright E2E tests:** No Chromium cache (`NO_CHROMIUM_CACHE`) is installed in the sandbox.
- **Live external services:** Supabase, payOS, Resend, NTrip cross-repo sync, and production Vercel environment credentials are not configured here.
- **Live deployment & smoke verification:** Must be executed after connecting Vercel and external services.
- **VND 10,000 live payment & refund round-trip + backup restore drill:** Requires owner approval and live merchant credentials.
