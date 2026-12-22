# Financial Integrity V3

- **Files**: `src/services/financialIntegrityV3.ts`, `src/services/pricingValidationV3.ts`
- **Canonical Currency**: `VND` (USD/CNY/JPY rates labeled as simulated DEMO FX)

## 15 Separated Accounting Buckets
`GROSS_BOOKING_VALUE`, `CONFIRMED_ORDER_VALUE`, `CASH_COLLECTED`, `ADVANCE_PAYMENT`, `REFUNDABLE_DEPOSIT_LIABILITY`, `EARNED_REVENUE`, `DEFERRED_REVENUE`, `ACCOUNTS_RECEIVABLE`, `REFUNDS_ISSUED`, `DISCOUNTS_GIVEN`, `TAX_COLLECTED`, `PLATFORM_FEE`, `PARTNER_COMMISSION`, `STAFF_COMMISSION`, `NET_REVENUE`.

## Enforced Accounting Invariants
1. **No premature revenue**: `CONFIRMED` unfulfilled bookings post `DEFERRED_REVENUE` only — never `EARNED_REVENUE`.
2. **Fulfillment recognition**: `fulfillV3OrderLine` releases `DEFERRED_REVENUE` and posts `EARNED_REVENUE`, `PLATFORM_FEE`, and `NET_REVENUE`.
3. **Collateral separation**: Security deposits (vehicles, equipment, events) post to `REFUNDABLE_DEPOSIT_LIABILITY` and never inflate revenue.
4. **Full-refund release**: When a `CONFIRMED` line reaches `REFUNDED`, `postRefundLedger` releases its `DEFERRED_REVENUE` balance so expected vs. actual reconciliation stays at 0 ₫ variance.
5. **Capped refunds**: Refunds are strictly capped at `paidAmountVnd - refundedAmountVnd`; security deposit returns are capped at `securityDepositHeldVnd - securityDepositRefundedVnd`.
6. **Expected-vs-actual reconciliation**: `runFinancialReconciliationV3` computes variances across earned, deferred, deposit liability, cash collected, and refunds, plus detects duplicate idempotency keys, over-refund violations, and unfulfilled-earned violations.
