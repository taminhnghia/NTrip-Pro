# Partner & Fleet Owner Settlements (v1.4.0)

- Partner settlements use `idempotencyKey` (`createPartnerSettlementIdempotent`) to prevent double commission payouts.
- Owner settlements support 6 revenue models: `FIXED_MANAGEMENT_FEE`, `FIXED_LEASE`, `REVENUE_PERCENT`, `NOI_PERCENT`, `PER_BOOKING_COMMISSION`, and `HYBRID`.
