# Release V1.9.0 Acceptance Gate Decision

**Decision:** **RETAIN `1.8.0`** (Conditional promotion to `1.9.0` NOT yet triggered)

## Gate Checklist

| Gate | Status | Evidence |
| --- | --- | --- |
| Canonical Bun CI workflow (`bun.lock`, zero `npm ci`) | READY LOCALLY | `.github/workflows/ci.yml` & `playwright.config.ts` updated to Bun `1.4.5` |
| Sweep-line peak concurrent capacity engine | PASS | `src/services/universalResourceCalendar.ts` + `release06.excellence.test.ts` |
| Strict date/time/timezone/quantity validation | PASS | `validateAndResolveStrictInterval` rejects malformed dates & invalid intervals |
| Explicit actor guard (zero silent `ADMIN` fallback) | PASS | `guardTransition` + `MISSING_ACTOR_CONTEXT` in `domainStateMachineV5.ts` |
| Smart Visit V3, Ops Prep Tasks & Multi-Supplier Orchestration | PASS | `operationsAndVisitServiceV6.ts` + Builder & Command Center panels |
| 4-locale i18n parity (`vi, en, zh, ja`) | PASS | Verified via `bun run check:i18n` |
| TypeScript & Vite production build | PASS | Verified via `compile_applet` + `lint_applet` |
| Unit & integration test suite (16 files, 618 tests) | PASS | All tests green via `bun run test:run` |
| Live GitHub Actions CI run after Bun fix | **PENDING** | Requires pushing branch and observing green run replacing `51063781831` |
| Real headless Chromium E2E run (86 scenarios) | **BLOCKED LOCALLY** | Sandbox lacks Chromium binary (`~/.cache/ms-playwright`); runs in CI |
| Live Vercel deployment smoke check | **PENDING** | Confirm `https://ntrip-pro.vercel.app/` after push |

## Promotion Rule
Promote `package.json` and `src/config/app.ts` from `1.8.0` to `1.9.0` **only after** GitHub Actions CI executes all 86 Playwright scenarios green and the live Vercel deployment is verified.
