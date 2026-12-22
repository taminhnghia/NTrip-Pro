# CI Recovery Report (GitHub Actions Run `51063781831`)

## Root Cause
- The repository commits **`bun.lock`** (81,501 bytes) as its sole lockfile. No `package-lock.json` exists.
- The previous `.github/workflows/ci.yml` configured `cache: 'npm'` and executed `npm ci`, causing an immediate lockfile failure in GitHub Actions.

## Remediation Applied
1. Updated `.github/workflows/ci.yml`:
   - Added `oven-sh/setup-bun@v2` pinned to **`1.4.5`** (matching the local sandbox Bun toolchain).
   - Retained `actions/setup-node@v4` (`node-version: '22'`) for Playwright/tooling compatibility.
   - Replaced `npm ci` with **`bun install --frozen-lockfile`**.
   - Updated scripts to **`bun run check:i18n`**, **`bun run lint`**, **`bun run test:run`**, **`bun run build`**, **`bunx playwright install --with-deps chromium`**, and **`bun run test:e2e`**.
   - Preserved `actions/upload-artifact@v4` uploading `playwright-report/` and `test-results/` for 14 days.
2. Updated `playwright.config.ts`:
   - Changed `webServer.command` from `npm run preview` to **`bun run preview -- --port 4173 --host 127.0.0.1`**.
3. Updated `src/tests/release05.integrity.test.ts` and added assertions in `src/tests/release06.excellence.test.ts` verifying:
   - `bun.lock` exists and `package-lock.json` does not exist.
   - CI uses `oven-sh/setup-bun@v2`, `bun install --frozen-lockfile`, and `bun run test:e2e` with zero `npm ci`.

## Remaining External Gate
- A live GitHub Actions push/PR run on `main` must execute after pushing these commits to verify green Chromium E2E artifacts remotely.
