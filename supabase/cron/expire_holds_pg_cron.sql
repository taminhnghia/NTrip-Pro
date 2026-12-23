-- ============================================================================
-- NTRIP PRO — RELEASE 13 · SUPABASE PG_CRON SCHEDULE (VERCEL HOBBY ALTERNATIVE)
-- Use this when Vercel Hobby limits /api/cron/operations to once per day.
-- Runs inventory hold expiration every minute inside Supabase PostgreSQL.
--
-- Prerequisite: Enable the `pg_cron` extension in Supabase Dashboard:
--   Database -> Extensions -> pg_cron -> Enable
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Remove any prior schedule with the same name before re-registering
SELECT cron.unschedule('ntrip-pro-expire-holds-every-minute')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'ntrip-pro-expire-holds-every-minute'
);

-- Execute atomic hold expiry sweep every minute (releases expired holds, orders, and inventory)
SELECT cron.schedule(
  'ntrip-pro-expire-holds-every-minute',
  '* * * * *',
  $$SELECT public.expire_holds_worker_tx(100);$$
);

-- Verify scheduled job registration
SELECT jobid, jobname, schedule, active FROM cron.job
WHERE jobname = 'ntrip-pro-expire-holds-every-minute';
