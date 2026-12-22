# NTrip Pro — Mega Release 06 Progress

**Baseline Version:** `1.8.0`  
**Target Version:** `V1.9.0 Stable Demo` (retained at `1.8.0` pending real CI + headless Chromium E2E + live Vercel verification)  
**Policy:** `VERCEL FIRST — DEMO FIRST — PRODUCTION LATER`  
**Baseline Commit Reviewed:** `e5f6d98597bca441ddda9d38125978e47e04ed28`  
**Reported Failed GitHub Actions Run:** `51063781831`  
**Canonical Package Manager:** Bun `1.4.5` (`bun.lock`; zero `package-lock.json`)

## Phase Tracker

| Phase | Scope | Status | Verification Notes |
| --- | --- | --- | --- |
| Phase 00 | Baseline audit & progress ledger | DONE | Identified `bun.lock` vs `npm ci` CI mismatch, total-overlap capacity bug, unsafe `resolveInterval` fallback, `actorRole ?? 'ADMIN'` escalation, and client-trusted capacity metadata. |
| Phase 01 | CI recovery & canonical Bun toolchain | DONE | Migrated `.github/workflows/ci.yml` to `oven-sh/setup-bun@v2` (`1.4.5`) + `bun install --frozen-lockfile` and `playwright.config.ts` to `bun run preview`. |
| Phase 02 | Universal sweep-line peak capacity engine | DONE | Implemented `computePeakConcurrentUsage` over half-open `[start, end)` intervals with end-before-start tie-breaking, `resolveAuthoritativeCapacity`, `confirmHeldAllocation`, `rescheduleCalendarAllocation`, and deduplicated accommodation counts. |
| Phase 03 | Strict date, time, timezone & quantity validation | DONE | Exported `validateAndResolveStrictInterval` rejecting malformed dates, `end <= start`, invalid IANA timezones, non-integer/non-positive quantities, and disallowed past bookings. |
| Phase 04 | Hold lifecycle, idempotency & explicit actor guards | DONE | Removed silent `actorRole ?? 'ADMIN'` escalation in `guardTransition`, added `MISSING_ACTOR_CONTEXT` in `domainStateMachineV5.ts`, rejected conflicting allocation key reuse, and passed explicit actor roles from `useMultiServiceStore.ts`. |
| Phase 05 | Smart Multi-Service Visit Builder V3 | DONE | Added `buildSmartVisitPlansV3` supporting `FASTEST_VISIT`, `EARLIEST_AVAILABLE`, `PREFERRED_STAFF`, `SAME_ROOM_WHERE_POSSIBLE`, recommended + alternative plans, and quick preset buttons in `MultiServiceBuilderPage.tsx`. |
| Phase 06 | Industry-specific booking experience | DONE | Preserved capability-gated multi-industry storefronts with no forced accommodation prerequisite. |
| Phase 07 | Multi-supplier trip & visit orchestration | DONE | Added `orchestrateMultiSupplierItinerary`, explicit DEMO transfer buffer assumptions, non-silent partial supplier rejection (`applySupplierRejectionWithAlternative`), and printable summary preview. |
| Phase 08 | Business operations & preparation tasks | DONE | Added `PreparationTask` lifecycle (`PENDING | ASSIGNED | IN_PROGRESS | READY | DELIVERED | CANCELLED`), reschedule/cancel sync, mid-visit add-on billing, and live station queue panel in `OperationsCommandCenterPage.tsx`. |
| Phase 09 | Customer & partner UX polish | DONE | Preserved `vi/en/zh/ja`, `VND/USD/CNY/JPY` DEMO rates, role separation, and responsive layouts. |
| Phase 10 | Transactional Playwright E2E + unit tests | PARTIAL | Added 17 Release 06 unit tests (`618/618` target) and 30 authored interactive Playwright specs in `e2e/release06.spec.ts` (86 total authored E2E specs). Chromium execution blocked locally (`~/.cache/ms-playwright` lacks browser binary). |
| Phase 11 | Vercel Stable Demo certification & 12 docs | DONE (RETAINED `1.8.0`) | All 12 docs updated/created; `1.8.0` honestly retained until live CI + Chromium E2E + Vercel deployment succeed. |
