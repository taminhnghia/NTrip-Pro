import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, Plus, ShoppingBag } from 'lucide-react';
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

export function RetailStorefront({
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
  const [fulfillment, setFulfillment] = useState<'STORE_PICKUP' | 'SHIPPING'>('STORE_PICKUP');
  const [customizing, setCustomizing] = useState<ProductMaster | null>(null);

  const sections = useMemo(() => ['ALL', ...Array.from(new Set(products.map((p) => p.menuSection)))], [products]);
  const visible = useMemo(
    () => (section === 'ALL' ? products : products.filter((p) => p.menuSection === section)),
    [products, section],
  );

  const handleAdd = (prod: ProductMaster) => {
    if (prod.optionGroupIds.length > 0) {
      setCustomizing(prod);
      return;
    }
    const res = addProductToCart({
      productId: prod.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: todayIso(),
      endDate: todayIso(),
      notes: fulfillment === 'STORE_PICKUP' ? 'Nhận tại cửa hàng' : 'Giao hàng tận nơi (demo)',
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      <div className={`p-4 border flex flex-wrap items-center justify-between gap-3 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className="flex items-center gap-2 text-sm font-bold">
          <Package className="w-4 h-4" style={{ color: venue.primaryColor }} /> Cửa hàng & Đặc sản địa phương ({products.length})
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFulfillment('STORE_PICKUP')}
            className={`px-3 py-1.5 border font-semibold ${theme.buttonRadiusClass} ${fulfillment === 'STORE_PICKUP' ? 'text-white border-transparent' : theme.borderClass}`}
            style={fulfillment === 'STORE_PICKUP' ? { backgroundColor: venue.primaryColor } : undefined}
          >
            Nhận tại quầy
          </button>
          <button
            type="button"
            onClick={() => setFulfillment('SHIPPING')}
            className={`px-3 py-1.5 border font-semibold ${theme.buttonRadiusClass} ${fulfillment === 'SHIPPING' ? 'text-white border-transparent' : theme.borderClass}`}
            style={fulfillment === 'SHIPPING' ? { backgroundColor: venue.primaryColor } : undefined}
          >
            Giao tận nơi
          </button>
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
            {s === 'ALL' ? 'Tất cả sản phẩm' : s}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visible.map((prod) => {
          const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
          const outOfStock = prod.soldOut || (prod.trackInventory && (prod.stockQty ?? 0) <= 0);
          return (
            <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <Link to={detailHref} className="relative aspect-square overflow-hidden bg-slate-100 block">
                <SafeImage src={prod.imageUrl} alt={prod.name} category="RETAIL" seedKey={prod.id} className="w-full h-full object-cover" />
                {outOfStock && (
                  <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-bold uppercase">Hết hàng</div>
                )}
              </Link>
              <div className="p-4 flex-1 flex flex-col">
                <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                <Link to={detailHref} className="font-bold text-sm mt-0.5 hover:underline line-clamp-2">
                  {prod.localizedName[locale] ?? prod.name}
                </Link>
                {prod.trackInventory && typeof prod.stockQty === 'number' && (
                  <div className={`text-[11px] mt-1 tabular-nums ${prod.stockQty <= 5 ? 'text-amber-700 font-semibold' : theme.mutedClass}`}>
                    Tồn kho: {prod.stockQty} {prod.unit}
                  </div>
                )}
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => handleAdd(prod)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                    style={{ backgroundColor: venue.primaryColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Mua
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Link to={`/${locale}/cart`} className={`inline-flex items-center gap-2 px-5 py-2.5 text-white text-xs font-semibold ${theme.buttonRadiusClass}`} style={{ backgroundColor: venue.primaryColor }}>
          <ShoppingBag className="w-4 h-4" /> Giỏ hàng & Thanh toán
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
