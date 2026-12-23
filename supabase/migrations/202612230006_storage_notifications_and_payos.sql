-- ============================================================================
-- NTRIP PRO — MEGA RELEASE 11 · MIGRATION 0006
-- Commercial Stabilization: payOS Webhooks, Provider Registry, Storage Metadata,
-- Transactional Email Queue & Cron Job Locks
-- Forward-only, additive, zero destructive statements.
-- ============================================================================

INSERT INTO public.schema_migrations (version, name) VALUES
  ('202612230006', 'storage_notifications_and_payos')
ON CONFLICT (version) DO NOTHING;

-- 1. Payment Provider Configuration Metadata (NEVER stores plaintext secrets!)
CREATE TABLE IF NOT EXISTS public.payment_provider_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  provider_code TEXT NOT NULL CHECK (provider_code IN ('PAYOS', 'VNPAY', 'MOMO', 'STRIPE', 'BANK_TRANSFER', 'CASH')),
  enabled BOOLEAN NOT NULL DEFAULT false,
  environment_mode TEXT NOT NULL DEFAULT 'TEST' CHECK (environment_mode IN ('TEST', 'LIVE')),
  secret_ref_name TEXT NOT NULL DEFAULT '', -- env var key name only, never a secret value
  webhook_url_hint TEXT NOT NULL DEFAULT '',
  last_verified_at TIMESTAMPTZ,
  last_status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED' CHECK (
    last_status IN ('CONNECTED', 'DEGRADED', 'DISCONNECTED', 'NOT_CONFIGURED', 'BLOCKED', 'NOT_VERIFIED')
  ),
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider_code)
);

ALTER TABLE public.payment_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_provider_configs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_provider_configs FROM PUBLIC, anon;

DROP POLICY IF EXISTS payment_provider_cfg_admin ON public.payment_provider_configs;
CREATE POLICY payment_provider_cfg_admin ON public.payment_provider_configs
  FOR ALL TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']))
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER']));

-- 2. payOS Webhook Delivery Log & Deduplication Table
CREATE TABLE IF NOT EXISTS public.payos_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code BIGINT NOT NULL,
  payment_link_id TEXT NOT NULL,
  reference TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'VND',
  code TEXT NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT false,
  amount_matched BOOLEAN NOT NULL DEFAULT false,
  processing_status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (
    processing_status IN ('RECEIVED', 'PROCESSED', 'DUPLICATE', 'AMOUNT_MISMATCH', 'LATE_PAYMENT_EXCEPTION', 'INVALID_SIGNATURE', 'FAILED')
  ),
  payload_sanitized JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  UNIQUE (payment_link_id, reference)
);

ALTER TABLE public.payos_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payos_webhook_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.payos_webhook_events FROM PUBLIC, anon;

DROP POLICY IF EXISTS payos_webhook_read_admin ON public.payos_webhook_events;
CREATE POLICY payos_webhook_read_admin ON public.payos_webhook_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships m
      WHERE m.user_id = auth.uid() AND m.status = 'ACTIVE' AND m.role_code IN ('PLATFORM_ADMIN', 'ACCOUNTANT')
    )
  );

-- 3. Notification Delivery Queue (Multilingual Email / In-App / Future SMS & Zalo)
CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  channel TEXT NOT NULL CHECK (channel IN ('EMAIL_RESEND', 'IN_APP', 'SMS_FUTURE', 'ZALO_FUTURE')),
  template_code TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'vi' CHECK (locale IN ('vi', 'en', 'zh', 'ja')),
  idempotency_key TEXT NOT NULL,
  recipient_masked TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENT', 'FAILED', 'NOT_CONFIGURED', 'DEAD_LETTER')),
  attempts INTEGER NOT NULL DEFAULT 0,
  provider_message_id TEXT,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  UNIQUE (tenant_id, idempotency_key)
);

ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_deliveries FROM PUBLIC, anon;

DROP POLICY IF EXISTS notification_deliveries_staff ON public.notification_deliveries;
CREATE POLICY notification_deliveries_staff ON public.notification_deliveries
  FOR SELECT TO authenticated
  USING (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'ACCOUNTANT']));

-- 4. Scheduled Background Job Runs (Idempotent Cron Locking & Observability)
CREATE TABLE IF NOT EXISTS public.scheduled_job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT NOT NULL,
  run_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED')),
  items_processed INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

ALTER TABLE public.scheduled_job_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_job_runs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.scheduled_job_runs FROM PUBLIC, anon;

DROP POLICY IF EXISTS scheduled_job_runs_admin ON public.scheduled_job_runs;
CREATE POLICY scheduled_job_runs_admin ON public.scheduled_job_runs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships m
      WHERE m.user_id = auth.uid() AND m.status = 'ACTIVE' AND m.role_code = 'PLATFORM_ADMIN'
    )
  );

-- 5. Storage Asset Metadata Table (links public/private buckets to tenant_id)
CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  bucket_id TEXT NOT NULL CHECK (bucket_id IN ('ntrip-public-media', 'ntrip-private-docs')),
  object_path TEXT NOT NULL,
  asset_kind TEXT NOT NULL CHECK (
    asset_kind IN ('LOGO', 'SERVICE_PHOTO', 'AVATAR', 'PARTNER_DOC', 'VOUCHER', 'INVOICE', 'RECEIPT', 'SUPPORTING_DOC')
  ),
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 15728640),
  is_public BOOLEAN NOT NULL DEFAULT false,
  orphaned BOOLEAN NOT NULL DEFAULT false,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bucket_id, object_path)
);

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_assets FROM PUBLIC, anon;

DROP POLICY IF EXISTS media_assets_tenant_read ON public.media_assets;
CREATE POLICY media_assets_tenant_read ON public.media_assets
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_user_tenant_ids()) OR is_public = true);

DROP POLICY IF EXISTS media_assets_tenant_write ON public.media_assets;
CREATE POLICY media_assets_tenant_write ON public.media_assets
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(tenant_id, ARRAY['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'PARTNER']));

-- 6. Safe Supabase Storage Bucket Initialization (runs only if storage schema exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('ntrip-public-media', 'ntrip-public-media', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
      ('ntrip-private-docs', 'ntrip-private-docs', false, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
