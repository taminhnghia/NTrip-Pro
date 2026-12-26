# Environment Variables Reference (NTrip Pro V1.9.0 RC)

> Never commit real credentials or place server-only variables under the `VITE_` prefix. All browser-exposed variables are explicitly marked **Public**.

| Exact Variable Name | Purpose | Provider | Classification | Required Environment | Where to Obtain | Where to Configure | How to Verify |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `VITE_APP_MODE` | Legacy mode flag (`DEMO`, `STAGING`, `PRODUCTION`) | App | Public | All | Internal config | `.env.local` / Vercel | Confirm `SystemHealthCenterPage` mode badge |
| `VITE_OPERATING_MODE` | Primary runtime mode (`DEMO`, `CONNECTED_PILOT`, `PRODUCTION`) | App | Public | All | Internal config | `.env.local` / Vercel | `GET /api/health` returns matching `mode` |
| `OPERATING_MODE` | Optional server-side runtime mode override (prioritized over `VITE_OPERATING_MODE` in payment APIs) | App | Server-only | Pilot / Prod | Internal config | Vercel Project Env | `GET /api/admin/setup-diagnostics` step 1 |
| `VITE_PUBLIC_APP_URL` | Canonical HTTPS app origin for links & redirects | App | Public | Pilot / Prod | Vercel Domains | Vercel Project Env | Hard-refresh `/vi`, `/en`, `/zh`, `/ja` |
| `VITE_API_BASE_URL` | Base URL for serverless `/api/*` requests | App | Public | Required in `PRODUCTION` | Vercel Domains | Vercel Project Env | `readRuntimeModeConfig()` passes without error |
| `VITE_SUPABASE_URL` | Hosted Supabase HTTPS project URL | Supabase | Public | Pilot / Prod | https://supabase.com/dashboard | `.env.local` / Vercel | `setup-diagnostics` step 2 `VERIFIED` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Preferred new client API key (`sb_publishable_*`) | Supabase | Public | Pilot / Prod | https://supabase.com/dashboard/project/_/settings/api-keys | `.env.local` / Vercel | `setup-diagnostics` step 3 `VERIFIED` |
| `VITE_SUPABASE_ANON_KEY` | Legacy JWT anon key fallback (leave blank if using publishable key) | Supabase | Public | Legacy fallback | Supabase API Keys | `.env.local` / Vercel | Warning clears once migrated to publishable key |
| `VITE_NTRIP_API_BASE_URL` | Consumer NTrip marketplace integration URL | NTrip | Public | Optional | NTrip deployment | Vercel Project Env | `setup-diagnostics` step 14 |
| `VITE_NTRIP_API_URL` | Legacy alias for NTrip API URL | NTrip | Public | Optional | NTrip deployment | Vercel Project Env | `APP_CONFIG.productionStatus.ntripApiConfigured` |
| `VITE_OSM_TILE_URL` | OpenStreetMap tile URL template (no API key needed) | OSM | Public | Optional | Default `tile.openstreetmap.org` | Vercel Project Env | Map tiles render with OSM attribution |
| `VITE_SENTRY_DSN` | Public browser error-ingest DSN (not auth token) | Sentry | Public | Optional | https://sentry.io/ | Vercel Project Env | `SystemHealthCenterPage` Sentry row |
| `VITE_GEMINI_PROXY_URL` | Optional future server-side AI proxy endpoint | Internal | Public | Optional (disabled in DEMO) | Internal proxy | Vercel Project Env | Remains disabled unless configured |
| `APP_URL` | Trusted redirect origin allowlist for payOS `returnUrl`/`cancelUrl` & HTTPS probe | App | Secret / Server-only | Pilot / Prod | Vercel Domains | Vercel Project Env | `setup-diagnostics` step 15 `VERIFIED` |
| `SUPABASE_SECRET_KEY` | Preferred new privileged server key (`sb_secret_*`, sent via `apikey` only) | Supabase | Secret / Server-only | Pilot / Prod | https://supabase.com/dashboard/project/_/settings/api-keys | Vercel Project Env | `setup-diagnostics` step 4 `VERIFIED` |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy JWT service-role fallback (leave blank if using secret key) | Supabase | Secret / Server-only | Legacy fallback | Supabase API Keys | Vercel Project Env | Used only if `SUPABASE_SECRET_KEY` unset |
| `SUPABASE_DB_URL` | Direct PostgreSQL URI for CLI migrations & backup drills | Supabase | Secret / Server-only | Migrations / CI | Supabase Database Settings | CI secrets / local CLI | `psql "$SUPABASE_DB_URL" -c "SELECT 1"` |
| `PAYOS_CLIENT_ID` | payOS merchant client ID | payOS | Secret / Server-only | Production live payments | https://my.payos.vn/ | Vercel Project Env | `setup-diagnostics` step 9 + VND 10k test |
| `PAYOS_API_KEY` | payOS merchant API key | payOS | Secret / Server-only | Production live payments | https://my.payos.vn/ | Vercel Project Env | `setup-diagnostics` step 9 + VND 10k test |
| `PAYOS_CHECKSUM_KEY` | payOS HMAC-SHA256 signing & webhook verification secret | payOS | Secret / Server-only | Production live payments | https://my.payos.vn/ | Vercel Project Env | Signed webhook probe returns HTTP `200` |
| `RESEND_API_KEY` | Resend transactional email API key | Resend | Secret / Server-only | Pilot / Prod | https://resend.com/api-keys | Vercel Project Env | Send test email across `vi/en/zh/ja` |
| `EMAIL_FROM` | Verified sender address (`no-reply@<domain>`) | Resend | Server-only | Pilot / Prod | https://resend.com/domains | Vercel Project Env | SPF/DKIM verified in Resend dashboard |
| `CRON_SECRET` | Constant-time Bearer secret guarding `/api/cron/operations` | App | Secret / Server-only | Pilot / Prod | Generate 32+ random bytes | Vercel Project Env | `GET /api/cron/operations` without secret returns `401` |
| `SENTRY_DSN` | Server-side error reporting ingest DSN | Sentry | Secret / Server-only | Optional | https://sentry.io/ | Vercel Project Env | Test error appears redacted in Sentry |
| `NTRIP_WEBHOOK_URL` | Public HTTPS target URL for signed NTrip outbox webhooks | NTrip | Server-only | Optional | NTrip deployment | Vercel Project Env | SSRF guard rejects non-HTTPS/private IPs |
| `NTRIP_API_SIGNING_SECRET` | HMAC-SHA256 signing secret for outbound NTrip webhooks | NTrip | Secret / Server-only | Optional | Shared secret manager | Vercel Project Env | Consumer verifies `x-ntrip-signature` + timestamp |
| `GEMINI_API_KEY` | Optional future server-side AI proxy key (unused by default) | Google AI | Secret / Server-only | Optional | AI Console | Server env only | Never exposed to browser bundle |
