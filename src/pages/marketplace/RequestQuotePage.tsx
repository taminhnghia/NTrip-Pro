import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Users } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { MarketplaceCategory } from '../../types/marketplace';
import { formatCurrency } from '../../utils/currency';
import { addDaysIso, todayIso } from '../../utils/date';

const RFQ_CATS: { code: MarketplaceCategory; label: string }[] = [
  { code: 'STAY', label: 'Lưu trú' },
  { code: 'TOUR', label: 'Tour tham quan' },
  { code: 'TRANSFER', label: 'Xe đưa đón đoàn' },
  { code: 'RESTAURANT', label: 'Ăn uống / Gala Dinner' },
  { code: 'MOTORBIKE', label: 'Thuê xe máy' },
];

export function RequestQuotePage() {
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const { db, currency, pushToast } = useAppStore();
  const { submitRfq, acceptQuotationAndConvert } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const [customerName, setCustomerName] = useState('Công ty Cổ phần Sao Việt');
  const [customerEmail, setCustomerEmail] = useState('khoi.traveller@demo.ntrippro.vn');
  const [customerPhone, setCustomerPhone] = useState('0909888777');
  const [destinationId, setDestinationId] = useState('dest-3');
  const [title, setTitle] = useState('Team building Đà Nẵng 3N2Đ');
  const [groupSize, setGroupSize] = useState(80);
  const [startDate, setStartDate] = useState(addDaysIso(todayIso(), 21));
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 23));
  const [budgetVnd, setBudgetVnd] = useState(260000000);
  const [categories, setCategories] = useState<MarketplaceCategory[]>(['STAY', 'TOUR', 'TRANSFER']);
  const [requirements, setRequirements] = useState('Cần 40 phòng Twin/Double gần biển, 2 xe 45 chỗ và tiệc Gala Dinner.');

  if (!mkt) return null;

  const groupRfq = mkt.rfqs[0];
  const groupQuotes = mkt.quotations.filter((q) => q.rfqId === groupRfq?.id);

  const toggleCat = (code: MarketplaceCategory) => {
    setCategories((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || categories.length === 0) {
      pushToast('error', 'Vui lòng nhập tiêu đề và chọn ít nhất 1 danh mục dịch vụ.');
      return;
    }
    const res = submitRfq({
      customerName,
      customerEmail,
      customerPhone,
      destinationId,
      title,
      groupSize,
      startDate,
      endDate,
      budgetVnd,
      requestedCategories: categories,
      requirements,
    });
    if (res.ok) {
      pushToast('success', res.message);
      navigate(`/${locale}/account?tab=quotes`);
    } else {
      pushToast('error', res.message);
    }
  };

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066FF] uppercase tracking-wider mb-2">
            <Users className="w-4 h-4" /> Yêu cầu báo giá (RFQ)
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{t('mkt_rfq_title')}</h1>
          <p className="mt-2 text-sm text-slate-500">
            Gửi nhu cầu một lần để nhiều nhà cung cấp đủ điều kiện gửi báo giá cạnh tranh. Phù hợp cho đoàn công ty, sự kiện hoặc lịch trình tùy biến.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tên người liên hệ / Doanh nghiệp</label>
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Email nhận báo giá</label>
                <input required type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Điểm đến</label>
                <select value={destinationId} onChange={(e) => setDestinationId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  {mkt.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tiêu đề chuyến đi</label>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Số lượng khách</label>
                <input type="number" min={2} max={500} value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày đi</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày về</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngân sách dự kiến</label>
                <input type="number" step={1000000} value={budgetVnd} onChange={(e) => setBudgetVnd(Number(e.target.value))} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-2">Danh mục cần báo giá</label>
              <div className="flex flex-wrap gap-2">
                {RFQ_CATS.map((c) => {
                  const active = categories.includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => toggleCat(c.code)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${active ? 'border-[#0066FF] bg-[#0066FF] text-white' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Yêu cầu chi tiết</label>
              <textarea rows={3} value={requirements} onChange={(e) => setRequirements(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>

            <button type="submit" className="h-11 px-6 rounded-xl bg-[#FF681F] hover:bg-[#e55915] text-white text-sm font-semibold">
              {t('mkt_rfq_submit')}
            </button>
          </form>
        </div>

        {/* Live Quote Comparison Preview (Scenario D: 80-person group RFQ) */}
        <aside className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold">Ví dụ so sánh báo giá ({groupRfq?.rfqNumber})</h2>
          <p className="text-xs text-slate-500">{groupRfq?.title}</p>
          <div className="space-y-3">
            {groupQuotes.slice(0, 3).map((q) => (
              <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{q.partnerName}</div>
                    <div className="text-xs text-slate-500">{q.quoteNumber} · Hạn {q.validUntil}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-base tabular-nums text-[#0066FF]">{formatCurrency(q.subtotalVnd, currency)}</div>
                    <div className="text-[11px] text-slate-500">Cọc: {formatCurrency(q.depositRequiredVnd, currency)}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{q.notes}</p>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500">Trạng thái: {q.status}</span>
                  {q.status === 'SENT' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = acceptQuotationAndConvert(q.id);
                        pushToast(res.ok ? 'success' : 'error', res.message);
                        if (res.ok) navigate(`/${locale}/account?tab=orders`);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066FF] hover:underline"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Chọn & Tạo đơn
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </MarketplaceLayout>
  );
}
