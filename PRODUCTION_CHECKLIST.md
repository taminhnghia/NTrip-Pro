# Production Readiness Checklist (NTrip Pro V1.9.0 RC -> V2.0.0)

Status: **V1.9.0 Release Candidate** — do **not** activate live payments or promote to `2.0.0` until all external items below have verified evidence and explicit owner approval.

## Code & Automated Local Gates
- [x] Consolidated architecture preserved (no rebuild; DEMO mode intact)
- [x] Reproducible P0/P1 API, SSRF, double-charge, webhook, and map HTML-escaping defects resolved
- [x] Strict `DEMO` / `CONNECTED_PILOT` / `PRODUCTION` separation with zero silent fallback
- [x] Public `/api/health` minimal (`?probe=1` returns `401`); full 17-step probes gated behind `PLATFORM_ADMIN` at `/api/admin/setup-diagnostics`
- [x] Privacy-conscious structured logger (`api/_lib/structuredLogger.ts`) redacts keys, JWTs, secrets, and emails
- [x] `bun audit` clean (`0` vulnerabilities across `323` packages)
- [x] `bun run check:i18n` passed (`358` keys verified across `vi, en, zh, ja`)
- [x] `bun run test:run` passed (`25/25` files, `688/688` tests)
- [x] `tsc --noEmit` (`lint_applet`) and production Vite build passed (`compile_applet`)
- [x] `vercel.json` includes `Strict-Transport-Security`, CSP, `X-Frame-Options`, `X-Content-Type-Options`, and Hobby-compatible cron
- [ ] Playwright E2E Desktop & Mobile Chromium (**BLOCKED** — no Chromium binary in sandbox)
- [ ] Git commit/push & GitHub Actions remote verification (**BLOCKED** — no `.git` directory in sandbox)

## External Live Service Gates (Owner Action Required)
- [ ] Provision isolated production Supabase project & verify `sb_publishable_*` / `sb_secret_*` keys
- [ ] Apply all 9 migrations (`202612230001`–`202612230009`) and confirm 0 tables without RLS
- [ ] Run live 2-tenant RLS isolation test (Tenant B denied on Tenant A rows)
- [ ] Verify Storage buckets (`ntrip-public-media`, `ntrip-private-docs`) and anon denial on private docs
- [ ] Enable `pg_cron` (`supabase/cron/expire_holds_pg_cron.sql`) for 1-minute hold expiration
- [ ] Configure live payOS credentials & register `/api/payments/payos/webhook`
- [ ] Execute VND 10,000 live end-to-end payment → webhook → ledger → voucher → duplicate replay → manual refund with bank reference
- [ ] Verify Resend domain (SPF/DKIM/DMARC) & confirm live email delivery in `vi`, `en`, `zh`, `ja`
- [ ] Configure `CRON_SECRET`, `NTRIP_WEBHOOK_URL`, `NTRIP_API_SIGNING_SECRET` & verify signed outbound outbox dispatch
- [ ] Verify live cross-repo NTrip sync against `/api/ntrip/v1-2`
- [ ] Verify custom HTTPS domain on Vercel + hard-refresh HTTP `200` on `/vi`, `/en`, `/zh`, `/ja`
- [ ] Complete Supabase backup check & disposable-DB restore drill
- [ ] Legal, privacy, refund policy, and tax sign-off
- [ ] Explicit owner sign-off to activate `PRODUCTION` live payments and promote to `V2.0.0`
