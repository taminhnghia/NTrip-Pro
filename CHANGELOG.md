# Changelog — NTrip Pro

## v1.3.2 (2026-12-21)
- **Workshop booking integrity fix**: Replaced premature `bookedCount` mutation with temporary `WorkshopSessionHold` records inside cart (`holdWorkshopInCart`), automatic expiry/release on cart removal, atomic confirmation (`confirmWorkshopHoldsOnCheckout`) producing `WorkshopEnrollment`, and seat restoration on cancellation (`cancelWorkshopEnrollment`).
- **Sports atomic multi-slot booking**: Added `buildSportsAllocationPlan` validating all selected courts, slots, optional coach, equipment rentals, and F&B add-ons atomically before creating `HELD` allocations. Zero partial holds on any conflict.
- **Restaurant 8-step reservation wizard**: Added `restaurantBookingService` and upgraded `RestaurantStorefront` supporting `TABLE_ONLY`, `TABLE_PREORDER`, `SET_MENU`, `PRIVATE_ROOM`, `GROUP_DINING`, `TAKEAWAY` (no table required), and `CATERING_QUOTE` with capacity and overlap checks.
- **Spa booking modes**: Added `SINGLE`, `COUPLE` (simultaneous 2-specialist availability check), `SEQUENTIAL`, `PKG_5`, `PKG_10`, and `PKG_20` packages to `SpaStorefront`.
- **10 additional specialized storefronts**: Added `HairSalonStorefront`, `NailStorefront`, `BakeryStorefront`, `KaraokeStorefront`, `FarmStorefront`, `RetailStorefront`, `PhotographyStorefront`, `FitnessStorefront`, `EntertainmentStorefront`, and `EventSpaceStorefront` dispatched from `DynamicStorefrontPage`.
- **Rich ProductDetailPage & friendly URL aliases**: Added gallery thumbnails, `shortSummary`, `cancellationPolicy`, `coffeeProfile`, `dietaryTags`, `serviceSteps`, `prepInstructions`, transparently labeled demo reviews, copy-link Share, Add-to-Itinerary, canonical meta tags, cross-selling (`buildCrossSellRecommendations`), and alias routes (`/:locale/p/:partnerSlug/coffee/:productSlug`, `/restaurant/:productSlug`, `/spa/:serviceSlug`, `/workshop/:productSlug`).
- **Multi-unit, semantic & nearby discovery**: Upgraded `IndustryDiscoveryPage` with Grouped Venue vs Individual Service Unit toggle, Service Unit Selection Drawer for multi-unit venues (including `azure-bay-retreat` with 4 coffee units), Vietnamese/EN/ZH/JA semantic AND/OR search (`semanticDiscoveryService`), and Haversine demo nearby controls (`1/3/5/10/20 km`, saved demo coordinates, opt-in browser GPS, Open Now).
- **Demo data repair & scale modes**: Added `auditDemoDataQuality` / `getUnitReadinessIssues`, repaired empty catalogs across `LIGHT` (`17` venues / `36` units / `488` products), `STANDARD` (`45` / `67` / `937`), and `FULL` (`500` / `1,000` / `5,000`) — all with `0` empty catalogs, `0` missing photos/prices, `0` unassigned staff, `0` missing workshop sessions, and `0` broken listing references.
- **Partner & Showcase health indicators**: Added Content Readiness bar in `ServiceCatalogPage` and live 8-metric Dataset Health Panel in `ShowcaseCenterPage` (including broken listing references and incomplete translations).
- **Transaction & UI accuracy**: Pre-order cart additions in `RestaurantStorefront` now validate each item's result and report warnings on partial failures; visible footers and version labels dynamically read `APP_CONFIG.version` (`1.3.2`).
- **Tests**: Added `src/tests/v132.integrity.test.ts` (30 tests). Total suite: `6` test files, `145/145` passed.

## v1.3.1
- Configurable 15 industry groups, 138 business subtypes, 24 storefront theme presets, `IndustryDiscoveryPage`, `ShowcaseCenterPage`, and `ProductDetailPage`.

## v1.3.0
- Multi-service venues/service units, shared resource allocations, Kitchen Display System (KDS), Department Finance, Trip Itinerary, and Loyalty basics.

## v1.2.0
- Partner inbox data isolation, independent `FulfillmentGroup` lifecycle, B2B local partner network, supplier portal, and ancillary revenue.

## v1.1.0
- Public Travel Marketplace, Partner Website builder, Guest Portal QR, RFQ quotation workflow, and cart checkout.

## v1.0.0
- Independent PMS operating demo (properties, rooms, calendar, reservations, front desk, housekeeping, finance, reports, 4 locales `vi`/`en`/`zh`/`ja`).
