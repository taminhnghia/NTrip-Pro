# Service Configuration Matrix (Ultra Engineering Prompt 01)

Every environment variable required or supported by NTrip Pro, its exposure boundary, mode applicability, and official management dashboard. **Never store server-only variables under the `VITE_` prefix.**

| Variable | Exposure | Modes | Purpose | Official Dashboard |
| --- | --- | --- | --- | --- |
| `VITE_OPERATING_MODE` | Public (`VITE_`) | All | `DEMO`, `CONNECTED_PILOT`, or `PRODUCTION` | Vercel Project Settings |
| `VITE_PUBLIC_APP_URL` | Public (`VITE_`) | All | Canonical HTTPS origin for links & redirects | Vercel Domains |
| `VITE_API_BASE_URL` | Public (`VITE_`) | Required in `PRODUCTION` | Serverless `/api/*` base URL | Vercel Project Settings |
| `VITE_SUPABASE_URL` | Public (`VITE_`) | Pilot, Prod | Supabase project HTTPS URL | https://supabase.com/dashboard |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public (`VITE_`) | Pilot, Prod | Preferred new client key (`sb_publishable_*`) | https://supabase.com/dashboard/project/_/settings/api-keys |
| `VITE_SUPABASE_ANON_KEY` | Public (`VITE_`) | Legacy fallback | Legacy JWT anon key (use only if Publishable unset) | https://supabase.com/dashboard/project/_/settings/api-keys |
| `VITE_NTRIP_API_BASE_URL` | Public (`VITE_`) | Optional | Consumer NTrip integration base URL | NTrip Deployment |
| `VITE_SENTRY_DSN` | Public (`VITE_`) | Optional | Public browser error ingest URL (never auth token) | https://sentry.io/ |
| `APP_URL` | Server-only | Pilot, Prod | Trusted redirect origin allowlist for payOS `returnUrl`/`cancelUrl` & live HTTPS probe | Vercel Project Settings |
| `SUPABASE_SECRET_KEY` | Server-only | Pilot, Prod | Preferred new server key (`sb_secret_*`, sent via `apikey` only) | https://supabase.com/dashboard/project/_/settings/api-keys |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Legacy fallback | Legacy JWT service_role key (fallback only) | https://supabase.com/dashboard/project/_/settings/api-keys |
| `SUPABASE_DB_URL` | Server-only / CI | Migrations | Direct PostgreSQL URI for CLI migrations & backup drills | https://supabase.com/dashboard/project/_/settings/database |
| `PAYOS_CLIENT_ID` | Server-only | Prod (live payOS) | payOS merchant client ID | https://my.payos.vn/ |
| `PAYOS_API_KEY` | Server-only | Prod (live payOS) | payOS merchant API key | https://my.payos.vn/ |
| `PAYOS_CHECKSUM_KEY` | Server-only | Prod (live payOS) | payOS HMAC-SHA256 signing & webhook verification key | https://my.payos.vn/ |
| `RESEND_API_KEY` | Server-only | Pilot, Prod | Resend transactional email API key | https://resend.com/domains |
| `EMAIL_FROM` | Server-only | Pilot, Prod | Verified sender address (`no-reply@<verified-domain>`) | https://resend.com/domains |
| `CRON_SECRET` | Server-only | Pilot, Prod | Bearer secret authenticating `/api/cron/operations` | Vercel Project Settings |
| `NTRIP_WEBHOOK_URL` | Server-only | Optional | Target webhook URL on NTrip consumer platform | NTrip Deployment |
| `NTRIP_API_SIGNING_SECRET` | Server-only | Optional | HMAC signing secret for NTrip cross-repo webhooks | Shared Secret Manager |
| `SENTRY_DSN` | Server-only | Optional | Server error reporting ingest DSN | https://sentry.io/ |

## Key Safety Rules
1. `readRuntimeModeConfig()` rejects any `VITE_` variable containing `SECRET_KEY`, `SERVICE_ROLE`, `PAYOS_`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`, or `GEMINI_API_KEY`.
2. `extractBearerToken()` rejects `sb_publishable_*` and `sb_secret_*` passed as `Authorization: Bearer` tokens.
3. Public `GET /api/health` is intentionally minimal and never returns missing env vars or key sources. Use `PLATFORM_ADMIN`-authenticated `GET /api/admin/setup-diagnostics` instead.
