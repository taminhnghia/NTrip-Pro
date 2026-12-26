# NTRIP <-> NTRIP PRO Integration Contract (v1.2)

- **OpenAPI Specification:** `docs/openapi/ntrip-pro-v1.2.yaml`
- **Server Route:** `api/ntrip/v1-2.ts` (`/api/ntrip/v1-2?action=...`)
- **Zod Contract Schemas:** `src/contracts/ntripIntegrationContract.ts`
- **Shared Authoritative Backend Status:** Code complete in NTrip Pro (`1.8.0` HOLD); **NOT VERIFIED** live cross-repo with the separate `NTrip` consumer repository.

## Supported Endpoints (`/api/ntrip/v1-2`)

### Public Discovery (`GET`)
| Action | Query Params | Behavior & Guarantees |
| --- | --- | --- |
| `catalog` | `city`, `categoryId`, `venueId`, `q`, `minPrice`, `maxPrice`, `limit` (1–100), `offset` | Inner-joined strictly on `venues.published=true` and `organizations.status=ACTIVE`. Strips PostgREST metacharacters (`(),.*%\'"`;) from `q`. Returns pagination metadata (`limit`, `offset`, `hasMore`). |
| `service-detail` | `serviceId` | Published service detail and active variants. Returns `404` if missing/unpublished. |
| `business-profile` | `venueId` | Published venue business profile under an `ACTIVE` organization. |
| `availability` | `serviceId`, `slotDate` | Real-time remaining capacity from `inventory_buckets`. |

### Server-Authoritative Pricing & Booking (`POST`)
| Action | Auth | Behavior & Guarantees |
| --- | --- | --- |
| `quote` | Public | Server-computed quote ignoring client totals. |
| `booking-initiate` | Bearer JWT | Calls PostgreSQL RPC `public.create_booking_hold_v3_tx` with `FOR UPDATE` row lock, idempotency key, active/published verification, and authoritative pricing. Returns `201` created, `200` idempotent replay, or `409` capacity exhausted. |
| `cancel-request` | Bearer JWT + ownership | Records customer cancellation request and audit event (`audit_events`) without bypassing refund policies. |

### Authenticated Customer / Staff Reads (`GET`)
| Action | Auth | Behavior & Guarantees |
| --- | --- | --- |
| `booking-history` | Bearer JWT | Lists bookings strictly owned by verified caller `auth.uid()`. |
| `voucher` | Bearer JWT + ownership | Retrieves issued voucher (`booking_vouchers`). Returns `502 DB_ERROR` on DB failure (never silent `null` 200). |
| `booking-status` | Bearer JWT + ownership | Returns booking group, items, and voucher. Returns `502 DB_ERROR` on voucher lookup failure. |
| `payment-status` | Bearer JWT + ownership | Returns linked orders and payment intents. Returns `502 DB_ERROR` on payment query failure. |

## Security & Operational Guarantees
- Rate limited via `api/_lib/rateLimit.ts` (`429 RATE_LIMITED` + `Retry-After`).
- Rejects opaque Supabase API keys (`sb_publishable_*`, `sb_secret_*`) passed as Bearer JWTs (`401`).
- Never trusts client `tenantId`, `userId`, `role`, `amount`, or `currency`.
- Demo-mode compatibility adapter (`createDemoNTripContractAdapter`) remains intact for local IndexedDB testing with synthetic data flags.

## Pending Cross-Repo Verification (BLOCKED / NOT VERIFIED)
- Live end-to-end test between `https://github.com/taminhnghia/NTrip.git` and deployed `https://ntrip-pro.vercel.app/api/ntrip/v1-2`.
- Signed outbound webhook delivery to `NTRIP_WEBHOOK_URL` using `NTRIP_API_SIGNING_SECRET`.
