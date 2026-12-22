# Universal Resource Allocation Matrix (Release 05)

Managed by `src/services/universalResourceCalendar.ts` and persisted non-destructively in `multiService.release05.calendarEntries` (migration version `800`).

| Resource Kind | Prep / Clean Buffer | Allocation Granularity | Overlap Rule | Timezone Support | Expired Hold Release | Double-Release Guard | Duplicate Alloc Guard |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ROOM` | Check-in/out day boundary | Multi-room quantity | `startA < endB && startB < endA` | Explicit IANA (`property.timezone`) | Yes | Yes | Yes |
| `TABLE` | 15m cleanup | Party/table capacity | Interval with buffer | Explicit IANA | Yes | Yes | Yes |
| `EMPLOYEE` | Service prep/clean | 1:1 exclusive | Interval + shift/break | Explicit IANA | Yes | Yes | Yes |
| `SPA_BED` | Service prep/clean | Bed capacity | Interval with buffer | Explicit IANA | Yes | Yes | Yes |
| `TREATMENT_ROOM` | Service prep/clean | Room capacity | Interval with buffer | Explicit IANA | Yes | Yes | Yes |
| `VEHICLE` | 30m prep + 30m clean | 1:1 serialized unit | Interval with buffer + maintenance | Explicit IANA | Yes | Yes | Yes |
| `EQUIPMENT` | 15m prep + 15m clean | Atomic full quantity | Interval with buffer | Explicit IANA | Yes | Yes | Yes |
| `SPORTS_COURT` | Configurable | Court capacity | Interval overlap | Explicit IANA | Yes | Yes | Yes |
| `EVENT_SPACE` | 60m prep + 60m clean | Exclusive/hall capacity | Interval with buffer | Explicit IANA | Yes | Yes | Yes |
| `WORKSHOP_SEAT` | Session window | Exact seat quantity | Capacity counter + calendar | Explicit IANA | Yes | Yes | Yes |
| `TOUR_DEPARTURE` | Departure window | Exact seat quantity | Capacity counter + calendar | Explicit IANA | Yes | Yes | Yes |
| `INVENTORY` | None | Quantity pool | Atomic availability | Explicit IANA | Yes | Yes | Yes |
| `PREP_CAPACITY` | Configurable | Kitchen/prep slot | Interval overlap | Explicit IANA | Yes | Yes | Yes |
