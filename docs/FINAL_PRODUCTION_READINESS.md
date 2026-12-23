# Final Production Readiness Assessment (Release 13)

- **Version Status:** **`1.8.0` (HOLD)** — Do NOT promote to `2.0.0 Commercial Ready` until all live external gates pass and the owner gives explicit approval.
- **Last Verified Local Suite:** `23/23` test files, **`674/674`** unit/integration tests, `358` i18n keys across `vi, en, zh, ja`, `compile_applet` and `tsc --noEmit`.

## Gate Status Matrix

| Gate | Status | Evidence / Blocker |
| --- | --- | --- |
| Codebase consolidation (R01–R13) | PASS (Local) | Zero rebuilds; all 668 prior tests preserved + 6 R13 tests added |
| Supabase New API Keys (`sb_publishable_*`, `sb_secret_*`) & legacy fallback | PASS (Local) | Prioritizes new keys, sends opaque keys strictly in `apikey`, never treats them as JWTs, blocks `VITE_SUPABASE_SECRET_KEY` |
| 3-mode runtime separation (`DEMO` / `CONNECTED_PILOT` / `PRODUCTION`) | PASS (Local) | Strict env validator displays missing variable names without exposing values and refuses silent fallback |
| Real server auth, membership, ownership & fail-closed APIs (R12–R13) | PASS (Local) | `api/_lib/serverAuth.ts` verifies Supabase GoTrue JWTs and rejects opaque API keys as Bearer tokens |
| SQL migrations `0001`–`0008` static audit | PASS (Local) | Forward-only, additive, `FORCE ROW LEVEL SECURITY`, `allocate_payos_order_code` RPC, hardened `reconcile_payos_webhook_tx` & `expire_holds_worker_tx` |
| Manual payOS refund workflow (`api/payments/payos/refund.ts`) | PASS (Local) | Matches actual payOS v2 capability (`MANUAL_PENDING_BANK`), capped at paid amount with audit trail |
| Setup Wizard V3 (Vietnamese, 12 real checks) & `pg_cron` alternative | PASS (Local) | `SystemSetupWizardPage.tsx` + `GET /api/health?probe=1` + `supabase/cron/expire_holds_pg_cron.sql` |
| Live Supabase PostgreSQL migrations (`0001`–`0008`) & dual-tenant RLS | **BLOCKED** | External Supabase project credentials not provisioned in sandbox |
| Live Supabase Storage bucket upload/access tests | **BLOCKED** | Requires hosted Supabase project |
| Live payOS merchant transaction test (VND 10,000) & webhook | **BLOCKED** | Requires live `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` and `APP_URL` |
| Live Resend multilingual email delivery (VI/EN/ZH/JA) | **NOT VERIFIED** | Requires verified sending domain and `RESEND_API_KEY` |
| Vercel serverless cron, `/api/*` routing & `pg_cron` activation | **NOT VERIFIED** | Requires live Vercel deployment smoke check |
| Cross-repo NTrip live sync against `/api/ntrip/v1-2` | **NOT VERIFIED** | Requires deployed endpoint and live NTrip integration run |
| Playwright Chromium E2E (Desktop + Mobile) | **BLOCKED** | No Chromium binary in sandbox |
| Custom domain HTTPS + DNS cutover | **BLOCKED** | Owner action required (`docs/OWNER_GO_LIVE_SETUP_VI.md`) |
| Backup & point-in-time restore drill | **BLOCKED** | Requires hosted Supabase database |
| Commercial / Legal / Privacy sign-off | **NOT VERIFIED** | Owner action required |

## Verdict

Codebase is **Release 13 hardened with full new Supabase API key compatibility and ready for owner configuration** (`docs/OWNER_GO_LIVE_SETUP_VI.md`). **HOLD** version at `1.8.0` until every `BLOCKED` and `NOT VERIFIED` row above passes with live evidence and explicit owner approval.
