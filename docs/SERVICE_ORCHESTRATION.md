# NTrip Pro — Service Orchestration & Control Center

Implemented in `src/services/multiServiceOrchestrationService.ts`, `src/stores/useMultiServiceStore.ts`, and `src/pages/mega/MultiServiceOpsPage.tsx`.

## Operational Workflows
- **Prep & Handoff Tasks**: `generatePrepTasksForBooking` automatically emits `PREPARATION` and `CLEAN_RESET` tasks for each active booking item; staff can acknowledge and complete tasks.
- **Individual Status Progression**: Start, complete, delay (`+20m` simulator), or cancel single items without cancelling the parent booking.
- **Retail & Refreshment Add-ons**: Attach cross-department sales (`bu-retail`, `bu-bev`) directly to an active booking folio.
- **Unified / Split Billing**: `computeSplitBills` separates earned service/retail revenue from `refundableDepositHeldVnd` and calculates `netBalanceDueVnd`.
- **Commissions**: `computeServiceItemCommissions` supports `FIXED`, `PERCENT`, and `SHARED_SERVICE` splits with idempotency keys (`comm-<itemId>-<staffId>`).
- **Consumables Recipes**: `deductServiceConsumablesIdempotent` deducts recipe SKUs once on fulfillment (`cons-<itemId>-<skuId>`).
- **Navi Pro Local Assistant**: `answerMultiServiceNaviQuery` returns deterministic summaries labeled `RULE_BASED_LOCAL`.
