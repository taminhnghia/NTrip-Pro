-- ============================================================================
-- NTRIP PRO — MEGA RELEASE 09 · MIGRATION 0002
-- PostgreSQL Row Level Security (RLS) & Multi-Tenant Isolation Policies
--
-- Security Invariants:
--   - Uses auth.uid() verified by Supabase Auth JWT (never trusts client headers)
--   - Enforces FORCE ROW LEVEL SECURITY on all exposed tenant tables
--   - Revokes direct anon access on private operational/financial tables
--   - Financial ledger & audit events are append-only (no UPDATE/DELETE)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_tenant_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT m.tenant_id
  FROM public.organization_memberships m
  WHERE m.user_id = auth.uid()
    AND m.status = 'ACTIVE';
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(target_tenant UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_memberships m
    WHERE m.user_id = auth.uid()
      AND m.tenant_id = target_tenant
      AND m.status = 'ACTIVE'
      AND m.role_code = ANY(allowed_roles)
  );
$$;

-- Enable and FORCE RLS across all tenant-scoped tables
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_branches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues FORCE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services FORCE ROW LEVEL SECURITY;
ALTER TABLE public.service_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_variants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_buckets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customer_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_consents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.booking_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_groups FORCE ROW LEVEL SECURITY;
ALTER TABLE public.booking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_intents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.financial_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_ledger_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE public.operational_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_outbox_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_inbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_inbox_events FORCE ROW LEVEL SECURITY;

-- Organizations: members read own tenant; owners/platform admins update
CREATE POLICY org_select_member ON public.organizations
  FOR SELECT TO authenticated
  USING (id IN (SELECT public.current_user_tenant_ids()));

CREATE POLICY org_update_owner ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.has_org_role(id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']))
  WITH CHECK (public.has_org_role(id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']));

-- User profiles: users read/update only own profile
CREATE POLICY profile_select_self ON public.user_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY profile_update_self ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Organization memberships: tenant members read; owners/admins manage
CREATE POLICY membership_select_tenant ON public.organization_memberships
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_user_tenant_ids()));

CREATE POLICY membership_manage_admin ON public.organization_memberships
  FOR ALL TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']))
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']));

-- Generic tenant-isolated policies for business entities
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'partners', 'business_branches', 'venues', 'service_categories',
    'services', 'service_variants', 'inventory_buckets', 'inventory_reservations',
    'customers', 'customer_consents', 'booking_groups', 'booking_items',
    'orders', 'order_items', 'commission_rules', 'reviews', 'operational_tasks',
    'notifications', 'integration_outbox_events', 'integration_inbox_events'
  ]
  LOOP
    EXECUTE format('CREATE POLICY %I_tenant_select ON public.%I FOR SELECT TO authenticated USING (tenant_id IN (SELECT public.current_user_tenant_ids()))', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_tenant_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (tenant_id IN (SELECT public.current_user_tenant_ids()))', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_tenant_update ON public.%I FOR UPDATE TO authenticated USING (tenant_id IN (SELECT public.current_user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.current_user_tenant_ids()))', tbl, tbl);
  END LOOP;
END $$;

-- Delete restricted strictly to owners/managers/admins
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'partners', 'business_branches', 'venues', 'service_categories',
    'services', 'service_variants', 'commission_rules'
  ]
  LOOP
    EXECUTE format('CREATE POLICY %I_tenant_delete ON public.%I FOR DELETE TO authenticated USING (public.has_org_role(tenant_id, ARRAY[''PLATFORM_ADMIN'', ''COMPANY_OWNER'', ''PROPERTY_MANAGER'']))', tbl, tbl);
  END LOOP;
END $$;

-- Financial tables: strictly role-scoped & append-only for ledger/audit
CREATE POLICY payment_intents_select_finance ON public.payment_intents
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'CASHIER']));

CREATE POLICY payment_intents_insert_finance ON public.payment_intents
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT', 'CASHIER']));

CREATE POLICY ledger_select_finance ON public.financial_ledger_entries
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));

CREATE POLICY ledger_insert_finance ON public.financial_ledger_entries
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));

CREATE POLICY settlements_select_finance ON public.settlement_records
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT', 'PARTNER']));

CREATE POLICY settlements_write_finance ON public.settlement_records
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));

CREATE POLICY audit_select_admin ON public.audit_events
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));

CREATE POLICY audit_insert_member ON public.audit_events
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (SELECT public.current_user_tenant_ids()));

-- Revoke direct anonymous access to private tables
REVOKE ALL ON public.customers, public.customer_consents, public.booking_groups,
  public.booking_items, public.orders, public.order_items, public.payment_intents,
  public.financial_ledger_entries, public.settlement_records, public.audit_events,
  public.integration_outbox_events, public.integration_inbox_events
  FROM anon;
