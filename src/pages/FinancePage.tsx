import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { KpiCard } from '../components/common/KpiCard';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { hasPermission } from '../permissions/rbac';
import { computeKpis } from '../services/analyticsService';
import { useAppStore } from '../stores/useAppStore';
import type { ExpenseCategory } from '../types/domain';
import { addDaysIso, todayIso } from '../utils/date';

export const FinancePage: React.FC<{ tabMode?: 'OVERVIEW' | 'EXPENSES' }> = ({ tabMode = 'OVERVIEW' }) => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { user, activeProperties, rooms, reservations, transactions } = useScopedData();
  const addExpense = useAppStore((s) => s.addExpense);
  const generateDueRecurring = useAppStore((s) => s.generateDueRecurringExpenses);
  const pushToast = useAppStore((s) => s.pushToast);

  const today = todayIso();
  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('ELECTRICITY');
  const [amount, setAmount] = useState(5000000);
  const [notes, setNotes] = useState('');
  const [propId, setPropId] = useState(activeProperties[0]?.id ?? '');

  const canSeeFinance = !user || hasPermission(user.roleCode, 'view_finance');

  const kpis = useMemo(
    () =>
      computeKpis({
        reservations,
        rooms,
        transactions,
        properties: activeProperties,
        startDate: addDaysIso(today, -29),
        endDate: today,
      }),
    [reservations, rooms, transactions, activeProperties, today]
  );

  if (!canSeeFinance) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
        Vai trò hiện tại không có quyền xem dữ liệu tài chính.
      </div>
    );
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const out = addExpense({
      propertyId: propId || activeProperties[0]?.id,
      category,
      amountVnd: amount,
      transactionDate: today,
      status: 'PAID',
      notes: notes || `Chi phí ${category}`,
    });
    pushToast(out.ok ? 'success' : 'error', out.message);
    if (out.ok) {
      setShowAdd(false);
      setNotes('');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={tabMode === 'EXPENSES' ? t('nav_expenses') : t('nav_finance')}
        subtitle={t('report_management_notice')}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                const out = generateDueRecurring();
                pushToast('info', out.message);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:border-[#0066FF]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sinh chi phí định kỳ
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(!showAdd)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm phiếu chi
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard highlight label={t('kpi_total_revenue')} value={money(kpis.totalRevenueVnd, { compact: true })} subtext="30 ngày gần nhất" />
        <KpiCard label={t('kpi_operating_expenses')} value={money(kpis.operatingExpensesVnd, { compact: true })} />
        <KpiCard label={t('kpi_operating_profit')} value={money(kpis.estimatedProfitVnd, { compact: true })} />
        <KpiCard label={t('kpi_upcoming_payments')} value={money(kpis.upcomingPaymentsVnd, { compact: true })} subtext={`Phải thu: ${money(kpis.outstandingReceivablesVnd, { compact: true })}`} />
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid sm:grid-cols-4 gap-3 text-xs">
          <select value={propId} onChange={(e) => setPropId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
            {activeProperties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
            {['PROPERTY_RENT', 'ELECTRICITY', 'WATER', 'INTERNET', 'STAFF', 'CLEANING', 'LAUNDRY', 'MAINTENANCE', 'CONSUMABLES', 'MARKETING', 'OTA_COMMISSION'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input type="number" step={100000} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Diễn giải..." className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">{t('save')}</button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Sổ giao dịch thu chi ({transactions.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 text-left">Mã</th>
                <th className="py-2.5 px-3 text-left">Loại</th>
                <th className="py-2.5 px-3 text-left">Danh mục</th>
                <th className="py-2.5 px-3 text-left">Ngày</th>
                <th className="py-2.5 px-3 text-left">Diễn giải</th>
                <th className="py-2.5 px-3 text-right">Số tiền</th>
                <th className="py-2.5 px-3 text-left">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {transactions.slice(0, 60).map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2 px-3 font-mono-num text-[#0066FF]">{tx.reference}</td>
                  <td className="py-2 px-3 font-medium">{tx.type}</td>
                  <td className="py-2 px-3 text-slate-500">{tx.category}</td>
                  <td className="py-2 px-3 tabular-nums">{tx.transactionDate}</td>
                  <td className="py-2 px-3 max-w-[260px] truncate">{tx.notes}</td>
                  <td className={`py-2 px-3 text-right tabular-nums font-semibold ${tx.type === 'EXPENSE' || tx.type === 'REFUND' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {tx.type === 'EXPENSE' || tx.type === 'REFUND' ? '-' : '+'}{money(tx.amountVnd)}
                  </td>
                  <td className="py-2 px-3"><StatusBadge status={tx.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {db && (
        <div className="text-[11px] text-slate-500">
          Lịch chi định kỳ đang kích hoạt: {db.recurringExpenses.filter((r) => r.active).length} lịch (chống sinh trùng bằng khóa kỳ).
        </div>
      )}
    </div>
  );
};
