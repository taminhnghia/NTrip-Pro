# Release 10 Test Report (Version `1.8.0` Retained)

## Executed Locally (Sandbox Verification)
| Check | Command / Tool | Result | Evidence |
| :--- | :--- | :--- | :--- |
| i18n Parity | `bun run check:i18n` | **PASS** | `358` keys verified across `vi`, `en`, `zh`, `ja`. |
| Existing Suites (Releases 01–09) | `bun run test:run` (`19` files) | **PASS** | `650/650` prior tests passing untouched (zero weakened assertions). |
| Release 10 Transaction Suite | `src/tests/release10.transactions.test.ts` | **PASS** | `6` comprehensive multi-scenario tests covering all core R10 invariants. |
| Combined Unit/Integration Total | `20/20` test files | **PASS** | **`656/656` tests** passing locally (`650` prior + `6` Release 10). |
| Production Bundle Build | `vite build` (`compile_applet`) | **PASS** | Compiled cleanly with zero errors. |
| TypeScript Strict Check | `tsc --noEmit` (`lint_applet`) | **PASS** | Zero type errors across entire repository. |

## Not Executed / Blocked Externally
| Check | Status | Reason |
| :--- | :--- | :--- |
| Live Supabase Migrations & RLS Execution (`0001`–`0005`) | **BLOCKED (NOT RUN)** | No isolated Supabase test credentials in sandbox. Run `.github/workflows/connected-pilot-tests.yml` with `PILOT_SUPABASE_*` secrets. |
| Real Supabase Auth JWT Integration Test | **BLOCKED (NOT RUN)** | Requires live isolated Supabase Auth instance. |
| Playwright E2E (Desktop + Mobile Chromium) | **BLOCKED (NOT RUN)** | No Chromium binary in sandbox `~/.cache/ms-playwright`. CI workflow remains active. |
| Live Vercel Deployment Smoke Check | **BLOCKED (NOT RUN)** | No push/network access to `https://ntrip-pro.vercel.app/` from sandbox. |

## Release Acceptance Decision
- **Release 09 (`1.9.0`) & Release 10 (`2.0.0`)**: **HOLD at `1.8.0`**.
- Promote only after remote GitHub Actions CI (including Playwright E2E), isolated connected-pilot Supabase DB/Auth tests, and live Vercel smoke checks all pass.
