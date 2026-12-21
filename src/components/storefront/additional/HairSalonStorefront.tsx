import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Scissors, ShieldCheck, UserCheck } from 'lucide-react';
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

const SALON_SLOTS = ['09:00', '10:00', '11:30', '13:30', '15:00', '16:30', '18:00', '19:30'];

function calcEndTime(start: string, durationMinutes: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + durationMinutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function HairSalonStorefront({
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

  const stylists = useMemo(
    () => getEligibleStaffForServiceUnit(resources, venue.id, unit.id),
    [resources, venue.id, unit.id],
  );
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [selectedServiceId, setSelectedServiceId] = useState(products[0]?.id ?? '');
  const [selectedStylistId, setSelectedStylistId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState('');
  const [hairNote, setHairNote] = useState('');

  const categories = useMemo(() => ['ALL', ...Array.from(new Set(products.map((p) => p.menuSection)))], [products]);
  const visible = useMemo(
    () => (activeCategory === 'ALL' ? products : products.filter((p) => p.menuSection === activeCategory)),
    [products, activeCategory],
  );
  const activeService = products.find((p) => p.id === selectedServiceId) ?? products[0];
  const activeStylist = stylists.find((s) => s.id === selectedStylistId) ?? stylists[0];

  const handleReserve = () => {
    if (!activeService) return;
    if (!activeStylist) {
      pushToast('error', 'Salon hiện chưa phân công stylist khả dụng.');
      return;
    }
    if (!slot) {
      pushToast('error', 'Vui lòng chọn khung giờ trống với stylist.');
      return;
    }
    const endTime = calcEndTime(slot, activeService.durationMinutes ?? 60);
    const res = addProductToCart({
      productId: activeService.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${slot}:00`,
      endDate: `${date}T${endTime}:00`,
      notes: hairNote ? `Ghi chú tóc: ${hairNote}` : undefined,
      resourceHold: {
        resourceId: activeStylist.id,
        date,
        startTime: slot,
        endTime,
        note: `Hair appointment: ${activeService.name}`,
      },
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
    if (res.ok) setSlot('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
            <Scissors className="w-5 h-5" style={{ color: venue.primaryColor }} /> Menu Tạo kiểu & Chăm sóc tóc
          </h2>
          <span className={`text-xs tabular-nums ${theme.mutedClass}`}>{products.length} dịch vụ</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold border whitespace-nowrap shrink-0 ${theme.buttonRadiusClass} ${
                activeCategory === cat ? 'text-white border-transparent' : `${theme.surfaceClass} ${theme.borderClass}`
              }`}
              style={activeCategory === cat ? { backgroundColor: venue.primaryColor } : undefined}
            >
              {cat === 'ALL' ? 'Tất cả' : cat}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visible.map((prod) => {
            const picked = activeService?.id === prod.id;
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <div
                key={prod.id}
                onClick={() => setSelectedServiceId(prod.id)}
                className={`p-4 border flex gap-4 cursor-pointer transition-all ${theme.surfaceClass} ${theme.cardRadiusClass} ${
                  picked ? 'ring-2 ring-current' : theme.borderClass
                }`}
                style={picked ? { borderColor: venue.primaryColor } : undefined}
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                  <SafeImage src={prod.imageUrl} alt={prod.name} category="SALON" seedKey={prod.id} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <div className={`text-[11px] flex items-center gap-2 ${theme.mutedClass}`}>
                    <span>{prod.menuSection}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {prod.durationMinutes ?? 60} phút</span>
                  </div>
                  <div className="font-bold text-sm mt-0.5">{prod.localizedName[locale] ?? prod.name}</div>
                  <p className={`text-xs mt-0.5 line-clamp-1 ${theme.mutedClass}`}>{prod.description}</p>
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

      <aside className={`lg:col-span-5 sticky top-32 p-6 border space-y-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className={`pb-3 border-b ${theme.borderClass}`}>
          <div className={`text-xs ${theme.mutedClass}`}>Đặt lịch Hair Salon</div>
          <div className="font-bold text-lg mt-0.5">{activeService?.localizedName[locale] ?? activeService?.name ?? 'Chọn dịch vụ'}</div>
          {activeService && (
            <div className="text-sm font-semibold tabular-nums mt-0.5" style={{ color: venue.primaryColor }}>
              {formatCurrency(activeService.retailPriceVnd, currency)} · {activeService.durationMinutes ?? 60} phút
            </div>
          )}
        </div>

        <div>
          <div className="text-xs font-semibold inline-flex items-center gap-1.5 mb-2">
            <UserCheck className="w-4 h-4" /> Chọn Stylist
          </div>
          {stylists.length === 0 ? (
            <p className="text-xs text-amber-700">Chưa có stylist nào được phân công cho chi nhánh này.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {stylists.map((st) => {
                const chosen = activeStylist?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => { setSelectedStylistId(st.id); setSlot(''); }}
                    className={`p-2.5 border text-left text-xs ${theme.buttonRadiusClass} ${
                      chosen ? 'text-white border-transparent' : theme.borderClass
                    }`}
                    style={chosen ? { backgroundColor: venue.primaryColor } : undefined}
                  >
                    <div className="font-semibold truncate">{st.name}</div>
                    {st.skills?.length ? <div className="text-[10px] opacity-80 truncate">{st.skills.join(' · ')}</div> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs font-semibold inline-flex items-center gap-1.5 mb-1">
            <Calendar className="w-4 h-4" /> Ngày làm tóc
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => { setDate(e.target.value); setSlot(''); }}
            className={`w-full h-10 px-3 border text-sm bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
          />
        </div>

        <div>
          <div className="text-xs font-semibold mb-2">Khung giờ trống</div>
          <div className="grid grid-cols-4 gap-2">
            {SALON_SLOTS.map((s) => {
              const end = calcEndTime(s, activeService?.durationMinutes ?? 60);
              const avail = activeStylist
                ? checkSharedResourceAvailability({ resource: activeStylist, allocations, date, startTime: s, endTime: end })
                : { ok: false };
              const chosen = slot === s;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!avail.ok}
                  onClick={() => setSlot(s)}
                  className={`py-2 text-xs font-semibold tabular-nums border disabled:opacity-35 disabled:line-through ${theme.buttonRadiusClass} ${
                    chosen ? 'text-white border-transparent' : theme.borderClass
                  }`}
                  style={chosen ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <input
          value={hairNote}
          onChange={(e) => setHairNote(e.target.value)}
          placeholder="Ghi chú tình trạng tóc / mẫu tham khảo..."
          className={`w-full h-10 px-3 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
        />

        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-900 text-[11px] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Giữ lịch stylist tạm thời 10 phút trong giỏ hàng; tự giải phóng nếu bạn hủy hoặc xóa mục.</span>
        </div>

        <button
          type="button"
          disabled={!activeService || !activeStylist || !slot || activeService.soldOut}
          onClick={handleReserve}
          className={`w-full h-11 text-white text-sm font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Giữ lịch Stylist & Thêm vào giỏ
        </button>
      </aside>
    </div>
  );
}
