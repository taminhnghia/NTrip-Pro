# NTrip Pro

Independent multi-industry travel, hospitality, and lifestyle service marketplace with a partner business operating platform.

- **Current Version:** `1.8.0` (HOLD — target `2.0.0 Commercial Ready` pending external acceptance gates)
- **Live Preview:** `https://ntrip-pro.vercel.app/`
- **Languages:** Vietnamese (`/vi`), English (`/en`), Chinese (`/zh`), Japanese (`/ja`)
- **Strategy:** Vercel First · Demo First · Mobile First · Production Later

## Operating Modes

Set `VITE_OPERATING_MODE` explicitly (no silent fallback to `DEMO` when misconfigured):

| Mode | Storage | Auth | Payments |
| --- | --- | --- | --- |
| `DEMO` (default) | Local IndexedDB | Demo role switcher | Simulated (`real_money_moved=false`) |
| `CONNECTED_PILOT` | Hosted Supabase PostgreSQL | Supabase Auth + RLS | Simulated (`real_money_moved=false`) |
| `PRODUCTION` | Hosted Supabase PostgreSQL | Supabase Auth + RLS | Live server-side payOS API v2 |

## Quick Start (Local Demo)

```bash
bun install
bun run dev
```

## Verification Commands

```bash
bun run check:i18n   # 358 keys verified across vi, en, zh, ja
bun run test:run     # 21 test suites (661 tests)
bun run build        # Vite production bundle
```

## Key Platform Routes

- Public Marketplace: `/:locale`, `/:locale/stays`, `/:locale/tours`, `/:locale/universal-cart`, `/:locale/super-app`
- Partner Operations: `/:locale/app/dashboard`, `/:locale/app/command-center`, `/:locale/app/financial-ops`
- Platform Admin (guarded): `/:locale/admin/system-health`, `/:locale/admin/payments`, `/:locale/admin/setup-wizard`

## Serverless API Routes (`api/`)

- `GET /api/health` — Honest subsystem readiness probe (`CONNECTED`, `DEGRADED`, `DISCONNECTED`, `NOT_CONFIGURED`, `BLOCKED`, `NOT_VERIFIED`)
- `POST /api/payments/payos/create` — Server-side payOS v2 payment link creation
- `POST /api/payments/payos/webhook` — Constant-time HMAC-SHA256 payOS webhook receiver
- `POST /api/notifications/email` — Multilingual Resend email dispatch
- `GET|POST /api/cron/operations` — Authorized maintenance cron (`CRON_SECRET`)

## Documentation Index

See `docs/` for the full Release 11 operational package:
- `docs/FINAL_PRODUCTION_READINESS.md`
- `docs/FINAL_DEFECT_REGISTER.md`
- `docs/SUPABASE_SETUP_GUIDE.md`
- `docs/PAYOS_INTEGRATION_GUIDE.md`
- `docs/PAYMENT_OPERATIONS_GUIDE.md`
- `docs/VERCEL_DEPLOYMENT_GUIDE.md`
- `docs/DOMAIN_DNS_SETUP_GUIDE.md`
- `docs/STORAGE_SETUP_GUIDE.md`
- `docs/EMAIL_SETUP_GUIDE.md`
- `docs/NTRIP_INTEGRATION_GUIDE.md`
- `docs/ENVIRONMENT_VARIABLES_GUIDE.md`
- `docs/BACKUP_RESTORE_GUIDE.md`
- `docs/SECURITY_AND_RLS_MATRIX.md`
- `docs/PRODUCTION_TEST_REPORT.md`
- `docs/GO_LIVE_CHECKLIST.md`
- `docs/ADMIN_USER_GUIDE.md`
- `docs/PARTNER_USER_GUIDE.md`
- `CHANGELOG.md`
