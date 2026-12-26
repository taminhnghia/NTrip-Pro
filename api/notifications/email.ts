import { z } from 'zod';
import { authenticateRequest, hasTenantRole } from '../_lib/serverAuth.js';
import { encodeFilterValue, supabaseAdminFetch } from '../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../_lib/rateLimit.js';
import { renderEmailTemplate, type EmailTemplateCode } from '../_lib/emailTemplates.js';

const EmailSchema = z
  .object({
    tenantId: z.string().uuid(),
    idempotencyKey: z.string().min(8).max(120),
    to: z.string().email(),
    locale: z.enum(['vi', 'en', 'zh', 'ja']).default('vi'),
    template: z.enum([
      'account_verification',
      'welcome',
      'password_recovery',
      'booking_confirmation',
      'payment_confirmation',
      'voucher_delivery',
      'booking_reminder',
      'payment_reminder',
      'booking_cancellation',
      'refund_confirmation',
      'partner_booking_notification',
      'settlement_notification',
      'operational_alert',
    ]),
    subject: z.string().min(1).max(160).optional(),
    textBody: z.string().min(1).max(5000).optional(),
    templateVars: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  })
  .strict();

const EMAIL_ALLOWED_ROLES = [
  'PLATFORM_ADMIN',
  'COMPANY_OWNER',
  'PROPERTY_MANAGER',
  'RECEPTIONIST',
  'ACCOUNTANT',
];

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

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

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const rl = checkEndpointRateLimit('notifications-email', req.headers, { maxRequests: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const auth = await authenticateRequest(req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, code: auth.code, message: auth.message });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM;
  const operatingMode = (process.env.OPERATING_MODE || process.env.VITE_OPERATING_MODE || 'DEMO')
    .trim()
    .toUpperCase();
  const isDemoMode = operatingMode === 'DEMO';

  if ((!resendKey || !fromEmail) && !isDemoMode) {
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'Transactional email provider (Resend) is not configured.',
    });
  }

  const parsed = EmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR' });
  }

  if (!hasTenantRole(auth.principal, parsed.data.tenantId, EMAIL_ALLOWED_ROLES)) {
    return res.status(403).json({
      ok: false,
      code: 'FORBIDDEN',
      message: 'Caller does not hold an authorized role for this tenant.',
    });
  }

  const rendered = renderEmailTemplate(
    parsed.data.template as EmailTemplateCode,
    parsed.data.locale,
    parsed.data.templateVars ?? {}
  );
  const subject = parsed.data.subject ?? rendered.subject;
  const textBody = parsed.data.textBody ?? rendered.body;

  if (!resendKey || !fromEmail) {
    // Development/DEMO-safe simulation: never calls Resend or sends real customer mail.
    return res.status(200).json({
      ok: true,
      simulated: true,
      provider: 'DEMO_SIMULATED',
      template: parsed.data.template,
      locale: parsed.data.locale,
      recipientMasked: maskEmail(parsed.data.to),
      subject,
      message: 'Email simulated safely in DEMO mode (Resend not configured).',
    });
  }

  // Record idempotent delivery attempt (prevents duplicate sends)
  const queueRes = await supabaseAdminFetch<Array<{ id: string }>>(
    auth.cfg,
    '/rest/v1/notification_deliveries',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        tenant_id: parsed.data.tenantId,
        channel: 'EMAIL_RESEND',
        template_code: parsed.data.template,
        locale: parsed.data.locale,
        idempotency_key: parsed.data.idempotencyKey,
        recipient_masked: maskEmail(parsed.data.to),
        status: 'QUEUED',
        attempts: 1,
      },
    }
  );
  if (queueRes.status === 409) {
    return res.status(200).json({ ok: true, duplicate: true, message: 'Duplicate email request suppressed.' });
  }
  if (!queueRes.ok || !queueRes.data?.[0]?.id) {
    return res.status(502).json({
      ok: false,
      code: 'DB_ERROR',
      message: 'Unable to record idempotent delivery row; refusing to send unlogged email.',
    });
  }

  const deliveryId = queueRes.data[0].id;
  const encodedDeliveryId = encodeFilterValue(deliveryId);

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
        subject,
        text: textBody,
      }),
    });

    if (!response.ok) {
      await supabaseAdminFetch(auth.cfg, `/rest/v1/notification_deliveries?id=eq.${encodedDeliveryId}`, {
        method: 'PATCH',
        body: { status: 'FAILED', last_error: `RESEND_HTTP_${response.status}` },
      });
      return res.status(502).json({ ok: false, code: 'EMAIL_PROVIDER_ERROR' });
    }

    const result = (await response.json()) as { id?: string };
    await supabaseAdminFetch(auth.cfg, `/rest/v1/notification_deliveries?id=eq.${encodedDeliveryId}`, {
      method: 'PATCH',
      body: { status: 'SENT', provider_message_id: result.id ?? null, sent_at: new Date().toISOString() },
    });
    return res.status(200).json({ ok: true, id: result.id ?? null, deliveryId });
  } catch {
    await supabaseAdminFetch(auth.cfg, `/rest/v1/notification_deliveries?id=eq.${encodedDeliveryId}`, {
      method: 'PATCH',
      body: { status: 'FAILED', last_error: 'NETWORK_ERROR' },
    });
    return res.status(502).json({ ok: false, code: 'NETWORK_ERROR' });
  }
}
