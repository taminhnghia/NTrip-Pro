# Production Readiness Register

Every item below documents a **blocker** that must be completed before commercial production activation. In current `DEMO` mode (Vercel-first), all remain safely mocked/local.

| Domain | Current DEMO Implementation | Production Requirement / Blocker |
|---|---|---|
| Authentication & Sessions | Client-side DEMO role switcher | Real OAuth/OIDC/JWT with server-verified sessions |
| Database & Multi-Device Sync | Local IndexedDB + `BroadcastChannel` hint | Managed PostgreSQL with ACID transactions & migrations |
| Tenant Isolation | Client-side filtering & slug checks | Server-side Row-Level Security (RLS) & tenant tokens |
| Authorization (RBAC) | Client guards + 9 UX role views | Server-enforced policy middleware on every endpoint |
| Distributed Locks | FIFO single-tab `writeChain` | PostgreSQL advisory/row locks or Redis Redlock |
| Payments & Refunds | Simulated `paidAmountVnd` & ledger | PCI-DSS gateway webhooks, idempotency, escrow |
| Object Storage | Local synthetic keys / static URLs | S3/GCS signed uploads with malware scanning |
| Notifications | `LocalNotificationRecord` (`DEMO_SENT`) | SMS/Email/Zalo provider queues with opt-in compliance |
| Background Jobs | Manual `expireHoldsV3` / sweep calls | Durable cron/worker queue for hold expiry & settlements |
| Webhooks & OTA Sync | Interface placeholders | Signed outbound/inbound webhook retry pipelines |
| Monitoring & Alerting | Browser console & local audit logs | Structured logging, tracing, uptime & anomaly alerts |
| Backups & DR | Manual JSON export/snapshot in IndexedDB | Automated PITR backups & tested restore drills |
| Custom Domains & SSL | Display placeholder in Business Studio | Automated DNS verification & TLS provisioning |
| External FX & Maps APIs | Fixed DEMO FX rates & synthetic pins | Licensed FX feeds & Maps API billing keys |
