import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Plus, Search } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { exportToCsv } from '../utils/csv';
import { matchesSearch } from '../utils/search';

export const ReservationsPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const { reservations, activeProperties, rooms } = useScopedData();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  const propMap = useMemo(() => new Map(activeProperties.map((p) => [p.id, p])), [activeProperties]);
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && r.source !== sourceFilter) return false;
      if (query.trim()) {
        const match =
          matchesSearch(r.reservationNumber, query) ||
          matchesSearch(r.guestName, query) ||
          matchesSearch(r.externalRef, query) ||
          matchesSearch(roomMap.get(r.physicalRoomId ?? '')?.roomNumber, query);
        if (!match) return false;
      }
      return true;
    });
  }, [reservations, statusFilter, sourceFilter, query, roomMap]);

  const handleExport = () => {
    exportToCsv(
      'ntrip-pro-reservations.csv',
      ['Code', 'Guest', 'Property', 'Room', 'Source', 'Arrival', 'Departure', 'Nights', 'Total VND', 'Balance VND', 'Status', 'Payment'],
      filtered.map((r) => [
        r.reservationNumber,
        r.guestName,
        propMap.get(r.propertyId)?.name ?? '',
        roomMap.get(r.physicalRoomId ?? '')?.roomNumber ?? '',
        r.source,
        r.arrivalDate,
        r.departureDate,
        r.nights,
        r.totalAmountVnd,
        r.outstandingBalanceVnd,
        r.status,
        r.paymentStatus,
      ])
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('nav_reservations')}
        subtitle={t('count_summary', { count: filtered.length })}
        actions={
          <>
            <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:border-[#0066FF]">
              <Download className="w-3.5 h-3.5" /> {t('export_csv')}
            </button>
            <button type="button" onClick={() => navigate(`/${locale}/reservations/new`)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700">
              <Plus className="w-3.5 h-3.5" /> {t('nav_new_reservation')}
            </button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mã booking, tên khách, số phòng..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#0066FF]"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
          <option value="ALL">{t('status')}: {t('all')}</option>
          {['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'PENDING', 'HELD', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
          <option value="ALL">{t('channel')}: {t('all')}</option>
          {['NTRIP', 'DIRECT_WEBSITE', 'BOOKING_COM', 'AGODA', 'AIRBNB', 'TRAVELOKA', 'TRIP_COM', 'WALK_IN', 'ZALO'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left font-medium">Mã</th>
                <th className="py-2.5 px-3 text-left font-medium">Khách hàng</th>
                <th className="py-2.5 px-3 text-left font-medium">{t('property')} / {t('room')}</th>
                <th className="py-2.5 px-3 text-left font-medium">Lưu trú</th>
                <th className="py-2.5 px-3 text-left font-medium">{t('channel')}</th>
                <th className="py-2.5 px-3 text-right font-medium">Tổng tiền</th>
                <th className="py-2.5 px-3 text-right font-medium">Còn lại</th>
                <th className="py-2.5 px-3 text-left font-medium">Thanh toán</th>
                <th className="py-2.5 px-3 text-left font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.slice(0, 80).map((r) => (
                <tr
                  key={r.id}
                  onClick={() => navigate(`/${locale}/reservations/${r.id}`)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <td className="py-2.5 px-3 font-mono-num text-[#0066FF] whitespace-nowrap">{r.reservationNumber}</td>
                  <td className="py-2.5 px-3 font-medium truncate max-w-[180px]">{r.guestName}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                    {propMap.get(r.propertyId)?.code} · <span className="font-mono-num">{roomMap.get(r.physicalRoomId ?? '')?.roomNumber ?? '—'}</span>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                    {r.arrivalDate} → {r.departureDate} ({r.nights}đ)
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">{r.source}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-medium">{money(r.totalAmountVnd)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-orange-600 dark:text-orange-400">{money(r.outstandingBalanceVnd)}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={r.paymentStatus} compact /></td>
                  <td className="py-2.5 px-3"><StatusBadge status={r.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
