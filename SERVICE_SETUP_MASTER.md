# NTrip Pro — Service Setup Master Guide (For TIM)

Single one-time setup checklist covering every external service required to move NTrip Pro from **V1.9.2 Commercial Release Candidate** to **V2.0.0 Commercial Ready**.

> Use the built-in admin diagnostics page at **`/admin/setup`** (or `/:locale/admin/setup-wizard`) after signing in as `PLATFORM_ADMIN` to verify live status honestly across all 17 checkpoints without exposing secret values in the browser.

---

## 1. Setup Sequence Overview
| # | Service | Status Today | Time Est. | Primary Action |
| --- | --- | --- | --- | --- |
| 1 | **GitHub Repository & CI** | Pending push | 5 min | Push V1.9.2 RC commit; verify GitHub Actions CI passes lint, unit tests, build, and 86 Playwright E2E scenarios. |
| 2 | **Supabase Project (DB + Auth + Storage)** | Not configured here | 15 min | Create isolated project, grab URL + `sb_publishable_*` + `sb_secret_*` + `SUPABASE_DB_URL`, apply migrations `0001`–`0009`. |
| 3 | **Vercel Hosting & Domain** | Pending live deploy | 10 min | Connect repo, configure all server & public env vars from `ENVIRONMENT_VARIABLES.md`, confirm HTTPS + HSTS + `/admin/setup` rewrite. |
| 4 | **Resend Email** | Not configured here | 10 min | Verify sender domain DNS (**SPF, DKIM, DMARC**), set `RESEND_API_KEY` + `EMAIL_FROM`, send 4-locale test emails. |
| 5 | **payOS Merchant (Sandbox → Live)** | Not configured here | 15 min | Obtain `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`; register webhook `https://<domain>/api/payments/payos/webhook`. |
| 6 | **Background Jobs (Cron + `pg_cron`)** | Code ready | 5 min | Set random `CRON_SECRET` in Vercel; optionally enable `supabase/cron/expire_holds_pg_cron.sql` for 1-minute hold expiry. |
| 7 | **Map Provider (OpenStreetMap)** | Ready (free default) | 2 min | Confirm tiles load on `/vi/map` over HTTPS (no paid API key required). |
| 8 | **Sentry Monitoring (Optional)** | Optional | 5 min | Add `VITE_SENTRY_DSN` / `SENTRY_DSN` for redacted remote error alerts. |
| 9 | **NTrip Consumer Sync (Optional / Later)** | Contract ready | Later | Align `VITE_NTRIP_API_BASE_URL`, `VITE_NTRIP_API_URL`, `NTRIP_WEBHOOK_URL`, and `NTRIP_API_SIGNING_SECRET` with separate NTrip repo. |

---

## 2. Exact Manual Steps Remaining for TIM
1. **Push & Verify CI:** From your local Git checkout, push the V1.9.2 RC changes and confirm GitHub Actions (`NTrip Pro CI`) completes green, including the `86` Playwright scenarios.
2. **Create Staging/Pilot Supabase First:** Do **not** start directly on live production data. Use the `Connected Pilot Integration Tests` workflow (`.github/workflows/connected-pilot-tests.yml`) with `PILOT_SUPABASE_*` secrets to verify all 9 migrations, `UNPROTECTED=0` RLS, and blocked anonymous reads.
3. **Configure Vercel Environment Variables:** Copy names strictly from `ENVIRONMENT_VARIABLES.md`. Never put `SUPABASE_SECRET_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, or `NTRIP_API_SIGNING_SECRET` under a `VITE_` prefix.
4. **Keep Mode in `CONNECTED_PILOT` for Preview Testing:** Verify `/api/health` (`200`, `version: "1.9.2"`), `?probe=1` (`401`), `/vi|/en|/zh|/ja`, and `/admin/setup` (`PLATFORM_ADMIN` access).
5. **Test Real Integrations:**
   - Send test emails via Resend in `vi`, `en`, `zh`, `ja`.
   - Test payOS webhook signature verification (bad signature → `401`, valid replay → `duplicate: true`).
   - Run one **two-tenant RLS isolation test** (Tenant A cannot read/modify Tenant B).
   - Complete one **Supabase backup restore drill** on an isolated temp project.
6. **Owner-Approved Live Payment Test:** Only after all above pass, temporarily enable `PRODUCTION` with live payOS credentials and perform **one VND 10,000 booking → payment → webhook → manual bank refund (`POST` + `PATCH` with `refundReference`)**.
7. **Approve `2.0.0`:** Sign off `PRODUCTION_CHECKLIST.md` to authorize promoting from `1.9.2` RC to `2.0.0` Commercial Ready.
