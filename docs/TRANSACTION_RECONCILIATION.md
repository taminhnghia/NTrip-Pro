# NTrip Pro — Transaction Reconciliation & Backend Readiness

## Reconciliation (`runMultiServiceReconciliation`)
Aggregates earned service revenue, retail add-on revenue, refundable deposits held (strictly excluded from revenue), issued refunds, net staff commissions (including `REVERSAL` entries), and scans for duplicate `idempotencyKey` entries across bookings and commissions.

## Multi-Venue Checkout Honesty
`buildMultiVenueCheckoutOrder` groups cart items by `venueId` into independent `CheckoutChildOrder` entries and explicitly returns `atomicAcrossVenues: false`.
