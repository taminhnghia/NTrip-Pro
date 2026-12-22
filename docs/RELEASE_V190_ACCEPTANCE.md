# Release V1.9.0 Stable Demo — Acceptance Gate

## Final Release Decision: **RETAIN `1.8.0` (Conditional Pass — 2 External Gates Pending)**

Per Mega Release 05 policy, version promotion from **`1.8.0`** → **`1.9.0`** is permitted **ONLY** when ALL critical gates pass — including actual Playwright browser E2E execution AND live Vercel deployment verification.

| Gate | Requirement | Measured Result | Status |
| --- | --- | --- | --- |
| G1 | 4-locale i18n parity (`vi, en, zh, ja`) | `358` keys verified identically | `PASS` |
| G2 | TypeScript strict check (`tsc --noEmit`) | Run via `lint_applet` | `PASS` |
| G3 | Unit & Integration Tests (all legacy + R04 + R05) | `15/15` files, **`601/601` tests passed** | `PASS` |
| G4 | Production Vite build (`vite build`) | Run via `compile_applet` (stamps `dist/sw.js` build ID) | `PASS` |
| G5 | Zero silent fallbacks across 15 adapters | Verified by `release05.integrity.test.ts` | `PASS` |
| G6 | 3-property overlapping room isolation | Verified (`prop-iso-a/b/c`, `"Deluxe King"`) | `PASS` |
| G7 | 13-kind universal calendar + 5-axis state machines | Verified with duplicate & double-release guards | `PASS` |
| G8 | Hardened SW + safe update prompt + `vercel.json` | Verified in `public/sw.js`, `vite.config.ts`, `PWAControls.tsx` | `PASS` |
| G9 | Real browser Playwright E2E execution (56 scenarios) | `@playwright/test` `1.66.1` installed; **`NO_CHROMIUM_CACHE`** in AI Studio sandbox | **`BLOCKED (Run in CI)`** |
| G10 | Live Vercel deployment check (`ntrip-pro.vercel.app`) | Requires GitHub push + Vercel preview verification | **`PENDING DEPLOY`** |

## Exact Next Actions to Promote to `1.9.0`
1. Commit and push to `main` so `.github/workflows/ci.yml` executes on **Node 22** with Chromium installed (`npx playwright install --with-deps chromium && npm run test:e2e`).
2. Confirm all 56 Playwright scenarios pass and inspect the uploaded `playwright-report` artifact.
3. Verify Vercel preview/production deployment at `https://ntrip-pro.vercel.app/` (deep links & refresh across `/vi/`, `/en/`, `/zh/`, `/ja/`, updated `sw.js` cache version).
4. Once G9 & G10 pass, bump `package.json` and `src/config/app.ts` to **`1.9.0`**.
