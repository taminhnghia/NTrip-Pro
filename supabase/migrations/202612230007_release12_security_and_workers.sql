-- ============================================================================
-- NTRIP PRO — RELEASE 12 · MIGRATION 0007
-- Final Security Hotfix: Live Payment Intents, Atomic payOS Reconciliation RPC,
-- Booking Vouchers, Service-Role Worker Locks & Hold Expiry Enforcement
-- Forward-only, additive, zero destructive table removals.
-- ============================================================================

INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230007', 'release12_security_and_workers')
ON CONFLICT (version) DO NOTHING;

-- 1. Upgrade payment_intents for authoritative server-side live/test payments
ALTER TABLE public.payment_intents DROP CONSTRAINT IF EXISTS payment_intents_provider_mode_check;
ALTER TABLE public.payment_intents ADD CONSTRAINT payment_intents_provider_mode_check CHECK (
  provider_mode IN ('DEMO_SIMULATED', 'PAYOS_TEST', 'PAYOS_LIVE', 'MANUAL_BANK', 'CASH_OFFLINE')
);

ALTER TABLE public.payment_intents DROP CONSTRAINT IF EXISTS payment_intents_real_money_moved_check;
ALTER TABLE public.payment_intents ADD CONSTRAINT payment_intents_real_money_moved_check CHECK (
  (provider_mode = 'DEMO_SIMULATED' AND real_money_moved = false) OR
  (provider_mode IN ('PAYOS_TEST', 'PAYOS_LIVE', 'MANUAL_BANK', 'CASH_OFFLINE'))
);

ALTER TABLE public.payment_intents DROP CONSTRAINT IF EXISTS payment_intents_status_check;
ALTER TABLE public.payment_intents ADD CONSTRAINT payment_intents_status_check CHECK (
  status IN (
    'PENDING', 'AWAITING_PAYMENT', 'SIMULATED', 'PAID', 'PARTIALLY_PAID',
    'OVERPAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'LATE_PAYMENT_EXCEPTION',
    'REFUNDED_DEMO', 'REFUNDED'
  )
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='booking_group_id') THEN
    ALTER TABLE public.payment_intents ADD COLUMN booking_group_id UUID REFERENCES public.booking_groups(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='provider_code') THEN
    ALTER TABLE public.payment_intents ADD COLUMN provider_code TEXT NOT NULL DEFAULT 'DEMO_SIMULATED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='provider_order_code') THEN
    ALTER TABLE public.payment_intents ADD COLUMN provider_order_code BIGINT UNIQUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='provider_payment_link_id') THEN
    ALTER TABLE public.payment_intents ADD COLUMN provider_payment_link_id TEXT UNIQUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='checkout_url') THEN
    ALTER TABLE public.payment_intents ADD COLUMN checkout_url TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='qr_code') THEN
    ALTER TABLE public.payment_intents ADD COLUMN qr_code TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='paid_amount_minor') THEN
    ALTER TABLE public.payment_intents ADD COLUMN paid_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (paid_amount_minor >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='expires_at') THEN
    ALTER TABLE public.payment_intents ADD COLUMN expires_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='paid_at') THEN
    ALTER TABLE public.payment_intents ADD COLUMN paid_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='cancelled_at') THEN
    ALTER TABLE public.payment_intents ADD COLUMN cancelled_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payment_intents' AND column_name='created_by') THEN
    ALTER TABLE public.payment_intents ADD COLUMN created_by UUID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payment_intents_booking_status
  ON public.payment_intents (tenant_id, booking_group_id, status);

-- 2. Allow real accounting postings in financial_ledger_entries while keeping append-only immutability
ALTER TABLE public.financial_ledger_entries DROP CONSTRAINT IF EXISTS financial_ledger_entries_real_money_moved_check;

-- 3. Allow real transactional email channel on notifications
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_channel_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_channel_check CHECK (
  channel IN ('IN_APP', 'EMAIL_SIMULATED', 'EMAIL_RESEND', 'SMS_SIMULATED', 'PUSH_SIMULATED')
);

-- 4. Extend payos_webhook_events for retry/backoff, linkage, and probe handling
ALTER TABLE public.payos_webhook_events DROP CONSTRAINT IF EXISTS payos_webhook_events_processing_status_check;
ALTER TABLE public.payos_webhook_events ADD CONSTRAINT payos_webhook_events_processing_status_check CHECK (
  processing_status IN (
    'RECEIVED', 'PROCESSED', 'DUPLICATE', 'PROBE_VERIFIED', 'PARTIAL_PAYMENT',
    'OVERPAYMENT_EXCEPTION', 'AMOUNT_MISMATCH', 'CURRENCY_MISMATCH',
    'LATE_PAYMENT_EXCEPTION', 'INVALID_SIGNATURE', 'FAILED', 'DEAD_LETTER'
  )
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payos_webhook_events' AND column_name='payment_intent_id') THEN
    ALTER TABLE public.payos_webhook_events ADD COLUMN payment_intent_id UUID REFERENCES public.payment_intents(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payos_webhook_events' AND column_name='attempts') THEN
    ALTER TABLE public.payos_webhook_events ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payos_webhook_events' AND column_name='next_retry_at') THEN
    ALTER TABLE public.payos_webhook_events ADD COLUMN next_retry_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payos_webhook_events' AND column_name='last_error') THEN
    ALTER TABLE public.payos_webhook_events ADD COLUMN last_error TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payos_webhook_events' AND column_name='is_probe') THEN
    ALTER TABLE public.payos_webhook_events ADD COLUMN is_probe BOOLEAN NOT NULL DEFAULT false;
  END IF;
END $$;

-- 5. Extend scheduled_job_runs for lease lock expiry, retries, and metrics
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='scheduled_job_runs' AND column_name='lock_expires_at') THEN
    ALTER TABLE public.scheduled_job_runs ADD COLUMN lock_expires_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='scheduled_job_runs' AND column_name='attempt_count') THEN
    ALTER TABLE public.scheduled_job_runs ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='scheduled_job_runs' AND column_name='next_retry_at') THEN
    ALTER TABLE public.scheduled_job_runs ADD COLUMN next_retry_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='scheduled_job_runs' AND column_name='metrics') THEN
    ALTER TABLE public.scheduled_job_runs ADD COLUMN metrics JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- 6. Server-Issued Booking Vouchers Table
CREATE TABLE IF NOT EXISTS public.booking_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  booking_group_id UUID NOT NULL REFERENCES public.booking_groups(id) ON DELETE RESTRICT,
  voucher_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'REDEEMED', 'CANCELLED', 'EXPIRED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.booking_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_vouchers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_vouchers FROM PUBLIC, anon;

DROP POLICY IF EXISTS booking_vouchers_read_scoped ON public.booking_vouchers;
CREATE POLICY booking_vouchers_read_scoped ON public.booking_vouchers
  FOR SELECT TO authenticated
  USING (
    tenant_id IN (SELECT public.current_user_tenant_ids())
    OR EXISTS (
      SELECT 1 FROM public.booking_groups bg
      JOIN public.customers c ON c.id = bg.customer_id
      WHERE bg.id = booking_vouchers.booking_group_id
        AND c.auth_user_id = auth.uid()
    )
  );

-- 7. Sequence for server-generated unique positive payOS orderCode values
CREATE SEQUENCE IF NOT EXISTS public.payos_order_code_seq START WITH 100000001 INCREMENT BY 1 NO CYCLE;

-- 8. Service-Role Atomic payOS Reconciliation Transaction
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

  -- Idempotency: already settled
  IF v_intent.status = 'PAID' THEN
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'DUPLICATE', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', true, 'status', 'DUPLICATE', 'payment_intent_id', v_intent.id);
  END IF;

  -- Strict currency validation
  IF upper(v_intent.currency) <> upper(COALESCE(p_currency, 'VND')) THEN
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'CURRENCY_MISMATCH',
          amount_matched = false, last_error = 'CURRENCY_MISMATCH', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'CURRENCY_MISMATCH');
  END IF;

  -- Strict integer amount validation (partial/underpayment vs overpayment)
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
      SET status = 'OVERPAID', paid_amount_minor = p_amount_minor, paid_at = now(), updated_at = now()
      WHERE id = v_intent.id;
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'OVERPAYMENT_EXCEPTION',
          amount_matched = false, last_error = 'OVERPAYMENT_REQUIRES_REVIEW', processed_at = now()
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok', false, 'status', 'OVERPAYMENT_EXCEPTION');
  END IF;

  -- Lock authoritative booking & order
  SELECT * INTO v_order FROM public.orders WHERE id = v_intent.order_id FOR UPDATE;
  IF v_intent.booking_group_id IS NOT NULL THEN
    SELECT * INTO v_booking FROM public.booking_groups WHERE id = v_intent.booking_group_id FOR UPDATE;
  END IF;

  -- Enforce hold expiry independently of cron workers (NEVER auto-confirm expired/unavailable inventory)
  IF v_booking.id IS NOT NULL THEN
    v_hold_expired := (
      v_booking.status IN ('EXPIRED', 'CANCELLED')
      OR (v_booking.status = 'HELD' AND v_booking.hold_expires_at IS NOT NULL AND v_booking.hold_expires_at < now())
    );
  END IF;

  IF v_hold_expired THEN
    UPDATE public.payment_intents
      SET status = 'LATE_PAYMENT_EXCEPTION', paid_amount_minor = p_amount_minor, paid_at = now(), updated_at = now()
      WHERE id = v_intent.id;
    IF v_booking.status = 'HELD' THEN
      UPDATE public.booking_groups SET status = 'EXPIRED', updated_at = now() WHERE id = v_booking.id;
    END IF;
    UPDATE public.payos_webhook_events
      SET payment_intent_id = v_intent.id, processing_status = 'LATE_PAYMENT_EXCEPTION',
          amount_matched = true, last_error = 'HOLD_EXPIRED_MANUAL_REVIEW', processed_at = now()
      WHERE id = p_event_id;
    INSERT INTO public.audit_events (tenant_id, actor_role, action, entity_type, entity_id, payload)
    VALUES (v_intent.tenant_id, 'PAYOS_WEBHOOK', 'LATE_PAYMENT_EXCEPTION', 'payment_intent', v_intent.id::text,
      jsonb_build_object('orderCode', p_provider_order_code, 'reference', p_reference, 'amountMinor', p_amount_minor));
    RETURN jsonb_build_object('ok', false, 'status', 'LATE_PAYMENT_EXCEPTION', 'payment_intent_id', v_intent.id);
  END IF;

  -- Mark payment intent PAID atomically
  UPDATE public.payment_intents
    SET status = 'PAID', paid_amount_minor = p_amount_minor, paid_at = now(), updated_at = now()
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

    -- Issue durable voucher idempotently
    v_voucher_code := format('NTV-%s', upper(substring(replace(v_booking.id::text, '-', ''), 1, 10)));
    INSERT INTO public.booking_vouchers (tenant_id, booking_group_id, voucher_code, status)
    VALUES (v_booking.tenant_id, v_booking.id, v_voucher_code, 'ISSUED')
    ON CONFLICT (voucher_code) DO NOTHING;
  END IF;

  -- Append immutable financial ledger entry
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

  -- Append immutable audit trail
  INSERT INTO public.audit_events (tenant_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_intent.tenant_id,
    'PAYOS_WEBHOOK',
    'PAYMENT_CONFIRMED',
    'payment_intent',
    v_intent.id::text,
    jsonb_build_object('orderCode', p_provider_order_code, 'reference', p_reference, 'amountMinor', p_amount_minor, 'providerCode', p_provider_code)
  );

  -- Append outbox event for NTrip sync & notification dispatch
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

  -- Queue notification delivery record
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

-- 9. Service-Role Expired Hold Worker (independent of auth.uid())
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

-- Restrict service-role worker/reconciliation RPCs strictly away from PUBLIC, anon, and authenticated browser tokens
REVOKE ALL ON FUNCTION public.reconcile_payos_webhook_tx(UUID, BIGINT, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_holds_worker_tx(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_payos_webhook_tx(UUID, BIGINT, BIGINT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_holds_worker_tx(INTEGER) TO service_role;
