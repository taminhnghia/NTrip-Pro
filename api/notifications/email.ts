import { z } from 'zod';

const EmailSchema = z.object({
  to: z.string().email(),
  locale: z.enum(['vi', 'en', 'zh', 'ja']).default('vi'),
  template: z.enum([
    'account_verification',
    'welcome',
    'password_recovery',
    'booking_confirmation',
    'payment_confirmation',
    'payment_reminder',
    'booking_cancellation',
    'refund_confirmation',
    'partner_booking_notification',
    'settlement_notification',
  ]),
  subject: z.string().min(1).max(160),
  textBody: z.string().min(1).max(5000),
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
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM;
  if (!resendKey || !fromEmail) {
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'Transactional email provider (Resend) is not configured.',
    });
  }
  const auth = String(req.headers.authorization ?? '');
  if (!auth.startsWith('Bearer ') || auth.length < 20) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED' });
  }
  const parsed = EmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR' });
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [parsed.data.to],
        subject: parsed.data.subject,
        text: parsed.data.textBody,
      }),
    });
    if (!response.ok) {
      return res.status(502).json({ ok: false, code: 'EMAIL_PROVIDER_ERROR' });
    }
    const result = (await response.json()) as { id?: string };
    return res.status(200).json({ ok: true, id: result.id ?? null });
  } catch {
    return res.status(502).json({ ok: false, code: 'NETWORK_ERROR' });
  }
}
