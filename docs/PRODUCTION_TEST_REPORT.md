# Production Test Report (Mega Release 11)

- **Version Tested:** `1.8.0` (**HOLD** pending external gates)
- **Execution Environment:** Automated local workspace (no live Supabase, payOS, Resend, or Chromium binary)

## Verified Automated Checks (PASS)

| Check | Command / Tool | Result |
| --- | --- | --- |
| i18n parity (`vi`, `en`, `zh`, `ja`) | `bun run check:i18n` | **PASS** — `358` keys verified |
| Full unit & integration test suite | `bun run test:run` | **PASS** — `22/22` files, **`668/668`** tests (`656` R01–R10 + `6` R11 + `6` R12) |
| Release 11 suite (`src/tests/release11.commercial.test.ts`) | Vitest | **PASS** — `6/6` tests (aligned with R12 strict fail-closed `503` when DB/auth env is absent) |
| Release 12 security suite (`src/tests/release12.security.test.ts`) | Vitest | **PASS** — `6/6` tests (fabricated/expired/suspended JWT rejection, client amount tampering rejection, missing `APP_URL` fail-closed, cross-tenant payment/cancel denial, non-cancellable `PAID` state, DB-down `500`/`503`, duplicate suppression, probe safety, all 7 real background workers, email cross-tenant denial, NTrip v1.2 auth check, migration `0007` audit) |
| TypeScript & production build | `compile_applet` + `lint_applet` | Executed at end of turn |

## External / Deferred Checks (Honest Status)

| Check | Status | Reason |
| --- | --- | --- |
| Live Supabase migrations `0001`–`0006` & RLS tests | **BLOCKED** | External Supabase credentials not provided |
| Live payOS v2 payment link & VND 10,000 webhook test | **BLOCKED** | Live payOS merchant keys not provided |
| Live Resend email delivery (VI/EN/ZH/JA) | **NOT VERIFIED** | Sending domain & `RESEND_API_KEY` not provided |
| Playwright Desktop & Mobile E2E | **BLOCKED** | No Chromium browser binary in sandbox |
| Live Vercel `/api/*` & custom domain smoke check | **NOT VERIFIED** | Requires deploy to Vercel with env vars configured |
| Backup & restore drill | **BLOCKED** | Requires hosted Supabase PostgreSQL instance |
