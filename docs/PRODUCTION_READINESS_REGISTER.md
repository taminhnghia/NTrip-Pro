# Production Readiness Register (Release 05)

| Area | DEMO Status | Production Requirement | Blocker Owner |
| --- | --- | --- | --- |
| Canonical Business/Resource Identity | `READY (DEMO)` — zero silent fallbacks | Enforce FK constraints in PostgreSQL | Backend |
| Accommodation Date-Range Availability | `READY (DEMO)` | Row-level locking / serializable isolation | Backend |
| Mobility & Equipment Interval Checks | `READY (DEMO)` | Server-authoritative fleet ledger | Backend |
| Universal Resource Calendar (13 kinds) | `READY (DEMO)` | Shared DB calendar + cron hold sweeper | Backend |
| 15-Type Domain State Machines (5-axis) | `READY (DEMO)` | Server-side transition enforcement + audit | Backend |
| Financial Reconciliation | `READY (DEMO)` | Double-entry accounting + immutable ledger | Finance / Backend |
| Auth & RBAC | `DEMO ONLY` (UX role switcher) | OAuth/JWT + server-side RBAC | Security |
| Payments & Refunds | `SIMULATED` | PCI-compliant gateway + webhook idempotency | Payments |
| PWA & Vercel SPA Routing | `READY` (hardened SW + build ID) | Monitor real CDN cache headers post-deploy | DevOps |
| Automated Browser E2E (Playwright) | `PENDING CI` (56 tests authored) | Run `.github/workflows/ci.yml` on GitHub | QA / CI |
