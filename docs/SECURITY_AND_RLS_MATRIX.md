# Security & Row-Level Security (RLS) Matrix

## Key Protections Implemented
- **Server-verified identity**: RLS policies rely exclusively on `auth.uid()` inside `public.current_user_tenant_ids()` and `public.has_org_role()`, never client-provided tenant headers.
- **Forced RLS**: Every table in `202612230001` has both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
- **Anonymous revocation**: Direct `anon` access is revoked on `customers`, `customer_consents`, `booking_groups`, `booking_items`, `orders`, `order_items`, `payment_intents`, `financial_ledger_entries`, `settlement_records`, `audit_events`, `integration_outbox_events`, and `integration_inbox_events`.
- **Append-only immutability**: Database triggers block `UPDATE` and `DELETE` on `financial_ledger_entries` and `audit_events`.
- **In-memory session tokens**: `SupabaseHttpTransport` holds access/refresh tokens only in JS memory rather than `localStorage`.
- **Browser key protection**: `readRuntimeModeConfig()` rejects private credential names under `VITE_*` and rejects `service_role` / `sb_secret_` tokens placed in `VITE_SUPABASE_ANON_KEY`.
- **HTTP security headers**: `vercel.json` sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `X-Frame-Options: SAMEORIGIN`.
- **Log & error safety**: `redactSensitiveData()` strips tokens, emails, and phone numbers; `sanitizeErrorResponse()` omits stack traces and internal database details.

## Canonical Role Codes (9 Roles — Synced Between SQL & TypeScript)
| Role Code | Organizations / Members | Business Tables (Venues, Services, Bookings, Orders, Tasks) | Delete Config Tables | Payment Intents | Financial Ledger | Settlements | Audit Events |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PLATFORM_ADMIN` | Read / Update | Read / Insert / Update (tenant) | Delete | Read / Insert | Read / Append | Read / Insert | Read / Append |
| `COMPANY_OWNER` | Read / Update | Read / Insert / Update (tenant) | Delete | Read / Insert | Read / Append | Read / Insert | Read / Append |
| `PROPERTY_MANAGER` | Read | Read / Insert / Update (tenant) | Delete | Read | — | — | Append |
| `ACCOUNTANT` | Read | Read / Insert / Update (tenant) | — | Read / Insert | Read / Append | Read / Insert | Read / Append |
| `CASHIER` | Read | Read / Insert / Update (tenant) | — | Read / Insert | — | — | Append |
| `RECEPTIONIST` | Read | Read / Insert / Update (tenant) | — | — | — | — | Append |
| `SERVICE_EMPLOYEE` | Read | Read / Insert / Update (tenant) | — | — | — | — | Append |
| `PARTNER` | Read | Read / Insert / Update (tenant) | — | — | — | Read | Append |
| `CUSTOMER` | Read | Read / Insert / Update (tenant)* | — | — | — | — | Append |

*\*Note on Release 09 Pilot Hardening:* In a future commercial migration before opening `CONNECTED_PILOT` to external public customers, tighten generic `tenant_select`/`tenant_insert`/`tenant_update` policies on `customers`, `booking_groups`, `orders`, and `operational_tasks` to add explicit per-row `auth_user_id = auth.uid()` or role-code checks so authenticated `CUSTOMER` accounts cannot read peer bookings within a shared tenant.

## Client Demo Posture vs. Connected Pilot
- In `DEMO` mode, UI guards (`PlatformAdminGuard`, `PartnerGuard`) exist solely to demonstrate workflows locally.
- Production security requires `CONNECTED_PILOT` with active Supabase Auth + RLS + server-verified API endpoints.

---

## Mega Release 10 Security Hardening (`202612230004` & `202612230005`)
- **Customer-row RLS refinement applied**: `customers`, `booking_groups`, `orders`, and `operational_tasks` now scope `CUSTOMER` access strictly to `auth_user_id = auth.uid()` and restrict operational writes to staff roles.
- **Hardened privileged SQL functions**: All `SECURITY DEFINER` helpers/RPCs enforce `SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC, anon`, and explicit `GRANT EXECUTE TO authenticated`.
- **Privilege escalation guard**: `prevent_self_privilege_escalation()` prevents non-admins from elevating their own `organization_memberships`.
- **Cross-tenant FK triggers**: Triggers block cross-tenant `venue.partner_id`, `service.venue_id`, `booking_items`, and `orders` references.
- **New protected tables**: `schema_migrations`, `idempotency_keys`, `payment_refunds`, `affiliate_commissions`, and `webhook_replay_guard` all enable + force RLS with `anon` revoked.

