# NTrip Pro v1.1.0 — Route Map

## FE01 — Public Customer Travel Marketplace
- `/` → redirects to `/:locale` (default `/vi`) showing the public Travel Marketplace homepage
- `/:locale/stays` — Accommodation search & filter catalog
- `/:locale/destinations` — 30 Vietnam destinations
- `/:locale/tours` — Tours & departure seat search
- `/:locale/vehicles` — Motorbike & Car rental catalog
- `/:locale/transfers` — Airport transfers
- `/:locale/tickets` — Attraction tickets (demo QR)
- `/:locale/experiences` — Local experiences & workshops
- `/:locale/restaurants` — Restaurants
- `/:locale/coffee` — Coffee shops (incl. ROAR Coffee)
- `/:locale/spa` — Spa & Wellness
- `/:locale/packages` — Travel packages & combos
- `/:locale/deals` — Featured deals
- `/:locale/guides` — Travel guides
- `/:locale/videos` — Short travel videos
- `/:locale/map` — Map-ready coordinates list view
- `/:locale/listing/:id` — Service detail page (live PMS room availability, tour departures, vehicle pricing, auto-assign consent)
- `/:locale/request-quote` — Group/corporate RFQ form & quote comparison
- `/:locale/cart` — Multi-supplier cart & simulated checkout
- `/:locale/account` — Customer orders, QR demo tickets, RFQ quotes, wishlist, messages, vouchers

## FE02 — SaaS Marketing & Partner Registration
- `/:locale/business` — Independent SaaS marketing site, 7 subscription plans, FAQ, demo form
- `/:locale/partner/register` — Partner onboarding registration (creates `PENDING_REVIEW` partner)
- `/:locale/login` — Partner/PMS demo login

## FE03 — Partner Dynamic Website
- `/:locale/p/:partnerSlug` — Isolated brand website (`THEME01`/`THEME02`/`THEME03`), direct bookings use `PARTNER_DIRECT_WEBSITE` (0% default commission)

## FE04 — Guest Portal QR
- `/:locale/guest/:propertySlug` — Mobile-first stay portal gated by demo stay token (`DEMO-1000`–`DEMO-1005`), charge-to-room folio posting with duplicate prevention

## BE01 — Partner Management Platform (PMS + Partner Upgrades)
- `/:locale/app/dashboard`, `/calendar`, `/reservations`, `/front-desk`, `/room-board`, `/properties`, `/housekeeping`, `/maintenance`, `/pricing`, `/channels`, `/guests`, `/services`, `/finance`, `/owners`, `/staff`, `/reports`, `/navi-pro`, `/settings`
- `/:locale/app/inbox` — Partner order inbox & RFQ quotation submission
- `/:locale/app/fleet` — Vehicle fleet & tour departures manager
- `/:locale/app/website` — Partner website builder & live preview
- `/:locale/app/commissions` — Partner commission & settlement view
- Backward-compatible redirects from `/:locale/dashboard`, `/calendar`, `/reservations`, `/front-desk`, `/housekeeping`, `/finance`, `/reports` → `/:locale/app/*`

## BE02 — Platform Administration
- `/:locale/admin` — Executive GMV vs Commission KPIs, partner approvals, listing moderation, commission rules, settlements, disputes, CMS homepage toggles, optional external NTrip adapter switch
- `/:locale/admin/distribution` — Distribution Control Center with 100%-weight candidate score breakdown, SLA expiration scanner, manual reassignment, and audit trail
