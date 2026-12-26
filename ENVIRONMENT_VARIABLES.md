# NTrip Pro — Environment Variable Master Inventory (V1.9.2 RC)

Generated directly from source code inspection across `api/` and `src/` (excluding tests). Never commit real secret values to Git or store private keys under `VITE_*`.

## 1. Master Inventory

| Exact Variable Name | Provider / Owner | Purpose | Required | Visibility | Scope | Where to Obtain | Where to Configure | Verification Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `OPERATING_MODE` | NTrip Pro | Authoritative server runtime mode (`DEMO`, `CONNECTED_PILOT`, `PRODUCTION`) read by `/api/health`, `/api/payments/*`, `/api/notifications/email`, `/api/admin/setup-diagnostics` | Recommended (defaults `DEMO`) | Server-only | Preview / Prod | Internal policy | Vercel Env Vars | `GET /api/health` returns matching `mode` |
| `VITE_OPERATING_MODE` | NTrip Pro | Browser runtime mode (`DEMO`, `CONNECTED_PILOT`, `PRODUCTION`) read by `src/config/runtimeMode.ts` | Required for Pilot/Prod | Public | Demo / Preview / Prod | Internal policy | Vercel Env Vars | Check System Health Center `mode` |
| `VITE_APP_MODE` | NTrip Pro | Legacy compatibility mode read by `src/config/app.ts` (`DEMO`, `STAGING`, `PRODUCTION`) | Optional (legacy) | Public | Demo / Preview / Prod | Internal policy | Vercel Env Vars | Keep aligned with `VITE_OPERATING_MODE` |
| `APP_URL` | NTrip Pro / Vercel | Strict HTTPS origin enforced for payOS `returnUrl`/`cancelUrl` and diagnostics probe | Required for Pilot/Prod | Server-only | Preview / Prod | Vercel Domain | Vercel Env Vars | `payos/create` rejects mismatched origins |
| `VITE_PUBLIC_APP_URL` | NTrip Pro / Vercel | Public HTTPS origin fallback for `APP_URL` and auth redirect configuration | Required for Pilot/Prod | Public | Preview / Prod | Vercel Domain | Vercel Env Vars | Check Step 6 & 15 in `/admin/setup` |
| `VITE_API_BASE_URL` | NTrip Pro | Optional separate API origin if serverless functions are hosted on another HTTPS domain | Required for `PRODUCTION` in `runtimeMode.ts` | Public | Preview / Prod | Vercel Domain | Vercel Env Vars | `/api/health` fetch resolves HTTP 200 |
| `VITE_SUPABASE_URL` | Supabase | Project HTTPS URL (client + server) | Required for Pilot/Prod | Public | Preview / Prod | Supabase Dashboard → Settings → API | Vercel Env Vars | Step 2 in `/admin/setup` returns `VERIFIED` |
| `SUPABASE_URL` | Supabase | Server-only alias fallback for `VITE_SUPABASE_URL` | Optional (alias) | Server-only | Preview / Prod | Supabase Dashboard → Settings → API | Vercel Env Vars | `/api/health` shows `database: NOT_VERIFIED` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase | Preferred public key (`sb_publishable_*`), passed only via `apikey` header | Required for Pilot/Prod | Public | Preview / Prod | Supabase Dashboard → API Keys | Vercel Env Vars | Step 3 in `/admin/setup` shows `PUBLISHABLE` |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase | Server-only alias for publishable key | Optional (alias) | Server-only | Preview / Prod | Supabase Dashboard → API Keys | Vercel Env Vars | Used by `api/_lib/supabaseAdmin.ts` |
| `VITE_SUPABASE_ANON_KEY` | Supabase | Legacy JWT anon fallback (`eyJ...`) | Optional (legacy fallback) | Public | Preview / Prod | Supabase Dashboard → Legacy API Keys | Vercel Env Vars | Migrate to `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `SUPABASE_ANON_KEY` | Supabase | Server-only legacy anon fallback | Optional (legacy fallback) | Server-only | Preview / Prod | Supabase Dashboard → Legacy API Keys | Vercel Env Vars | Read by `supabaseAdmin.ts` if publishable unset |
| `SUPABASE_SECRET_KEY` | Supabase | Preferred privileged server key (`sb_secret_*`) — never `Bearer`, never `VITE_` | Required for Pilot/Prod | **Secret** | Preview / Prod | Supabase Dashboard → API Keys | Vercel Env Vars (Encrypted) | Step 4 in `/admin/setup` shows `SECRET` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Legacy privileged server JWT fallback (`service_role`) — never `VITE_` | Optional (legacy fallback) | **Secret** | Preview / Prod | Supabase Dashboard → Legacy API Keys | Vercel Env Vars (Encrypted) | Migrate to `SUPABASE_SECRET_KEY` |
| `SUPABASE_DB_URL` | Supabase | Direct PostgreSQL URI for applying migrations & CI pilot verification | Required for migrations/CI | **Secret** | CI / Migration CLI | Supabase Dashboard → Database | GitHub Secrets (`PILOT_SUPABASE_DB_URL`) / CLI | `psql` verifies 9 migrations + RLS |
| `PAYOS_CLIENT_ID` | payOS | Merchant API v2 client ID | Required for Pilot/Prod payments | **Secret** | Preview (sandbox) / Prod | `my.payos.vn` | Vercel Env Vars (Encrypted) | Step 9 in `/admin/setup` shows `CONFIGURED` |
| `PAYOS_API_KEY` | payOS | Merchant API v2 API key | Required for Pilot/Prod payments | **Secret** | Preview (sandbox) / Prod | `my.payos.vn` | Vercel Env Vars (Encrypted) | Create low-value test link |
| `PAYOS_CHECKSUM_KEY` | payOS | HMAC-SHA256 checksum key for signing requests & verifying webhooks | Required for Pilot/Prod payments | **Secret** | Preview (sandbox) / Prod | `my.payos.vn` | Vercel Env Vars (Encrypted) | Bad signature returns `401` on webhook |
| `RESEND_API_KEY` | Resend | Transactional email API key (VI/EN/ZH/JA); simulated in `DEMO` when unset | Required for live email | **Secret** | Preview / Prod | `resend.com/api-keys` | Vercel Env Vars (Encrypted) | Send test email in 4 locales |
| `EMAIL_FROM` | Resend | Verified sender email address (SPF/DKIM/DMARC domain) | Required for live email | Server-only | Preview / Prod | `resend.com/domains` | Vercel Env Vars | Confirm email arrives without spam flag |
| `CRON_SECRET` | NTrip Pro | Bearer token guarding `/api/cron/operations` (constant-time compare) | Required for cron jobs | **Secret** | Preview / Prod | Generated 32+ byte random string | Vercel Env Vars (Encrypted) | Missing/wrong token returns `401` |
| `VITE_NTRIP_API_BASE_URL` | NTrip | Preferred NTrip consumer API base URL (`runtimeMode.ts`, `setup-diagnostics.ts`) | Optional (integration) | Public | Preview / Prod | NTrip deployment URL | Vercel Env Vars | Step 14 in `/admin/setup` |
| `VITE_NTRIP_API_URL` | NTrip | Legacy alias checked by `src/config/app.ts` `productionStatus` | Optional (legacy alias) | Public | Preview / Prod | NTrip deployment URL | Vercel Env Vars | Keep aligned with `VITE_NTRIP_API_BASE_URL` |
| `NTRIP_WEBHOOK_URL` | NTrip | Outbound HTTPS partner webhook endpoint (private/local hosts blocked) | Optional (integration) | Server-only | Preview / Prod | NTrip receiver endpoint | Vercel Env Vars | Cron outbox dispatches signed HTTPS POST |
| `NTRIP_API_SIGNING_SECRET` | NTrip | Shared HMAC-SHA256 secret signing outbound webhooks & verifying `/api/ntrip/v1-2` | Optional (integration) | **Secret** | Preview / Prod | Shared secret vault | Vercel Env Vars (Encrypted) | Verify `x-ntrip-signature` + `x-ntrip-timestamp` |
| `VITE_SENTRY_DSN` | Sentry | Browser error monitoring DSN (secret-redacted before send) | Optional | Public | Preview / Prod | `sentry.io` | Vercel Env Vars | Check System Health Center monitoring card |
| `SENTRY_DSN` | Sentry | Server-side error monitoring DSN | Optional | Server-only | Preview / Prod | `sentry.io` | Vercel Env Vars | `/api/health` shows `errorMonitoring: NOT_VERIFIED` |
| `VITE_GEMINI_PROXY_URL` | Internal | Optional future AI proxy URL (external AI disabled by default in V1.9.2) | Optional (disabled) | Public | Future | N/A | Leave empty in V1.9.2 | `externalAiEnabled` remains `false` |

## 2. Compatibility & Conflict Notes (Preserved Intentionally)
- `VITE_APP_MODE` (`src/config/app.ts`) vs `VITE_OPERATING_MODE` / `OPERATING_MODE` (`src/config/runtimeMode.ts` and `api/*`): keep `OPERATING_MODE` and `VITE_OPERATING_MODE` aligned; both remain supported so existing builds/tests do not break.
- `VITE_NTRIP_API_URL` (`src/config/app.ts`) vs `VITE_NTRIP_API_BASE_URL` (`src/config/runtimeMode.ts` & `api/admin/setup-diagnostics.ts`): keep both aligned if enabling NTrip cross-repo sync.
- `runtimeMode.ts` blocks any `VITE_*` key containing `SERVICE_ROLE`, `SECRET_KEY`, `SUPABASE_SECRET`, `SIGNING_SECRET`, `PRIVATE_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`, or `GEMINI_API_KEY`.
- `api/_lib/supabaseAdmin.ts` never sends `sb_secret_*` or `sb_publishable_*` as `Authorization: Bearer` tokens; new opaque keys are sent strictly in the `apikey` header.
