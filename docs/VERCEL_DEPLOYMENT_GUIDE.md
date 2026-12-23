# Vercel Deployment Guide

## Build & Output Settings

- **Framework Preset:** Vite
- **Install Command:** `bun install`
- **Build Command:** `bun run build`
- **Output Directory:** `dist`
- **Serverless API Directory:** `api/` (automatically routed ahead of `rewrites` in `vercel.json`)

## Routing & Security Headers (`vercel.json`)

- Security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, `Content-Security-Policy`) apply globally to `/(.*)`.
- CSP permits `'self'`, Google Fonts, OpenStreetMap tiles, Supabase HTTPS/WSS, and Sentry ingest (`https://*.ingest.sentry.io`). payOS requests execute **server-side**, so the browser never calls `api-merchant.payos.vn`.
- Four locale SPA rewrites preserve deep links for `/vi/:path*`, `/en/:path*`, `/zh/:path*`, and `/ja/:path*`.

## Scheduled Cron Job

- Configured in `vercel.json`: `/api/cron/operations` at `0 0 * * *` (daily — compatible with Vercel Hobby).
- Upgrade to Vercel Pro to run hourly or every 15 minutes for tighter booking hold expiry sweeps.
- Set `CRON_SECRET` in Vercel env vars; Vercel automatically passes `Authorization: Bearer $CRON_SECRET`.

## Post-Deploy Smoke Checklist

1. `GET /api/health` returns HTTP `200` with honest service statuses (zero secrets).
2. `POST /api/payments/payos/webhook` with an invalid signature returns HTTP `401` (or `503` if unset).
3. `GET /api/cron/operations` without a valid Bearer token returns HTTP `401` (or `503` if unset).
4. Hard-refresh `/vi`, `/en`, `/zh`, `/ja`, and `/vi/universal-cart` → HTTP `200`.
