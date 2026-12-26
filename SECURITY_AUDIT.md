# NTrip Pro — Security Audit Summary (V1.9.2 RC)

Summary of security controls verified directly in source code, configuration, and automated tests.

---

## 1. Verified Protections
| Area | Implementation | Status |
| --- | --- | --- |
| **API Auth & Tenant Isolation** | `api/_lib/serverAuth.ts` verifies real Supabase JWTs via `/auth/v1/user`, enforces role & tenant membership, and rejects opaque `sb_secret_*`/`sb_publishable_*` keys sent as Bearer tokens. | Verified (unit/integration) |
| **New Supabase API Key Boundary** | `api/_lib/supabaseAdmin.ts` prioritizes `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY`, passes opaque keys strictly in the `apikey` header, and blocks privileged keys under `VITE_*`. | Verified |
| **Public Health Hardening** | `/api/health` returns minimal non-sensitive status only, respects server `OPERATING_MODE` override, rate-limits (`120/min`), and rejects `?probe=1` with `401`. Privileged diagnostics require `PLATFORM_ADMIN` at `/api/admin/setup-diagnostics`. | Verified |
| **payOS Payment Integrity** | `create.ts` rejects client-supplied amounts/currencies/orderCodes/tenantIds (Zod `.strict()`), validates redirect origin against `APP_URL`, checks idempotency & paid balance **fail-closed** (`502 DB_ERROR`), uses durable DB sequence RPC for `orderCode`, and separates `PAYOS_TEST` vs `PAYOS_LIVE`. | Verified |
| **payOS Status & Cancel Safety** | `status.ts` verifies booking ownership, fails closed with `502 DB_ERROR` on both `payment_intents` and `booking_groups` DB errors on GET & POST cancel (never masquerading as `404` or `403`), and flags `RECOVERY_PENDING` if DB sync fails after link cancellation. | Verified (fixed in V1.9.2) |
| **payOS Webhook Integrity** | `webhook.ts` verifies HMAC-SHA256 via constant-time comparison, persists durably before reconciliation, deduplicates replays (`409` → `duplicate: true`), rejects non-positive/non-integer settled amounts (`400 INVALID_AMOUNT`), and updates `processing_status` to `INVALID_AMOUNT` for an accurate audit trail. | Verified (fixed in V1.9.2) |
| **Outbound Webhook Protection** | `api/cron/operations.ts` restricts targets to public HTTPS hostnames (blocking localhost, loopback, link-local metadata, and private IPv4 ranges) and signs requests with HMAC-SHA256 (`x-ntrip-signature` + `x-ntrip-timestamp`). | Verified |
| **Email Simulation & Fail-Closed Logging** | `api/notifications/email.ts` checks auth/tenant roles first, enforces `502 DB_ERROR` when queue insert fails before calling Resend, simulates safely ONLY in `DEMO` mode when Resend is unconfigured (`simulated: true`), and fails closed `503 NOT_CONFIGURED` in `CONNECTED_PILOT` / `PRODUCTION`. | Verified (fixed in V1.9.2) |
| **HTML Escaping & Unsafe Pattern Scan** | `SmartDiscoveryMap.tsx` escapes `&`, `<`, `>`, `"`, `'` on dynamic Leaflet marker `aria-label` attributes. Repo scan across `src/` & `api/` found zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `javascript:`, wildcard CORS, `window.open`, or `window.alert`. | Verified |
| **Transport & Browser Security Headers** | `vercel.json` sets `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: SAMEORIGIN`, and `Content-Security-Policy`. | Verified |
| **Rate Limiting & Redacted Logging** | Sliding-window rate limiting active on health, setup diagnostics, payOS create/status/webhook/refund, and email routes. `api/_lib/structuredLogger.ts` redacts secrets, opaque Supabase keys, JWTs, and email addresses. | Verified |
| **Dependency Health** | `bun audit v1.4.5`: **0 vulnerabilities found (323 packages checked)**. | Verified |

---

## 2. Residual External Checks (Required Before V2.0.0)
- Live Supabase two-tenant RLS test (`Tenant A` vs `Tenant B`) and anonymous read denial check.
- Live payOS webhook probe & VND 10,000 payment/manual refund round-trip.
- Live Resend SPF/DKIM/DMARC verification.
- Live Vercel HTTPS header inspection and browser E2E verification (`86` Playwright scenarios).
