# NTrip Pro — Production Readiness Register (Release 04)

| Area | Current Status (DEMO) | Required Before Commercial Production |
|---|---|---|
| Database & Concurrency | Local IndexedDB + Web Locks API / FIFO fallback (migration `500/600/700`) | Server-side PostgreSQL with ACID transactions, row locks, migrations & automated backups |
| Authentication & RBAC | Client-side DEMO role selector + `PERMISSION_MATRIX_V4` UX guard | Server-verified OAuth/JWT auth, RBAC enforcement at API boundary, audit log immutability |
| Payments & Refunds | Simulated `recordSimulatedPaymentV4` + capped ledger + approval queue | PCI-compliant PSP gateway, signed webhooks, idempotent charge/refund reconciliation |
| Messaging & Notifications | Local inbox (`release04.customerNotifications`) + simulated SMS records | Verified SMS/email/push providers with rate limits, opt-out & quiet-hours enforcement |
| Domain Adapters (15 Types) | Executable local `EXECUTABLE_DOMAIN_ADAPTERS_15` writing to real DEMO slices | Transactional APIs with distributed saga/outbox compensation per vertical |
| Partner & Affiliate | Local lead capture (`release04.partnerLeads`) + simulated attribution | Server CRM integration, KYC onboarding, tax/payout compliance |
| Media & Logos | Local validated data URLs (≤250 KB) in IndexedDB | Object storage (S3/R2/GCS) with CDN, malware scanning & resizing |
| Browser E2E QA | Scripted 30-scenario Playwright suite (**`BLOCKED`** in sandbox) | Install `@playwright/test` + Chromium in CI and gate releases on passing desktop + mobile runs |
| Release Version Gate | Retained at **`1.8.0`** | Bump to `1.9.0` only after Phase 17 browser E2E executes and passes |
