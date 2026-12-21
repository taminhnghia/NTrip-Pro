import { useMemo, useState } from 'react';
import { Calendar, Clock, Mic2, Users } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { checkSharedResourceAvailability } from '../../../services/sharedResourceService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ResourceAllocation, ServiceUnit, SharedResource, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

const KARAOKE_SLOTS = ['13:00', '15:00', '17:00', '19:00', '21:00', '23:00'];

function calcEndTime(start: string, hours: number): string {
  const [h, m] = start.split(':').map(Number);
  const endH = (h + hours) % 24;
  return `${String(endH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function KaraokeStorefront({
  venue,
  unit,
  products,
  resources,
  allocations,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  resources: SharedResource[];
  allocations: ResourceAllocation[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();

  const rooms = useMemo(
    () => resources.filter((r) => r.venueId === venue.id && r.type === 'ROOM' && r.active),
    [resources, venue.id],
  );
  const roomProducts = products.filter((p) => p.unit.includes('giờ') || p.name.toLowerCase().includes('phòng'));
  const snackProducts = products.filter((p) => !roomProducts.includes(p));

  const [selectedRoomId, setSelectedRoomId] = useState(rooms[0]?.id ?? '');
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState('19:00');
  const [hours, setHours] = useState(2);
  const [comboQty, setComboQty] = useState<Record<string, number>>({});

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];
  const baseProduct = roomProducts[0] ?? products[0];
  const roomHourly = activeRoom?.hourlyRateVnd ?? baseProduct?.retailPriceVnd ?? 250000;
  const snackTotal = snackProducts.reduce((s, p) => s + (comboQty[p.id] ?? 0) * p.retailPriceVnd, 0);
  const totalVnd = roomHourly * hours + snackTotal;

  const handleReserveRoom = () => {
    if (!baseProduct) {
      pushToast('error', 'Chưa có sản phẩm phòng hát đang hoạt động.');
      return;
    }
    const endTime = calcEndTime(slot, hours);
    const res = addProductToCart({
      productId: baseProduct.id,
      quantity: hours,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${slot}:00`,
      endDate: `${date}T${endTime}:00`,
      notes: activeRoom ? `Phòng ${activeRoom.name} (${hours} giờ)` : `${hours} giờ hát`,
      resourceHold: activeRoom
        ? {
            resourceId: activeRoom.id,
            date,
            startTime: slot,
            endTime,
            note: `Karaoke room ${activeRoom.name}`,
          }
        : undefined,
    });
    if (!res.ok) {
      pushToast('error', res.message);
      return;
    }
    for (const sp of snackProducts) {
      const q = comboQty[sp.id] ?? 0;
      if (q > 0) {
        addProductToCart({
          productId: sp.id,
          quantity: q,
          selectedValueIdsByGroup: {},
          startDate: date,
          endDate: date,
          notes: `Phục vụ tại ${activeRoom?.name ?? unit.name}`,
        });
      }
    }
    pushToast('success', `Đã giữ tạm phòng ${activeRoom?.name ?? unit.name} (${hours} giờ) và combo trong giỏ.`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-6">
        <div className="space-y-3">
          <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
            <Mic2 className="w-5 h-5" style={{ color: venue.primaryColor }} /> Chọn phòng Karaoke theo sức chứa
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {rooms.map((rm) => {
              const picked = activeRoom?.id === rm.id;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedRoomId(rm.id)}
                  className={`p-4 border text-left transition-all ${theme.surfaceClass} ${theme.cardRadiusClass} ${
                    picked ? 'ring-2 ring-current' : theme.borderClass
                  }`}
                  style={picked ? { borderColor: venue.primaryColor } : undefined}
                >
                  <div className="font-bold text-sm">{rm.name}</div>
                  <div className={`text-xs mt-1 inline-flex items-center gap-2 ${theme.mutedClass}`}>
                    <Users className="w-3.5 h-3.5" /> Tối đa {rm.capacity} khách
                  </div>
                  <div className="mt-2 font-bold tabular-nums text-sm" style={{ color: venue.primaryColor }}>
                    {formatCurrency(rm.hourlyRateVnd ?? roomHourly, currency)} / giờ
                  </div>
                </button>
              );
            })}
          </div>
          {rooms.length === 0 && roomProducts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roomProducts.map((p) => (
                <div key={p.id} className={`p-4 border ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                  <div className="font-bold text-sm">{p.localizedName[locale] ?? p.name}</div>
                  <div className="text-sm font-bold mt-1 tabular-nums">{formatCurrency(p.retailPriceVnd, currency)} / giờ</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {snackProducts.length > 0 && (
          <div className="space-y-3">
            <h3 className={`text-lg font-bold ${theme.fontHeadingClass}`}>Combo đồ uống & trái cây</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {snackProducts.map((sp) => (
                <div key={sp.id} className={`p-3 border flex items-center gap-3 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                  <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                    <SafeImage src={sp.imageUrl} alt={sp.name} category="KARAOKE" seedKey={sp.id} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-xs truncate">{sp.localizedName[locale] ?? sp.name}</div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">{formatCurrency(sp.retailPriceVnd, currency)}</div>
                  </div>
                  <div className={`inline-flex items-center border text-xs ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                    <button type="button" onClick={() => setComboQty((prev) => ({ ...prev, [sp.id]: Math.max(0, (prev[sp.id] ?? 0) - 1) }))} className="px-2 py-1">-</button>
                    <span className="px-2 tabular-nums font-semibold">{comboQty[sp.id] ?? 0}</span>
                    <button type="button" onClick={() => setComboQty((prev) => ({ ...prev, [sp.id]: (prev[sp.id] ?? 0) + 1 }))} className="px-2 py-1">+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <aside className={`lg:col-span-5 sticky top-32 p-6 border space-y-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className={`pb-3 border-b ${theme.borderClass}`}>
          <div className={`text-xs ${theme.mutedClass}`}>Đặt phòng theo giờ</div>
          <div className="font-bold text-lg">{activeRoom?.name ?? unit.name}</div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="font-semibold">
            <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />Ngày</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`w-full h-10 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
          <label className="font-semibold">
            <span className={`block mb-1 ${theme.mutedClass}`}><Clock className="w-3.5 h-3.5 inline mr-1" />Số giờ</span>
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className={`w-full h-10 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}>
              {[1, 2, 3, 4, 5].map((h) => <option key={h} value={h}>{h} giờ</option>)}
            </select>
          </label>
        </div>

        <div>
          <div className="text-xs font-semibold mb-2">Giờ bắt đầu</div>
          <div className="grid grid-cols-3 gap-2">
            {KARAOKE_SLOTS.map((s) => {
              const end = calcEndTime(s, hours);
              const avail = activeRoom
                ? checkSharedResourceAvailability({ resource: activeRoom, allocations, date, startTime: s, endTime: end })
                : { ok: true };
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!avail.ok}
                  onClick={() => setSlot(s)}
                  className={`py-2 text-xs font-semibold tabular-nums border disabled:opacity-35 disabled:line-through ${theme.buttonRadiusClass} ${
                    slot === s ? 'text-white border-transparent' : theme.borderClass
                  }`}
                  style={slot === s ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`pt-3 border-t space-y-1.5 text-xs ${theme.borderClass}`}>
          <div className="flex justify-between"><span>Tiền phòng ({hours} giờ)</span><span className="tabular-nums font-semibold">{formatCurrency(roomHourly * hours, currency)}</span></div>
          {snackTotal > 0 && <div className="flex justify-between"><span>Combo đồ uống / ăn nhẹ</span><span className="tabular-nums font-semibold">{formatCurrency(snackTotal, currency)}</span></div>}
          <div className="flex justify-between text-base font-bold pt-2"><span>Tạm tính</span><span className="tabular-nums">{formatCurrency(totalVnd, currency)}</span></div>
        </div>

        <button
          type="button"
          onClick={handleReserveRoom}
          className={`w-full h-11 text-white text-sm font-semibold ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Giữ phòng & Thêm vào giỏ
        </button>
      </aside>
    </div>
  );
}
