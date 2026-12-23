# Environment Variables Guide

> **Rule:** Never place private credentials under `VITE_*`. The runtime validator (`src/config/runtimeMode.ts`) actively blocks builds/runtime configs containing `SERVICE_ROLE`, `SIGNING_SECRET`, `PRIVATE_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`, or `GEMINI_API_KEY` under `VITE_*`.

## Public Browser Variables (`VITE_*`)

| Variable | Required In | Purpose |
| --- | --- | --- |
| `VITE_OPERATING_MODE` | All | `DEMO`, `CONNECTED_PILOT`, or `PRODUCTION` |
| `VITE_PUBLIC_APP_URL` | Pilot / Prod | Canonical HTTPS origin for links & redirects |
| `VITE_SUPABASE_URL` | Pilot / Prod | Public Supabase project HTTPS URL |
| `VITE_SUPABASE_ANON_KEY` | Pilot / Prod | Public Supabase anon key (never service role) |
| `VITE_API_BASE_URL` | **Prod (Required)** | Base HTTPS URL for `/api/*` routes |
| `VITE_NTRIP_API_BASE_URL` | Optional | Live NTrip integration endpoint |
| `VITE_OSM_TILE_URL` | Optional | Map tile template |
| `VITE_SENTRY_DSN` | Optional | Public browser Sentry ingest DSN |

## Server-Only Variables (Vercel / Backend / CI Only)

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Server origin reference |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server DB access (never expose to browser) |
| `SUPABASE_DB_URL` | Migration CLI connection string |
| `PAYOS_CLIENT_ID` | payOS merchant client ID |
| `PAYOS_API_KEY` | payOS merchant API key |
| `PAYOS_CHECKSUM_KEY` | payOS HMAC-SHA256 signing & webhook secret |
| `RESEND_API_KEY` | Resend email sending key |
| `EMAIL_FROM` | Verified sender identity |
| `CRON_SECRET` | Bearer secret authorizing `/api/cron/operations` |
| `SENTRY_DSN` | Server-side Sentry DSN |
| `NTRIP_API_SIGNING_SECRET` | HMAC secret for NTrip v1.2 webhooks |
| `GEMINI_API_KEY` | Optional future server-side AI proxy key |
