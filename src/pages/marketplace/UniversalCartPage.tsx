import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ShoppingCart, Trash2, AlertTriangle, ArrowLeft } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { UniversalCheckoutOrder } from '../../types/release02';

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ₫`;
}

export default function UniversalCartPage() {
  const { locale } = useI18n();
  const { ms, hydrate, removeFromUniversalCart, checkoutUniversalCart, addToUniversalCart } = useMultiServiceStore();

  const [customerName, setCustomerName] = useState('Nguyễn Minh An');
  const [customerPhone, setCustomerPhone] = useState('0901234567');
  const [receipt, setReceipt] = useState<UniversalCheckoutOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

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

  const handleCheckout = async () => {
    setErrorMsg('');
    const res = await checkoutUniversalCart(customerName, customerPhone);
    if (res.ok && res.order) {
      setReceipt(res.order);
    } else {
      setErrorMsg(res.error ?? 'Unable to complete checkout.');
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
        kind: 'SCHEDULED_SERVICE',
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
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
          <Link to={`/${locale}/storefront-360`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066FF]">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Storefront 360</span>
          </Link>
          <span className="text-xs font-mono-num text-slate-500">Universal Multi-Venue Cart (DEMO)</span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <ShoppingCart className="w-6 h-6 text-[#0066FF]" />
          Universal Customer Cart ({items.length})
        </h1>

        {receipt && (
          <section className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold">
              <CheckCircle2 className="w-5 h-5" />
              <span>Checkout Complete (Simulated DEMO): {receipt.childOrders.length} independent venue order(s)</span>
            </div>
            <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
              Honesty disclosure: <code>atomicAcrossVenues = false</code>. Each venue receives an independent child order.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {receipt.childOrders.map((co) => (
                <div key={co.id} className="rounded-lg bg-white dark:bg-slate-900 p-3 text-xs border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="font-bold font-mono-num">{co.orderNumber} — {co.status}</div>
                  <div className="text-slate-500">{co.venueName}</div>
                  <div className="font-mono-num font-semibold">Subtotal: {formatVnd(co.subtotalVnd)} • Est. Deposit: {formatVnd(co.depositRequiredVnd)}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
            <div className="text-sm text-slate-500">Your universal cart is empty.</div>
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to={`/${locale}/storefront-360`}
                className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
              >
                Browse Storefront 360
              </Link>
              <button
                type="button"
                onClick={() => void addSampleMultiVenue()}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
              >
                Load Multi-Venue Sample (Spa + Hotel)
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              {groupedByVenue.length > 1 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Your cart spans {groupedByVenue.length} venues. Checkout creates separate child orders per venue rather than claiming an atomic cross-supplier guarantee.
                  </span>
                </div>
              )}

              {groupedByVenue.map((group) => (
                <section key={group.venueId} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="font-bold text-sm">{group.venueName}</span>
                    <span className="text-xs font-mono-num font-semibold text-[#0066FF]">{formatVnd(group.subtotal)}</span>
                  </div>
                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                        <div>
                          <div className="font-semibold">{item.title}</div>
                          <div className="text-slate-500">{item.kind} • Qty {item.quantity}</div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono-num font-bold">{formatVnd(item.unitPriceVnd * item.quantity)}</span>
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
                <h2 className="font-bold text-sm">Simulated Checkout</h2>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone number"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                />
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between font-bold font-mono-num text-sm">
                  <span>Grand Total</span>
                  <span>{formatVnd(grandTotal)}</span>
                </div>
                {errorMsg && <div className="text-xs text-red-600">{errorMsg}</div>}
                <button
                  type="button"
                  onClick={() => void handleCheckout()}
                  className="w-full py-2.5 rounded-lg bg-[#0066FF] text-white text-sm font-semibold hover:bg-[#0052CC]"
                >
                  Confirm Child Orders (DEMO)
                </button>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
