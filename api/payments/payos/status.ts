import { z } from 'zod';
import { authenticateRequest, canAccessBooking } from '../../_lib/serverAuth.js';
import { encodeFilterValue, supabaseAdminFetch } from '../../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../../_lib/rateLimit.js';
import {
  cancelPayOsPaymentLink,
  getPayOsPaymentInfo,
} from '../../../src/services/payosServerService.js';

const CancelSchema = z
  .object({
    paymentIntentId: z.string().uuid(),
    cancellationReason: z.string().min(3).max(200),
  })
  .strict();

const VIEW_ROLES = [
  'PLATFORM_ADMIN',
  'COMPANY_OWNER',
  'PROPERTY_MANAGER',
  'RECEPTIONIST',
  'CASHIER',
  'ACCOUNTANT',
];

const CANCEL_ROLES = ['PLATFORM_ADMIN', 'COMPANY_OWNER', 'PROPERTY_MANAGER', 'ACCOUNTANT'];
const CANCELLABLE_STATES = new Set(['PENDING', 'AWAITING_PAYMENT']);

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

/**
 * Ownership-Enforced payOS Payment Status (GET) & Cancellation (POST) API.
 * Resolves payments strictly from PostgreSQL, enforces tenant/booking ownership
 * and allowed state transitions, and never exposes arbitrary provider records.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const rl = checkEndpointRateLimit('payos-status', req.headers, { maxRequests: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const auth = await authenticateRequest(req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, code: auth.code, message: auth.message });
  }

  const clientId = process.env.PAYOS_CLIENT_ID;
  const apiKey = process.env.PAYOS_API_KEY;
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY;
  if (!clientId || !apiKey || !checksumKey) {
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'payOS server credentials are not configured on this environment.',
    });
  }

  if (req.method === 'GET') {
    const rawId = req.query?.paymentIntentId;
    const paymentIntentId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!paymentIntentId || !z.string().uuid().safeParse(paymentIntentId).success) {
      return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'Valid paymentIntentId UUID required.' });
    }

    const intentRes = await supabaseAdminFetch<
      Array<{
        id: string;
        tenant_id: string;
        booking_group_id: string | null;
        provider_order_code: number | null;
        provider_payment_link_id: string | null;
        status: string;
        amount_minor: number;
        paid_amount_minor: number;
        currency: string;
      }>
    >(
      auth.cfg,
      `/rest/v1/payment_intents?id=eq.${encodeFilterValue(paymentIntentId)}&select=id,tenant_id,booking_group_id,provider_order_code,provider_payment_link_id,status,amount_minor,paid_amount_minor,currency&limit=1`
    );
    if (!intentRes.ok) {
      return res.status(502).json({ ok: false, code: 'DB_ERROR' });
    }
    const intent = intentRes.data?.[0];
    if (!intent) {
      return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
    }

    let customerId: string | null = null;
    if (intent.booking_group_id) {
      const bRes = await supabaseAdminFetch<Array<{ customer_id: string | null }>>(
        auth.cfg,
        `/rest/v1/booking_groups?id=eq.${encodeFilterValue(intent.booking_group_id)}&select=customer_id&limit=1`
      );
      if (!bRes.ok) {
        return res.status(502).json({ ok: false, code: 'DB_ERROR' });
      }
      customerId = bRes.data?.[0]?.customer_id ?? null;
    }

    const allowed = await canAccessBooking(
      auth.cfg,
      auth.principal,
      { id: intent.booking_group_id ?? intent.id, tenant_id: intent.tenant_id, customer_id: customerId },
      VIEW_ROLES
    );
    if (!allowed) {
      return res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Cross-tenant or unauthorized payment access denied.' });
    }

    let providerData: Record<string, unknown> | null = null;
    const ref = intent.provider_payment_link_id || intent.provider_order_code;
    if (ref) {
      try {
        providerData = await getPayOsPaymentInfo({ clientId, apiKey, checksumKey }, ref);
      } catch {
        return res.status(502).json({ ok: false, code: 'PROVIDER_ERROR' });
      }
    }

    return res.status(200).json({
      ok: true,
      paymentIntentId: intent.id,
      status: intent.status,
      amountMinor: intent.amount_minor,
      paidAmountMinor: intent.paid_amount_minor,
      currency: intent.currency,
      providerStatus: providerData?.data ?? null,
    });
  }

  // POST — Cancel payment link (strictly authorized + state machine enforced)
  const parsed = CancelSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR' });
  }

  const intentRes = await supabaseAdminFetch<
    Array<{
      id: string;
      tenant_id: string;
      booking_group_id: string | null;
      provider_order_code: number | null;
      provider_payment_link_id: string | null;
      status: string;
    }>
  >(
    auth.cfg,
    `/rest/v1/payment_intents?id=eq.${encodeFilterValue(parsed.data.paymentIntentId)}&select=id,tenant_id,booking_group_id,provider_order_code,provider_payment_link_id,status&limit=1`
  );
  if (!intentRes.ok) {
    return res.status(502).json({ ok: false, code: 'DB_ERROR' });
  }
  const intent = intentRes.data?.[0];
  if (!intent) {
    return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
  }

  let customerId: string | null = null;
  if (intent.booking_group_id) {
    const bRes = await supabaseAdminFetch<Array<{ customer_id: string | null }>>(
      auth.cfg,
      `/rest/v1/booking_groups?id=eq.${encodeFilterValue(intent.booking_group_id)}&select=customer_id&limit=1`
    );
    if (!bRes.ok) {
      return res.status(502).json({ ok: false, code: 'DB_ERROR' });
    }
    customerId = bRes.data?.[0]?.customer_id ?? null;
  }

  const canCancel = await canAccessBooking(
    auth.cfg,
    auth.principal,
    { id: intent.booking_group_id ?? intent.id, tenant_id: intent.tenant_id, customer_id: customerId },
    CANCEL_ROLES
  );
  if (!canCancel) {
    return res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Not authorized to cancel this payment.' });
  }

  if (!CANCELLABLE_STATES.has(intent.status)) {
    return res.status(409).json({
      ok: false,
      code: 'INVALID_PAYMENT_TRANSITION',
      message: `Payment intent in status ${intent.status} cannot be cancelled.`,
    });
  }

  const ref = intent.provider_payment_link_id || intent.provider_order_code;
  if (ref) {
    try {
      await cancelPayOsPaymentLink(
        { clientId, apiKey, checksumKey },
        ref,
        parsed.data.cancellationReason
      );
    } catch {
      return res.status(502).json({ ok: false, code: 'PROVIDER_ERROR' });
    }
  }

  const patchRes = await supabaseAdminFetch(
    auth.cfg,
    `/rest/v1/payment_intents?id=eq.${encodeFilterValue(intent.id)}`,
    {
      method: 'PATCH',
      body: {
        status: 'CANCELLED',
        cancelled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    }
  );

  await supabaseAdminFetch(auth.cfg, '/rest/v1/audit_events', {
    method: 'POST',
    body: {
      tenant_id: intent.tenant_id,
      actor_id: auth.principal.userId,
      actor_role: auth.principal.isPlatformAdmin ? 'PLATFORM_ADMIN' : 'AUTHORIZED_ACTOR',
      action: 'PAYMENT_LINK_CANCELLED',
      entity_type: 'payment_intent',
      entity_id: intent.id,
      payload: { reason: parsed.data.cancellationReason, dbSynced: patchRes.ok },
    },
  });

  return res.status(200).json({
    ok: true,
    paymentIntentId: intent.id,
    status: patchRes.ok ? 'CANCELLED' : 'RECOVERY_PENDING',
    warning: patchRes.ok ? undefined : 'DB_SYNC_PENDING_RECONCILIATION',
  });
}
