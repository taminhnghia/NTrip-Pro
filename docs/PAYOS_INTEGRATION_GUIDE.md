# payOS Integration Guide (Official API v2)

- **Official API Base URL:** `https://api-merchant.payos.vn`
- **Portal:** `https://my.payos.vn/`
- **Implementation:** `src/services/payosServerService.ts`, `api/payments/payos/create.ts`, `api/payments/payos/webhook.ts`

## Required Server-Only Environment Variables

Configure inside **Vercel → Project Settings → Environment Variables** (NEVER use `VITE_` prefix):
- `PAYOS_CLIENT_ID`
- `PAYOS_API_KEY`
- `PAYOS_CHECKSUM_KEY`

## Endpoints & Signing

1. **Create Payment Link (`POST /v2/payment-requests`)**
   - Headers: `x-client-id`, `x-api-key`, `Content-Type: application/json`
   - Request signature: lowercase HMAC-SHA256 using `PAYOS_CHECKSUM_KEY` over:
     `amount=$amount&cancelUrl=$cancelUrl&description=$description&orderCode=$orderCode&returnUrl=$returnUrl`
2. **Retrieve Payment (`GET /v2/payment-requests/{id}`)**
3. **Cancel Payment (`POST /v2/payment-requests/{id}/cancel`)** with `{ "cancellationReason": "..." }`
4. **Webhook Verification (`POST /api/payments/payos/webhook`)**
   - Sort `payload.data` keys ascending, map `null`/`undefined` to empty string, join with `&`.
   - Compute HMAC-SHA256 hex lowercase using `PAYOS_CHECKSUM_KEY`.
   - Compare with constant-time equality (`crypto.timingSafeEqual`).
   - Validate `orderCode`, integer VND `amount`, `currency`, deduplication key (`paymentLinkId:reference`), and hold expiration (late valid payments route to `LATE_PAYMENT_EXCEPTION`).

## Live Verification Steps (After Keys Are Configured)

1. Register `https://<your-domain>/api/payments/payos/webhook` in the payOS portal.
2. Confirm an unsigned POST returns HTTP `401`.
3. Create and pay a real **VND 10,000** test link, verify webhook receipt, refund/cancel, and confirm ledger balance matches.
