import { z } from 'zod';
import { authenticateRequest, hasTenantRole } from '../../_lib/serverAuth.js';
import { encodeFilterValue, supabaseAdminFetch } from '../../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../../_lib/rateLimit.js';

const RefundRequestSchema = z
  .object({
    paymentIntentId: z.string().uuid(),
    idempotencyKey: z.string().min(8).max(120),
    reason: z.string().min(5).max(300),
    amountMinor: z.number().int().positive().optional(),
  })
  .strict();

const RefundCompleteSchema = z
  .object({
    refundId: z.string().uuid(),
    refundReference: z.string().min(4).max(120),
  })
  .strict();

const REFUND_ALLOWED_ROLES = ['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT'];
const REFUNDABLE_INTENT_STATUSES = new Set(['PAID', 'OVERPAID', 'LATE_PAYMENT_EXCEPTION', 'PARTIALLY_PAID']);

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

/**
 * Release 13 / Ultra 01 / V1.9.0 — Manual Refund Workflow matching actual payOS v2 capability.
 *
 * Official payOS API v2 does NOT provide an automated refund API for standard
 * QR payment links. Refunds must be executed manually via bank transfer or
 * the payOS merchant portal (https://my.payos.vn/).
 *
 * - POST:  Records an auditable MANUAL_PENDING_BANK refund request capped at paid amount.
 * - PATCH: Marks a refund MANUAL_REFUNDED ONLY when a verified bank refund reference (>=4 chars)
 *          is supplied, executing atomic RPC complete_manual_refund_tx (ledger debit + audit).
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST' && req.method !== 'PATCH') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const rl = checkEndpointRateLimit('payos-refund', req.headers, { maxRequests: 25, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const auth = await authenticateRequest(req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, code: auth.code, message: auth.message });
  }

  if (req.method === 'PATCH') {
    const parsed = RefundCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        code: 'REFUND_EVIDENCE_REQUIRED',
        message: 'A valid refundId and verified bank refundReference (>=4 chars) are required to complete a refund.',
      });
    }

    const refRes = await supabaseAdminFetch<Array<{ id: string; tenant_id: string; status: string }>>(
      auth.cfg,
      `/rest/v1/payment_refunds?id=eq.${encodeFilterValue(parsed.data.refundId)}&select=id,tenant_id,status&limit=1`
    );
    if (!refRes.ok) {
      return res.status(502).json({ ok: false, code: 'DB_ERROR' });
    }
    const existing = refRes.data?.[0];
    if (!existing) {
      return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
    }
    if (!hasTenantRole(auth.principal, existing.tenant_id, REFUND_ALLOWED_ROLES)) {
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN',
        message: 'Only authorized tenant finance/admin roles can verify completed refunds.',
      });
    }

    const rpcRes = await supabaseAdminFetch<{ ok?: boolean; code?: string; status?: string; refund_reference?: string }>(
      auth.cfg,
      '/rest/v1/rpc/complete_manual_refund_tx',
      {
        method: 'POST',
        body: {
          p_refund_id: existing.id,
          p_actor_id: auth.principal.userId,
          p_refund_reference: parsed.data.refundReference.trim(),
        },
      }
    );
    if (!rpcRes.ok) {
      return res.status(502).json({ ok: false, code: 'DB_ERROR' });
    }
    if (!rpcRes.data?.ok) {
      return res.status(409).json({ ok: false, ...rpcRes.data });
    }
    return res.status(200).json({ ok: true, ...rpcRes.data });
  }

  // POST — record manual refund request
  const parsed = RefundRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'Invalid refund request payload.' });
  }

  const intentRes = await supabaseAdminFetch<
    Array<{
      id: string;
      tenant_id: string;
      order_id: string;
      status: string;
      currency: string;
      paid_amount_minor: number;
      provider_mode: string;
    }>
  >(
    auth.cfg,
    `/rest/v1/payment_intents?id=eq.${encodeFilterValue(parsed.data.paymentIntentId)}&select=id,tenant_id,order_id,status,currency,paid_amount_minor,provider_mode&limit=1`
  );
  if (!intentRes.ok) {
    return res.status(502).json({ ok: false, code: 'DB_ERROR' });
  }
  const intent = intentRes.data?.[0];
  if (!intent) {
    return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
  }

  if (!hasTenantRole(auth.principal, intent.tenant_id, REFUND_ALLOWED_ROLES)) {
    return res.status(403).json({
      ok: false,
      code: 'FORBIDDEN',
      message: 'Only authorized tenant finance/admin roles can request refunds.',
    });
  }

  if (!REFUNDABLE_INTENT_STATUSES.has(intent.status)) {
    return res.status(409).json({
      ok: false,
      code: 'INVALID_REFUND_STATE',
      message: `Payment intent in status ${intent.status} is not eligible for refund.`,
    });
  }

  const maxRefundable = Math.max(0, Math.trunc(Number(intent.paid_amount_minor ?? 0)));
  const requestedAmount = parsed.data.amountMinor ?? maxRefundable;
  if (requestedAmount <= 0 || requestedAmount > maxRefundable) {
    return res.status(400).json({
      ok: false,
      code: 'REFUND_AMOUNT_EXCEEDS_PAID',
      message: `Refund amount must be between 1 and ${maxRefundable} ${intent.currency}.`,
    });
  }

  const isDemo = intent.provider_mode === 'DEMO_SIMULATED';
  const refundStatus = isDemo ? 'REQUESTED' : 'MANUAL_PENDING_BANK';
  const providerCapability = isDemo ? 'DEMO_SIMULATED' : 'MANUAL_BANK_TRANSFER_ONLY';

  const insertRes = await supabaseAdminFetch<Array<{ id: string; status: string }>>(
    auth.cfg,
    '/rest/v1/payment_refunds',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        tenant_id: intent.tenant_id,
        payment_intent_id: intent.id,
        order_id: intent.order_id,
        idempotency_key: parsed.data.idempotencyKey,
        amount_minor: requestedAmount,
        currency: intent.currency,
        reason: parsed.data.reason,
        real_money_moved: false,
        status: refundStatus,
        provider_capability: providerCapability,
        requested_by: auth.principal.userId,
      },
    }
  );

  if (insertRes.status === 409) {
    return res.status(200).json({
      ok: true,
      duplicate: true,
      providerCapability,
      message: 'Refund request with this idempotencyKey already exists.',
    });
  }
  if (!insertRes.ok || !insertRes.data?.[0]?.id) {
    return res.status(500).json({ ok: false, code: 'REFUND_PERSIST_FAILED' });
  }

  await supabaseAdminFetch(auth.cfg, '/rest/v1/audit_events', {
    method: 'POST',
    body: {
      tenant_id: intent.tenant_id,
      actor_id: auth.principal.userId,
      actor_role: auth.principal.isPlatformAdmin ? 'PLATFORM_ADMIN' : 'FINANCE_ACTOR',
      action: 'MANUAL_REFUND_REQUESTED',
      entity_type: 'payment_refund',
      entity_id: insertRes.data[0].id,
      payload: {
        paymentIntentId: intent.id,
        amountMinor: requestedAmount,
        currency: intent.currency,
        providerCapability,
        reason: parsed.data.reason,
      },
    },
  });

  return res.status(201).json({
    ok: true,
    refundId: insertRes.data[0].id,
    status: refundStatus,
    providerCapability,
    amountMinor: requestedAmount,
    currency: intent.currency,
    realMoneyMoved: false,
    message: isDemo
      ? 'Demo refund request recorded (no real money moved).'
      : 'payOS API v2 does not support automated refunds for QR payment links. Complete the bank transfer manually and confirm via PATCH with the verified refundReference.',
  });
}
