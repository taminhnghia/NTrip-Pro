# Security & Row-Level Security (RLS) Matrix

## Defense-in-Depth Safeguards

- **Tenant & Role Isolation:** Every core table (`0001`–`0006`) enables and forces PostgreSQL Row-Level Security (`ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`) anchored to `auth.uid()`.
- **Anonymous Lockdown:** Privileged tables revoke direct access from `anon` and `PUBLIC`.
- **Server-Side Functions:** All privileged RPCs pin `search_path = public, pg_temp` and revoke execution from `PUBLIC, anon`.
- **Cross-Tenant Integrity:** Database triggers block cross-tenant foreign-key references across venues, services, orders, and booking items, and block self-privilege escalation on memberships.
- **Immutable Ledger & Audit:** `prevent_immutable_mutation` blocks tampering with ledger and audit rows.
- **Payment Integrity:** payOS v2 calls run strictly server-side using `process.env`; webhook HMAC-SHA256 signatures are verified in constant time with replay, amount, currency, and late-payment checks.
- **Browser Secret Guard:** `src/config/runtimeMode.ts` blocks `SERVICE_ROLE`, `SIGNING_SECRET`, `PRIVATE_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`, and `GEMINI_API_KEY` from appearing under `VITE_*`.
- **Secret-Redacted Logging:** `src/security/securityHardening.ts` and `src/monitoring/errorMonitoring.ts` strip Bearer tokens, JWTs, API keys, checksums, emails, and phone numbers before logging.

## Role Access Matrix (9 Canonical SQL Role Codes)

| Role | Scope | Key Permissions |
| --- | --- | --- |
| `PLATFORM_ADMIN` | Global | System health, payment admin, setup wizard, tenant & partner approval, audit logs |
| `COMPANY_OWNER` | Tenant | Org management, member invites, venues, services, bookings, ledger, settlements |
| `PROPERTY_MANAGER` | Branch / Venue | Venues, services, inventory, bookings, operations |
| `RECEPTIONIST` | Front Desk | Bookings read/manage/check-in, operational tasks |
| `CASHIER` | POS / Checkout | Orders read, simulated payments (DEMO/Pilot), bookings read |
| `ACCOUNTANT` | Finance | Orders, ledger read/append, refunds, settlements, audit logs |
| `SERVICE_EMPLOYEE` | Delivery | Assigned bookings read, operational tasks update |
| `PARTNER` | Supplier | Own venues/services/inventory, bookings, settlements |
| `CUSTOMER` | Own Records | Public catalog, own bookings (`auth_user_id = auth.uid()`), own reviews |

## Admin UI Route Guards (`src/App.tsx`)

- `/:locale/admin/system-health` → `PlatformAdminGuard`
- `/:locale/admin/payments` → `PlatformAdminGuard`
- `/:locale/admin/setup-wizard` → `PlatformAdminGuard`

> **Note:** Client route guards improve UX only. Real authorization in `CONNECTED_PILOT` and `PRODUCTION` is enforced strictly by Supabase Auth + PostgreSQL RLS + server-side API verification.
