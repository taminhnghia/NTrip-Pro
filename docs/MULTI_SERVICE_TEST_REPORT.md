# NTrip Pro — Multi-Service 360 Test Report

**Version:** `1.8.0`  
**Environment:** `DEMO` (Vitest + TypeScript + Vite)  
**Test File:** `src/tests/multiService360.test.ts`

## Executed Verification Results
- `npm run check:i18n`: **PASSED** (`288` keys verified across `vi`, `en`, `zh`, `ja`).
- `npm run test:run`: **PASSED** (`11/11` test files, `349/349` tests — `24/24` new Multi-Service 360 tests + `325/325` prior regression tests).

## 24 QA Topics Verified
1. Sequential scheduling duration accuracy
2. Parallel scheduling (`CAN_RUN_PARALLEL` Mani + Pedi) with distinct staff
3. Hybrid scheduling compressing visit duration
4. `CUSTOM_SEQUENCE` order preservation
5. `MUST_BEFORE` precedence & `PREP_RECOVERY_INTERVAL` recovery gap
6. DFS cyclic dependency detection
7. Incompatible parallel blocking & rule-conflict detection
8. Group scheduling & honest over-capacity rejection
9. Staff qualification matching
10. Shared room availability across units
11. Shared equipment conflict detection (`FACIAL_MACHINE`)
12. Atomic room + beds + 2-staff allocation (Couple Suite)
13. Expired `HOLD` exclusion
14. Delay propagation without modifying other customers' confirmed bookings
15. Partial cancellation keeping parent booking active
16. Idempotent package credit redemption & duplicate blocking
17. Idempotent package credit reversal
18. Unified & split billing separating refundable deposit from revenue
19. Fixed / percent / shared staff commission idempotency
20. Consumables recipe deduction idempotency
21. Prep & clean/reset task generation
22. Non-destructive IndexedDB migration idempotency (`MULTI_SERVICE_MIGRATION_VERSION = 400`)
23. Backup JSON validation & `DEMO`/`STAGING`/`PRODUCTION` separation + version freeze (`1.8.0`)
24. 19 industry templates & deterministic `RULE_BASED_LOCAL` Navi Pro query engine

## Scope Note
These results verify client-side domain logic and local DEMO repositories. Server-side concurrency locking, PostgreSQL persistence, real payment gateways, and production authentication are **not** tested or enabled in DEMO mode.
