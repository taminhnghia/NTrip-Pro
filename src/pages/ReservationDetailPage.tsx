import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Bike, KeyRound, LogOut, Plus, Printer, Receipt, XCircle } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useAppStore } from '../stores/useAppStore';
import { useMobilityStore } from '../stores/useMobilityStore';

export const ReservationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, locale, money } = useI18n();

  const db = useAppStore((s) => s.db);
  const performCheckIn = useAppStore((s) => s.performCheckIn);
  const performCheckOut = useAppStore((s) => s.performCheckOut);
  const addServiceCharge = useAppStore((s) => s.addServiceCharge);
  const recordPayment = useAppStore((s) => s.recordPayment);
  const cancelReservation = useAppStore((s) => s.cancelReservation);
  const pushToast = useAppStore((s) => s.pushToast);
  const { v14, hydrate } = useMobilityStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const res = db?.reservations.find((r) => r.id === id);
  const prop = db?.properties.find((p) => p.id === res?.propertyId);
  const rt = db?.roomTypes.find((r) => r.id === res?.roomTypeId);
  const room = db?.physicalRooms.find((r) => r.id === res?.physicalRoomId);
  const linkedRentals = (v14?.rentals ?? []).filter((r) => r.reservationId === id);
  const activeRentals = linkedRentals.filter((r) => ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED'].includes(r.status));

  const [serviceId, setServiceId] = useState(db?.services[0]?.id ?? '');
  const [serviceQty, setServiceQty] = useState(1);
  const [payAmount, setPayAmount] = useState(res?.outstandingBalanceVnd ?? 0);
  const [payMethod, setPayMethod] = useState<'BANK_TRANSFER' | 'CASH' | 'CREDIT_CARD'>('BANK_TRANSFER');

  if (!res || !db) {
    return (
      <EmptyState
        title="Không tìm thấy đặt phòng"
        action={
          <button type="button" onClick={() => navigate(`/${locale}/reservations`)} className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">
            Quay lại danh sách
          </button>
        }
      />
    );
  }

  const handleCheckIn = () => {
    const out = performCheckIn(res.id);
    pushToast(out.ok ? 'success' : 'error', out.message);
  };

  const handleCheckOut = () => {
    const out = performCheckOut(res.id);
    pushToast(out.ok ? 'success' : 'error', out.message);
  };

  const handleCancel = () => {
    const out = cancelReservation(res.id, 'Hủy bởi nhân viên (Demo)');
    pushToast(out.ok ? 'success' : 'error', out.message);
  };

  const handleAddService = () => {
    if (!serviceId) return;
    const out = addServiceCharge(res.id, serviceId, serviceQty);
    pushToast(out.ok ? 'success' : 'error', out.message);
    if (out.ok) {
      const updatedRes = useAppStore.getState().db?.reservations.find((r) => r.id === res.id);
      if (updatedRes) setPayAmount(updatedRes.outstandingBalanceVnd);
    }
  };

  const handlePay = () => {
    const amt = payAmount > 0 ? payAmount : res.outstandingBalanceVnd;
    const out = recordPayment(res.id, { amountVnd: amt, method: payMethod, type: 'PAYMENT', note: 'Thanh toán folio (Demo)' });
    pushToast(out.ok ? 'success' : 'error', out.message);
    if (out.ok) setPayAmount(0);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 no-print">
        <button type="button" onClick={() => navigate(`/${locale}/reservations`)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#0066FF]">
          <ArrowLeft className="w-3.5 h-3.5" /> {t('nav_reservations')}
        </button>
      </div>

      <PageHeader
        title={`${res.reservationNumber} — ${res.guestName}`}
        subtitle={`${prop?.name ?? ''} · ${rt?.name ?? ''} · Phòng ${room?.roomNumber ?? 'Chưa gán'} (${room?.housekeepingStatus ?? '—'})`}
        actions={
          <div className="flex items-center gap-2 flex-wrap no-print">
            <StatusBadge status={res.status} />
            <StatusBadge status={res.paymentStatus} />
            {(res.status === 'CONFIRMED' || res.status === 'PENDING') && (
              <button type="button" onClick={handleCheckIn} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:opacity-90">
                <KeyRound className="w-3.5 h-3.5" /> Check-in
              </button>
            )}
            {res.status === 'CHECKED_IN' && (
              <>
                <button type="button" onClick={() => navigate(`/${locale}/app/vehicle-rentals?reservationId=${res.id}`)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#0066FF]">
                  <Bike className="w-3.5 h-3.5 text-[#0066FF]" /> Rent Vehicle
                </button>
                <button type="button" onClick={() => navigate(`/${locale}/app/guest-folios?reservationId=${res.id}`)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#0066FF]">
                  <Receipt className="w-3.5 h-3.5 text-[#0066FF]" /> Unified Folio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeRentals.length > 0) {
                      pushToast('error', `Checkout warning: ${activeRentals.length} active vehicle rental(s) not yet returned.`);
                      return;
                    }
                    handleCheckOut();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10233F] text-white text-xs font-semibold hover:opacity-90"
                >
                  <LogOut className="w-3.5 h-3.5" /> Check-out
                </button>
              </>
            )}
            {res.status !== 'CANCELLED' && res.status !== 'CHECKED_OUT' && (
              <button type="button" onClick={handleCancel} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-600 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30">
                <XCircle className="w-3.5 h-3.5" /> {t('cancel')}
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
              <Printer className="w-3.5 h-3.5" /> {t('print')}
            </button>
          </div>
        }
      />

      {activeRentals.length > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>This guest has {activeRentals.length} unreturned vehicle rental(s). Return or settle separately before check-out.</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Folio & Services */}
        <div className="lg:col-span-7 space-y-4">
          {linkedRentals.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Bike className="w-4 h-4 text-[#0066FF]" /> Linked Vehicle Rentals ({linkedRentals.length})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {linkedRentals.map((rent) => (
                  <div key={rent.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono font-medium">{rent.rentalNumber}</span>
                    <span className="text-slate-500">{rent.pickupAt.slice(0, 10)} → {rent.returnAt.slice(0, 10)}</span>
                    <span className="font-semibold text-[#0066FF]">{rent.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Chi tiết lưu trú & Guest Folio</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pb-3 border-b border-slate-100 dark:border-slate-800">
              <div><div className="text-slate-500">Nhận phòng</div><div className="font-semibold tabular-nums">{res.arrivalDate}</div></div>
              <div><div className="text-slate-500">Trả phòng</div><div className="font-semibold tabular-nums">{res.departureDate}</div></div>
              <div><div className="text-slate-500">Số đêm</div><div className="font-semibold tabular-nums">{res.nights} đêm</div></div>
              <div><div className="text-slate-500">Kênh bán</div><div className="font-semibold">{res.source}</div></div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Tiền phòng ({res.nights} đêm)</span><span className="tabular-nums">{money(res.roomSubtotalVnd)}</span></div>
              {res.discountVnd > 0 && <div className="flex justify-between text-emerald-700"><span>Giảm giá</span><span className="tabular-nums">-{money(res.discountVnd)}</span></div>}
              <div className="flex justify-between"><span>Phí dịch vụ & Thuế</span><span className="tabular-nums">{money(res.serviceFeeVnd + res.taxVnd)}</span></div>
              {res.serviceLines.map((sl) => (
                <div key={sl.id} className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{sl.name} × {sl.quantity}</span>
                  <span className="tabular-nums">{money(sl.totalVnd)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold">
                <span>Tổng cộng</span>
                <span className="tabular-nums">{money(res.totalAmountVnd)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Đã thanh toán</span><span className="tabular-nums font-medium">{money(res.receivedAmountVnd)}</span></div>
              <div className="flex justify-between text-orange-600 dark:text-orange-400 font-semibold"><span>Còn phải thu</span><span className="tabular-nums">{money(res.outstandingBalanceVnd)}</span></div>
              {res.refundableSecurityDepositVnd > 0 && (
                <div className="flex justify-between text-slate-500 pt-1"><span>Cọc đảm bảo hoàn lại (tách riêng doanh thu)</span><span className="tabular-nums">{money(res.refundableSecurityDepositVnd)}</span></div>
              )}
            </div>
          </div>

          {/* Add Minibar / Coffee / Service */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 no-print">
            <h2 className="text-sm font-semibold">Thêm dịch vụ / Minibar / ROAR Coffee</h2>
            <div className="flex flex-wrap gap-2">
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                {db.services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {money(s.sellingPriceVnd)}</option>
                ))}
              </select>
              <input type="number" min={1} max={20} value={serviceQty} onChange={(e) => setServiceQty(Number(e.target.value))} className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs tabular-nums" />
              <button type="button" onClick={handleAddService} className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#00B8A9] text-white text-xs font-semibold hover:opacity-90">
                <Plus className="w-3.5 h-3.5" /> Thêm vào folio
              </button>
            </div>
          </div>
        </div>

        {/* Payment & Timeline */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 no-print">
            <h2 className="text-sm font-semibold">Ghi nhận thanh toán (Mô phỏng)</h2>
            <div className="flex gap-2">
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                placeholder="Số tiền VND"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs font-mono-num"
              />
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs">
                <option value="BANK_TRANSFER">Chuyển khoản</option>
                <option value="CASH">Tiền mặt</option>
                <option value="CREDIT_CARD">Thẻ</option>
              </select>
            </div>
            <button type="button" onClick={handlePay} className="w-full py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700">
              Thu tiền ({money(payAmount > 0 ? payAmount : res.outstandingBalanceVnd)})
            </button>
            {res.payments.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                {res.payments.map((p) => (
                  <div key={p.id} className="flex justify-between">
                    <span className="text-slate-500">{p.type} · {p.method}</span>
                    <span className="tabular-nums font-medium">{money(p.amountVnd)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Lịch sử sự kiện</h2>
            <div className="space-y-2.5 text-xs">
              {res.timeline.map((ev) => (
                <div key={ev.id} className="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                  <div className="font-medium">{ev.description}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums">{ev.actorName} · {ev.timestamp.slice(0, 16).replace('T', ' ')}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
