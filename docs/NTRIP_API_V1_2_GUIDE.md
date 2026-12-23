# NTrip Integration API v1.2 Guide

## Backward Compatibility
`src/contracts/ntripIntegrationContract.ts` preserves **v1.0.0** (12 Zod domain schemas) and **v1.1.0** (correlation headers, error envelope, outbox/inbox schemas, backoff), and adds **v1.2.0** (`NTRIP_API_V1_2_VERSION = '1.2.0'`).

Full OpenAPI 3.1 specification: `docs/openapi/ntrip-pro-v1.2.yaml`.

## 12 Versioned Endpoints (`NTRIP_V1_2_ENDPOINTS`)
1. `GET /catalog/services`
2. `GET /catalog/services/:serviceId`
3. `POST /availability`
4. `POST /quotes`
5. `POST /bookings/holds`
6. `POST /bookings/:bookingId/confirm`
7. `GET /bookings/:bookingId`
8. `POST /bookings/:bookingId/cancel`
9. `POST /partners/notifications`
10. `GET /customers/:customerId/itinerary`
11. `GET /payments/:bookingId/status`
12. `POST /reviews`

## Webhook Signature, Timestamp & Replay Protection
`verifyWebhookEnvelope()` checks:
1. Timestamp freshness within `±300s` (rejects with `TIMESTAMP_EXPIRED`).
2. Constant-time signature equality via `constantTimeEqual()` (rejects with `INVALID_SIGNATURE`).
3. Nonce replay guard backed by `public.webhook_replay_guard` in PostgreSQL (rejects with `REPLAY_DETECTED`).

## Outbox Retry & Dead-Letter Handling
`advanceOutboxRetry(event, outcome)` transitions events cleanly:
- `SUCCESS` → `DELIVERED`
- `TRANSIENT_FAILURE` (attempts < `maxAttempts`) → `FAILED` with bounded exponential `nextRetryAt`
- `TRANSIENT_FAILURE` (attempts >= `maxAttempts`) → `DEAD_LETTER`

*Note: The separate NTrip repository was NOT modified.*
