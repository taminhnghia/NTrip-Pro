# Security Audit Report (NTrip Pro V1.9.0 Release Candidate)

## Scope & Threat Model
- **Untrusted entry points:** Serverless API endpoints (`/api/health`, `/api/admin/setup-diagnostics`, `/api/ntrip/v1-2`, `/api/payments/payos/{create,status,webhook,refund}`, `/api/notifications/email`, `/api/cron/operations`), query filters, webhook payloads, browser map marker titles, and client redirects.
- **Trust boundaries:** Browser SPA (public `VITE_*` vars only) → Vercel serverless API (verified Supabase GoTrue JWT + server-only `process.env` secrets) → Supabase PostgreSQL (RLS + `service_role` RPCs) → payOS / Resend / NTrip outbound HTTPS.
- **Dependency audit:** `bun audit` checked **323 packages — 0 vulnerabilities found**.

## Findings Resolved in V1.9.0 RC

| Severity | Area | File | Finding | Resolution |
| --- | --- | --- | --- | --- |
| P0 | Outbound Webhook Safety & Authenticity | `api/cron/operations.ts` | `process_outbox` fetched `NTRIP_WEBHOOK_URL` without blocking non-HTTPS/private/metadata hosts and omitted HMAC-SHA256 signing headers. | Added strict `isSafePublicWebhookUrl` check (HTTPS only, blocks loopback, private IPv4 ranges, link-local metadata) and `signOutboundWebhook` sending `x-ntrip-signature` + `x-ntrip-timestamp`. |
| P0 | Double-Charge Prevention | `api/payments/payos/create.ts` | Database errors on `paidRes` or `idemRes` fell through with `alreadyPaidMinor = 0`, risking charging a customer twice after a partial/deposit payment. | Failed closed with HTTP `502 DB_ERROR` on either query failure and added `OPERATING_MODE` server env check. |
| P0 | Settled Webhook Amount Integrity | `api/payments/payos/webhook.ts` | Settled (`code === '00'`) non-probe webhooks did not verify positive safe-integer amounts before invoking reconciliation RPC. | Rejected non-positive/non-integer amounts with HTTP `400 INVALID_AMOUNT` and added rate limiting (`429`). |
| P1 | Map Marker Attribute Escaping | `src/components/marketplace/SmartDiscoveryMap.tsx` | `aria-label` escaped only double quotes (`"`), leaving `&`, `<`, `>`, and `'` unescaped in Leaflet marker HTML. | Escaped all 5 HTML special characters (`&`, `<`, `>`, `"`, `'`) before building `divIcon` HTML. |
| P1 | Unlogged Duplicate Email Risk & Filter Encoding | `api/notifications/email.ts` | Non-409 DB failures during `notification_deliveries` insert proceeded to call Resend; `deliveryId` was unencoded in `PATCH` URLs. | Failed closed (`502 DB_ERROR`) on non-409 queue errors, applied `encodeFilterValue(deliveryId)`, and added rate limiting (`429`). |
| P1 | Rate Limiting Coverage | `api/payments/payos/{create,status,webhook,refund}.ts`, `api/notifications/email.ts` | Payment and email endpoints lacked shared sliding-window rate limiting. | Applied `checkEndpointRateLimit` returning HTTP `429` with `Retry-After` on all endpoints. |
| P1 | Cancel DB Sync Honesty | `api/payments/payos/status.ts` | Ignored DB `PATCH` errors after cancelling a payOS link and conflated DB read errors with `404`. | Separated `502 DB_ERROR` from `404 NOT_FOUND` and returned `status: 'RECOVERY_PENDING'` with reconciliation warning if DB update fails. |
| P1 | HTTPS Transport Header & Log Redaction | `vercel.json`, `api/_lib/structuredLogger.ts` | Missing `Strict-Transport-Security` header and reusable server-side log redaction helper. | Added HSTS header (`max-age=31536000; includeSubDomains`) and `structuredLogger.ts` redacting keys, JWTs, secrets, and emails. |

## Existing Safeguards Verified
- **Public Health Minimization:** `GET /api/health` exposes only non-sensitive liveness status and rejects `?probe=1` (`401`). Full diagnostics require verified `PLATFORM_ADMIN` Bearer auth at `/api/admin/setup-diagnostics`.
- **Supabase Key Hygiene:** Opaque `sb_publishable_*`/`sb_secret_*` keys are sent strictly in `apikey` headers, never as Bearer JWTs; `VITE_SUPABASE_SECRET_KEY` is blocked at runtime validation.
- **No Raw HTML / Unsafe Patterns:** Repo scan across `api/` and `src/` found zero `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function`, wildcard CORS (`*`), `window.alert`, or `window.open`.
- **Manual Refund Evidence:** DB CHECK constraint `payment_refunds_manual_evidence_check` and `PATCH /api/payments/payos/refund` block marking refunds completed without a verified bank reference (`>= 4` chars).

## Needs Follow-Up (External Owner Controls)
- Configure production secrets in Vercel Environment Variables and enable Supabase PITR backups.
- Execute live two-tenant RLS isolation tests and Storage private-bucket denial tests on the hosted Supabase project.
- Pair in-memory serverless rate limiters with Vercel WAF / edge rate limits before high-traffic commercial launch.
