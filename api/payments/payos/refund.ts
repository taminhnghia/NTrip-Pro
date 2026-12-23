import { z } from 'zod';
import { authenticateRequest, hasTenantRole } from '../../_lib/serverAuth';
import { encodeFilterValue, supabaseAdminFetch } from '../../_lib/supabaseAdmin';

const RefundRequestSchema = z
  .object({
    paymentIntentId: z.string().uuid(),
    idempotencyKey: z.string().min(8).max(120),
    reason: z.string().min(5).max(300),
    amountMinor: z.number().int().positive().optional(),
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
}

/**
 * Release 13 — Refund Request Endpoint matching actual payOS v2 capability.
 *
 * Official payOS API v2 does NOT provide an automated refund API for standard
 * QR payment links. Refunds must be executed manually via bank transfer or
 * the payOS merchant portal (https://my.payos.vn/). This route records an
 * authorized, auditable MANUAL_PENDING_BANK refund request strictly capped at
 * the verified paid amount — it NEVER simulates an automated provider refund.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const auth = await authenticateRequest(req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, code: auth.code, message: auth.message });
  }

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
  const intent = intentRes.data?.[0];
  if (!intentRes.ok || !intent) {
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
      : 'payOS API v2 does not support automated refunds for QR payment links. Complete the bank transfer manually and reconcile the refund reference in Admin.',
  });
}
