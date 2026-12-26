# Final Test Report (Ultra Engineering Prompt 01)

- **Version:** `1.8.0` (**HOLD** — awaiting live external acceptance and owner approval)
- **Date:** 2026-12-26

## Executed & Verified Locally

| Check | Command | Result | Evidence |
| --- | --- | --- | --- |
| i18n Parity | `bun run check:i18n` | **PASS** | `358` keys verified across `vi`, `en`, `zh`, `ja` |
| Unit & Integration Tests | `bun run test:run` | **PASS** | **`24/24` test files, `682/682` tests passed** (674 preserved + 8 new Ultra 01 tests; 58.56s) |
| TypeScript Type Check | `tsc --noEmit` (`lint_applet`) | **PASS** | Zero errors |
| Production Build | `npm run build` / `compile_applet` | **PASS** | Built in `2.59s`; zero `__dirname` warning; vendor chunks split (`vendor-charts`, `vendor-maps`, `vendor-zod`, `vendor-router`, `vendor-icons`) |

### Note on Updated Release 13 Test
- `src/tests/release13.supabase-keys.test.ts`: The health-probe test was updated intentionally to match the Ultra 01 security move (`ULTRA01-001`): public `GET /api/health?probe=1` is now asserted to return HTTP `401`, and the full diagnostic probe is verified via `PLATFORM_ADMIN`-authenticated `GET /api/admin/setup-diagnostics` returning all 17 checks and verifying all 9 migration versions (`202612230001`–`202612230009`).

### Ultra 01 New Suite (`src/tests/ultra01.readiness.test.ts` — 8/8 Passed)
1. Version held at `1.8.0` and static audit of forward-only migration `0009` (`setup_verification_runs`, `FORCE ROW LEVEL SECURITY`, `payment_refunds_manual_evidence_check`, `complete_manual_refund_tx`, `create_booking_hold_v3_tx`, zero `DROP TABLE`).
2. Public `/api/health` stays minimal (no `missingEnvVars`/`keySources`) and rejects `?probe=1` with `401`.
3. `/api/admin/setup-diagnostics` enforces `401` unauth / `403` non-admin / `200` `PLATFORM_ADMIN` and catches missing middle migration `202612230005` as `ERROR`.
4. `/api/ntrip/v1-2?action=catalog` enforces `venues.published=eq.true`, `organizations.status=eq.ACTIVE`, pagination, and strips PostgREST metacharacters from `q`.
5. Honest `502 DB_ERROR` returned (never silent empty-200) on `booking-status` and `payment-status` DB failures.
6. Server-authoritative `POST quote` calculation and `POST booking-initiate` atomic RPC delegation (`201`).
7. Manual refund `PATCH` evidence enforcement (`400 REFUND_EVIDENCE_REQUIRED` without valid bank ref; `200 MANUAL_REFUNDED` with ref via `complete_manual_refund_tx`).
8. All 13 email template codes render cleanly across `vi`, `en`, `zh`, `ja`, and shared rate limiter returns `allowed: false` with `retryAfterSec` when threshold is exceeded.

## Mocked vs Live External Status (Honest Separation)
All API/DB tests in Vitest use mocked `fetch` responses for Supabase GoTrue/PostgREST/Storage because no live credentials are provisioned in this sandbox.

| External Gate | Status | Reason |
| --- | --- | --- |
| Playwright E2E (Desktop + Mobile Chromium) | **BLOCKED** | No Chromium binary in sandbox (`NO_CHROMIUM_CACHE`) |
| Git commit/push & GitHub Actions | **BLOCKED** | Workspace has no `.git` directory |
| Live Supabase migrations `0001`–`0009` & dual-tenant RLS | **BLOCKED** | Live Supabase project credentials not provisioned |
| Live Storage bucket upload & anon denial test | **BLOCKED** | Requires hosted Supabase project |
| Live payOS VND 10k booking, webhook & manual refund | **BLOCKED** | Requires live `PAYOS_*` credentials and `APP_URL` |
| Live Resend email delivery (VI/EN/ZH/JA) | **NOT VERIFIED** | Requires verified domain & `RESEND_API_KEY` |
| Vercel deployment, `/api/*` routing & `pg_cron` | **NOT VERIFIED** | Requires live Vercel deployment smoke check |
| Cross-repo NTrip live sync | **NOT VERIFIED** | Separate `NTrip` repo not available in sandbox |
| Supabase backup & restore drill | **BLOCKED** | Requires hosted Supabase database |

## Remaining Build Observation
- Main entry bundle `dist/assets/index-*.js` (`2.30 MB` / `559.5 kB` gzip) still triggers Vite's >500 kB advisory warning; vendor libraries (`recharts`, `leaflet`, `zod`, `react-router`, `lucide-react`) are cleanly split. Further route-level code splitting can be tracked as a post-cutover P3 optimization.
