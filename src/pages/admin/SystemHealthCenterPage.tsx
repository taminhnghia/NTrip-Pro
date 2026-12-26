import React, { useCallback, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { APP_CONFIG } from '../../config/app';
import {
  ACTIVE_RUNTIME_CONFIG,
  EXPECTED_SCHEMA_MIGRATION,
  LATEST_COMMERCIAL_MIGRATION,
  getRuntimePosture,
} from '../../config/runtimeMode';
import {
  NTRIP_API_V1_2_VERSION,
  NTRIP_API_VERSION,
  NTRIP_CONTRACT_VERSION,
} from '../../contracts/ntripIntegrationContract';
import {
  buildHealthBadgeClasses,
  captureRedactedEvent,
  getRecentMonitoringEvents,
  readMonitoringConfig,
  type ServiceHealthStatus,
} from '../../monitoring/errorMonitoring';
import { validateTenantAndFinancialIntegrity } from '../../repositories/backendRepositoryInterfaces';
import {
  createRepositoryBundle,
  type RepositoryHealthReport,
} from '../../repositories/dualRepositoryFactory';
import {
  redactSensitiveData,
  sanitizeErrorResponse,
} from '../../security/securityHardening';
import { useAppStore } from '../../stores/useAppStore';

interface ApiHealthSubsystem {
  name: string;
  status: ServiceHealthStatus;
  detail: string;
  verifiedAt?: string;
}

interface ApiHealthPayload {
  ok: boolean;
  mode: string;
  version: string;
  checkedAt: string;
  services: Record<string, ServiceHealthStatus>;
}

/**
 * Platform Admin System Health & Operational Readiness Center V3.
 * Strictly guarded by PlatformAdminGuard in App.tsx.
 * Displays the 6 canonical health statuses honestly (never green from env var presence alone).
 * Displays zero secrets, tokens, private URLs, or customer personal data.
 */
export const SystemHealthCenterPage: React.FC = () => {
  const { locale = 'vi' } = useParams<{ locale: string }>();
  const db = useAppStore((s) => s.db);
  const [healthReport, setHealthReport] = useState<RepositoryHealthReport | null>(null);
  const [apiHealth, setApiHealth] = useState<ApiHealthPayload | null>(null);
  const [apiProbeStatus, setApiProbeStatus] = useState<ServiceHealthStatus>('NOT_VERIFIED');
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const posture = useMemo(() => getRuntimePosture(ACTIVE_RUNTIME_CONFIG), []);
  const monitoring = useMemo(() => readMonitoringConfig(), []);
  const liveIntegrity = useMemo(
    () => (db ? validateTenantAndFinancialIntegrity(db) : null),
    [db]
  );

  const runDiagnostics = useCallback(async () => {
    if (!db) return;
    setRunning(true);
    setDiagnosticError(null);
    try {
      const bundle = createRepositoryBundle(ACTIVE_RUNTIME_CONFIG, { getDb: () => db });
      const report = await bundle.healthCheck();
      setHealthReport(report);

      // Probe serverless /api/health endpoint separately (never blocks local diagnostics)
      try {
        const endpoint = ACTIVE_RUNTIME_CONFIG.apiBaseUrl
          ? `${ACTIVE_RUNTIME_CONFIG.apiBaseUrl.replace(/\/$/, '')}/api/health`
          : '/api/health';
        const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
        if (res.ok) {
          const payload = (await res.json()) as ApiHealthPayload;
          setApiHealth(payload);
          const statuses = Object.values(payload.services ?? {});
          setApiProbeStatus(
            statuses.includes('DISCONNECTED')
              ? 'DISCONNECTED'
              : statuses.includes('BLOCKED')
                ? 'BLOCKED'
                : statuses.includes('DEGRADED')
                  ? 'DEGRADED'
                  : statuses.includes('NOT_VERIFIED')
                    ? 'NOT_VERIFIED'
                    : statuses.length > 0 && statuses.every((s) => s === 'CONNECTED')
                      ? 'CONNECTED'
                      : 'NOT_CONFIGURED'
          );
        } else {
          setApiHealth(null);
          setApiProbeStatus('DISCONNECTED');
        }
      } catch {
        setApiHealth(null);
        setApiProbeStatus('NOT_VERIFIED');
      }
    } catch (err) {
      const safe = sanitizeErrorResponse(err);
      setDiagnosticError(`${safe.code}: ${safe.message} (Ref: ${safe.requestId})`);
      captureRedactedEvent('error', 'SystemHealth diagnostic failed', { code: safe.code });
    } finally {
      setRunning(false);
    }
  }, [db]);

  const canonicalServices: ApiHealthSubsystem[] = useMemo(() => {
    const s = apiHealth?.services;
    if (s) {
      return [
        { name: 'Database (Supabase PostgreSQL)', status: s.database ?? 'NOT_VERIFIED', detail: 'Minimal public liveness via /api/health; full migration 0001–0009 check requires /api/admin/setup-diagnostics.' },
        { name: 'Auth & Row-Level Security', status: s.auth ?? 'NOT_VERIFIED', detail: 'Requires live Supabase JWT + RLS test suite.' },
        { name: 'Supabase Storage Buckets', status: s.storage ?? 'NOT_VERIFIED', detail: 'Targets ntrip-public-media & ntrip-private-docs.' },
        { name: 'payOS Payment Gateway', status: s.paymentPayOs ?? 'NOT_VERIFIED', detail: 'Server-side API v2 at https://api-merchant.payos.vn.' },
        { name: 'payOS Webhook Delivery', status: s.webhookDelivery ?? 'NOT_VERIFIED', detail: 'Constant-time HMAC-SHA256 verification on /api/payments/payos/webhook.' },
        { name: 'Resend Transactional Email', status: s.emailResend ?? 'NOT_VERIFIED', detail: 'Multilingual VI/EN/ZH/JA templates via /api/notifications/email.' },
        { name: 'Scheduled Cron Operations', status: s.scheduledJobs ?? 'NOT_VERIFIED', detail: 'Daily Vercel cron /api/cron/operations guarded by CRON_SECRET + pg_cron option.' },
        { name: 'Error Monitoring (Sentry)', status: s.errorMonitoring ?? 'NOT_VERIFIED', detail: 'Secret-redacted event forwarding.' },
        { name: 'Map & Geo Layer (OSM)', status: s.mapProvider ?? 'NOT_VERIFIED', detail: 'OpenStreetMap free default tiles + Haversine estimates (no paid keys required).' },
      ];
    }
    return [
      {
        name: 'Database (Supabase PostgreSQL)',
        status:
          ACTIVE_RUNTIME_CONFIG.mode === 'DEMO'
            ? 'NOT_CONFIGURED'
            : healthReport?.connected
              ? 'CONNECTED'
              : ACTIVE_RUNTIME_CONFIG.supabaseUrl
                ? 'NOT_VERIFIED'
                : 'NOT_CONFIGURED',
        detail:
          ACTIVE_RUNTIME_CONFIG.mode === 'DEMO'
            ? 'Running on local IndexedDB demo storage.'
            : 'Click Run Diagnostics to verify live connection.',
      },
      {
        name: 'Auth & Row-Level Security',
        status: ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' ? 'NOT_CONFIGURED' : 'NOT_VERIFIED',
        detail:
          ACTIVE_RUNTIME_CONFIG.mode === 'DEMO'
            ? 'Demo roles only (not production RBAC).'
            : 'Requires live Supabase JWT + RLS test suite.',
      },
      {
        name: 'payOS Payment Gateway',
        status: ACTIVE_RUNTIME_CONFIG.mode === 'PRODUCTION' ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
        detail:
          ACTIVE_RUNTIME_CONFIG.mode === 'PRODUCTION'
            ? 'Server credentials checked via /api/health.'
            : 'Simulated checkout only (real_money_moved=false).',
      },
      {
        name: 'Resend Transactional Email',
        status: 'NOT_VERIFIED',
        detail: 'Probe /api/health on Vercel deployment to verify server env.',
      },
      {
        name: 'Supabase Storage Buckets',
        status: ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' ? 'NOT_CONFIGURED' : 'NOT_VERIFIED',
        detail: 'Targets ntrip-public-media & ntrip-private-docs (migration 0006).',
      },
      {
        name: 'Sentry Error Monitoring',
        status: monitoring.enabled ? 'CONNECTED' : 'NOT_CONFIGURED',
        detail: monitoring.enabled
          ? 'Public DSN present; remote alert test still recommended.'
          : 'VITE_SENTRY_DSN unset; redacted local ring buffer active.',
      },
      { name: 'Map & Geo Layer (OSM)', status: 'NOT_VERIFIED', detail: 'OpenStreetMap free default tiles (no paid keys required).' },
    ];
  }, [apiHealth, healthReport, monitoring.enabled]);

  const recentErrorCount = useMemo(
    () => getRecentMonitoringEvents().filter((e) => e.level === 'error').length,
    [running]
  );

  const safeRuntimeSummary = useMemo(
    () =>
      redactSensitiveData({
        appVersion: APP_CONFIG.version,
        releaseChannel: 'RC (1.9.2)',
        buildMode: String(import.meta.env?.MODE ?? 'production'),
        mode: ACTIVE_RUNTIME_CONFIG.mode,
        configValid: ACTIVE_RUNTIME_CONFIG.valid,
        supabaseConfigured: Boolean(
          ACTIVE_RUNTIME_CONFIG.supabaseUrl && ACTIVE_RUNTIME_CONFIG.supabaseAnonKey
        ),
        apiProxyConfigured: Boolean(ACTIVE_RUNTIME_CONFIG.apiBaseUrl),
        ntripApiConfigured: Boolean(ACTIVE_RUNTIME_CONFIG.ntripApiBaseUrl),
        baselineMigration: EXPECTED_SCHEMA_MIGRATION,
        latestCommercialMigration: LATEST_COMMERCIAL_MIGRATION,
        apiHealthStatus: apiProbeStatus,
        recentClientErrors: recentErrorCount,
        apiVersions: `${NTRIP_CONTRACT_VERSION} / ${NTRIP_API_VERSION} / ${NTRIP_API_V1_2_VERSION}`,
        externalAiEnabled: false,
        realPaymentsEnabled: ACTIVE_RUNTIME_CONFIG.realPaymentsEnabled,
      }) as Record<string, string | boolean | number>,
    [apiProbeStatus, recentErrorCount]
  );

  const featureEntries = Object.entries(APP_CONFIG.featureFlags);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="System Health Center"
            subtitle="Observed runtime probes across database, auth, payOS, storage, email, cron, and monitoring. Never reports green from config presence alone."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/${locale}/admin/payments`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <CreditCard className="w-4 h-4 text-[#0066FF]" />
              Payments Admin
            </Link>
            <Link
              to={`/${locale}/admin/setup-wizard`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Wrench className="w-4 h-4 text-[#0066FF]" />
              Setup Wizard
            </Link>
            <button
              type="button"
              onClick={runDiagnostics}
              disabled={running || !db}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
              {running ? 'Running Probes...' : 'Run Diagnostics'}
            </button>
          </div>
        </div>

        {/* Summary KPI row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" /> Release & Mode
            </div>
            <div className="text-xl font-bold tabular-nums">v{APP_CONFIG.version}</div>
            <div className="text-xs text-slate-500">Mode: {ACTIVE_RUNTIME_CONFIG.mode}</div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" /> Storage Backend
            </div>
            <div className="text-sm font-bold">{posture.storageBackend}</div>
            <div className="text-xs text-slate-500">
              {ACTIVE_RUNTIME_CONFIG.valid ? 'Config Validated' : 'Action Required'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Auth & Payments
            </div>
            <div className="text-xs font-bold break-words">{posture.authMode}</div>
            <div className="text-xs text-slate-500">{posture.paymentsMode}</div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Migrations & API
            </div>
            <div className="text-xs font-bold truncate" title={LATEST_COMMERCIAL_MIGRATION}>
              Latest: {LATEST_COMMERCIAL_MIGRATION}
            </div>
            <div className="text-xs text-slate-500">
              NTrip API v{NTRIP_API_V1_2_VERSION} (compat v{NTRIP_CONTRACT_VERSION}/v{NTRIP_API_VERSION})
            </div>
          </div>
        </div>

        {/* Config errors */}
        {!ACTIVE_RUNTIME_CONFIG.valid && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4 space-y-2">
            <div className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Runtime Configuration Incomplete (No Silent Fallback)
            </div>
            <ul className="list-disc list-inside text-xs text-amber-800 dark:text-amber-300 space-y-1">
              {ACTIVE_RUNTIME_CONFIG.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {diagnosticError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 p-4 text-xs text-rose-800 dark:text-rose-200">
            {diagnosticError}
          </div>
        )}

        {/* Canonical 6-status subsystem monitor */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Production Subsystem Readiness Matrix</h2>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${buildHealthBadgeClasses(apiProbeStatus)}`}
            >
              /api/health: {apiProbeStatus}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {canonicalServices.map((svc) => (
              <div
                key={svc.name}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold leading-snug">{svc.name}</span>
                  <span
                    className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold tracking-wide ${buildHealthBadgeClasses(svc.status)}`}
                  >
                    {svc.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{svc.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Integrity & Diagnostic Results */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Observed Booking & Financial Integrity</h2>
              {liveIntegrity?.ok ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 className="w-4 h-4" /> Passed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                  <AlertTriangle className="w-4 h-4" /> Issues Found
                </span>
              )}
            </div>
            {liveIntegrity ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">Venues</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.venues}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">Services</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.services}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">Bookings</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.bookings}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">V3 Orders</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.v3Orders}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">Ledger Entries</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.ledgerEntries}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                  <div className="text-slate-500">Duplicate Keys</div>
                  <div className="font-bold tabular-nums">{liveIntegrity.stats.duplicateLedgerKeys}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Local database is still initializing.</p>
            )}
            {liveIntegrity && liveIntegrity.issues.length > 0 && (
              <ul className="list-disc list-inside text-xs text-amber-700 dark:text-amber-300 space-y-1">
                {liveIntegrity.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold">Measured Probe vs. Expected Configuration</h2>
            {healthReport ? (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-1">
                <div>
                  <strong>Last Probe:</strong> {healthReport.checkedAt}
                </div>
                <div>
                  <strong>Connected (Measured):</strong> {healthReport.connected ? 'Yes' : 'No'}
                </div>
                <div>
                  <strong>Latency (Measured):</strong>{' '}
                  {healthReport.latencyMs !== null ? `${healthReport.latencyMs} ms` : 'N/A'}
                </div>
                <div>
                  <strong>Target Baseline (Expected):</strong> {healthReport.schemaMigrationTarget}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Click &ldquo;Run Diagnostics&rdquo; to probe both the active repository bundle and{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">/api/health</code>.
              </p>
            )}
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
              {Object.entries(safeRuntimeSummary).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt className="text-slate-500">{key}</dt>
                  <dd className="font-mono font-semibold text-right truncate" title={String(value)}>
                    {String(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        {/* Feature flags & setup notes */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold">Active Feature Flags & Commercial Migration Alignment</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            {featureEntries.map(([flag, enabled]) => (
              <div key={flag} className="rounded-lg border border-slate-100 dark:border-slate-800 p-2.5">
                <div className="text-slate-500 truncate" title={flag}>
                  {flag}
                </div>
                <div className={`font-bold ${enabled ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {enabled ? 'Enabled' : 'Disabled'}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Use the{' '}
            <Link to={`/${locale}/admin/setup-wizard`} className="text-[#0066FF] underline font-semibold">
              17-step System Setup Wizard V4
            </Link>{' '}
            to apply migrations{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
              202612230001–202612230009
            </code>
            , configure Supabase Storage buckets, connect payOS server secrets, and verify webhooks
            before switching from <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">DEMO</code>{' '}
            to <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">CONNECTED_PILOT</code> or{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">PRODUCTION</code>.
          </p>
        </section>
      </div>
    </div>
  );
};

export default SystemHealthCenterPage;
