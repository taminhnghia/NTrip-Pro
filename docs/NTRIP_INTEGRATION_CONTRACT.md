# NTRIP <-> NTRIP PRO INTEGRATION CONTRACT (v1.0.0)

- **Source File:** `src/contracts/ntripIntegrationContract.ts`
- **Contract Version:** `1.0.0` (`NTRIP_CONTRACT_VERSION`)
- **Validation Library:** Zod (`zod` v4)
- **Scope:** Defines strict shared payload schemas for future NTrip marketplace ↔ NTrip Pro interoperability without modifying the separate NTrip repository.

## Covered Domains (12 Zod Schemas)
1. `customerIdentity` — external customer ID, locale (`vi/en/zh/ja`), currency (`VND/USD/CNY/JPY`), `isSyntheticDemo` flag.
2. `partnerIdentity` — `partnerId`, `tenantId`, legal/display names, category codes, verification status.
3. `serviceListing` — listing ID, partner/venue IDs, coordinates, integer non-negative price, publish status, `isFictionalDemo` flag.
4. `availability` — interval check, requested quantity, remaining capacity, optional hold expiry.
5. `pricing` — subtotal, discount, tax, service fee, security deposit, net total, quote expiry.
6. `booking` — `externalRef`, `idempotencyKey`, customer, pricing, mode (`DEMO_SIMULATED` | `PRODUCTION_LIVE`), status.
7. `paymentStatus` — idempotent status, `realMoneyMoved` explicit boolean.
8. `fulfillment` — station queue (`FRONT_DESK`, `KITCHEN`, `COFFEE_BAR`, `TREATMENT_ROOM`, `VEHICLE_HANDOVER`, `EQUIPMENT_HANDOVER`, `TOUR_DEPARTURE`), lifecycle status.
9. `cancellation` — idempotent cancellation reason, actor, refund eligibility.
10. `refund` — idempotent amount + security deposit refund, `realMoneyMoved` boolean.
11. `review` — integer rating `1..5`, `verifiedBooking`, `isSyntheticDemo`.
12. `affiliateAttribution` — idempotent attribution, partner ID, commission VND, status (`PENDING`, `APPROVED`, `REVERSED`, `PAID_DEMO`).

## Compatibility-Preserving Mock Adapter
`createDemoNTripContractAdapter(db)` implements `NTripContractAdapter` in `DEMO_LOCAL` mode by:
- Projecting published `db.marketplace.listings` into validated `serviceListing` v1.0.0 contracts.
- Delegating inbound bookings directly to existing `simulateInboundNTripBooking` in `src/services/ntripAdapter.ts` (preserving duplicate `externalRef` blocking and physical room availability checks).
