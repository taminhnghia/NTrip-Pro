import { getSupabaseAdminConfig, getSupabaseKeyDiagnostics } from './_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from './_lib/rateLimit.js';

interface ApiReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

type IntegrationStatus = 'NOT_CONFIGURED' | 'NOT_VERIFIED';

/**
 * MINIMAL, NON-SENSITIVE Public Liveness & Health Endpoint (Ultra 01).
 * - Never exposes missingEnvVars, keySources, internal errors, or DB probe details publicly.
 * - Rejects ?probe=1; privileged diagnostics live strictly at GET /api/admin/setup-diagnostics
 *   guarded by verified PLATFORM_ADMIN authentication.
 * - Never returns green CONNECTED solely from env var presence.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const limit = checkEndpointRateLimit('public-health', req.headers, {
    maxRequests: 120,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    res.setHeader?.('Retry-After', String(limit.retryAfterSec));
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const rawProbe = req.query?.probe;
  const requestedProbe = (Array.isArray(rawProbe) ? rawProbe[0] : rawProbe) === '1';
  if (requestedProbe) {
    return res.status(401).json({
      ok: false,
      code: 'ADMIN_DIAGNOSTICS_MOVED',
      message: 'Privileged diagnostics require PLATFORM_ADMIN authentication at /api/admin/setup-diagnostics.',
    });
  }

  const mode = (process.env.OPERATING_MODE || process.env.VITE_OPERATING_MODE || 'DEMO').trim().toUpperCase();
  const keyDiag = getSupabaseKeyDiagnostics();
  const dbCfg = getSupabaseAdminConfig();
  const hasPayOs = Boolean(
    process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY
  );
  const hasAppOrigin = Boolean(process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL);
  const hasResend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const hasCron = Boolean(process.env.CRON_SECRET);
  const hasSentry = Boolean(process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN);

  const services: Record<string, IntegrationStatus> = {
    database: dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    auth: keyDiag.hasUrl && keyDiag.publicKeySource !== 'NONE' ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    storage: dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    paymentPayOs: hasPayOs && hasAppOrigin ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    webhookDelivery: hasPayOs && dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    emailResend: hasResend ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    scheduledJobs: hasCron && dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    errorMonitoring: hasSentry ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    mapProvider: 'NOT_VERIFIED',
  };

  return res.status(200).json({
    ok: true,
    status: 'OK',
    version: '1.9.2',
    mode,
    checkedAt: new Date().toISOString(),
    services,
  });
}
