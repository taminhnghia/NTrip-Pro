# Vercel Deployment Guide (Mega Release 09)

## Deployment Modes
| Environment | `VITE_OPERATING_MODE` | Required Extra Env Vars | Behavior |
| :--- | :--- | :--- | :--- |
| Public Demo (`ntrip-pro.vercel.app`) | `DEMO` | None | Local IndexedDB demo, simulated payments, zero secrets needed |
| Isolated Pilot Preview | `CONNECTED_PILOT` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Hosted Supabase Postgres + Auth; fails visibly if misconfigured |

## Vercel Project Settings
- **Framework Preset**: Vite
- **Install Command**: `bun install --frozen-lockfile`
- **Build Command**: `bun run build`
- **Output Directory**: `dist`

## Localization Rewrites & Security Headers (`vercel.json`)
`vercel.json` preserves SPA fallback rewrites for all four supported locales:
- `/vi/:path*` → `/index.html`
- `/en/:path*` → `/index.html`
- `/zh/:path*` → `/index.html`
- `/ja/:path*` → `/index.html`

And applies baseline HTTP security headers to `/(.*)`:
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), payment=(), geolocation=(self)`
- `X-Frame-Options: SAMEORIGIN`
- `Content-Security-Policy` allowing `'self'`, Google Fonts, OpenStreetMap tiles, and `https://*.supabase.co` / `wss://*.supabase.co` connections.

## Post-Deploy Smoke Check Checklist
1. Load `/vi`, `/en`, `/zh`, `/ja` directly (hard refresh) and confirm HTTP 200 with zero console CSP violations.
2. Verify Smart Discovery Map tiles load (with OpenStreetMap attribution) and Haversine straight-line disclaimer is visible.
3. Verify `/:locale/admin/system-health` displays `v1.8.0`, expected mode, and zero leaked secrets.
4. Confirm response headers include `Content-Security-Policy` and `X-Content-Type-Options: nosniff`.
5. Run `.github/workflows/connected-pilot-tests.yml` manually only after setting `PILOT_SUPABASE_*` secrets on an isolated test project.
6. Verify `/:locale/app/financial-ops` shows simulated safety banner (`real_money_moved = false`) and downloads formula-safe CSV cleanly.

