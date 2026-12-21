import { useMemo, useState } from 'react';
import { Calendar, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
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
  const { locale } = useI18n();
  const navigate = useNavigate();
  const { db, currency, pushToast } = useAppStore();
  const { addSportsBookingToCart } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  const coaches = useMemo(
    () => (v13?.sharedResources ?? []).filter((r) => r.venueId === venue.id && r.type === 'INSTRUCTOR' && r.active),
    [v13, venue.id],
  );
  const equipmentProducts = useMemo(
    () => (v13?.products ?? []).filter((p) => p.serviceUnitId === unit.id && p.productType === 'SPORTS_PASS' && p.active),
    [v13, unit.id],
  );
  const addonProducts = useMemo(
    () => (v13?.products ?? []).filter((p) => p.venueId === venue.id && (p.productType === 'DRINK' || p.productType === 'FOOD') && p.active),
    [v13, venue.id],
  );

  const [date, setDate] = useState(todayIso());
  const [players, setPlayers] = useState(4);
  const [selected, setSelected] = useState<{ courtId: string; slot: string }[]>([]);
  const [coachId, setCoachId] = useState('');
  const [equipQty, setEquipQty] = useState<Record<string, number>>({});
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});

  const toggleSlot = (courtId: string, slot: string) => {
    setSelected((prev) => {
      const exists = prev.some((s) => s.courtId === courtId && s.slot === slot);
      if (exists) return prev.filter((s) => !(s.courtId === courtId && s.slot === slot));
      return [...prev, { courtId, slot }];
    });
  };

  const pricing = useMemo(() => {
    const courtTotal = selected.reduce((sum, item) => {
      const court = courts.find((c) => c.id === item.courtId);
      const isPeak = Number(item.slot.slice(0, 2)) >= 17;
      return sum + (isPeak ? (court?.peakHourlyRateVnd ?? court?.hourlyRateVnd ?? 180000) : (court?.hourlyRateVnd ?? 150000));
    }, 0);
    const equipTotal = Object.entries(equipQty).reduce((sum, [id, q]) => {
      const prod = equipmentProducts.find((p) => p.id === id);
      return sum + (prod ? (prod.promoPriceVnd ?? prod.retailPriceVnd) * q : 0);
    }, 0);
    const addonTotal = Object.entries(addonQty).reduce((sum, [id, q]) => {
      const prod = addonProducts.find((p) => p.id === id);
      return sum + (prod ? (prod.promoPriceVnd ?? prod.retailPriceVnd) * q : 0);
    }, 0);
    const coach = coaches.find((c) => c.id === coachId);
    const uniqueSlotsCount = new Set(selected.map((s) => s.slot)).size;
    const coachTotal = coach ? (coach.hourlyRateVnd ?? 250000) * uniqueSlotsCount : 0;
    const total = courtTotal + equipTotal + coachTotal + addonTotal;
    return { courtTotal, equipTotal, coachTotal, addonTotal, total };
  }, [selected, courts, equipQty, addonQty, equipmentProducts, addonProducts, coaches, coachId]);

  const handleAddToCart = (goToCart: boolean) => {
    if (selected.length === 0) return;
    const res = addSportsBookingToCart({
      venueId: venue.id,
      serviceUnitId: unit.id,
      date,
      players,
      slots: selected.map((s) => ({ courtId: s.courtId, startTime: s.slot, endTime: nextHour(s.slot) })),
      coachResourceId: coachId || undefined,
      selectedEquipmentQtyById: equipQty,
      selectedAddonQtyById: addonQty,
    });
    if (res.ok) {
      pushToast('success', res.message);
      setSelected([]);
      setEquipQty({});
      setAddonQty({});
      if (goToCart) navigate(`/${locale}/cart`);
    } else {
      // Preserve customer selection on failure — zero partial allocations!
      pushToast('error', res.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        Kiểm tra đồng thời toàn bộ sân, khung giờ và HLV trước khi giữ tạm 10 phút trong giỏ hàng — không giữ lẻ từng phần nếu có slot bị trùng.
      </div>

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
          {coaches.length > 0 && (
            <select
              value={coachId}
              onChange={(e) => setCoachId(e.target.value)}
              className={`h-9 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
            >
              <option value="">Không thuê HLV</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (+{formatCurrency(c.hourlyRateVnd ?? 250000, currency)}/giờ)
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-emerald-100 border border-emerald-300" /> Trống</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-sky-600" /> Đang chọn</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-xs bg-slate-200" /> Kín / Giữ tạm</span>
        </div>
      </div>

      {/* Court × Time Slot Matrix */}
      <div className={`overflow-x-auto border ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <table className="w-full text-xs">
          <thead>
            <tr className={`border-b ${theme.borderClass} bg-black/5`}>
              <th className="text-left p-3 font-semibold min-w-[200px]">Sân / Tài nguyên ({courts.length})</th>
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

      {/* Equipment Rental & F&B Add-ons */}
      {(equipmentProducts.length > 0 || addonProducts.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {equipmentProducts.length > 0 && (
            <div className={`p-4 border space-y-2.5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <h3 className="font-bold text-sm">Thuê vợt & dụng cụ</h3>
              {equipmentProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className={`tabular-nums ${theme.mutedClass}`}>{formatCurrency(p.retailPriceVnd, currency)} / {p.unit}</div>
                  </div>
                  <div className={`inline-flex items-center border ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                    <button type="button" onClick={() => setEquipQty((prev) => ({ ...prev, [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1) }))} className="px-2.5 py-1 font-bold">-</button>
                    <span className="px-2.5 tabular-nums font-bold">{equipQty[p.id] ?? 0}</span>
                    <button type="button" onClick={() => setEquipQty((prev) => ({ ...prev, [p.id]: (prev[p.id] ?? 0) + 1 }))} className="px-2.5 py-1 font-bold">+</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {addonProducts.length > 0 && (
            <div className={`p-4 border space-y-2.5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <h3 className="font-bold text-sm">Đồ uống & Ăn nhẹ kèm sân</h3>
              {addonProducts.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className={`tabular-nums ${theme.mutedClass}`}>{formatCurrency(p.retailPriceVnd, currency)} / {p.unit}</div>
                  </div>
                  <div className={`inline-flex items-center border ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                    <button type="button" onClick={() => setAddonQty((prev) => ({ ...prev, [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1) }))} className="px-2.5 py-1 font-bold">-</button>
                    <span className="px-2.5 tabular-nums font-bold">{addonQty[p.id] ?? 0}</span>
                    <button type="button" onClick={() => setAddonQty((prev) => ({ ...prev, [p.id]: (prev[p.id] ?? 0) + 1 }))} className="px-2.5 py-1 font-bold">+</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Atomic Cart Action Summary */}
      {selected.length > 0 && (
        <div className={`p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div>
            <div className="font-bold text-sm">Đã chọn {selected.length} khung giờ ngày {date}</div>
            <div className={`text-xs mt-0.5 tabular-nums ${theme.mutedClass}`}>
              Tiền sân: {formatCurrency(pricing.courtTotal, currency)}
              {pricing.coachTotal > 0 && ` · HLV: ${formatCurrency(pricing.coachTotal, currency)}`}
              {pricing.equipTotal > 0 && ` · Dụng cụ: ${formatCurrency(pricing.equipTotal, currency)}`}
              {pricing.addonTotal > 0 && ` · Đồ uống: ${formatCurrency(pricing.addonTotal, currency)}`}
            </div>
            <div className="text-sm font-bold mt-1 tabular-nums">
              Tổng: {formatCurrency(pricing.total, currency)} · ~{formatCurrency(Math.round(pricing.total / players), currency)}/người
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleAddToCart(false)}
              className={`h-11 px-4 border text-xs font-semibold inline-flex items-center gap-1.5 ${theme.borderClass} ${theme.buttonRadiusClass}`}
            >
              <ShoppingBag className="w-4 h-4" /> Giữ tạm vào giỏ
            </button>
            <button
              type="button"
              onClick={() => handleAddToCart(true)}
              className={`h-11 px-5 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
              style={{ backgroundColor: venue.primaryColor }}
            >
              Giữ sân & Thanh toán
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
