# Testing Summary — NTrip Pro v1.3.2

## Verified Commands & Results
1. `npm run check:i18n` — **PASSED** (`266` keys verified across `vi`, `en`, `zh`, `ja`).
2. `npm run lint` (`tsc --noEmit`) — **PASSED** (`0` errors).
3. `npm run build` (`vite build`) — **PASSED**.
4. `npm run test:run` (`vitest run`) — **PASSED** (`6` test files, `145/145` tests):
   - `src/tests/ntrip.test.ts` — 8 tests
   - `src/tests/v11.marketplace.test.ts` — 10 tests
   - `src/tests/v12.integrity.test.ts` — 35 tests
   - `src/tests/v13.platform.test.ts` — 52 tests
   - `src/tests/v131.diversity.test.ts` — 10 tests
   - `src/tests/v132.integrity.test.ts` — 30 tests (new in v1.3.2)

## New v1.3.2 Coverage
- Workshop hold non-mutation, release, expiry, atomic checkout confirmation, duplicate prevention, expiry rejection, and enrollment cancellation.
- Sports atomic multi-slot rejection on conflict, temporary `HELD` plan creation, empty-slot rejection.
- Multi-coffee-unit resort (`azure-bay-retreat` ≥ 4 distinct coffee units).
- Coffee option delta pricing.
- Restaurant `TABLE_ONLY`, capacity overflow, overlapping duplicate prevention, and table-free `TAKEAWAY`.
- Spa venue-scoped therapist coverage and overlap checks.
- Canonical product/unit route resolution.
- Semantic Vietnamese query parsing, strict AND matching, and Haversine distance.
- 4-language key parity, `STANDARD` zero empty catalogs & zero missing prices, empty catalog detection, `V132_MIGRATION_VERSION === 132`, extra specialized venues, enriched product fields, `FULL` scale targets (`500/1000/5000`), cross-sell `partnerId` attribution, and safe lookup of nonexistent slugs.

## Known Warning
- Vitest/Vite displays a benign notice about `__dirname` in `vite.config.ts:22:40`. It does not affect builds or tests.
