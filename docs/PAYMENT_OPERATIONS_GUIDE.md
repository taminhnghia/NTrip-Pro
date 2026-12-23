# Payment Operations Guide

## Operating Modes

- **`DEMO` / `CONNECTED_PILOT`:** Simulated QR/payment flow only. Every ledger record enforces `real_money_moved = false`.
- **`PRODUCTION`:** Live payOS v2 server-side flow only. Browser clients never hold credentials or mark orders paid directly.

## Daily Reconciliation Workflow

1. Open `/:locale/admin/payments` (**Platform Admin**) to inspect masked provider readiness, webhook URL, and trigger **Check payOS Status**.
2. Open `/:locale/app/financial-ops` (**Accountant / Owner**) to review pending captures, refund requests, and partner settlement batches.
3. Export reconciliation CSV (formula-safe quoting enabled to prevent spreadsheet formula injection).

## Refunds & Late Payments

- Refunds require `ACCOUNTANT`, `COMPANY_OWNER`, or `PLATFORM_ADMIN` role and cannot exceed `paidMinor - alreadyRefundedMinor`.
- Any valid payment arriving after a booking hold expires is flagged `LATE_PAYMENT_EXCEPTION` — contact the customer to either re-book available capacity or issue a full refund.

## Webhook Replay & Incident Handling

- Duplicate `(paymentLinkId, reference)` receipts return safely as `DUPLICATE` without double-crediting the ledger.
- Rotate `PAYOS_CHECKSUM_KEY` immediately in both payOS Portal and Vercel env vars if suspected exposed, then redeploy.
