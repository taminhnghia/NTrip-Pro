# NTrip Pro v1.4.0 — Hospitality Multi-Service & Mobility

## Changelog Summary
- Upgraded NTrip Pro from `1.3.2` to `1.4.0` while preserving PMS, Marketplace, Partner Website, Guest Portal, B2B Network, Restaurant/Workshop/Sports bookings, and 4-locale (`vi`/`en`/`zh`/`ja`) parity.
- Added 18 configurable hospitality service capabilities (`ACCOMMODATION`, `MOTORBIKE_RENTAL`, `BICYCLE_RENTAL`, `ELECTRIC_VEHICLE_RENTAL`, `SELF_DRIVE_CAR`, `CHAUFFEUR_CAR`, `AIRPORT_TRANSFER`, `LOCAL_TRANSPORT`, `LOCAL_TOUR`, `RESTAURANT`, `COFFEE_SHOP`, `MINIBAR`, `LAUNDRY`, `SPA_WELLNESS`, `ATTRACTION_TICKET`, `WORKSHOP`, `SPORTS`, `TRAVEL_EQUIPMENT`).
- Upgraded `PartnerFleetPage` with strict tenant/property/partner/owner scoping, removed `.slice(0, 30)` cap, added CRUD, search, filters, pagination, detail drawer, and utilization metrics.
- Added full 16-status vehicle rental lifecycle, flexible 8-mode pricing engine (`HOURLY`, `HALF_DAY`, `CALENDAR_DAY`, `PER_24H`, `OVERNIGHT`, `WEEKLY`, `MONTHLY`, `CUSTOM`), hybrid internal+partner allocation, handover/return checklists, damage disputes, and maintenance conflict detection.
- Added unified multi-service Guest Folios, separate refundable deposit escrow ledger, checkout warnings for active/overdue rentals, partner & owner settlements (6 revenue models), and real 17-KPI revenue dashboard.
- Fixed v1.3.2 integrity issues: shared `Math.floor` voucher validation with `minSpendVnd` recheck, expired `HELD` resource/sports hold rejection on checkout, consolidated `bookWorkshopSession` onto `holdWorkshopInCart`, and stable checkout `idempotencyKey`.
- Added deterministic non-destructive `v140Seed.ts` migration (130 vehicles, 10 external suppliers, 12 owners, 69 rentals, folios, disputes, settlements).
