# Architecture — NTrip Pro v1.0.0

## Layers

- **Presentation**: `src/pages/*`, `src/components/*`, `src/layouts/AppLayout.tsx`
- **State & Workflows**: `src/stores/useAppStore.ts` (Zustand + IndexedDB sync)
- **Domain Services** (UI-independent):
  - `src/services/inventoryService.ts` — Overlap validation, checkout-exclusive date math, room-type & bed-level availability, holds, maintenance blocks, check-in readiness.
  - `src/services/pricingService.ts` — Authoritative quote calculation, weekend adjustments, taxes, service fees, deposits.
  - `src/services/analyticsService.ts` — Occupancy, ADR, RevPAR, channel performance, room-type performance, daily trend series.
  - `src/services/ownerService.ts` — Sample owner statements respecting ownership share & management model.
  - `src/services/ntripAdapter.ts` — Provisional NTrip Marketplace integration adapter with idempotency.
  - `src/services/naviProService.ts` — Local deterministic business analysis assistant respecting RBAC.
- **Persistence**: `src/repositories/demoDb.ts` (IndexedDB with memory fallback + schema versioning).
- **Authorization**: `src/permissions/rbac.ts` (20 roles, property/company/owner scoping, PII masking).
- **Localization**: `src/locales/{vi,en,zh,ja}/common.ts` with automated parity script `scripts/check-i18n.ts`.
