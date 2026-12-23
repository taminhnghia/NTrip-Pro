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

  // Note: Persist into public.payos_webhook_events via server-side Supabase client
  // once SUPABASE_SERVICE_ROLE_KEY is provisioned in production/pilot environment.
  return res.status(200).json({
    ok: true,
    verified: true,
    orderCode: payload.data.orderCode ?? null,
    code: payload.code,
  });
}
