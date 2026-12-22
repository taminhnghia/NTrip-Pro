import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  HelpCircle,
  RefreshCcw,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { DEMO_CUSTOMER_ACCOUNTS } from '../../data/seeds/release04Seed';
import { useI18n } from '../../hooks/useI18n';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { V3TransactionOrder } from '../../types/release03';

export default function UniversalCartPage() {
  const { t, locale, currency, money } = useI18n();
  const {
    ms,
    hydrate,
    removeFromUniversalCart,
    addToUniversalCart,
    checkoutUniversalCartV3,
    confirmHeldOrderV3,
    recordPaymentV4,
    cancelOrderLineV4,
    submitRefundRequestV4,
  } = useMultiServiceStore();

  const activeAcct = useMemo(() => {
    const id = ms?.release04?.activeDemoAccountId;
    return DEMO_CUSTOMER_ACCOUNTS.find((a) => a.id === id) ?? DEMO_CUSTOMER_ACCOUNTS[1];
  }, [ms]);

  const [customerName, setCustomerName] = useState('Nguyễn Minh An');
  const [customerPhone, setCustomerPhone] = useState('0901234567');
  const [customerGroup, setCustomerGroup] = useState<V3TransactionOrder['customerGroup']>('STANDARD');
  const [voucherCode, setVoucherCode] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [payLater, setPayLater] = useState(false);
  const [receipt, setReceipt] = useState<V3TransactionOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    setCustomerName(activeAcct.name);
    setCustomerPhone(activeAcct.phone);
    setCustomerGroup(activeAcct.group);
  }, [activeAcct.id]);

  const items = ms?.cartItems ?? [];

  const groupedByVenue = useMemo(() => {
    const map = new Map<string, { venueName: string; items: typeof items; subtotal: number }>();
    for (const item of items) {
      const prev = map.get(item.venueId) ?? { venueName: item.venueName, items: [], subtotal: 0 };
      prev.items.push(item);
      prev.subtotal += Math.round(item.unitPriceVnd * item.quantity);
      map.set(item.venueId, prev);
    }
    return Array.from(map.entries()).map(([venueId, val]) => ({ venueId, ...val }));
  }, [items]);

  const grandTotal = groupedByVenue.reduce((s, g) => s + g.subtotal, 0);
  const liveReceipt = useMemo(
    () => (receipt && ms?.release03 ? ms.release03.v3Orders.find((o) => o.id === receipt.id) ?? receipt : receipt),
    [receipt, ms]
  );

  const handleCheckout = async (mode: 'QUOTE' | 'HOLD' | 'CONFIRM') => {
    setErrorMsg('');
    setActionMsg('');
    const res = await checkoutUniversalCartV3({
      customerName,
      customerPhone,
      customerGroup,
      voucherCode: voucherCode.trim() || undefined,
      referralCode: referralCode.trim() || undefined,
      isGuestCheckout: activeAcct.id === 'cust-guest',
      mode,
      collectAdvanceNow: mode === 'CONFIRM' && !payLater,
      collectSecurityDepositNow: mode === 'CONFIRM' && !payLater,
    });
    if (res.ok && res.order) {
      setReceipt(res.order);
      setActionMsg(
        res.idempotentReplay
          ? `${res.order.orderNumber} (${res.order.status})`
          : `${mode}: ${res.order.orderNumber} (${res.order.status}).`
      );
    } else {
      setErrorMsg(res.error ?? 'Checkout rejected.');
    }
  };

  const addSampleMultiVenue = async () => {
    if (!ms) return;
    const lotus = ms.venues.find((v) => v.id === 'msv-lotus');
    const hotel = ms.venues.find((v) => v.id === 'msv-hotel');
    if (lotus) {
      await addToUniversalCart({
        venueId: lotus.id,
        venueName: lotus.name,
        businessUnitId: 'bu-facial',
        kind: 'SCHEDULED_SERVICE',
        refId: 'srv-facial',
        title: 'Hydro Glow Facial Treatment',
        quantity: 1,
        unitPriceVnd: 650000,
      });
    }
    if (hotel) {
      await addToUniversalCart({
        venueId: hotel.id,
        venueName: hotel.name,
        businessUnitId: 'bu-dining',
        kind: 'RESTAURANT_TABLE' as never,
        refId: 'srv-set-menu',
        title: 'Coastal Tasting Set Menu',
        quantity: 1,
        unitPriceVnd: 2800000,
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 h-14 flex items-center px-4">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-2">
          <Link to={`/${locale}/super-app`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066FF]">
            <ArrowLeft className="w-4 h-4" />
            <span>{t('nav_super_app')}</span>
          </Link>
          <span className="text-xs font-medium text-slate-500">
            {t('r4_no_charge_badge')} • {t('r3_demo_fx_note', { currency })}
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-[#0066FF]" />
            {t('nav_universal_cart')} ({items.length})
          </h1>
          <div className="text-xs text-slate-500">
            {t('r4_customer_checkout_note')}
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* Customer Booking Receipt — strictly customer-safe actions only */}
        {liveReceipt && (
          <section className="rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-base font-mono-num">
                  {liveReceipt.orderNumber} — {liveReceipt.status}
                </div>
                <div className="text-xs text-slate-500">
                  {liveReceipt.paymentStatus ?? 'UNPAID'} • {t('r3_grand_total')}: {money(liveReceipt.grandNetTotalVnd)} • Paid: {money(liveReceipt.grandCashCollectedVnd)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {liveReceipt.status === 'HELD' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await confirmHeldOrderV3(liveReceipt.id, customerName);
                      setActionMsg(r.ok ? 'Booking hold confirmed (DEMO).' : r.error ?? 'Failed');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {t('r3_confirm_v3')}
                  </button>
                )}
                <Link
                  to={`/${locale}/super-app`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {t('r4_my_bookings')}
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {liveReceipt.supplierOrders.map((so) => (
                <div key={so.id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span>{so.venueName}</span>
                    <span className="font-mono-num text-[#0066FF]">{so.status}</span>
                  </div>
                  <div className="text-slate-500 font-mono-num">
                    {so.orderNumber} • {money(so.netTotalVnd)}
                  </div>
                  {so.lines.map((line) => {
                    const balanceDue = Math.max(0, line.quote.netTotalVnd - line.paidAmountVnd);
                    const refundable = Math.max(0, line.paidAmountVnd - line.refundedAmountVnd);
                    return (
                      <div key={line.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold">{line.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {line.status} • Paid {money(line.paidAmountVnd)} / Due {money(balanceDue)}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {balanceDue > 0 && (line.status === 'CONFIRMED' || line.status === 'FULFILLED') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await recordPaymentV4({
                                  orderId: liveReceipt.id,
                                  lineId: line.id,
                                  amountVnd: balanceDue,
                                  actorName: customerName,
                                  actorRole: 'CUSTOMER',
                                });
                                setActionMsg(r.ok ? `Simulated payment recorded for "${line.title}" (DEMO).` : r.error ?? 'Error');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0066FF] text-white text-[11px] font-semibold"
                            >
                              <CreditCard className="w-3 h-3" />
                              {t('r4_simulate_payment')}
                            </button>
                          )}
                          {refundable > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await submitRefundRequestV4({
                                  orderId: liveReceipt.id,
                                  lineId: line.id,
                                  customerName,
                                  requestedAmountVnd: refundable,
                                  requestedSecurityDepositVnd: Math.max(0, line.securityDepositHeldVnd - line.securityDepositRefundedVnd),
                                  reason: 'Customer requested refund via receipt',
                                });
                                setActionMsg(r.ok ? 'Refund request submitted for Manager/Finance review.' : r.error ?? 'Error');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
                            >
                              <RefreshCcw className="w-3 h-3" />
                              {t('r4_request_refund')}
                            </button>
                          )}
                          {refundable === 0 && (line.status === 'CONFIRMED' || line.status === 'HELD' || line.status === 'QUOTED') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await cancelOrderLineV4(liveReceipt.id, line.id, 'Customer cancelled unpaid line', customerName);
                                setActionMsg(r.ok ? `Cancelled "${line.title}".` : r.error ?? 'Error');
                              }}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 text-[11px] font-semibold"
                            >
                              {t('r4_request_cancel')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
              {t('r4_operator_sep_note')}
            </div>
          </section>
        )}

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
            <div className="text-sm text-slate-500">{t('r3_empty_cart')}</div>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to={`/${locale}/storefront-360`} className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">
                {t('r3_browse_storefront')}
              </Link>
              <button
                type="button"
                onClick={() => void addSampleMultiVenue()}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
              >
                {t('r3_load_sample')}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              {groupedByVenue.length > 1 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Each venue is confirmed independently. One venue failing will not alter another venue&apos;s order.</span>
                </div>
              )}

              {groupedByVenue.map((group) => (
                <section key={group.venueId} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="font-bold text-sm">{group.venueName}</span>
                    <span className="text-xs font-mono-num font-semibold text-[#0066FF]">{money(group.subtotal)}</span>
                  </div>
                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                        <div>
                          <div className="font-semibold">{item.title}</div>
                          <div className="text-slate-500">
                            {item.kind} • Qty {item.quantity}
                            {item.notes ? ` • ${item.notes}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono-num font-bold">{money(item.unitPriceVnd * item.quantity)}</span>
                          <button
                            type="button"
                            onClick={() => void removeFromUniversalCart(item.id)}
                            aria-label={`Remove ${item.title}`}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="lg:col-span-4">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="font-bold text-sm">{t('r3_checkout_title')}</h2>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('r3_name_placeholder')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={t('r3_phone_placeholder')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <select
                  value={customerGroup}
                  onChange={(e) => setCustomerGroup(e.target.value as V3TransactionOrder['customerGroup'])}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="STANDARD">Standard (0%)</option>
                  <option value="MEMBER_SILVER">Silver Member (3%)</option>
                  <option value="MEMBER_GOLD">Gold Member (7%)</option>
                  <option value="CORPORATE">Corporate (10%)</option>
                  <option value="VIP">VIP (12%)</option>
                </select>
                <input
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder={t('r3_voucher_placeholder')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder={t('r3_referral_placeholder')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={payLater} onChange={(e) => setPayLater(e.target.checked)} />
                  <span>Confirm booking first, pay later (simulated)</span>
                </label>
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between font-bold font-mono-num text-sm">
                  <span>{t('r3_grand_total')}</span>
                  <span>{money(grandTotal)}</span>
                </div>
                {errorMsg && <div className="text-xs text-red-600">{errorMsg}</div>}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckout('CONFIRM')}
                    className="w-full py-2.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
                  >
                    {t('r3_confirm_v3')}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCheckout('HOLD')}
                      className="py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      {t('r3_hold_v3')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckout('QUOTE')}
                      className="py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      {t('r3_quote_v3')}
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
