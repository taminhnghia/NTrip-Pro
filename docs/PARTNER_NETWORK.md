# Partner & Affiliate Network

- **Files**: `src/services/affiliateAndCommercialService.ts`, `src/pages/mega/CommercialAndAdminV3Page.tsx` (Affiliate tab)
- **Existing Reuse**: `PartnerNetworkPage.tsx`, `PartnerCommissionsPage.tsx` preserved intact.

## Rules Implemented
- Seeded referral codes (`DALATVIP` 8%, `COASTAL5` 5%) with tiers (`BRONZE`, `SILVER`, `GOLD`, `STRATEGIC`).
- Idempotent attribution keyed by `aff:${code}:${orderId}:${venueId}`.
- Zero commission attributed on `CANCELLED`, `REJECTED`, or `EXPIRED` orders.
- Automatic commission reversal (`REVERSED`) when an attributed order transitions to `REFUNDED` or `CANCELLED`.
- Simulated payout status only — zero real bank transfers.
