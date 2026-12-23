# Transaction Engine Architecture (Atomic Booking Engine V2)

## Lifecycle State Machine
`DRAFT → QUOTED → HELD → CONFIRMED → IN_SERVICE → COMPLETED`
Additional terminal and recovery states: `EXPIRED`, `CANCELLED`, `PARTIALLY_CANCELLED`, `NO_SHOW`, `FAILED`.

## Server-Authoritative Security Invariants
Implemented across both PostgreSQL (`supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql`) and TypeScript (`src/services/atomicBookingEngineV2.ts`):
1. **Zero trust in client totals**: Unit prices and discount caps (`maxDiscountBps`) are looked up exclusively from catalog records; mismatched `clientSubmittedTotalMinor` fails with `PRICE_TAMPERED`.
2. **Row-level locking**: `confirm_booking_atomic` / `transition_booking_lifecycle_v2` acquire `FOR UPDATE` locks scoped strictly to `public.current_user_tenant_ids()`.
3. **Cross-tenant protection**: Composite trigger guards enforce `venue.partner_id`, `service.venue_id`, `booking_items`, and `orders` stay strictly within the same `tenant_id`.
4. **Idempotency payload hash verification**: `public.idempotency_keys` stores `request_hash`. Replaying the same key with the same payload returns the prior result idempotently; reusing the key with a changed payload fails with `IDEMPOTENCY_PAYLOAD_MISMATCH`.
5. **Optimistic concurrency**: Mutable bookings carry `revision` incremented automatically on every transition; stale revisions fail with `CONFLICT_REVISION`.
6. **Multi-service policies**:
   - `ALL_OR_NOTHING`: Any unavailable or exhausted line rolls back all reserved inventory deltas atomically.
   - `PARTIAL_CONFIRMATION`: Marks unavailable lines `FAILED` while holding/confirming available lines.
7. **Append-only ledger & outbox emission**: Confirmations emit `CREDIT` entries to `DEFERRED_REVENUE_DEMO`; cancellations of confirmed bookings emit compensating `DEBIT` entries rather than mutating history. All entries enforce `real_money_moved = false`.
