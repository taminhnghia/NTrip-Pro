import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Camera, Clock, MapPin } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnit, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

export function PhotographyStorefront({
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
  const [shootDate, setShootDate] = useState(todayIso());
  const [locationPref, setLocationPref] = useState('Studio chính');
  const [brief, setBrief] = useState('');

  const active = products.find((p) => p.id === selectedId) ?? products[0];

  const handleBook = () => {
    if (!active) return;
    const res = addProductToCart({
      productId: active.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: shootDate,
      endDate: shootDate,
      notes: `Địa điểm: ${locationPref}${brief ? ` · Brief: ${brief}` : ''}`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
              <Camera className="w-5 h-5" style={{ color: venue.primaryColor }} /> Gói chụp & Portfolio Studio
            </h2>
            <p className={`text-xs mt-1 ${theme.mutedClass}`}>Chọn concept chụp, địa điểm và gửi brief trước buổi chụp.</p>
          </div>
          <Link to={`/${locale}/request-quote?venue=${venue.slug}&category=PHOTOGRAPHY`} className={`px-3 py-1.5 border text-xs font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            Yêu cầu báo giá riêng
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
                  <SafeImage src={prod.imageUrl} alt={prod.name} category="WORKSHOP" seedKey={prod.id} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className={`text-[11px] flex items-center gap-2 ${theme.mutedClass}`}>
                    <span>{prod.menuSection}</span>
                    {prod.durationMinutes && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {prod.durationMinutes} phút</span>}
                  </div>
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
          <div className={`text-xs ${theme.mutedClass}`}>Đặt lịch chụp hình</div>
          <div className="font-bold text-lg">{active?.localizedName[locale] ?? active?.name ?? 'Chọn gói'}</div>
          {active && (
            <div className="text-sm font-bold tabular-nums mt-0.5" style={{ color: venue.primaryColor }}>
              {formatCurrency(active.retailPriceVnd, currency)}
            </div>
          )}
        </div>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />Ngày chụp dự kiến</span>
          <input type="date" value={shootDate} onChange={(e) => setShootDate(e.target.value)} className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}><MapPin className="w-3.5 h-3.5 inline mr-1" />Địa điểm chụp</span>
          <select value={locationPref} onChange={(e) => setLocationPref(e.target.value)} className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            <option value="Studio chính">Tại Studio chính</option>
            <option value="Ngoại cảnh trung tâm">Ngoại cảnh trung tâm thành phố</option>
            <option value="Tại resort / địa điểm khách">Tại resort / địa điểm khách yêu cầu</option>
          </select>
        </label>

        <label className="block text-xs font-semibold">
          <span className={`block mb-1 ${theme.mutedClass}`}>Concept & Ghi chú</span>
          <textarea
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Số lượng người, tông màu trang phục, mục đích sử dụng ảnh..."
            className={`w-full p-3 border bg-transparent text-xs ${theme.borderClass} ${theme.buttonRadiusClass}`}
          />
        </label>

        <button
          type="button"
          disabled={!active}
          onClick={handleBook}
          className={`w-full h-11 text-white text-sm font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Đặt gói chụp & Thêm vào giỏ
        </button>
      </aside>
    </div>
  );
}
