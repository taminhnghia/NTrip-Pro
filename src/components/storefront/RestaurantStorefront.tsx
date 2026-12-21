import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Check, Clock, Plus, Users } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import { getAvailableTablesForSlot } from '../../services/restaurantBookingService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type {
  OptionGroup,
  ProductMaster,
  RestaurantBookingMode,
  RestaurantTable,
  ServiceUnit,
  Venue,
} from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';
import { ProductCustomizerSheet } from './ProductCustomizerSheet';

const MODE_LABELS: { id: RestaurantBookingMode; label: string }[] = [
  { id: 'TABLE_ONLY', label: 'Chỉ đặt bàn' },
  { id: 'TABLE_PREORDER', label: 'Đặt bàn + gọi món trước' },
  { id: 'SET_MENU', label: 'Set menu' },
  { id: 'PRIVATE_ROOM', label: 'Phòng riêng' },
  { id: 'GROUP_DINING', label: 'Đặt nhóm' },
  { id: 'TAKEAWAY', label: 'Mang đi (không cần bàn)' },
  { id: 'CATERING_QUOTE', label: 'Báo giá tiệc / Catering' },
];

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
  const { db, currency, pushToast } = useAppStore();
  const { addProductToCart, createTableReservation } = useMarketplaceStore();
  const tableReservations = db?.marketplace?.v13?.tableReservations ?? [];

  const [tab, setTab] = useState<'WIZARD' | 'MENU' | 'SETS'>('WIZARD');
  const [bookingMode, setBookingMode] = useState<RestaurantBookingMode>('TABLE_ONLY');
  const [date, setDate] = useState(todayIso());
  const [arrivalTime, setArrivalTime] = useState('19:00');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [selectedTableId, setSelectedTableId] = useState<string>(tableFromQr ?? '');
  const [preorderIds, setPreorderIds] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [customizing, setCustomizing] = useState<ProductMaster | null>(null);

  const areas = useMemo(() => ['ALL', ...Array.from(new Set(tables.map((t) => t.area)))], [tables]);
  const liveTables = useMemo(
    () =>
      getAvailableTablesForSlot({
        tables,
        reservations: tableReservations,
        venueId: venue.id,
        date,
        arrivalTime,
        adults,
        children,
        area: bookingMode === 'PRIVATE_ROOM' ? 'PRIVATE_ROOM' : areaFilter,
      }),
    [tables, tableReservations, venue.id, date, arrivalTime, adults, children, areaFilter, bookingMode],
  );
  const setMenus = useMemo(
    () => products.filter((p) => p.menuSection.toLowerCase().includes('set') || p.menuSection.toLowerCase().includes('combo')),
    [products],
  );

  const selectedTable = liveTables.find((t) => t.id === selectedTableId || t.tableNumber === selectedTableId);
  const preorderTotal = useMemo(
    () =>
      Object.entries(preorderIds).reduce((sum, [id, q]) => {
        const prod = products.find((p) => p.id === id);
        return sum + (prod ? (prod.promoPriceVnd ?? prod.retailPriceVnd) * q : 0);
      }, 0),
    [preorderIds, products],
  );

  const handleAddDishToCart = (prod: ProductMaster) => {
    const res = addProductToCart({
      productId: prod.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${arrivalTime}:00`,
      endDate: `${date}T${arrivalTime}:00`,
      tableId: bookingMode === 'TAKEAWAY' ? undefined : selectedTable?.id || undefined,
      orderMode: bookingMode === 'TAKEAWAY' ? 'TAKEAWAY' : selectedTable ? 'TABLE_PREORDER' : 'DINE_IN',
      requestedServingAt: new Date(`${date}T${arrivalTime}:00`).toISOString(),
      createKdsTicket: true,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  const handleConfirmWizard = () => {
    const res = createTableReservation({
      venueId: venue.id,
      serviceUnitId: unit.id,
      tableId: bookingMode === 'TAKEAWAY' ? undefined : selectedTable?.id,
      bookingMode,
      date,
      arrivalTime,
      adults,
      children,
      customerName,
      customerPhone,
      notes,
      preorderTotalVnd: preorderTotal,
    });
    if (res.ok) {
      const failedItems: string[] = [];
      Object.entries(preorderIds).forEach(([prodId, q]) => {
        if (q > 0) {
          const itemRes = addProductToCart({
            productId: prodId,
            quantity: q,
            selectedValueIdsByGroup: {},
            startDate: `${date}T${arrivalTime}:00`,
            endDate: `${date}T${arrivalTime}:00`,
            tableId: bookingMode === 'TAKEAWAY' ? undefined : selectedTable?.id,
            orderMode: bookingMode === 'TAKEAWAY' ? 'TAKEAWAY' : 'TABLE_PREORDER',
            createKdsTicket: true,
          });
          if (!itemRes.ok) {
            const p = products.find((x) => x.id === prodId);
            failedItems.push(p?.name ?? prodId);
          }
        }
      });
      if (failedItems.length > 0) {
        pushToast('warning', `${res.message} · Không thêm được món: ${failedItems.join(', ')}.`);
      } else {
        pushToast('success', res.message);
      }
      setPreorderIds({});
      setNotes('');
    } else {
      pushToast('error', res.message);
    }
  };

  const needsTable = bookingMode !== 'TAKEAWAY' && bookingMode !== 'CATERING_QUOTE';

  return (
    <div className="space-y-6">
      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'WIZARD', label: 'Đặt bàn 8 bước' },
          { id: 'MENU', label: `Thực đơn đầy đủ (${products.length})` },
          { id: 'SETS', label: `Set Menu (${setMenus.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold border transition-colors ${theme.buttonRadiusClass} ${
              tab === t.id ? 'text-white border-transparent' : `${theme.surfaceClass} ${theme.borderClass}`
            }`}
            style={tab === t.id ? { backgroundColor: venue.primaryColor } : undefined}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 8-Step Restaurant Booking Wizard */}
      {tab === 'WIZARD' && (
        <div className={`p-5 border space-y-6 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider mb-2">Hình thức đặt chỗ</div>
            <div className="flex flex-wrap gap-2">
              {MODE_LABELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBookingMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-semibold border ${theme.buttonRadiusClass} ${
                    bookingMode === m.id ? 'text-white border-transparent' : `${theme.borderClass}`
                  }`}
                  style={bookingMode === m.id ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Steps 1-3: Date, Time, Adults/Children */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="font-semibold">
              <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />1. Ngày dùng bữa</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`w-full h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            </label>
            <label className="font-semibold">
              <span className={`block mb-1 ${theme.mutedClass}`}><Clock className="w-3.5 h-3.5 inline mr-1" />2. Giờ đến</span>
              <input type="time" value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)} className={`w-full h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            </label>
            <label className="font-semibold">
              <span className={`block mb-1 ${theme.mutedClass}`}><Users className="w-3.5 h-3.5 inline mr-1" />3a. Người lớn</span>
              <input type="number" min={1} max={30} value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value)))} className={`w-full h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            </label>
            <label className="font-semibold">
              <span className={`block mb-1 ${theme.mutedClass}`}>3b. Trẻ em</span>
              <input type="number" min={0} max={20} value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))} className={`w-full h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            </label>
          </div>

          {/* Steps 4-5: Available Tables & Area */}
          {needsTable && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider">4–5. Chọn khu vực & bàn trống ({adults + children} khách)</div>
                <div className="flex flex-wrap gap-1.5">
                  {areas.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAreaFilter(a)}
                      className={`px-2.5 py-1 text-[11px] font-semibold border ${theme.buttonRadiusClass} ${areaFilter === a ? 'bg-slate-900 text-white border-transparent' : theme.borderClass}`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
              {liveTables.length === 0 ? (
                <div className={`p-4 border text-xs ${theme.borderClass} ${theme.buttonRadiusClass} ${theme.mutedClass}`}>
                  Không còn bàn đủ sức chứa {adults + children} khách tại khu vực đã chọn. Thử đổi khu vực hoặc giờ đến khác.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {liveTables.map((tb) => {
                    const isPicked = selectedTableId === tb.id;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        disabled={!tb.availableForSlot}
                        onClick={() => setSelectedTableId(tb.id)}
                        className={`p-3 border text-left text-xs transition-all disabled:opacity-40 ${theme.buttonRadiusClass} ${
                          isPicked ? 'ring-2 ring-current bg-emerald-50 border-emerald-500 text-emerald-950' : theme.borderClass
                        }`}
                      >
                        <div className="font-mono font-bold flex items-center justify-between">
                          {tb.tableNumber}
                          {isPicked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="text-[10px] opacity-75">{tb.area} · Tối đa {tb.maxGuests}</div>
                        <div className={`text-[10px] mt-1 font-semibold ${tb.availableForSlot ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {tb.availableForSlot ? (tb.bookingDepositVnd > 0 ? `Cọc ${formatCurrency(tb.bookingDepositVnd, currency)}` : 'Không cần cọc') : 'Đã đặt'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 6: Optional Pre-order */}
          {(bookingMode === 'TABLE_PREORDER' || bookingMode === 'SET_MENU' || bookingMode === 'TAKEAWAY') && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider">6. Gọi món trước (tùy chọn)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(bookingMode === 'SET_MENU' ? setMenus : products).slice(0, 9).map((p) => (
                  <div key={p.id} className={`p-2.5 border flex items-center justify-between gap-2 text-xs ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{p.name}</div>
                      <div className={`tabular-nums ${theme.mutedClass}`}>{formatCurrency(p.retailPriceVnd, currency)}</div>
                    </div>
                    <div className={`inline-flex items-center border shrink-0 ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                      <button type="button" onClick={() => setPreorderIds((prev) => ({ ...prev, [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1) }))} className="px-2 py-1 font-bold">-</button>
                      <span className="px-2 tabular-nums font-bold">{preorderIds[p.id] ?? 0}</span>
                      <button type="button" onClick={() => setPreorderIds((prev) => ({ ...prev, [p.id]: (prev[p.id] ?? 0) + 1 }))} className="px-2 py-1 font-bold">+</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Steps 7-8: Contact, Deposit Review & Confirm */}
          <div className={`pt-4 border-t grid grid-cols-1 md:grid-cols-3 gap-3 text-xs ${theme.borderClass}`}>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Họ và tên khách đặt *" className={`h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Số điện thoại *" className={`h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ghi chú dị ứng, ghế trẻ em..." className={`h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs tabular-nums">
              <span>Tiền cọc giữ bàn: <strong>{formatCurrency(selectedTable?.bookingDepositVnd ?? 0, currency)}</strong></span>
              <span className="mx-2">·</span>
              <span>Món đặt trước: <strong>{formatCurrency(preorderTotal, currency)}</strong></span>
            </div>
            <button
              type="button"
              onClick={handleConfirmWizard}
              className={`h-11 px-6 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
              style={{ backgroundColor: venue.primaryColor }}
            >
              {bookingMode === 'TAKEAWAY' ? 'Xác nhận đặt món mang đi' : bookingMode === 'CATERING_QUOTE' ? 'Gửi yêu cầu báo giá' : '8. Xác nhận đặt bàn'}
            </button>
          </div>
        </div>
      )}

      {/* Full Menu / Set Menu Grid */}
      {(tab === 'MENU' || tab === 'SETS') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(tab === 'SETS' ? setMenus : products).map((prod) => {
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <div key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                <Link to={detailHref} className="aspect-[4/3] bg-slate-100 overflow-hidden block">
                  <SafeImage
                    src={prod.imageUrl}
                    alt={prod.name}
                    category={mapProductTypeToMediaCategory(prod.productType, prod.name)}
                    seedKey={prod.id}
                    className="w-full h-full object-cover"
                  />
                </Link>
                <div className="p-4 flex-1 flex flex-col">
                  <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                  <Link to={detailHref} className="font-bold text-sm hover:underline mt-0.5">{prod.localizedName[locale] ?? prod.name}</Link>
                  <p className={`text-xs line-clamp-2 mt-1 ${theme.mutedClass}`}>{prod.description}</p>
                  <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                    <button
                      type="button"
                      onClick={() => (prod.optionGroupIds.length > 0 ? setCustomizing(prod) : handleAddDishToCart(prod))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
                      style={{ backgroundColor: venue.primaryColor }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm
                    </button>
                  </div>
                </div>
              </div>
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
          tableId={selectedTable?.id}
          onClose={() => setCustomizing(null)}
        />
      )}
    </div>
  );
}
