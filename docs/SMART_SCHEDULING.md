# NTrip Pro — Smart Scheduling Engine

Implemented in `src/services/smartSchedulingEngine.ts`.

## Execution Modes (5)
1. `SEQUENTIAL` — one service after another per participant.
2. `PARALLEL` — runs explicitly compatible service pairs simultaneously when distinct staff/resources are free.
3. `HYBRID` — combines sequential treatments with parallel compatible pairs to minimize total visit time.
4. `FLEXIBLE` — dynamically respects precedence and recovery rules while reducing waiting time.
5. `CUSTOM_SEQUENCE` — preserves customer-requested ordering when no directed dependency cycle exists.

## Optimization Modes (8)
- `EARLIEST_AVAILABLE`
- `SHORTEST_TOTAL_DURATION`
- `MINIMUM_WAITING`
- `SAME_EMPLOYEE_WHEN_POSSIBLE`
- `CUSTOMER_PREFERRED_SEQUENCE`
- `GROUP_FINISH_TOGETHER`
- `MINIMUM_RESOURCE_TRANSFERS`
- `LOWEST_ELIGIBLE_PRICE`

## Integrity Guarantees
- **Atomic Multi-Resource Allocation**: Staff (matching required qualifications), room, beds, and shared equipment are checked and reserved together including `prepMinutes` before start and `cleanMinutes` after end.
- **Expired Holds**: `HOLD` bookings past `holdExpiresAt` do not block availability.
- **Honest Unavailability**: Returns explicit `unavailableReasons` and probes `+30/+60/+90/+120` minute alternative start times instead of fabricating availability.
- **Delay Propagation**: `propagateServiceDelay` shifts only impacted downstream items within the **same booking** and sets `otherBookingsModified: false`.
