# NTrip Pro — Platform Architecture (Release 02)

## Guiding Policy
**VERCEL FIRST — DEMO FIRST — PRODUCTION LATER.**

## Layered Architecture
1. **Presentation (`src/pages`, `src/layouts`, `src/components`)**:
   - Public routes: Marketplace, `Storefront360Page`, `UniversalCartPage`, `experience-planner`.
   - Partner Admin routes (lazy-loaded): PMS, Mobility, POS, Equipment/Tours, Group/CRM, `MultiServiceBuilderPage`, `MultiServiceOpsPage`.
2. **State Orchestration (`src/stores`)**:
   - Thin Zustand stores calling pure domain engines; `useMultiServiceStore` commits through `runSerializedDbTransaction`.
3. **Pure Domain Engines (`src/services`)**:
   - `smartSchedulingEngine.ts` (V2: IANA TZ, overnight, shifts, leave, room links, non-adjacent pairs, delay preview)
   - `serviceCompatibilityEngine.ts` (10 rule kinds + DFS cycle detection)
   - `serviceStateMachine.ts` (14-state lifecycle validator + audit entries)
   - `bookingIntegrityService.ts` (canonical pricing, deposits, refunds, commission reversals, reconciliation, multi-venue checkout)
   - `multiServiceOrchestrationService.ts` (partial cancellation, split billing, package wallets, commissions, consumables, Navi Pro local)
4. **Persistence & Utilities (`src/repositories`, `src/utils`)**:
   - `demoDb.ts`: FIFO serialized IndexedDB writes, `currentDbRevision`, non-destructive migrations (`400` → `500`), JSON backup/export/import/snapshot recovery.
   - `timezone.ts`: canonical UTC storage + `Intl.DateTimeFormat` IANA conversion + collision-resistant IDs.
5. **Backend Readiness (`src/adapters/providerAdapters.ts`)**:
   - Interfaces for Auth, Tenant Isolation, Resource Locks, Payments, Notifications, and AI with active local DEMO implementations.
