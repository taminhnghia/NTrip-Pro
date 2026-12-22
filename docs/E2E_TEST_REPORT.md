# NTrip Pro — Browser E2E Test Report (Release 04)

- **Execution Status**: **`BLOCKED`**
- **Reason**: Playwright package and Chromium browser binaries are not installed in this sandbox environment.
- **Exact Command Output**:
  ```
  $ npm run test:e2e
  > ntrip-pro@1.8.0 test:e2e
  > playwright test
  sh: 1: playwright: not found
  ```
- **Deliverables Created**:
  - `playwright.config.ts` (Desktop Chrome + Pixel 7 mobile viewports, `vite preview` server on `127.0.0.1:4173`)
  - `e2e/release04.spec.ts` (**30 scripted scenarios**)
  - `"test:e2e": "playwright test"` script in `package.json`
  - `tsconfig.json` excludes `e2e` and `playwright.config.ts` so `npm run lint` passes until `@playwright/test` is installed locally/in CI.
  - `vite.config.ts` excludes `e2e/**` from Vitest so `npm run test:run` executes only unit/integration suites.

## How to Run Locally or in CI
```bash
npm install -D @playwright/test
npx playwright install chromium
npm run build
npm run test:e2e
```

## 30 Scripted Scenarios (`e2e/release04.spec.ts`)
1. Root redirects to localized marketplace home
2. Vietnamese marketplace home renders cleanly
3. English marketplace home renders cleanly
4. Chinese locale route loads directly on refresh
5. Japanese locale route loads directly on refresh
6. Customer Super App V2 primary navigation tabs render
7. Customer Super App Account tab supports DEMO account switching
8. Storefront 360 loads venue catalog and F&B options
9. Storefront 360 persists recently viewed and displays reviews section
10. Universal Cart hides operator Fulfill and Simulate Reject controls
11. Partner Acquisition page renders 7 acquisition tracks
12. Partner Acquisition form submits and persists locally
13. Become Partner direct route works on reload
14. Affiliates direct route works on reload
15. Restaurants industry discovery page loads
16. Coffee industry discovery page loads
17. Spa industry discovery page loads
18. Workshops industry discovery page loads
19. Sports industry discovery page loads
20. Experience planner loads cleanly
21. Protected partner route redirects unauthenticated users to login
22. Protected Business Studio redirects unauthenticated users to login
23. Protected Super Admin V3 shows access guard for non-admin
24. Admin portal denies non-admin access cleanly
25. Business marketing site loads cleanly
26. Manifest.json is served with separated icon purposes
27. Service worker script is served at `/sw.js`
28. Direct deep-links across 10 key routes return 200 without blank screen
29. Mobile viewport renders without horizontal overflow on Super App
30. No uncaught console errors on marketplace home load

**Zero fabricated browser test results are claimed.** Version remains `1.8.0` until these 30 scenarios execute and pass in a real browser environment.
