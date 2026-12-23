// ============================================================================
// NTRIP PRO — MEGA RELEASE 11 · SECTION 05
// Official payOS v2 Server-Side Integration Service
// Base URL verified from official payOS docs: https://api-merchant.payos.vn
//
// Security invariants:
// - Credentials (PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY) MUST live
//   exclusively in server-side process.env — NEVER prefixed with VITE_.
// - HMAC-SHA256 signatures verified via constant-time comparison.
// - Never trusts client redirect parameters (returnUrl/cancelUrl).
// - Verifies orderCode, integer amount, and currency on every callback.
// ============================================================================

import { createHmac, timingSafeEqual } from 'node:crypto';

export const PAYOS_API_BASE_URL = 'https://api-merchant.payos.vn' as const;

export interface PayOsServerConfig {
  clientId: string;
  apiKey: string;
  checksumKey: string;
  baseUrl?: string;
}

export interface PayOsCreateLinkInput {
  orderCode: number; // positive safe integer
  amount: number; // integer VND
  description: string;
  returnUrl: string;
  cancelUrl: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  expiredAt?: number; // Unix timestamp seconds
  items?: Array<{ name: string; quantity: number; price: number }>;
}

export interface PayOsWebhookPayload {
  code: string;
  desc: string;
  success?: boolean;
  data: Record<string, string | number | boolean | null | undefined>;
  signature: string;
}

/**
 * Builds canonical payOS request signature string in alphabetical key order:
 * amount=$amount&cancelUrl=$cancelUrl&description=$description&orderCode=$orderCode&returnUrl=$returnUrl
 */
export function buildPayOsRequestSignature(
  params: Pick<PayOsCreateLinkInput, 'amount' | 'cancelUrl' | 'description' | 'orderCode' | 'returnUrl'>,
  checksumKey: string
): string {
  const canonical =
    `amount=${params.amount}` +
    `&cancelUrl=${params.cancelUrl}` +
    `&description=${params.description}` +
    `&orderCode=${params.orderCode}` +
    `&returnUrl=${params.returnUrl}`;
  return createHmac('sha256', checksumKey).update(canonical, 'utf8').digest('hex');
}

/**
 * Computes payOS webhook signature over sorted payload.data keys,
 * mapping null/undefined to empty strings per official payOS specification.
 */
export function computePayOsWebhookSignature(
  data: Record<string, unknown>,
  checksumKey: string
): string {
  const sortedKeys = Object.keys(data).sort();
  const dataStr = sortedKeys
    .map((key) => {
      const value = data[key];
      const normalized = value === null || value === undefined ? '' : String(value);
      return `${key}=${normalized}`;
    })
    .join('&');
  return createHmac('sha256', checksumKey).update(dataStr, 'utf8').digest('hex');
}

export function verifyPayOsWebhookSignature(
  payload: PayOsWebhookPayload,
  checksumKey: string
): boolean {
  if (!payload?.data || typeof payload.signature !== 'string' || !checksumKey) return false;
  const expected = computePayOsWebhookSignature(payload.data, checksumKey);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(payload.signature.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface PayOsCallbackValidationResult {
  ok: boolean;
  status: 'VALID_PAID' | 'INVALID_SIGNATURE' | 'DUPLICATE' | 'AMOUNT_MISMATCH' | 'CURRENCY_MISMATCH' | 'NOT_PAID' | 'LATE_PAYMENT_EXCEPTION';
  message: string;
}

export function validatePayOsWebhookCallback(params: {
  payload: PayOsWebhookPayload;
  checksumKey: string;
  expectedOrderCode: number;
  expectedAmountVnd: number;
  expectedCurrency?: string;
  seenReferences: Set<string>;
  holdExpired?: boolean;
}): PayOsCallbackValidationResult {
  if (!verifyPayOsWebhookSignature(params.payload, params.checksumKey)) {
    return { ok: false, status: 'INVALID_SIGNATURE', message: 'payOS webhook signature check failed.' };
  }
  const d = params.payload.data;
  const paymentLinkId = String(d.paymentLinkId ?? '');
  const reference = String(d.reference ?? '');
  const dedupeKey = `${paymentLinkId}:${reference}`;
  if (paymentLinkId && reference && params.seenReferences.has(dedupeKey)) {
    return { ok: false, status: 'DUPLICATE', message: 'Duplicate payOS webhook callback ignored.' };
  }
  if (Number(d.orderCode) !== params.expectedOrderCode) {
    return { ok: false, status: 'AMOUNT_MISMATCH', message: 'orderCode mismatch.' };
  }
  if (String(d.currency ?? 'VND').toUpperCase() !== (params.expectedCurrency ?? 'VND').toUpperCase()) {
    return { ok: false, status: 'CURRENCY_MISMATCH', message: 'Currency mismatch.' };
  }
  if (Number(d.amount) !== params.expectedAmountVnd) {
    return { ok: false, status: 'AMOUNT_MISMATCH', message: 'Payment amount mismatch (possible underpayment/overpayment).' };
  }
  if (params.payload.code !== '00' || String(d.code ?? '') !== '00') {
    return { ok: false, status: 'NOT_PAID', message: 'Callback does not represent a settled payment.' };
  }
  if (paymentLinkId && reference) params.seenReferences.add(dedupeKey);
  if (params.holdExpired) {
    return {
      ok: false,
      status: 'LATE_PAYMENT_EXCEPTION',
      message: 'Valid payment arrived after booking hold expired; routed to manual exception reconciliation.',
    };
  }
  return { ok: true, status: 'VALID_PAID', message: 'Verified payOS payment callback.' };
}

export async function createPayOsPaymentLink(
  cfg: PayOsServerConfig,
  input: PayOsCreateLinkInput,
  fetchImpl: typeof fetch = fetch
) {
  if (!Number.isInteger(input.orderCode) || input.orderCode <= 0) {
    throw new Error('orderCode must be a positive integer.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('amount must be a positive integer in VND.');
  }
  const signature = buildPayOsRequestSignature(input, cfg.checksumKey);
  const url = `${(cfg.baseUrl ?? PAYOS_API_BASE_URL).replace(/\/+$/, '')}/v2/payment-requests`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-client-id': cfg.clientId,
      'x-api-key': cfg.apiKey,
    },
    body: JSON.stringify({ ...input, signature }),
  });
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(`payOS create link failed (HTTP ${response.status}).`);
  }
  return body;
}

export async function getPayOsPaymentInfo(
  cfg: PayOsServerConfig,
  paymentLinkIdOrOrderCode: string | number,
  fetchImpl: typeof fetch = fetch
) {
  const url = `${(cfg.baseUrl ?? PAYOS_API_BASE_URL).replace(/\/+$/, '')}/v2/payment-requests/${encodeURIComponent(String(paymentLinkIdOrOrderCode))}`;
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: {
      'x-client-id': cfg.clientId,
      'x-api-key': cfg.apiKey,
    },
  });
  if (!response.ok) {
    throw new Error(`payOS retrieve payment failed (HTTP ${response.status}).`);
  }
  return (await response.json()) as Record<string, unknown>;
}

export async function cancelPayOsPaymentLink(
  cfg: PayOsServerConfig,
  paymentLinkIdOrOrderCode: string | number,
  cancellationReason: string,
  fetchImpl: typeof fetch = fetch
) {
  const url = `${(cfg.baseUrl ?? PAYOS_API_BASE_URL).replace(/\/+$/, '')}/v2/payment-requests/${encodeURIComponent(String(paymentLinkIdOrOrderCode))}/cancel`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-client-id': cfg.clientId,
      'x-api-key': cfg.apiKey,
    },
    body: JSON.stringify({ cancellationReason }),
  });
  if (!response.ok) {
    throw new Error(`payOS cancel link failed (HTTP ${response.status}).`);
  }
  return (await response.json()) as Record<string, unknown>;
}
