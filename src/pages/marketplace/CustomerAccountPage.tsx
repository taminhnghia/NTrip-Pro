import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Heart, MessageSquare, QrCode, Repeat, ShoppingBag, Sparkles, Ticket, Users, Wallet } from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type AccountTab = 'orders' | 'reorder' | 'loyalty' | 'quotes' | 'wishlist' | 'messages' | 'vouchers';

export function CustomerAccountPage() {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const {
    activeCustomerId,
    acceptQuotationAndConvert,
    sendMessage,
    quickReorderPreference,
    toggleRecurringBooking,
    issueLoyaltyForOrder,
  } = useMarketplaceStore();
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
  const myPrefs = mkt.v13?.savedPreferences.filter((p) => p.customerId === customer.id) ?? [];
  const myRecurring = mkt.v13?.recurringBookings.filter((r) => r.customerId === customer.id) ?? [];
  const myLoyalty = mkt.v13?.loyaltyAccounts.filter((a) => a.customerId === customer.id) ?? [];
  const myPackages = mkt.v13?.packageBalances.filter((p) => p.customerId === customer.id) ?? [];

  const tabs: { id: AccountTab; label: string; icon: typeof ShoppingBag }[] = [
    { id: 'orders', label: 'Đơn hàng & Vé QR', icon: ShoppingBag },
    { id: 'reorder', label: 'Đặt lại 1 chạm', icon: Repeat },
    { id: 'loyalty', label: 'Ví điểm & Gói', icon: Wallet },
    { id: 'quotes', label: 'Báo giá đoàn (RFQ)', icon: Users },
    { id: 'wishlist', label: 'Yêu thích', icon: Heart },
    { id: 'messages', label: 'Tin nhắn', icon: MessageSquare },
    { id: 'vouchers', label: 'Voucher', icon: Ticket },
  ];

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">Tài khoản du khách · Hạng {customer.tier} · {customer.loyaltyPoints} điểm</div>
            <h1 className="text-3xl font-bold tracking-tight mt-1">{customer.fullName}</h1>
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <Link to={`/${locale}/build-your-trip`} className="text-slate-700 dark:text-slate-200 hover:underline">
              Hành trình của tôi
            </Link>
            <Link to={`/${locale}/request-quote`} className="text-[#0066FF] hover:underline">
              + Tạo báo giá đoàn
            </Link>
          </div>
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
                        <button
                          type="button"
                          onClick={() => {
                            const res = issueLoyaltyForOrder(ord.id);
                            pushToast(res.ok ? 'success' : 'info', res.message);
                          }}
                          className="text-emerald-700 font-semibold hover:underline"
                        >
                          + Tích điểm
                        </button>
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

          {tab === 'reorder' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h2 className="text-base font-bold">Sở thích đã lưu (Quick Reorder)</h2>
                {myPrefs.map((pref) => (
                  <div key={pref.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-sm">{pref.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {pref.selectedOptions.map((o) => o.labels.join(', ')).join(' · ') || pref.notes || pref.category}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = quickReorderPreference(pref.id);
                        pushToast(res.ok ? 'success' : 'error', res.message);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Đặt lại 1 chạm
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-bold">Lịch đặt định kỳ (Recurring)</h2>
                {myRecurring.map((rule) => (
                  <div key={rule.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-sm">{rule.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rule.pattern} · {rule.preferredTime} · Kế tiếp: {rule.nextOccurrenceDate} · {rule.mode === 'REMINDER_ONLY' ? 'Chỉ nhắc lịch' : 'Cần xác nhận'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = toggleRecurringBooking(rule.id, !rule.active);
                        pushToast('info', res.message);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        rule.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {rule.active ? 'Đang bật' : 'Tạm dừng'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'loyalty' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myLoyalty.map((acc) => (
                  <div key={acc.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-500 uppercase tracking-wider">{acc.scope}</div>
                      <div className="font-bold text-lg mt-1">{acc.scopeEntityId === 'ntrip-pro' ? 'NTrip Pro Membership' : 'ROAR Farm Member'}</div>
                      <div className="text-xs text-slate-500 mt-1">Hạng: {acc.tier} · HSD: {acc.expiresAt}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-[#0066FF] tabular-nums">{acc.pointsBalance.toLocaleString('vi-VN')}</div>
                      <div className="text-xs text-slate-500">điểm khả dụng</div>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h2 className="text-base font-bold mb-3 inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0066FF]" /> Gói buổi dịch vụ còn hạn ({myPackages.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {myPackages.slice(0, 6).map((pkg) => {
                    const left = Math.max(0, pkg.totalSessions - pkg.usedSessions);
                    return (
                      <div key={pkg.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <div className="font-semibold text-sm">{pkg.title}</div>
                        <div className="text-xs text-slate-500 mt-1 tabular-nums">
                          Còn {left}/{pkg.totalSessions} buổi · HSD: {pkg.expiresAt}
                        </div>
                        <div className="mt-2 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-[#0066FF]" style={{ width: `${Math.round((left / pkg.totalSessions) * 100)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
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
