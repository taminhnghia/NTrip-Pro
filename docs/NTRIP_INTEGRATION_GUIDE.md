# NTrip Integration Guide (API v1.2)

NTrip Pro remains **strictly independent** from the separate NTrip platform. Cross-system integration runs exclusively over signed, versioned HTTP contracts (`docs/openapi/ntrip-pro-v1.2.yaml` and `src/contracts/ntripIntegrationContract.ts`).

## Compatibility

- Preserved contract versions: `v1.0.0`, `v1.1.0`, `v1.2.0` (12 documented endpoints).
- Required headers: `x-correlation-id`, `x-request-id`, `x-idempotency-key`, `x-source-system`.

## Environment Variables

- `VITE_NTRIP_API_BASE_URL` — Optional public endpoint base URL (leaves integration disabled when empty).
- `NTRIP_API_SIGNING_SECRET` — **Server-only** HMAC signing secret for webhook/event verification.

## Reliability Controls

- Outbox pattern with exponential backoff and dead-letter transition after max attempts (`public.integration_outbox_events`).
- Inbox deduplication + signature verification + replay window guard (`public.integration_inbox_events`, `webhook_replay_guard`).
- External sync remains disabled in `DEMO` mode.
