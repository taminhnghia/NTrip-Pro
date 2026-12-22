# Domain Adapter Matrix (All 15 Executable Adapters — Release 05)

Every adapter lives in `src/services/domainAdaptersV4.ts` and enforces:
- Strict canonical identity resolution via `src/services/canonicalIdentityResolver.ts` (zero silent fallbacks)
- Interval/date-range capacity checks via `src/services/universalResourceCalendar.ts`
- Validated 5-axis lifecycle transitions via `src/services/domainStateMachineV5.ts`

| # | Item Type | Adapter Key | Domain Entity | Store Slice | Strict Identity Check | Silent Fallback Removed | Calendar Resource Kind | Date/Interval Check | Supplier Isolation | Substitution Audit | State Machine Guard | Refund Preserves Completed | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `ACCOMMODATION` | `ADAPTER_PMS_ACCOMMODATION` | `PMS_RESERVATION` | `db.reservations` | `resolveAccommodationIdentity` | Yes (no `properties[0]`/`roomTypes[0]`) | `ROOM` | Date range + OOS + blocks + holds | Yes | Yes (`substitutions`) | Yes | Yes | Yes |
| 2 | `VEHICLE_RENTAL` | `ADAPTER_MOBILITY_VEHICLE` | `VEHICLE_RENTAL_CONTRACT` | `db.v14.rentals` | `resolveVehicleIdentity` | Yes (no first-available) | `VEHICLE` | Interval + 30m prep buffer | Yes | Yes (`substitutions`) | Yes | Yes | Yes |
| 3 | `FOOD_BEVERAGE` | `ADAPTER_FNB_ORDER` | `POS_KITCHEN_ORDER` | `db.mega.posOrders` | `resolveCanonicalLineIdentity` | Yes (no `outlets[0]`) | `PREP_CAPACITY` (logical) | Venue active check | Yes | N/A | Yes | Yes | Yes |
| 4 | `WORKSHOP` | `ADAPTER_WORKSHOP_SESSION` | `WORKSHOP_RESERVATION` | `v13.workshopSessions` | Exact `session.id` | Yes (no first-open) | `WORKSHOP_SEAT` | Exact capacity check | Yes | N/A | Yes | Yes (seats stay consumed) | Yes |
| 5 | `TOUR` | `ADAPTER_TOUR_DEPARTURE` | `TOUR_SEAT_RESERVATION` | `db.mega.departures` | Exact `dep.id` | Yes (no first-open) | `TOUR_DEPARTURE` | Exact capacity check | Yes | N/A | Yes | Yes | Yes |
| 6 | `TICKET` | `ADAPTER_ATTRACTION_TICKET` | `ATTRACTION_TICKET` | `db.mega.issuedTickets` | `resolveCanonicalLineIdentity` | Yes | N/A (entitlement) | Venue active check | Yes | N/A | Yes | Yes | Yes |
| 7 | `MEMBERSHIP` | `ADAPTER_MEMBERSHIP_PLAN` | `MEMBERSHIP_ENTITLEMENT` | `release04.memberships` | `resolveCanonicalLineIdentity` | Yes | N/A (entitlement) | Venue active check | Yes | N/A | Yes | Yes | Yes |
| 8 | `GIFT_VOUCHER` | `ADAPTER_GIFT_VOUCHER` | `GIFT_VOUCHER` | `release04.giftVouchers` | `resolveCanonicalLineIdentity` | Yes | N/A (entitlement) | Venue active check | Yes | N/A | Yes | Yes | Yes |
| 9 | `SERVICE_PACKAGE` | `ADAPTER_SERVICE_PACKAGE` | `SERVICE_PACKAGE_WALLET` | `multiService.packageWallets` | Exact `pkg.id` + `pkg.venueId` | Yes | N/A (entitlement) | Active + venue match | Yes | N/A | Yes | Yes | Yes |
| 10 | `RESTAURANT_TABLE` | `ADAPTER_TABLE_RESERVATION` | `TABLE_RESERVATION` | `release04.tableReservations` | `resolveCanonicalLineIdentity` | Yes | `TABLE` | Interval + 15m clean buffer | Yes | N/A | Yes | Yes | Yes |
| 11 | `EQUIPMENT_RENTAL` | `ADAPTER_EQUIPMENT_RENTAL` | `EQUIPMENT_RENTAL_CONTRACT` | `release04.equipmentContracts` | `resolveCanonicalLineIdentity` | Yes | `EQUIPMENT` | Interval + 15m prep/clean + atomic qty | Yes | N/A | Yes | Yes | Yes |
| 12 | `SPORTS_COURT` | `ADAPTER_SPORTS_COURT` | `SPORTS_COURT_RESERVATION` | `release04.sportsReservations` | `resolveCanonicalLineIdentity` | Yes | `SPORTS_COURT` | Interval overlap | Yes | N/A | Yes | Yes | Yes |
| 13 | `EVENT_BOOKING` | `ADAPTER_EVENT_HALL` | `EVENT_HALL_RESERVATION` | `release04.eventReservations` | `resolveCanonicalLineIdentity` | Yes | `EVENT_SPACE` | Interval + 60m prep/clean buffer | Yes | N/A | Yes | Yes | Yes |
| 14 | `PHYSICAL_PRODUCT` | `ADAPTER_RETAIL_PRODUCT` | `RETAIL_ORDER` | `release04.retailOrders` | `resolveCanonicalLineIdentity` | Yes | `INVENTORY` (catalog) | Positive integer qty | Yes | N/A | Yes | Yes | Yes |
| 15 | `SCHEDULED_SERVICE` | `ADAPTER_SCHEDULED_SERVICE` | `MULTI_SERVICE_BOOKING` | `multiService.bookings` | Exact `srv.id` + `srv.venueId` | Yes | `EMPLOYEE` / `SPA_BED` / `TREATMENT_ROOM` (via `smartSchedulingEngine`) | Shift + break + parallel rule check | Yes | N/A | Yes | Yes | Yes |
