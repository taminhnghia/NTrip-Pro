# Multi-Service Visit Guide (Release 06)

## End-to-End Customer & Venue Flow
1. Select a venue and optional business unit in `/app/multi-service/builder`.
2. Choose one or more services (hair, spa, treatment, beverage/retail add-ons) and reorder if desired.
3. Add multiple participants for couple/group visits.
4. Pick a Visit V3 optimization strategy preset (`FASTEST_VISIT`, `EARLIEST_AVAILABLE`, `PREFERRED_STAFF`, `SAME_ROOM_WHERE_POSSIBLE`).
5. Review the recommended and alternative generated schedules, waiting times, assigned staff/rooms, and separate refundable deposit estimate.
6. Confirm as a DEMO booking or temporary 15-minute hold persisted locally in IndexedDB.
7. Toggle **Printable Itinerary Summary** for multi-supplier trips including explicit DEMO transfer-time assumptions (25 minutes between separate suppliers).

## Mid-Visit Add-Ons
- `appendMidVisitAddonToBill` appends extra items (e.g., drinks, upgrades, retail) to the **same `parentOrderId`** with idempotency protection so duplicate taps never create duplicate bills.
