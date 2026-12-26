# Commercial Acceptance Checklist (v1.8.0 HOLD -> v2.0.0)

Version **remains HOLD at `1.8.0`** until every item below has recorded live evidence and explicit owner sign-off.

## Code & Local Quality Gates
- [x] Consolidated architecture preserved (no rebuild from scratch; DEMO mode intact)
- [x] Supabase new API keys (`VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`) prioritized with legacy fallback
- [x] Public `/api/health` minimized; privileged probes moved to `PLATFORM_ADMIN`-only `/api/admin/setup-diagnostics`
- [x] `/api/ntrip/v1-2` hardened (published-only catalog, safe search, pagination, atomic hold RPC, honest `502`/`503`)
- [x] Manual refund evidence enforcement (`MANUAL_PENDING_BANK` -> `PATCH` with bank `refundReference` >= 4 chars)
- [x] Multilingual email templates across all 13 codes & 4 locales (`vi`, `en`, `zh`, `ja`)
- [x] Vite config migrated from `__dirname` to `import.meta.dirname` with manual vendor chunking
- [x] Setup Wizard V4 (17 steps, 7 honest statuses, complete 9-migration check)
- [ ] Local CI / Playwright E2E Desktop & Mobile pass (**BLOCKED** in sandbox — no Chromium binary)
- [ ] Git commit/push & GitHub Actions verification (**BLOCKED** in sandbox — no `.git` directory)

## Live External Service Gates (Owner Action Required)
- [ ] Provision isolated production Supabase project & configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- [ ] Run and verify all 9 migrations (`202612230001`–`202612230009`) + confirm 0 tables without RLS
- [ ] Run live 2-tenant RLS isolation test (Tenant B cannot read/write Tenant A rows)
- [ ] Verify Storage buckets (`ntrip-public-media`, `ntrip-private-docs`) and anon denial on private docs
- [ ] Enable `pg_cron` and activate `supabase/cron/expire_holds_pg_cron.sql`
- [ ] Configure live payOS credentials & register `/api/payments/payos/webhook`
- [ ] Execute VND 10,000 live test booking -> webhook -> ledger -> voucher -> duplicate webhook replay -> manual refund with bank ref
- [ ] Verify Resend domain (SPF/DKIM/DMARC) & confirm live email delivery in `vi`, `en`, `zh`, `ja`
- [ ] Configure `CRON_SECRET` & verify `/api/cron/operations` executes all 7 lease-locked workers
- [ ] Verify live cross-repo NTrip sync against `/api/ntrip/v1-2`
- [ ] Attach custom HTTPS domain on Vercel & confirm hard-refresh HTTP 200 on `/vi`, `/en`, `/zh`, `/ja`
- [ ] Complete automated backup check & disposable-DB restore drill (record date & evidence)
- [ ] Legal, privacy policy, refund policy, and tax/invoicing sign-off
- [ ] **Owner Sign-Off:** Approve promotion from `1.8.0` to `2.0.0 Commercial Ready`
