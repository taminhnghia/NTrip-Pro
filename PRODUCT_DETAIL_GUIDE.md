# Product Detail Page Guide — NTrip Pro v1.3.2

## Canonical & Friendly Alias Routes
- Canonical product route: `/:locale/p/:partnerSlug/s/:serviceUnitSlug/products/:productSlug`
- Canonical service route: `/:locale/p/:partnerSlug/s/:serviceUnitSlug/services/:serviceSlug`
- Friendly aliases added in v1.3.2:
  - `/:locale/p/:partnerSlug/coffee/:productSlug`
  - `/:locale/p/:partnerSlug/restaurant/:productSlug`
  - `/:locale/p/:partnerSlug/spa/:serviceSlug`
  - `/:locale/p/:partnerSlug/workshop/:productSlug`

## Enriched Metadata Fields (`ProductMaster`)
- `gallery`: multi-image thumbnail switcher (uses local SVG artworks in DEMO mode)
- `shortSummary`: concise lead summary and `<meta name="description">` source
- `cancellationPolicy`: visible inside venue metadata card
- `coffeeProfile`: `origin`, `roastProfile`, `brewMethod`, `beanType`, `flavorNotes`
- `dietaryTags`: dietary/nutrition labels
- `serviceSteps` & `prepInstructions`: step-by-step experience flow and guest preparation notes
- `reviews`: clearly badged as **Dữ liệu minh họa DEMO — không phải đánh giá khách hàng thực**

## Actions
- Standard items: option customization with live pricing, pickup/dine-in/scheduled pickup, named saved customer preferences (`cust-1`), add to cart / order now.
- Spa services: venue-scoped specialist picker and 10-minute temporary hold.
- Workshop sessions: uses `holdWorkshopInCart` (never increments `bookedCount` before checkout) and displays live `confirmed`/`activeHeld`/`available` seats.
- Utility actions: copy-link Share button, Add to Trip Itinerary, dynamic `<title>` and `<link rel="canonical">`.
- Cross-selling: `buildCrossSellRecommendations` preserving original supplier `partnerId`.
