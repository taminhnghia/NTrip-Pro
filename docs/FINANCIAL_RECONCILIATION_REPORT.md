# Financial Reconciliation Report (Release 05)

## Checks Performed by `reconcileRelease05Integrity(db)`
1. **Duplicate Ledger Entry Guard**: Flags any duplicate `idempotencyKey` in `multiService.release03.canonicalLedger`.
2. **Order Payment Parity**: Verifies `order.grandCashCollectedVnd === sum(line.paidAmountVnd)` across all supplier orders.
3. **Over-Refund Guard**: Flags any line where `refundedAmountVnd > paidAmountVnd`.
4. **Security Deposit Liability Separation**: Tracks `REFUNDABLE_DEPOSIT_LIABILITY` separately from `EARNED_REVENUE` and `DEFERRED_REVENUE`, and flags any line where `securityDepositRefundedVnd > securityDepositHeldVnd`.
5. **Commission Tracking**: Aggregates `PARTNER_COMMISSION` and `STAFF_COMMISSION` buckets cleanly using exact `FinancialAccountCode` union values.
6. **Calendar Consistency**: Incorporates `findCalendarConflictsAndExpiredHolds` to surface over-allocated resources (`ERROR`) and expired active holds (`WARNING`).

## Baseline Verification
- `runFinancialReconciliationV3` and `reconcileRelease05Integrity` both return `balanced: true` with `0` exceptions on clean DEMO data.
- Verified in `src/tests/release04.excellence.test.ts` (110 tests) and `src/tests/release05.integrity.test.ts` (20 tests).
