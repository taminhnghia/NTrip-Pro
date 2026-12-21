import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import type { Reservation } from '../types/domain';
import { addDaysIso, dateRangesOverlap, formatDayMonth, formatWeekdayShort, isWeekendDate, todayIso } from '../utils/date';

const BAR_COLORS: Record<string, string> = {
  CONFIRMED: 'bg-[#2563EB] text-white',
  CHECKED_IN: 'bg-[#0D9488] text-white',
  PENDING: 'bg-[#F59E0B] text-slate-950',
  HELD: 'bg-[#F59E0B] text-slate-950',
  CHECKED_OUT: 'bg-[#64748B] text-white',
  COMPLETED: 'bg-[#64748B] text-white',
};

export const CalendarPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const { activeProperties, rooms, roomTypes, reservations, inventoryBlocks } = useScopedData();

  const today = todayIso();
  const [startDate, setStartDate] = useState(addDaysIso(today, -2));
  const [daysCount, setDaysCount] = useState<7 | 14 | 30>(14);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('ALL');
  const [drawerRes, setDrawerRes] = useState<Reservation | null>(null);

  const dates = useMemo(
    () => Array.from({ length: daysCount }, (_, i) => addDaysIso(startDate, i)),
    [startDate, daysCount]
  );
  const endExclusive = addDaysIso(startDate, daysCount);

  const visibleRooms = useMemo(() => {
    // Limit default view gracefully if ALL properties are selected
    const filtered = rooms.filter((r) => selectedRoomTypeId === 'ALL' || r.roomTypeId === selectedRoomTypeId);
    return filtered.slice(0, 60);
  }, [rooms, selectedRoomTypeId]);

  const rtMap = useMemo(() => new Map(roomTypes.map((rt) => [rt.id, rt])), [roomTypes]);
  const propMap = useMemo(() => new Map(activeProperties.map((p) => [p.id, p])), [activeProperties]);

  const activeBookings = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.status !== 'CANCELLED' &&
          r.status !== 'NO_SHOW' &&
          dateRangesOverlap(startDate, endExclusive, r.arrivalDate, r.departureDate)
      ),
    [reservations, startDate, endExclusive]
  );

  const cellWidth = daysCount === 7 ? 120 : daysCount === 14 ? 84 : 52;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('nav_calendar')}
        subtitle={`Hiển thị ${visibleRooms.length}/${rooms.length} phòng · Check-in inclusive / Checkout exclusive`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedRoomTypeId}
              onChange={(e) => setSelectedRoomTypeId(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">Tất cả hạng phòng</option>
              {roomTypes.map((rt) => (
                <option key={rt.id} value={rt.id}>{rt.name}</option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysCount(d)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums ${
                    daysCount === d ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setStartDate(addDaysIso(startDate, -7))} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF]" aria-label="Previous week">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setStartDate(addDaysIso(today, -2))} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:border-[#0066FF]">
                {t('today')}
              </button>
              <button type="button" onClick={() => setStartDate(addDaysIso(startDate, 7))} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF]" aria-label="Next week">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/${locale}/reservations/new`)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" /> {t('nav_new_reservation')}
            </button>
          </div>
        }
      />

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#2563EB]" /> Confirmed</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#0D9488]" /> Checked In</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#F59E0B]" /> Pending / Held</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#64748B]" /> Checked Out</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#EA580C]" /> Maintenance Block</span>
      </div>

      {/* Scrollable Timeline Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
          <div style={{ minWidth: 210 + dates.length * cellWidth }}>
            {/* Sticky Date Header */}
            <div className="flex sticky top-0 z-20 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
              <div className="w-[210px] shrink-0 sticky left-0 z-30 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold border-r border-slate-200 dark:border-slate-700">
                {t('room')} / {t('property')}
              </div>
              {dates.map((d) => {
                const isToday = d === today;
                const wknd = isWeekendDate(d);
                return (
                  <div
                    key={d}
                    style={{ width: cellWidth }}
                    className={`shrink-0 text-center py-1.5 border-r border-slate-200/70 dark:border-slate-700/60 text-[11px] ${
                      isToday
                        ? 'bg-[#0066FF] text-white font-semibold'
                        : wknd
                          ? 'bg-slate-100/80 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300'
                          : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div>{formatWeekdayShort(d, locale)}</div>
                    <div className="tabular-nums font-semibold">{formatDayMonth(d)}</div>
                  </div>
                );
              })}
            </div>

            {/* Room Rows */}
            {visibleRooms.map((room) => {
              const roomRes = activeBookings.filter((r) => r.physicalRoomId === room.id);
              const roomBlocks = inventoryBlocks.filter(
                (b) => b.active && b.roomId === room.id && dateRangesOverlap(startDate, endExclusive, b.startDate, b.endDate)
              );
              const rt = rtMap.get(room.roomTypeId);
              const prop = propMap.get(room.propertyId);

              return (
                <div key={room.id} className="flex border-b border-slate-100 dark:border-slate-800 h-11 relative">
                  {/* Sticky Room Label */}
                  <div className="w-[210px] shrink-0 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold font-mono-num truncate">
                        {room.roomNumber} <span className="font-sans font-normal text-slate-500">· {prop?.code}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{rt?.name}</div>
                    </div>
                    <span className={`text-[10px] font-medium shrink-0 ${room.housekeepingStatus === 'DIRTY' ? 'text-orange-600' : 'text-emerald-600'}`}>
                      {room.housekeepingStatus === 'DIRTY' ? 'Bẩn' : 'Sạch'}
                    </span>
                  </div>

                  {/* Date Cells Track */}
                  <div className="flex relative" style={{ width: dates.length * cellWidth }}>
                    {dates.map((d) => {
                      const wknd = isWeekendDate(d);
                      const isToday = d === today;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            navigate(`/${locale}/reservations/new?propertyId=${room.propertyId}&roomTypeId=${room.roomTypeId}&roomId=${room.id}&arrival=${d}`)
                          }
                          title={`Tạo đặt phòng ${room.roomNumber} từ ${d}`}
                          style={{ width: cellWidth }}
                          className={`shrink-0 h-full border-r border-slate-100 dark:border-slate-800 hover:bg-[#0066FF]/10 transition-colors ${
                            isToday ? 'bg-blue-50/60 dark:bg-blue-950/25' : wknd ? 'bg-slate-50/70 dark:bg-slate-800/20' : ''
                          }`}
                        />
                      );
                    })}

                    {/* Maintenance Block Bars */}
                    {roomBlocks.map((b) => {
                      const bStart = b.startDate < startDate ? startDate : b.startDate;
                      const bEnd = b.endDate > endExclusive ? endExclusive : b.endDate;
                      const offsetIdx = dates.indexOf(bStart);
                      if (offsetIdx < 0) return null;
                      const spanDays = Math.max(1, Math.round((new Date(bEnd).getTime() - new Date(bStart).getTime()) / 86400000));
                      return (
                        <div
                          key={b.id}
                          style={{ left: offsetIdx * cellWidth + 2, width: spanDays * cellWidth - 4 }}
                          className="absolute top-1.5 bottom-1.5 rounded bg-[#EA580C] text-white text-[10px] font-medium px-2 flex items-center truncate pointer-events-none"
                        >
                          Bảo trì · {b.note}
                        </div>
                      );
                    })}

                    {/* Reservation Bars (checkout exclusive!) */}
                    {roomRes.map((r) => {
                      const rStart = r.arrivalDate < startDate ? startDate : r.arrivalDate;
                      const rEnd = r.departureDate > endExclusive ? endExclusive : r.departureDate;
                      const offsetIdx = dates.indexOf(rStart);
                      if (offsetIdx < 0) return null;
                      const spanDays = Math.max(1, Math.round((new Date(rEnd).getTime() - new Date(rStart).getTime()) / 86400000));
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setDrawerRes(r)}
                          style={{ left: offsetIdx * cellWidth + 2, width: spanDays * cellWidth - 4 }}
                          className={`absolute top-1.5 bottom-1.5 rounded px-2 text-left text-[11px] font-medium truncate shadow-sm hover:opacity-90 transition-opacity ${
                            BAR_COLORS[r.status] ?? 'bg-blue-600 text-white'
                          }`}
                        >
                          {r.guestName} {r.isGroupBooking ? '· Đoàn' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Booking Detail Drawer */}
      {drawerRes && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onClick={() => setDrawerRes(null)}>
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-xl border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-mono-num text-xs text-[#0066FF] font-semibold">{drawerRes.reservationNumber}</div>
                <h3 className="text-lg font-bold mt-0.5">{drawerRes.guestName}</h3>
              </div>
              <StatusBadge status={drawerRes.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-slate-500">Nhận phòng</div><div className="font-semibold tabular-nums">{drawerRes.arrivalDate}</div></div>
              <div><div className="text-slate-500">Trả phòng</div><div className="font-semibold tabular-nums">{drawerRes.departureDate}</div></div>
              <div><div className="text-slate-500">Số đêm</div><div className="font-semibold tabular-nums">{drawerRes.nights}</div></div>
              <div><div className="text-slate-500">Nguồn</div><div className="font-semibold">{drawerRes.source}</div></div>
              <div><div className="text-slate-500">Tổng tiền</div><div className="font-semibold tabular-nums">{money(drawerRes.totalAmountVnd)}</div></div>
              <div><div className="text-slate-500">Còn lại</div><div className="font-semibold tabular-nums text-orange-600">{money(drawerRes.outstandingBalanceVnd)}</div></div>
            </div>
            <div className="mt-auto flex gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const id = drawerRes.id;
                  setDrawerRes(null);
                  navigate(`/${locale}/reservations/${id}`);
                }}
                className="flex-1 py-2.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
              >
                Mở chi tiết & Folio
              </button>
              <button
                type="button"
                onClick={() => setDrawerRes(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
