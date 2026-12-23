import React, { useMemo, useState } from 'react';
import { Download, DollarSign, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import {
  buildFinancialOpsSnapshot,
  buildSettlementSchedule,
  exportFinancialReportCsv,
} from '../../services/financialOpsService';
import { PAYMENT_PROVIDER_ADAPTERS, type PaymentChannelCode } from '../../services/paymentOrchestrationService';

/**
 * Financial Operations Center (Mega Release 10 · Section 07).
 * Integer minor currency units, tenant-scoped KPIs, simulated payment adapters,
 * settlement schedule, and formula-safe CSV export.
 */
export const FinancialOperationsCenterPage: React.FC = () => {
  const { money } = useI18n();
  const db = useAppStore((s) => s.db);
  const [selectedVenueId, setSelectedVenueId] = useState<string>('ALL');
  const [selectedChannel, setSelectedChannel] = useState<PaymentChannelCode>('QR_SIMULATION');
  const [simNotice, setSimNotice] = useState<string | null>(null);

  const ms = db?.multiService;
  const snapshot = useMemo(
    () => (ms ? buildFinancialOpsSnapshot(ms, { venueId: selectedVenueId }) : null),
    [ms, selectedVenueId]
  );
  const schedule = useMemo(() => (ms ? buildSettlementSchedule(ms) : []), [ms]);

  const handleExportCsv = () => {
    if (!snapshot) return;
    const csv = exportFinancialReportCsv(snapshot, schedule);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ntrip-pro-financial-ops-${selectedVenueId.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSimulatePayment = () => {
    const adapter = PAYMENT_PROVIDER_ADAPTERS[selectedChannel];
    const intent = adapter.initiatePayment({
      tenantId: selectedVenueId,
      orderId: 'demo-preview-order',
      idempotencyKey: `sim-${Date.now().toString(36)}`,
      kind: 'FULL_PAYMENT',
      amountMinor: 100000,
      currency: 'VND',
    });
    setSimNotice(`${intent.label} • Ref: ${intent.referenceCode}`);
  };

  if (!ms || !snapshot) {
    return (
      <div className="p-6 text-sm text-slate-500">Loading Financial Operations Center...</div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Financial Operations Center"
          subtitle="Immutable ledger summary, commission splits, settlement schedule, and simulated payment adapters (real_money_moved = false)."
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter financial scope"
            value={selectedVenueId}
            onChange={(e) => setSelectedVenueId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Demo Tenants</option>
            {ms.venues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Simulated Safety Banner */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>
          <strong>SIMULATED FINANCIAL MODE:</strong> All payment channels, refunds, and settlements are strictly simulated (
          <code className="px-1 rounded bg-amber-100 dark:bg-amber-900/60">real_money_moved = false</code>). No live funds are collected.
        </span>
      </div>

      {/* Core Financial KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Gross Booking Value', val: money(snapshot.grossBookingValueMinor) },
          { label: 'Discounts', val: money(snapshot.discountsMinor) },
          { label: 'Net Revenue', val: money(snapshot.netRevenueMinor) },
          { label: 'Partner Revenue', val: money(snapshot.partnerRevenueMinor) },
          { label: 'Platform Commission', val: money(snapshot.platformCommissionMinor) },
          { label: 'Affiliate Commission', val: money(snapshot.affiliateCommissionMinor) },
          { label: 'Refunds (Demo)', val: money(snapshot.refundsMinor) },
          { label: 'Accounts Receivable', val: money(snapshot.accountsReceivableMinor) },
          { label: 'Accounts Payable', val: money(snapshot.accountsPayableMinor) },
          {
            label: 'Discrepancies',
            val: String(snapshot.discrepancyCount),
            alert: snapshot.discrepancyCount > 0,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-xl border p-4 space-y-1 ${
              kpi.alert
                ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              {kpi.alert ? <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> : <DollarSign className="w-3.5 h-3.5 text-[#0066FF]" />}
              {kpi.label}
            </div>
            <div className="text-lg font-bold font-mono-num">{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Simulated Payment Orchestration Tester */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-bold">Payment Provider Orchestration (Simulated Adapters)</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Payment channel adapter"
            value={selectedChannel}
            onChange={(e) => setSelectedChannel(e.target.value as PaymentChannelCode)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
          >
            {Object.values(PAYMENT_PROVIDER_ADAPTERS).map((adapter) => (
              <option key={adapter.code} value={adapter.code}>
                {adapter.displayName} (Simulated)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSimulatePayment}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Test Simulated Intent (100,000 ₫)
          </button>
        </div>
        {simNotice && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {simNotice}
          </div>
        )}
      </section>

      {/* Settlement Schedule */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-bold">Partner Settlement Schedule ({schedule.length} partner(s))</h2>
        {schedule.length === 0 ? (
          <p className="text-xs text-slate-500">No active partner orders in the current demo cycle.</p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-2.5">Partner</th>
                  <th className="p-2.5">Cycle</th>
                  <th className="p-2.5 text-right">Gross</th>
                  <th className="p-2.5 text-right">Commission (10%)</th>
                  <th className="p-2.5 text-right">Net Payout</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {schedule.map((row) => (
                  <tr key={row.partnerId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-2.5 font-semibold">{row.partnerName}</td>
                    <td className="p-2.5 text-slate-500">{row.periodLabel}</td>
                    <td className="p-2.5 text-right font-mono-num">{money(row.grossMinor)}</td>
                    <td className="p-2.5 text-right font-mono-num">{money(row.commissionMinor)}</td>
                    <td className="p-2.5 text-right font-mono-num font-bold">{money(row.netPayoutMinor)}</td>
                    <td className="p-2.5 font-semibold text-[#0066FF]">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default FinancialOperationsCenterPage;
