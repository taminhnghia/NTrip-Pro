# Inventory & Resource Management Guide (Mega Release 10)

## Supported Shared Resource Kinds
`ROOM`, `TABLE`, `VEHICLE`, `TOUR_CAPACITY`, `SPA_ROOM`, `STAFF`, `WORKSHOP_SEAT`, `EVENT_TICKET`, `EQUIPMENT`, `TIME_SLOT`.

## Database & Transactional Safeguards
- `public.inventory_buckets` enforces `CHECK (slot_end > slot_start)` and `CHECK (reserved_capacity <= total_capacity)`.
- `public.inventory_reservations` enforces `UNIQUE (tenant_id, idempotency_key)` and tracks `HELD`, `CONFIRMED`, `RELEASED`, `EXPIRED`.
- Atomic lifecycle transitions (`transition_booking_lifecycle_v2`) decrement `reserved_capacity` safely (`GREATEST(0, reserved_capacity - qty)`) whenever bookings move to `CANCELLED`, `EXPIRED`, or `FAILED`.

## Hold Expiration Sweep & Rescheduling
- **Batch expiration**: `public.release_expired_holds_v2(p_limit)` uses `FOR UPDATE SKIP LOCKED` to release expired holds safely under concurrent workers.
- **In-memory/local engine**: `sweepExpiredHoldsV2(store, tenantId, nowIso)` expires stale holds and restores capacity.
- **Rescheduling**: `rescheduleBookingItemV2()` checks target bucket tenant scope and capacity before releasing the old bucket and reserving the new bucket atomically.
- **Capacity alerts**: `computeCapacityAlerts(store, tenantId, thresholdPct = 85)` flags high-utilization resources before overselling occurs.
