# Feature Matrix — NTrip Pro v1.3.2

| Module | Status (DEMO Mode) | Key Entry Point |
|---|---|---|
| PMS Core (Rooms, Calendar, Front Desk, HK, Finance) | Implemented (local IndexedDB) | `/:locale/app/dashboard` |
| Public Travel Marketplace | Implemented (local demo data) | `/:locale` |
| Partner Data Isolation & FulfillmentGroups | Implemented & tested | `/:locale/app/inbox` |
| 15 Industry Groups / 138 Subtypes / 24 Themes | Implemented | `/:locale/showcase` |
| Specialized Storefronts (15 total components) | Implemented | `/:locale/p/:partnerSlug` |
| Workshop Temporary Holds & Enrollment Lifecycle | Implemented & tested | `src/services/workshopBookingService.ts` |
| Sports Atomic Multi-Slot Plan | Implemented & tested | `src/services/sportsBookingService.ts` |
| Restaurant 8-Step Reservation Wizard | Implemented & tested | `src/services/restaurantBookingService.ts` |
| Spa Couple / Sequential / 5-10-20 Packs | Implemented | `src/components/storefront/SpaStorefront.tsx` |
| Rich ProductDetailPage & Cross-Selling | Implemented | `/:locale/p/:partnerSlug/s/:unit/products/:slug` |
| Multi-Unit Drawer & Semantic AND/OR Discovery | Implemented & tested | `/:locale/coffee`, `/restaurants`, `/spa`, etc. |
| Nearby Discovery (Demo Haversine + opt-in GPS) | Implemented | `IndustryDiscoveryPage.tsx` |
| Dataset Quality Audit & Readiness Bar | Implemented & tested | `src/services/dataQualityService.ts` |
| 4-Language UI Parity (`vi`, `en`, `zh`, `ja`) | Implemented (`266` keys) | `npm run check:i18n` |
| Live Payments, External Maps, Real Reviews, Backend Auth | Not connected (DEMO only) | See `KNOWN_LIMITATIONS.md` |
