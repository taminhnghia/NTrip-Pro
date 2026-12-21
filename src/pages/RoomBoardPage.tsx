import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bike } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useMobilityStore } from '../stores/useMobilityStore';

type FilterKey = 'ALL' | 'AVAILABLE' | 'OCCUPIED' | 'DIRTY' | 'CLEANING' | 'INSPECTION' | 'OOO';

export const RoomBoardPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { rooms, roomTypes, activeProperties, reservations } = useScopedData();
  const { v14, hydrate } = useMobilityStore();
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [viewMode, setViewMode] = useState<'GRID' | 'TABLE'>('GRID');

  const rtMap = useMemo(() => new Map(roomTypes.map((rt) => [rt.id, rt])), [roomTypes]);
  const propMap = useMemo(() => new Map(activeProperties.map((p) => [p.id, p])), [activeProperties]);
  const inHouseByRoom = useMemo(() => {
    const map = new Map<string, (typeof reservations)[number]>();
    for (const r of reservations) {
      if (r.status === 'CHECKED_IN' && r.physicalRoomId) map.set(r.physicalRoomId, r);
    }
    return map;
  }, [reservations]);
  const activeRentalsByRes = useMemo(() => {
    const map = new Map<string, number>();
    for (const rent of v14?.rentals ?? []) {
      if (rent.reservationId && ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE'].includes(rent.status)) {
        map.set(rent.reservationId, (map.get(rent.reservationId) ?? 0) + 1);
      }
    }
    return map;
  }, [v14?.rentals]);

  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      if (filter === 'AVAILABLE') return r.operationalStatus === 'ACTIVE' && r.occupancyStatus === 'VACANT' && (r.housekeepingStatus === 'CLEAN' || r.housekeepingStatus === 'INSPECTED');
      if (filter === 'OCCUPIED') return r.occupancyStatus === 'OCCUPIED';
      if (filter === 'DIRTY') return r.housekeepingStatus === 'DIRTY';
      if (filter === 'CLEANING') return r.housekeepingStatus === 'CLEANING';
      if (filter === 'INSPECTION') return r.housekeepingStatus === 'INSPECTION';
      if (filter === 'OOO') return r.operationalStatus !== 'ACTIVE';
      return true;
    });
  }, [rooms, filter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_room_board')}
        subtitle={`Hiển thị ${filtered.length}/${rooms.length} phòng · 3 chiều trạng thái độc lập (Lưu trú / Buồng phòng / Vận hành)`}
        actions={
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button type="button" onClick={() => setViewMode('GRID')} className={`px-3 py-1 rounded text-xs font-medium ${viewMode === 'GRID' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
              Grid
            </button>
            <button type="button" onClick={() => setViewMode('TABLE')} className={`px-3 py-1 rounded text-xs font-medium ${viewMode === 'TABLE' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
              Table
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {([
          ['ALL', 'Tất cả'],
          ['AVAILABLE', 'Trống & Sạch'],
          ['OCCUPIED', 'Đang có khách'],
          ['DIRTY', 'Bẩn'],
          ['CLEANING', 'Đang dọn'],
          ['INSPECTION', 'Chờ kiểm tra'],
          ['OOO', 'Bảo trì / Khóa'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              filter === key
                ? 'bg-[#10233F] border-[#10233F] text-white dark:bg-[#0066FF] dark:border-[#0066FF]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#0066FF]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {viewMode === 'GRID' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {filtered.slice(0, 72).map((room) => {
            const stay = inHouseByRoom.get(room.id);
            const prop = propMap.get(room.propertyId);
            const rt = rtMap.get(room.roomTypeId);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() =>
                  stay
                    ? navigate(`/${locale}/reservations/${stay.id}`)
                    : navigate(`/${locale}/reservations/new?propertyId=${room.propertyId}&roomTypeId=${room.roomTypeId}&roomId=${room.id}`)
                }
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 hover:border-[#0066FF] transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold font-mono-num">{room.roomNumber}</span>
                  <span className="text-[10px] text-slate-400">{prop?.code}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{rt?.name}</div>
                <div className="flex flex-wrap gap-1">
                  <StatusBadge status={room.operationalStatus !== 'ACTIVE' ? room.operationalStatus : room.occupancyStatus} compact />
                  <StatusBadge status={room.housekeepingStatus} compact />
                </div>
                {stay && (
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                    <span className="truncate">{stay.guestName}</span>
                    {(activeRentalsByRes.get(stay.id) ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0066FF] shrink-0">
                        <Bike className="w-3 h-3" /> {activeRentalsByRes.get(stay.id)}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Phòng</th>
                  <th className="py-2.5 px-3 text-left font-medium">Cơ sở</th>
                  <th className="py-2.5 px-3 text-left font-medium">Hạng phòng</th>
                  <th className="py-2.5 px-3 text-left font-medium">Tầng</th>
                  <th className="py-2.5 px-3 text-left font-medium">Lưu trú</th>
                  <th className="py-2.5 px-3 text-left font-medium">Buồng phòng</th>
                  <th className="py-2.5 px-3 text-left font-medium">Vận hành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((rm) => (
                  <tr key={rm.id}>
                    <td className="py-2 px-3 font-mono-num font-semibold">{rm.roomNumber}</td>
                    <td className="py-2 px-3">{propMap.get(rm.propertyId)?.code}</td>
                    <td className="py-2 px-3">{rtMap.get(rm.roomTypeId)?.name}</td>
                    <td className="py-2 px-3 tabular-nums">T{rm.floor}</td>
                    <td className="py-2 px-3"><StatusBadge status={rm.occupancyStatus} compact /></td>
                    <td className="py-2 px-3"><StatusBadge status={rm.housekeepingStatus} compact /></td>
                    <td className="py-2 px-3"><StatusBadge status={rm.operationalStatus} compact /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
