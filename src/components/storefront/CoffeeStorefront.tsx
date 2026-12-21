import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { OptionGroup, ProductMaster, ServiceUnit, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';
import { ProductCustomizerSheet } from './ProductCustomizerSheet';

export function CoffeeStorefront({
  venue,
  unit,
  products,
  optionGroups,
  theme,
  tableId,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  optionGroups: OptionGroup[];
  theme: StorefrontThemePreset;
  tableId?: string;
}) {
  const { locale } = useI18n();
  const { currency, db, pushToast } = useAppStore();
  const { addProductToCart, removeFromCart } = useMarketplaceStore();
  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [customizing, setCustomizing] = useState<ProductMaster | null>(null);

  const sections = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.menuSection)));
    return ['ALL', ...unique];
  }, [products]);

  const visible = useMemo(
    () => (activeSection === 'ALL' ? products : products.filter((p) => p.menuSection === activeSection)),
    [products, activeSection],
  );

  const cartItems = db?.marketplace?.cart.items.filter((ci) => ci.venueId === venue.id || ci.serviceUnitId === unit.id) ?? [];
  const cartTotal = cartItems.reduce((s, i) => s + i.subtotalVnd, 0);

  const handleQuickAdd = (prod: ProductMaster) => {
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
      tableId,
      orderMode: tableId ? 'DINE_IN' : 'TAKEAWAY',
      createKdsTicket: prod.productType === 'DRINK' || prod.productType === 'FOOD',
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      {/* Mobile Sticky Horizontal Menu Tabs */}
      <div className={`lg:hidden flex items-center gap-1.5 overflow-x-auto pb-2 sticky top-28 z-20 ${theme.bgClass}`}>
        {sections.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => setActiveSection(sec)}
            className={`px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${theme.buttonRadiusClass} ${
              activeSection === sec ? 'text-white border-transparent' : `${theme.surfaceClass} ${theme.borderClass}`
            }`}
            style={activeSection === sec ? { backgroundColor: venue.primaryColor } : undefined}
          >
            {sec === 'ALL' ? `Tất cả (${products.length})` : sec}
          </button>
        ))}
      </div>

      {/* Desktop 3-Column Layout: Left Categories · Center Menu · Right Order Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Category Rail */}
        <aside className={`hidden lg:block lg:col-span-3 sticky top-32 p-4 border ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div className={`text-xs font-semibold uppercase tracking-wider mb-3 ${theme.mutedClass}`}>
            Danh mục thực đơn
          </div>
          <nav className="space-y-1">
            {sections.map((sec) => {
              const count = sec === 'ALL' ? products.length : products.filter((p) => p.menuSection === sec).length;
              const active = activeSection === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setActiveSection(sec)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-left transition-colors ${theme.buttonRadiusClass} ${
                    active ? 'text-white' : `hover:bg-black/5 ${theme.textClass}`
                  }`}
                  style={active ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  <span className="truncate">{sec === 'ALL' ? 'Tất cả đồ uống & món' : sec}</span>
                  <span className="tabular-nums opacity-75">{count}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Center Menu Cards */}
        <div className="lg:col-span-6 space-y-3">
          {theme.menuLayout === 'LIST' ? (
            <div className={`divide-y border overflow-hidden ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              {visible.map((prod) => {
                const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
                return (
                  <article key={prod.id} className="p-4 flex items-center gap-4">
                    <Link to={detailHref} className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                      <SafeImage
                        src={prod.imageUrl}
                        alt={prod.name}
                        category={mapProductTypeToMediaCategory(prod.productType, prod.name)}
                        seedKey={prod.id}
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                      <Link to={detailHref} className="font-bold text-sm hover:underline block truncate">
                        {prod.localizedName[locale] ?? prod.name}
                      </Link>
                      <p className={`text-xs mt-0.5 line-clamp-1 ${theme.mutedClass}`}>{prod.description}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-bold text-sm tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                        <button
                          type="button"
                          disabled={prod.soldOut}
                          onClick={() => handleQuickAdd(prod)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                          style={{ backgroundColor: venue.primaryColor }}
                        >
                          <Plus className="w-3.5 h-3.5" /> {prod.soldOut ? 'Tạm hết' : prod.optionGroupIds.length > 0 ? 'Tùy chỉnh' : 'Thêm'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {visible.map((prod) => {
                const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
                return (
                  <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                    <Link to={detailHref} className={`relative ${theme.photoRatioClass} overflow-hidden bg-slate-900 block`}>
                      <SafeImage
                        src={prod.imageUrl}
                        alt={prod.name}
                        category={mapProductTypeToMediaCategory(prod.productType, prod.name)}
                        seedKey={prod.id}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                      />
                      {prod.soldOut && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider">
                          Tạm hết món
                        </div>
                      )}
                    </Link>
                    <div className="p-4 flex-1 flex flex-col">
                      <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                      <Link to={detailHref} className="font-bold text-sm mt-0.5 hover:underline line-clamp-1">
                        {prod.localizedName[locale] ?? prod.name}
                      </Link>
                      <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                        <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                        <button
                          type="button"
                          disabled={prod.soldOut}
                          onClick={() => handleQuickAdd(prod)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                          style={{ backgroundColor: venue.primaryColor }}
                        >
                          <Plus className="w-3.5 h-3.5" /> {prod.soldOut ? 'Hết' : 'Chọn'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sticky Order Summary */}
        <aside className={`lg:col-span-3 sticky top-32 p-4 border space-y-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm inline-flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4" /> Đơn của bạn
            </span>
            <span className={`text-xs tabular-nums ${theme.mutedClass}`}>{cartItems.length} món</span>
          </div>
          {cartItems.length === 0 ? (
            <p className={`text-xs py-6 text-center ${theme.mutedClass}`}>
              Chọn món từ thực đơn để tùy chỉnh đường, đá, size và hẹn giờ nhận.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {cartItems.map((ci) => (
                <div key={ci.id} className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${theme.borderClass}`}>
                  <div className="min-w-0">
                    <div className="font-semibold line-clamp-2">{ci.title}</div>
                    <div className="tabular-nums mt-0.5 font-bold">{formatCurrency(ci.subtotalVnd, currency)}</div>
                  </div>
                  <button type="button" onClick={() => removeFromCart(ci.id)} className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className={`pt-3 border-t ${theme.borderClass} space-y-3`}>
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Tạm tính</span>
              <span className="tabular-nums">{formatCurrency(cartTotal, currency)}</span>
            </div>
            <Link
              to={`/${locale}/cart`}
              className={`block w-full py-2.5 text-center text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
              style={{ backgroundColor: venue.primaryColor }}
            >
              Xem giỏ & Thanh toán
            </Link>
          </div>
        </aside>
      </div>

      {customizing && (
        <ProductCustomizerSheet
          venue={venue}
          unit={unit}
          product={customizing}
          optionGroups={optionGroups}
          tableId={tableId}
          onClose={() => setCustomizing(null)}
        />
      )}
    </div>
  );
}
