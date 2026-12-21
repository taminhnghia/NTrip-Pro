import { Link, useSearchParams } from 'react-router-dom';
import { Check, GitBranch, Pause, X } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type AdminTab = 'overview' | 'partners' | 'listings' | 'commissions' | 'disputes' | 'settings';

export function AdminPortalPage() {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const {
    approvePartner,
    toggleListingStatus,
    updateCommissionRule,
    generateSettlementForPartner,
    markSettlementPaid,
    resolveDispute,
    toggleHomepageSection,
    toggleNtripExternal,
  } = useMarketplaceStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get('tab') as AdminTab) || 'overview';

  const mkt = db?.marketplace;
  if (!mkt) return null;

  // Separate GMV vs Platform Commission Revenue!
  const activeOrders = mkt.orders.filter((o) => o.status !== 'CANCELLED');
  const gmvVnd = activeOrders.reduce((s, o) => s + o.subtotalVnd, 0);
  const platformRevenueVnd = mkt.commissions
    .filter((c) => c.status !== 'REVERSED')
    .reduce((s, c) => s + c.commissionAmountVnd, 0);
  const pendingPartners = mkt.partners.filter((p) => p.approvalStatus === 'PENDING_REVIEW');
  const pendingListings = mkt.listings.filter((l) => l.status === 'PENDING_REVIEW');
  const openDisputes = mkt.disputes.filter((d) => d.status === 'OPEN');

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan điều hành' },
    { id: 'partners', label: `Đối tác (${pendingPartners.length} chờ duyệt)` },
    { id: 'listings', label: `Dịch vụ (${pendingListings.length} chờ duyệt)` },
    { id: 'commissions', label: 'Hoa hồng & Đối soát' },
    { id: 'disputes', label: `Khiếu nại (${openDisputes.length})` },
    { id: 'settings', label: 'CMS & Tích hợp' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Trung tâm quản trị nền tảng NTrip Pro</h1>
            <p className="text-sm text-slate-500 mt-1">
              Tách biệt rõ tổng giá trị giao dịch (GMV) và doanh thu hoa hồng thực tế của NTrip Pro.
            </p>
          </div>
          <Link
            to={`/${locale}/admin/distribution`}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold shrink-0"
          >
            <GitBranch className="w-4 h-4" /> Mở Trung tâm điều phối
          </Link>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Tổng GMV Marketplace (Demo)</div>
            <div className="text-xl font-bold tabular-nums mt-1">{formatCurrency(gmvVnd, currency)}</div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Doanh thu hoa hồng NTrip Pro</div>
            <div className="text-xl font-bold tabular-nums text-[#0066FF] mt-1">{formatCurrency(platformRevenueVnd, currency)}</div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Đối tác / Dịch vụ</div>
            <div className="text-xl font-bold tabular-nums mt-1">{mkt.partners.length} / {mkt.listings.length}</div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Đơn hàng / Điều phối</div>
            <div className="text-xl font-bold tabular-nums mt-1">{mkt.orders.length} / {mkt.distributionRequests.length}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSearchParams({ tab: item.id })}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id ? 'bg-[#10233F] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-bold text-sm">Đối tác chờ phê duyệt ({pendingPartners.length})</h2>
              {pendingPartners.length === 0 ? (
                <p className="text-xs text-slate-500">Không có hồ sơ đang chờ.</p>
              ) : (
                pendingPartners.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-slate-500">{p.city} · {p.businessType} · Rating: {p.rating ?? 'Chưa có (mới)'}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => { approvePartner(p.id, 'APPROVED'); pushToast('success', `Đã duyệt ${p.name}`); }} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Duyệt</button>
                      <button type="button" onClick={() => { approvePartner(p.id, 'REJECTED'); pushToast('info', `Đã từ chối ${p.name}`); }} className="px-2.5 py-1 rounded border border-rose-200 text-rose-600">Từ chối</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-bold text-sm">Trạng thái tích hợp độc lập</h2>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span>NTrip Pro Marketplace (Nội bộ)</span>
                  <span className="font-semibold text-emerald-600">Đang hoạt động</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span>Adapter kết nối NTrip bên ngoài (Tùy chọn)</span>
                  <span className="font-semibold text-slate-500">{mkt.ntripExternalEnabled ? 'Đang bật (Demo)' : 'Đã tắt (Độc lập)'}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span>Chế độ thanh toán & lưu trữ</span>
                  <span className="font-semibold">DEMO · IndexedDB</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'partners' && (
          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Đối tác</th>
                  <th className="px-4 py-3 font-semibold">Khu vực</th>
                  <th className="px-4 py-3 font-semibold">Loại hình</th>
                  <th className="px-4 py-3 font-semibold">Đánh giá</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mkt.partners.slice(0, 35).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3">{p.city}</td>
                    <td className="px-4 py-3">{p.categories.join(', ')}</td>
                    <td className="px-4 py-3 tabular-nums">{p.rating !== null ? p.rating.toFixed(1) : 'Mới'}</td>
                    <td className="px-4 py-3 font-semibold">{p.approvalStatus}</td>
                    <td className="px-4 py-3 flex gap-1.5">
                      {p.approvalStatus !== 'APPROVED' && (
                        <button type="button" onClick={() => approvePartner(p.id, 'APPROVED')} className="p-1.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Duyệt"><Check className="w-3.5 h-3.5" /></button>
                      )}
                      {p.approvalStatus === 'APPROVED' && (
                        <button type="button" onClick={() => approvePartner(p.id, 'SUSPENDED')} className="p-1.5 rounded bg-amber-50 text-amber-700 hover:bg-amber-100" title="Tạm ngưng"><Pause className="w-3.5 h-3.5" /></button>
                      )}
                      <button type="button" onClick={() => { const r = generateSettlementForPartner(p.id); pushToast(r.ok ? 'success' : 'info', r.message); }} className="px-2 py-1 rounded border border-slate-200 text-[11px] font-medium hover:bg-slate-50">
                        Tạo đối soát
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'listings' && (
          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Dịch vụ</th>
                  <th className="px-4 py-3 font-semibold">Danh mục</th>
                  <th className="px-4 py-3 font-semibold">Giá</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold">Kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mkt.listings.slice(0, 35).map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-medium max-w-xs truncate">{l.title}</td>
                    <td className="px-4 py-3">{l.category}</td>
                    <td className="px-4 py-3 tabular-nums">{formatCurrency(l.priceVnd, currency)}</td>
                    <td className="px-4 py-3 font-semibold">{l.status}</td>
                    <td className="px-4 py-3 flex gap-1.5">
                      <button type="button" onClick={() => toggleListingStatus(l.id, 'PUBLISHED')} className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px]">Đăng</button>
                      <button type="button" onClick={() => toggleListingStatus(l.id, 'PAUSED')} className="px-2 py-1 rounded border border-slate-200 text-[11px]">Tạm dừng</button>
                      <button type="button" onClick={() => toggleListingStatus(l.id, 'REJECTED')} className="p-1 rounded text-rose-600 border border-rose-200"><X className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'commissions' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-bold text-sm">Quy tắc hoa hồng (Cấu hình động)</h2>
              {mkt.commissionRules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <span>{rule.label}</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={rule.ratePercent}
                      onChange={(e) => updateCommissionRule(rule.id, Number(e.target.value))}
                      className="w-16 h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-right tabular-nums"
                    />
                    <span>%</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-bold text-sm">Kỳ đối soát đối tác ({mkt.settlements.length})</h2>
              <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {mkt.settlements.slice(0, 20).map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold">{s.batchNumber} · {s.partnerName}</div>
                      <div className="text-slate-500">{s.periodStart} → {s.periodEnd} · Hoa hồng trừ: {formatCurrency(s.commissionDeductedVnd, currency)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold tabular-nums">{formatCurrency(s.netPayoutVnd, currency)}</div>
                      {s.status !== 'PAID_DEMO' ? (
                        <button type="button" onClick={() => markSettlementPaid(s.id)} className="text-[#0066FF] hover:underline font-semibold mt-0.5">
                          Đánh dấu đã trả (Demo)
                        </button>
                      ) : (
                        <span className="text-emerald-600 font-semibold">PAID_DEMO</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'disputes' && (
          <div className="space-y-3">
            {mkt.disputes.map((d) => (
              <div key={d.id} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <div className="font-mono font-bold">{d.ticketNumber} · {d.status}</div>
                  <div className="text-sm font-medium">{d.customerName} vs {d.partnerName}</div>
                  <div className="text-slate-500">{d.reason} · Yêu cầu hoàn: {formatCurrency(d.refundRequestedVnd, currency)}</div>
                </div>
                {d.status === 'OPEN' && (
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => resolveDispute(d.id, 'RESOLVED_REFUND', 'Đồng ý hoàn tiền demo theo chính sách thời tiết.')} className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Chấp nhận hoàn</button>
                    <button type="button" onClick={() => resolveDispute(d.id, 'RESOLVED_REJECTED', 'Không đủ điều kiện hoàn tiền.')} className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold">Từ chối</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-bold text-sm">Cấu hình hiển thị Trang chủ Marketplace (CMS)</h2>
              {mkt.homepageSections.map((sec) => (
                <label key={sec.id} className="flex items-center justify-between py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800 text-sm cursor-pointer">
                  <span>{sec.title}</span>
                  <input type="checkbox" checked={sec.enabled} onChange={(e) => toggleHomepageSection(sec.id, e.target.checked)} />
                </label>
              ))}
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
              <h2 className="font-bold text-sm">Tích hợp kênh bên ngoài (Tùy chọn)</h2>
              <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs cursor-pointer">
                <input type="checkbox" checked={mkt.ntripExternalEnabled} onChange={(e) => toggleNtripExternal(e.target.checked)} className="mt-0.5" />
                <div>
                  <div className="font-semibold text-sm">Kích hoạt Adapter kết nối NTrip bên ngoài</div>
                  <p className="text-slate-500 mt-1">
                    Mặc định TẮT. NTrip Pro hoạt động hoàn toàn độc lập với cơ sở dữ liệu, khách hàng và đơn hàng riêng.
                  </p>
                </div>
              </label>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
