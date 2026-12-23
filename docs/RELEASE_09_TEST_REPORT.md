# Release 09 Test Report (Version `1.8.0` Retained)

## Executed Locally (Sandbox Verification)
| Check | Command / Tool | Result | Notes |
| :--- | :--- | :--- | :--- |
| i18n Parity | `bun run check:i18n` | **PASS** | `358` keys verified across `vi`, `en`, `zh`, `ja`. |
| Existing Unit & Integration Suites | `bun run test:run` (18 prior files) | **PASS** | `639/639` tests preserved untouched and passing (all assertions intact). |
| Release 09 Foundation Suite | `bun run test:run -- src/tests/release09.foundation.test.ts` | **PASS** | `11/11` tests passing (`556 ms`). |
| Combined Unit/Integration Total | `19/19` test files | **PASS** | **`650/650` tests** passing locally (`639` prior + `11` Release 09). |
| Production Bundle Build | `vite build` (`compile_applet`) | **PASS** | Built cleanly with zero bundler errors. |
| TypeScript Strict Check | `tsc --noEmit` (`lint_applet`) | **PASS** | Zero type errors across entire repository. |

## What `release09.foundation.test.ts` Verifies (11 Tests)
1. Version held at `1.8.0` in both `APP_CONFIG.version` and `package.json`.
2. Default `DEMO` runtime mode configuration & simulated payments posture.
3. Loud failure in `CONNECTED_PILOT` mode when required env vars are missing (**no silent fallback to DEMO**).
4. Detection and rejection of privileged `service_role` / `sb_secret_` keys accidentally placed in `VITE_SUPABASE_ANON_KEY`.
5. `DEMO` repository bundle: pagination, idempotent ledger append, rejection of `realMoneyMoved=true`, operational task updates, and health check report.
6. `CONNECTED_PILOT` repository transport errors (HTTP 503 health check failure and unauthenticated `AUTH_REQUIRED` rejection — zero fake successes).
7. Static audit of all 3 Supabase SQL migrations: all 27 tables present, `ENABLE` + `FORCE ROW LEVEL SECURITY` on every table, `auth.uid()`, `FROM anon;` revocation, `real_money_moved = false`, `prevent_immutable_mutation`, `confirm_booking_atomic`, and zero `DROP TABLE`.
8. Security hardening helpers (recursive log redaction, sliding-window rate limiter, safe error payloads), exact 9-role parity with SQL `CHECK` constraint, and `vercel.json` CSP/security headers preserving all 4 locale rewrites.
9. NTrip Integration API `v1.1.0` correlation headers, error envelope, outbox schema, bounded exponential retry backoff, and idempotent inbox processing (processed/duplicate/unsigned-rejected).
10. NaviPro Intelligence V4.1 preservation (`4.1.0`) and V4.2 (`4.2.0`) additions (`periodLabel`, `tenantScope`, open tasks, financial reconciliation alerts, `externalAiEnabled: false`).
11. `SystemHealthCenterPage` mounted at `/:locale/admin/system-health` behind `PlatformAdminGuard`.

## Not Executed / Blocked Externally
| Check | Status | Reason |
| :--- | :--- | :--- |
| Playwright E2E (Desktop + Mobile Chromium) | **NOT RUN (BLOCKED)** | No Chromium binary in sandbox `~/.cache/ms-playwright`. Workflow remains active in GitHub Actions CI. |
| Isolated Connected-Mode Supabase SQL & Auth Tests | **NOT RUN (BLOCKED)** | No isolated Supabase test project credentials configured in sandbox. Gated workflow added at `.github/workflows/connected-pilot-tests.yml`. |
| Live Vercel Deployment Smoke Check (`vi/en/zh/ja` + CSP headers) | **NOT RUN (BLOCKED)** | No remote network/deployment push access from sandbox. |
| GitHub Actions Run Verification | **NOT RUN (BLOCKED)** | Sandbox has no `.git` metadata or remote GitHub API access. |

## Release Gate Decision
Because external CI, connected-mode DB integration tests, and live Vercel smoke checks cannot execute inside this sandbox, **version remains at `1.8.0`**. Promote to `1.9.0` only after those three external gates pass cleanly.
