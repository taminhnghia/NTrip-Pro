import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Coffee,
  MapPin,
  Phone,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  X,
} from 'lucide-react';
import { STOREFRONT_THEMES } from '../../data/seeds/v13Seed';
import { useI18n } from '../../hooks/useI18n';
import { calculateConfiguredProductPrice } from '../../services/productPricingService';
import { checkSharedResourceAvailability } from '../../services/sharedResourceService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { KitchenTicket, ProductMaster } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';
import { PartnerWebsitePage } from './PartnerWebsitePage';

const COURT_SLOTS = ['06:00', '07:00', '08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

export function DynamicStorefrontPage({ defaultUnitSlug }: { defaultUnitSlug?: string }) {
  const { partnerSlug, '*': splat } = useParams<{ partnerSlug: string; '*': string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { addProductToCart, allocateSharedResourceAction, bookWorkshopSession } = useMarketplaceStore();

  const mkt = db?.marketplace;
  const v13 = mkt?.v13;

  const venue = v13?.venues.find((v) => v.slug === partnerSlug);
  const rawSub = (defaultUnitSlug || splat || '').split('/').filter(Boolean);
  const requestedUnitSlug = rawSub[0] === 's' ? rawSub[1] : rawSub[0];
  const tableFromQr = searchParams.get('table');

  const [activeProduct, setActiveProduct] = useState<ProductMaster | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [qty, setQty] = useState(1);
  const [orderMode, setOrderMode] = useState<KitchenTicket['orderMode']>(tableFromQr ? 'DINE_IN' : 'TAKEAWAY');
  const [notes, setNotes] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [bookingDate, setBookingDate] = useState(todayIso());
  const [selectedTime, setSelectedTime] = useState('15:00');
  const [selectedTherapistId, setSelectedTherapistId] = useState('res-staff-therapist-1');
  const [customerName, setCustomerName] = useState('Nguyễn Minh Anh');

  const venueUnits = useMemo(
    () => (venue && v13 ? v13.serviceUnits.filter((u) => u.venueId === venue.id && u.active) : []),
    [venue, v13],
  );

  // If slug is not a multi-service Venue, fall back cleanly to legacy PartnerWebsitePage
  if (!mkt || !v13 || !venue) {
    return <PartnerWebsitePage />;
  }

  const theme = STOREFRONT_THEMES.find((th) => th.id === venue.themeId) ?? STOREFRONT_THEMES[0];
  const activeUnit =
    requestedUnitSlug && requestedUnitSlug !== 'menu' && requestedUnitSlug !== 'book'
      ? venueUnits.find((u) => u.slug === requestedUnitSlug)
      : undefined;

  const venueProducts = v13.products.filter(
    (p) => p.venueId === venue.id && (!activeUnit || p.serviceUnitId === activeUnit.id) && p.active,
  );
  const venueTables = v13.restaurantTables.filter((tb) => tb.venueId === venue.id);
  const venueWorkshops = v13.workshopSessions.filter((w) => w.venueId === venue.id);
  const venueCourts = v13.sharedResources.filter((r) => r.venueId === venue.id && r.type === 'COURT');
  const venueTherapists = v13.sharedResources.filter((r) => r.venueId === venue.id && r.type === 'STAFF');
  const cartCount = mkt.cart.items.length;

  const openProductModal = (prod: ProductMaster) => {
    const defaults: Record<string, string[]> = {};
    v13.optionGroups
      .filter((g) => prod.optionGroupIds.includes(g.id))
      .forEach((g) => {
        const def = g.values.find((val) => val.isDefault && val.available);
        defaults[g.id] = def ? [def.id] : [];
      });
    setActiveProduct(prod);
    setSelectedOptions(defaults);
    setQty(1);
    setNotes('');
  };

  const toggleOptionValue = (groupId: string, valueId: string, multi: boolean, maxSelect: number) => {
    setSelectedOptions((prev) => {
      const curr = prev[groupId] ?? [];
      if (!multi) return { ...prev, [groupId]: [valueId] };
      if (curr.includes(valueId)) return { ...prev, [groupId]: curr.filter((x) => x !== valueId) };
      if (curr.length >= maxSelect) return prev;
      return { ...prev, [groupId]: [...curr, valueId] };
    });
  };

  const activePricing = activeProduct
    ? calculateConfiguredProductPrice({
        product: activeProduct,
        optionGroups: v13.optionGroups,
        selectedValueIdsByGroup: selectedOptions,
        quantity: qty,
      })
    : null;

  const handleConfirmProduct = () => {
    if (!activeProduct) return;
    const res = addProductToCart({
      productId: activeProduct.id,
      quantity: qty,
      selectedValueIdsByGroup: selectedOptions,
      startDate: bookingDate,
      endDate: bookingDate,
      tableId: tableFromQr || selectedTableId || undefined,
      orderMode,
      notes,
      createKdsTicket: activeProduct.productType === 'DRINK' || activeProduct.productType === 'FOOD',
    });
    if (res.ok) {
      pushToast('success', res.message);
      setActiveProduct(null);
    } else {
      pushToast('error', res.message);
    }
  };

  const handleBookCourt = (courtId: string, start: string) => {
    const endHour = String(Number(start.slice(0, 2)) + 1).padStart(2, '0');
    const end = `${endHour}:${start.slice(3, 5)}`;
    const res = allocateSharedResourceAction({
      resourceId: courtId,
      serviceUnitId: activeUnit?.id ?? venueUnits.find((u) => u.unitType === 'SPORTS')?.id ?? venueUnits[0].id,
      date: bookingDate,
      startTime: start,
      endTime: end,
      note: `Đặt sân online — ${customerName}`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  const handleBookSpa = (prod: ProductMaster) => {
    const durMin = prod.durationMinutes ?? 60;
    const [h, m] = selectedTime.split(':').map(Number);
    const endTotal = h * 60 + m + durMin;
    const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
    const res = allocateSharedResourceAction({
      resourceId: selectedTherapistId,
      serviceUnitId: prod.serviceUnitId,
      date: bookingDate,
      startTime: selectedTime,
      endTime,
      note: `Spa: ${prod.name} — ${customerName}`,
    });
    if (res.ok) {
      addProductToCart({
        productId: prod.id,
        quantity: 1,
        selectedValueIdsByGroup: {},
        startDate: `${bookingDate}T${selectedTime}:00`,
        endDate: `${bookingDate}T${endTime}:00`,
        resourceId: selectedTherapistId,
      });
      pushToast('success', `${res.message} Đã thêm vào giỏ hàng.`);
    } else {
      pushToast('error', res.message);
    }
  };

  return (
    <div className={`min-h-screen pb-24 ${theme.bgClass} ${theme.textClass}`}>
      {/* Brand Header */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={`/${locale}/p/${venue.slug}`} className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0" style={{ backgroundColor: venue.primaryColor }}>
              {venue.name.slice(0, 1)}
            </Link>
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{venue.name}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {venue.city} · Giao diện {theme.name} · 0% hoa hồng đặt trực tiếp
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {tableFromQr && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <QrCode className="w-3.5 h-3.5" /> Bàn {tableFromQr}
              </span>
            )}
            <Link to={`/${locale}`} className="hidden md:inline-block px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
              Marketplace
            </Link>
            <Link
              to={`/${locale}/cart`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold"
              style={{ backgroundColor: venue.primaryColor }}
            >
              <ShoppingBag className="w-4 h-4" /> Giỏ ({cartCount})
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="relative h-[300px] sm:h-[380px] flex items-end overflow-hidden bg-slate-900">
        <img src={venue.coverImage} alt={venue.name} referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        <div className="relative max-w-7xl mx-auto w-full px-4 pb-8 text-white">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200 mb-2">
            <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {venue.address}</span>
            <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {venue.operatingSchedule.openTime}–{venue.operatingSchedule.closeTime}</span>
            <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {venue.phone}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            {activeUnit ? activeUnit.name : venue.name}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-200 max-w-2xl">
            {activeUnit ? activeUnit.description : venue.localizedDescription[locale] ?? venue.description}
          </p>
        </div>
      </section>

      {/* Service Unit Navigation Bar */}
      <div className="bg-white border-b border-slate-200 sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1.5 overflow-x-auto py-2.5">
          <Link
            to={`/${locale}/p/${venue.slug}`}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              !activeUnit ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
            style={!activeUnit ? { backgroundColor: venue.primaryColor } : undefined}
          >
            <Store className="w-3.5 h-3.5" /> Tất cả dịch vụ ({venueUnits.length})
          </Link>
          {venueUnits.map((u) => {
            const selected = activeUnit?.id === u.id;
            return (
              <Link
                key={u.id}
                to={`/${locale}/p/${venue.slug}/${u.slug}${tableFromQr ? `?table=${tableFromQr}` : ''}`}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selected ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
                style={selected ? { backgroundColor: venue.primaryColor } : undefined}
              >
                {u.name.replace(/^ROAR |^Azure |^Lantern |^Sunset |^Han River /, '')}
              </Link>
            );
          })}
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-12">
        {/* Shared Date & Guest Controls */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-600">
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
              />
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-600">
              <Clock className="w-4 h-4 text-slate-400" />
              <input
                type="time"
                value={selectedTime}
                onChange={(e) => setSelectedTime(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
              />
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Tên khách đặt"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 font-medium"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(['DINE_IN', 'TAKEAWAY', 'SCHEDULED_PICKUP'] as KitchenTicket['orderMode'][]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOrderMode(mode)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  orderMode === mode ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {mode === 'DINE_IN' ? 'Tại chỗ' : mode === 'TAKEAWAY' ? 'Mang đi' : 'Hẹn giờ'}
              </button>
            ))}
          </div>
        </div>

        {/* Venue Unit Cards when on overview */}
        {!activeUnit && (
          <section>
            <h2 className="text-xl font-bold mb-4">Bộ phận dịch vụ tại {venue.name}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {venueUnits.map((u) => (
                <Link
                  key={u.id}
                  to={`/${locale}/p/${venue.slug}/${u.slug}`}
                  className="group p-4 rounded-xl bg-white border border-slate-200 hover:border-slate-900 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>{u.code}</span>
                    <span>{u.operatingSchedule.openTime}–{u.operatingSchedule.closeTime}</span>
                  </div>
                  <div className="font-bold text-sm">{u.name}</div>
                  <p className="text-xs text-slate-500 line-clamp-2">{u.description}</p>
                  <div className="mt-auto pt-2 text-xs font-semibold" style={{ color: venue.primaryColor }}>
                    Mở đặt chỗ →
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Restaurant Interactive Table Map */}
        {(!activeUnit || activeUnit.unitType === 'RESTAURANT') && venueTables.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold">Sơ đồ bàn trực quan (Table Map)</h2>
                <p className="text-xs text-slate-500">Chọn bàn trống để giữ chỗ hoặc gọi món trước vào bếp</p>
              </div>
              {selectedTableId && (
                <span className="text-xs font-semibold text-emerald-700">Đang chọn bàn: {venueTables.find((t) => t.id === selectedTableId)?.tableNumber}</span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
              {venueTables.map((tb) => {
                const isSelected = selectedTableId === tb.id;
                const statusColor =
                  tb.status === 'AVAILABLE' ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : tb.status === 'RESERVED' ? 'border-amber-200 bg-amber-50/60 text-amber-900'
                  : tb.status === 'OCCUPIED' ? 'border-rose-200 bg-rose-50/60 text-rose-900'
                  : 'border-slate-200 bg-slate-100 text-slate-500';
                return (
                  <button
                    key={tb.id}
                    type="button"
                    disabled={tb.status !== 'AVAILABLE'}
                    onClick={() => {
                      setSelectedTableId(tb.id);
                      pushToast('info', `Đã chọn bàn ${tb.tableNumber} (${tb.minGuests}–${tb.maxGuests} khách).`);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${statusColor} ${
                      isSelected ? 'ring-2 ring-slate-900' : ''
                    }`}
                  >
                    <div className="font-mono font-bold text-sm">{tb.tableNumber}</div>
                    <div className="text-[10px] opacity-80">{tb.area}</div>
                    <div className="text-[10px] mt-1 inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3 h-3" /> {tb.maxGuests}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Sports Court Booking Matrix */}
        {(!activeUnit || activeUnit.unitType === 'SPORTS') && venueCourts.length > 0 && (
          <section>
            <h2 className="text-xl font-bold mb-1">Lịch sân thể thao (Court Booking Matrix)</h2>
            <p className="text-xs text-slate-500 mb-4">Tự động chặn trùng lịch và thời gian dọn sân — chọn khung giờ trống ngày {bookingDate}</p>
            <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="text-left p-3 font-semibold min-w-[180px]">Sân / Tài nguyên</th>
                    {COURT_SLOTS.map((slot) => (
                      <th key={slot} className="p-2 font-mono font-semibold text-center">{slot}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {venueCourts.map((court) => (
                    <tr key={court.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="p-3 font-semibold">
                        <div>{court.name}</div>
                        <div className="text-[11px] font-normal text-slate-500 tabular-nums">
                          {formatCurrency(court.hourlyRateVnd ?? 180000, currency)}/giờ
                        </div>
                      </td>
                      {COURT_SLOTS.map((slot) => {
                        const endHour = String(Number(slot.slice(0, 2)) + 1).padStart(2, '0');
                        const check = checkSharedResourceAvailability({
                          resource: court,
                          allocations: v13.resourceAllocations,
                          date: bookingDate,
                          startTime: slot,
                          endTime: `${endHour}:00`,
                        });
                        return (
                          <td key={slot} className="p-1.5 text-center">
                            <button
                              type="button"
                              disabled={!check.ok}
                              onClick={() => handleBookCourt(court.id, slot)}
                              className={`w-full py-2 rounded-lg font-semibold transition-colors ${
                                check.ok
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {check.ok ? 'Trống' : 'Kín'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Workshop Sessions */}
        {(!activeUnit || activeUnit.unitType === 'WORKSHOP' || activeUnit.unitType === 'YOGA') && venueWorkshops.length > 0 && (
          <section>
            <h2 className="text-xl font-bold mb-4">Lịch Workshop & Lớp trải nghiệm</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {venueWorkshops.slice(0, activeUnit ? 12 : 6).map((w) => {
                const remain = Math.max(0, w.capacity - w.bookedCount);
                return (
                  <div key={w.id} className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono">{w.date} · {w.startTime}–{w.endTime}</span>
                      <span className={remain > 0 ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                        {remain > 0 ? `Còn ${remain}/${w.capacity} chỗ` : 'Hết chỗ'}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm">{w.title}</h3>
                    <div className="text-xs text-slate-500">Nghệ nhân: {w.artisanName} · {w.skillLevel}</div>
                    <div className="mt-auto pt-3 flex items-center justify-between border-t border-slate-100">
                      <span className="font-bold text-base tabular-nums">{formatCurrency(w.priceVnd, currency)}</span>
                      <button
                        type="button"
                        disabled={remain === 0}
                        onClick={() => {
                          const res = bookWorkshopSession(w.id, 1, customerName);
                          pushToast(res.ok ? 'success' : 'error', res.message);
                        }}
                        className="px-3.5 py-2 rounded-lg text-white text-xs font-semibold disabled:opacity-40"
                        style={{ backgroundColor: venue.primaryColor }}
                      >
                        Đăng ký 1 chỗ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Spa Therapist Picker */}
        {activeUnit?.unitType === 'SPA' && venueTherapists.length > 0 && (
          <section className="p-5 rounded-2xl bg-white border border-slate-200">
            <h2 className="text-base font-bold mb-2 inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> Chọn chuyên viên trị liệu (chống trùng lịch tự động)
            </h2>
            <div className="flex flex-wrap gap-2 mt-2">
              {venueTherapists.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setSelectedTherapistId(th.id)}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    selectedTherapistId === th.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  {th.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Product Catalog (Coffee / Food / Spa / Retail) */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold">
                {activeUnit ? `Thực đơn & Dịch vụ — ${activeUnit.name}` : 'Sản phẩm & Dịch vụ nổi bật'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Nhấn vào món để tùy chỉnh hương vị, kích cỡ, topping hoặc đặt lịch tức thì</p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{venueProducts.length} mục</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {venueProducts.slice(0, activeUnit ? 40 : 12).map((prod) => (
              <div
                key={prod.id}
                className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col hover:border-slate-400 transition-colors"
              >
                <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                  <img src={prod.imageUrl} alt={prod.name} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  {prod.soldOut && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider">
                      Tạm hết
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="text-[11px] text-slate-500">{prod.menuSection}</div>
                  <h3 className="font-semibold text-sm mt-0.5">{prod.localizedName[locale] ?? prod.name}</h3>
                  {prod.trackInventory && typeof prod.stockQty === 'number' && (
                    <div className="text-[11px] text-slate-500 mt-1 tabular-nums">Kho: {prod.stockQty} {prod.unit}</div>
                  )}
                  <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                    <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                    <button
                      type="button"
                      disabled={prod.soldOut}
                      onClick={() => (prod.productType === 'SPA_SERVICE' ? handleBookSpa(prod) : openProductModal(prod))}
                      className="px-3 py-1.5 rounded-lg text-white text-xs font-semibold disabled:opacity-40"
                      style={{ backgroundColor: venue.primaryColor }}
                    >
                      {prod.productType === 'SPA_SERVICE' ? 'Đặt lịch' : 'Chọn'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Option Customizer Modal (Coffee, Food, Retail) */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <Coffee className="w-3.5 h-3.5" /> {activeProduct.menuSection}
                </div>
                <h3 className="font-bold text-lg">{activeProduct.name}</h3>
              </div>
              <button type="button" onClick={() => setActiveProduct(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-5 flex-1">
              {v13.optionGroups
                .filter((g) => activeProduct.optionGroupIds.includes(g.id))
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map((grp) => {
                  const chosen = selectedOptions[grp.id] ?? [];
                  return (
                    <div key={grp.id}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-sm">
                          {grp.name} {grp.required && <span className="text-rose-600">*</span>}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {grp.multiSelect ? `Chọn tối đa ${grp.maxSelect}` : 'Chọn 1'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {grp.values.map((val) => {
                          const isPicked = chosen.includes(val.id);
                          return (
                            <button
                              key={val.id}
                              type="button"
                              disabled={!val.available}
                              onClick={() => toggleOptionValue(grp.id, val.id, grp.multiSelect, grp.maxSelect)}
                              className={`p-2.5 rounded-xl border text-left text-xs flex items-center justify-between transition-colors ${
                                isPicked ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                {isPicked && <Check className="w-3.5 h-3.5" />} {val.label}
                              </span>
                              <span className="tabular-nums opacity-80">
                                {val.priceDeltaVnd > 0 ? `+${formatCurrency(val.priceDeltaVnd, currency)}` : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ghi chú cho bếp / quầy pha chế</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: Ít ngọt, mang kèm ly đá riêng..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Số lượng</span>
                <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-1.5 hover:bg-slate-100 font-bold">-</button>
                  <span className="px-4 py-1.5 text-sm font-bold tabular-nums">{qty}</span>
                  <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3 py-1.5 hover:bg-slate-100 font-bold">+</button>
                </div>
              </div>

              {activePricing && !activePricing.ok && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activePricing.message}</span>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
              <div>
                <div className="text-[11px] text-slate-500">Tổng tạm tính</div>
                <div className="text-lg font-bold tabular-nums">
                  {formatCurrency(activePricing?.ok ? activePricing.lineTotalVnd : activeProduct.retailPriceVnd * qty, currency)}
                </div>
              </div>
              <button
                type="button"
                disabled={!activePricing?.ok}
                onClick={handleConfirmProduct}
                className="h-11 px-6 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
                style={{ backgroundColor: venue.primaryColor }}
              >
                Thêm vào giỏ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Mobile Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3 sm:hidden">
        <div className="text-xs">
          <div className="font-bold">{venue.name}</div>
          <div className="text-slate-500 tabular-nums">{cartCount} mục trong giỏ</div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/${locale}/cart`)}
          className="h-10 px-5 rounded-xl text-white text-xs font-semibold"
          style={{ backgroundColor: venue.primaryColor }}
        >
          Xem giỏ & Đặt
        </button>
      </div>
    </div>
  );
}
