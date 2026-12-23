-- ============================================================================
-- NTRIP PRO — RELEASE 13 · MIGRATION 0008
-- Durable Unique payOS Order Code Sequence RPC, Reconciler & Expiry Consistency,
-- Manual Refund Tracking (matching actual payOS v2 capability), and RLS Hardening
-- Forward-only, additive, zero destructive table removals.
-- ============================================================================

INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230008', 'release13_supabase_keys_and_go_live')
ON CONFLICT (version) DO NOTHING;

-- 1. Ensure durable positive integer sequence exists and expose via service-role RPC
CREATE SEQUENCE IF NOT EXISTS public.payos_order_code_seq START WITH 100000001 INCREMENT BY 1 NO CYCLE;

CREATE OR REPLACE FUNCTION public.allocate_payos_order_code()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code BIGINT;
BEGIN
  v_code := nextval('public.payos_order_code_seq');
  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.allocate_payos_order_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_payos_order_code() TO service_role;

-- 2. Extend payment_refunds honestly for manual bank/portal refunds (payOS v2 has no auto-refund API)
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_real_money_moved_check;
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_status_check;
ALTER TABLE public.payment_refunds ADD CONSTRAINT payment_refunds_status_check CHECK (
  status IN (
    'REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSED_DEMO',
    'MANUAL_PENDING_BANK', 'MANUAL_REFUNDED'
  )
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_refunds' AND column_name = 'provider_capability'
  ) THEN
    ALTER TABLE public.payment_refunds
      ADD COLUMN provider_capability TEXT NOT NULL DEFAULT 'MANUAL_BANK_TRANSFER_ONLY'
      CHECK (provider_capability IN ('MANUAL_BANK_TRANSFER_ONLY', 'DEMO_SIMULATED'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_refunds' AND column_name = 'refund_reference'
  ) THEN
    ALTER TABLE public.payment_refunds ADD COLUMN refund_reference TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_refunds' AND column_name = 'processed_at'
  ) THEN
    ALTER TABLE public.payment_refunds ADD COLUMN processed_at TIMESTAMPTZ;
  END IF;
END $$;

-- 3. Harden reconcile_payos_webhook_tx:
--    - rejects non-positive amounts
--    - treats cancelled/expired payment_intents as LATE_PAYMENT_EXCEPTION
--    - keeps payment_intents.real_money_moved aligned with ledger entries
CREATE OR REPLACE FUNCTION public.reconcile_payos_webhook_tx(
  p_event_id UUID,
  p_provider_order_code BIGINT,
  p_amount_minor BIGINT,
  p_currency TEXT,
  p_provider_code TEXT,
  p_reference TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_intent public.payment_intents%ROWTYPE;
  v_booking public.booking_groups%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_hold_expired BOOLEAN := false;
  v_voucher_code TEXT;
  v_result_status TEXT;
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    UPDATE public.payos_webhook_events
      SET processing_status = 'AMOUNT_MISMATCH', amount_matched = false,
          last_error = 'INVALID_NON_POSITIVE_AMOUNT', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'AMOUNT_MISMATCH');
  END IF;

  SELECT * INTO v_intent
  FROM public.payment_intents
  WHERE provider_order_code = p_provider_order_code
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.payos_webhook_events
      SET processing_status = 'FAILED', last_error = 'PAYMENT_INTENT_NOT_FOUND', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'PAYMENT_INTENT_NOT_FOUND');
  END IF;

  IF v_intent.status = 'PAID' THEN
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'DUPLICATE', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', true, 'status', 'DUPLICATE', 'payment_intent_id', v_intent.id);
  END IF;

  IF upper(v_intent.currency) <> upper(COALESCE(p_currency, 'VND')) THEN
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'CURRENCY_MISMATCH',
          amount_matched = false, last_error = 'CURRENCY_MISMATCH', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'CURRENCY_MISMATCH');
  END IF;

  IF p_amount_minor < v_intent.amount_minor THEN
    UPDATE public.payment_intents
      SET status = 'PARTIALLY_PAID', paid_amount_minor = v_intent.paid_amount_minor + p_amount_minor, updated_at = now()
      WHERE id = v_intent.id;
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'PARTIAL_PAYMENT',
          amount_matched = false, last_error = 'PARTIAL_PAYMENT_RECEIVED', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'PARTIAL_PAYMENT');
  END IF;

  IF p_amount_minor > v_intent.amount_minor THEN
    UPDATE public.payment_intents
      SET status = 'OVERPAID', paid_amount_minor = p_amount_minor,
          real_money_moved = (v_intent.provider_mode = 'PAYOS_LIVE'),
          paid_at = now(), updated_at = now()
      WHERE id = v_intent.id;
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'OVERPAYMENT_EXCEPTION',
          amount_matched = false, last_error = 'OVERPAYMENT_REQUIRES_REVIEW', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'OVERPAYMENT_EXCEPTION');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_intent.order_id FOR UPDATE;
  IF v_intent.booking_group_id IS NOT NULL THEN
    SELECT * INTO v_booking FROM public.booking_groups WHERE id = v_intent.booking_group_id FOR UPDATE;
  END IF;

  -- Guard against cancelled/expired intent or expired booking hold independently of cron
  v_hold_expired := (v_intent.status IN ('CANCELLED', 'EXPIRED'));
  IF v_booking.id IS NOT NULL THEN
    v_hold_expired := v_hold_expired OR (
      v_booking.status IN ('EXPIRED', 'CANCELLED')
      OR (v_booking.status = 'HELD' AND v_booking.hold_expires_at IS NOT NULL AND v_booking.hold_expires_at < now())
    );
  END IF;

  IF v_hold_expired THEN
    UPDATE public.payment_intents
      SET status = 'LATE_PAYMENT_EXCEPTION',
          paid_amount_minor = p_amount_minor,
          real_money_moved = (v_intent.provider_mode = 'PAYOS_LIVE'),
          paid_at = now(), updated_at = now()
      WHERE id = v_intent.id;
    IF v_booking.id IS NOT NULL AND v_booking.status = 'HELD' THEN
      UPDATE public.booking_groups SET status = 'EXPIRED', updated_at = now() WHERE id = v_booking.id;
    END IF;
    IF v_order.id IS NOT NULL AND v_order.status = 'HELD' THEN
      UPDATE public.orders SET status = 'EXPIRED', updated_at = now() WHERE id = v_order.id;
    END IF;
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'LATE_PAYMENT_EXCEPTION',
          amount_matched = true, last_error = 'HOLD_OR_INTENT_EXPIRED_MANUAL_REVIEW', processed_at = now()
      WHERE id = p_event_id;
    INSERT INTO public.audit_events (tenant_id, actor_role, action, entity_type, entity_id, payload)
    VALUES (v_intent.tenant_id, 'PAYOS_WEBHOOK', 'LATE_PAYMENT_EXCEPTION', 'payment_intent', v_intent.id::text,
      jsonb_build_object('orderCode', p_provider_order_code, 'reference', p_reference, 'amountMinor', p_amount_minor));
    RETURN jsonb_build_object('ok', false, 'status', 'LATE_PAYMENT_EXCEPTION', 'payment_intent_id', v_intent.id);
  END IF;

  UPDATE public.payment_intents
    SET status = 'PAID',
        paid_amount_minor = p_amount_minor,
        real_money_moved = (v_intent.provider_mode = 'PAYOS_LIVE'),
        paid_at = now(), updated_at = now()
    WHERE id = v_intent.id;

  IF v_order.id IS NOT NULL AND v_order.status = 'HELD' THEN
    UPDATE public.orders SET status = 'CONFIRMED', updated_at = now() WHERE id = v_order.id;
  END IF;

  IF v_booking.id IS NOT NULL AND v_booking.status = 'HELD' THEN
    UPDATE public.booking_groups SET status = 'CONFIRMED', updated_at = now() WHERE id = v_booking.id;
    UPDATE public.booking_items SET status = 'CONFIRMED' WHERE booking_group_id = v_booking.id AND status = 'HELD';
    UPDATE public.inventory_reservations r
      SET status = 'CONFIRMED', updated_at = now()
      FROM public.booking_items bi
      WHERE r.booking_item_id = bi.id AND bi.booking_group_id = v_booking.id AND r.status = 'HELD';

    v_voucher_code := format('NTV-%s', upper(substring(replace(v_booking.id::text, '-', ''), 1, 10)));
    INSERT INTO public.booking_vouchers (tenant_id, booking_group_id, voucher_code, status)
    VALUES (v_booking.tenant_id, v_booking.id, v_voucher_code, 'ISSUED')
    ON CONFLICT (voucher_code) DO NOTHING;
  END IF;

  INSERT INTO public.financial_ledger_entries (
    tenant_id, order_id, idempotency_key, account_code, entry_side, amount_minor, currency, real_money_moved, memo
  )
  VALUES (
    v_intent.tenant_id,
    v_intent.order_id,
    format('payos:%s:%s', p_provider_order_code, p_reference),
    'CUSTOMER_PAYMENT_CLEARING',
    'CREDIT',
    p_amount_minor,
    upper(v_intent.currency),
    (v_intent.provider_mode = 'PAYOS_LIVE'),
    format('Verified payOS webhook ref=%s', p_reference)
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  INSERT INTO public.audit_events (tenant_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_intent.tenant_id,
    'PAYOS_WEBHOOK',
    'PAYMENT_CONFIRMED',
    'payment_intent',
    v_intent.id::text,
    jsonb_build_object('orderCode', p_provider_order_code, 'reference', p_reference, 'amountMinor', p_amount_minor, 'providerCode', p_provider_code)
  );

  INSERT INTO public.integration_outbox_events (
    tenant_id, event_id, event_type, target_system, correlation_id, idempotency_key, payload, status
  )
  VALUES (
    v_intent.tenant_id,
    gen_random_uuid()::text,
    'booking.confirmed',
    'NTRIP_MARKETPLACE',
    p_reference,
    format('payos-outbox:%s:%s', p_provider_order_code, p_reference),
    jsonb_build_object('paymentIntentId', v_intent.id, 'bookingGroupId', v_intent.booking_group_id, 'orderId', v_intent.order_id, 'voucherCode', v_voucher_code, 'amountMinor', p_amount_minor),
    'PENDING'
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  INSERT INTO public.notification_deliveries (
    tenant_id, channel, template_code, locale, idempotency_key, recipient_masked, status
  )
  VALUES (
    v_intent.tenant_id,
    'EMAIL_RESEND',
    'payment_confirmation',
    'vi',
    format('notif-paid:%s', v_intent.id::text),
    'booking-customer',
    'QUEUED'
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  v_result_status := 'PROCESSED';
  UPDATE public.payos_webhook_events
    SET payment_intent_id = v_intent.id, amount_matched = true, processing_status = v_result_status, processed_at = now()
    WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'status', v_result_status,
    'payment_intent_id', v_intent.id,
    'booking_group_id', v_intent.booking_group_id,
    'voucher_code', v_voucher_code
  );
END;
$$;

-- 4. Keep orders consistent with booking_groups inside expire_holds_worker_tx
CREATE OR REPLACE FUNCTION public.expire_holds_worker_tx(p_limit INTEGER DEFAULT 100)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rec RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_rec IN
    SELECT id, tenant_id
    FROM public.booking_groups
    WHERE status = 'HELD'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at < now()
    ORDER BY hold_expires_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 500))
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.booking_groups SET status = 'EXPIRED', updated_at = now() WHERE id = v_rec.id;
    UPDATE public.orders SET status = 'EXPIRED', updated_at = now()
      WHERE booking_group_id = v_rec.id AND status = 'HELD';
    UPDATE public.booking_items SET status = 'CANCELLED' WHERE booking_group_id = v_rec.id AND status = 'HELD';
    UPDATE public.inventory_buckets b
      SET reserved_capacity = GREATEST(0, b.reserved_capacity - r.quantity)
      FROM public.inventory_reservations r
      JOIN public.booking_items bi ON bi.id = r.booking_item_id
      WHERE b.id = r.bucket_id AND bi.booking_group_id = v_rec.id AND r.status = 'HELD';
    UPDATE public.inventory_reservations r
      SET status = 'EXPIRED', updated_at = now()
      FROM public.booking_items bi
      WHERE r.booking_item_id = bi.id AND bi.booking_group_id = v_rec.id AND r.status = 'HELD';
    UPDATE public.payment_intents
      SET status = 'EXPIRED', updated_at = now()
      WHERE booking_group_id = v_rec.id AND status IN ('PENDING', 'AWAITING_PAYMENT');
    v_released := v_released + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'released_count', v_released);
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_payos_webhook_tx(UUID, BIGINT, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_holds_worker_tx(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_payos_webhook_tx(UUID, BIGINT, BIGINT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_holds_worker_tx(INTEGER) TO service_role;

-- 5. Defense-in-depth REVOKE anonymous access on private operational/identity tables
REVOKE ALL ON public.organization_memberships, public.user_profiles,
  public.commission_rules, public.inventory_reservations,
  public.operational_tasks, public.notifications
  FROM PUBLIC, anon;
