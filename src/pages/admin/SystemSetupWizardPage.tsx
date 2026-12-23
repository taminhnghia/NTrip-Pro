import React, { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { ACTIVE_RUNTIME_CONFIG, REQUIRED_SCHEMA_MIGRATIONS } from '../../config/runtimeMode';
import {
  buildHealthBadgeClasses,
  type ServiceHealthStatus,
} from '../../monitoring/errorMonitoring';

interface WizardStep {
  number: number;
  title: string;
  summary: string;
  envVars: string[];
  officialUrl?: string;
  officialLabel?: string;
  verificationHint: string;
}

const SETUP_STEPS: WizardStep[] = [
  {
    number: 1,
    title: 'Database Connection (Supabase PostgreSQL)',
    summary: 'Create a dedicated production Supabase project separate from any demo or NTrip database.',
    envVars: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_DB_URL'],
    officialUrl: 'https://supabase.com/dashboard',
    officialLabel: 'Open Supabase Dashboard',
    verificationHint: 'Confirm project URL uses HTTPS and only the public anon key uses the VITE_ prefix.',
  },
  {
    number: 2,
    title: 'Database Migrations (0001–0007)',
    summary: `Apply all ${REQUIRED_SCHEMA_MIGRATIONS.length + 1} forward-only SQL migrations (0001–0007) in chronological order via Supabase CLI or SQL Editor.`,
    envVars: ['SUPABASE_DB_URL'],
    verificationHint: 'Verify schema_migrations tracks up to 202612230007_release12_security_and_workers.',
  },
  {
    number: 3,
    title: 'Authentication & Row-Level Security',
    summary: 'Configure Email/OAuth redirect URLs for /vi, /en, /zh, and /ja routes and verify RLS policies across all tenant tables.',
    envVars: ['VITE_PUBLIC_APP_URL'],
    verificationHint: 'Test that anonymous users cannot read private bookings, orders, or payment logs.',
  },
  {
    number: 4,
    title: 'Supabase Storage Buckets',
    summary: 'Confirm buckets ntrip-public-media (public read) and ntrip-private-docs (private signed URLs) exist with MIME/size limits.',
    envVars: ['VITE_SUPABASE_URL'],
    verificationHint: 'Upload a sample image to ntrip-public-media and verify unauthenticated access fails on ntrip-private-docs.',
  },
  {
    number: 5,
    title: 'Payment Provider (payOS API v2)',
    summary: 'Create a payOS merchant channel and add server-only credentials inside Vercel Environment Variables.',
    envVars: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
    officialUrl: 'https://my.payos.vn/',
    officialLabel: 'Open payOS Merchant Portal',
    verificationHint: 'Never place PAYOS_* keys under VITE_* or paste secrets into browser fields.',
  },
  {
    number: 6,
    title: 'Webhook Registration & Signature Test',
    summary: 'Register https://<your-domain>/api/payments/payos/webhook in payOS and verify constant-time HMAC-SHA256 validation.',
    envVars: ['PAYOS_CHECKSUM_KEY'],
    verificationHint: 'Confirm unsigned POST requests receive HTTP 401 and duplicate payloads are safely ignored.',
  },
  {
    number: 7,
    title: 'Transactional Email (Resend)',
    summary: 'Verify your sending domain (SPF, DKIM, DMARC) in Resend and configure multilingual email sender env vars.',
    envVars: ['RESEND_API_KEY', 'EMAIL_FROM'],
    officialUrl: 'https://resend.com/domains',
    officialLabel: 'Open Resend Domains',
    verificationHint: 'Send a live test email in VI, EN, ZH, and JA after domain DNS verification completes.',
  },
  {
    number: 8,
    title: 'Domain, DNS & Vercel Hosting',
    summary: 'Attach your custom domain with HTTPS on Vercel, confirm /api/* bypasses SPA rewrites, and verify daily cron secret.',
    envVars: ['VITE_API_BASE_URL', 'CRON_SECRET', 'APP_URL'],
    officialUrl: 'https://vercel.com/dashboard',
    officialLabel: 'Open Vercel Dashboard',
    verificationHint: 'Check /vi, /en, /zh, /ja hard refreshes return HTTP 200 and /api/cron/operations returns 401 without CRON_SECRET.',
  },
  {
    number: 9,
    title: 'Error Monitoring & Cron Alerts',
    summary: 'Connect Sentry DSN for redacted runtime alerting and verify scheduled job runs populate public.scheduled_job_runs.',
    envVars: ['VITE_SENTRY_DSN', 'SENTRY_DSN'],
    officialUrl: 'https://sentry.io/',
    officialLabel: 'Open Sentry Console',
    verificationHint: 'Trigger a controlled warning event and confirm tokens/emails are stripped before ingestion.',
  },
  {
    number: 10,
    title: 'Production Readiness Validation & Cutover',
    summary: 'Run full E2E checks, backup/restore drill, live VND 10,000 payOS test, then set VITE_OPERATING_MODE=PRODUCTION.',
    envVars: ['VITE_OPERATING_MODE'],
    verificationHint: 'Do not promote package version to 2.0.0 until every gate in docs/GO_LIVE_CHECKLIST.md passes.',
  },
];

/**
 * Privileged 10-Step System Setup Wizard (Platform Admin Only).
 * Strictly guarded by PlatformAdminGuard in App.tsx.
 * Stores NO secrets in React state, localStorage, or IndexedDB — checklist ticks only.
 */
export const SystemSetupWizardPage: React.FC = () => {
  const { locale = 'vi' } = useParams<{ locale: string }>();
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [healthStatus, setHealthStatus] = useState<ServiceHealthStatus>('NOT_VERIFIED');
  const [checking, setChecking] = useState(false);

  const toggleStep = useCallback((stepNum: number) => {
    setCheckedSteps((prev) =>
      prev.includes(stepNum) ? prev.filter((n) => n !== stepNum) : [...prev, stepNum]
    );
  }, []);

  const runLiveHealthTest = useCallback(async () => {
    setChecking(true);
    try {
      const endpoint = ACTIVE_RUNTIME_CONFIG.apiBaseUrl
        ? `${ACTIVE_RUNTIME_CONFIG.apiBaseUrl.replace(/\/$/, '')}/api/health`
        : '/api/health';
      const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const payload = (await res.json()) as { services?: Record<string, ServiceHealthStatus> };
        const statuses = Object.values(payload.services ?? {});
        setHealthStatus(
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
        setHealthStatus('DISCONNECTED');
      }
    } catch {
      setHealthStatus('NOT_VERIFIED');
    } finally {
      setChecking(false);
    }
  }, []);

  const progressPct = Math.round((checkedSteps.length / SETUP_STEPS.length) * 100);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              to={`/${locale}/admin/system-health`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0066FF]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to System Health
            </Link>
            <PageHeader
              title="System Setup Wizard (10 Steps)"
              subtitle="Guided production cutover checklist for Supabase, payOS, Resend, Vercel, and monitoring. No plaintext secrets are ever entered or stored in the browser."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-2.5 py-1.5 rounded-lg border text-xs font-bold ${buildHealthBadgeClasses(healthStatus)}`}
            >
              /api/health: {healthStatus}
            </span>
            <button
              type="button"
              onClick={runLiveHealthTest}
              disabled={checking}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Testing...' : 'Test /api/health'}
            </button>
          </div>
        </div>

        {/* Security & Progress Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Active Mode: {ACTIVE_RUNTIME_CONFIG.mode} · Manual Review Checklist
            </span>
            <span className="font-mono font-bold tabular-nums">
              {checkedSteps.length} / {SETUP_STEPS.length} ({progressPct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#0066FF] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Checklist ticks are session-only acknowledgements for operators. Actual service status is determined strictly by live server probes and verification tests.
          </p>
        </div>

        {/* 10 Steps */}
        <ol className="space-y-3">
          {SETUP_STEPS.map((step) => {
            const done = checkedSteps.includes(step.number);
            return (
              <li
                key={step.number}
                className={`rounded-xl border p-4 sm:p-5 bg-white dark:bg-slate-900 transition-colors ${
                  done
                    ? 'border-emerald-300 dark:border-emerald-800'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleStep(step.number)}
                    aria-label={`Mark step ${step.number} complete`}
                    className="mt-0.5 shrink-0 text-[#0066FF] hover:opacity-80"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold">
                        {step.number}. {step.title}
                      </h2>
                      {step.officialUrl && (
                        <a
                          href={step.officialUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0066FF] hover:underline"
                        >
                          {step.officialLabel}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {step.summary}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {step.envVars.map((envVar) => (
                        <code
                          key={envVar}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                        >
                          {envVar}
                        </code>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      <strong>Verify:</strong> {step.verificationHint}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

export default SystemSetupWizardPage;
