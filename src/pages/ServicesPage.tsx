import React, { useMemo, useState } from 'react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useAppStore } from '../stores/useAppStore';
import { matchesSearch } from '../utils/search';

export const ServicesPage: React.FC = () => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const [cat, setCat] = useState('ALL');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    return (db?.services ?? []).filter((s) => {
      if (cat !== 'ALL' && s.category !== cat) return false;
      if (query.trim() && !matchesSearch(s.name, query) && !matchesSearch(s.sku, query)) return false;
      return true;
    });
  }, [db?.services, cat, query]);

  const categories = useMemo(() => Array.from(new Set((db?.services ?? []).map((s) => s.category))), [db?.services]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('nav_services')}
        subtitle={`${items.length} sản phẩm & dịch vụ phụ trợ (bao gồm danh mục ROAR Coffee tùy chọn mô phỏng)`}
      />

      <div className="flex flex-wrap gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm SKU, tên dịch vụ..." className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
          <option value="ALL">Tất cả danh mục</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left">SKU</th>
                <th className="py-2.5 px-3 text-left">Tên sản phẩm / dịch vụ</th>
                <th className="py-2.5 px-3 text-left">Danh mục</th>
                <th className="py-2.5 px-3 text-left">Đơn vị</th>
                <th className="py-2.5 px-3 text-right">Giá vốn</th>
                <th className="py-2.5 px-3 text-right">Giá bán</th>
                <th className="py-2.5 px-3 text-right">Tồn kho</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 px-3 font-mono-num text-[#0066FF]">{s.sku}</td>
                  <td className="py-2 px-3 font-medium">{s.name}</td>
                  <td className="py-2 px-3 text-slate-500">{s.category}</td>
                  <td className="py-2 px-3">{s.unit}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-slate-500">{money(s.costVnd)}</td>
                  <td className="py-2 px-3 text-right tabular-nums font-semibold">{money(s.sellingPriceVnd)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{s.trackInventory ? s.stockQty : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
