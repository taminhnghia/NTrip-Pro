# NTrip Pro — Release 02 Test Report

**Version:** `1.8.0`  
**Executed Verification:**
- `npm run check:i18n`: **PASSED** (`290` keys verified across `vi`, `en`, `zh`, `ja`).
- `npm run test:run`: **PASSED** (`12/12` test files, `366/366` tests).
  - `src/tests/release02.integrity.test.ts`: **17/17 passed** (IANA TZ, overnight hours, shifts/leave, state machine, non-adjacent parallel conflicts, `parentRoomId` consistency, stale schedule rejection, collision-resistant IDs & dynamic years, serialized IndexedDB writes + stale revision rejection, non-mutating delay preview, canonical pricing, configurable deposits & lead-time refunds, idempotent commission reversals, multi-venue honest checkout, reconciliation, 32 templates & non-destructive migration `400→500`, DEMO backend adapters & version freeze).
  - `src/tests/multiService360.test.ts`: **24/24 passed**.
  - Existing regression suites (10 files): **325/325 passed**.

## Real Bug Caught & Fixed During Testing
During the initial Release 02 test run, `multiService360.test.ts` flagged 2 scheduling failures caused by our new strict `parentRoomId` integrity rule: `rm-msg-1` (*Zen Massage M01*) had no physical bed linked to it in the seed data. Adding `bed-5` with `parentRoomId: 'rm-msg-1'` resolved the seed data gap honestly.

## Not Executed / Environment Scope
End-to-end headless browser Playwright tests and real PostgreSQL/payment gateway integration tests are not executed in this local DEMO sandbox.
