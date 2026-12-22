# Industry Storefront Engine

- **Files**: `src/services/storefrontLayoutEngine.ts`, `src/pages/marketplace/Storefront360Page.tsx`, `src/data/seeds/businessTemplates32.ts`
- **Routes**: `/:locale/storefront-360`, `/:locale/storefront-360/:venueId`

## Coverage
- Preserves all **32** configurable business templates (`BUSINESS_TEMPLATES_32`).
- Prioritizes **16** capability-driven layout profiles (`INDUSTRY_LAYOUT_PROFILES_16`): Coffee/Bakery, Restaurants, Spa/Wellness, Hair/Nail, Hotels/Resorts, Homestays, Vehicle Rental, Equipment Rental, Camping/Glamping, Tours/Travel, Workshops, Sports, Photography, Entertainment/Karaoke, Events, Local Retail.
- Includes F&B/Café modifiers bar (`DINE_IN`/`TAKEAWAY`, size, ice, sweetness), Mobility 4-mode pricing calculator (`HOURLY`, `CALENDAR_DAY`, `TWENTY_FOUR_HOUR`, `MULTI_DAY`), and Room QR PII-safety validator (`isRoomQrPathPiiSafe`).

## Honest Missing / Unpublished Handling
When `:venueId` specifies an unknown, inactive, or unpublished venue or slug, `Storefront360Page` renders an explicit Not Found / Unpublished notice without silently redirecting to another business.
