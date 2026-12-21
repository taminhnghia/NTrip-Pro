import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { checkPhysicalRoomAvailability } from '../services/inventoryService';
import { calculatePriceQuote } from '../services/pricingService';
import { useAppStore } from '../stores/useAppStore';
import type { BookingSource } from '../types/domain';
import { addDaysIso, todayIso } from '../utils/date';

export const NewReservationPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const db = useAppStore((s) => s.db);
  const createReservation = useAppStore((s) => s.createReservation);
  const pushToast = useAppStore((s) => s.pushToast);
  const { permittedProperties } = useScopedData();

  const initialProp = params.get('propertyId') ?? permittedProperties[0]?.id ?? '';
  const initialArrival = params.get('arrival') ?? todayIso();

  const [propertyId, setPropertyId] = useState(initialProp);
  const propRoomTypes = useMemo(
    () => (db?.roomTypes ?? []).filter((rt) => rt.propertyId === propertyId),
    [db, propertyId]
  );

  const [roomTypeId, setRoomTypeId] = useState(params.get('roomTypeId') ?? '');
  const activeRoomTypeId = propRoomTypes.some((rt) => rt.id === roomTypeId) ? roomTypeId : propRoomTypes[0]?.id ?? '';
  const activeRoomType = propRoomTypes.find((rt) => rt.id === activeRoomTypeId);

  const candidateRooms = useMemo(
    () => (db?.physicalRooms ?? []).filter((r) => r.roomTypeId === activeRoomTypeId),
    [db, activeRoomTypeId]
  );

  const [physicalRoomId, setPhysicalRoomId] = useState(params.get('roomId') ?? '');
  const [arrivalDate, setArrivalDate] = useState(initialArrival);
  const [departureDate, setDepartureDate] = useState(addDaysIso(initialArrival, 2));
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [source, setSource] = useState<BookingSource>('DIRECT_WEBSITE');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [depositAmountVnd, setDepositAmountVnd] = useState(0);
  const [refundableSecurityDepositVnd, setRefundableSecurityDepositVnd] = useState(0);
  const [guestRequests, setGuestRequests] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const quote = useMemo(() => {
    if (!activeRoomType || departureDate <= arrivalDate) return null;
    return calculatePriceQuote({
      roomType: activeRoomType,
      arrivalDate,
      departureDate,
      adults,
      children,
      discountPercent,
    });
  }, [activeRoomType, arrivalDate, departureDate, adults, children, discountPercent]);

  const roomAvailabilityMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!db) return map;
    for (const r of candidateRooms) {
      map.set(
        r.id,
        checkPhysicalRoomAvailability({
          room: r,
          arrivalDate,
          departureDate,
          reservations: db.reservations,
          blocks: db.inventoryBlocks,
          holds: db.holds,
        }).available
      );
    }
    return map;
  }, [db, candidateRooms, arrivalDate, departureDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!guestName.trim()) {
      setErrorMsg('Vui lòng nhập tên khách hàng.');
      return;
    }
    const result = createReservation({
      propertyId,
      roomTypeId: activeRoomTypeId,
      physicalRoomId: physicalRoomId || undefined,
      arrivalDate,
      departureDate,
      adults,
      children,
      source,
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim() || 'guest@demo.local',
      guestPhone: guestPhone.trim() || '+84 000 000 000',
      depositAmountVnd,
      refundableSecurityDepositVnd,
      discountPercent,
      guestRequests,
      status: 'CONFIRMED',
    });
    if (!result.ok) {
      setErrorMsg(result.message);
      pushToast('error', result.message);
      return;
    }
    pushToast('success', result.message);
    navigate(`/${locale}/reservations/${result.id}`);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <PageHeader title={t('nav_new_reservation')} subtitle="Kiểm tra tồn kho phòng theo thời gian thực và tính báo giá tự động." />

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-sm font-semibold">Thông tin lưu trú & Phòng</h2>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">{t('property')}</label>
              <select value={propertyId} onChange={(e) => { setPropertyId(e.target.value); setRoomTypeId(''); setPhysicalRoomId(''); }} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                {permittedProperties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.city})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Ngày nhận phòng</label>
              <input type="date" value={arrivalDate} onChange={(e) => setArrivalDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ngày trả phòng</label>
              <input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums" />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('nav_room_types')}</label>
              <select value={activeRoomTypeId} onChange={(e) => { setRoomTypeId(e.target.value); setPhysicalRoomId(''); }} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                {propRoomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>{rt.name} ({money(rt.basePriceVnd)}/đêm)</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Phòng vật lý (tùy chọn)</label>
              <select value={physicalRoomId} onChange={(e) => setPhysicalRoomId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="">Chưa gán phòng (giữ theo hạng phòng)</option>
                {candidateRooms.map((rm) => {
                  const ok = roomAvailabilityMap.get(rm.id);
                  return (
                    <option key={rm.id} value={rm.id}>
                      Phòng {rm.roomNumber} — {ok ? 'Còn trống' : 'Trùng lịch / Bảo trì'} ({rm.housekeepingStatus})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Người lớn / Trẻ em</label>
              <div className="flex gap-2">
                <input type="number" min={1} max={12} value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums" />
                <input type="number" min={0} max={8} value={children} onChange={(e) => setChildren(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('channel')}</label>
              <select value={source} onChange={(e) => setSource(e.target.value as BookingSource)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                {['DIRECT_WEBSITE', 'WALK_IN', 'PHONE', 'ZALO', 'FACEBOOK', 'NTRIP', 'BOOKING_COM', 'AGODA', 'AIRBNB', 'TRAVELOKA', 'CORPORATE', 'TRAVEL_AGENT'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold">Thông tin khách hàng (Dữ liệu mô phỏng)</h2>
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Họ và tên khách *</label>
                <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="VD: Trần Minh Khoa (Demo)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="guest@example-demo.local" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Số điện thoại</label>
                <input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="+84 000 123 456" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Yêu cầu đặc biệt</label>
                <input value={guestRequests} onChange={(e) => setGuestRequests(e.target.value)} placeholder="Nhận phòng sớm, phòng yên tĩnh..." className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              </div>
            </div>
          </div>
        </div>

        {/* Quote Summary */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Báo giá tự động</h2>
            {quote ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-slate-500">Số đêm</span><span className="tabular-nums font-medium">{quote.nights} đêm</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Tiền phòng</span><span className="tabular-nums">{money(quote.roomSubtotalVnd)}</span></div>
                {quote.extraGuestFeeVnd > 0 && (
                  <div className="flex justify-between"><span className="text-slate-500">Phụ thu khách</span><span className="tabular-nums">{money(quote.extraGuestFeeVnd)}</span></div>
                )}
                {quote.discountVnd > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Giảm giá</span><span className="tabular-nums">-{money(quote.discountVnd)}</span></div>
                )}
                <div className="flex justify-between"><span className="text-slate-500">Phí dịch vụ (5%)</span><span className="tabular-nums">{money(quote.serviceFeeVnd)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Thuế VAT (8%)</span><span className="tabular-nums">{money(quote.taxVnd)}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold">
                  <span>Tổng cộng</span>
                  <span className="tabular-nums text-[#0066FF]">{money(quote.totalAmountVnd)}</span>
                </div>
                <div className="text-[11px] text-slate-500">Cọc đề xuất (30%): {money(quote.requiredDepositVnd)}</div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Vui lòng chọn ngày trả phòng sau ngày nhận phòng.</p>
            )}

            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-medium mb-1">Giảm giá (%)</label>
                <input type="number" min={0} max={50} value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Tiền cọc thanh toán ngay (VND)</label>
                <input type="number" min={0} step={50000} value={depositAmountVnd} onChange={(e) => setDepositAmountVnd(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs font-mono-num" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Cọc đảm bảo hoàn lại (không tính doanh thu)</label>
                <input type="number" min={0} step={100000} value={refundableSecurityDepositVnd} onChange={(e) => setRefundableSecurityDepositVnd(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs font-mono-num" />
              </div>
            </div>

            {physicalRoomId && (
              <div className={`flex items-center gap-1.5 text-xs ${roomAvailabilityMap.get(physicalRoomId) ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                {roomAvailabilityMap.get(physicalRoomId) ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                <span>{roomAvailabilityMap.get(physicalRoomId) ? 'Phòng sẵn sàng để đặt' : 'Phòng đang trùng lịch / bảo trì'}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              Xác nhận đặt phòng
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
