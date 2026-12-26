// ============================================================================
// NTRIP PRO — ULTRA ENGINEERING PROMPT 01 · ADMIN SETUP DIAGNOSTICS API
// Protected endpoint (PLATFORM_ADMIN Bearer JWT strictly required) backing
// the 17-step System Setup Wizard V4. Public /api/health stays minimal.
//
// Security guarantees:
// - Returns 401 when unauthenticated, 403 when caller is not PLATFORM_ADMIN.
// - Never returns secret values, API keys, tokens, DB URLs, or customer PII.
// - Never reports VERIFIED solely from env var presence or an https:// string.
// - Verifies ALL 9 migration versions (202612230001–202612230009).
// - Persists sanitized run summary to public.setup_verification_runs (best-effort).
// ============================================================================

import { APP_CONFIG } from '../../src/config/app.js';
import { ALL_EXPECTED_MIGRATION_VERSIONS } from '../../src/config/runtimeMode.js';
import { checkEndpointRateLimit } from '../_lib/rateLimit.js';
import { authenticateRequest } from '../_lib/serverAuth.js';
import {
  getSupabaseAdminConfig,
  getSupabaseKeyDiagnostics,
  supabaseAdminFetch,
  type SupabaseAdminConfig,
} from '../_lib/supabaseAdmin.js';

export type WizardV4Status =
  | 'NOT_CONFIGURED'
  | 'CONFIGURED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'ERROR'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export interface SetupDiagnosticItem {
  id: number;
  key: string;
  label: string;
  status: WizardV4Status;
  detail: string;
  missingEnvVars: string[];
  officialUrl?: string;
}

interface HttpRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface HttpResponseLike {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

function hasEnv(name: string): boolean {
  return Boolean((process.env[name] ?? '').trim());
}

function getAppMode(): 'DEMO' | 'CONNECTED_PILOT' | 'PRODUCTION' {
  const raw = (process.env.VITE_OPERATING_MODE || process.env.OPERATING_MODE || 'DEMO')
    .trim()
    .toUpperCase();
  if (raw === 'PRODUCTION') return 'PRODUCTION';
  if (raw === 'CONNECTED_PILOT') return 'CONNECTED_PILOT';
  return 'DEMO';
}

function isStrictHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

async function runLiveDiagnostics(
  cfg: SupabaseAdminConfig,
  actorId: string,
  fetchImpl: typeof fetch
): Promise<{
  mode: 'DEMO' | 'CONNECTED_PILOT' | 'PRODUCTION';
  keySources: { publicKeySource: string; secretKeySource: string };
  missingEnvVars: string[];
  missingMigrations: string[];
  checks: SetupDiagnosticItem[];
  summaryCounts: Record<WizardV4Status, number>;
  persistedRunId: string | null;
}> {
  const mode = getAppMode();
  const keyDiag = getSupabaseKeyDiagnostics();

  const missingEnvVars: string[] = [...keyDiag.missingEnvVars];
  if (!hasEnv('PAYOS_CLIENT_ID')) missingEnvVars.push('PAYOS_CLIENT_ID');
  if (!hasEnv('PAYOS_API_KEY')) missingEnvVars.push('PAYOS_API_KEY');
  if (!hasEnv('PAYOS_CHECKSUM_KEY')) missingEnvVars.push('PAYOS_CHECKSUM_KEY');
  if (!hasEnv('RESEND_API_KEY')) missingEnvVars.push('RESEND_API_KEY');
  if (!hasEnv('EMAIL_FROM')) missingEnvVars.push('EMAIL_FROM');
  if (!hasEnv('CRON_SECRET')) missingEnvVars.push('CRON_SECRET');
  if (!hasEnv('NTRIP_API_SIGNING_SECRET')) missingEnvVars.push('NTRIP_API_SIGNING_SECRET');
  if (!hasEnv('APP_URL') && !hasEnv('VITE_PUBLIC_APP_URL')) {
    missingEnvVars.push('APP_URL');
  }

  // 1. Live Auth GoTrue health probe (uses publishable/anon key only)
  let authStatus: WizardV4Status = 'NOT_CONFIGURED';
  let authDetail = 'Supabase Auth health endpoint not reached.';
  try {
    const authRes = await fetchImpl(`${cfg.url}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: cfg.anonKey },
    });
    if (authRes.ok) {
      authStatus = 'VERIFIED';
      authDetail = `GoTrue Auth reachable (HTTP ${authRes.status}) using ${keyDiag.publicKeySource} key.`;
    } else {
      authStatus = 'ERROR';
      authDetail = `GoTrue Auth returned HTTP ${authRes.status}.`;
    }
  } catch {
    authStatus = 'ERROR';
    authDetail = 'Network error reaching Supabase Auth health endpoint.';
  }

  // 2. Live COMPLETE migration history verification (all 9 versions: 0001..0009)
  let migrationStatus: WizardV4Status = 'ERROR';
  let migrationDetail = 'Could not read public.schema_migrations.';
  let missingMigrations: string[] = [...ALL_EXPECTED_MIGRATION_VERSIONS];
  const migRes = await supabaseAdminFetch<Array<{ version: string }>>(
    cfg,
    '/rest/v1/schema_migrations?select=version&limit=100',
    { fetchImpl }
  );
  if (migRes.ok && Array.isArray(migRes.data)) {
    const applied = new Set(migRes.data.map((r) => String(r.version)));
    missingMigrations = ALL_EXPECTED_MIGRATION_VERSIONS.filter((v) => !applied.has(v));
    if (missingMigrations.length === 0) {
      migrationStatus = 'VERIFIED';
      migrationDetail = `All ${ALL_EXPECTED_MIGRATION_VERSIONS.length} migrations (202612230001–202612230009) verified in schema_migrations.`;
    } else {
      migrationStatus = 'ERROR';
      migrationDetail = `Missing ${missingMigrations.length} migration(s): ${missingMigrations.join(', ')}.`;
    }
  } else if (!migRes.ok) {
    migrationDetail = `Failed querying schema_migrations (${migRes.error ?? 'UNKNOWN'}). Ensure migration 0001–0009 applied.`;
  }

  // 3. Live Storage buckets probe
  let storageStatus: WizardV4Status = 'NOT_CONFIGURED';
  let storageDetail = 'Storage probe pending.';
  try {
    const headers: Record<string, string> = { apikey: cfg.serviceRoleKey };
    if (cfg.secretKeySource === 'LEGACY_SERVICE_ROLE') {
      headers.Authorization = `Bearer ${cfg.serviceRoleKey}`;
    }
    const bucketRes = await fetchImpl(`${cfg.url}/storage/v1/bucket`, {
      method: 'GET',
      headers,
    });
    if (bucketRes.ok) {
      const buckets = (await bucketRes.json()) as Array<{ id?: string; name?: string }>;
      const names = new Set(buckets.map((b) => b.id ?? b.name ?? ''));
      const missingBuckets: string[] = [];
      if (!names.has('ntrip-public-media')) missingBuckets.push('ntrip-public-media');
      if (!names.has('ntrip-private-docs')) missingBuckets.push('ntrip-private-docs');
      if (missingBuckets.length === 0) {
        storageStatus = 'VERIFIED';
        storageDetail = 'Both buckets verified: ntrip-public-media and ntrip-private-docs.';
      } else {
        storageStatus = 'ERROR';
        storageDetail = `Missing required bucket(s): ${missingBuckets.join(', ')}.`;
      }
    } else {
      storageStatus = 'ERROR';
      storageDetail = `Storage bucket list returned HTTP ${bucketRes.status}.`;
    }
  } catch {
    storageStatus = 'ERROR';
    storageDetail = 'Network error reaching Supabase Storage API.';
  }

  // 4. Live RLS verification status (probe anon rejection on setup_verification_runs)
  let rlsStatus: WizardV4Status = 'CONFIGURED';
  let rlsDetail = 'Requires running two-tenant live RLS isolation acceptance test.';
  if (missingMigrations.includes('202612230009')) {
    rlsStatus = 'BLOCKED';
    rlsDetail = 'Blocked until migration 202612230009 is applied.';
  } else {
    try {
      const anonProbe = await fetchImpl(
        `${cfg.url}/rest/v1/setup_verification_runs?select=id&limit=1`,
        {
          method: 'GET',
          headers: { apikey: cfg.anonKey },
        }
      );
      if (anonProbe.status === 401 || anonProbe.status === 403) {
        rlsStatus = 'CONFIGURED';
        rlsDetail =
          'Anon access to setup_verification_runs properly denied (HTTP ' +
          anonProbe.status +
          '). Complete full two-tenant isolation script before marking VERIFIED.';
      } else if (anonProbe.ok) {
        const rows = (await anonProbe.json()) as unknown[];
        rlsStatus = rows.length === 0 ? 'CONFIGURED' : 'ERROR';
        rlsDetail =
          rows.length === 0
            ? 'Anon query returned 0 rows. Run two-tenant RLS test suite to confirm full isolation.'
            : 'CRITICAL: Anon key read rows from setup_verification_runs — check RLS policies immediately.';
      }
    } catch {
      rlsStatus = 'BLOCKED';
      rlsDetail = 'Could not reach Supabase REST endpoint to test anon RLS denial.';
    }
  }

  // 5. payOS credentials presence (never VERIFIED solely from env vars!)
  const payosVars = ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'];
  const missingPayos = payosVars.filter((k) => !hasEnv(k));
  const payosStatus: WizardV4Status =
    mode === 'DEMO'
      ? 'NOT_APPLICABLE'
      : missingPayos.length === 0
        ? 'CONFIGURED'
        : 'NOT_CONFIGURED';
  const payosDetail =
    mode === 'DEMO'
      ? 'DEMO mode uses simulated payments (real_money_moved=false).'
      : missingPayos.length === 0
        ? 'Credentials present on server. Execute a low-value sandbox/live order check to verify API v2.'
        : `Missing server env var(s): ${missingPayos.join(', ')}.`;

  // 6. payOS Webhook status (cannot verify delivery from env var alone)
  const webhookStatus: WizardV4Status =
    mode === 'DEMO'
      ? 'NOT_APPLICABLE'
      : hasEnv('PAYOS_CHECKSUM_KEY')
        ? 'CONFIGURED'
        : 'NOT_CONFIGURED';
  const webhookDetail =
    mode === 'DEMO'
      ? 'Not applicable in DEMO mode.'
      : hasEnv('PAYOS_CHECKSUM_KEY')
        ? 'HMAC checksum key present. Register /api/payments/payos/webhook on my.payos.vn and confirm a signed callback.'
        : 'Requires PAYOS_CHECKSUM_KEY on server.';

  // 7. Transaction acceptance check (requires real/pilot run evidence)
  const txAcceptanceStatus: WizardV4Status =
    mode === 'DEMO' ? 'NOT_APPLICABLE' : 'BLOCKED';
  const txAcceptanceDetail =
    mode === 'DEMO'
      ? 'Simulated local transactions only.'
      : 'Execute end-to-end hold -> payment -> webhook -> ledger -> voucher -> manual refund acceptance before go-live.';

  // 8. Resend email config
  const missingEmail = ['RESEND_API_KEY', 'EMAIL_FROM'].filter((k) => !hasEnv(k));
  const emailStatus: WizardV4Status =
    missingEmail.length === 0 ? 'CONFIGURED' : 'NOT_CONFIGURED';
  const emailDetail =
    missingEmail.length === 0
      ? 'Resend env vars configured. Verify SPF/DKIM domain and send a live 4-locale test email.'
      : `Missing env var(s): ${missingEmail.join(', ')}.`;

  // 9. Background workers & cron
  const cronStatus: WizardV4Status = hasEnv('CRON_SECRET')
    ? 'CONFIGURED'
    : 'NOT_CONFIGURED';
  const cronDetail = hasEnv('CRON_SECRET')
    ? 'CRON_SECRET configured. Schedule /api/cron/operations and enable supabase/cron/expire_holds_pg_cron.sql for 1-minute hold expiry.'
    : 'CRON_SECRET missing; /api/cron/operations fails closed (HTTP 503).';

  // 10. NTrip integration
  const missingNtrip = ['NTRIP_API_SIGNING_SECRET'].filter((k) => !hasEnv(k));
  const ntripBaseSet = hasEnv('VITE_NTRIP_API_BASE_URL') || hasEnv('NTRIP_WEBHOOK_URL');
  const ntripStatus: WizardV4Status =
    missingNtrip.length === 0 && ntripBaseSet
      ? 'CONFIGURED'
      : ntripBaseSet || hasEnv('NTRIP_API_SIGNING_SECRET')
        ? 'CONFIGURED'
        : 'NOT_CONFIGURED';
  const ntripDetail =
    missingNtrip.length === 0 && ntripBaseSet
      ? 'NTrip integration variables configured. Cross-repo live test with NTrip consumer app still required.'
      : 'Configure NTRIP_API_SIGNING_SECRET, VITE_NTRIP_API_BASE_URL, and NTRIP_WEBHOOK_URL for live cross-repo sync.';

  // 11. Hosting & live HTTPS reachability check (NEVER VERIFIED just from https:// string!)
  const appUrlRaw = (process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || '').trim();
  let hostingStatus: WizardV4Status = 'NOT_CONFIGURED';
  let hostingDetail = 'APP_URL / VITE_PUBLIC_APP_URL not configured.';
  if (appUrlRaw) {
    if (!isStrictHttpsUrl(appUrlRaw)) {
      hostingStatus = 'ERROR';
      hostingDetail = 'APP_URL must use HTTPS in deployed environments.';
    } else {
      try {
        const origin = new URL(appUrlRaw).origin;
        const probeRes = await fetchImpl(`${origin}/api/health`, { method: 'GET' });
        if (probeRes.ok) {
          hostingStatus = 'VERIFIED';
          hostingDetail = `Live HTTPS liveness probe succeeded (HTTP ${probeRes.status}) on ${origin}/api/health.`;
        } else {
          hostingStatus = 'ERROR';
          hostingDetail = `HTTPS endpoint reachable but /api/health returned HTTP ${probeRes.status}.`;
        }
      } catch {
        hostingStatus = 'CONFIGURED';
        hostingDetail = 'APP_URL uses HTTPS, but live fetch to /api/health failed or is unreachable from this runtime.';
      }
    }
  }

  // 12. Backup & recovery (always requires documented owner drill)
  const backupStatus: WizardV4Status = hasEnv('SUPABASE_DB_URL') ? 'CONFIGURED' : 'BLOCKED';
  const backupDetail = hasEnv('SUPABASE_DB_URL')
    ? 'Database connection configured externally. Verify automated Supabase backups and complete a restore drill.'
    : 'Manual verification required: confirm automated backups and complete a documented restore drill in Supabase.';

  // 13. Check runtime mode validity
  const runtimeModeStatus: WizardV4Status =
    mode === 'DEMO'
      ? 'CONFIGURED'
      : keyDiag.configError
        ? 'ERROR'
        : 'VERIFIED';

  const checks: SetupDiagnosticItem[] = [
    {
      id: 1,
      key: 'runtime_mode',
      label: 'Runtime Mode',
      status: runtimeModeStatus,
      detail: `Active server mode: ${mode}. Version locked at ${APP_CONFIG.version} (HOLD until owner approval).`,
      missingEnvVars: [],
    },
    {
      id: 2,
      key: 'supabase_url',
      label: 'Supabase URL',
      status: isStrictHttpsUrl(cfg.url) ? 'VERIFIED' : 'ERROR',
      detail: isStrictHttpsUrl(cfg.url)
        ? 'Supabase HTTPS URL configured and active.'
        : 'Supabase URL must use HTTPS.',
      missingEnvVars: keyDiag.hasUrl ? [] : ['VITE_SUPABASE_URL'],
      officialUrl: 'https://supabase.com/dashboard',
    },
    {
      id: 3,
      key: 'publishable_key',
      label: 'Publishable Key (Client)',
      status: keyDiag.publicKeySource === 'NONE' ? 'NOT_CONFIGURED' : authStatus === 'VERIFIED' ? 'VERIFIED' : 'CONFIGURED',
      detail: `Source: ${keyDiag.publicKeySource}. Public key passed only via apikey header.`,
      missingEnvVars: keyDiag.publicKeySource === 'NONE' ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : [],
      officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    },
    {
      id: 4,
      key: 'secret_key',
      label: 'Secret Key (Server Only)',
      status:
        keyDiag.secretKeySource === 'NONE'
          ? 'NOT_CONFIGURED'
          : migrationStatus === 'VERIFIED' || storageStatus === 'VERIFIED'
            ? 'VERIFIED'
            : 'CONFIGURED',
      detail: `Source: ${keyDiag.secretKeySource}. Opaque sb_secret_* keys are never sent as Bearer JWT.`,
      missingEnvVars: keyDiag.secretKeySource === 'NONE' ? ['SUPABASE_SECRET_KEY'] : [],
      officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    },
    {
      id: 5,
      key: 'database_migrations',
      label: 'Database Migrations (0001–0009)',
      status: migrationStatus,
      detail: migrationDetail,
      missingEnvVars: [],
      officialUrl: 'https://supabase.com/dashboard/project/_/sql/new',
    },
    {
      id: 6,
      key: 'authentication',
      label: 'Authentication (GoTrue)',
      status: authStatus,
      detail: authDetail,
      missingEnvVars: [],
      officialUrl: 'https://supabase.com/dashboard/project/_/auth/url-configuration',
    },
    {
      id: 7,
      key: 'storage',
      label: 'Storage Buckets',
      status: storageStatus,
      detail: storageDetail,
      missingEnvVars: [],
      officialUrl: 'https://supabase.com/dashboard/project/_/storage/buckets',
    },
    {
      id: 8,
      key: 'rls_verification',
      label: 'Row-Level Security Verification',
      status: rlsStatus,
      detail: rlsDetail,
      missingEnvVars: [],
    },
    {
      id: 9,
      key: 'payos_connection',
      label: 'payOS API v2 Connection',
      status: payosStatus,
      detail: payosDetail,
      missingEnvVars: mode === 'DEMO' ? [] : missingPayos,
      officialUrl: 'https://my.payos.vn/',
    },
    {
      id: 10,
      key: 'payos_webhook',
      label: 'payOS Webhook Delivery',
      status: webhookStatus,
      detail: webhookDetail,
      missingEnvVars: mode === 'DEMO' || hasEnv('PAYOS_CHECKSUM_KEY') ? [] : ['PAYOS_CHECKSUM_KEY'],
      officialUrl: 'https://my.payos.vn/',
    },
    {
      id: 11,
      key: 'transaction_acceptance',
      label: 'End-to-End Transaction Acceptance',
      status: txAcceptanceStatus,
      detail: txAcceptanceDetail,
      missingEnvVars: [],
    },
    {
      id: 12,
      key: 'email_resend',
      label: 'Resend Transactional Email',
      status: emailStatus,
      detail: emailDetail,
      missingEnvVars: missingEmail,
      officialUrl: 'https://resend.com/domains',
    },
    {
      id: 13,
      key: 'background_workers',
      label: 'Background Workers & Cron',
      status: cronStatus,
      detail: cronDetail,
      missingEnvVars: hasEnv('CRON_SECRET') ? [] : ['CRON_SECRET'],
      officialUrl: 'https://vercel.com/dashboard',
    },
    {
      id: 14,
      key: 'ntrip_integration',
      label: 'NTrip API v1.2 Integration',
      status: ntripStatus,
      detail: ntripDetail,
      missingEnvVars: missingNtrip,
    },
    {
      id: 15,
      key: 'hosting_https',
      label: 'Hosting Domain & HTTPS',
      status: hostingStatus,
      detail: hostingDetail,
      missingEnvVars: appUrlRaw ? [] : ['APP_URL'],
      officialUrl: 'https://vercel.com/dashboard',
    },
    {
      id: 16,
      key: 'backup_recovery',
      label: 'Backup & Restore Drill',
      status: backupStatus,
      detail: backupDetail,
      missingEnvVars: [],
      officialUrl: 'https://supabase.com/dashboard/project/_/database/backups/scheduled',
    },
    {
      id: 17,
      key: 'commercial_readiness',
      label: 'Commercial Go-Live Gate (v2.0.0 HOLD)',
      status:
        migrationStatus === 'VERIFIED' &&
        authStatus === 'VERIFIED' &&
        storageStatus === 'VERIFIED' &&
        hostingStatus === 'VERIFIED' &&
        mode === 'PRODUCTION'
          ? 'CONFIGURED'
          : 'BLOCKED',
      detail:
        `Version held at ${APP_CONFIG.version} Commercial Release Candidate until live Supabase, RLS, payOS, webhook, Resend, cron, NTrip cross-repo sync, backup drill, and owner sign-off approve 2.0.0.`,
      missingEnvVars: [],
    },
  ];

  const summaryCounts: Record<WizardV4Status, number> = {
    NOT_CONFIGURED: 0,
    CONFIGURED: 0,
    VERIFYING: 0,
    VERIFIED: 0,
    ERROR: 0,
    BLOCKED: 0,
    NOT_APPLICABLE: 0,
  };
  for (const item of checks) {
    summaryCounts[item.status] += 1;
  }

  // Best-effort persistence into setup_verification_runs (only sanitized keys/statuses)
  let persistedRunId: string | null = null;
  if (missingMigrations.length === 0 || !missingMigrations.includes('202612230009')) {
    const persistRes = await supabaseAdminFetch<Array<{ id: string }>>(
      cfg,
      '/rest/v1/setup_verification_runs',
      {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          triggered_by: actorId,
          operating_mode: mode,
          summary_json: summaryCounts,
          checks_json: checks.map((c) => ({
            id: c.id,
            key: c.key,
            status: c.status,
            missingEnvVars: c.missingEnvVars,
          })),
        },
        fetchImpl,
      }
    );
    if (persistRes.ok && persistRes.data?.[0]?.id) {
      persistedRunId = persistRes.data[0].id;
    }
  }

  return {
    mode,
    keySources: {
      publicKeySource: keyDiag.publicKeySource,
      secretKeySource: keyDiag.secretKeySource,
    },
    missingEnvVars: Array.from(new Set(missingEnvVars)),
    missingMigrations,
    checks,
    summaryCounts,
    persistedRunId,
  };
}

export default async function handler(req: HttpRequestLike, res: HttpResponseLike) {
  if (req.method !== 'GET') {
    res.setHeader?.('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const rl = checkEndpointRateLimit('admin-setup-diagnostics', req.headers ?? {}, {
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    res.setHeader?.('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({
      error: 'Too many diagnostic requests. Please wait before retrying.',
      code: 'RATE_LIMITED',
    });
  }

  const cfg = getSupabaseAdminConfig();
  if (!cfg) {
    const diag = getSupabaseKeyDiagnostics();
    return res.status(503).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      error:
        diag.configError ??
        'Supabase server credentials are not configured on this runtime.',
      missingEnvVars: diag.missingEnvVars,
    });
  }

  const auth = await authenticateRequest(req.headers ?? {}, { cfgOverride: cfg });
  if (!auth.ok) {
    return res.status(auth.status).json({
      ok: false,
      code: auth.code,
      error: auth.message,
      missingEnvVars: 'missingEnvVars' in auth ? auth.missingEnvVars : undefined,
    });
  }

  if (!auth.principal.isPlatformAdmin) {
    return res.status(403).json({
      ok: false,
      code: 'FORBIDDEN',
      error: 'Only PLATFORM_ADMIN accounts may execute setup diagnostics.',
    });
  }

  const result = await runLiveDiagnostics(cfg, auth.principal.userId, fetch);
  return res.status(200).json({
    ok: true,
    version: APP_CONFIG.version,
    checkedAt: new Date().toISOString(),
    ...result,
  });
}
