# Smart Scheduling V3 (`operationsAndVisitServiceV6.ts`)

## Supported Strategies
- `FASTEST_VISIT`: minimizes total visit span using parallel/simultaneous compatible execution where allowed.
- `EARLIEST_AVAILABLE`: selects the earliest conflict-free slot for each line respecting dependencies.
- `PREFERRED_STAFF`: prioritizes requested staff members while verifying zero overlap via sweep-line checking.
- `SAME_ROOM_WHERE_POSSIBLE`: prefers keeping a participant in the same room across consecutive steps to reduce transfers.

## Scheduling Guarantees
- Topological ordering respects explicit `dependsOnLineIds`.
- Supports prep and cleanup buffers around every staff and room allocation.
- Prevents double-booking a single participant except when services declare mutual `compatibilityTag` / `allowSimultaneousWithTags`.
- Returns both a **recommended** schedule and an **alternative** schedule with total duration, waiting time, assigned staff/rooms, subtotal, deposit, and grand total.
- Exposed via quick-selection preset buttons in `src/pages/mega/MultiServiceBuilderPage.tsx`.
