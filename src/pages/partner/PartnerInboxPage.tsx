import { useState } from 'react';
import { Check, Inbox, Lock, RotateCcw, Send, ShieldCheck, X } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { APP_CONFIG } from '../../config/app';
import {
  getVisiblePartnerOrders,
  getVisiblePartnerQuotations,
  getVisiblePartnerRfqs,
} from '../../services/authorizationService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type InboxTab = 'WAITING' | 'CONFIRMED' | 'COMPLETED' | 'REJECTED' | 'RFQ';

export function PartnerInboxPage() {
  const { db, currency, pushToast } = useAppStore();
  const {
    activePartnerId,
    setActivePartnerId,
    getActorContext,
    partnerAcceptSubOrder,
    partnerRejectSubOrder,
    partnerCompleteSubOrder,
    submitPartnerQuotation,
  } = useMarketplaceStore();
  const [tab, setTab] = useState<InboxTab>('WAITING');
  const [rejectReason, setRejectReason] = useState('Hết xe / kín lịch trong khung giờ yêu cầu');
  const [quoteAmount, setQuoteAmount] = useState(245000000);
  const [quoteNote, setQuoteNote] = useState('Báo giá trọn gói bao gồm lưu trú, tour và đưa đón.');

  const mkt = db?.marketplace;
  if (!mkt) return null;

  const actor = getActorContext();
  const isAdmin = actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR';

  // Strict authorization: NEVER silently fall back to mkt.partners[0]
  const partner = mkt.partners.find((p) => p.id === activePartnerId) ?? null;
  const isAuthorizedContext = Boolean(partner && (isAdmin || actor.authorizedPartnerIds.includes(partner.id)));

  // Centralized visibility enforcement — eliminates cross-partner data leaks
  const visibleOrderRows = getVisiblePartnerOrders(actor, mkt.orders, mkt.distributionRequests);
  const visibleRfqs = getVisiblePartnerRfqs(actor, mkt.rfqs);
  const visibleQuotes = getVisiblePartnerQuotations(actor, mkt.quotations);

  const visibleSubs = visibleOrderRows
    .filter(({ subOrder: sub }) => {
      if (tab === 'WAITING') return sub.fulfillmentStatus === 'WAITING_PARTNER' || sub.fulfillmentStatus === 'NEW';
      if (tab === 'CONFIRMED') return sub.fulfillmentStatus === 'CONFIRMED' || sub.fulfillmentStatus === 'ACCEPTED' || sub.fulfillmentStatus === 'IN_PROGRESS';
      if (tab === 'COMPLETED') return sub.fulfillmentStatus === 'COMPLETED';
      if (tab === 'REJECTED') return sub.fulfillmentStatus === 'REJECTED' || sub.fulfillmentStatus === 'CANCELLED' || sub.fulfillmentStatus === 'EXPIRED';
      return false;
    })
    .slice(0, 30);

  if (!isAuthorizedContext && !isAdmin) {
    return (
      <div className="p-10 max-w-lg mx-auto my-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
        <Lock className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="text-lg font-bold">Không có quyền truy cập hộp thư đối tác</h2>
        <p className="text-xs text-slate-500">
          Tài khoản hiện tại không gắn với đối tác hợp lệ. Hệ thống không tự động chuyển sang đối tác khác để bảo vệ dữ liệu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hộp thư đơn hàng & Yêu cầu đối tác"
        subtitle={
          partner
            ? `Đang xem với tư cách: ${partner.name} (${partner.businessType}) · Cách ly dữ liệu theo quyền đối tác`
            : 'Chế độ điều phối nền tảng (toàn quyền)'
        }
        actions={
          APP_CONFIG.mode === 'DEMO' ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-[11px] font-medium text-slate-500">Demo Switch:</span>
              <select
                value={partner?.id ?? ''}
                onChange={(e) => setActivePartnerId(e.target.value)}
                aria-label="Chuyển đổi đối tác dùng thử"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                {mkt.partners.slice(0, 30).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.city})
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-blue-200/70 dark:border-blue-900/50 bg-[#EBF2FF]/60 dark:bg-blue-950/30 text-xs text-[#10233F] dark:text-blue-200">
        <ShieldCheck className="w-4 h-4 text-[#0066FF] shrink-0" />
        <span>
          Chỉ hiển thị đơn hàng được phân bổ, lời mời đang hiệu lực hoặc lịch sử thuộc đối tác hiện tại. Báo giá riêng và hoa hồng của đối tác khác được ẩn hoàn toàn.
        </span>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            ['WAITING', 'Mới / Chờ xác nhận'],
            ['CONFIRMED', 'Đã xác nhận'],
            ['COMPLETED', 'Hoàn tất'],
            ['REJECTED', 'Từ chối / Hủy'],
            ['RFQ', `Yêu cầu báo giá (${visibleRfqs.length})`],
          ] as [InboxTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === key ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'RFQ' ? (
        visibleRfqs.length === 0 ? (
          <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-500">
            <Inbox className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            Đối tác này chưa được mời tham gia yêu cầu báo giá nào.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleRfqs.slice(0, 12).map((rfq) => {
              const myQuotes = visibleQuotes.filter((q) => q.rfqId === rfq.id);
              return (
                <div key={rfq.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{rfq.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rfq.rfqNumber} · {rfq.customerName} · {rfq.groupSize} khách · {rfq.startDate} → {rfq.endDate}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div className="text-slate-500">Ngân sách dự kiến</div>
                      <div className="font-bold text-sm tabular-nums text-[#0066FF]">{formatCurrency(rfq.budgetVnd, currency)}</div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rfq.requirements}</p>
                  {myQuotes.length > 0 && (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                      Báo giá của bạn: {myQuotes.map((q) => `${q.quoteNumber} (${formatCurrency(q.subtotalVnd, currency)} · ${q.status})`).join(', ')}
                    </div>
                  )}
                  {partner && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2">
                      <input type="number" step={1000000} value={quoteAmount} onChange={(e) => setQuoteAmount(Number(e.target.value))} className="md:col-span-3 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums" />
                      <input value={quoteNote} onChange={(e) => setQuoteNote(e.target.value)} className="md:col-span-6 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                      <button
                        type="button"
                        onClick={() => {
                          const res = submitPartnerQuotation({
                            rfqId: rfq.id,
                            partnerId: partner.id,
                            subtotalVnd: quoteAmount,
                            depositRequiredVnd: Math.round(quoteAmount * 0.3),
                            notes: quoteNote,
                            cancellationPolicy: 'Miễn phí hủy trước 14 ngày.',
                          });
                          pushToast(res.ok ? 'success' : 'error', res.message);
                        }}
                        className="md:col-span-3 h-9 rounded-lg bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" /> Gửi báo giá
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : visibleSubs.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-500">
          <Inbox className="w-8 h-8 mx-auto mb-2 text-slate-300" />
          Không có đơn nào thuộc đối tác hiện tại trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSubs.map(({ order, subOrder: sub, visibilityReason }) => (
            <div key={sub.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{sub.subOrderNumber}</span>
                    <span>·</span>
                    <span>{sub.bookingSource}</span>
                    <span>·</span>
                    <span>{sub.fulfillmentStatus}</span>
                    <span>·</span>
                    <span className="text-[11px] font-medium text-[#0066FF]">{visibilityReason}</span>
                    {sub.version ? (
                      <>
                        <span>·</span>
                        <span className="font-mono text-[11px]">v{sub.version}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="font-semibold text-sm mt-1">
                    {sub.items.length > 1
                      ? `${sub.items[0]?.title} (+${sub.items.length - 1} dịch vụ)`
                      : sub.items[0]?.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khách: {order.customerName} · {sub.partnerName} · Hoa hồng: {sub.commissionRatePercent}% ({formatCurrency(sub.commissionAmountVnd, currency)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-base tabular-nums">{formatCurrency(sub.totalVnd, currency)}</div>
                  <div className="text-[11px] text-emerald-600 tabular-nums">Thực nhận: {formatCurrency(sub.netPartnerPayoutVnd, currency)}</div>
                </div>
              </div>

              {/* Independent FulfillmentGroups breakdown */}
              {sub.fulfillmentGroups && sub.fulfillmentGroups.length > 0 && (
                <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500">Nhóm thực hiện độc lập (Fulfillment Groups):</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {sub.fulfillmentGroups.map((fg) => (
                      <div
                        key={fg.id}
                        className="px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {fg.groupNumber} · {fg.category} ({fg.inventorySource})
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {fg.serviceDateStart.slice(0, 10)} → {fg.serviceDateEnd.slice(0, 10)}
                            {fg.reservationRefs.length > 0 ? ` · Ref: ${fg.reservationRefs.length}` : ''}
                          </div>
                        </div>
                        <span className="font-semibold text-[11px] shrink-0 text-slate-700 dark:text-slate-200">
                          {fg.fulfillmentStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'WAITING' && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = partnerAcceptSubOrder(sub.id, sub.partnerId, sub.version);
                      pushToast(res.ok ? 'success' : 'error', res.message);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> Nhận đơn (atomic)
                  </button>
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs flex-1 min-w-[180px]"
                    placeholder="Lý do từ chối..."
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = partnerRejectSubOrder(sub.id, rejectReason, true);
                      pushToast(res.ok ? 'info' : 'error', res.message);
                    }}
                    className="h-9 px-3.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" /> Từ chối & chuyển tiếp
                  </button>
                </div>
              )}

              {tab === 'CONFIRMED' && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const res = partnerCompleteSubOrder(sub.id);
                      pushToast(res.ok ? 'success' : 'error', res.message);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Đánh dấu hoàn tất
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
