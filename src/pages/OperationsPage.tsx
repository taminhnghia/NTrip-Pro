import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { KpiCard } from '../components/common/KpiCard';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { hasPermission } from '../permissions/rbac';
import { todayIso } from '../utils/date';

export const OperationsPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const { user, reservations, rooms, housekeepingTasks, maintenanceTickets, transactions, agreements } = useScopedData();
  const today = todayIso();
  const canFinance = !user || hasPermission(user.roleCode, 'view_finance');

  const ops = useMemo(() => {
    const arrivals = reservations.filter((r) => r.arrivalDate === today && r.status !== 'CANCELLED');
    const departures = reservations.filter((r) => r.departureDate === today && r.status === 'CHECKED_IN');
    const inHouse = reservations.filter((r) => r.status === 'CHECKED_IN');
    const pendingRes = reservations.filter((r) => r.status === 'PENDING' || r.status === 'HELD');
    const unpaid = reservations.filter((r) => r.status !== 'CANCELLED' && r.outstandingBalanceVnd > 0);
    const dirtyRooms = rooms.filter((r) => r.housekeepingStatus === 'DIRTY' || r.housekeepingStatus === 'CLEANING');
    const inspectionRooms = rooms.filter((r) => r.housekeepingStatus === 'INSPECTION');
    const openMaint = maintenanceTickets.filter((m) => m.status !== 'CLOSED' && m.status !== 'COMPLETED');
    const openHk = housekeepingTasks.filter((h) => h.status !== 'APPROVED');
    const dueExp = transactions.filter((tx) => tx.type === 'EXPENSE' && (tx.status === 'PENDING' || tx.status === 'OVERDUE'));
    const expContracts = agreements.filter((a) => a.status === 'EXPIRING_SOON');
    return { arrivals, departures, inHouse, pendingRes, unpaid, dirtyRooms, inspectionRooms, openMaint, openHk, dueExp, expContracts };
  }, [reservations, rooms, housekeepingTasks, maintenanceTickets, transactions, agreements, today]);

  return (
    <div className="space-y-6">
      <PageHeader title={t('nav_operations')} subtitle={`Ngày kinh doanh ${today} · Trung tâm điều phối vận hành`} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard label="Khách đến hôm nay" value={String(ops.arrivals.length)} onClick={() => navigate(`/${locale}/front-desk`)} />
        <KpiCard label="Khách trả hôm nay" value={String(ops.departures.length)} onClick={() => navigate(`/${locale}/front-desk`)} />
        <KpiCard label="Đang lưu trú" value={String(ops.inHouse.length)} onClick={() => navigate(`/${locale}/front-desk`)} />
        <KpiCard label="Phòng bẩn / đang dọn" value={String(ops.dirtyRooms.length)} onClick={() => navigate(`/${locale}/housekeeping`)} />
        <KpiCard label="Sự cố bảo trì mở" value={String(ops.openMaint.length)} onClick={() => navigate(`/${locale}/maintenance`)} />
        <KpiCard label="Hợp đồng sắp hết hạn" value={String(ops.expContracts.length)} onClick={() => navigate(`/${locale}/contracts`)} />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-sm font-semibold mb-3">Đặt phòng chờ xử lý & Công nợ ({ops.pendingRes.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {ops.pendingRes.slice(0, 8).map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(`/${locale}/reservations/${r.id}`)}
                className="py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.guestName} · <span className="font-mono-num text-[#0066FF]">{r.reservationNumber}</span></div>
                  <div className="text-slate-500 tabular-nums">{r.arrivalDate} → {r.departureDate}</div>
                </div>
                <StatusBadge status={r.status} compact />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-sm font-semibold mb-3">Cảnh báo bảo trì & Buồng phòng ({ops.openMaint.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {ops.openMaint.slice(0, 8).map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/${locale}/maintenance`)}
                className="py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{m.ticketNumber} · {m.areaName}</div>
                  <div className="text-slate-500 truncate">{m.description}</div>
                </div>
                <StatusBadge status={m.priority} compact />
              </div>
            ))}
          </div>
        </div>

        {canFinance && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h2 className="text-sm font-semibold mb-3">Khoản chi sắp đến hạn / quá hạn ({ops.dueExp.length})</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {ops.dueExp.slice(0, 8).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{tx.reference} · {tx.category}</div>
                    <div className="text-slate-500 tabular-nums">Hạn: {tx.dueDate ?? tx.transactionDate}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold tabular-nums">{money(tx.amountVnd)}</span>
                    <StatusBadge status={tx.status} compact />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-sm font-semibold mb-3">Hợp đồng chủ sở hữu sắp hết hạn ({ops.expContracts.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ops.expContracts.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-medium">{c.contractNumber} · {c.model}</div>
                  <div className="text-slate-500 tabular-nums">Hết hạn: {c.endDate}</div>
                </div>
                <StatusBadge status={c.status} compact />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
