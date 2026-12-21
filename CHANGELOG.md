# CHANGELOG — NTrip Pro

## v1.2.0 — Transaction Integrity, Isolation, B2B Network & Revenue Opportunities
- **P0 Partner Data Isolation**: Fixed `PartnerInboxPage` waiting-order leak (`|| tab === 'WAITING'`) and silent fallback to first partner; centralized `getVisiblePartnerOrders`, `getVisiblePartnerRfqs`, `getVisiblePartnerQuotations`.
- **P0 Atomic Acceptance & State Guards**: Added `atomicAcceptPartnerSubOrder` with actor, partner ownership, deadline, version conflict, status, and idempotency checks committed only after full validation.
- **P0 Multi-Service `FulfillmentGroup` Refactor**: Added independent `FulfillmentGroup[]`, `reservationRefs[]`, `allocations[]`, `linkedReservationIds[]`, and deterministic `allocateVoucherDiscount` rounding so hotel confirmation never auto-confirms unrelated tour/vehicle items.
- **P0 Inventory Integrity**: Replaced tour seat `Math.min` truncation with strict aggregated departure capacity checks and vehicle maintenance/time-overlap validation via `validateCartInventoryAtomic`.
- **P0 Guest Session Validation**: Enforced `propertySlug` match, 14-day post-checkout expiration, and blocked room charges/operational requests after checkout on `GuestPortalPage`.
- **P0 Route Authorization Guards**: Protected `/admin`, `/admin/distribution` (`PlatformAdminGuard`), and `/app/*` (`PartnerGuard`) with least-privilege checks and capability-scoped navigation (`canSeeModuleForCategories`).
- **P1 B2B Local Partner Network**: Added `PartnerNetworkPage` (`/app/network/*`) with supplier discovery, collaboration status lifecycle, agreements, supplier catalog resale, and non-duplicated `ResellerProduct` references.
- **P1 Guest Journey & Revenue Opportunities**: Added `RevenueOpportunitiesPage` (`/app/revenue-opportunities`), `guestJourneyService`, marketing consent opt-out enforcement, and transparent opportunity vs. recognized commission metrics.
- **P1 Multi-Party Financial Allocation**: Added `financialAllocationService` with integer-VND reconciliation, refundable deposit exclusion, and proportional refund recalculation.
- **Testing & i18n**: Bumped `package.json` and `APP_CONFIG.version` to `1.2.0`, added 20 new v1.2.0 i18n keys across `vi`, `en`, `zh`, `ja`, and added `src/tests/v12.integrity.test.ts` (35 regression tests).

## v1.1.0 — Customer Marketplace, Partner Website, Guest Portal & Admin
- Preserved full v1.0.0 PMS while adding public Marketplace (`FE01`), SaaS Marketing & Partner Register (`FE02`), Dynamic Partner Website (`FE03`), Guest Portal QR (`FE04`), Partner Upgrades (`BE01`), and Platform Admin & Distribution Center (`BE02`).

## v1.0.0 — NTrip Pro PMS Foundation
- Core hotel/homestay PMS with multi-property, calendar, front desk, housekeeping, finance, owner settlements, Navi Pro AI demo assistant, and IndexedDB persistence.
