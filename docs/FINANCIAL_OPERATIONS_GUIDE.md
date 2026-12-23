# Financial Operations Center Guide (Mega Release 10)

## Workspace Route
`/:locale/app/financial-ops` (`src/pages/mega/FinancialOperationsCenterPage.tsx`)

## Financial Safeguards
- **Integer minor currency units**: All calculations avoid floating-point drift by keeping amounts in integer minor units (`BIGINT` in PostgreSQL).
- **Explicit currency & tenant scoping**: Every snapshot (`buildFinancialOpsSnapshot`) is scoped by tenant/venue and carries `realMoneyMoved: false`.
- **Append-only ledger**: Prior entries are never updated or deleted; reversals post compensating `DEBIT` entries.
- **Formula-safe CSV export**: `exportFinancialReportCsv()` prefixes cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading single quote to neutralize spreadsheet formula injection.

## Metrics Tracked
- Gross Booking Value (`grandGrossVnd`)
- Discounts (`grandDiscountVnd`)
- Net Revenue (`grandNetTotalVnd`)
- Partner Revenue, Platform Commission (10% default demo bps), Affiliate Commission (3% default demo bps)
- Simulated Refunds (`refundedAmountVnd`)
- Accounts Receivable (unpaid confirmed/held line balances)
- Accounts Payable (partner + affiliate obligations)
- Reconciliation Discrepancies (negative totals or duplicate ledger idempotency keys)

## Affiliate Commission Rules (`src/services/affiliateCommissionService.ts`)
- Enforces active rule + tenant match + attribution window (`attributionWindowDays`).
- Prevents duplicate attribution using `${tenantId}:${orderId}:${affiliatePartnerId}`.
- Only `PLATFORM_ADMIN`, `COMPANY_OWNER`, and `ACCOUNTANT` may approve affiliate commission payouts.
