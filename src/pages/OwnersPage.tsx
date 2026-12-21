import React, { useMemo } from 'react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { calculateOwnerStatements } from '../services/ownerService';
import { useAppStore } from '../stores/useAppStore';
import { addDaysIso, todayIso } from '../utils/date';

export const OwnersPage: React.FC<{ section?: 'OWNERS' | 'CONTRACTS' | 'SETTLEMENTS' }> = ({ section = 'SETTLEMENTS' }) => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { permittedProperties, rooms, reservations, transactions, agreements } = useScopedData();
  const today = todayIso();

  const statements = useMemo(
    () =>
      calculateOwnerStatements({
        agreements,
        owners: db?.owners ?? [],
        properties: permittedProperties,
        rooms,
        reservations,
        transactions,
        startDate: addDaysIso(today, -29),
        endDate: today,
      }),
    [agreements, db?.owners, permittedProperties, rooms, reservations, transactions, today]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={section === 'OWNERS' ? t('nav_owners') : section === 'CONTRACTS' ? t('nav_contracts') : t('nav_settlements')}
        subtitle="Phân quyền tự động: Chủ sở hữu chỉ xem cơ sở thuộc hợp đồng quản lý của mình (báo cáo tham khảo Demo)."
      />

      {section === 'OWNERS' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {(db?.owners ?? []).map((o) => (
            <div key={o.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{o.name}</span>
                <span className="text-[11px] text-[#0066FF] font-medium">{o.ownerType}</span>
              </div>
              <div className="text-slate-500">{o.email} · {o.phone}</div>
              {o.bankInfo && <div className="text-slate-400">TK: {o.bankInfo}</div>}
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          {section === 'CONTRACTS' ? `Hợp đồng vận hành (${agreements.length})` : `Báo cáo đối soát chủ sở hữu 30 ngày (${statements.length})`}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 text-left">Số HĐ</th>
                <th className="py-2.5 px-3 text-left">Chủ sở hữu</th>
                <th className="py-2.5 px-3 text-left">Cơ sở</th>
                <th className="py-2.5 px-3 text-left">Mô hình</th>
                <th className="py-2.5 px-3 text-right">Tỷ lệ</th>
                <th className="py-2.5 px-3 text-right">DT gộp</th>
                <th className="py-2.5 px-3 text-right">Phí QL</th>
                <th className="py-2.5 px-3 text-right">Dự chi chủ</th>
                <th className="py-2.5 px-3 text-left">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {statements.map((st) => (
                <tr key={st.agreementId}>
                  <td className="py-2.5 px-3 font-mono-num text-[#0066FF]">{st.contractNumber}</td>
                  <td className="py-2.5 px-3 font-medium">{st.ownerName}</td>
                  <td className="py-2.5 px-3 truncate max-w-[180px]">{st.propertyName}</td>
                  <td className="py-2.5 px-3 text-slate-500">{st.model}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{st.ownershipPercent}%</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{money(st.grossRoomRevenueVnd + st.serviceRevenueVnd)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-500">{money(st.managementFeeVnd)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{money(st.estimatedDistributionVnd)}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={st.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
