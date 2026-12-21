import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Calendar, Clock, Plus } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnit, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

export function FitnessStorefront({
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
  const [startDate, setStartDate] = useState(todayIso());
  const [mode, setMode] = useState<'ALL' | 'CLASS' | 'PASS'>('ALL');

  const visible = products.filter((p) => {
    if (mode === 'ALL') return true;
    const isPass = p.name.toLowerCase().includes('gói') || p.name.toLowerCase().includes('tháng') || p.name.toLowerCase().includes('pass');
    return mode === 'PASS' ? isPass : !isPass;
  });

  const handleEnroll = (prod: ProductMaster) => {
    const res = addProductToCart({
      productId: prod.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate,
      endDate: startDate,
      notes: `Bắt đầu từ ${startDate} tại ${unit.name}`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      <div className={`p-5 border flex flex-wrap items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div>
          <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
            <Activity className="w-5 h-5" style={{ color: venue.primaryColor }} /> Yoga, Pilates & Gói tập luyện
          </h2>
          <p className={`text-xs mt-1 ${theme.mutedClass}`}>Đặt vé tập thử, lớp nhóm theo khung giờ hoặc gói thành viên linh hoạt.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex border overflow-hidden rounded-lg">
            {(['ALL', 'CLASS', 'PASS'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 font-semibold ${mode === m ? 'text-white' : ''}`}
                style={mode === m ? { backgroundColor: venue.primaryColor } : undefined}
              >
                {m === 'ALL' ? 'Tất cả' : m === 'CLASS' ? 'Buổi tập' : 'Gói / Thẻ'}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <Calendar className="w-4 h-4" />
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={`h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {visible.map((prod) => {
          const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
          return (
            <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <Link to={detailHref} className="aspect-[16/10] overflow-hidden bg-slate-900 block">
                <SafeImage src={prod.imageUrl} alt={prod.name} category="SPA" seedKey={prod.id} className="w-full h-full object-cover" />
              </Link>
              <div className="p-4 flex-1 flex flex-col">
                <div className={`text-[11px] flex items-center gap-2 ${theme.mutedClass}`}>
                  <span>{prod.menuSection}</span>
                  {prod.durationMinutes && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {prod.durationMinutes} phút</span>}
                </div>
                <Link to={detailHref} className="font-bold text-base mt-0.5 hover:underline">
                  {prod.localizedName[locale] ?? prod.name}
                </Link>
                <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                  <button
                    type="button"
                    onClick={() => handleEnroll(prod)}
                    className={`inline-flex items-center gap-1 px-3.5 py-2 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
                    style={{ backgroundColor: venue.primaryColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Đăng ký
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
