import React, { useCallback, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Database, RefreshCw, ShieldCheck, Server } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { APP_CONFIG } from '../../config/app';
import {
  ACTIVE_RUNTIME_CONFIG,
  EXPECTED_SCHEMA_MIGRATION,
  getRuntimePosture,
} from '../../config/runtimeMode';
import { NTRIP_API_VERSION, NTRIP_CONTRACT_VERSION } from '../../contracts/ntripIntegrationContract';
import { validateTenantAndFinancialIntegrity } from '../../repositories/backendRepositoryInterfaces';
import { createRepositoryBundle, type RepositoryHealthReport } from '../../repositories/dualRepositoryFactory';
import { redactSensitiveData, sanitizeErrorResponse } from '../../security/securityHardening';
import { useAppStore } from '../../stores/useAppStore';

/**
 * Platform Admin System Health & Operational Readiness Center.
 * Strictly guarded by PlatformAdminGuard in App.tsx.
 * Displays zero secrets, tokens, private URLs, or customer personal data.
 */
export const SystemHealthCenterPage: React.FC = () => {
  const db = useAppStore((s) => s.db);
  const [healthReport, setHealthReport] = useState<RepositoryHealthReport | null>(null);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const posture = useMemo(() => getRuntimePosture(ACTIVE_RUNTIME_CONFIG), []);
  const liveIntegrity = useMemo(() => (db ? validateTenantAndFinancialIntegrity(db) : null), [db]);

  const runDiagnostics = useCallback(async () => {
    if (!db) return;
    setRunning(true);
    setDiagnosticError(null);
    try {
      const bundle = createRepositoryBundle(ACTIVE_RUNTIME_CONFIG, { getDb: () => db });
      const report = await bundle.healthCheck();
      setHealthReport(report);
    } catch (err) {
      const safe = sanitizeErrorResponse(err);
      setDiagnosticError(`${safe.code}: ${safe.message} (Ref: ${safe.requestId})`);
    } finally {
      setRunning(false);
    }
  }, [db]);

  const safeRuntimeSummary = useMemo(
    () =>
      redactSensitiveData({
        appVersion: APP_CONFIG.version,
        mode: ACTIVE_RUNTIME_CONFIG.mode,
        configValid: ACTIVE_RUNTIME_CONFIG.valid,
        supabaseConfigured: Boolean(ACTIVE_RUNTIME_CONFIG.supabaseUrl && ACTIVE_RUNTIME_CONFIG.supabaseAnonKey),
        apiProxyConfigured: Boolean(ACTIVE_RUNTIME_CONFIG.apiBaseUrl),
        ntripApiConfigured: Boolean(ACTIVE_RUNTIME_CONFIG.ntripApiBaseUrl),
        schemaMigrationTarget: EXPECTED_SCHEMA_MIGRATION,
        contractVersion: NTRIP_CONTRACT_VERSION,
        apiVersion: NTRIP_API_VERSION,
        externalAiEnabled: false,
        realPaymentsEnabled: false,
      }) as Record<string, string | boolean>,
    []
  );

  const featureEntries = Object.entries(APP_CONFIG.featureFlags);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="System Health Center"
            subtitle="Dual-mode runtime readiness, database integrity, migration alignment, and integration status."
          />
          <button
            type="button"
            onClick={runDiagnostics}
            disabled={running || !db}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
            {running ? 'Running Diagnostics...' : 'Run Diagnostics'}
          </button>
        </div>

        {/* Summary KPI row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" /> Release Version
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
              <ShieldCheck className="w-3.5 h-3.5" /> Auth Posture
            </div>
            <div className="text-xs font-bold break-words">{posture.authMode}</div>
            <div className="text-xs text-slate-500">
              Payments: Simulated Only
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Schema & API
            </div>
            <div className="text-xs font-bold truncate" title={EXPECTED_SCHEMA_MIGRATION}>
              {EXPECTED_SCHEMA_MIGRATION}
            </div>
            <div className="text-xs text-slate-500">
              NTrip API v{NTRIP_API_VERSION} (compat v{NTRIP_CONTRACT_VERSION})
            </div>
          </div>
        </div>

        {/* Config errors or warnings */}
        {!ACTIVE_RUNTIME_CONFIG.valid && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4 space-y-2">
            <div className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Connected Pilot Configuration Incomplete (No Silent Fallback)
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

        {/* Integrity & Diagnostic Results */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Tenant & Financial Integrity Check</h2>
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
            <h2 className="text-sm font-bold">Diagnostic Probe & Redacted Posture</h2>
            {healthReport ? (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-1">
                <div><strong>Last Check:</strong> {healthReport.checkedAt}</div>
                <div><strong>Connected:</strong> {healthReport.connected ? 'Yes' : 'No'}</div>
                <div><strong>Latency:</strong> {healthReport.latencyMs !== null ? `${healthReport.latencyMs} ms` : 'N/A'}</div>
                <div><strong>Target Migration:</strong> {healthReport.schemaMigrationTarget}</div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Click &ldquo;Run Diagnostics&rdquo; to probe the active repository bundle without exposing secrets or personal records.
              </p>
            )}
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
              {Object.entries(safeRuntimeSummary).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt className="text-slate-500">{key}</dt>
                  <dd className="font-mono font-semibold text-right">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        {/* Feature flags & setup notes */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold">Active Feature Flags & Connected Pilot Setup</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            {featureEntries.map(([flag, enabled]) => (
              <div key={flag} className="rounded-lg border border-slate-100 dark:border-slate-800 p-2.5">
                <div className="text-slate-500 truncate" title={flag}>{flag}</div>
                <div className={`font-bold ${enabled ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {enabled ? 'Enabled' : 'Disabled'}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            To enable <strong>CONNECTED_PILOT</strong> mode on Vercel Preview or local testing, apply SQL migrations{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">202612230001–202612230003</code>{' '}
            to an isolated Supabase project and set public variables{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">VITE_OPERATING_MODE=CONNECTED_PILOT</code>,{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">VITE_SUPABASE_URL</code>, and{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">VITE_SUPABASE_ANON_KEY</code>.
            Never expose privileged server keys using the <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">VITE_</code> prefix.
          </p>
        </section>
      </div>
    </div>
  );
};

export default SystemHealthCenterPage;
