# NTrip Pro — Backend Readiness & Provider Adapters (Phase 16)

Defined in `src/adapters/providerAdapters.ts`:
- `AuthProviderAdapter` (active: `DEMO`)
- `TenantIsolationAdapter` (active: `DEMO`)
- `ResourceLockAdapter` (active: in-memory TTL lock demo adapter)
- `PaymentGatewayAdapter` (active: simulated deposits/refunds, `realMoneyMoved: false`)
- `NotificationProviderAdapter` (active: simulated local queue)
- `AiProviderAdapter` (active: `RULE_BASED_LOCAL`)

Client-side DEMO access control is strictly for demonstration UX and is NOT production security.
