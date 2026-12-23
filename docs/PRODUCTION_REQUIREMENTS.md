# NTrip Pro — Production Activation Requirements

Before switching `VITE_APP_MODE` from `DEMO` to `PRODUCTION`, the following commercial requirements must be completed and signed off:

1. **Hosted Database & Transactions**: PostgreSQL / Cloud SQL (or equivalent ACID store) with row-level locks / advisory locks for atomic multi-resource slot booking and idempotency constraints.
2. **Server-Side API Layer**: REST/GraphQL endpoints enforcing RBAC, tenant isolation, input validation, and audit logging.
3. **Verified Authentication**: Real OAuth 2.0 / OIDC / JWT authentication with secure session handling and password policies.
4. **Payment & Deposit Gateway**: PCI-compliant payment provider integration separating refundable deposits from earned revenue and handling webhooks idempotently.
5. **Messaging & Compliance**: Approved SMS/Email/Zalo OA gateways for booking confirmations and delay notifications, plus privacy/GDPR/Vietnam Decree 13 compliance.
6. **Observability & Backups**: Automated point-in-time DB backups, error monitoring, uptime alerting, and staging load tests.
7. **Commercial Sign-Off**: Version bump beyond `1.8.0` only after end-to-end UAT passes in `STAGING` and `PRODUCTION` infrastructure is verified.


---

## Mega Release 07 Production Activation Boundaries
Before switching from `VERCEL FIRST — DEMO FIRST` (`1.8.0`) to commercial production:
1. Replace IndexedDB local demo repositories with a real authenticated backend database and server-enforced RBAC.
2. Enable real payment gateways, webhook idempotency verification, PCI-compliant settlement, and refund rails.
3. Swap `geoProviderAdapters.ts` default OSM/Haversine demo adapters for licensed commercial tile, geocoding, and live-traffic routing APIs with SLA monitoring.
4. Replace illustrative media assets in `mediaRegistry.ts` with verified partner photography and signed CDN storage.
5. Configure real transactional email/SMS/push notifications and customer consent records.
6. Gate optional external AI calls in Navi Pro V4 behind server-side API keys, prompt/PII redaction, and rate limits.
7. Remove `noindex` only on verified live partner listings once real inventory and legal/privacy policies are active.
8. Confirm green GitHub Actions CI (including full Desktop + Mobile Chromium E2E matrix) and live Vercel smoke checks before bumping version to `V1.9.0`.
