import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, FileText, Sparkles, Users } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnit, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

export function EventSpaceStorefront({
  venue,
  unit,
  products,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? '');
  const [eventDate, setEventDate] = useState(todayIso());
  const [attendees, setAttendees] = useState(50);
  const [eventType, setEventType] = useState('Hội thảo / Workshop');

  const active = products.find((p) => p.id === selectedId) ?? products[0];

  const handleReservePackage = () => {
    if (!active) return;
    const res = addProductToCart({
      productId: active.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: eventDate,
      endDate: eventDate,
      notes: `Sự kiện: ${eventType} · Quy mô ~${attendees} khách`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
              <Sparkles className="w-5 h-5" style={{ color: venue.primaryColor }} /> Không gian & Gói tổ chức Sự kiện
            </h2>
            <p className={`text-xs mt-1 ${theme.mutedClass}`}>Đặt gói thuê địa điểm tiêu chuẩn hoặc gửi yêu cầu báo giá tiệc / hội nghị trọn gói.</p>
          </div>
          <Link to={`/${locale}/request-quote?venue=${venue.slug}&category=EVENT_SPACE`} className={`inline-flex items-center gap-1.5 px-3.5 py-2 border text-xs font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            <FileText className="w-3.5 h-3.5" /> Yêu cầu báo giá sự kiện
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {products.map((prod) => {
            const picked = active?.id === prod.id;
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <div
                key={prod.id}
                onClick={() => setSelectedId(prod.id)}
                className={`overflow-hidden border cursor-pointer flex flex-col ${theme.surfaceClass} ${theme.cardRadiusClass} ${
                  picked ? 'ring-2 ring-current' : theme.borderClass
                }`}
                style={picked ? { borderColor: venue.primaryColor } : undefined}
              >
                <div className="aspect-[16/10] overflow-hidden bg-slate-900">
                  <SafeImage src={prod.imageUrl} alt={prod.name} category="STAY" seedKey={prod.id} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                  <div className="font-bold text-sm mt-0.5">{prod.localizedName[locale] ?? prod.name}</div>
                  <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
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
          <div className={`text-xs ${theme.mutedClass}`}>Giữ ngày sự kiện</div>
          <div className="font-bold text-lg">{active?.localizedName[locale] ?? active?.name ?? 'Chọn không gian'}</div>
          {active && (
            <div className="text-sm font-bold tabular-nums mt-0.5" style={{ color: venue.primaryColor }}>
              {formatCurrency(active.retailPriceVnd, currency)}
            </div>
          )}
        </div>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />Ngày tổ chức</span>
          <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}><Users className="w-3.5 h-3.5 inline mr-1" />Số lượng khách dự kiến</span>
          <input type="number" min={10} max={500} step={10} value={attendees} onChange={(e) => setAttendees(Math.max(10, Number(e.target.value)))} className={`w-full h-10 px-3 border bg-transparent tabular-nums ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}>Loại hình sự kiện</span>
          <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            <option value="Hội thảo / Workshop">Hội thảo / Workshop doanh nghiệp</option>
            <option value="Tiệc cưới / Đính hôn">Tiệc cưới / Đính hôn sân vườn</option>
            <option value="Sinh nhật / Tiệc riêng">Sinh nhật / Tiệc gia đình riêng</option>
            <option value="Triển lãm / Ra mắt">Triển lãm / Ra mắt sản phẩm</option>
          </select>
        </label>

        <button
          type="button"
          disabled={!active}
          onClick={handleReservePackage}
          className={`w-full h-11 text-white text-sm font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Đặt giữ gói không gian
        </button>

        <Link
          to={`/${locale}/request-quote?venue=${venue.slug}&category=EVENT_SPACE&guests=${attendees}`}
          className={`block w-full py-2.5 text-center border text-xs font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}
        >
          Gửi RFQ setup âm thanh / tiệc trọn gói
        </Link>
      </aside>
    </div>
  );
}
