# NTrip Pro — Smart Scheduling Engine V2 (Phase 02)

Implemented in `src/services/smartSchedulingEngine.ts` + `src/utils/timezone.ts`.

## Key Upgrades over V1
- **IANA Time Zone Correctness**: Local venue dates/times (`YYYY-MM-DD`, `HH:mm`) convert to canonical UTC ISO timestamps using `Intl.DateTimeFormat` and display back in the venue time zone.
- **Overnight Operating Hours**: `resolveOperatingWindowUtc` handles wrap-around hours such as `18:00`–`02:00`.
- **Shifts, Breaks, Leave & Maintenance**: Resources support `ShiftWindow[]` (with break exclusions) plus `MaintenanceOrLeaveBlock[]` (`LEAVE`, `MAINTENANCE`, `HOLIDAY`, `PRIVATE_BLOCK`).
- **Service-Specific Operating Hours**: Optional `service.openTime` / `service.closeTime` overrides.
- **Room-Linked Resource Integrity**: Beds and equipment declare `parentRoomId`. Bounded candidate room search ensures beds/equipment match the actual physical room assigned (caught and fixed missing `bed-5` on `rm-msg-1`).
- **Non-Adjacent Overlap Validation**: Checks every overlapping service pair for the participant, not only the immediately preceding service.
- **Non-Mutating Delay Preview**: `previewDelayPropagation()` inspects downstream shifts inside the same booking AND flags conflicts against OTHER customers' confirmed bookings before authorization.
