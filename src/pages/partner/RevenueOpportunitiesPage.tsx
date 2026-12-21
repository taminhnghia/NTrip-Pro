import { Sparkles } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { generateB2BSeed } from '../../data/seeds/b2bSeed';
import { computeRevenueOpportunities } from '../../services/guestJourneyService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

export function RevenueOpportunitiesPage() {
  const { db, currency, pushToast } = useAppStore();
  const { generateJourneyRecommendations, toggleMarketingConsent } = useMarketplaceStore();

  const mkt = db?.marketplace;
  if (!db || !mkt) return null;

  const b2b = mkt.b2b ?? generateB2BSeed(db, mkt);
  const availableVehiclesCount = mkt.vehicles.filter((v) => v.active && v.status === 'AVAILABLE').length;
  const unsoldTourSeats = mkt.tours.reduce(
    (sum, t) => sum + t.departures.reduce((ds, d) => ds + Math.max(0, d.capacity - d.bookedSeats), 0),
    0,
  );

  const opp = computeRevenueOpportunities({
    reservations: db.reservations,
    orders: mkt.orders,
    availableVehiclesCount,
    unsoldTourSeats,
  });

  // Actual recognized commission revenue vs estimated opportunity
  const recognizedCommissionVnd = mkt.commissions
    .filter((c) => c.status === 'CONFIRMED' || c.status === 'SETTLED')
    .reduce((s, c) => s + c.commissionAmountVnd, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cơ hội doanh thu & Hành trình khách hàng"
        subtitle="Phân tích dựa trên dữ liệu demo thực tế — tách bạch rõ cơ hội ước tính và doanh thu đã ghi nhận"
        actions={
          <button
            type="button"
            onClick={() => {
              const res = generateJourneyRecommendations();
              pushToast(res.ok ? 'success' : 'error', res.message);
            }}
            className="h-9 px-4 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" /> Chạy gợi ý hành trình (Mô phỏng)
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500">Khách sắp đến chưa đặt đưa đón</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{opp.arrivalsWithoutTransfer}</div>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500">Khách lưu trú chưa đặt tour</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{opp.guestsWithoutTour}</div>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500">Cơ hội ước tính (chưa phải doanh thu)</div>
          <div className="text-xl font-bold tabular-nums text-[#0066FF] mt-1">{formatCurrency(opp.potentialGrossValueVnd, currency)}</div>
          <div className="text-[11px] text-slate-500 tabular-nums">Hoa hồng dự kiến: {formatCurrency(opp.potentialCommissionVnd, currency)}</div>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500">Hoa hồng đã ghi nhận thực tế</div>
          <div className="text-xl font-bold tabular-nums text-emerald-600 mt-1">{formatCurrency(recognizedCommissionVnd, currency)}</div>
          <div className="text-[11px] text-slate-500 tabular-nums">Xe trống: {opp.availableVehiclesCount} · Ghế tour còn: {opp.unsoldTourSeats}</div>
        </div>
      </div>

      {/* Guest Journey Rules & Consent */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-bold">Kịch bản hành trình khách (Guest Journey Rules)</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {b2b.journeyRules.map((rule) => (
              <div key={rule.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{rule.title}</div>
                  <div className="text-slate-500">{rule.stage} · {rule.channel} · {rule.categories.join(', ')}</div>
                </div>
                <span className="font-semibold text-emerald-600 shrink-0">{rule.enabled ? 'ACTIVE' : 'OFF'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-bold">Quyền đồng ý tiếp thị (Marketing Consent)</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-64 overflow-y-auto">
            {b2b.marketingConsents.slice(0, 12).map((c) => (
              <div key={c.customerId} className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-slate-600 dark:text-slate-300">{c.customerId}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleMarketingConsent(c.customerId, 'emailOptIn', !c.emailOptIn)}
                    className={`font-semibold ${c.emailOptIn ? 'text-emerald-600' : 'text-rose-500'}`}
                  >
                    Email: {c.emailOptIn ? 'ON' : 'OPT-OUT'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleMarketingConsent(c.customerId, 'inAppOptIn', !c.inAppOptIn)}
                    className={`font-semibold ${c.inAppOptIn ? 'text-[#0066FF]' : 'text-slate-400'}`}
                  >
                    In-App: {c.inAppOptIn ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recommendations Log */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <h2 className="text-sm font-bold">Gợi ý dịch vụ đã tạo ({b2b.recommendations.length})</h2>
        {b2b.recommendations.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có gợi ý nào. Nhấn “Chạy gợi ý hành trình (Mô phỏng)” để tạo danh sách đủ điều kiện.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Khách hàng</th>
                  <th className="px-3 py-2 font-semibold">Giai đoạn</th>
                  <th className="px-3 py-2 font-semibold">Dịch vụ gợi ý</th>
                  <th className="px-3 py-2 font-semibold">Giá dự kiến</th>
                  <th className="px-3 py-2 font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {b2b.recommendations.slice(0, 20).map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-3 py-2 font-medium">{rec.guestName}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{rec.stage}</td>
                    <td className="px-3 py-2">{rec.title}</td>
                    <td className="px-3 py-2 tabular-nums">{formatCurrency(rec.estimatedPriceVnd, currency)}</td>
                    <td className="px-3 py-2 font-semibold text-[#0066FF]">{rec.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
