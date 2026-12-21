import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Plus, ShoppingBag } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { OptionGroup, ProductMaster, ServiceUnit, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';
import { ProductCustomizerSheet } from '../ProductCustomizerSheet';

export function BakeryStorefront({
  venue,
  unit,
  products,
  optionGroups,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  optionGroups: OptionGroup[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();
  const [section, setSection] = useState('ALL');
  const [pickupDate, setPickupDate] = useState(todayIso());
  const [pickupTime, setPickupTime] = useState('16:00');
  const [customizing, setCustomizing] = useState<ProductMaster | null>(null);

  const sections = useMemo(() => ['ALL', ...Array.from(new Set(products.map((p) => p.menuSection)))], [products]);
  const visible = useMemo(
    () => (section === 'ALL' ? products : products.filter((p) => p.menuSection === section)),
    [products, section],
  );

  const handleQuickOrder = (prod: ProductMaster) => {
    if (prod.optionGroupIds.length > 0) {
      setCustomizing(prod);
      return;
    }
    const res = addProductToCart({
      productId: prod.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: pickupDate,
      endDate: pickupDate,
      orderMode: 'SCHEDULED_PICKUP',
      requestedServingAt: new Date(`${pickupDate}T${pickupTime}:00`).toISOString(),
      notes: `Lấy bánh lúc ${pickupDate} ${pickupTime}`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      <div className={`p-4 border flex flex-wrap items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div>
          <h2 className={`text-xl font-bold ${theme.fontHeadingClass}`}>Bánh tươi & Đặt bánh theo giờ nhận</h2>
          <p className={`text-xs ${theme.mutedClass}`}>Hẹn giờ lấy bánh nóng tại quầy hoặc đặt bánh kem viết chữ riêng.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <input type="date" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} className={`h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <input type="time" value={pickupTime} onChange={(e) => setPickupTime(e.target.value)} className={`h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
          <Link to={`/${locale}/request-quote?venue=${venue.slug}&category=BAKERY`} className={`h-9 px-3 border inline-flex items-center font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            Đặt bánh tiệc / custom
          </Link>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {sections.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`px-3.5 py-1.5 text-xs font-semibold border whitespace-nowrap shrink-0 ${theme.buttonRadiusClass} ${
              section === s ? 'text-white border-transparent' : `${theme.surfaceClass} ${theme.borderClass}`
            }`}
            style={section === s ? { backgroundColor: venue.primaryColor } : undefined}
          >
            {s === 'ALL' ? `Tất cả (${products.length})` : s}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visible.map((prod) => {
          const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
          return (
            <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <Link to={detailHref} className="aspect-[4/3] overflow-hidden bg-slate-100 block">
                <SafeImage src={prod.imageUrl} alt={prod.name} category="COFFEE" seedKey={prod.id} className="w-full h-full object-cover" />
              </Link>
              <div className="p-4 flex-1 flex flex-col">
                <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                <Link to={detailHref} className="font-bold text-sm mt-0.5 hover:underline line-clamp-1">
                  {prod.localizedName[locale] ?? prod.name}
                </Link>
                {prod.dietaryTags && prod.dietaryTags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {prod.dietaryTags.slice(0, 2).map((tag) => (
                      <span key={tag} className={`text-[10px] px-1.5 py-0.5 border ${theme.borderClass} ${theme.mutedClass}`}>{tag}</span>
                    ))}
                  </div>
                )}
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                  <button
                    type="button"
                    disabled={prod.soldOut}
                    onClick={() => handleQuickOrder(prod)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                    style={{ backgroundColor: venue.primaryColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Đặt lấy
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Link to={`/${locale}/cart`} className={`inline-flex items-center gap-2 px-5 py-2.5 text-white text-xs font-semibold ${theme.buttonRadiusClass}`} style={{ backgroundColor: venue.primaryColor }}>
          <ShoppingBag className="w-4 h-4" /> Xem giỏ & Thanh toán
        </Link>
      </div>

      {customizing && (
        <ProductCustomizerSheet
          venue={venue}
          unit={unit}
          product={customizing}
          optionGroups={optionGroups}
          onClose={() => setCustomizing(null)}
        />
      )}
    </div>
  );
}
