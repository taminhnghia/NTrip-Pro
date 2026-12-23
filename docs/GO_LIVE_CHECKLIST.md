# Go-Live Checklist (NTrip Pro 1.8.0 → 2.0.0 Commercial Ready)

Do **not** switch `VITE_OPERATING_MODE=PRODUCTION` or bump version to `2.0.0` until every box is checked with written evidence:

- [ ] Dedicated **production** Supabase project created (isolated from staging/demo and NTrip).
- [ ] Migrations `202612230001` through `202612230006` applied and verified in `public.schema_migrations`.
- [ ] Live RLS audit executed across all 9 roles (anonymous read blocked, cross-tenant write blocked).
- [ ] Storage buckets `ntrip-public-media` and `ntrip-private-docs` tested with MIME/size restrictions and signed URLs.
- [ ] Supabase Auth redirect URLs configured for `/vi`, `/en`, `/zh`, `/ja`.
- [ ] Server-only Vercel env vars configured (`SUPABASE_SERVICE_ROLE_KEY`, `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `SENTRY_DSN`).
- [ ] Verified zero privileged secrets exist under any `VITE_*` variable.
- [ ] payOS webhook URL registered at `https://<your-domain>/api/payments/payos/webhook`; unsigned POST returns `401`.
- [ ] Real **VND 10,000** payOS end-to-end transaction completed, webhook persisted, ledger reconciled, refund tested.
- [ ] Resend sending domain verified (SPF, DKIM, DMARC) and test emails confirmed in VI, EN, ZH, JA.
- [ ] Custom domain HTTPS live on Vercel; `/vi`, `/en`, `/zh`, `/ja` hard refresh returns HTTP `200`.
- [ ] `/api/cron/operations` verified returning `401` without `CRON_SECRET` and running cleanly with Bearer secret.
- [ ] Sentry alerting verified with secret/PII redaction confirmed.
- [ ] Staging database backup & restore drill completed (RTO/RPO recorded).
- [ ] Desktop + Mobile Playwright E2E passing in CI against deployed preview/staging URL.
- [ ] Legal, privacy, terms, refund policy, and tax invoicing reviewed by business owner.
