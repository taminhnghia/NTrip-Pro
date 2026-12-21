# NTRIP_API_CONTRACT.md (Provisional v1.0.0)

> Status: **PROVISIONAL DEMO CONTRACT**. Must be verified against the live NTrip Marketplace repository before enabling production sync.

## Standardized Partner Interface

Operations defined in `src/services/ntripAdapter.ts`:

- `getProperties()`
- `getPropertyDetails(propertyId)`
- `getRoomTypes(propertyId)`
- `getAvailability(propertyId, roomTypeId, arrivalDate, departureDate)`
- `getRatePlans(propertyId)`
- `createHold(payload)`
- `releaseHold(holdId)`
- `createReservation(payload)` (must include idempotency `externalRef`)
- `updateReservation(externalRef, payload)`
- `cancelReservation(externalRef, reason)`
- `publishProperty(propertyId)` / `pauseProperty(propertyId)`
- `syncInventory()` / `syncRates()` / `syncContent()`
- `getSyncStatus()`

## Idempotency & Inventory Rule

1. Every inbound reservation carries a unique `externalRef`. Duplicate events MUST return `DUPLICATE` without creating a second booking.
2. Inbound reservations flow strictly through `inventoryService.checkPhysicalRoomAvailability()`. If no unit is available for every requested night, the adapter returns `REJECTED`.
3. In DEMO mode, no external HTTP requests are sent.
