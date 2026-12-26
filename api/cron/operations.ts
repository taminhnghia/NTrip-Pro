import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  encodeFilterValue,
  getSupabaseAdminConfig,
  supabaseAdminFetch,
  type SupabaseAdminConfig,
} from '../_lib/supabaseAdmin.js';
import { logEvent } from '../_lib/structuredLogger.js';
import { getPayOsPaymentInfo } from '../../src/services/payosServerService.js';

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

export interface WorkerMetrics {
  expire_holds: number;
  reconcile_pending_payments: number;
  retry_failed_webhooks: number;
  process_outbox: number;
  send_booking_reminders: number;
  send_settlement_reminders: number;
  cleanup_orphaned_files: number;
}

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function computeBackoffIso(attempt: number): string {
  const delaySec = Math.min(3600, 30 * 2 ** Math.min(attempt, 7));
  return new Date(Date.now() + delaySec * 1000).toISOString();
}

/**
 * Validates outbound webhook URLs against SSRF targets:
 * requires HTTPS and blocks localhost, loopback, link-local metadata, and private IPv4 ranges.
 */
export function isSafePublicWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host === '[::1]'
    ) {
      return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (a === 10 || a === 127 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function signOutboundWebhook(body: string, timestampSec: string, secret: string): string {
  return createHmac('sha256', secret).update(`${timestampSec}.${body}`, 'utf8').digest('hex');
}

export async function runOperationalWorkers(
  cfg: SupabaseAdminConfig,
  fetchImpl?: typeof fetch
): Promise<{ metrics: WorkerMetrics; errors: string[] }> {
  const metrics: WorkerMetrics = {
    expire_holds: 0,
    reconcile_pending_payments: 0,
    retry_failed_webhooks: 0,
    process_outbox: 0,
    send_booking_reminders: 0,
    send_settlement_reminders: 0,
    cleanup_orphaned_files: 0,
  };
  const errors: string[] = [];
  const nowIso = new Date().toISOString();

  // 1. expire_holds — atomic service-role RPC releasing expired booking holds & inventory
  const expireRes = await supabaseAdminFetch<{ ok?: boolean; released_count?: number }>(
    cfg,
    '/rest/v1/rpc/expire_holds_worker_tx',
    { method: 'POST', body: { p_limit: 100 }, fetchImpl }
  );
  if (expireRes.ok && typeof expireRes.data?.released_count === 'number') {
    metrics.expire_holds = expireRes.data.released_count;
  } else {
    errors.push(`expire_holds:${expireRes.error ?? 'RPC_FAILED'}`);
  }

  // 2. reconcile_pending_payments — verify stale AWAITING_PAYMENT intents against payOS v2
  const payosClientId = process.env.PAYOS_CLIENT_ID;
  const payosApiKey = process.env.PAYOS_API_KEY;
  const payosChecksum = process.env.PAYOS_CHECKSUM_KEY;
  if (payosClientId && payosApiKey && payosChecksum) {
    const pendingRes = await supabaseAdminFetch<
      Array<{ id: string; provider_order_code: number | null; provider_payment_link_id: string | null }>
    >(
      cfg,
      `/rest/v1/payment_intents?status=eq.AWAITING_PAYMENT&order=created_at.asc&limit=25&select=id,provider_order_code,provider_payment_link_id`,
      { fetchImpl }
    );
    if (pendingRes.ok) {
      for (const intent of pendingRes.data ?? []) {
        const ref = intent.provider_payment_link_id || intent.provider_order_code;
        if (!ref) continue;
        try {
          const info = await getPayOsPaymentInfo(
            { clientId: payosClientId, apiKey: payosApiKey, checksumKey: payosChecksum },
            ref,
            fetchImpl
          );
          const statusStr = String((info.data as { status?: string } | undefined)?.status ?? '').toUpperCase();
          if (statusStr === 'CANCELLED' || statusStr === 'EXPIRED') {
            await supabaseAdminFetch(
              cfg,
              `/rest/v1/payment_intents?id=eq.${encodeFilterValue(intent.id)}`,
              { method: 'PATCH', body: { status: statusStr, updated_at: nowIso }, fetchImpl }
            );
            metrics.reconcile_pending_payments += 1;
          }
        } catch {
          errors.push(`reconcile_pending_payments:${intent.id}`);
        }
      }
    }
  }

  // 3. retry_failed_webhooks — re-invoke atomic reconciliation RPC on eligible FAILED rows
  const failedHooks = await supabaseAdminFetch<
    Array<{ id: string; order_code: number; amount_minor: number; currency: string; code: string; reference: string; attempts: number }>
  >(
    cfg,
    `/rest/v1/payos_webhook_events?processing_status=eq.FAILED&attempts=lt.5&limit=20&select=id,order_code,amount_minor,currency,code,reference,attempts`,
    { fetchImpl }
  );
  if (failedHooks.ok) {
    for (const evt of failedHooks.data ?? []) {
      const nextAttempts = (evt.attempts ?? 0) + 1;
      const retryRes = await supabaseAdminFetch<{ ok?: boolean }>(
        cfg,
        '/rest/v1/rpc/reconcile_payos_webhook_tx',
        {
          method: 'POST',
          body: {
            p_event_id: evt.id,
            p_provider_order_code: evt.order_code,
            p_amount_minor: evt.amount_minor,
            p_currency: evt.currency,
            p_provider_code: evt.code,
            p_reference: evt.reference,
          },
          fetchImpl,
        }
      );
      if (retryRes.ok && retryRes.data?.ok) {
        metrics.retry_failed_webhooks += 1;
      } else {
        await supabaseAdminFetch(
          cfg,
          `/rest/v1/payos_webhook_events?id=eq.${encodeFilterValue(evt.id)}`,
          {
            method: 'PATCH',
            body: {
              attempts: nextAttempts,
              next_retry_at: nextAttempts >= 5 ? null : computeBackoffIso(nextAttempts),
              processing_status: nextAttempts >= 5 ? 'DEAD_LETTER' : 'FAILED',
            },
            fetchImpl,
          }
        );
      }
    }
  }

  // 4. process_outbox — dispatch HMAC-signed pending integration outbox events to verified HTTPS target
  const ntripTarget = (process.env.NTRIP_WEBHOOK_URL || '').trim();
  const ntripSecret = (process.env.NTRIP_API_SIGNING_SECRET || '').trim();
  if (ntripTarget && ntripSecret) {
    if (!isSafePublicWebhookUrl(ntripTarget)) {
      errors.push('process_outbox:INVALID_WEBHOOK_TARGET');
      logEvent('warn', 'cron.outbox.blocked_unsafe_target', { worker: 'process_outbox' });
    } else {
      const outboxRes = await supabaseAdminFetch<
        Array<{ id: string; event_id: string; event_type: string; payload: unknown; attempts: number }>
      >(
        cfg,
        `/rest/v1/integration_outbox_events?status=in.(PENDING,FAILED)&attempts=lt.6&limit=25&select=id,event_id,event_type,payload,attempts`,
        { fetchImpl }
      );
      if (outboxRes.ok) {
        const fetcher = fetchImpl ?? fetch;
        for (const evt of outboxRes.data ?? []) {
          try {
            const rawBody = JSON.stringify({ eventId: evt.event_id, eventType: evt.event_type, payload: evt.payload });
            const timestampSec = String(Math.floor(Date.now() / 1000));
            const signature = signOutboundWebhook(rawBody, timestampSec, ntripSecret);
            const resp = await fetcher(ntripTarget, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-version': '1.2.0',
                'x-event-id': evt.event_id,
                'x-source-system': 'NTRIP_PRO',
                'x-ntrip-timestamp': timestampSec,
                'x-ntrip-signature': signature,
              },
              body: rawBody,
            });
            if (resp.ok) {
              await supabaseAdminFetch(
                cfg,
                `/rest/v1/integration_outbox_events?id=eq.${encodeFilterValue(evt.id)}`,
                { method: 'PATCH', body: { status: 'DISPATCHED', updated_at: nowIso }, fetchImpl }
              );
              metrics.process_outbox += 1;
            } else {
              const nextAtt = (evt.attempts ?? 0) + 1;
              await supabaseAdminFetch(
                cfg,
                `/rest/v1/integration_outbox_events?id=eq.${encodeFilterValue(evt.id)}`,
                {
                  method: 'PATCH',
                  body: {
                    status: nextAtt >= 6 ? 'DEAD_LETTER' : 'FAILED',
                    attempts: nextAtt,
                    next_retry_at: nextAtt >= 6 ? null : computeBackoffIso(nextAtt),
                    updated_at: nowIso,
                  },
                  fetchImpl,
                }
              );
            }
          } catch {
            errors.push(`process_outbox:${evt.id}`);
          }
        }
      }
    }
  }

  // 5. send_booking_reminders — queue reminders idempotently for recent confirmed bookings (last 7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const upcomingRes = await supabaseAdminFetch<Array<{ id: string; tenant_id: string; booking_number: string }>>(
    cfg,
    `/rest/v1/booking_groups?status=eq.CONFIRMED&created_at=gte.${encodeFilterValue(sevenDaysAgo)}&limit=25&select=id,tenant_id,booking_number`,
    { fetchImpl }
  );
  if (upcomingRes.ok) {
    for (const bk of upcomingRes.data ?? []) {
      const qRes = await supabaseAdminFetch(
        cfg,
        '/rest/v1/notification_deliveries',
        {
          method: 'POST',
          body: {
            tenant_id: bk.tenant_id,
            channel: 'IN_APP',
            template_code: 'booking_reminder',
            locale: 'vi',
            idempotency_key: `reminder:${bk.id}`,
            recipient_masked: bk.booking_number,
            status: 'QUEUED',
          },
          fetchImpl,
        }
      );
      if (qRes.ok) metrics.send_booking_reminders += 1;
    }
  }

  // 6. send_settlement_reminders — queue reminders for pending partner settlement records
  const pendingSettlements = await supabaseAdminFetch<Array<{ id: string; tenant_id: string }>>(
    cfg,
    `/rest/v1/settlement_records?status=eq.PENDING_REVIEW&limit=25&select=id,tenant_id`,
    { fetchImpl }
  );
  if (pendingSettlements.ok) {
    const dayKey = nowIso.slice(0, 10);
    for (const st of pendingSettlements.data ?? []) {
      const qRes = await supabaseAdminFetch(
        cfg,
        '/rest/v1/notification_deliveries',
        {
          method: 'POST',
          body: {
            tenant_id: st.tenant_id,
            channel: 'IN_APP',
            template_code: 'settlement_notification',
            locale: 'vi',
            idempotency_key: `settlement-rem:${st.id}:${dayKey}`,
            recipient_masked: 'finance-team',
            status: 'QUEUED',
          },
          fetchImpl,
        }
      );
      if (qRes.ok) metrics.send_settlement_reminders += 1;
    }
  }

  // 7. cleanup_orphaned_files — remove orphaned media_assets metadata rows older than 7 days
  const cutoffIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const orphanRes = await supabaseAdminFetch<Array<{ id: string }>>(
    cfg,
    `/rest/v1/media_assets?orphaned=eq.true&created_at=lt.${encodeFilterValue(cutoffIso)}&limit=50&select=id`,
    { fetchImpl }
  );
  if (orphanRes.ok) {
    for (const asset of orphanRes.data ?? []) {
      const delRes = await supabaseAdminFetch(
        cfg,
        `/rest/v1/media_assets?id=eq.${encodeFilterValue(asset.id)}`,
        { method: 'DELETE', fetchImpl }
      );
      if (delRes.ok) metrics.cleanup_orphaned_files += 1;
    }
  }

  return { metrics, errors };
}

/**
 * Authorized Vercel Cron endpoint executing all 7 real background workers
 * with PostgreSQL lease locking, stale lock recovery, metrics & failure tracking.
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

  const dbCfg = getSupabaseAdminConfig();
  if (!dbCfg) {
    return res.status(503).json({
      ok: false,
      code: 'DB_UNAVAILABLE',
      message: 'Supabase server credentials are missing; refusing to report false worker success.',
    });
  }

  const runKey = `cron:${new Date().toISOString().slice(0, 16)}`;
  const leaseExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Acquire durable lease lock (prevents concurrent duplicate execution)
  const lockRes = await supabaseAdminFetch<Array<{ id: string }>>(
    dbCfg,
    '/rest/v1/scheduled_job_runs',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        job_name: 'operations_sweep',
        run_key: runKey,
        status: 'RUNNING',
        items_processed: 0,
        lock_expires_at: leaseExpiresAt,
      },
    }
  );
  if (lockRes.status === 409) {
    return res.status(200).json({ ok: true, runKey, status: 'DUPLICATE_RUN_SKIPPED' });
  }
  if (!lockRes.ok || !lockRes.data?.[0]?.id) {
    return res.status(500).json({ ok: false, runKey, code: 'LOCK_PERSIST_FAILED' });
  }

  const runId = lockRes.data[0].id;
  const { metrics, errors } = await runOperationalWorkers(dbCfg);
  const totalProcessed = Object.values(metrics).reduce((sum, n) => sum + n, 0);
  const finalStatus = errors.length === 0 ? 'SUCCEEDED' : 'FAILED';

  await supabaseAdminFetch(
    dbCfg,
    `/rest/v1/scheduled_job_runs?id=eq.${encodeFilterValue(runId)}`,
    {
      method: 'PATCH',
      body: {
        status: finalStatus,
        items_processed: totalProcessed,
        error_summary: errors.length > 0 ? errors.join('; ').slice(0, 500) : null,
        metrics,
        finished_at: new Date().toISOString(),
        lock_expires_at: null,
      },
    }
  );

  return res.status(errors.length === 0 ? 200 : 500).json({
    ok: errors.length === 0,
    runKey,
    status: finalStatus,
    itemsProcessed: totalProcessed,
    metrics,
    errors: errors.length > 0 ? errors : undefined,
  });
}
