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


---

## Mega Release 07 Updates
- Mobile bottom navigation (`CustomerSuperAppPage.tsx`) aligned to **5 core tabs**: **Discover**, **Nearby**, **Experiences**, **Bookings**, and **Account**.
- **Nearby** tab now links directly to the live Leaflet + OpenStreetMap Smart Map (`/:locale/map`) with clustering, preview cards, and explicit-permission geolocation.
- Guest browsing and checkout without hotel-stay prerequisites remain preserved.
- Homepage (`MarketplaceHomePage.tsx`) surfaces persisted `recentlyViewed` venues from IndexedDB (`release04.recentlyViewed`), fictional demo disclaimer, and direct Smart Map discovery link.
