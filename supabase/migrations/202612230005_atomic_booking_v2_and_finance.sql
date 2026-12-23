-- ============================================================================
-- NTRIP PRO — MEGA RELEASE 10 · MIGRATION 0005
-- Atomic Booking Engine V2, Payment Refunds, Affiliate Commissions &
-- Webhook Replay Protection (strictly real_money_moved = false)
-- ============================================================================

INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230005', 'atomic_booking_v2_and_finance')
ON CONFLICT (version) DO NOTHING;

-- 1. Extend booking_groups with full lifecycle statuses and confirmation policy
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_groups' AND column_name = 'confirmation_policy'
  ) THEN
    ALTER TABLE public.booking_groups
      ADD COLUMN confirmation_policy TEXT NOT NULL DEFAULT 'ALL_OR_NOTHING'
      CHECK (confirmation_policy IN ('ALL_OR_NOTHING', 'PARTIAL_CONFIRMATION'));
  END IF;
END $$;

ALTER TABLE public.booking_groups DROP CONSTRAINT IF EXISTS booking_groups_status_check;
ALTER TABLE public.booking_groups ADD CONSTRAINT booking_groups_status_check CHECK (
  status IN (
    'DRAFT', 'QUOTED', 'HELD', 'CONFIRMED', 'ARRIVED', 'IN_VISIT', 'IN_SERVICE',
    'COMPLETED', 'PARTIALLY_CANCELLED', 'CANCELLED', 'EXPIRED', 'NO_SHOW', 'FAILED'
  )
);

-- 2. Payment Refunds Table (simulated only)
CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  payment_intent_id UUID NOT NULL REFERENCES public.payment_intents(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'VND' CHECK (currency IN ('VND', 'USD', 'CNY', 'JPY')),
  reason TEXT NOT NULL,
  real_money_moved BOOLEAN NOT NULL DEFAULT false CHECK (real_money_moved = false),
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSED_DEMO')),
  requested_by UUID,
  approved_by UUID,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key)
);

ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_refunds FROM PUBLIC, anon;

DROP POLICY IF EXISTS payment_refunds_select_finance ON public.payment_refunds;
CREATE POLICY payment_refunds_select_finance ON public.payment_refunds
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'CASHIER']));

DROP POLICY IF EXISTS payment_refunds_write_finance ON public.payment_refunds;
CREATE POLICY payment_refunds_write_finance ON public.payment_refunds
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT', 'CASHIER']));

-- 3. Affiliate Commissions Table (prevents duplicate payouts)
CREATE TABLE IF NOT EXISTS public.affiliate_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  affiliate_partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  attribution_window_days INTEGER NOT NULL DEFAULT 30 CHECK (attribution_window_days BETWEEN 1 AND 365),
  gross_order_minor BIGINT NOT NULL CHECK (gross_order_minor >= 0),
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  commission_minor BIGINT NOT NULL CHECK (commission_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'VND' CHECK (currency IN ('VND', 'USD', 'CNY', 'JPY')),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REVERSED', 'SETTLED_DEMO')),
  approved_by UUID,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id, affiliate_partner_id),
  UNIQUE (tenant_id, idempotency_key)
);

ALTER TABLE public.affiliate_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_commissions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.affiliate_commissions FROM PUBLIC, anon;

DROP POLICY IF EXISTS affiliate_commissions_select_scoped ON public.affiliate_commissions;
CREATE POLICY affiliate_commissions_select_scoped ON public.affiliate_commissions
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT', 'PARTNER']));

DROP POLICY IF EXISTS affiliate_commissions_write_finance ON public.affiliate_commissions;
CREATE POLICY affiliate_commissions_write_finance ON public.affiliate_commissions
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']));

-- 4. Webhook Replay Protection Registry
CREATE TABLE IF NOT EXISTS public.webhook_replay_guard (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system TEXT NOT NULL,
  nonce_key TEXT NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  UNIQUE (source_system, nonce_key)
);

ALTER TABLE public.webhook_replay_guard ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_replay_guard FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.webhook_replay_guard FROM PUBLIC, anon;

DROP POLICY IF EXISTS webhook_replay_admin_read ON public.webhook_replay_guard;
CREATE POLICY webhook_replay_admin_read ON public.webhook_replay_guard
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships m
      WHERE m.user_id = auth.uid() AND m.status = 'ACTIVE' AND m.role_code = 'PLATFORM_ADMIN'
    )
  );

-- 5. Hardened Atomic Booking Engine V2 Lifecycle RPC
CREATE OR REPLACE FUNCTION public.transition_booking_lifecycle_v2(
  p_booking_group_id UUID,
  p_target_status TEXT,
  p_expected_revision INTEGER,
  p_idempotency_key TEXT,
  p_request_hash TEXT,
  p_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_booking public.booking_groups%ROWTYPE;
  v_existing_idem public.idempotency_keys%ROWTYPE;
  v_allowed BOOLEAN := false;
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'message', 'Authentication required.');
  END IF;

  SELECT * INTO v_booking
  FROM public.booking_groups
  WHERE id = p_booking_group_id
    AND tenant_id IN (SELECT public.current_user_tenant_ids())
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found in caller tenant scope.');
  END IF;

  -- Enforce server-side staff role check for state mutations
  IF NOT public.has_org_role(
    v_booking.tenant_id,
    ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'RECEPTIONIST', 'PARTNER']
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Caller role cannot mutate booking state.');
  END IF;

  -- Check idempotency key + payload hash mismatch
  SELECT * INTO v_existing_idem
  FROM public.idempotency_keys
  WHERE tenant_id = v_booking.tenant_id
    AND scope = 'BOOKING_LIFECYCLE_V2'
    AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing_idem.request_hash <> p_request_hash THEN
      RETURN jsonb_build_object(
        'ok', false,
        'code', 'IDEMPOTENCY_PAYLOAD_MISMATCH',
        'message', 'Idempotency key was previously used with a different request payload.'
      );
    END IF;
    RETURN COALESCE(v_existing_idem.response_payload, jsonb_build_object('ok', true, 'duplicate', true));
  END IF;

  IF v_booking.revision <> p_expected_revision THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CONFLICT_REVISION', 'message', 'Optimistic concurrency revision mismatch.');
  END IF;

  -- Validate allowed lifecycle transitions
  v_allowed := (
    (v_booking.status = 'DRAFT' AND p_target_status IN ('QUOTED', 'HELD', 'CANCELLED')) OR
    (v_booking.status = 'QUOTED' AND p_target_status IN ('HELD', 'CANCELLED', 'EXPIRED')) OR
    (v_booking.status = 'HELD' AND p_target_status IN ('CONFIRMED', 'CANCELLED', 'EXPIRED', 'FAILED')) OR
    (v_booking.status = 'CONFIRMED' AND p_target_status IN ('IN_SERVICE', 'IN_VISIT', 'ARRIVED', 'PARTIALLY_CANCELLED', 'CANCELLED', 'NO_SHOW')) OR
    (v_booking.status IN ('IN_SERVICE', 'IN_VISIT', 'ARRIVED') AND p_target_status IN ('COMPLETED', 'PARTIALLY_CANCELLED')) OR
    (v_booking.status = 'PARTIALLY_CANCELLED' AND p_target_status IN ('IN_SERVICE', 'COMPLETED', 'CANCELLED'))
  );

  IF NOT v_allowed THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_TRANSITION',
      'message', format('Transition from %s to %s is not allowed.', v_booking.status, p_target_status)
    );
  END IF;

  IF v_booking.status = 'HELD' AND p_target_status = 'CONFIRMED'
     AND v_booking.hold_expires_at IS NOT NULL AND v_booking.hold_expires_at < now() THEN
    UPDATE public.booking_groups SET status = 'EXPIRED' WHERE id = v_booking.id;
    RETURN jsonb_build_object('ok', false, 'code', 'HOLD_EXPIRED', 'message', 'Hold expired prior to confirmation.');
  END IF;

  UPDATE public.booking_groups SET status = p_target_status WHERE id = v_booking.id;

  IF p_target_status = 'CONFIRMED' THEN
    UPDATE public.booking_items SET status = 'CONFIRMED' WHERE booking_group_id = v_booking.id AND status = 'HELD';
    UPDATE public.inventory_reservations r
      SET status = 'CONFIRMED', updated_at = now()
      FROM public.booking_items bi
      WHERE r.booking_item_id = bi.id AND bi.booking_group_id = v_booking.id AND r.status = 'HELD';
  ELSIF p_target_status IN ('CANCELLED', 'EXPIRED', 'FAILED') THEN
    UPDATE public.booking_items SET status = 'CANCELLED' WHERE booking_group_id = v_booking.id AND status IN ('HELD', 'CONFIRMED');
    UPDATE public.inventory_buckets b
      SET reserved_capacity = GREATEST(0, b.reserved_capacity - r.quantity)
      FROM public.inventory_reservations r
      JOIN public.booking_items bi ON bi.id = r.booking_item_id
      WHERE b.id = r.bucket_id AND bi.booking_group_id = v_booking.id AND r.status IN ('HELD', 'CONFIRMED');
    UPDATE public.inventory_reservations r
      SET status = CASE WHEN p_target_status = 'EXPIRED' THEN 'EXPIRED' ELSE 'RELEASED' END, updated_at = now()
      FROM public.booking_items bi
      WHERE r.booking_item_id = bi.id AND bi.booking_group_id = v_booking.id AND r.status IN ('HELD', 'CONFIRMED');
  END IF;

  -- Append immutable audit trail
  INSERT INTO public.audit_events (tenant_id, actor_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_booking.tenant_id,
    auth.uid(),
    'SERVER_RPC_V2',
    format('BOOKING_%s', p_target_status),
    'booking_group',
    v_booking.id::text,
    jsonb_build_object(
      'previousStatus', v_booking.status,
      'targetStatus', p_target_status,
      'reason', p_reason,
      'idempotencyKey', p_idempotency_key
    )
  );

  -- Append integration outbox event atomically
  INSERT INTO public.integration_outbox_events (
    tenant_id, event_id, event_type, target_system, correlation_id, idempotency_key, payload, status
  )
  VALUES (
    v_booking.tenant_id,
    gen_random_uuid()::text,
    CASE
      WHEN p_target_status = 'CONFIRMED' THEN 'booking.confirmed'
      WHEN p_target_status IN ('CANCELLED', 'EXPIRED') THEN 'booking.cancelled'
      ELSE 'fulfillment.updated'
    END,
    'NTRIP_MARKETPLACE',
    p_idempotency_key,
    format('outbox:%s:%s', v_booking.id::text, p_idempotency_key),
    jsonb_build_object('bookingGroupId', v_booking.id, 'status', p_target_status, 'revision', v_booking.revision + 1),
    'PENDING'
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  v_result := jsonb_build_object(
    'ok', true,
    'booking_id', v_booking.id,
    'previous_status', v_booking.status,
    'status', p_target_status,
    'revision', v_booking.revision + 1,
    'duplicate', false
  );

  INSERT INTO public.idempotency_keys (tenant_id, scope, idempotency_key, request_hash, response_status, response_payload)
  VALUES (v_booking.tenant_id, 'BOOKING_LIFECYCLE_V2', p_idempotency_key, p_request_hash, 200, v_result);

  RETURN v_result;
END;
$$;

-- Re-harden backward-compatible confirm_booking_atomic RPC to delegate safely
CREATE OR REPLACE FUNCTION public.confirm_booking_atomic(
  p_booking_group_id UUID,
  p_expected_revision INTEGER,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN public.transition_booking_lifecycle_v2(
    p_booking_group_id,
    'CONFIRMED',
    p_expected_revision,
    p_idempotency_key,
    md5(format('%s|CONFIRMED|%s', p_booking_group_id::text, p_expected_revision::text)),
    'Confirmed via confirm_booking_atomic'
  );
END;
$$;

-- Batch release expired holds safely
CREATE OR REPLACE FUNCTION public.release_expired_holds_v2(p_limit INTEGER DEFAULT 100)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER := 0;
  v_rec RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'message', 'Authentication required.');
  END IF;

  FOR v_rec IN
    SELECT id, tenant_id, revision
    FROM public.booking_groups
    WHERE status = 'HELD'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at < now()
      AND tenant_id IN (SELECT public.current_user_tenant_ids())
      AND public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER'])
    ORDER BY hold_expires_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 500))
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.transition_booking_lifecycle_v2(
      v_rec.id,
      'EXPIRED',
      v_rec.revision,
      format('expire:%s:%s', v_rec.id::text, v_rec.revision::text),
      md5(format('%s|EXPIRED|%s', v_rec.id::text, v_rec.revision::text)),
      'Automatic hold expiration sweep'
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'released_count', v_count);
END;
$$;

-- Restrict RPC execution privileges explicitly
REVOKE ALL ON FUNCTION public.transition_booking_lifecycle_v2(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_booking_lifecycle_v2(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_booking_atomic(UUID, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_booking_atomic(UUID, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.release_expired_holds_v2(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_expired_holds_v2(INTEGER) TO authenticated;
