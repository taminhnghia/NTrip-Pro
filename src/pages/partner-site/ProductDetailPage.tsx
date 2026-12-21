import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Heart,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Users,
} from 'lucide-react';
import { SafeImage } from '../../components/common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import { resolveStorefrontTheme } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import {
  resolveBackNavigation,
  resolveServiceUnitRoute,
} from '../../services/marketplaceRouteService';
import { calculateConfiguredProductPrice } from '../../services/productPricingService';
import {
  checkSharedResourceAvailability,
  getEligibleStaffForServiceUnit,
} from '../../services/sharedResourceService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { KitchenTicket } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';

const SPA_SLOTS = ['09:00', '10:30', '12:00', '14:00', '15:30', '17:00', '18:30', '20:00'];

function calcEndTime(start: string, durationMinutes: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + durationMinutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function ProductDetailPage() {
  const {
    partnerSlug,
    venueSlug,
    serviceUnitSlug,
    productSlug,
    serviceSlug,
  } = useParams<{
    partnerSlug?: string;
    venueSlug?: string;
    serviceUnitSlug?: string;
    productSlug?: string;
    serviceSlug?: string;
  }>();
  const navigate = useNavigate();
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { addProductToCart, bookWorkshopSession, saveCustomerPreference } = useMarketplaceStore();

  const v13 = db?.marketplace?.v13;
  const resolvedVenueSlug = venueSlug || partnerSlug || '';
  const targetItemSlug = decodeURIComponent(productSlug || serviceSlug || '');

  const venue = v13?.venues.find((v) => v.slug === resolvedVenueSlug);
  const unit = venue && v13
    ? v13.serviceUnits.find((u) => u.venueId === venue.id && u.slug === serviceUnitSlug && u.active)
    : undefined;
  const product = venue && unit && v13
    ? v13.products.find(
        (p) =>
          p.venueId === venue.id &&
          p.serviceUnitId === unit.id &&
          p.active &&
          (p.slug === targetItemSlug || p.id === targetItemSlug),
      )
    : undefined;

  const relevantGroups = useMemo(() => {
    if (!v13 || !product) return [];
    return v13.optionGroups
      .filter((g) => product.optionGroupIds.includes(g.id))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [v13, product]);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    if (!v13 || !product) return init;
    v13.optionGroups
      .filter((g) => product.optionGroupIds.includes(g.id))
      .forEach((g) => {
        const def = g.values.find((val) => val.isDefault && val.available);
        init[g.id] = def ? [def.id] : [];
      });
    return init;
  });

  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [orderMode, setOrderMode] = useState<KitchenTicket['orderMode']>('TAKEAWAY');
  const [date, setDate] = useState(todayIso());
  const [pickupTime, setPickupTime] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedSpaTime, setSelectedSpaTime] = useState('');
  const [participants, setParticipants] = useState(1);
  const [guestName, setGuestName] = useState('');

  if (!v13 || !venue || !unit || !product) {
    const back = resolveBackNavigation({
      locale,
      unitType: unit?.unitType ?? 'COFFEE',
    });
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Không tìm thấy sản phẩm / dịch vụ</h1>
          <p className="text-sm text-slate-600">
            Mục <span className="font-mono font-semibold">{targetItemSlug}</span> không tồn tại hoặc đã ngừng kinh doanh.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {venue && unit ? (
              <Link
                to={resolveServiceUnitRoute(locale, venue.slug, unit.slug)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Về {unit.name}
              </Link>
            ) : (
              <Link
                to={back.to}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Về {back.label[locale]}
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const theme = resolveStorefrontTheme(venue.themeId);
  const unitRoute = resolveServiceUnitRoute(locale, venue.slug, unit.slug);
  const backNav = resolveBackNavigation({ locale, unitType: unit.unitType });
  const cartCount = db?.marketplace?.cart.items.length ?? 0;

  const isSpa = product.productType === 'SPA_SERVICE';
  const isWorkshop = product.productType === 'WORKSHOP';

  const eligibleStaff = getEligibleStaffForServiceUnit(v13.sharedResources, venue.id, unit.id);
  const activeStaff = eligibleStaff.find((s) => s.id === selectedStaffId) ?? eligibleStaff[0];
  const matchingSessions = v13.workshopSessions.filter(
    (w) => w.venueId === venue.id && w.productId === product.id,
  );

  const pricing = calculateConfiguredProductPrice({
    product,
    optionGroups: v13.optionGroups,
    selectedValueIdsByGroup: selectedOptions,
    quantity: qty,
  });

  const toggleOptionValue = (groupId: string, valueId: string, multi: boolean, maxSelect: number) => {
    setSelectedOptions((prev) => {
      const curr = prev[groupId] ?? [];
      if (!multi) return { ...prev, [groupId]: [valueId] };
      if (curr.includes(valueId)) return { ...prev, [groupId]: curr.filter((x) => x !== valueId) };
      if (curr.length >= maxSelect) return prev;
      return { ...prev, [groupId]: [...curr, valueId] };
    });
  };

  const handleAddStandard = (goToCart: boolean) => {
    const requestedServingAt =
      orderMode === 'SCHEDULED_PICKUP' && pickupTime
        ? new Date(`${date}T${pickupTime}:00`).toISOString()
        : undefined;
    const res = addProductToCart({
      productId: product.id,
      quantity: qty,
      selectedValueIdsByGroup: selectedOptions,
      startDate: date,
      endDate: date,
      orderMode,
      requestedServingAt,
      notes,
      createKdsTicket: product.productType === 'DRINK' || product.productType === 'FOOD',
    });
    if (res.ok) {
      pushToast('success', res.message);
      if (goToCart) navigate(`/${locale}/cart`);
    } else {
      pushToast('error', res.message);
    }
  };

  const handleBookSpa = (goToCart: boolean) => {
    if (!activeStaff) {
      pushToast('error', 'Cơ sở hiện chưa có chuyên viên phù hợp.');
      return;
    }
    if (!selectedSpaTime) {
      pushToast('error', 'Vui lòng chọn khung giờ trống trước khi đặt lịch.');
      return;
    }
    const endTime = calcEndTime(selectedSpaTime, product.durationMinutes ?? 60);
    const res = addProductToCart({
      productId: product.id,
      quantity: 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${selectedSpaTime}:00`,
      endDate: `${date}T${endTime}:00`,
      resourceHold: {
        resourceId: activeStaff.id,
        date,
        startTime: selectedSpaTime,
        endTime,
        note: `Spa HOLD: ${product.name}`,
      },
      notes,
    });
    if (res.ok) {
      pushToast('success', res.message);
      if (goToCart) navigate(`/${locale}/cart`);
    } else {
      pushToast('error', res.message);
    }
  };

  const handleEnrollSession = (sessionId: string) => {
    const res = bookWorkshopSession(sessionId, participants, guestName.trim() || 'Khách đặt trực tuyến');
    if (!res.ok) {
      pushToast('error', res.message);
      return;
    }
    const session = matchingSessions.find((s) => s.id === sessionId);
    addProductToCart({
      productId: product.id,
      quantity: participants,
      selectedValueIdsByGroup: {},
      startDate: session ? `${session.date}T${session.startTime}:00` : date,
      endDate: session ? `${session.date}T${session.endTime}:00` : date,
      notes: session ? `Buổi ${session.date} ${session.startTime} (${participants} học viên)` : notes,
    });
    pushToast('success', `${res.message} Đã đưa vào giỏ hàng.`);
  };

  return (
    <div className={`min-h-screen pb-16 ${theme.bgClass} ${theme.textClass}`}>
      <header className={`sticky top-0 z-40 h-16 backdrop-blur border-b ${theme.headerClass} ${theme.borderClass}`}>
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Link
              to={unitRoute}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 border font-semibold shrink-0 ${theme.borderClass} ${theme.buttonRadiusClass}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {unit.name}
            </Link>
            <Link to={backNav.to} className={`hidden md:inline hover:underline ${theme.mutedClass}`}>
              / {backNav.label[locale]}
            </Link>
          </div>
          <Link
            to={`/${locale}/cart`}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-white text-xs font-semibold shrink-0 ${theme.buttonRadiusClass}`}
            style={{ backgroundColor: venue.primaryColor }}
          >
            <ShoppingBag className="w-4 h-4" /> Giỏ ({cartCount})
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Image & Metadata Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className={`aspect-[4/3] overflow-hidden border bg-slate-100 ${theme.borderClass} ${theme.cardRadiusClass}`}>
            <SafeImage
              src={product.imageUrl}
              alt={product.name}
              category={mapProductTypeToMediaCategory(product.productType)}
              seedKey={product.id}
              className="w-full h-full object-cover"
            />
          </div>

          <div className={`p-4 border space-y-2 text-xs ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
            <div className="font-bold">{venue.name} · {unit.name}</div>
            <div className={theme.mutedClass}>{venue.address}</div>
            <div className={theme.mutedClass}>
              Giờ mở cửa: {unit.operatingSchedule.openTime}–{unit.operatingSchedule.closeTime}
            </div>
            {product.attributes && Object.keys(product.attributes).length > 0 && (
              <div className={`pt-2 border-t space-y-1 ${theme.borderClass}`}>
                {Object.entries(product.attributes).map(([k, val]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span className={theme.mutedClass}>{k}</span>
                    <span className="font-medium text-right">{String(val)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Details & Booking Action Column */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${theme.mutedClass}`}>
              {product.menuSection} · {product.sku}
            </div>
            <h1 className={`text-2xl sm:text-4xl font-bold mt-1 ${theme.fontHeadingClass}`}>
              {product.localizedName[locale] ?? product.name}
            </h1>
            <p className={`mt-2 text-sm ${theme.mutedClass}`}>{product.description}</p>

            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-bold tabular-nums" style={{ color: venue.primaryColor }}>
                {formatCurrency(product.retailPriceVnd, currency)}
              </span>
              {product.originalPriceVnd && product.originalPriceVnd > product.retailPriceVnd && (
                <span className={`text-sm line-through tabular-nums ${theme.mutedClass}`}>
                  {formatCurrency(product.originalPriceVnd, currency)}
                </span>
              )}
              <span className={`text-xs ${theme.mutedClass}`}>/ {product.unit}</span>
              {product.durationMinutes && (
                <span className={`inline-flex items-center gap-1 text-xs ${theme.mutedClass}`}>
                  <Clock className="w-3.5 h-3.5" /> {product.durationMinutes} phút
                </span>
              )}
            </div>
          </div>

          {/* SPA BOOKING FLOW */}
          {isSpa && (
            <div className={`p-5 border space-y-5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
                <ShieldCheck className="w-4 h-4" />
                Giữ chỗ tạm thời 10 phút khi thêm vào giỏ hàng — không chiếm lịch vĩnh viễn trước thanh toán.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="font-semibold">
                  <span className={`block mb-1 ${theme.mutedClass}`}><Calendar className="w-3.5 h-3.5 inline mr-1" />Ngày hẹn</span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => { setDate(e.target.value); setSelectedSpaTime(''); }}
                    className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
                  />
                </label>
                <label className="font-semibold">
                  <span className={`block mb-1 ${theme.mutedClass}`}><UserCheck className="w-3.5 h-3.5 inline mr-1" />Chuyên viên</span>
                  <select
                    value={activeStaff?.id ?? ''}
                    onChange={(e) => { setSelectedStaffId(e.target.value); setSelectedSpaTime(''); }}
                    className={`w-full h-10 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
                  >
                    {eligibleStaff.length === 0 && <option value="">Chưa có chuyên viên</option>}
                    {eligibleStaff.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              {activeStaff && (
                <div>
                  <div className="text-xs font-semibold mb-2">Chọn khung giờ trống</div>
                  <div className="grid grid-cols-4 gap-2">
                    {SPA_SLOTS.map((slot) => {
                      const end = calcEndTime(slot, product.durationMinutes ?? 60);
                      const avail = checkSharedResourceAvailability({
                        resource: activeStaff,
                        allocations: v13.resourceAllocations,
                        date,
                        startTime: slot,
                        endTime: end,
                      });
                      const chosen = selectedSpaTime === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={!avail.ok}
                          onClick={() => setSelectedSpaTime(slot)}
                          className={`py-2 text-xs font-semibold border transition-colors ${theme.buttonRadiusClass} ${
                            chosen
                              ? 'text-white border-transparent'
                              : avail.ok
                                ? `${theme.borderClass} hover:opacity-80`
                                : 'opacity-35 cursor-not-allowed line-through'
                          }`}
                          style={chosen ? { backgroundColor: venue.primaryColor } : undefined}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={!activeStaff || !selectedSpaTime || product.soldOut}
                  onClick={() => handleBookSpa(false)}
                  className={`flex-1 h-11 px-4 text-xs font-semibold border disabled:opacity-40 ${theme.borderClass} ${theme.buttonRadiusClass}`}
                >
                  Giữ lịch & Thêm vào giỏ
                </button>
                <button
                  type="button"
                  disabled={!activeStaff || !selectedSpaTime || product.soldOut}
                  onClick={() => handleBookSpa(true)}
                  className={`flex-1 h-11 px-4 text-xs font-semibold text-white disabled:opacity-40 ${theme.buttonRadiusClass}`}
                  style={{ backgroundColor: venue.primaryColor }}
                >
                  Đặt lịch ngay
                </button>
              </div>
            </div>
          )}

          {/* WORKSHOP SESSION ENROLLMENT */}
          {isWorkshop && (
            <div className={`p-5 border space-y-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <input
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Tên người tham gia"
                  className={`flex-1 min-w-[180px] h-9 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
                />
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <Users className="w-4 h-4" />
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={participants}
                    onChange={(e) => setParticipants(Math.max(1, Number(e.target.value)))}
                    className={`w-16 h-9 px-2 border text-center tabular-nums bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
                  />
                  người
                </label>
              </div>

              <div className="space-y-2.5">
                {matchingSessions.length === 0 ? (
                  <p className={`text-xs ${theme.mutedClass}`}>Hiện chưa có lịch mở lớp cho workshop này.</p>
                ) : (
                  matchingSessions.map((ses) => {
                    const remain = Math.max(0, ses.capacity - ses.bookedCount);
                    return (
                      <div key={ses.id} className={`p-3.5 border flex flex-wrap items-center justify-between gap-3 ${theme.borderClass} ${theme.buttonRadiusClass}`}>
                        <div className="text-xs space-y-0.5">
                          <div className="font-mono font-bold">{ses.date} · {ses.startTime}–{ses.endTime}</div>
                          <div className={theme.mutedClass}>Nghệ nhân: {ses.artisanName} · {ses.skillLevel}</div>
                          <div className={remain > 0 ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                            {remain > 0 ? `Còn ${remain}/${ses.capacity} chỗ` : 'Hết chỗ'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={remain < participants}
                          onClick={() => handleEnrollSession(ses.id)}
                          className={`px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 ${theme.buttonRadiusClass}`}
                          style={{ backgroundColor: venue.primaryColor }}
                        >
                          Đăng ký {participants} chỗ
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* STANDARD OPTION CUSTOMIZER (Coffee / Food / Bakery / Retail / etc.) */}
          {!isSpa && !isWorkshop && (
            <div className={`p-5 border space-y-5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              {/* Fulfillment mode */}
              <div>
                <div className="text-xs font-semibold mb-2">Hình thức nhận món</div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(['DINE_IN', 'TAKEAWAY', 'SCHEDULED_PICKUP'] as KitchenTicket['orderMode'][]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setOrderMode(mode)}
                      className={`px-3 py-1.5 font-semibold border transition-colors ${theme.buttonRadiusClass} ${
                        orderMode === mode ? 'text-white border-transparent' : `${theme.borderClass}`
                      }`}
                      style={orderMode === mode ? { backgroundColor: venue.primaryColor } : undefined}
                    >
                      {mode === 'DINE_IN' ? 'Tại chỗ' : mode === 'TAKEAWAY' ? 'Mang đi' : 'Hẹn giờ lấy'}
                    </button>
                  ))}
                </div>
                {orderMode === 'SCHEDULED_PICKUP' && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`h-9 px-2.5 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
                    <input type="time" value={pickupTime} onChange={(e) => setPickupTime(e.target.value)} className={`h-9 px-2.5 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
                  </div>
                )}
              </div>

              {/* Option groups */}
              {relevantGroups.map((grp) => {
                const chosen = selectedOptions[grp.id] ?? [];
                return (
                  <div key={grp.id}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm">
                        {grp.name} {grp.required && <span className="text-rose-600">*</span>}
                      </span>
                      <span className={`text-[11px] ${theme.mutedClass}`}>
                        {grp.multiSelect ? `Tối đa ${grp.maxSelect}` : 'Chọn 1'}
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
                            className={`p-2.5 border text-left text-xs flex items-center justify-between transition-colors ${theme.buttonRadiusClass} ${
                              isPicked ? 'text-white border-transparent' : `${theme.borderClass} hover:opacity-80`
                            }`}
                            style={isPicked ? { backgroundColor: venue.primaryColor } : undefined}
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              {isPicked && <Check className="w-3.5 h-3.5" />} {val.label}
                            </span>
                            <span className="tabular-nums opacity-85">
                              {val.priceDeltaVnd > 0 ? `+${formatCurrency(val.priceDeltaVnd, currency)}` : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold mb-1">Ghi chú thêm</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: Ít đường, tách đá riêng, ghi lời nhắn..."
                  className={`w-full h-10 px-3 border text-sm bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
                />
              </div>

              {/* Quantity & Live Total */}
              <div className={`pt-4 border-t flex flex-wrap items-center justify-between gap-4 ${theme.borderClass}`}>
                <div className={`inline-flex items-center border ${theme.borderClass} ${theme.buttonRadiusClass} overflow-hidden`}>
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3.5 py-2 font-bold">-</button>
                  <span className="px-4 py-2 text-sm font-bold tabular-nums">{qty}</span>
                  <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3.5 py-2 font-bold">+</button>
                </div>
                <div className="text-right">
                  <div className={`text-[11px] ${theme.mutedClass}`}>Tổng tạm tính</div>
                  <div className="text-xl font-bold tabular-nums">
                    {formatCurrency(pricing.ok ? pricing.lineTotalVnd : product.retailPriceVnd * qty, currency)}
                  </div>
                </div>
              </div>

              {!pricing.ok && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pricing.message}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  title="Lưu yêu thích"
                  onClick={() => {
                    if (!pricing.ok) {
                      pushToast('error', pricing.message ?? 'Vui lòng hoàn tất các tùy chọn bắt buộc.');
                      return;
                    }
                    const res = saveCustomerPreference({
                      customerId: 'cust-1',
                      category:
                        unit.unitType === 'COFFEE' || unit.unitType === 'RESTAURANT' || unit.unitType === 'SPA' || unit.unitType === 'WORKSHOP'
                          ? unit.unitType
                          : 'TRAVEL',
                      label: `${product.name} (${venue.name})`,
                      productId: product.id,
                      selectedOptions: pricing.snapshots,
                      notes,
                    });
                    pushToast(res.ok ? 'success' : 'error', res.message);
                  }}
                  className={`h-11 px-3.5 border inline-flex items-center justify-center ${theme.borderClass} ${theme.buttonRadiusClass}`}
                >
                  <Heart className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!pricing.ok || product.soldOut}
                  onClick={() => handleAddStandard(false)}
                  className={`flex-1 h-11 px-4 text-xs font-semibold border disabled:opacity-40 ${theme.borderClass} ${theme.buttonRadiusClass}`}
                >
                  Thêm vào giỏ
                </button>
                <button
                  type="button"
                  disabled={!pricing.ok || product.soldOut}
                  onClick={() => handleAddStandard(true)}
                  className={`flex-1 h-11 px-4 text-xs font-semibold text-white disabled:opacity-40 ${theme.buttonRadiusClass}`}
                  style={{ backgroundColor: venue.primaryColor }}
                >
                  Đặt ngay
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
