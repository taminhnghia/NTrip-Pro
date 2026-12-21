# Industry Storefronts Guide — NTrip Pro v1.3.2

`DynamicStorefrontPage.tsx` dispatches specialized customer-facing storefronts based on `ServiceUnit.unitType`, industry group, and subtype:

## Core 5 Storefronts (preserved & upgraded)
1. **`CoffeeStorefront`** (`COFFEE`) — 3-column desktop menu, mobile sticky tabs, drink customization (`ProductCustomizerSheet`), right-side live cart summary.
2. **`RestaurantStorefront`** (`RESTAURANT`) — 8-step reservation wizard supporting `TABLE_ONLY`, `TABLE_PREORDER`, `SET_MENU`, `PRIVATE_ROOM`, `GROUP_DINING`, `TAKEAWAY` (without table), and `CATERING_QUOTE`.
3. **`SpaStorefront`** (`SPA`) — Venue-scoped specialist picker, `SINGLE`, `COUPLE` (2-specialist simultaneous conflict check), `SEQUENTIAL`, `PKG_5`, `PKG_10`, and `PKG_20` packages with 10-minute temporary cart holds.
4. **`WorkshopStorefront`** (`WORKSHOP`) — Live capacity breakdown (`confirmed` / `activeHeld` / `available`), calls `holdWorkshopInCart` without premature `bookedCount` mutation.
5. **`SportsStorefront`** (`SPORTS`) — Atomic multi-court/multi-slot plan with optional coach, equipment rentals, F&B add-ons, and temporary cart holds.

## Additional 10 Industry Storefronts (`src/components/storefront/additional/`)
6. **`HairSalonStorefront`** (`SALON`) — Service categories, stylist schedule availability checks, 10-minute holds.
7. **`NailStorefront`** (`SALON` with nail subtype/name) — Lookbook grid, gel shade picker, technician slot booking.
8. **`BakeryStorefront`** (`COFFEE` with `IG04_BAKERY` or bakery name) — Scheduled pickup date/time and custom cake quote link (`/request-quote`).
9. **`KaraokeStorefront`** (`ENTERTAINMENT` with rooms/karaoke subtype) — Hourly room selection by guest capacity, conflict checking, snack/drink combos.
10. **`FarmStorefront`** (`FARM`, `CAMPING`) — Seasonal visit date and guest count passes.
11. **`RetailStorefront`** (`RETAIL`) — Stock-aware catalog, store pickup vs demo shipping toggle.
12. **`PhotographyStorefront`** (`PHOTOGRAPHY`) — Package selection, location preference, shoot brief, custom quote link.
13. **`FitnessStorefront`** (`YOGA`) — Single class vs membership pass filter and start date picker.
14. **`EntertainmentStorefront`** (`ENTERTAINMENT` general) — Group passes and ticket date selector.
15. **`EventSpaceStorefront`** (`EVENT_SPACE`) — Venue capacity package reservation and full-service RFQ link.

All storefronts reuse `SafeImage` local SVG artworks, theme preset tokens from `src/config/storefrontThemes.ts`, and real Zustand cart/hold actions.
