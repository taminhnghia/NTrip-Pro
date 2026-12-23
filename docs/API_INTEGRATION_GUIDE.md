# NTrip ↔ NTrip Pro API Integration Guide (v1.1.0)

## Compatibility
`src/contracts/ntripIntegrationContract.ts` maintains full backward compatibility with **v1.0.0** (all 12 Zod domain schemas and `createDemoNTripContractAdapter`) while adding **v1.1.0** operational transport contracts (`NTRIP_API_VERSION = '1.1.0'`).

## Required Correlation Headers (`NTripCorrelationHeadersSchema`)
| Header | Purpose |
| :--- | :--- |
| `x-correlation-id` | Traces a business journey end-to-end across NTrip and NTrip Pro |
| `x-request-id` | Identifies a single HTTP attempt for support and log lookup |
| `x-idempotency-key` | Prevents duplicate booking/payment/refund side effects on retries |
| `x-api-version` | `'1.0.0'` or `'1.1.0'` |
| `x-source-system` | `'NTRIP'` or `'NTRIP_PRO'` |

## Standardized Error Envelope (`NTripApiErrorSchema`)
Errors return structured JSON containing `apiVersion: '1.1.0'`, `code` (`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `DUPLICATE_EVENT`, `CONFLICT`, `RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`, `INTERNAL_ERROR`), safe `message`, `correlationId`, `requestId`, `retryable`, optional `retryAfterMs`, and ISO `occurredAt`.

## Outbox & Inbox Event Pattern
- **Outbox (`integration_outbox_events` / `NTripOutboxEventSchema`)**: Persists outbound domain events (`listing.published`, `booking.confirmed`, `payment.simulated`, `refund.processed_demo`, `fulfillment.updated`, etc.) with `status` (`PENDING`, `DISPATCHING`, `DELIVERED`, `FAILED`, `DEAD_LETTER`) and retry counters.
- **Inbox (`integration_inbox_events` / `NTripInboxEventSchema`)**: Processed through `processIntegrationInboxEvent(event, seenKeys, { requireSignature })`:
  - Invalid payload → `REJECTED` (`VALIDATION_ERROR`)
  - Unverified signature (when required) → `REJECTED` (`UNAUTHORIZED`)
  - Previously seen `idempotencyKey` → `DUPLICATE` (no side effects)
  - New valid event → `PROCESSED`

## Retry Backoff Policy
`computeRetryDelayMs(attempt, { baseDelayMs, maxDelayMs, jitterFactor })` implements bounded exponential backoff clamped to `maxDelayMs` (default `1000ms` base, `60000ms` cap).

## Payment Safety Notice
All payment and refund events in Release 09 carry `realMoneyMoved: false`. Live gateway webhooks and commercial signing secrets (`NTRIP_API_SIGNING_SECRET`) must remain server-side only.
