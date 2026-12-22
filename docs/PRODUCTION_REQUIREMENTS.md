# NTrip Pro — Production Activation Requirements

Before switching `VITE_APP_MODE` from `DEMO` to `PRODUCTION`, the following commercial requirements must be completed and signed off:

1. **Hosted Database & Transactions**: PostgreSQL / Cloud SQL (or equivalent ACID store) with row-level locks / advisory locks for atomic multi-resource slot booking and idempotency constraints.
2. **Server-Side API Layer**: REST/GraphQL endpoints enforcing RBAC, tenant isolation, input validation, and audit logging.
3. **Verified Authentication**: Real OAuth 2.0 / OIDC / JWT authentication with secure session handling and password policies.
4. **Payment & Deposit Gateway**: PCI-compliant payment provider integration separating refundable deposits from earned revenue and handling webhooks idempotently.
5. **Messaging & Compliance**: Approved SMS/Email/Zalo OA gateways for booking confirmations and delay notifications, plus privacy/GDPR/Vietnam Decree 13 compliance.
6. **Observability & Backups**: Automated point-in-time DB backups, error monitoring, uptime alerting, and staging load tests.
7. **Commercial Sign-Off**: Version bump beyond `1.8.0` only after end-to-end UAT passes in `STAGING` and `PRODUCTION` infrastructure is verified.
