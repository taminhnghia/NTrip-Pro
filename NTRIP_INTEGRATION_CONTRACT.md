# NTrip ↔ NTrip Pro Integration Contract (API v1.2 — V1.9.2 RC)

NTrip (consumer app) and NTrip Pro (operations, partner & transaction platform) remain **independent applications** with separate repositories, deployments, branding, and databases. No uncontrolled shared database is permitted.

---

## 1. Boundary & Authentication
- **Endpoint Base (NTrip Pro):** `https://<ntrip-pro-domain>/api/ntrip/v1-2`
- **Contract Versions:** `1.2.0` (`api/ntrip/v1-2.ts`, compatible metadata noted in System Health Center).
- **Auth Model:**
  - Public read-only catalog queries return **only** published venues (`published = true`) belonging to `ACTIVE` organizations.
  - Protected actions (booking status, booking requests, status updates) require verified server authentication (Supabase JWT) and tenant/ownership checks.
  - Outbound webhooks from NTrip Pro → NTrip (`/api/cron/operations` `process_outbox`) require:
    - Target URL strictly **HTTPS** on a public hostname (private/loopback/link-local hosts blocked automatically).
    - `x-api-version: 1.2.0`
    - `x-source-system: NTRIP_PRO`
    - `x-event-id: <unique event id>` (receiver deduplicates idempotently)
    - `x-ntrip-timestamp: <unix seconds>`
    - `x-ntrip-signature: <hex HMAC-SHA256(secret, timestamp + "." + rawBody)>`

---

## 2. Synchronized Domain Contracts
| Flow | Direction | Idempotency Key | Authoritative Source |
| --- | --- | --- | --- |
| Service catalog sync | NTrip Pro → NTrip | `venue_id` + `updated_at` | NTrip Pro |
| Partner info & availability | NTrip Pro → NTrip | `event_id` | NTrip Pro |
| Pricing & deposit policy | NTrip Pro → NTrip | `service_id` + version | NTrip Pro |
| Booking request / hold | NTrip → NTrip Pro | `idempotencyKey` (required) | NTrip Pro (DB lock/RPC) |
| Booking confirmation & voucher | NTrip Pro → NTrip | `event_id` | NTrip Pro |
| Payment status | NTrip Pro → NTrip | `paymentIntentId` + `event_id` | NTrip Pro (via verified payOS webhook) |
| Fulfillment / check-in status | NTrip Pro → NTrip | `event_id` | NTrip Pro |
| Cancellation & manual refund status | NTrip Pro → NTrip | `refundId` + `event_id` | NTrip Pro |

---

## 3. Environment Variables (Later Activation)
- `VITE_NTRIP_API_BASE_URL` (preferred; keep legacy `VITE_NTRIP_API_URL` aligned if used)
- `NTRIP_WEBHOOK_URL` (public HTTPS receiver on NTrip)
- `NTRIP_API_SIGNING_SECRET` (server-only shared HMAC-SHA256 secret)

---

## 4. Error & Retry Contract
- Database failures on NTrip Pro return HTTP `502` explicitly (never fake empty catalogs).
- Outbound webhook retries use exponential backoff up to 6 attempts before moving to `DEAD_LETTER`.
- Live cross-repo activation stays **PENDING** until both deployments share `NTRIP_API_SIGNING_SECRET` and pass an end-to-end staging test without modifying either repo's database directly.
