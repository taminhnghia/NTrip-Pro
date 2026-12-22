# Resource Capacity Test Report (Release 06)

## Algorithm Upgrade
- Replaced naive total-overlap summation in `src/services/universalResourceCalendar.ts` with **`computePeakConcurrentUsage`**, a sweep-line algorithm over half-open intervals `[start, end)`.
- **Tie-breaking rule:** At identical timestamps, **END events (`-qty`) execute strictly before START events (`+qty`)**.
- Replaced pairwise conflict summation in `findCalendarConflictsAndExpiredHolds` with per-resource sweep-line peak detection.

## Authoritative Capacity Resolution
- Added `resolveAuthoritativeCapacity` enforcing:
  - Serialized assets (`VEHICLE`, `EMPLOYEE`, `SPA_BED`, `TREATMENT_ROOM`) always resolve to capacity `1`.
  - Canonical DB records (`multiService.resources`, `physicalRooms`, `marketplace.v13.workshopSessions`, `mega.departures`) take precedence over client metadata.
  - Fallback limits cannot be inflated above safe defaults by untrusted client metadata.
- Enabled `enforceAuthoritativeCapacity: true` across `RESTAURANT_TABLE`, `EQUIPMENT_RENTAL`, `SPORTS_COURT`, and `EVENT_BOOKING` adapters in `src/services/domainAdaptersV4.ts`.

## Key Verified Cases (`src/tests/release06.excellence.test.ts`)
- Capacity `2`, Booking A `[09:00, 10:00)` qty `1`, Booking B `[10:00, 11:00)` qty `1`, New `[09:00, 11:00)` qty `1` → **ALLOWED** (`usedQty = 1`, `availableQty = 1`).
- Adding overlapping Booking D `[09:30, 10:30)` qty `1` → **REJECTED** (`usedQty = 2`, `availableQty = 0`).
- Adjacent bookings `[09:00, 10:00)` qty `3` and `[10:00, 11:00)` qty `3` → peak `3`, not `6`.
- Expired holds do not block availability and cannot be confirmed or reused as active duplicates.
- Mirrored `calendarEntries` matching active `db.reservations` IDs are **deduplicated** in `checkAccommodationDateRangeAvailability`.
