import React, { useMemo } from 'react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { getRoomTypeAvailableCount } from '../services/inventoryService';
import { useAppStore } from '../stores/useAppStore';
import { addDaysIso, formatDayMonth, isWeekendDate, todayIso } from '../utils/date';

export const PricingPage: React.FC = () => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { roomTypes, rooms, reservations, inventoryBlocks } = useScopedData();
  const today = todayIso();
  const dates = useMemo(() => Array.from({ length: 10 }, (_, i) => addDaysIso(today, i)), [today]);
  const ratePlans = useMemo(
    () => (db?.ratePlans ?? []).filter((rp) => roomTypes.some((rt) => rt.id === rp.roomTypeId)),
    [db?.ratePlans, roomTypes]
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('nav_pricing')} subtitle="Lịch giá bán và tồn kho khả dụng 10 ngày tới (tự động phân biệt cuối tuần)" />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left min-w-[200px]">{t('nav_room_types')}</th>
                {dates.map((d) => (
                  <th key={d} className={`py-2.5 px-2 text-center min-w-[92px] tabular-nums ${isWeekendDate(d) ? 'bg-blue-50/70 dark:bg-blue-950/30 text-[#0066FF]' : ''}`}>
                    {formatDayMonth(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {roomTypes.slice(0, 12).map((rt) => (
                <tr key={rt.id}>
                  <td className="py-2.5 px-3 font-medium">
                    <div>{rt.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono-num">{rt.code}</div>
                  </td>
                  {dates.map((d) => {
                    const wknd = isWeekendDate(d);
                    const avail = getRoomTypeAvailableCount({
                      roomTypeId: rt.id,
                      arrivalDate: d,
                      departureDate: addDaysIso(d, 1),
                      physicalRooms: rooms,
                      reservations,
                      blocks: inventoryBlocks,
                      holds: db?.holds ?? [],
                    });
                    const rate = wknd ? rt.weekendPriceVnd : rt.basePriceVnd;
                    return (
                      <td key={d} className={`py-2 px-2 text-center tabular-nums ${wknd ? 'bg-blue-50/30 dark:bg-blue-950/15' : ''}`}>
                        <div className="font-semibold">{money(rate, { compact: true })}</div>
                        <div className={`text-[10px] ${avail === 0 ? 'text-red-600 font-semibold' : 'text-emerald-600'}`}>
                          {avail === 0 ? 'Hết phòng' : `Còn ${avail}`}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Danh sách Rate Plan ({ratePlans.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2 px-3 text-left">Mã</th>
                <th className="py-2 px-3 text-left">Tên gói giá</th>
                <th className="py-2 px-3 text-left">Loại</th>
                <th className="py-2 px-3 text-right">Điều chỉnh</th>
                <th className="py-2 px-3 text-left">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ratePlans.slice(0, 18).map((rp) => (
                <tr key={rp.id}>
                  <td className="py-2 px-3 font-mono-num">{rp.code}</td>
                  <td className="py-2 px-3 font-medium">{rp.name}</td>
                  <td className="py-2 px-3 text-slate-500">{rp.rateType}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{rp.adjustmentPercent >= 0 ? '+' : ''}{rp.adjustmentPercent}%</td>
                  <td className="py-2 px-3"><StatusBadge status={rp.enabled ? 'ACTIVE' : 'DRAFT'} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
