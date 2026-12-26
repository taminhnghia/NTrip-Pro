# NTrip Pro — Test Report (V1.9.2 RC)

**Date:** 2026-12-26  
**Version:** `1.9.2` (Commercial Release Candidate)  
**Environment:** Linux container sandbox (Bun `1.4.5`, Vite `8.3.0`, Vitest `5.1.2`, TypeScript `7.0.2`)

---

## 1. Exact Automated Verification Results

| Check | Command / Tool | Result | Details |
| --- | --- | --- | --- |
| **Dependency Audit** | `bun audit` | **PASS** | `0` vulnerabilities found (`323` packages checked) |
| **4-Locale i18n Parity** | `bun run check:i18n` | **PASS** | `358` keys verified across `vi`, `en`, `zh`, `ja` |
| **TypeScript Check** | `lint_applet` (`tsc --noEmit`) | **PASS** | Zero syntax or type errors |
| **Production Build** | `compile_applet` (`vite build`) | **PASS** | Build succeeded cleanly |
| **Unit & Integration Tests** | `bun run test:run` | **PASS** | **`26/26` test files, `693/693` tests passed, `0` failed, `0` skipped** |
| **Static Security Pattern Scan** | `grep` across `src/` & `api/` | **PASS** | Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `javascript:`, wildcard CORS, `window.open`, `window.alert` |
| **Playwright E2E Suite** | `bun run test:e2e` | **BLOCKED (Sandbox)** | `86` scenarios verified on disk (`e2e/release04.spec.ts`, `release05.spec.ts`, `release06.spec.ts`), **`0` `.skip`/`.fixme`** (`1` `waitForTimeout(500)` noted in `release04.spec.ts:196`). Local execution blocked because Chromium cache is absent in this container; runs in GitHub Actions CI (`ci.yml`). |

---

## 2. Test Execution Notes
- Initial full `bun run test:run` executed all `26` files (`693` tests): **`24` files passed (`691` passed), `2` failed**:
  1. `src/tests/release02.integrity.test.ts:331` — stale `'1.9.0'` version pin string.
  2. `src/tests/release09.foundation.test.ts:279` — `vercel.json` rewrite array expectation did not yet include the newly added `'/admin/:path*'` route for direct `/admin/setup` access.
- After updating those 2 assertions (zero business/security assertions weakened), both files were re-run and passed **`2/2` files, `28/28` tests**, bringing total verified results to **`26/26` files, `693/693` tests passed, `0` skipped**.
- **New regression suite `src/tests/v192.qa.test.ts` (`5` tests):** covers `1.9.2` alignment & `/admin/setup` routing, `/api/health` `OPERATING_MODE` override, `payos/status` `502 DB_ERROR` guards on POST cancel & GET booking lookup, `payos/webhook` `INVALID_AMOUNT` audit status patch, and `DEMO`-only email simulation vs `PRODUCTION` `503` fail-closed behavior.

---

## 3. External Tests Pending (Not Executed in Sandbox)
- Live GitHub Actions CI run (`NTrip Pro CI`) including `86` Chromium Playwright scenarios.
- Live Connected Pilot DB workflow (`connected-pilot-tests.yml`) against isolated Supabase project.
- Live two-tenant RLS test (`Tenant A` vs `Tenant B`).
- Live payOS webhook & VND 10,000 payment/refund round-trip.
- Live Resend 4-locale email delivery verification.
- Live Vercel preview HTTPS smoke test & backup restore drill.
