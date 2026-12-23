import { z } from 'zod';
import {
  cancelPayOsPaymentLink,
  getPayOsPaymentInfo,
} from '../../../src/services/payosServerService';

const CancelSchema = z.object({
  paymentLinkId: z.string().min(1).max(120),
  cancellationReason: z.string().min(1).max(200),
});

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

/**
 * Server-side payOS v2 status retrieval (GET) and cancellation (POST).
 * Requires Bearer session auth and server-only PAYOS_* environment credentials.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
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

  const authHeader = String(req.headers.authorization ?? '');
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED' });
  }

  if (req.method === 'GET') {
    const rawId = req.query?.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || id.length > 120) {
      return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', message: 'Missing payment id.' });
    }
    try {
      const data = await getPayOsPaymentInfo({ clientId, apiKey, checksumKey }, id);
      return res.status(200).json({ ok: true, provider: 'PAYOS', data });
    } catch {
      return res.status(502).json({ ok: false, code: 'PROVIDER_ERROR' });
    }
  }

  const parsed = CancelSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR' });
  }

  try {
    const data = await cancelPayOsPaymentLink(
      { clientId, apiKey, checksumKey },
      parsed.data.paymentLinkId,
      parsed.data.cancellationReason
    );
    return res.status(200).json({ ok: true, provider: 'PAYOS', data });
  } catch {
    return res.status(502).json({ ok: false, code: 'PROVIDER_ERROR' });
  }
}
