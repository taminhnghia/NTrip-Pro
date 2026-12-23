import React, { useCallback, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  RefreshCw,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { ACTIVE_RUNTIME_CONFIG } from '../../config/runtimeMode';
import {
  buildHealthBadgeClasses,
  captureRedactedEvent,
  type ServiceHealthStatus,
} from '../../monitoring/errorMonitoring';
import {
  buildFinancialOpsSnapshot,
  buildSettlementSchedule,
  exportFinancialReportCsv,
} from '../../services/financialOpsService';
import { useAppStore } from '../../stores/useAppStore';

interface ProviderEntry {
  id: string;
  label: string;
  role: 'PRIMARY' | 'SECONDARY' | 'OPTIONAL' | 'DEMO';
  status: ServiceHealthStatus;
  envKeys: string[];
  notes: string;
}

/**
 * Payment Administration Center (Platform Admin Only).
 * Strictly guarded by PlatformAdminGuard in App.tsx.
 * Displays ONLY masked environment key names — NEVER accepts or stores plaintext secrets in the browser.
 */
export const PaymentAdminCenterPage: React.FC = () => {
  const { locale = 'vi' } = useParams<{ locale: string }>();
  const db = useAppStore((s) => s.db);
  const [probeStatus, setProbeStatus] = useState<ServiceHealthStatus>('NOT_VERIFIED');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  const isProd = ACTIVE_RUNTIME_CONFIG.mode === 'PRODUCTION';
  const webhookUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/api/payments/payos/webhook`;
    }
    return 'https://ntrip-pro.vercel.app/api/payments/payos/webhook';
  }, []);

  const financialSnapshot = useMemo(
    () => (db?.multiService ? buildFinancialOpsSnapshot(db.multiService) : null),
    [db]
  );

  const settlements = useMemo(
    () => (db?.multiService ? buildSettlementSchedule(db.multiService) : []),
    [db]
  );

  const providers: ProviderEntry[] = useMemo(
    () => [
      {
        id: 'payos',
        label: 'payOS (VietQR / Bank Transfer)',
        role: 'PRIMARY',
        status: isProd ? probeStatus : 'NOT_CONFIGURED',
        envKeys: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
        notes: 'Server-side API v2 at https://api-merchant.payos.vn with HMAC-SHA256 webhook verification.',
      },
      {
        id: 'vnpay',
        label: 'VNPay Gateway',
        role: 'OPTIONAL',
        status: 'NOT_CONFIGURED',
        envKeys: ['VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET'],
        notes: 'Adapter contract ready; credentials deferred until commercial contract.',
      },
      {
        id: 'momo',
        label: 'MoMo Business',
        role: 'OPTIONAL',
        status: 'NOT_CONFIGURED',
        envKeys: ['MOMO_PARTNER_CODE', 'MOMO_ACCESS_KEY', 'MOMO_SECRET_KEY'],
        notes: 'Optional e-wallet adapter placeholder.',
      },
      {
        id: 'stripe',
        label: 'Stripe (International Cards)',
        role: 'OPTIONAL',
        status: 'NOT_CONFIGURED',
        envKeys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
        notes: 'Optional international card settlement placeholder.',
      },
      {
        id: 'bank_transfer',
        label: 'Manual Bank Transfer',
        role: 'SECONDARY',
        status: 'CONNECTED',
        envKeys: [],
        notes: 'Reconciled manually by Accountant role with append-only ledger posting.',
      },
      {
        id: 'cash_qr_demo',
        label: 'Cash / Simulated QR (Demo)',
        role: 'DEMO',
        status: isProd ? 'NOT_CONFIGURED' : 'CONNECTED',
        envKeys: [],
        notes: 'Marks real_money_moved=false; strictly disabled for live commercial capture.',
      },
    ],
    [isProd, probeStatus]
  );

  const probePayOsHealth = useCallback(async () => {
    setProbing(true);
    try {
      const endpoint = ACTIVE_RUNTIME_CONFIG.apiBaseUrl
        ? `${ACTIVE_RUNTIME_CONFIG.apiBaseUrl.replace(/\/$/, '')}/api/health`
        : '/api/health';
      const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        setProbeStatus('DISCONNECTED');
      } else {
        const data = (await res.json()) as {
          services?: Record<string, ServiceHealthStatus>;
        };
        setProbeStatus(data.services?.paymentPayOs ?? 'NOT_VERIFIED');
      }
      setLastCheckedAt(new Date().toISOString());
    } catch {
      setProbeStatus('NOT_VERIFIED');
      setLastCheckedAt(new Date().toISOString());
      captureRedactedEvent('warning', 'payOS health probe unreachable');
    } finally {
      setProbing(false);
    }
  }, []);

  const handleExportCsv = useCallback(() => {
    if (!financialSnapshot) return;
    const csv = exportFinancialReportCsv(financialSnapshot, settlements);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ntrip-pro-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [financialSnapshot, settlements]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              to={`/${locale}/admin/system-health`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0066FF]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to System Health
            </Link>
            <PageHeader
              title="Payment Administration Center"
              subtitle="Masked server-side gateway posture, payOS webhook registration, refund approval controls, and formula-safe CSV reconciliation export."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!financialSnapshot}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#0066FF]" />
              Export Reconciliation CSV
            </button>
            <button
              type="button"
              onClick={probePayOsHealth}
              disabled={probing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${probing ? 'animate-spin' : ''}`} />
              {probing ? 'Checking...' : 'Check payOS Status'}
            </button>
          </div>
        </div>

        {/* Security Notice */}
        <div className="rounded-xl border border-sky-200 bg-sky-50 dark:bg-sky-950/30 dark:border-sky-800 p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
          <div className="text-xs text-sky-900 dark:text-sky-200 space-y-1">
            <div className="font-bold">Zero Browser Secrets Policy</div>
            <p className="leading-relaxed">
              This console never displays, accepts, or saves plaintext API keys or checksum secrets. Configure{' '}
              <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-900">PAYOS_CLIENT_ID</code>,{' '}
              <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-900">PAYOS_API_KEY</code>, and{' '}
              <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-900">PAYOS_CHECKSUM_KEY</code>{' '}
              exclusively inside Vercel server environment variables.
            </p>
          </div>
        </div>

        {/* Mode & Webhook Registration */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Active Payment Mode
            </div>
            <div className="text-lg font-bold">{ACTIVE_RUNTIME_CONFIG.mode}</div>
            <div className="text-xs text-slate-500">
              {ACTIVE_RUNTIME_CONFIG.realPaymentsEnabled
                ? 'Live server-side payOS enabled (subject to credentials).'
                : 'Simulated only — no real money moved.'}
            </div>
          </div>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Webhook className="w-3.5 h-3.5" /> Registered payOS Webhook URL
            </div>
            <code className="block text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 break-all">
              {webhookUrl}
            </code>
            <p className="text-[11px] text-slate-500">
              Verifies HMAC-SHA256 signatures in constant time, rejects duplicates, amount mismatches, currency mismatches, and routes late payments to manual review.
              {lastCheckedAt ? ` Last checked: ${lastCheckedAt}.` : ''}
            </p>
          </div>
        </div>

        {/* Payment Providers Grid */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#0066FF]" /> Payment Providers & Masked Env Keys
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Provider</th>
                  <th className="py-2 pr-4 font-semibold">Role</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Required Server Env Vars (Masked)</th>
                  <th className="py-2 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {providers.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-semibold whitespace-nowrap">{p.label}</td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">{p.role}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold ${buildHealthBadgeClasses(p.status)}`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {p.envKeys.length > 0 ? p.envKeys.map((k) => `${k}=••••`).join(', ') : 'None required'}
                    </td>
                    <td className="py-3 text-slate-500 leading-relaxed">{p.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Webhook Log & Refund Approval Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold">Webhook Event Audit Log</h2>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Live table requires hosted Supabase migration 0006
              </div>
              <p className="leading-relaxed">
                Signed webhook receipts are persisted to{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-900">
                  public.payos_webhook_events
                </code>{' '}
                with unique deduplication keys and status transitions (RECEIVED, PROCESSED,
                DUPLICATE, REJECTED, MANUAL_REVIEW).
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold">Refund Approval & Settlement Monitor</h2>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Refund requests enforce role-based approval (ACCOUNTANT / COMPANY_OWNER / PLATFORM_ADMIN) and prevent refunding more than captured amount minus prior refunds.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  {settlements.length} partner settlement batch(es) currently tracked in Financial Operations Center.
                </span>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <Link
                  to={`/${locale}/app/financial-ops`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
                >
                  Open Financial Ops Center
                </Link>
                <Link
                  to={`/${locale}/admin/setup-wizard`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Configure via Setup Wizard
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default PaymentAdminCenterPage;
