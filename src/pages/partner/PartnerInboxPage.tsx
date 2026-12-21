import { useState } from 'react';
import { Check, Inbox, RotateCcw, Send, X } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type InboxTab = 'WAITING' | 'CONFIRMED' | 'COMPLETED' | 'REJECTED' | 'RFQ';

export function PartnerInboxPage() {
  const { db, currency, pushToast } = useAppStore();
  const {
    activePartnerId,
    setActivePartnerId,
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

  const partner = mkt.partners.find((p) => p.id === activePartnerId) ?? mkt.partners[0];
  const allPartnerSubs = mkt.orders.flatMap((o) =>
    o.subOrders.filter((s) => s.partnerId === partner.id || tab === 'WAITING').map((s) => ({ order: o, sub: s })),
  );

  const visibleSubs = allPartnerSubs.filter(({ sub }) => {
    if (tab === 'WAITING') return sub.fulfillmentStatus === 'WAITING_PARTNER' || sub.fulfillmentStatus === 'NEW';
    if (tab === 'CONFIRMED') return sub.fulfillmentStatus === 'CONFIRMED' || sub.fulfillmentStatus === 'ACCEPTED' || sub.fulfillmentStatus === 'IN_PROGRESS';
    if (tab === 'COMPLETED') return sub.fulfillmentStatus === 'COMPLETED';
    if (tab === 'REJECTED') return sub.fulfillmentStatus === 'REJECTED' || sub.fulfillmentStatus === 'CANCELLED' || sub.fulfillmentStatus === 'EXPIRED';
    return false;
  }).slice(0, 30);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hộp thư đơn hàng & Yêu cầu đối tác"
        subtitle={`Đang xem với tư cách: ${partner.name} (${partner.businessType})`}
        actions={
          <select
            value={partner.id}
            onChange={(e) => setActivePartnerId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
          >
            {mkt.partners.slice(0, 30).map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.city})</option>
            ))}
          </select>
        }
      />

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            ['WAITING', 'Mới / Chờ xác nhận'],
            ['CONFIRMED', 'Đã xác nhận'],
            ['COMPLETED', 'Hoàn tất'],
            ['REJECTED', 'Từ chối / Hủy'],
            ['RFQ', 'Yêu cầu báo giá (RFQ)'],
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
        <div className="space-y-4">
          {mkt.rfqs.slice(0, 6).map((rfq) => (
            <div key={rfq.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-sm">{rfq.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{rfq.rfqNumber} · {rfq.customerName} · {rfq.groupSize} khách · {rfq.startDate} → {rfq.endDate}</div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-500">Ngân sách dự kiến</div>
                  <div className="font-bold text-sm tabular-nums text-[#0066FF]">{formatCurrency(rfq.budgetVnd, currency)}</div>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{rfq.requirements}</p>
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
            </div>
          ))}
        </div>
      ) : visibleSubs.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-500">
          <Inbox className="w-8 h-8 mx-auto mb-2 text-slate-300" />
          Không có đơn nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSubs.map(({ order, sub }) => (
            <div key={sub.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{sub.subOrderNumber}</span>
                    <span>·</span>
                    <span>{sub.bookingSource}</span>
                    <span>·</span>
                    <span>{sub.fulfillmentStatus}</span>
                  </div>
                  <div className="font-semibold text-sm mt-1">{sub.items[0]?.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khách: {order.customerName} · {sub.partnerName} · Hoa hồng: {sub.commissionRatePercent}% ({formatCurrency(sub.commissionAmountVnd, currency)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-base tabular-nums">{formatCurrency(sub.totalVnd, currency)}</div>
                  <div className="text-[11px] text-emerald-600 tabular-nums">Thực nhận: {formatCurrency(sub.netPartnerPayoutVnd, currency)}</div>
                </div>
              </div>

              {tab === 'WAITING' && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = partnerAcceptSubOrder(sub.id, sub.partnerId);
                      pushToast(res.ok ? 'success' : 'error', res.message);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> Nhận đơn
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
