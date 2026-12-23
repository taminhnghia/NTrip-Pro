-- ============================================================================
-- NTRIP PRO — MEGA RELEASE 10 · MIGRATION 0004
-- Database Security Hardening, Repeatable Migration Tracking,
-- Cross-Tenant FK Enforcement & Role/Ownership RLS Refinement
-- Forward-only, additive, zero destructive statements.
-- ============================================================================

-- 1. Repeatable Schema Migration Tracking Table
CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  checksum TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_migrations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.schema_migrations FROM PUBLIC, anon;

DROP POLICY IF EXISTS schema_migrations_read_admin ON public.schema_migrations;
CREATE POLICY schema_migrations_read_admin ON public.schema_migrations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_memberships m
      WHERE m.user_id = auth.uid()
        AND m.status = 'ACTIVE'
        AND m.role_code = 'PLATFORM_ADMIN'
    )
  );

-- Record prior baseline migrations idempotently
INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230001', 'ntrip_pro_foundation'),
  ('202612230002', 'rls_and_security'),
  ('202612230003', 'pilot_constraints_and_triggers'),
  ('202612230004', 'security_hardening_and_tracking')
ON CONFLICT (version) DO NOTHING;

-- 2. Harden SECURITY DEFINER functions with explicit safe search_path (public, pg_temp)
--    and revoke PUBLIC/anon execute privileges
CREATE OR REPLACE FUNCTION public.current_user_tenant_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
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
SET search_path = public, pg_temp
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

REVOKE ALL ON FUNCTION public.current_user_tenant_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_tenant_ids() TO authenticated;

REVOKE ALL ON FUNCTION public.has_org_role(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_org_role(UUID, TEXT[]) TO authenticated;

-- 3. Fix immutable trigger message formatting & protect schema_migrations
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and cannot be modified via %.', TG_TABLE_NAME, TG_OP;
END;
$$;

-- Guard against client-side privilege escalation on organization_memberships
CREATE OR REPLACE FUNCTION public.prevent_self_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.user_id = auth.uid()
     AND NOT public.has_org_role(NEW.tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER'])
  THEN
    RAISE EXCEPTION 'Unauthorized role or membership change rejected for tenant %.', NEW.tenant_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_memberships_no_self_escalation ON public.organization_memberships;
CREATE TRIGGER trg_memberships_no_self_escalation
  BEFORE INSERT OR UPDATE ON public.organization_memberships
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_privilege_escalation();

-- 4. Cross-Tenant Foreign Key Integrity Triggers (prevents referencing records from another tenant)
CREATE OR REPLACE FUNCTION public.enforce_venue_partner_same_tenant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_partner_tenant UUID;
BEGIN
  SELECT tenant_id INTO v_partner_tenant FROM public.partners WHERE id = NEW.partner_id;
  IF v_partner_tenant IS NULL OR v_partner_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Cross-tenant reference rejected: venue.partner_id does not belong to tenant %.', NEW.tenant_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_venues_same_tenant ON public.venues;
CREATE TRIGGER trg_venues_same_tenant
  BEFORE INSERT OR UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.enforce_venue_partner_same_tenant();

CREATE OR REPLACE FUNCTION public.enforce_service_venue_same_tenant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_venue_tenant UUID;
BEGIN
  SELECT tenant_id INTO v_venue_tenant FROM public.venues WHERE id = NEW.venue_id;
  IF v_venue_tenant IS NULL OR v_venue_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Cross-tenant reference rejected: service.venue_id does not belong to tenant %.', NEW.tenant_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_services_same_tenant ON public.services;
CREATE TRIGGER trg_services_same_tenant
  BEFORE INSERT OR UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.enforce_service_venue_same_tenant();

CREATE OR REPLACE FUNCTION public.enforce_booking_item_same_tenant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bg_tenant UUID;
  v_svc_tenant UUID;
BEGIN
  SELECT tenant_id INTO v_bg_tenant FROM public.booking_groups WHERE id = NEW.booking_group_id;
  SELECT tenant_id INTO v_svc_tenant FROM public.services WHERE id = NEW.service_id;
  IF v_bg_tenant IS NULL OR v_bg_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Cross-tenant reference rejected: booking_item.booking_group_id mismatch.';
  END IF;
  IF v_svc_tenant IS NULL OR v_svc_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Cross-tenant reference rejected: booking_item.service_id mismatch.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_items_same_tenant ON public.booking_items;
CREATE TRIGGER trg_booking_items_same_tenant
  BEFORE INSERT OR UPDATE ON public.booking_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_item_same_tenant();

CREATE OR REPLACE FUNCTION public.enforce_order_booking_same_tenant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bg_tenant UUID;
BEGIN
  IF NEW.booking_group_id IS NOT NULL THEN
    SELECT tenant_id INTO v_bg_tenant FROM public.booking_groups WHERE id = NEW.booking_group_id;
    IF v_bg_tenant IS NULL OR v_bg_tenant <> NEW.tenant_id THEN
      RAISE EXCEPTION 'Cross-tenant reference rejected: order.booking_group_id mismatch.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_same_tenant ON public.orders;
CREATE TRIGGER trg_orders_same_tenant
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_booking_same_tenant();

-- 5. Tighten Customer & Staff RLS Policies (prevents CUSTOMER from reading peer tenant rows)
DROP POLICY IF EXISTS customers_tenant_select ON public.customers;
DROP POLICY IF EXISTS customers_tenant_insert ON public.customers;
DROP POLICY IF EXISTS customers_tenant_update ON public.customers;

CREATE POLICY customers_select_scoped ON public.customers
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'CASHIER', 'ACCOUNTANT', 'PARTNER'
    ])
  );

CREATE POLICY customers_insert_scoped ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (
    (auth_user_id = auth.uid() AND tenant_id IN (SELECT public.current_user_tenant_ids()))
    OR public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
  );

CREATE POLICY customers_update_scoped ON public.customers
  FOR UPDATE TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
  )
  WITH CHECK (
    auth_user_id = auth.uid()
    OR public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
  );

DROP POLICY IF EXISTS booking_groups_tenant_select ON public.booking_groups;
DROP POLICY IF EXISTS booking_groups_tenant_insert ON public.booking_groups;
DROP POLICY IF EXISTS booking_groups_tenant_update ON public.booking_groups;

CREATE POLICY booking_groups_select_scoped ON public.booking_groups
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST',
      'CASHIER', 'ACCOUNTANT', 'SERVICE_EMPLOYEE', 'PARTNER'
    ])
    OR EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = booking_groups.customer_id
        AND c.auth_user_id = auth.uid()
    )
  );

CREATE POLICY booking_groups_insert_scoped ON public.booking_groups
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
    OR EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = booking_groups.customer_id
        AND c.auth_user_id = auth.uid()
        AND c.tenant_id = booking_groups.tenant_id
    )
  );

CREATE POLICY booking_groups_update_scoped ON public.booking_groups
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
  )
  WITH CHECK (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER'
    ])
  );

DROP POLICY IF EXISTS orders_tenant_select ON public.orders;
DROP POLICY IF EXISTS orders_tenant_insert ON public.orders;
DROP POLICY IF EXISTS orders_tenant_update ON public.orders;

CREATE POLICY orders_select_scoped ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'CASHIER', 'ACCOUNTANT', 'RECEPTIONIST', 'PARTNER'
    ])
    OR EXISTS (
      SELECT 1 FROM public.booking_groups bg
      JOIN public.customers c ON c.id = bg.customer_id
      WHERE bg.id = orders.booking_group_id
        AND c.auth_user_id = auth.uid()
    )
  );

CREATE POLICY orders_write_staff ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'CASHIER', 'ACCOUNTANT', 'RECEPTIONIST'
    ])
  );

CREATE POLICY orders_update_staff ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'CASHIER', 'ACCOUNTANT'
    ])
  )
  WITH CHECK (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'CASHIER', 'ACCOUNTANT'
    ])
  );

DROP POLICY IF EXISTS operational_tasks_tenant_select ON public.operational_tasks;
DROP POLICY IF EXISTS operational_tasks_tenant_insert ON public.operational_tasks;
DROP POLICY IF EXISTS operational_tasks_tenant_update ON public.operational_tasks;

CREATE POLICY operational_tasks_staff_all ON public.operational_tasks
  FOR ALL TO authenticated
  USING (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'SERVICE_EMPLOYEE', 'PARTNER'
    ])
  )
  WITH CHECK (
    public.has_org_role(tenant_id, ARRAY[
      'PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'SERVICE_EMPLOYEE', 'PARTNER'
    ])
  );

-- 6. Idempotency Payload Registry (detects reused key with modified payload)
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER,
  response_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
  UNIQUE (tenant_id, scope, idempotency_key)
);

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.idempotency_keys FROM PUBLIC, anon;

DROP POLICY IF EXISTS idempotency_keys_staff_read ON public.idempotency_keys;
CREATE POLICY idempotency_keys_staff_read ON public.idempotency_keys
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));
