import { z } from 'zod';
import { encodeFilterValue, getSupabaseAdminConfig, supabaseAdminFetch } from '../../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../../_lib/rateLimit.js';
import {
  verifyPayOsWebhookSignature,
  type PayOsWebhookPayload,
} from '../../../src/services/payosServerService.js';

const PayOsWebhookSchema = z.object({
  code: z.string().min(1).max(20),
  desc: z.string().max(255).default(''),
  success: z.boolean().optional(),
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  signature: z.string().min(32).max(128),
});

interface ApiReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

/**
 * Authoritative payOS Webhook Receiver & Atomic Reconciler (Release 12).
 * - Never acknowledges real payment events if database persistence is unavailable (returns 503/500).
 * - Verifies HMAC-SHA256 signature via constant-time equality.
 * - Handles official payOS verification probes cleanly without recording fictitious payments.
 * - Persists event durably BEFORE calling atomic SQL RPC reconcile_payos_webhook_tx.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const rl = checkEndpointRateLimit('payos-webhook', req.headers, { maxRequests: 120, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const checksumKey = process.env.PAYOS_CHECKSUM_KEY;
  if (!checksumKey) {
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'payOS checksum key is not configured.',
    });
  }

  const parsed = PayOsWebhookSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'Malformed webhook body.' });
  }

  const payload = parsed.data as PayOsWebhookPayload;
  if (!verifyPayOsWebhookSignature(payload, checksumKey)) {
    return res.status(401).json({
      ok: false,
      code: 'INVALID_SIGNATURE',
      message: 'Webhook signature could not be verified.',
    });
  }

  const d = payload.data;
  const orderCodeNum = Number(d.orderCode ?? 0);
  const amountMinor = Number(d.amount ?? 0);
  const currency = String(d.currency ?? 'VND').toUpperCase();
  const isProbe =
    (orderCodeNum === 123 && String(d.description ?? '').toLowerCase().includes('vqr')) ||
    String(d.paymentLinkId ?? '') === 'test' ||
    String(d.reference ?? '').toLowerCase() === 'tf230204212323';

  // Database MUST be available to durably persist real payment events
  const dbCfg = getSupabaseAdminConfig();
  if (!dbCfg) {
    if (isProbe) {
      return res.status(200).json({ ok: true, verified: true, probe: true, recorded: false });
    }
    return res.status(503).json({
      ok: false,
      code: 'DB_UNAVAILABLE',
      message: 'Database is not configured; refusing to acknowledge payment webhook without durable persistence.',
    });
  }

  const paymentLinkId = String(d.paymentLinkId ?? `order-${orderCodeNum || 'unknown'}`);
  const reference = String(d.reference ?? `${orderCodeNum || 'unknown'}-${payload.code}`);

  // 1. Durable event insert with unique deduplication key (payment_link_id, reference)
  const insertRes = await supabaseAdminFetch<Array<{ id: string }>>(
    dbCfg,
    '/rest/v1/payos_webhook_events',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        order_code: Number.isFinite(orderCodeNum) ? Math.trunc(orderCodeNum) : 0,
        payment_link_id: paymentLinkId,
        reference,
        amount_minor: Number.isFinite(amountMinor) && amountMinor >= 0 ? Math.trunc(amountMinor) : 0,
        currency,
        code: String(payload.code),
        signature_verified: true,
        amount_matched: false,
        is_probe: isProbe,
        processing_status: isProbe ? 'PROBE_VERIFIED' : 'RECEIVED',
        payload_sanitized: {
          orderCode: orderCodeNum,
          amount: amountMinor,
          currency,
          code: d.code ?? payload.code,
          transactionDateTime: d.transactionDateTime ?? null,
        },
        processed_at: isProbe ? new Date().toISOString() : null,
      },
    }
  );

  if (insertRes.status === 409) {
    return res.status(200).json({ ok: true, verified: true, duplicate: true, orderCode: orderCodeNum });
  }
  if (!insertRes.ok || !insertRes.data?.[0]?.id) {
    return res.status(500).json({
      ok: false,
      code: 'DURABLE_PERSISTENCE_FAILED',
      message: 'Webhook could not be durably stored; provider should retry.',
    });
  }

  if (isProbe) {
    return res.status(200).json({ ok: true, verified: true, probe: true, eventId: insertRes.data[0].id });
  }

  // 2. Only reconcile settled callbacks (code === '00')
  if (payload.code !== '00' || String(d.code ?? '') !== '00') {
    return res.status(200).json({
      ok: true,
      verified: true,
      status: 'RECORDED_NON_SETTLED',
      eventId: insertRes.data[0].id,
    });
  }

  // Validate positive safe integer amount on settled non-probe payments
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    await supabaseAdminFetch(
      dbCfg,
      `/rest/v1/payos_webhook_events?id=eq.${encodeFilterValue(insertRes.data[0].id)}`,
      {
        method: 'PATCH',
        body: {
          processing_status: 'INVALID_AMOUNT',
          processed_at: new Date().toISOString(),
        },
      }
    );
    return res.status(400).json({
      ok: false,
      code: 'INVALID_AMOUNT',
      eventId: insertRes.data[0].id,
      message: 'Settled webhook must carry a positive integer amount.',
    });
  }

  // 3. Invoke atomic PostgreSQL transaction updating payment, booking, inventory, ledger, audit, outbox, voucher & notification
  const reconRes = await supabaseAdminFetch<{ ok?: boolean; status?: string; voucher_code?: string }>(
    dbCfg,
    '/rest/v1/rpc/reconcile_payos_webhook_tx',
    {
      method: 'POST',
      body: {
        p_event_id: insertRes.data[0].id,
        p_provider_order_code: Math.trunc(orderCodeNum),
        p_amount_minor: Math.trunc(amountMinor),
        p_currency: currency,
        p_provider_code: String(payload.code),
        p_reference: reference,
      },
    }
  );

  if (!reconRes.ok) {
    return res.status(500).json({
      ok: false,
      code: 'RECONCILIATION_DEFERRED',
      eventId: insertRes.data[0].id,
      message: 'Event persisted durably; atomic reconciliation failed and will be retried.',
    });
  }

  return res.status(200).json({
    ok: true,
    verified: true,
    eventId: insertRes.data[0].id,
    reconciliation: reconRes.data,
  });
}
