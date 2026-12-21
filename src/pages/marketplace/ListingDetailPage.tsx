import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Heart,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { checkPhysicalRoomAvailability } from '../../services/inventoryService';
import {
  calculateVehicleRentalPricing,
  checkTourSeatAvailability,
} from '../../services/marketplaceInventoryService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { resolveBackNavigation } from '../../services/marketplaceRouteService';
import { formatCurrency } from '../../utils/currency';
import { addDaysIso, daysBetween, todayIso } from '../../utils/date';

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const { db, currency, pushToast } = useAppStore();
  const { addToCart, toggleWishlist, activeCustomerId } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const listing = mkt?.listings.find((l) => l.id === id);
  const [startDate, setStartDate] = useState(addDaysIso(todayIso(), 2));
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 4));
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<string>('');
  const [selectedDepartureId, setSelectedDepartureId] = useState<string>('');
  const [billingMode, setBillingMode] = useState<'HOURLY' | 'CALENDAR_DAY' | 'PER_24H'>('CALENDAR_DAY');
  const [deliveryRequested, setDeliveryRequested] = useState(true);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [autoAssignConsent, setAutoAssignConsent] = useState(true);

  const pmsRoomTypes = useMemo(() => {
    if (!db || !listing?.propertyId) return [];
    return db.roomTypes.filter((rt) => rt.propertyId === listing.propertyId && rt.active);
  }, [db, listing?.propertyId]);

  const tour = useMemo(() => {
    if (!mkt || !listing?.tourId) return undefined;
    return mkt.tours.find((x) => x.id === listing.tourId);
  }, [mkt, listing?.tourId]);

  const sampleVehicle = useMemo(() => {
    if (!mkt || !listing?.vehicleIds?.length) return undefined;
    return mkt.vehicles.find((v) => v.id === listing.vehicleIds![0]);
  }, [mkt, listing?.vehicleIds]);

  const pkg = useMemo(() => {
    if (!mkt || !listing?.packageId) return undefined;
    return mkt.packages.find((p) => p.id === listing.packageId);
  }, [mkt, listing?.packageId]);

  if (!db || !mkt || !listing) {
    return (
      <MarketplaceLayout>
        <div className="max-w-3xl mx-auto px-4 py-20 text-center">
          <h1 className="text-xl font-bold">Không tìm thấy dịch vụ</h1>
          <Link to={`/${locale}`} className="mt-4 inline-block text-sm font-semibold text-[#0066FF] hover:underline">
            ← Quay về trang chủ
          </Link>
        </div>
      </MarketplaceLayout>
    );
  }

  const partner = mkt.partners.find((p) => p.id === listing.partnerId);
  const reviews = mkt.reviews.filter((r) => r.listingId === listing.id);
  const customer = mkt.customers.find((c) => c.id === activeCustomerId);
  const wished = customer?.wishlistIds.includes(listing.id) ?? false;

  const crossSell = mkt.listings
    .filter((l) => l.status === 'PUBLISHED' && l.destinationId === listing.destinationId && l.id !== listing.id && l.category !== listing.category)
    .slice(0, 4);

  const nights = listing.category === 'STAY' ? Math.max(1, daysBetween(startDate, endDate)) : 1;
  const activeRt = pmsRoomTypes.find((r) => r.id === selectedRoomTypeId) ?? pmsRoomTypes[0];
  const activeDep = tour?.departures.find((d) => d.id === selectedDepartureId) ?? tour?.departures[0];

  // Dynamic PMS room availability
  const roomTypeAvailability = activeRt
    ? db.physicalRooms.filter(
        (rm) =>
          rm.propertyId === listing.propertyId &&
          rm.roomTypeId === activeRt.id &&
          rm.active &&
          checkPhysicalRoomAvailability({
            room: rm,
            arrivalDate: startDate,
            departureDate: endDate,
            reservations: db.reservations,
            blocks: db.inventoryBlocks,
            holds: db.holds,
          }).available,
      ).length
    : null;

  // Dynamic pricing summary
  const unitPrice = activeRt ? activeRt.basePriceVnd : activeDep ? activeDep.priceAdultVnd : listing.priceVnd;
  let subtotalVnd = unitPrice * quantity;
  let discountVnd = 0;
  let deliveryFeeVnd = 0;
  let depositVnd = 0;

  if (listing.category === 'STAY') {
    subtotalVnd = unitPrice * nights * quantity;
  } else if (listing.category === 'TOUR' && activeDep) {
    subtotalVnd = activeDep.priceAdultVnd * adults + activeDep.priceChildVnd * children;
  } else if ((listing.category === 'MOTORBIKE' || listing.category === 'CAR') && sampleVehicle) {
    const calc = calculateVehicleRentalPricing(
      sampleVehicle,
      `${startDate}T09:00:00`,
      `${endDate}T09:00:00`,
      billingMode,
      deliveryRequested,
      quantity,
    );
    subtotalVnd = calc.baseSubtotalVnd;
    discountVnd = calc.discountVnd;
    deliveryFeeVnd = calc.deliveryFeeVnd;
    depositVnd = calc.depositVnd;
  }

  const totalDueNow = subtotalVnd - discountVnd + deliveryFeeVnd + depositVnd;

  const handleAddOrBook = (goCheckout: boolean) => {
    const result = addToCart({
      listingId: listing.id,
      partnerId: listing.partnerId,
      category: listing.category,
      title: listing.title,
      imageUrl: listing.imageUrl,
      startDate,
      endDate,
      quantity,
      adults,
      children,
      unitPriceVnd: unitPrice,
      subtotalVnd: subtotalVnd - discountVnd,
      depositVnd,
      deliveryFeeVnd,
      discountVnd,
      roomTypeId: activeRt?.id,
      departureId: activeDep?.id,
      vehicleId: sampleVehicle?.id,
      billingMode,
      deliveryRequested,
      deliveryAddress,
      autoAssignConsent,
      distributionMode: autoAssignConsent && (listing.category === 'MOTORBIKE' || listing.category === 'TRANSFER' || listing.category === 'CAR')
        ? 'AUTO_ASSIGNMENT'
        : listing.distributionMode,
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
    });

    if (!result.ok) {
      pushToast('error', result.message);
      return;
    }
    pushToast('success', result.message);
    if (goCheckout) navigate(`/${locale}/cart`);
  };

  const backNav = resolveBackNavigation({ locale, category: listing.category });

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <Link to={backNav.to} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-[#0066FF]">
            <ArrowLeft className="w-4 h-4" /> Quay lại {backNav.label[locale]}
          </Link>
          <button
            type="button"
            onClick={() => toggleWishlist(listing.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50"
          >
            <Heart className={`w-4 h-4 ${wished ? 'fill-[#FF681F] text-[#FF681F]' : ''}`} />
            {wished ? 'Đã lưu' : 'Lưu yêu thích'}
          </button>
        </div>

        {/* Title Header */}
        <div className="mb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {listing.city}</span>
            <span>·</span>
            <span>{partner?.name}</span>
            <span>·</span>
            {listing.rating !== null ? (
              <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {listing.rating.toFixed(1)} ({listing.reviewCount} đánh giá)
              </span>
            ) : (
              <span>{t('mkt_new_partner')}</span>
            )}
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">{listing.title}</h1>
        </div>

        {/* Gallery */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl overflow-hidden mb-10">
          <div className="md:col-span-2 aspect-[16/10] bg-slate-100">
            <img src={listing.imageUrl} alt={listing.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
          <div className="hidden md:grid grid-rows-2 gap-3">
            {(listing.gallery.slice(1, 3).length ? listing.gallery.slice(1, 3) : [listing.imageUrl, listing.imageUrl]).map((img, i) => (
              <div key={i} className="bg-slate-100 overflow-hidden">
                <img src={img} alt={`${listing.title} ${i + 2}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>

        {/* Main Content + Booking Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-8">
            <section>
              <h2 className="text-lg font-bold mb-2">Giới thiệu dịch vụ</h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{listing.description}</p>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {listing.amenities.map((am) => (
                  <div key={am} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                    <Check className="w-4 h-4 text-[#00B8A9] shrink-0" />
                    <span>{am}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* PMS Room Types */}
            {pmsRoomTypes.length > 0 && (
              <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
                <h2 className="text-lg font-bold mb-3">Chọn hạng phòng (Đồng bộ trực tiếp PMS)</h2>
                <div className="space-y-3">
                  {pmsRoomTypes.map((rt) => {
                    const freeCount = db.physicalRooms.filter(
                      (rm) =>
                        rm.propertyId === listing.propertyId &&
                        rm.roomTypeId === rt.id &&
                        rm.active &&
                        checkPhysicalRoomAvailability({
                          room: rm,
                          arrivalDate: startDate,
                          departureDate: endDate,
                          reservations: db.reservations,
                          blocks: db.inventoryBlocks,
                          holds: db.holds,
                        }).available,
                    ).length;
                    const selected = activeRt?.id === rt.id;
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => setSelectedRoomTypeId(rt.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          selected ? 'border-[#0066FF] bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{rt.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{rt.areaSqm} m² · Tối đa {rt.maxTotalGuests} khách · {rt.bedConfig}</div>
                          <div className={`text-xs font-medium mt-1 ${freeCount > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {freeCount > 0 ? `Còn ${freeCount} phòng trống trong giai đoạn đã chọn` : 'Hết phòng trống'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-base tabular-nums">{formatCurrency(rt.basePriceVnd, currency)}</div>
                          <div className="text-[11px] text-slate-500">/ đêm</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Tour Departures */}
            {tour && (
              <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h2 className="text-lg font-bold">Lịch khởi hành & Chỗ trống</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tour.departures.map((dep) => {
                    const cap = checkTourSeatAvailability(dep, adults + children);
                    const selected = activeDep?.id === dep.id;
                    return (
                      <button
                        key={dep.id}
                        type="button"
                        onClick={() => setSelectedDepartureId(dep.id)}
                        className={`text-left p-3.5 rounded-xl border transition-colors ${
                          selected ? 'border-[#0066FF] bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-sm font-semibold">
                          <span>{dep.departureDate} · {dep.startTime}</span>
                          <span className="tabular-nums">{formatCurrency(dep.priceAdultVnd, currency)}</span>
                        </div>
                        <div className={`text-xs mt-1 tabular-nums ${cap.available ? 'text-emerald-600' : 'text-rose-600'}`}>
                          Còn {cap.remainingSeats} / {dep.capacity} chỗ
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-3">
                  <h3 className="font-semibold text-sm mb-2">Lịch trình chi tiết</h3>
                  <div className="space-y-2">
                    {tour.itinerary.map((step, i) => (
                      <div key={i} className="flex gap-3 text-sm">
                        <span className="font-mono text-xs text-[#0066FF] w-12 shrink-0 pt-0.5">{step.time}</span>
                        <div>
                          <span className="font-medium">{step.title}</span> — <span className="text-slate-500">{step.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Package Components */}
            {pkg && (
              <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
                <h2 className="text-lg font-bold mb-3">Thành phần trong gói combo</h2>
                <div className="space-y-2">
                  {pkg.components.map((comp) => (
                    <div key={comp.id} className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm">
                      <div>
                        <span className="font-medium">{comp.label}</span>
                        <span className="text-xs text-slate-500 ml-2">{comp.mandatory ? '(Bắt buộc)' : '(Tùy chọn)'}</span>
                      </div>
                      <span className="tabular-nums text-slate-600">{formatCurrency(comp.allocatedPriceVnd, currency)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Partner Card */}
            {partner && (
              <section className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">Nhà cung cấp dịch vụ</div>
                  <div className="font-bold text-base mt-0.5">{partner.name}</div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#00B8A9]" />
                    <span>{partner.verified ? 'Đối tác đã xác minh' : 'Đối tác mới'} · Phản hồi TB ~{partner.responseTimeMinutes} phút</span>
                  </div>
                </div>
                {mkt.partnerWebsites.some((w) => w.partnerId === partner.id && w.published) && (
                  <Link
                    to={`/${locale}/p/${partner.slug}`}
                    className="text-xs font-semibold text-[#0066FF] hover:underline whitespace-nowrap"
                  >
                    Xem website trực tiếp (0% phí) →
                  </Link>
                )}
              </section>
            )}

            {/* Reviews */}
            <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold mb-3">Đánh giá khách hàng</h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có đánh giá nào cho dịch vụ này.</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-sm">{rev.customerName}</span>
                        <span className="text-slate-500">{rev.createdAt}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Sticky Booking Sidebar */}
          <aside className="lg:col-span-4">
            <div className="sticky top-24 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg space-y-4">
              <div>
                <div className="text-2xl font-bold tabular-nums">{formatCurrency(unitPrice, currency)}</div>
                <div className="text-xs text-slate-500 mt-0.5">{listing.cancellationPolicy}</div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Bắt đầu</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Kết thúc</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Người lớn</label>
                  <input type="number" min={1} max={40} value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value)))} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Trẻ em</label>
                  <input type="number" min={0} max={20} value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Số lượng</label>
                  <input type="number" min={1} max={10} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums" />
                </div>
              </div>

              {(listing.category === 'MOTORBIKE' || listing.category === 'CAR') && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Chế độ tính giá</label>
                    <select value={billingMode} onChange={(e) => setBillingMode(e.target.value as typeof billingMode)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                      <option value="CALENDAR_DAY">Theo ngày</option>
                      <option value="PER_24H">Theo chu kỳ 24 giờ</option>
                      <option value="HOURLY">Theo giờ</option>
                    </select>
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={deliveryRequested} onChange={(e) => setDeliveryRequested(e.target.checked)} className="mt-0.5" />
                    <span>Giao xe tận nơi (+{formatCurrency(sampleVehicle?.deliveryFeeVnd ?? 30000, currency)})</span>
                  </label>
                  {deliveryRequested && (
                    <input type="text" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Địa chỉ khách sạn / điểm giao xe" className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                  )}
                </div>
              )}

              {(listing.category === 'MOTORBIKE' || listing.category === 'CAR' || listing.category === 'TRANSFER') && (
                <label className="flex items-start gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={autoAssignConsent} onChange={(e) => setAutoAssignConsent(e.target.checked)} className="mt-0.5" />
                  <span>{t('mkt_auto_assign_consent')}</span>
                </label>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Tạm tính dịch vụ</span>
                  <span className="tabular-nums font-medium">{formatCurrency(subtotalVnd, currency)}</span>
                </div>
                {discountVnd > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Giảm giá thuê dài ngày</span>
                    <span className="tabular-nums">-{formatCurrency(discountVnd, currency)}</span>
                  </div>
                )}
                {deliveryFeeVnd > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Phí giao nhận</span>
                    <span className="tabular-nums">{formatCurrency(deliveryFeeVnd, currency)}</span>
                  </div>
                )}
                {depositVnd > 0 && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-400">
                    <span>Tiền cọc hoàn lại (tách riêng)</span>
                    <span className="tabular-nums">{formatCurrency(depositVnd, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Tổng thanh toán (Demo)</span>
                  <span className="tabular-nums text-[#0066FF]">{formatCurrency(totalDueNow, currency)}</span>
                </div>
              </div>

              {roomTypeAvailability === 0 && (
                <div className="text-xs text-rose-600 font-medium">Hết phòng trống trong giai đoạn đã chọn.</div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={roomTypeAvailability === 0}
                  onClick={() => handleAddOrBook(true)}
                  className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                >
                  {t('mkt_book_now')}
                </button>
                <button
                  type="button"
                  disabled={roomTypeAvailability === 0}
                  onClick={() => handleAddOrBook(false)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {t('mkt_add_to_cart')}
                </button>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{t('mkt_checkout_demo_note')}</span>
              </div>
            </div>
          </aside>
        </div>

        {/* Cross-sell */}
        {crossSell.length > 0 && (
          <section className="mt-16 pt-10 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xl font-bold mb-5">Gợi ý thêm dịch vụ tại {listing.city}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {crossSell.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}
      </div>
    </MarketplaceLayout>
  );
}
