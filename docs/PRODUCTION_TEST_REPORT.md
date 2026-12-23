# Production Test Report (Release 13)

- **Version Tested:** `1.8.0` (**HOLD** pending live external gates & explicit owner approval)
- **Execution Environment:** Automated local workspace (no live Supabase, payOS, Resend, or Chromium binary)

## Verified Automated Checks (PASS)

| Check | Command / Tool | Result |
| --- | --- | --- |
| i18n parity (`vi`, `en`, `zh`, `ja`) | `bun run check:i18n` | **PASS** — `358` keys verified |
| Full unit & integration test suite | `bun run test:run` | **PASS** — `23/23` files, **`674/674`** tests (`656` R01–R10 + `6` R11 + `6` R12 + `6` R13) |
| Release 13 suite (`src/tests/release13.supabase-keys.test.ts`) | Vitest | **PASS** — `6/6` tests (new publishable/secret key priority, legacy JWT fallback, `apikey`-only opaque key headers, `VITE_SUPABASE_SECRET_KEY` rejection, Bearer key misuse rejection, durable `allocate_payos_order_code` RPC fail-closed check, real `/api/health?probe=1` 12-item checks, manual payOS refund request caps & tenant isolation, migration `0008` & `pg_cron` audit) |
| Release 12 security suite (`src/tests/release12.security.test.ts`) | Vitest | **PASS** — `6/6` tests |
| Release 11 suite (`src/tests/release11.commercial.test.ts`) | Vitest | **PASS** — `6/6` tests |
| TypeScript & production build | `compile_applet` + `lint_applet` | Executed at end of turn |

## External / Deferred Checks (Honest Status)

| Check | Status | Reason |
| --- | --- | --- |
| Live Supabase migrations `0001`–`0008` & dual-tenant RLS | **BLOCKED** | External Supabase credentials not provided |
| Live payOS v2 payment link, VND 10,000 webhook & duplicate test | **BLOCKED** | Live payOS merchant keys not provided |
| Live Resend email delivery (VI/EN/ZH/JA) | **NOT VERIFIED** | Sending domain & `RESEND_API_KEY` not provided |
| Playwright Desktop & Mobile E2E | **BLOCKED** | No Chromium browser binary in sandbox |
| Live Vercel `/api/*`, cron & custom domain HTTPS smoke check | **NOT VERIFIED** | Requires deploy to Vercel with env vars configured |
| Cross-repo NTrip live sync (`/api/ntrip/v1-2`) | **NOT VERIFIED** | Requires live deployed endpoint and NTrip repo check |
| Backup & restore drill | **BLOCKED** | Requires hosted Supabase PostgreSQL instance |
