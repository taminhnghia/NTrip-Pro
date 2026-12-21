import { useMemo, useState } from 'react';
import { Calendar, Users } from 'lucide-react';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { checkSharedResourceAvailability } from '../../services/sharedResourceService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { ResourceAllocation, ServiceUnit, SharedResource, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';

const SLOTS = ['06:00', '07:00', '08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

function nextHour(slot: string): string {
  const h = Number(slot.slice(0, 2)) + 1;
  return `${String(h).padStart(2, '0')}:00`;
}

export function SportsStorefront({
  venue,
  unit,
  courts,
  allocations,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  courts: SharedResource[];
  allocations: ResourceAllocation[];
  theme: StorefrontThemePreset;
}) {
  const { currency, pushToast } = useAppStore();
  const { allocateSharedResourceAction } = useMarketplaceStore();

  const [date, setDate] = useState(todayIso());
  const [players, setPlayers] = useState(4);
  const [selected, setSelected] = useState<{ courtId: string; slot: string }[]>([]);

  const toggleSlot = (courtId: string, slot: string) => {
    setSelected((prev) => {
      const exists = prev.some((s) => s.courtId === courtId && s.slot === slot);
      if (exists) return prev.filter((s) => !(s.courtId === courtId && s.slot === slot));
      return [...prev, { courtId, slot }];
    });
  };

  const totalVnd = useMemo(() => {
    return selected.reduce((sum, item) => {
      const court = courts.find((c) => c.id === item.courtId);
      const isPeak = Number(item.slot.slice(0, 2)) >= 17;
      const rate = isPeak ? (court?.peakHourlyRateVnd ?? court?.hourlyRateVnd ?? 180000) : (court?.hourlyRateVnd ?? 150000);
      return sum + rate;
    }, 0);
  }, [selected, courts]);

  const handleConfirmBookings = () => {
    if (selected.length === 0) return;
    let successCount = 0;
    for (const item of selected) {
      const res = allocateSharedResourceAction({
        resourceId: item.courtId,
        serviceUnitId: unit.id,
        date,
        startTime: item.slot,
        endTime: nextHour(item.slot),
        note: `Đặt sân online (${players} người chơi) — ${venue.name}`,
      });
      if (res.ok) successCount++;
      else pushToast('error', res.message);
    }
    if (successCount > 0) {
      pushToast('success', `Đã giữ thành công ${successCount} khung giờ sân thể thao.`);
      setSelected([]);
    }
  };

  return (
    <div className="space-y-6">
      <div className={`p-4 border flex flex-wrap items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold">
            <Calendar className="w-4 h-4" />
            <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setSelected([]); }} className={`h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
          <label className="inline-flex items-center gap-2 font-semibold">
            <Users className="w-4 h-4" />
            <input type="number" min={1} max={14} value={players} onChange={(e) => setPlayers(Math.max(1, Number(e.target.value)))} className={`w-16 h-9 px-2 border text-center tabular-nums bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            người chơi
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-emerald-100 border border-emerald-300" /> Trống</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-sky-600" /> Đang chọn</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-slate-200" /> Kín lịch / Giữ tạm</span>
        </div>
      </div>

      {/* Court × Time Slot Matrix */}
      <div className={`overflow-x-auto border ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <table className="w-full text-xs">
          <thead>
            <tr className={`border-b ${theme.borderClass} bg-black/5`}>
              <th className="text-left p-3 font-semibold min-w-[200px]">Sân / Tài nguyên</th>
              {SLOTS.map((slot) => (
                <th key={slot} className="p-2 font-mono font-semibold text-center whitespace-nowrap">
                  {slot}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {courts.map((court) => (
              <tr key={court.id} className={`border-b last:border-b-0 ${theme.borderClass}`}>
                <td className="p-3 font-semibold">
                  <div>{court.name}</div>
                  <div className={`text-[11px] font-normal tabular-nums ${theme.mutedClass}`}>
                    {formatCurrency(court.hourlyRateVnd ?? 150000, currency)} · Cao điểm {formatCurrency(court.peakHourlyRateVnd ?? court.hourlyRateVnd ?? 200000, currency)}
                  </div>
                </td>
                {SLOTS.map((slot) => {
                  const check = checkSharedResourceAvailability({
                    resource: court,
                    allocations,
                    date,
                    startTime: slot,
                    endTime: nextHour(slot),
                  });
                  const picked = selected.some((s) => s.courtId === court.id && s.slot === slot);
                  return (
                    <td key={slot} className="p-1.5 text-center">
                      <button
                        type="button"
                        disabled={!check.ok}
                        onClick={() => toggleSlot(court.id, slot)}
                        className={`w-full min-w-[54px] py-2 font-semibold transition-colors ${theme.buttonRadiusClass} ${
                          picked
                            ? 'text-white'
                            : check.ok
                              ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                        style={picked ? { backgroundColor: venue.primaryColor } : undefined}
                      >
                        {picked ? 'Chọn' : check.ok ? 'Trống' : 'Kín'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live Booking Summary */}
      {selected.length > 0 && (
        <div className={`p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div>
            <div className="font-bold text-sm">Đã chọn {selected.length} khung giờ ngày {date}</div>
            <div className={`text-xs mt-0.5 tabular-nums ${theme.mutedClass}`}>
              Tổng tạm tính: <strong className="text-base">{formatCurrency(totalVnd, currency)}</strong> · Chia đều ~{formatCurrency(Math.round(totalVnd / players), currency)}/người
            </div>
          </div>
          <button
            type="button"
            onClick={handleConfirmBookings}
            className={`h-11 px-6 text-white text-sm font-semibold ${theme.buttonRadiusClass}`}
            style={{ backgroundColor: venue.primaryColor }}
          >
            Đặt sân ngay
          </button>
        </div>
      )}
    </div>
  );
}
