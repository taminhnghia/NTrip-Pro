import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Plus, Users } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { OptionGroup, ProductMaster, RestaurantTable, ServiceUnit, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';
import { ProductCustomizerSheet } from './ProductCustomizerSheet';

export function RestaurantStorefront({
  venue,
  unit,
  products,
  tables,
  optionGroups,
  theme,
  tableFromQr,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  tables: RestaurantTable[];
  optionGroups: OptionGroup[];
  theme: StorefrontThemePreset;
  tableFromQr?: string;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();

  const [tab, setTab] = useState<'MENU' | 'TABLES' | 'SETS'>('MENU');
  const [date, setDate] = useState(todayIso());
  const [arrivalTime, setArrivalTime] = useState('19:00');
  const [guests, setGuests] = useState(2);
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [selectedTableId, setSelectedTableId] = useState<string>(tableFromQr ?? '');
  const [customizing, setCustomizing] = useState<ProductMaster | null>(null);

  const areas = useMemo(() => ['ALL', ...Array.from(new Set(tables.map((t) => t.area)))], [tables]);
  const visibleTables = useMemo(
    () => tables.filter((t) => (areaFilter === 'ALL' || t.area === areaFilter) && t.maxGuests >= guests),
    [tables, areaFilter, guests],
  );
  const setMenus = useMemo(() => products.filter((p) => p.menuSection.toLowerCase().includes('set') || p.menuSection.toLowerCase().includes('combo')), [products]);

  const handleAddDish = (prod: ProductMaster) => {
    const res = addProductToCart({
      productId: prod.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${arrivalTime}:00`,
      endDate: `${date}T${arrivalTime}:00`,
      tableId: selectedTableId || undefined,
      orderMode: selectedTableId ? 'TABLE_PREORDER' : 'DINE_IN',
      requestedServingAt: new Date(`${date}T${arrivalTime}:00`).toISOString(),
      createKdsTicket: true,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  const selectedTable = tables.find((t) => t.id === selectedTableId || t.tableNumber === selectedTableId);

  return (
    <div className="space-y-6">
      {/* Dining Reservation Bar */}
      <div className={`p-4 border grid grid-cols-2 lg:grid-cols-5 gap-3 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <label className="text-xs font-medium">
          <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />Ngày dùng bữa</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`w-full h-9 px-2.5 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>
        <label className="text-xs font-medium">
          <span className={`block mb-1 ${theme.mutedClass}`}><Clock className="w-3.5 h-3.5 inline mr-1" />Giờ đến</span>
          <input type="time" value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)} className={`w-full h-9 px-2.5 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>
        <label className="text-xs font-medium">
          <span className={`block mb-1 ${theme.mutedClass}`}><Users className="w-3.5 h-3.5 inline mr-1" />Số khách</span>
          <input type="number" min={1} max={24} value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))} className={`w-full h-9 px-2.5 border text-xs bg-transparent tabular-nums ${theme.borderClass} ${theme.buttonRadiusClass}`} />
        </label>
        <div className="text-xs flex flex-col justify-end">
          <span className={`block mb-1 ${theme.mutedClass}`}>Bàn đã chọn</span>
          <div className={`h-9 px-3 border flex items-center font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}>
            {selectedTable ? `Bàn ${selectedTable.tableNumber} (${selectedTable.maxGuests} chỗ)` : 'Chưa chọn bàn'}
          </div>
        </div>
        <div className="flex items-end col-span-2 lg:col-span-1">
          <button
            type="button"
            onClick={() => setTab('TABLES')}
            className={`w-full h-9 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
            style={{ backgroundColor: venue.primaryColor }}
          >
            Chọn bàn trên sơ đồ
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className={`flex items-center gap-2 border-b ${theme.borderClass} overflow-x-auto`}>
        {([
          ['MENU', `Thực đơn (${products.length})`],
          ['TABLES', `Sơ đồ bàn (${tables.length})`],
          ['SETS', `Set Menu & Combo (${setMenus.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              tab === key ? 'border-current' : `border-transparent ${theme.mutedClass}`
            }`}
            style={tab === key ? { color: venue.primaryColor } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Interactive Table Map */}
      {tab === 'TABLES' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAreaFilter(a)}
                className={`px-3 py-1.5 text-xs font-semibold border ${theme.buttonRadiusClass} ${
                  areaFilter === a ? 'text-white border-transparent' : `${theme.surfaceClass} ${theme.borderClass}`
                }`}
                style={areaFilter === a ? { backgroundColor: venue.primaryColor } : undefined}
              >
                {a === 'ALL' ? 'Mọi khu vực' : a}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {visibleTables.map((tb) => {
              const isSelected = selectedTable?.id === tb.id;
              const available = tb.status === 'AVAILABLE';
              return (
                <button
                  key={tb.id}
                  type="button"
                  disabled={!available}
                  onClick={() => {
                    setSelectedTableId(tb.id);
                    pushToast('info', `Đã giữ lựa chọn bàn ${tb.tableNumber} (${date} ${arrivalTime}).`);
                  }}
                  className={`p-3.5 border text-left transition-all disabled:opacity-50 ${theme.cardRadiusClass} ${
                    isSelected
                      ? 'ring-2 ring-current bg-emerald-50 text-emerald-950 border-emerald-500'
                      : available
                        ? `${theme.surfaceClass} ${theme.borderClass} hover:border-emerald-500`
                        : 'bg-slate-100 text-slate-400 border-slate-200'
                  }`}
                >
                  <div className="font-mono font-bold text-base">{tb.tableNumber}</div>
                  <div className="text-[11px] opacity-80">{tb.area}</div>
                  <div className="text-[11px] mt-1 tabular-nums">{tb.minGuests}–{tb.maxGuests} khách</div>
                  {tb.bookingDepositVnd > 0 && (
                    <div className="text-[10px] mt-1 font-semibold tabular-nums text-amber-700">
                      Cọc: {formatCurrency(tb.bookingDepositVnd, currency)}
                    </div>
                  )}
                  <div className="text-[10px] mt-1 font-semibold">{available ? 'Trống' : tb.status}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Menu or Set Menus */}
      {(tab === 'MENU' || tab === 'SETS') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(tab === 'SETS' ? setMenus : products).map((prod) => {
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                <Link to={detailHref} className="aspect-[16/10] bg-slate-900 overflow-hidden block">
                  <SafeImage
                    src={prod.imageUrl}
                    alt={prod.name}
                    category={mapProductTypeToMediaCategory('FOOD', prod.name)}
                    seedKey={prod.id}
                  />
                </Link>
                <div className="p-4 flex-1 flex flex-col">
                  <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                  <Link to={detailHref} className="font-bold text-sm mt-0.5 hover:underline">
                    {prod.localizedName[locale] ?? prod.name}
                  </Link>
                  <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                  <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                    <button
                      type="button"
                      disabled={prod.soldOut}
                      onClick={() => (prod.optionGroupIds.length > 0 ? setCustomizing(prod) : handleAddDish(prod))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                      style={{ backgroundColor: venue.primaryColor }}
                    >
                      <Plus className="w-3.5 h-3.5" /> {prod.soldOut ? 'Tạm hết' : 'Đặt món'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {customizing && (
        <ProductCustomizerSheet
          venue={venue}
          unit={unit}
          product={customizing}
          optionGroups={optionGroups}
          tableId={selectedTable?.tableNumber}
          defaultOrderMode="TABLE_PREORDER"
          onClose={() => setCustomizing(null)}
        />
      )}
    </div>
  );
}
