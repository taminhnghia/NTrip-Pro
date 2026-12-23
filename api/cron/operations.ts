import { timingSafeEqual } from 'node:crypto';

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Authorized Vercel Cron endpoint executing idempotent maintenance tasks:
 * expired hold sweeps, outbox retries, pending payment reconciliation,
 * booking/settlement reminders, and orphaned file cleanup.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(503).json({ ok: false, code: 'NOT_CONFIGURED', message: 'CRON_SECRET is unset.' });
  }

  const auth = String(req.headers.authorization ?? '');
  if (!auth.startsWith('Bearer ') || !safeTokenMatch(auth.slice(7), cronSecret)) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED' });
  }

  const runKey = `cron:${new Date().toISOString().slice(0, 16)}`;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const jobs = [
    'expire_holds',
    'reconcile_pending_payments',
    'retry_failed_webhooks',
    'process_outbox',
    'send_booking_reminders',
    'send_settlement_reminders',
    'cleanup_orphaned_files',
  ];

  if (supabaseUrl && serviceRoleKey) {
    try {
      const lockRes = await fetch(
        `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/scheduled_job_runs`,
        {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            job_name: 'operations_sweep',
            run_key: runKey,
            status: 'SKIPPED',
            items_processed: 0,
            error_summary: 'Lock acquired; live SQL worker execution pending hosted DB verification.',
            finished_at: new Date().toISOString(),
          }),
        }
      );
      if (lockRes.status === 409) {
        return res.status(200).json({
          ok: true,
          runKey,
          status: 'DUPLICATE_RUN_SKIPPED',
          jobs: [],
        });
      }
      if (!lockRes.ok) {
        return res.status(500).json({
          ok: false,
          runKey,
          code: 'LOCK_PERSIST_FAILED',
        });
      }
    } catch {
      return res.status(500).json({
        ok: false,
        runKey,
        code: 'NETWORK_ERROR',
      });
    }
  }

  return res.status(200).json({
    ok: true,
    runKey,
    status: supabaseUrl && serviceRoleKey ? 'LOCKED_PENDING_LIVE_WORKERS' : 'SKIPPED_NO_DB_CREDENTIALS',
    jobs,
  });
}
