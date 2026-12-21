import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Heart, MessageSquare, QrCode, ShoppingBag, Ticket, Users } from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type AccountTab = 'orders' | 'quotes' | 'wishlist' | 'messages' | 'vouchers';

export function CustomerAccountPage() {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { activeCustomerId, acceptQuotationAndConvert, sendMessage } = useMarketplaceStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get('tab') as AccountTab) || 'orders';
  const [msgText, setMsgText] = useState('');

  const mkt = db?.marketplace;
  if (!mkt) return null;

  const customer = mkt.customers.find((c) => c.id === activeCustomerId) ?? mkt.customers[0];
  const myOrders = mkt.orders.filter((o) => o.customerId === customer.id).slice(0, 25);
  const myWishlist = mkt.listings.filter((l) => customer.wishlistIds.includes(l.id));
  const myRfqs = mkt.rfqs.filter((r) => r.customerId === customer.id || r.id === 'rfq-group-80');
  const myConvs = mkt.conversations.filter((c) => c.customerId === customer.id);

  const tabs: { id: AccountTab; label: string; icon: typeof ShoppingBag }[] = [
    { id: 'orders', label: 'Đơn hàng & Vé QR', icon: ShoppingBag },
    { id: 'quotes', label: 'Báo giá đoàn (RFQ)', icon: Users },
    { id: 'wishlist', label: 'Yêu thích', icon: Heart },
    { id: 'messages', label: 'Tin nhắn', icon: MessageSquare },
    { id: 'vouchers', label: 'Voucher & Hạng', icon: Ticket },
  ];

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">Tài khoản du khách · Hạng {customer.tier} · {customer.loyaltyPoints} điểm</div>
            <h1 className="text-3xl font-bold tracking-tight mt-1">{customer.fullName}</h1>
          </div>
          <Link to={`/${locale}/request-quote`} className="text-sm font-semibold text-[#0066FF] hover:underline">
            + Tạo yêu cầu báo giá đoàn
          </Link>
        </div>

        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-100 dark:border-slate-800">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSearchParams({ tab: item.id })}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" /> {item.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {tab === 'orders' && (
            <div className="space-y-4">
              {myOrders.length === 0 ? (
                <p className="text-sm text-slate-500">Bạn chưa có đơn hàng nào.</p>
              ) : (
                myOrders.map((ord) => (
                  <div key={ord.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="font-mono font-bold text-sm">{ord.orderNumber}</span>
                        <span className="text-xs text-slate-500 ml-2">{ord.bookingSource} · {ord.createdAt.slice(0, 10)}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="font-semibold text-[#0066FF]">{ord.status}</span>
                        <span className="font-bold text-sm tabular-nums">{formatCurrency(ord.totalVnd, currency)}</span>
                      </div>
                    </div>
                    {ord.subOrders.map((sub) => (
                      <div key={sub.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <div>
                          <div className="font-medium">{sub.items[0]?.title}</div>
                          <div className="text-xs text-slate-500">{sub.partnerName} · {sub.subOrderNumber} · Trạng thái: {sub.fulfillmentStatus}</div>
                        </div>
                        {sub.items.some((i) => i.ticketCodeDemo) && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono">
                            <QrCode className="w-3.5 h-3.5" /> {sub.items.find((i) => i.ticketCodeDemo)?.ticketCodeDemo} (Demo)
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'quotes' && (
            <div className="space-y-6">
              {myRfqs.map((rfq) => {
                const quotes = mkt.quotations.filter((q) => q.rfqId === rfq.id);
                return (
                  <div key={rfq.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-base">{rfq.title}</div>
                        <div className="text-xs text-slate-500">{rfq.rfqNumber} · {rfq.groupSize} khách · {rfq.startDate} → {rfq.endDate}</div>
                      </div>
                      <span className="text-xs font-semibold text-[#0066FF]">{rfq.status}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {quotes.map((q) => (
                        <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                          <div className="font-semibold text-sm">{q.partnerName}</div>
                          <div className="text-lg font-bold text-[#0066FF] tabular-nums">{formatCurrency(q.subtotalVnd, currency)}</div>
                          <div className="text-xs text-slate-500">Hiệu lực đến: {q.validUntil} · Cọc: {formatCurrency(q.depositRequiredVnd, currency)}</div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{q.notes}</p>
                          {q.status === 'SENT' ? (
                            <button
                              type="button"
                              onClick={() => {
                                const res = acceptQuotationAndConvert(q.id);
                                pushToast(res.ok ? 'success' : 'error', res.message);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline pt-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Chấp nhận & Tạo đơn
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Trạng thái: {q.status}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'wishlist' && (
            myWishlist.length === 0 ? (
              <p className="text-sm text-slate-500">Danh sách yêu thích đang trống.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {myWishlist.map((l) => <ListingCard key={l.id} listing={l} />)}
              </div>
            )
          )}

          {tab === 'messages' && (
            <div className="space-y-4 max-w-3xl">
              {myConvs.map((conv) => (
                <div key={conv.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="font-semibold text-sm">{conv.partnerName} · {conv.subject}</div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {conv.messages.map((m) => (
                      <div key={m.id} className={`p-3 rounded-lg text-xs ${m.senderRole === 'CUSTOMER' ? 'bg-blue-50 dark:bg-blue-950/40 ml-8' : 'bg-slate-100 dark:bg-slate-800 mr-8'}`}>
                        <div className="font-semibold mb-0.5">{m.senderName}</div>
                        <div>{m.body}</div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const res = sendMessage(conv.id, 'CUSTOMER', customer.fullName, msgText);
                      if (res.ok) setMsgText('');
                    }}
                    className="flex gap-2"
                  >
                    <input value={msgText} onChange={(e) => setMsgText(e.target.value)} placeholder="Nhập tin nhắn..." className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                    <button type="submit" className="h-9 px-4 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">Gửi</button>
                  </form>
                </div>
              ))}
            </div>
          )}

          {tab === 'vouchers' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mkt.vouchers.map((v) => (
                <div key={v.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-mono font-bold text-[#0066FF]">{v.code}</div>
                    <div className="text-sm font-medium mt-1">{v.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">Đơn tối thiểu {formatCurrency(v.minSpendVnd, currency)} · HSD: {v.expiresAt}</div>
                  </div>
                  <Link to={`/${locale}/cart`} className="text-xs font-semibold text-[#0066FF] hover:underline whitespace-nowrap">
                    Dùng ngay
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </MarketplaceLayout>
  );
}
