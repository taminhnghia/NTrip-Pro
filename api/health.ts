interface ApiReq {
  method?: string;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

type IntegrationStatus = 'CONNECTED' | 'DEGRADED' | 'DISCONNECTED' | 'NOT_CONFIGURED' | 'BLOCKED' | 'NOT_VERIFIED';

/**
 * Production System Health API Probe.
 * Never returns green CONNECTED solely from env var presence — marks unprobed
 * services as NOT_VERIFIED and missing credentials as NOT_CONFIGURED.
 * Exposes zero secrets, tokens, or personal data.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const mode = (process.env.VITE_OPERATING_MODE || 'DEMO').toUpperCase();
  const hasSupabase = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY);
  const hasPayOs = Boolean(process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY);
  const hasResend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const hasCron = Boolean(process.env.CRON_SECRET);
  const hasSentry = Boolean(process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN);

  const hasAppOrigin = Boolean(process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL);

  const services: Record<string, IntegrationStatus> = {
    database: hasSupabase ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    auth: hasSupabase ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    storage: hasSupabase ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    paymentPayOs: hasPayOs && hasAppOrigin ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    webhookDelivery: hasPayOs && hasSupabase ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    emailResend: hasResend ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    scheduledJobs: hasCron && hasSupabase ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    errorMonitoring: hasSentry ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
  };

  return res.status(200).json({
    ok: true,
    version: '1.8.0',
    targetMigration: '202612230007_release12_security_and_workers',
    mode,
    checkedAt: new Date().toISOString(),
    services,
  });
}
