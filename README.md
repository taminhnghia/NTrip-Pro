# NTrip Pro

Independent multi-industry travel, hospitality, and lifestyle service marketplace with a partner business operating platform.

- **Current Version:** `1.8.0` (**HOLD** — target `2.0.0 Commercial Ready` pending live external acceptance gates and explicit owner approval)
- **Live Preview:** `https://ntrip-pro.vercel.app/`
- **Languages:** Vietnamese (`/vi`), English (`/en`), Chinese (`/zh`), Japanese (`/ja`)
- **Strategy:** Vercel First · Demo First · Mobile First · Production Later

## Operating Modes

Set `VITE_OPERATING_MODE` explicitly (strict validation with **zero silent fallback** to `DEMO` when misconfigured):

| Mode | Storage | Auth | Payments |
| --- | --- | --- | --- |
| `DEMO` (default) | Local IndexedDB | Demo role switcher | Simulated (`real_money_moved=false`) |
| `CONNECTED_PILOT` | Hosted Supabase PostgreSQL | Supabase Auth + RLS | Simulated (`real_money_moved=false`) |
| `PRODUCTION` | Hosted Supabase PostgreSQL | Supabase Auth + RLS | Live server-side payOS API v2 |

## Supabase API Key Support (Release 13)

NTrip Pro prioritizes Supabase's **new opaque API keys** and retains **legacy JWT fallbacks**:

- Public client key: `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_*`) → fallback `VITE_SUPABASE_ANON_KEY`
- Server-only secret key: `SUPABASE_SECRET_KEY` (`sb_secret_*`) → fallback `SUPABASE_SERVICE_ROLE_KEY`

New opaque keys are sent strictly in the `apikey` header and are **never** treated as JWT `Authorization: Bearer` tokens.

## Quick Start (Local Demo)

```bash
bun install
bun run dev
```

## Verification Commands

```bash
bun run check:i18n   # 358 keys verified across vi, en, zh, ja
bun run test:run     # 23 test suites (674 tests)
bun run build        # Vite production bundle
```

## Key Platform Routes

- Public Marketplace: `/:locale`, `/:locale/stays`, `/:locale/tours`, `/:locale/universal-cart`, `/:locale/super-app`
- Partner Operations: `/:locale/app/dashboard`, `/:locale/app/command-center`, `/:locale/app/financial-ops`
- Platform Admin (guarded): `/:locale/admin/system-health`, `/:locale/admin/payments`, `/:locale/admin/setup-wizard` (Setup Wizard V3, 12 real-check items in Vietnamese)

## Serverless API Routes (`api/`)

- `GET /api/health[?probe=1]` — Real readiness checks for all 12 Setup Wizard V3 items (`NOT_CONFIGURED`, `CONFIGURED`, `VERIFIED`, `ERROR`)
- `POST /api/payments/payos/create` — Auth-gated, DB-authoritative server-side payOS v2 payment link creation
- `GET|POST /api/payments/payos/status` — Ownership-enforced lookup and cancellation
- `POST /api/payments/payos/refund` — Manual bank/portal refund request tracker (matching payOS v2 capability)
- `POST /api/payments/payos/webhook` — Constant-time HMAC-SHA256 receiver + atomic SQL reconciliation (`reconcile_payos_webhook_tx`)
- `POST /api/notifications/email` — Auth-gated multilingual Resend email dispatch
- `GET|POST /api/cron/operations` — Lease-locked 7-worker runner (`CRON_SECRET`); see `supabase/cron/expire_holds_pg_cron.sql` for per-minute hold expiry on Vercel Hobby
- `GET /api/ntrip/v1-2` — Shared authoritative NTrip API v1.2 endpoint

## Official Provider Dashboards

- Supabase API Keys: https://supabase.com/dashboard/project/_/settings/api-keys
- Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql/new
- payOS Merchant Portal: https://my.payos.vn/
- Resend Domains: https://resend.com/domains
- Vercel Dashboard: https://vercel.com/dashboard
- Sentry Console: https://sentry.io/

## Documentation Index

- `docs/OWNER_GO_LIVE_SETUP_VI.md` — **Complete Vietnamese Owner Go-Live Guide**
- `docs/FINAL_PRODUCTION_READINESS.md`
- `docs/FINAL_DEFECT_REGISTER.md`
- `docs/PRODUCTION_TEST_REPORT.md`
- `CHANGELOG.md`
