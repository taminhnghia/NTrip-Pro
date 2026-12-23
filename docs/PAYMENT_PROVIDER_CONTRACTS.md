# Payment Provider Contracts (Strictly Simulated in Release 10)

## Safety Invariant
`real_money_moved = false` is enforced both in TypeScript (`PaymentIntentRecord.realMoneyMoved: false`) and PostgreSQL (`CHECK (real_money_moved = false)` on `payment_intents`, `payment_refunds`, and `financial_ledger_entries`). Live payment collection is disabled.

## Supported Adapters (`src/services/paymentOrchestrationService.ts`)
| Adapter Code | Purpose | Future Live Gateway? |
| :--- | :--- | :--- |
| `CASH_RECORD` | Front-desk / POS cash recording (demo) | No |
| `BANK_TRANSFER_RECORD` | Manual bank transfer recording (demo) | No |
| `QR_SIMULATION` | Simulated VietQR / instant QR checkout | No |
| `PAYMENT_LINK_SIMULATION` | Simulated remote payment link | No |
| `VNPAY_FUTURE_ADAPTER` | Contract placeholder for future VNPay integration | Yes |
| `MOMO_FUTURE_ADAPTER` | Contract placeholder for future MoMo integration | Yes |
| `STRIPE_FUTURE_ADAPTER` | Contract placeholder for future Stripe integration | Yes |

## Refund & Reconciliation Rules
- `calculateSafeRefundMinor()` caps cumulative refunds strictly at `paidMinor - alreadyRefundedMinor` and deducts integer basis-point cancellation fees (`Math.floor`).
- `reconcileOrderPayments()` verifies `expectedNetMinor - (totalCollectedMinor - totalRefundedMinor) === 0`.
- Live provider activation requires server-side webhook signing secrets, PCI compliance verification, and explicit commercial sign-off.
