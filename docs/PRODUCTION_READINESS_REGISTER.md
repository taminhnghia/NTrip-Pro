# Production Readiness Register (Release 06)

| Area | Current State (DEMO `1.8.0`) | Required for Commercial Production |
| --- | --- | --- |
| Package Manager & CI | Bun `1.4.5` (`bun.lock`) + `.github/workflows/ci.yml` | Verify live green push/PR run + Playwright artifact |
| Resource Capacity Engine | Sweep-line peak concurrency + authoritative lookup | Move to transactional DB locks / server authority |
| Date / Time / Quantity | Strict `validateAndResolveStrictInterval` | Server-side UTC storage + property IANA timezone enforcement |
| Identity & Permissions | Explicit actor validation (no silent `ADMIN` fallback) | Real AuthN/AuthZ + JWT/session RBAC on backend |
| Payments & Refunds | Simulated ledger + separate refundable deposits | PCI-compliant gateway + webhook idempotency |
| Persistence | Local IndexedDB non-destructive migrations | Hosted relational / document database with backups |
| Browser E2E Coverage | 86 authored scenarios (30 interactive R06) | Real CI Chromium execution across desktop & mobile |
| Notifications & Comms | In-app DEMO notices only | Verified email/SMS/push providers |
