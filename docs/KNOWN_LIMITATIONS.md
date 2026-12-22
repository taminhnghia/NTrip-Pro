# NTrip Pro — Known Limitations (Release 04)

1. **Client-Side DEMO Persistence Only**: All data (PMS, fleet, multi-service bookings, V3/V4 transactions, partner leads, logos ≤250 KB, studio snapshots) persists in browser IndexedDB only. Clearing site storage wipes local data unless exported as a backup snapshot.
2. **Client-Side DEMO Permission Guards**: `PERMISSION_MATRIX_V4` and role selectors enforce UX and local service separation only. They are **NOT** production backend authentication or authorization.
3. **Simulated Payments, Billing & Notifications**: Zero live payment gateways, bank webhooks, SMS/email providers, real commercial subscriptions, or affiliate payouts are active. `realPaymentsLockedFalse` and `realNotificationsLockedFalse` remain hard-locked `false`.
4. **Browser E2E Execution Blocked in Sandbox**: Playwright and Chromium binaries are not installed in this container (`sh: 1: playwright: not found`). The 30-scenario suite (`e2e/release04.spec.ts`) is scripted and ready for local/CI execution; because it has not run here, the app version remains **`1.8.0`**.
5. **Offline Mode Is Read-Only Shell**: The static-only service worker (`/sw.js`) caches only app shell assets and does not queue offline bookings, payments, or mutations.
6. **Non-Atomic Multi-Venue Orders**: Multi-venue checkout intentionally creates independent per-venue supplier orders (`atomicAcrossSuppliers: false`) so one venue rejection never silently fakes or corrupts another venue's booking.
7. **Playwright TypeScript Exclusion**: `tsconfig.json` excludes `e2e` and `playwright.config.ts` until `@playwright/test` is installed in the target environment.
8. **Pre-existing Vite Warning**: `vite.config.ts:22:40` uses `__dirname`, emitting a benign future-default native loader notice.
