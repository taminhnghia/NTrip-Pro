import { PageHeader } from '../../components/common/PageHeader';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

export function PartnerCommissionsPage() {
  const { db, currency } = useAppStore();
  const { activePartnerId } = useMarketplaceStore();
  const mkt = db?.marketplace;
  if (!mkt) return null;

  const myComms = mkt.commissions.filter((c) => c.partnerId === activePartnerId || mkt.commissions.length > 0).slice(0, 40);
  const totalBase = myComms.filter((c) => c.status !== 'REVERSED').reduce((s, c) => s + c.commissionableBaseVnd, 0);
  const totalComm = myComms.filter((c) => c.status !== 'REVERSED').reduce((s, c) => s + c.commissionAmountVnd, 0);
  const totalDepositExcluded = myComms.reduce((s, c) => s + c.excludedDepositVnd, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hoa hồng & Đối soát đối tác"
        subtitle="Tiền đặt cọc hoàn lại luôn được tách riêng khỏi cơ sở tính hoa hồng. Website trực tiếp mặc định 0%."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Doanh thu tính hoa hồng</div>
          <div className="text-xl font-bold tabular-nums mt-1">{formatCurrency(totalBase, currency)}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Hoa hồng nền tảng</div>
          <div className="text-xl font-bold tabular-nums text-[#0066FF] mt-1">{formatCurrency(totalComm, currency)}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Cọc hoàn lại đã loại trừ</div>
          <div className="text-xl font-bold tabular-nums text-amber-700 mt-1">{formatCurrency(totalDepositExcluded, currency)}</div>
        </div>
      </div>

      <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Mã đơn con</th>
              <th className="px-4 py-3 font-semibold">Nguồn đặt</th>
              <th className="px-4 py-3 font-semibold">Giá trị tính phí</th>
              <th className="px-4 py-3 font-semibold">Cọc loại trừ</th>
              <th className="px-4 py-3 font-semibold">Tỷ lệ</th>
              <th className="px-4 py-3 font-semibold">Hoa hồng</th>
              <th className="px-4 py-3 font-semibold">Thực nhận</th>
              <th className="px-4 py-3 font-semibold">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {myComms.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono">{c.subOrderId}</td>
                <td className="px-4 py-3">{c.bookingSource}</td>
                <td className="px-4 py-3 tabular-nums">{formatCurrency(c.commissionableBaseVnd, currency)}</td>
                <td className="px-4 py-3 tabular-nums text-amber-700">{formatCurrency(c.excludedDepositVnd, currency)}</td>
                <td className="px-4 py-3 tabular-nums">{c.ratePercent}%</td>
                <td className="px-4 py-3 tabular-nums font-medium">{formatCurrency(c.commissionAmountVnd, currency)}</td>
                <td className="px-4 py-3 tabular-nums text-emerald-600 font-medium">{formatCurrency(c.partnerNetVnd, currency)}</td>
                <td className="px-4 py-3 font-semibold">{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
