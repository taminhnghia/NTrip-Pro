import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, ShieldCheck, UserCheck } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import {
  checkSharedResourceAvailability,
  getEligibleStaffForServiceUnit,
} from '../../services/sharedResourceService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { ProductMaster, ResourceAllocation, ServiceUnit, SharedResource, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';

const TIME_SLOTS = ['09:00', '10:30', '12:00', '14:00', '15:30', '17:00', '18:30', '20:00'];

function calcEndTime(start: string, durationMinutes: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + durationMinutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function SpaStorefront({
  venue,
  unit,
  products,
  resources,
  allocations,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  resources: SharedResource[];
  allocations: ResourceAllocation[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();

  // Strictly derive eligible therapists belonging to THIS venue & service unit (NO hardcoded universal IDs!)
  const eligibleStaff = useMemo(
    () => getEligibleStaffForServiceUnit(resources, venue.id, unit.id),
    [resources, venue.id, unit.id],
  );

  const [selectedTreatmentId, setSelectedTreatmentId] = useState<string>(products[0]?.id ?? '');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [selectedSecondStaffId, setSelectedSecondStaffId] = useState<string>('');
  const [bookingMode, setBookingMode] = useState<'SINGLE' | 'COUPLE' | 'SEQUENTIAL' | 'PKG_5' | 'PKG_10' | 'PKG_20'>('SINGLE');
  const [date, setDate] = useState(todayIso());
  const [selectedTime, setSelectedTime] = useState<string>('');

  const activeTreatment = products.find((p) => p.id === selectedTreatmentId) ?? products[0];
  const activeStaff = eligibleStaff.find((s) => s.id === selectedStaffId) ?? eligibleStaff[0];
  const secondStaff =
    eligibleStaff.find((s) => s.id === selectedSecondStaffId && s.id !== activeStaff?.id) ??
    eligibleStaff.find((s) => s.id !== activeStaff?.id);

  const isCouple = bookingMode === 'COUPLE';
  const sessionMultiplier =
    bookingMode === 'COUPLE' ? 2 : bookingMode === 'PKG_5' ? 5 : bookingMode === 'PKG_10' ? 10 : bookingMode === 'PKG_20' ? 20 : 1;
  const packageDiscount = bookingMode === 'PKG_5' ? 0.92 : bookingMode === 'PKG_10' ? 0.88 : bookingMode === 'PKG_20' ? 0.82 : 1;
  const totalPriceVnd = activeTreatment ? Math.round(activeTreatment.retailPriceVnd * sessionMultiplier * packageDiscount) : 0;

  const handleBookAppointment = () => {
    if (!activeTreatment) return;
    if (!activeStaff) {
      pushToast('error', 'Cơ sở hiện chưa có chuyên viên phù hợp cho dịch vụ này.');
      return;
    }
    if (isCouple && !secondStaff) {
      pushToast('error', 'Đặt lịch Couple cần tối thiểu 2 chuyên viên trống cùng khung giờ tại cơ sở.');
      return;
    }
    if (!selectedTime) {
      pushToast('error', 'Vui lòng chọn khung giờ trống trước khi đặt lịch.');
      return;
    }
    const endTime = calcEndTime(selectedTime, activeTreatment.durationMinutes ?? 60);
    if (isCouple && secondStaff) {
      const check2 = checkSharedResourceAvailability({
        resource: secondStaff,
        allocations,
        date,
        startTime: selectedTime,
        endTime,
      });
      if (!check2.ok) {
        pushToast('error', `Chuyên viên thứ 2 (${secondStaff.name}) bận khung giờ ${selectedTime}. Vui lòng chọn khung khác.`);
        return;
      }
    }
    const modeLabel =
      bookingMode === 'COUPLE'
        ? `Couple (${activeStaff.name} + ${secondStaff?.name})`
        : bookingMode === 'SEQUENTIAL'
          ? 'Nối tiếp nhiều trị liệu'
          : bookingMode.startsWith('PKG_')
            ? `Gói ${sessionMultiplier} buổi`
            : 'Cá nhân';
    // Uses temporary HOLD inside cart (NEVER permanent allocation before checkout!)
    const res = addProductToCart({
      productId: activeTreatment.id,
      quantity: isCouple ? 2 : 1,
      selectedValueIdsByGroup: {},
      startDate: `${date}T${selectedTime}:00`,
      endDate: `${date}T${endTime}:00`,
      notes: `${modeLabel} · ${activeTreatment.name}`,
      resourceHold: {
        resourceId: activeStaff.id,
        date,
        startTime: selectedTime,
        endTime,
        note: `Spa ${modeLabel}: ${activeTreatment.name}`,
      },
    });
    if (res.ok && isCouple && secondStaff) {
      addProductToCart({
        productId: activeTreatment.id,
        quantity: 1,
        selectedValueIdsByGroup: {},
        startDate: `${date}T${selectedTime}:00`,
        endDate: `${date}T${endTime}:00`,
        notes: `Couple khách #2 cùng ${secondStaff.name}`,
        resourceHold: {
          resourceId: secondStaff.id,
          date,
          startTime: selectedTime,
          endTime,
          note: `Spa Couple #2: ${activeTreatment.name}`,
        },
      });
    }
    pushToast(res.ok ? 'success' : 'error', res.ok ? `Đã giữ tạm lịch ${modeLabel} trong giỏ hàng.` : res.message);
    if (res.ok) setSelectedTime('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Treatments Catalog */}
      <div className="lg:col-span-7 space-y-4">
        <div>
          <h2 className={`text-2xl ${theme.fontHeadingClass}`}>Liệu trình & Trị liệu ({products.length})</h2>
          <p className={`text-xs mt-1 ${theme.mutedClass}`}>
            Chọn liệu trình để xem chuyên viên đủ điều kiện, chế độ cặp đôi hoặc gói trị liệu 5/10/20 buổi.
          </p>
        </div>

        <div className="space-y-3">
          {products.map((prod) => {
            const picked = activeTreatment?.id === prod.id;
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <div
                key={prod.id}
                onClick={() => setSelectedTreatmentId(prod.id)}
                className={`p-4 border flex gap-4 cursor-pointer transition-all ${theme.surfaceClass} ${theme.cardRadiusClass} ${
                  picked ? 'ring-2 ring-current' : theme.borderClass
                }`}
                style={picked ? { borderColor: venue.primaryColor } : undefined}
              >
                <div className="w-24 h-24 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                  <SafeImage src={prod.imageUrl} alt={prod.name} category="SPA" seedKey={prod.id} />
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <div className={`text-[11px] flex items-center gap-2 ${theme.mutedClass}`}>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {prod.durationMinutes ?? 60} phút</span>
                    {prod.requiresCoupleResources && <span>· Phòng đôi (2 chuyên viên)</span>}
                  </div>
                  <div className="font-bold text-base mt-0.5">{prod.localizedName[locale] ?? prod.name}</div>
                  <p className={`text-xs mt-0.5 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                  <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                    <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                    <Link
                      to={detailHref}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: venue.primaryColor }}
                    >
                      Chi tiết →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Appointment Booking Panel (Temporary Hold Lifecycle) */}
      <aside className={`lg:col-span-5 sticky top-32 p-6 border space-y-5 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div className="pb-3 border-b border-black/10">
          <div className={`text-xs ${theme.mutedClass}`}>Đặt lịch hẹn tại {venue.name}</div>
          <div className="font-bold text-lg mt-0.5">{activeTreatment?.localizedName[locale] ?? activeTreatment?.name ?? 'Chọn liệu trình'}</div>
          {activeTreatment && (
            <div className="text-sm font-semibold tabular-nums mt-1" style={{ color: venue.primaryColor }}>
              {formatCurrency(totalPriceVnd, currency)} · {activeTreatment.durationMinutes ?? 60} phút
              {packageDiscount < 1 && ` (ưu đãi gói -${Math.round((1 - packageDiscount) * 100)}%)`}
            </div>
          )}
        </div>

        {/* Booking Mode Switcher */}
        <div>
          <div className="text-xs font-semibold mb-2">Hình thức đặt</div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            {[
              { id: 'SINGLE', label: 'Cá nhân' },
              { id: 'COUPLE', label: 'Cặp đôi (2 KTV)' },
              { id: 'SEQUENTIAL', label: 'Nối tiếp' },
              { id: 'PKG_5', label: 'Gói 5 buổi' },
              { id: 'PKG_10', label: 'Gói 10 buổi' },
              { id: 'PKG_20', label: 'Gói 20 buổi' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setBookingMode(m.id as typeof bookingMode);
                  setSelectedTime('');
                }}
                className={`py-2 px-1.5 border font-semibold transition-colors ${theme.buttonRadiusClass} ${
                  bookingMode === m.id ? 'text-white border-transparent' : theme.borderClass
                }`}
                style={bookingMode === m.id ? { backgroundColor: venue.primaryColor } : undefined}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Eligible Specialist Selector */}
        <div>
          <label className="text-xs font-semibold inline-flex items-center gap-1.5 mb-2">
            <UserCheck className="w-4 h-4" /> {isCouple ? 'Chuyên viên #1' : `Chuyên viên thuộc ${venue.name}`}
          </label>
          {eligibleStaff.length === 0 ? (
            <p className="text-xs text-amber-700">Chưa có chuyên viên nào được gắn cho cơ sở này.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {eligibleStaff.map((st) => {
                const picked = activeStaff?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedStaffId(st.id);
                      setSelectedTime('');
                    }}
                    className={`p-2.5 border text-left text-xs transition-colors ${theme.buttonRadiusClass} ${
                      picked ? 'text-white border-transparent' : `${theme.borderClass} hover:bg-black/5`
                    }`}
                    style={picked ? { backgroundColor: venue.primaryColor } : undefined}
                  >
                    <div className="font-semibold truncate">{st.name}</div>
                    {st.skills?.length ? (
                      <div className="text-[10px] opacity-80 truncate">{st.skills.join(' · ')}</div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {isCouple && (
          <div>
            <label className="text-xs font-semibold inline-flex items-center gap-1.5 mb-2">
              <UserCheck className="w-4 h-4" /> Chuyên viên #2 (kiểm tra trống đồng thời)
            </label>
            {eligibleStaff.length < 2 ? (
              <p className="text-xs text-rose-600">Cần tối thiểu 2 chuyên viên để đặt lịch cặp đôi cùng giờ.</p>
            ) : (
              <select
                value={secondStaff?.id ?? ''}
                onChange={(e) => { setSelectedSecondStaffId(e.target.value); setSelectedTime(''); }}
                className={`w-full h-10 px-3 border text-xs bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
              >
                {eligibleStaff.filter((s) => s.id !== activeStaff?.id).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Date Picker */}
        <div>
          <label className="text-xs font-semibold inline-flex items-center gap-1.5 mb-1.5">
            <Calendar className="w-4 h-4" /> Chọn ngày hẹn
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setSelectedTime('');
            }}
            className={`w-full h-10 px-3 border text-sm bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
          />
        </div>

        {/* Real Available Slots */}
        <div>
          <div className="text-xs font-semibold mb-2">Khung giờ trống thực tế</div>
          <div className="grid grid-cols-4 gap-2">
            {TIME_SLOTS.map((slot) => {
              const end = calcEndTime(slot, activeTreatment?.durationMinutes ?? 60);
              const check1 = activeStaff
                ? checkSharedResourceAvailability({ resource: activeStaff, allocations, date, startTime: slot, endTime: end })
                : { ok: false };
              const check2 = !isCouple || (secondStaff && checkSharedResourceAvailability({ resource: secondStaff, allocations, date, startTime: slot, endTime: end }).ok);
              const ok = Boolean(check1.ok && check2);
              const picked = selectedTime === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={!ok}
                  onClick={() => setSelectedTime(slot)}
                  className={`py-2 text-xs font-semibold tabular-nums border transition-colors disabled:opacity-35 disabled:line-through ${theme.buttonRadiusClass} ${
                    picked ? 'text-white border-transparent' : ok ? `${theme.borderClass} hover:border-current` : 'bg-slate-100 text-slate-400 border-slate-200'
                  }`}
                  style={picked ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 text-[11px] flex items-start gap-2 rounded-lg bg-emerald-50 text-emerald-900">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Lịch hẹn chỉ được giữ tạm 10 phút khi thêm vào giỏ và tự động giải phóng nếu bạn xóa khỏi giỏ.</span>
        </div>

        <button
          type="button"
          disabled={!activeTreatment || !activeStaff || (isCouple && !secondStaff) || !selectedTime || activeTreatment.soldOut}
          onClick={handleBookAppointment}
          className={`w-full h-11 text-white text-sm font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Giữ lịch tạm & Thêm vào giỏ
        </button>
      </aside>
    </div>
  );
}

