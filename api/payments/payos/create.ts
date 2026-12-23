import { z } from 'zod';
import { createPayOsPaymentLink } from '../../../src/services/payosServerService';

const CreatePaymentSchema = z.object({
  orderCode: z.number().int().positive(),
  amount: z.number().int().positive(),
  description: z.string().min(1).max(25),
  returnUrl: z.string().url(),
  cancelUrl: z.string().url(),
  buyerName: z.string().max(120).optional(),
  buyerEmail: z.string().email().optional(),
  buyerPhone: z.string().max(24).optional(),
});

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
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
    return res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Server-verified Bearer session token required.',
    });
  }

  const parsed = CreatePaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid payment link request payload.',
    });
  }

  const allowedOriginRaw = process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || '';
  if (allowedOriginRaw) {
    try {
      const allowedOrigin = new URL(allowedOriginRaw).origin;
      const returnOrigin = new URL(parsed.data.returnUrl).origin;
      const cancelOrigin = new URL(parsed.data.cancelUrl).origin;
      if (returnOrigin !== allowedOrigin || cancelOrigin !== allowedOrigin) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_REDIRECT_ORIGIN',
          message: 'returnUrl and cancelUrl must match the configured application origin.',
        });
      }
    } catch {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_REDIRECT_ORIGIN',
        message: 'Invalid redirect URL format.',
      });
    }
  }

  try {
    const result = await createPayOsPaymentLink(
      { clientId, apiKey, checksumKey },
      parsed.data
    );
    return res.status(200).json({ ok: true, provider: 'PAYOS', data: result });
  } catch {
    return res.status(502).json({
      ok: false,
      code: 'PROVIDER_ERROR',
      message: 'Unable to create payOS payment link safely. Check server diagnostics.',
    });
  }
}
