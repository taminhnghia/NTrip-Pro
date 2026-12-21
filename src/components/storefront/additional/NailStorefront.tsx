import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Palette, Sparkles, UserCheck } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import {
  checkSharedResourceAvailability,
  getEligibleStaffForServiceUnit,
} from '../../../services/sharedResourceService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ResourceAllocation, ServiceUnit, SharedResource, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

const NAIL_SLOTS = ['09:30', '11:00', '13:00', '14:30', '16:00', '17:30', '19:00'];
const SHADES = [
  { name: 'Blush Nude', hex: '#E8C5C1' },
  { name: 'Matcha Cream', hex: '#C6D4B8' },
  { name: 'Syrup Cherry', hex: '#9E3A4B' },
  { name: 'Pearl Ivory', hex: '#F3ECE4' },
  { name: 'Caramel Glass', hex: '#B87A56' },
];

function calcEndTime(start: string, durationMinutes: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + durationMinutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function NailStorefront({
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

  const techs = useMemo(
    () => getEligibleStaffForServiceUnit(resources, venue.id, unit.id),
    [resources, venue.id, unit.id],
  );
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? '');
  const [selectedTechId, setSelectedTechId] = useState('');
  const [selectedShade, setSelectedShade] = useState(SHADES[0].name);
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState('');

  const active = products.find((p) => p.id === selectedId) ?? products[0];
  const activeTech = techs.find((t) => t.id === selectedTechId) ?? techs[0];

  const handleBook = () => {
    if (!active) return;
    if (!slot) {
      pushToast('error', 'Vui lòng chọn khung giờ trống.');
      return;
    }
    const endTime = calcEndTime(slot, active.durationMinutes ?? 60);
    const res = addProductToCart({
      productId: active.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${slot}:00`,
      endDate: `${date}T${endTime}:00`,
      notes: `Tông màu mong muốn: ${selectedShade}`,
      resourceHold: activeTech
        ? {
            resourceId: activeTech.id,
            date,
            startTime: slot,
            endTime,
            note: `Nail: ${active.name} (${selectedShade})`,
          }
        : undefined,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
    if (res.ok) setSlot('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
              <Sparkles className="w-5 h-5" style={{ color: venue.primaryColor }} /> Lookbook Nail & Thiết kế ({products.length})
            </h2>
            <p className={`text-xs mt-1 ${theme.mutedClass}`}>Chọn mẫu móng, phối tông màu gel và đặt kỹ thuật viên.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {products.map((prod) => {
            const picked = active?.id === prod.id;
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <div
                key={prod.id}
                onClick={() => setSelectedId(prod.id)}
                className={`overflow-hidden border cursor-pointer transition-all flex flex-col ${theme.surfaceClass} ${theme.cardRadiusClass} ${
                  picked ? 'ring-2 ring-current' : theme.borderClass
                }`}
                style={picked ? { borderColor: venue.primaryColor } : undefined}
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  <SafeImage src={prod.imageUrl} alt={prod.name} category="NAIL" seedKey={prod.id} className="w-full h-full object-cover" />
                </div>
                <div className="p-3.5 flex-1 flex flex-col">
                  <div className={`text-[11px] flex items-center gap-2 ${theme.mutedClass}`}>
                    <span>{prod.menuSection}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {prod.durationMinutes ?? 60} phút</span>
                  </div>
                  <div className="font-bold text-sm mt-0.5 line-clamp-1">{prod.localizedName[locale] ?? prod.name}</div>
                  <div className="mt-auto pt-2 flex items-center justify-between">
                    <span className="font-bold text-sm tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                    <Link to={detailHref} onClick={(e) => e.stopPropagation()} className="text-xs font-semibold hover:underline" style={{ color: venue.primaryColor }}>
                      Chi tiết →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <aside className={`lg:col-span-5 sticky top-32 p-6 border space-y-5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className={`pb-3 border-b ${theme.borderClass}`}>
          <div className={`text-xs ${theme.mutedClass}`}>Mẫu đã chọn</div>
          <div className="font-bold text-lg">{active?.localizedName[locale] ?? active?.name ?? 'Chọn mẫu'}</div>
          {active && (
            <div className="text-sm font-semibold tabular-nums mt-0.5" style={{ color: venue.primaryColor }}>
              {formatCurrency(active.retailPriceVnd, currency)} · {active.durationMinutes ?? 60} phút
            </div>
          )}
        </div>

        <div>
          <div className="text-xs font-semibold inline-flex items-center gap-1.5 mb-2">
            <Palette className="w-4 h-4" /> Tông màu gel yêu thích
          </div>
          <div className="flex flex-wrap gap-2">
            {SHADES.map((sh) => (
              <button
                key={sh.name}
                type="button"
                onClick={() => setSelectedShade(sh.name)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-xs ${theme.buttonRadiusClass} ${
                  selectedShade === sh.name ? 'ring-2 ring-current font-semibold' : theme.borderClass
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: sh.hex }} />
                {sh.name}
              </button>
            ))}
          </div>
        </div>

        {techs.length > 0 && (
          <div>
            <div className="text-xs font-semibold inline-flex items-center gap-1.5 mb-2">
              <UserCheck className="w-4 h-4" /> Kỹ thuật viên
            </div>
            <div className="flex flex-wrap gap-2">
              {techs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setSelectedTechId(t.id); setSlot(''); }}
                  className={`px-3 py-1.5 border text-xs font-semibold ${theme.buttonRadiusClass} ${
                    activeTech?.id === t.id ? 'text-white border-transparent' : theme.borderClass
                  }`}
                  style={activeTech?.id === t.id ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="text-xs font-semibold inline-flex items-center gap-1.5 mb-1">
            <Calendar className="w-4 h-4" /> Ngày hẹn
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => { setDate(e.target.value); setSlot(''); }}
            className={`w-full h-10 px-3 border text-sm bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
          />
        </div>

        <div>
          <div className="text-xs font-semibold mb-2">Khung giờ</div>
          <div className="grid grid-cols-4 gap-2">
            {NAIL_SLOTS.map((s) => {
              const end = calcEndTime(s, active?.durationMinutes ?? 60);
              const avail = activeTech
                ? checkSharedResourceAvailability({ resource: activeTech, allocations, date, startTime: s, endTime: end })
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

        <button
          type="button"
          disabled={!active || !slot || active.soldOut}
          onClick={handleBook}
          className={`w-full h-11 text-white text-sm font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Đặt lịch Nail & Thêm vào giỏ
        </button>
      </aside>
    </div>
  );
}
