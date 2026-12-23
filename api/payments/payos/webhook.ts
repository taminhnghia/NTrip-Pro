import { verifyPayOsWebhookSignature, type PayOsWebhookPayload } from '../../../src/services/payosServerService';

interface ApiReq {
  method?: string;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

/**
 * payOS Webhook Endpoint (Vercel Serverless Function).
 * Verifies HMAC-SHA256 checksum via timingSafeEqual before accepting events.
 * Returns sanitized status codes with zero stack traces or secret leakage.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const checksumKey = process.env.PAYOS_CHECKSUM_KEY;
  if (!checksumKey) {
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'payOS checksum key is not configured.',
    });
  }

  const payload = req.body as PayOsWebhookPayload | undefined;
  if (!payload || !payload.data || typeof payload.signature !== 'string') {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'Malformed webhook body.' });
  }

  if (!verifyPayOsWebhookSignature(payload, checksumKey)) {
    return res.status(401).json({
      ok: false,
      code: 'INVALID_SIGNATURE',
      message: 'Webhook signature could not be verified.',
    });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let persisted: 'PERSISTED' | 'DUPLICATE' | 'SKIPPED_NO_DB' | 'PERSIST_FAILED' = 'SKIPPED_NO_DB';

  if (supabaseUrl && serviceRoleKey) {
    const d = payload.data;
    const paymentLinkId = String(d.paymentLinkId ?? `order-${d.orderCode ?? 'unknown'}`);
    const reference = String(d.reference ?? `${d.orderCode ?? 'unknown'}-${payload.code}`);
    const amountMinor = Number(d.amount ?? 0);
    try {
      const insertRes = await fetch(
        `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/payos_webhook_events`,
        {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            order_code: Number(d.orderCode ?? 0),
            payment_link_id: paymentLinkId,
            reference,
            amount_minor: Number.isFinite(amountMinor) && amountMinor >= 0 ? Math.trunc(amountMinor) : 0,
            currency: String(d.currency ?? 'VND').toUpperCase(),
            code: String(payload.code ?? ''),
            signature_verified: true,
            amount_matched: false, // Server reconciliation job verifies against authoritative order total
            processing_status: 'RECEIVED',
            payload_sanitized: {
              orderCode: d.orderCode ?? null,
              amount: d.amount ?? null,
              currency: d.currency ?? 'VND',
              code: d.code ?? null,
              transactionDateTime: d.transactionDateTime ?? null,
            },
          }),
        }
      );
      if (insertRes.ok) {
        persisted = 'PERSISTED';
      } else if (insertRes.status === 409) {
        persisted = 'DUPLICATE';
      } else {
        persisted = 'PERSIST_FAILED';
      }
    } catch {
      persisted = 'PERSIST_FAILED';
    }
  }

  return res.status(persisted === 'PERSIST_FAILED' ? 500 : 200).json({
    ok: persisted !== 'PERSIST_FAILED',
    verified: true,
    duplicate: persisted === 'DUPLICATE',
    persisted,
    orderCode: payload.data.orderCode ?? null,
    code: payload.code,
  });
}
