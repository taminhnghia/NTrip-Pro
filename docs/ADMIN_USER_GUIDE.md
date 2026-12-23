# Platform Admin User Guide

All Platform Admin pages are protected behind `PlatformAdminGuard` (`PLATFORM_ADMIN` role).

## 1. System Health Center (`/:locale/admin/system-health`)

- Click **Run Diagnostics** to probe both the active repository bundle and `/api/health`.
- Review the **Production Subsystem Readiness Matrix** showing honest canonical statuses:
  `CONNECTED`, `DEGRADED`, `DISCONNECTED`, `NOT_CONFIGURED`, `BLOCKED`, `NOT_VERIFIED`.
- Verify booking/ledger integrity counts (venues, services, bookings, V3 orders, duplicate keys).

## 2. Payment Administration Center (`/:locale/admin/payments`)

- View active operating mode (`DEMO`, `CONNECTED_PILOT`, `PRODUCTION`).
- Copy the exact **Registered payOS Webhook URL** for configuration in the payOS portal.
- Inspect masked required env var names (no plaintext secrets are ever shown or stored in the browser).
- Export formula-safe CSV reconciliation reports and jump to **Financial Ops Center** to approve refunds or review partner settlements.

## 3. 10-Step System Setup Wizard (`/:locale/admin/setup-wizard`)

- Follow steps 1–10 sequentially (Database → Migrations `0001`–`0006` → Auth/RLS → Storage → payOS → Webhook → Resend → Domain/Vercel → Monitoring → Cutover).
- Use official dashboard links and exact env var names provided on each card.
- Click **Test `/api/health`** to confirm live endpoint readiness before toggling `VITE_OPERATING_MODE=PRODUCTION`.
