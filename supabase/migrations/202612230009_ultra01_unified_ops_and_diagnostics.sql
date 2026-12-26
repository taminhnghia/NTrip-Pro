-- ============================================================================
-- NTRIP PRO — ULTRA ENGINEERING RELEASE 01 · MIGRATION 0009
-- Setup Verification Runs (Wizard V4 Evidence), Verified Manual Refund Guard,
-- Server-Authoritative Consumer Hold RPC (NTrip v1.2), and Query Indexes
-- Forward-only, additive, zero destructive table removals.
-- ============================================================================

INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230009', 'ultra01_unified_ops_and_diagnostics')
ON CONFLICT (version) DO NOTHING;

-- 1. Sanitized Setup Verification Evidence Log (System Setup Wizard V4)
CREATE TABLE IF NOT EXISTS public.setup_verification_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  mode TEXT NOT NULL CHECK (mode IN ('DEMO', 'CONNECTED_PILOT', 'PRODUCTION')),
  overall_status TEXT NOT NULL CHECK (
    overall_status IN ('NOT_CONFIGURED', 'CONFIGURED', 'VERIFYING', 'VERIFIED', 'ERROR', 'BLOCKED', 'NOT_APPLICABLE')
  ),
  checks_sanitized JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_env_vars JSONB NOT NULL DEFAULT '[]'::jsonb,
  migration_versions_found JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.setup_verification_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.setup_verification_runs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.setup_verification_runs FROM PUBLIC, anon;

DROP POLICY IF EXISTS setup_verification_runs_admin_read ON public.setup_verification_runs;
CREATE POLICY setup_verification_runs_admin_read ON public.setup_verification_runs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships m
      WHERE m.user_id = auth.uid()
        AND m.status = 'ACTIVE'
        AND m.role_code = 'PLATFORM_ADMIN'
    )
  );

-- 2. Enforce real bank reference evidence before marking a manual refund completed
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_manual_evidence_check;
ALTER TABLE public.payment_refunds ADD CONSTRAINT payment_refunds_manual_evidence_check CHECK (
  status <> 'MANUAL_REFUNDED'
  OR (refund_reference IS NOT NULL AND length(trim(refund_reference)) >= 4 AND processed_at IS NOT NULL)
);

-- 3. Service-Role Atomic Manual Refund Completion RPC
CREATE OR REPLACE FUNCTION public.complete_manual_refund_tx(
  p_refund_id UUID,
  p_actor_id UUID,
  p_refund_reference TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ref public.payment_refunds%ROWTYPE;
  v_clean_ref TEXT := trim(COALESCE(p_refund_reference, ''));
BEGIN
  IF length(v_clean_ref) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REFUND_EVIDENCE_REQUIRED', 'message', 'Verified bank refund reference (>=4 chars) is required.');
  END IF;

  SELECT * INTO v_ref FROM public.payment_refunds WHERE id = p_refund_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  END IF;

  IF v_ref.status = 'MANUAL_REFUNDED' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', v_ref.status, 'refund_reference', v_ref.refund_reference);
  END IF;

  IF v_ref.status NOT IN ('MANUAL_PENDING_BANK', 'APPROVED') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_REFUND_TRANSITION', 'status', v_ref.status);
  END IF;

  UPDATE public.payment_refunds
    SET status = 'MANUAL_REFUNDED',
        refund_reference = v_clean_ref,
        approved_by = COALESCE(approved_by, p_actor_id),
        real_money_moved = true,
        processed_at = now(),
        updated_at = now()
    WHERE id = v_ref.id;

  -- Append immutable debit ledger entry (idempotent)
  INSERT INTO public.financial_ledger_entries (
    tenant_id, order_id, idempotency_key, account_code, entry_side, amount_minor, currency, real_money_moved, actor_id, memo
  )
  VALUES (
    v_ref.tenant_id,
    v_ref.order_id,
    format('manual-refund:%s', v_ref.id::text),
    'CUSTOMER_REFUND_CLEARING',
    'DEBIT',
    v_ref.amount_minor,
    upper(v_ref.currency),
    true,
    p_actor_id,
    format('Verified manual bank refund ref=%s', v_clean_ref)
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  -- Mark linked payment_intent REFUNDED when full paid amount is refunded
  UPDATE public.payment_intents pi
    SET status = 'REFUNDED', updated_at = now()
    WHERE pi.id = v_ref.payment_intent_id
      AND pi.paid_amount_minor <= (
        SELECT COALESCE(SUM(r.amount_minor), 0)
        FROM public.payment_refunds r
        WHERE r.payment_intent_id = pi.id AND r.status = 'MANUAL_REFUNDED'
      );

  INSERT INTO public.audit_events (tenant_id, actor_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_ref.tenant_id, p_actor_id, 'FINANCE_ACTOR', 'MANUAL_REFUND_COMPLETED', 'payment_refund', v_ref.id::text,
    jsonb_build_object('refundReference', v_clean_ref, 'amountMinor', v_ref.amount_minor, 'currency', v_ref.currency)
  );

  INSERT INTO public.notification_deliveries (
    tenant_id, channel, template_code, locale, idempotency_key, recipient_masked, status
  )
  VALUES (
    v_ref.tenant_id, 'EMAIL_RESEND', 'refund_confirmation', 'vi',
    format('notif-refund:%s', v_ref.id::text), 'booking-customer', 'QUEUED'
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'refund_id', v_ref.id, 'status', 'MANUAL_REFUNDED', 'refund_reference', v_clean_ref);
END;
$$;

REVOKE ALL ON FUNCTION public.complete_manual_refund_tx(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_manual_refund_tx(UUID, UUID, TEXT) TO service_role;

-- 4. Service-Role Atomic Consumer Booking Hold RPC (NTrip v1.2)
--    Server-authoritative pricing, explicit published/active guards, row-level capacity lock
CREATE OR REPLACE FUNCTION public.create_booking_hold_v3_tx(
  p_service_id UUID,
  p_variant_id UUID,
  p_auth_user_id UUID,
  p_customer_name TEXT,
  p_customer_email TEXT,
  p_slot_start TIMESTAMPTZ,
  p_slot_end TIMESTAMPTZ,
  p_quantity INTEGER,
  p_idempotency_key TEXT,
  p_hold_minutes INTEGER DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_svc public.services%ROWTYPE;
  v_venue public.venues%ROWTYPE;
  v_org public.organizations%ROWTYPE;
  v_variant_delta BIGINT := 0;
  v_unit_price BIGINT;
  v_total_minor BIGINT;
  v_existing public.booking_groups%ROWTYPE;
  v_bucket public.inventory_buckets%ROWTYPE;
  v_customer_id UUID;
  v_booking_id UUID;
  v_item_id UUID;
  v_order_id UUID;
  v_hold_expires TIMESTAMPTZ := now() + make_interval(mins => GREATEST(5, LEAST(p_hold_minutes, 60)));
  v_number TEXT;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 100 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_QUANTITY');
  END IF;
  IF p_slot_end <= p_slot_start THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_SLOT_RANGE');
  END IF;

  SELECT * INTO v_svc FROM public.services WHERE id = p_service_id AND active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SERVICE_NOT_AVAILABLE');
  END IF;

  SELECT * INTO v_venue FROM public.venues WHERE id = v_svc.venue_id AND published = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VENUE_NOT_PUBLISHED');
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = v_svc.tenant_id AND status = 'ACTIVE';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'BUSINESS_INELIGIBLE');
  END IF;

  -- Idempotency check (same tenant + key)
  SELECT * INTO v_existing
  FROM public.booking_groups
  WHERE tenant_id = v_svc.tenant_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true, 'duplicate', true,
      'booking_id', v_existing.id,
      'booking_number', v_existing.booking_number,
      'status', v_existing.status,
      'net_total_minor', v_existing.net_total_minor,
      'currency', v_existing.currency,
      'hold_expires_at', v_existing.hold_expires_at
    );
  END IF;

  IF p_variant_id IS NOT NULL THEN
    SELECT COALESCE(price_delta_minor, 0) INTO v_variant_delta
    FROM public.service_variants
    WHERE id = p_variant_id AND service_id = v_svc.id AND active = true;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'VARIANT_NOT_AVAILABLE');
    END IF;
  END IF;

  -- Lock matching inventory bucket row to prevent concurrent overselling
  SELECT * INTO v_bucket
  FROM public.inventory_buckets
  WHERE tenant_id = v_svc.tenant_id
    AND venue_id = v_svc.venue_id
    AND slot_start <= p_slot_start
    AND slot_end >= p_slot_end
  ORDER BY (total_capacity - reserved_capacity) DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NO_INVENTORY_BUCKET');
  END IF;

  IF (v_bucket.total_capacity - v_bucket.reserved_capacity) < p_quantity THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_CAPACITY', 'remaining', v_bucket.total_capacity - v_bucket.reserved_capacity);
  END IF;

  v_unit_price := GREATEST(0, v_svc.base_price_minor + v_variant_delta);
  v_total_minor := v_unit_price * p_quantity;

  -- Resolve or create customer scoped to tenant + auth_user_id
  SELECT id INTO v_customer_id
  FROM public.customers
  WHERE tenant_id = v_svc.tenant_id AND auth_user_id = p_auth_user_id
  LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (tenant_id, auth_user_id, full_name, email, preferred_locale)
    VALUES (v_svc.tenant_id, p_auth_user_id, COALESCE(NULLIF(trim(p_customer_name), ''), 'Customer'), p_customer_email, v_org.default_locale)
    RETURNING id INTO v_customer_id;
  END IF;

  v_number := format('NT-%s', upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8)));

  INSERT INTO public.booking_groups (
    tenant_id, venue_id, customer_id, booking_number, idempotency_key,
    status, currency, subtotal_minor, discount_minor, net_total_minor, deposit_required_minor, hold_expires_at
  )
  VALUES (
    v_svc.tenant_id, v_svc.venue_id, v_customer_id, v_number, p_idempotency_key,
    'HELD', upper(v_svc.currency), v_total_minor, 0, v_total_minor, v_total_minor, v_hold_expires
  )
  RETURNING id INTO v_booking_id;

  INSERT INTO public.booking_items (
    tenant_id, booking_group_id, service_id, variant_id, start_at, end_at, quantity, unit_price_minor, net_price_minor, status
  )
  VALUES (
    v_svc.tenant_id, v_booking_id, v_svc.id, p_variant_id, p_slot_start, p_slot_end, p_quantity, v_unit_price, v_total_minor, 'HELD'
  )
  RETURNING id INTO v_item_id;

  UPDATE public.inventory_buckets
    SET reserved_capacity = reserved_capacity + p_quantity, updated_at = now()
    WHERE id = v_bucket.id;

  INSERT INTO public.inventory_reservations (
    tenant_id, bucket_id, booking_item_id, quantity, status, hold_expires_at, idempotency_key
  )
  VALUES (
    v_svc.tenant_id, v_bucket.id, v_item_id, p_quantity, 'HELD', v_hold_expires,
    format('resv:%s', p_idempotency_key)
  );

  INSERT INTO public.orders (
    tenant_id, booking_group_id, order_number, idempotency_key, currency, gross_total_minor, discount_total_minor, net_total_minor, status
  )
  VALUES (
    v_svc.tenant_id, v_booking_id, format('ORD-%s', substring(v_number, 4)), p_idempotency_key,
    upper(v_svc.currency), v_total_minor, 0, v_total_minor, 'HELD'
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.audit_events (tenant_id, actor_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_svc.tenant_id, p_auth_user_id, 'CUSTOMER', 'CONSUMER_HOLD_CREATED', 'booking_group', v_booking_id::text,
    jsonb_build_object('serviceId', v_svc.id, 'quantity', p_quantity, 'netTotalMinor', v_total_minor, 'currency', upper(v_svc.currency))
  );

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'booking_id', v_booking_id,
    'order_id', v_order_id,
    'booking_number', v_number,
    'status', 'HELD',
    'net_total_minor', v_total_minor,
    'currency', upper(v_svc.currency),
    'hold_expires_at', v_hold_expires
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_hold_v3_tx(UUID, UUID, UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_booking_hold_v3_tx(UUID, UUID, UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TEXT, INTEGER) TO service_role;

-- 5. Performance indexes for discovery, hold sweeps, retries, and cleanup
CREATE INDEX IF NOT EXISTS idx_venues_published_city ON public.venues (published, city, tenant_id);
CREATE INDEX IF NOT EXISTS idx_services_active_venue ON public.services (active, venue_id, currency, base_price_minor);
CREATE INDEX IF NOT EXISTS idx_booking_groups_hold_sweep ON public.booking_groups (status, hold_expires_at) WHERE status = 'HELD';
CREATE INDEX IF NOT EXISTS idx_payos_webhook_retry ON public.payos_webhook_events (processing_status, attempts, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_media_assets_orphaned ON public.media_assets (orphaned, created_at) WHERE orphaned = true;
CREATE INDEX IF NOT EXISTS idx_setup_verification_recent ON public.setup_verification_runs (created_at DESC);
