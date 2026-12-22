# Customer Super App

- **File**: `src/pages/marketplace/CustomerSuperAppPage.tsx`
- **Route**: `/:locale/super-app` (public, no hotel booking prerequisite)

## Modules
- **Discover**: Structured search across venues, services, categories, and cities + active DEMO vouchers (`NTRIP10`, `WELLNESS15`, `DALAT100K`) + `RULE_BASED_LOCAL` customer insights.
- **Nearby**: Synthetic local DEMO map interface fallback (no external GPS/Maps billing APIs).
- **16 Verticals**: Interactive capability overview of all 16 priority layout profiles.
- **Orders & Wallets**: Live V3 orders with paid/refund totals plus package credit wallets.
- **Saved**: Persisted saved venues and favorite services synced from `Storefront360Page`.
- **Support & Refunds**: Customer refund/support ticket submission persisted to IndexedDB (`release03.supportRequests`).
