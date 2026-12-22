# NTrip Pro — Storefront 360 & Customer Experience Planner (Phases 06–08)

## Public Localized Routes
- `/:locale/storefront-360` — Public venue gallery & switcher (`Storefront360Page.tsx`).
- `/:locale/storefront-360/:venueId` — Direct venue storefront URL showing operating hours in venue timezone, units, services, packages, team profiles, walk-in waitlist signup, and add-to-cart controls.
- `/:locale/experience-planner` — Public multi-service itinerary builder accessible without partner admin login.
- `/:locale/universal-cart` — Unified multi-venue customer cart (`UniversalCartPage.tsx`) grouping items honestly into independent per-venue child orders (`atomicAcrossVenues: false`).
