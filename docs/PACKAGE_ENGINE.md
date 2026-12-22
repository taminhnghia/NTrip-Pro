# NTrip Pro — Service Package & Credit Wallet Engine

Implemented in `src/types/multiService.ts`, `src/data/seeds/multiServiceSeed.ts`, and `src/services/multiServiceOrchestrationService.ts`.

## Supported Package Kinds (10)
`FIXED_BUNDLE`, `CUSTOM_BUNDLE`, `MIX_AND_MATCH`, `TIME_BASED`, `MULTI_SESSION`, `FAMILY_PACKAGE`, `COUPLE_PACKAGE`, `MEMBERSHIP_CREDIT`, `CROSS_DEPARTMENT`, `GIFT_VOUCHER`.

## Accounting & Integrity
- **Purchase vs Fulfillment Separation**: Issuing a package creates a `CustomerPackageWallet` and a `PURCHASE` ledger entry; sessions are consumed only on fulfillment via `REDEEM`.
- **Idempotency**: Both `redeemPackageCreditIdempotent` and `reversePackageCreditIdempotent` require unique `idempotencyKey` values to prevent duplicate deductions or reversals.
- **Expiration & Exhaustion Guards**: Expired wallets or wallets with `0` remaining sessions reject redemption.
