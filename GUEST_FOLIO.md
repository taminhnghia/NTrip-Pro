# Unified Guest Folio & Deposits (v1.4.0)

- `postFolioChargeIdempotent` prevents duplicate room charges via `idempotencyKey`.
- Refundable deposits are stored as escrow liabilities (`isDeposit: true`) and excluded from rental revenue and partner commissions.
- Front Desk and Reservation Detail pages display checkout warnings when linked vehicle rentals remain active or overdue.
