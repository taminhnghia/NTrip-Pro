# Multi-Service Order Fulfillment & B2B Network (v1.2.0)

- **Order Hierarchy**: `CustomerOrder` -> `PartnerSubOrder` -> `FulfillmentGroup[]` (`reservationRefs[]`, `allocations[]`, `financialAllocation`).
- **Atomic Operations**: `validateCartInventoryAtomic` validates aggregated tour seats and vehicle conflicts before any mutation. `atomicAcceptPartnerSubOrder` verifies actor, ownership, status, deadline, version, and idempotency prior to committing.
- **B2B Local Partner Network**: `PartnerRelationship` -> `SupplierAgreement` -> `ResellerProduct`. Reseller products always reference the authoritative `sourceListingId` without duplicating inventory. Suspending/terminating a relationship automatically disables linked reseller products.
- **Financial Allocation**: Integer-VND largest-remainder voucher rounding (`allocateVoucherDiscount`), refundable deposit exclusion, and proportional refund recalculation (`recalculateAllocationOnRefund`).
