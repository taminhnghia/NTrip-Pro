import { z } from 'zod';
import {
  authenticateRequest,
  canAccessBooking,
  getAllowedAppOrigin,
} from '../../_lib/serverAuth.js';
import {
  encodeFilterValue,
  generateServerOrderCode,
  supabaseAdminFetch,
} from '../../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../../_lib/rateLimit.js';
import { createPayOsPaymentLink } from '../../../src/services/payosServerService.js';

// Strict schema: rejects client-supplied amount, currency, orderCode, tenantId, or role!
const CreateBookingPaymentSchema = z
  .object({
    bookingId: z.string().uuid(),
    intentType: z.enum(['DEPOSIT', 'FULL_PAYMENT']).default('FULL_PAYMENT'),
    idempotencyKey: z.string().min(8).max(120),
    returnUrl: z.string().url(),
    cancelUrl: z.string().url(),
    locale: z.enum(['vi', 'en', 'zh', 'ja']).default('vi'),
  })
  .strict();

const PAYMENT_STAFF_ROLES = [
  'PLATFORM_ADMIN',
  'COMPANY_OWNER',
  'PROPERTY_MANAGER',
  'RECEPTIONIST',
  'CASHIER',
  'ACCOUNTANT',
];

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
 * Authoritative Server-Side payOS Payment Creation Endpoint (Release 12–V1.9.0).
 * - Verifies real Supabase Auth JWT + tenant/booking ownership.
 * - Rejects client-submitted amounts, currencies, orderCodes, or tenantIds.
 * - Computes outstanding balance strictly from PostgreSQL booking/order records.
 * - Persists payment_intents BEFORE calling payOS v2 API.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
  }

  const rl = checkEndpointRateLimit('payos-create', req.headers, { maxRequests: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: 'Too many payment requests.' });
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

  // Require explicitly configured application origin (fail closed)
  const allowedOrigin = getAllowedAppOrigin();
  if (!allowedOrigin) {
    return res.status(503).json({
      ok: false,
      code: 'APP_ORIGIN_NOT_CONFIGURED',
      message: 'APP_URL or VITE_PUBLIC_APP_URL must be configured before initiating live payments.',
    });
  }

  // Reject any unexpected fields such as client-submitted amount/currency/orderCode/tenantId
  const parsed = CreateBookingPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid payment request. Only bookingId, intentType, idempotencyKey, returnUrl, cancelUrl are accepted.',
    });
  }

  try {
    if (
      new URL(parsed.data.returnUrl).origin !== allowedOrigin ||
      new URL(parsed.data.cancelUrl).origin !== allowedOrigin
    ) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_REDIRECT_ORIGIN',
        message: 'returnUrl and cancelUrl must match the configured application origin.',
      });
    }
  } catch {
    return res.status(400).json({ ok: false, code: 'INVALID_REDIRECT_ORIGIN' });
  }

  // 1. Load authoritative booking from PostgreSQL
  const bookingRes = await supabaseAdminFetch<
    Array<{
      id: string;
      tenant_id: string;
      customer_id: string | null;
      booking_number: string;
      status: string;
      currency: string;
      net_total_minor: number;
      deposit_required_minor: number;
      hold_expires_at: string | null;
    }>
  >(
    auth.cfg,
    `/rest/v1/booking_groups?id=eq.${encodeFilterValue(parsed.data.bookingId)}&select=id,tenant_id,customer_id,booking_number,status,currency,net_total_minor,deposit_required_minor,hold_expires_at&limit=1`
  );
  if (!bookingRes.ok) {
    return res.status(500).json({ ok: false, code: 'DB_ERROR', message: 'Unable to load booking record.' });
  }
  const booking = bookingRes.data?.[0];
  if (!booking) {
    return res.status(404).json({ ok: false, code: 'BOOKING_NOT_FOUND' });
  }

  // 2. Verify booking ownership or authorized staff role
  const allowed = await canAccessBooking(auth.cfg, auth.principal, booking, PAYMENT_STAFF_ROLES);
  if (!allowed) {
    return res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Not authorized to pay for this booking.' });
  }

  // Live gateway is explicitly enabled only on the server. Pilot never calls real payOS.
  const activeMode = (process.env.OPERATING_MODE || '').trim().toUpperCase();
  if (activeMode !== 'PRODUCTION' || process.env.PAYOS_LIVE_ENABLED !== 'true') {
    return res.status(503).json({ ok: false, code: 'LIVE_PAYMENTS_DISABLED', message: 'Live payOS payments are not enabled.' });
  }
  const trialOnly = process.env.PAYOS_LIVE_TEST_ONLY !== 'false';
  if (trialOnly && !auth.principal.isPlatformAdmin) {
    return res.status(403).json({ ok: false, code: 'PAYMENT_TRIAL_ADMIN_ONLY', message: 'Live payment trials are restricted to platform administrators.' });
  }

  // 3. Validate currency, booking status, and hold expiry directly against DB
  if (String(booking.currency).toUpperCase() !== 'VND') {
    return res.status(400).json({ ok: false, code: 'UNSUPPORTED_CURRENCY', message: 'payOS supports VND only.' });
  }
  if (booking.status !== 'HELD') {
    return res.status(409).json({ ok: false, code: 'BOOKING_NOT_PAYABLE', message: `Booking status ${booking.status} cannot accept payment.` });
  }
  if (booking.hold_expires_at && new Date(booking.hold_expires_at).getTime() <= Date.now()) {
    await supabaseAdminFetch(
      auth.cfg,
      `/rest/v1/booking_groups?id=eq.${encodeFilterValue(booking.id)}&status=eq.HELD`,
      { method: 'PATCH', body: { status: 'EXPIRED', updated_at: new Date().toISOString() } }
    );
    return res.status(409).json({ ok: false, code: 'HOLD_EXPIRED', message: 'Booking hold has expired.' });
  }

  // 4. Load authoritative order & already-paid balance
  const orderRes = await supabaseAdminFetch<Array<{ id: string; net_total_minor: number; status: string }>>(
    auth.cfg,
    `/rest/v1/orders?booking_group_id=eq.${encodeFilterValue(booking.id)}&tenant_id=eq.${encodeFilterValue(booking.tenant_id)}&select=id,net_total_minor,status&limit=1`
  );
  const order = orderRes.data?.[0];
  if (!orderRes.ok || !order) {
    return res.status(409).json({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Authoritative order record missing.' });
  }

  // 5. Idempotency check: return existing active intent if already persisted
  const idemRes = await supabaseAdminFetch<
    Array<{
      id: string;
      status: string;
      provider_order_code: number | null;
      checkout_url: string | null;
      qr_code: string | null;
      amount_minor: number;
      currency: string;
    }>
  >(
    auth.cfg,
    `/rest/v1/payment_intents?tenant_id=eq.${encodeFilterValue(booking.tenant_id)}&idempotency_key=eq.${encodeFilterValue(parsed.data.idempotencyKey)}&select=id,status,provider_order_code,checkout_url,qr_code,amount_minor,currency&limit=1`
  );
  if (!idemRes.ok) {
    return res.status(502).json({ ok: false, code: 'DB_ERROR', message: 'Unable to verify payment idempotency.' });
  }
  if (idemRes.data?.length) {
    const existing = idemRes.data[0];
    return res.status(200).json({
      ok: true,
      duplicate: true,
      provider: 'PAYOS',
      paymentIntentId: existing.id,
      status: existing.status,
      orderCode: existing.provider_order_code,
      amountMinor: existing.amount_minor,
      currency: existing.currency,
      checkoutUrl: existing.checkout_url,
      qrCode: existing.qr_code,
    });
  }

  const paidRes = await supabaseAdminFetch<Array<{ paid_amount_minor: number; status: string }>>(
    auth.cfg,
    `/rest/v1/payment_intents?order_id=eq.${encodeFilterValue(order.id)}&status=in.(PAID,PARTIALLY_PAID)&select=paid_amount_minor,status`
  );
  if (!paidRes.ok) {
    return res.status(502).json({
      ok: false,
      code: 'DB_ERROR',
      message: 'Unable to verify existing paid balance; refusing to create a potentially duplicate charge.',
    });
  }
  const alreadyPaidMinor = (paidRes.data ?? []).reduce(
    (sum, row) => sum + Math.max(0, Math.trunc(Number(row.paid_amount_minor ?? 0))),
    0
  );

  // 6. Authoritative server-side amount calculation (integer VND)
  const targetTotalMinor =
    parsed.data.intentType === 'DEPOSIT' && booking.deposit_required_minor > 0
      ? Math.min(Math.trunc(booking.deposit_required_minor), Math.trunc(order.net_total_minor))
      : Math.trunc(order.net_total_minor);
  const outstandingAmountVnd = Math.max(0, targetTotalMinor - alreadyPaidMinor);
  if (outstandingAmountVnd <= 0) {
    return res.status(409).json({ ok: false, code: 'NOTHING_DUE', message: 'Booking balance is already settled.' });
  }

  if (trialOnly) {
    const configuredLimit = Number(process.env.PAYOS_LIVE_TEST_MAX_VND || '10000');
    if (!Number.isSafeInteger(configuredLimit) || configuredLimit < 1000 || outstandingAmountVnd > configuredLimit) {
      return res.status(409).json({ ok: false, code: 'PAYMENT_TRIAL_LIMIT', message: 'Payment exceeds the configured live trial limit.' });
    }
  }
  const providerMode = 'PAYOS_LIVE';
  let orderCode: number;
  try {
    orderCode = await generateServerOrderCode(auth.cfg);
  } catch {
    return res.status(503).json({
      ok: false,
      code: 'ORDER_CODE_SEQUENCE_UNAVAILABLE',
      message: 'Durable order code sequence RPC is unavailable. Apply migration 0008 before initiating payments.',
    });
  }
  const description = booking.booking_number.replace(/[^A-Za-z0-9-]/g, '').slice(0, 25) || `NT-${orderCode}`;

  // 7. Persist payment_intents BEFORE calling payOS v2 API
  const createIntentRes = await supabaseAdminFetch<Array<{ id: string }>>(
    auth.cfg,
    '/rest/v1/payment_intents',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        tenant_id: booking.tenant_id,
        order_id: order.id,
        booking_group_id: booking.id,
        idempotency_key: parsed.data.idempotencyKey,
        provider_mode: providerMode,
        provider_code: 'PAYOS',
        provider_order_code: orderCode,
        real_money_moved: false,
        amount_minor: outstandingAmountVnd,
        currency: 'VND',
        intent_type: parsed.data.intentType,
        status: 'PENDING',
        expires_at: booking.hold_expires_at,
        created_by: auth.principal.userId,
      },
    }
  );
  if (!createIntentRes.ok || !createIntentRes.data?.[0]?.id) {
    return res.status(createIntentRes.status === 409 ? 409 : 500).json({
      ok: false,
      code: createIntentRes.status === 409 ? 'DUPLICATE_PAYMENT_INTENT' : 'INTENT_PERSIST_FAILED',
    });
  }
  const paymentIntentId = createIntentRes.data[0].id;

  // 8. Call official payOS v2 API with server-calculated amount and orderCode
  let providerResult: Record<string, unknown>;
  try {
    providerResult = await createPayOsPaymentLink(
      { clientId, apiKey, checksumKey },
      {
        orderCode,
        amount: outstandingAmountVnd,
        description,
        returnUrl: parsed.data.returnUrl,
        cancelUrl: parsed.data.cancelUrl,
        buyerEmail: auth.principal.email || undefined,
      }
    );
  } catch {
    await supabaseAdminFetch(
      auth.cfg,
      `/rest/v1/payment_intents?id=eq.${encodeFilterValue(paymentIntentId)}`,
      { method: 'PATCH', body: { status: 'FAILED', updated_at: new Date().toISOString() } }
    );
    return res.status(502).json({
      ok: false,
      code: 'PROVIDER_ERROR',
      paymentIntentId,
      message: 'Unable to create payOS payment link safely.',
    });
  }

  const pData = (providerResult.data ?? {}) as {
    paymentLinkId?: string;
    checkoutUrl?: string;
    qrCode?: string;
  };

  // 9. Update durable payment_intents with provider references (safe recovery flag on DB patch failure)
  const patchRes = await supabaseAdminFetch(
    auth.cfg,
    `/rest/v1/payment_intents?id=eq.${encodeFilterValue(paymentIntentId)}`,
    {
      method: 'PATCH',
      body: {
        status: 'AWAITING_PAYMENT',
        provider_payment_link_id: pData.paymentLinkId ?? null,
        checkout_url: pData.checkoutUrl ?? null,
        qr_code: pData.qrCode ?? null,
        updated_at: new Date().toISOString(),
      },
    }
  );

  return res.status(200).json({
    ok: true,
    provider: 'PAYOS',
    paymentIntentId,
    orderCode,
    amountMinor: outstandingAmountVnd,
    currency: 'VND',
    status: patchRes.ok ? 'AWAITING_PAYMENT' : 'RECOVERY_PENDING',
    checkoutUrl: pData.checkoutUrl ?? null,
    qrCode: pData.qrCode ?? null,
    warning: patchRes.ok ? undefined : 'DB_SYNC_PENDING_RECONCILIATION',
  });
}
