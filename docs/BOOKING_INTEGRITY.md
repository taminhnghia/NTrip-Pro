# NTrip Pro — Booking Integrity (Phase 01)

## Safeguards Implemented
- **Serialized FIFO Writes**: `runSerializedDbTransaction` in `src/repositories/demoDb.ts` prevents silent lost updates from overlapping local read-modify-write cycles.
- **Revision Checking**: Optional `expectedRevision` rejects stale snapshot updates cleanly.
- **Collision-Resistant IDs**: `createStableId()` combines base36 timestamp + monotonic counter + UUID/random suffix.
- **Dynamic Booking Numbers**: `generateDynamicBookingNumber()` uses the booking year dynamically (never hardcoded to 2026).
- **Canonical Catalog Pricing**: `calculateCanonicalItemPrice()` recalculates base, variant, and add-on prices directly from catalog definitions.
- **Configurable Deposit Policies**: `calculateRequiredDeposit()` supports `PERCENT`, `FIXED`, and `NONE`; `calculateCancellationRefund()` applies lead-time refund rules.
- **Idempotency & Overlap Revalidation**: `createBooking` checks duplicate `idempotencyKey` values and runs `hasResourceOverlapConflict()` immediately before commit.
- **Hold Lifecycle**: `confirmHoldBooking` explicitly converts valid `HELD` bookings to `CONFIRMED`; `releaseExpiredHolds` frees expired holds.
- **Transaction Journal**: Every booking, hold, cancellation, delay, and checkout appends a `TransactionJournalEntry`.

## Remaining Cross-Device Limitation
Intra-tab concurrency is serialized. Cross-device and multi-tab ACID serialization requires PostgreSQL row/advisory locks in `PRODUCTION`.
