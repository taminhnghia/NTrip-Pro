import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { hasPermission, maskEmail, maskPhone } from '../permissions/rbac';
import { useAppStore } from '../stores/useAppStore';
import { matchesSearch } from '../utils/search';

export const GuestsPage: React.FC = () => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { user } = useScopedData();
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState('ALL');

  const canSeePii = !user || hasPermission(user.roleCode, 'view_guest_pii');

  const guests = useMemo(() => {
    return (db?.guests ?? []).filter((g) => {
      if (tier !== 'ALL' && g.membershipTier !== tier) return false;
      if (query.trim() && !matchesSearch(g.fullName, query) && !matchesSearch(g.email, query) && !matchesSearch(g.nationality, query)) {
        return false;
      }
      return true;
    });
  }, [db?.guests, query, tier]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('nav_guests')}
        subtitle={`${guests.length} hồ sơ khách hàng mô phỏng${!canSeePii ? ' · Thông tin liên hệ đã ẩn theo phân quyền' : ''}`}
      />

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm tên khách, quốc tịch..." className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs" />
        </div>
        <select value={tier} onChange={(e) => setTier(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
          <option value="ALL">Hạng: Tất cả</option>
          <option value="PLATINUM">Platinum</option>
          <option value="GOLD">Gold</option>
          <option value="SILVER">Silver</option>
          <option value="STANDARD">Standard</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left">Họ tên</th>
                <th className="py-2.5 px-3 text-left">Quốc tịch</th>
                <th className="py-2.5 px-3 text-left">Email</th>
                <th className="py-2.5 px-3 text-left">Điện thoại</th>
                <th className="py-2.5 px-3 text-left">Hạng</th>
                <th className="py-2.5 px-3 text-right">Tổng chi tiêu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {guests.slice(0, 60).map((g) => (
                <tr key={g.id}>
                  <td className="py-2.5 px-3 font-medium">{g.fullName}</td>
                  <td className="py-2.5 px-3">{g.nationality}</td>
                  <td className="py-2.5 px-3 text-slate-500">{maskEmail(g.email, canSeePii)}</td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-500">{maskPhone(g.phone, canSeePii)}</td>
                  <td className="py-2.5 px-3 font-medium text-[#0066FF]">{g.membershipTier}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-medium">{money(g.totalSpentVnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
