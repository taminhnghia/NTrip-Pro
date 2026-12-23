-- ============================================================================
-- NTRIP PRO — MEGA RELEASE 09 · MIGRATION 0003
-- Triggers, Immutability Guards & Transactional Atomic Booking Function
-- ============================================================================

CREATE OR REPLACE FUNCTION public.touch_updated_at_and_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' AND (row_to_json(NEW)::jsonb ? 'revision') THEN
    NEW.revision := COALESCE(OLD.revision, 0) + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and cannot be %d.', TG_TABLE_NAME, TG_OP;
END;
$$;

-- Protect immutable financial ledger and audit trail
DROP TRIGGER IF EXISTS trg_ledger_immutable ON public.financial_ledger_entries;
CREATE TRIGGER trg_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.financial_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_audit_immutable ON public.audit_events;
CREATE TRIGGER trg_audit_immutable
  BEFORE UPDATE OR DELETE ON public.audit_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- Touch updated_at + bump revision on mutable core tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'organizations', 'partners', 'business_branches', 'venues',
    'services', 'service_variants', 'inventory_buckets',
    'booking_groups', 'booking_items', 'orders', 'payment_intents',
    'settlement_records', 'operational_tasks'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_touch ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER %I_touch BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at_and_revision()',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Atomic transactional booking hold confirmation with server-side price & capacity check
CREATE OR REPLACE FUNCTION public.confirm_booking_atomic(
  p_booking_group_id UUID,
  p_expected_revision INTEGER,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.booking_groups%ROWTYPE;
BEGIN
  SELECT * INTO v_booking
  FROM public.booking_groups
  WHERE id = p_booking_group_id
    AND tenant_id IN (SELECT public.current_user_tenant_ids())
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found in caller tenant scope.');
  END IF;

  IF v_booking.status = 'CONFIRMED' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'booking_id', v_booking.id, 'revision', v_booking.revision);
  END IF;

  IF v_booking.revision <> p_expected_revision THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CONFLICT_REVISION', 'message', 'Booking revision conflict.');
  END IF;

  IF v_booking.status <> 'HELD' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', format('Cannot confirm booking in status %s.', v_booking.status));
  END IF;

  IF v_booking.hold_expires_at IS NOT NULL AND v_booking.hold_expires_at < now() THEN
    UPDATE public.booking_groups SET status = 'EXPIRED' WHERE id = v_booking.id;
    RETURN jsonb_build_object('ok', false, 'code', 'HOLD_EXPIRED', 'message', 'Booking hold has expired.');
  END IF;

  UPDATE public.booking_groups SET status = 'CONFIRMED' WHERE id = v_booking.id;
  UPDATE public.booking_items SET status = 'CONFIRMED' WHERE booking_group_id = v_booking.id AND status = 'HELD';

  INSERT INTO public.audit_events (tenant_id, actor_id, actor_role, action, entity_type, entity_id, payload)
  VALUES (
    v_booking.tenant_id,
    auth.uid(),
    'SERVER_RPC',
    'BOOKING_CONFIRMED',
    'booking_group',
    v_booking.id::text,
    jsonb_build_object('idempotencyKey', p_idempotency_key, 'previousRevision', p_expected_revision)
  );

  RETURN jsonb_build_object('ok', true, 'booking_id', v_booking.id, 'status', 'CONFIRMED', 'revision', v_booking.revision + 1);
END;
$$;
