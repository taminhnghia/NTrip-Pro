import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { calculateCartTotals } from '../../services/marketplaceInventoryService';
import { evaluateVoucherForCart } from '../../services/voucherPricingService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

export function CartCheckoutPage() {
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const { db, currency, pushToast } = useAppStore();
  const { removeFromCart, applyVoucher, checkoutCart } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const [voucherInput, setVoucherInput] = useState(mkt?.cart.voucherCode ?? '');
  const [name, setName] = useState('Trần Minh Khôi');
  const [email, setEmail] = useState('khoi.traveller@demo.ntrippro.vn');
  const [phone, setPhone] = useState('0909123456');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cartSignature = `${mkt?.cart.items.map((i) => `${i.id}:${i.quantity}:${i.subtotalVnd}`).join('|') ?? ''}:${mkt?.cart.voucherCode ?? ''}`;
  const [idempotencyKey, setIdempotencyKey] = useState(() => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    setIdempotencyKey(`chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  }, [cartSignature]);

  if (!mkt) return null;
  const items = mkt.cart.items;
  const voucher = mkt.cart.voucherCode ? mkt.vouchers.find((v) => v.code === mkt.cart.voucherCode && v.active) : undefined;
  const voucherEval = evaluateVoucherForCart(items, voucher);
  const voucherInvalid = Boolean(mkt.cart.voucherCode && !voucherEval.valid);
  const totals = calculateCartTotals(items, voucherEval.discountVnd);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const res = checkoutCart({
      name,
      email,
      phone,
      specialRequests: notes,
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
      idempotencyKey,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
    if (res.ok) {
      setIdempotencyKey(`chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      navigate(`/${locale}/account?tab=orders`);
    }
    setSubmitting(false);
  };

  return (
    <MarketplaceLayout>
      <div className="max-w-6xl mx-auto px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight mb-6">{t('mkt_cart')} & Thanh toán (Demo)</h1>

        {items.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">Giỏ hàng của bạn đang trống.</p>
            <Link to={`/${locale}`} className="mt-4 inline-block text-sm font-semibold text-[#0066FF] hover:underline">
              Khám phá dịch vụ ngay
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {items.map((item) => {
                const partner = mkt.partners.find((p) => p.id === item.partnerId);
                return (
                  <div key={item.id} className="flex gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <img src={item.imageUrl} alt={item.title} referrerPolicy="no-referrer" className="w-24 h-24 rounded-lg object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm line-clamp-2">{item.title}</div>
                        <button type="button" onClick={() => removeFromCart(item.id)} className="text-slate-400 hover:text-rose-600 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {partner?.name} · {item.startDate} → {item.endDate} · SL: {item.quantity}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-bold text-sm tabular-nums text-[#10233F] dark:text-white">{formatCurrency(item.subtotalVnd, currency)}</span>
                        {item.depositVnd > 0 && <span className="text-amber-700 dark:text-amber-400 tabular-nums">Cọc hoàn lại: {formatCurrency(item.depositVnd, currency)}</span>}
                        {item.deliveryFeeVnd > 0 && <span className="text-slate-500 tabular-nums">Giao nhận: {formatCurrency(item.deliveryFeeVnd, currency)}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Voucher Input */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex gap-2">
                <input
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  placeholder="Nhập mã ưu đãi (vd: NTRIP10, WELCOME150, RIDE50)"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = applyVoucher(voucherInput);
                    pushToast(res.ok ? 'success' : 'error', res.message);
                  }}
                  className="h-10 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Áp dụng
                </button>
              </div>
            </div>

            <form onSubmit={handleCheckout} className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 h-fit">
              <h2 className="text-lg font-bold">Thông tin đặt dịch vụ</h2>
              <div className="space-y-3">
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Họ và tên" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Số điện thoại" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ghi chú cho đối tác (giờ nhận phòng, yêu cầu đặc biệt...)" className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Tạm tính</span><span className="tabular-nums">{formatCurrency(totals.subtotalVnd, currency)}</span></div>
                {voucherInvalid && (
                  <div className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-lg">
                    Mã {mkt.cart.voucherCode} tạm không áp dụng (cần tối thiểu {formatCurrency(voucherEval.minSpendVnd, currency)}).
                  </div>
                )}
                {totals.discountVnd > 0 && <div className="flex justify-between text-emerald-600"><span>Voucher ({mkt.cart.voucherCode})</span><span className="tabular-nums">-{formatCurrency(totals.discountVnd, currency)}</span></div>}
                {totals.deliveryFeeVnd > 0 && <div className="flex justify-between"><span className="text-slate-500">Phí giao nhận</span><span className="tabular-nums">{formatCurrency(totals.deliveryFeeVnd, currency)}</span></div>}
                {totals.depositVnd > 0 && <div className="flex justify-between text-amber-700 dark:text-amber-400"><span>Tiền cọc hoàn lại</span><span className="tabular-nums">{formatCurrency(totals.depositVnd, currency)}</span></div>}
                <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Tổng thanh toán</span>
                  <span className="tabular-nums text-[#0066FF]">{formatCurrency(totals.totalVnd, currency)}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">{t('mkt_checkout_demo_note')}</p>
              <button type="submit" disabled={submitting} className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-60 text-white text-sm font-semibold">
                {submitting ? 'Đang xử lý...' : 'Xác nhận đặt & Thanh toán Demo'}
              </button>
            </form>
          </div>
        )}
      </div>
    </MarketplaceLayout>
  );
}
