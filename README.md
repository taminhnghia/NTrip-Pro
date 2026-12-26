# NTrip Pro — V1.9.2 Commercial Release Candidate

**Version:** `1.9.2` (Commercial Release Candidate — held before `2.0.0` commercial activation)  
**Methodology:** `Code First – Services Last – One-Time Setup – Go Live.`  
**Supported Languages:** Vietnamese (`vi`), English (`en`), Simplified Chinese (`zh`), Japanese (`ja`)  
**Default Mode:** `DEMO` (local IndexedDB storage, simulated payments, safe simulated emails, zero external secrets required)

---

## Core Modules
- **Public Travel Marketplace:** Multi-industry discovery (stays, tours, vehicles, transfers, restaurants, coffee, spa, workshops, sports, shops), interactive Leaflet + OpenStreetMap discovery map, Storefront 360, Universal Cart, and Customer Super App.
- **Partner Management Platform (`/:locale/app/*`):** Reservations, Front Desk, Room Board, Properties, Fleet & Vehicle Rentals, Kitchen Display, Service Catalog, Multi-Service Ops 360, Operations Command Center, Financial Operations Center, Partner Network & Settlements, Guest CRM, and Staff Schedule.
- **Platform Administration (`/:locale/admin/*` & `/admin/setup`):** Config Center, Distribution Center, Payment Admin Center, System Health Center, and the 17-step System Setup Wizard V4 backed by `PLATFORM_ADMIN`-gated `/api/admin/setup-diagnostics`.
- **Dual Backend Architecture:** Local `DEMO` IndexedDB repository OR hosted Supabase PostgreSQL (`CONNECTED_PILOT` / `PRODUCTION`) with 9 forward-only SQL migrations (`202612230001`–`202612230009`), row-level security, and authoritative payOS API v2 serverless endpoints.

---

## Quick Start (Local Demo)
```bash
bun install --frozen-lockfile
bun run dev
```

## Verification Commands
```bash
bun audit
bun run check:i18n
bun run check:config
bun run lint
bun run test:run
bun run build
bun run test:e2e   # Requires Chromium installed (runs in GitHub Actions CI)
```

---

## One-Time Setup & Commercial Readiness Documentation
- `GO_LIVE_CHECKLIST.md` — Concise PASS/PENDING/BLOCKED checklist & remaining missing configs.
- `.env.vercel.template` — Bulk-import template for Vercel Environment Variables (no secrets).
- `SERVICE_SETUP_MASTER.md` — Consolidated one-time setup guide for TIM across all external services.
- `ENVIRONMENT_VARIABLES.md` & `.env.example` — Master source-verified env var inventory.
- `PRODUCTION_SETUP.md` — Infrastructure provisioning and non-destructive migration plan.
- `GO_LIVE_RUNBOOK.md` — Ordered launch sequence including VND 10,000 live payment & refund test.
- `PRODUCTION_CHECKLIST.md` — Mandatory release gates (GATE A – GATE H).
- `ROLLBACK_PLAN.md` — Instant Vercel rollback, payment circuit breaker, and forward-only DB rules.
- `SECURITY_AUDIT.md` — Security controls, headers, webhook checks, and logging safeguards.
- `TEST_REPORT.md` — Exact verified test counts and external blockers.
- `NTRIP_INTEGRATION_CONTRACT.md` — Separate-app API v1.2 interoperability contract with NTrip.
- `RELEASE_NOTES_V1.9.2.md` — Changes from `1.9.0` to `1.9.2` RC.

---

## Important Safety Guard
Live payments, real customer emails, production database resets, and promotion to `2.0.0` are **disabled by default** and require explicit owner approval after passing all mandatory gates in `PRODUCTION_CHECKLIST.md`.
