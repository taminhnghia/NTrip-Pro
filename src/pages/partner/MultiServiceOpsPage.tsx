import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Building2, Calendar, QrCode, Users, Utensils, Wallet } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { computeDepartmentRevenueReport } from '../../services/departmentFinanceService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { RestaurantTable } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';

type OpsSection =
  | 'VENUES'
  | 'RESOURCES'
  | 'TABLES'
  | 'WORKSHOPS'
  | 'STAFF'
  | 'QR'
  | 'LOYALTY'
  | 'FINANCE'
  | 'WIZARD';

export function MultiServiceOpsPage({ section }: { section: OpsSection }) {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { updateTableStatus, allocateSharedResourceAction, createSharedExpenseAllocation } = useMarketplaceStore();
  const mkt = db?.marketplace;
  const v13 = mkt?.v13;

  const [allocDate, setAllocDate] = useState(todayIso());
  const [allocStart, setAllocStart] = useState('14:30');
  const [allocEnd, setAllocEnd] = useState('16:00');
  const [allocResourceId, setAllocResourceId] = useState('res-hall-multi');
  const [allocUnitId, setAllocUnitId] = useState('su-roar-10');
  const [expenseTitle, setExpenseTitle] = useState('Chi phí marketing chung cuối tuần');
  const [expenseAmount, setExpenseAmount] = useState(12000000);

  if (!mkt || !v13) return null;

  const pnlRows = computeDepartmentRevenueReport({
    serviceUnits: v13.serviceUnits.filter((u) => u.venueId === 'venue-roar-farm'),
    orders: mkt.orders,
    sharedExpenses: v13.sharedExpenses,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {section === 'VENUES' && 'Quản lý Tổ hợp & Bộ phận dịch vụ (Venues)'}
            {section === 'RESOURCES' && 'Lịch Tài nguyên dùng chung (Shared Resources)'}
            {section === 'TABLES' && 'Quản lý Sơ đồ bàn Nhà hàng'}
            {section === 'WORKSHOPS' && 'Lịch Workshop & Lớp trải nghiệm'}
            {section === 'STAFF' && 'Lịch Chuyên viên, Nghệ nhân & Giảng viên'}
            {section === 'QR' && 'Quản lý Điểm chạm QR (Menu / Bàn / Phòng)'}
            {section === 'LOYALTY' && 'Thành viên, Ví điểm & Gói buổi'}
            {section === 'FINANCE' && 'Doanh thu & Phân bổ chi phí theo Bộ phận'}
            {section === 'WIZARD' && 'Trình khởi tạo Bộ phận Dịch vụ mới'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Đồng bộ dữ liệu thực tế trong IndexedDB DEMO (v1.3.0 Multi-Service Platform).
          </p>
        </div>
        <Link to={`/${locale}/p/roar-farm`} className="text-xs font-semibold text-[#0066FF] hover:underline">
          Mở Storefront ROAR Farm →
        </Link>
      </div>

      {/* VENUES */}
      {(section === 'VENUES' || section === 'WIZARD') && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {v13.venues.map((v) => {
            const units = v13.serviceUnits.filter((u) => u.venueId === v.id);
            return (
              <div key={v.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500 inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {v.city} · {v.themeId}</div>
                    <h2 className="font-bold text-base mt-0.5">{v.name}</h2>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">{v.published ? 'Live' : 'Draft'}</span>
                </div>
                <div className="text-xs text-slate-500">{units.length} bộ phận: {units.map((u) => u.code).join(', ')}</div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-slate-500">{v.operatingSchedule.openTime}–{v.operatingSchedule.closeTime}</span>
                  <Link to={`/${locale}/p/${v.slug}`} className="font-semibold text-[#0066FF] hover:underline">Xem storefront →</Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SHARED RESOURCES */}
      {section === 'RESOURCES' && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="font-bold text-sm">Kiểm thử chống trùng lịch tài nguyên dùng chung (bao gồm thời gian dọn dẹp)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <select value={allocResourceId} onChange={(e) => setAllocResourceId(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200">
                {v13.sharedResources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <select value={allocUnitId} onChange={(e) => setAllocUnitId(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200">
                {v13.serviceUnits.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
              </select>
              <input type="date" value={allocDate} onChange={(e) => setAllocDate(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200" />
              <div className="flex gap-1">
                <input type="time" value={allocStart} onChange={(e) => setAllocStart(e.target.value)} className="w-1/2 h-9 px-2 rounded-lg border border-slate-200" />
                <input type="time" value={allocEnd} onChange={(e) => setAllocEnd(e.target.value)} className="w-1/2 h-9 px-2 rounded-lg border border-slate-200" />
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = allocateSharedResourceAction({
                    resourceId: allocResourceId,
                    serviceUnitId: allocUnitId,
                    date: allocDate,
                    startTime: allocStart,
                    endTime: allocEnd,
                    note: 'Đặt từ màn hình vận hành',
                  });
                  pushToast(res.ok ? 'success' : 'error', res.message);
                }}
                className="h-9 rounded-lg bg-[#0066FF] text-white font-semibold"
              >
                Kiểm tra & Giữ chỗ
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left">
                  <th className="p-3 font-semibold">Tài nguyên</th>
                  <th className="p-3 font-semibold">Loại</th>
                  <th className="p-3 font-semibold">Sức chứa</th>
                  <th className="p-3 font-semibold">Buffer dọn</th>
                  <th className="p-3 font-semibold">Bộ phận dùng chung</th>
                  <th className="p-3 font-semibold">Lượt giữ chỗ</th>
                </tr>
              </thead>
              <tbody>
                {v13.sharedResources.map((r) => {
                  const count = v13.resourceAllocations.filter((a) => a.resourceId === r.id && a.status !== 'CANCELLED').length;
                  return (
                    <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="p-3 font-semibold">{r.name}</td>
                      <td className="p-3">{r.type}</td>
                      <td className="p-3 tabular-nums">{r.exclusive ? 'Độc quyền (1)' : r.capacity}</td>
                      <td className="p-3 tabular-nums">{r.cleanupMinutes}p</td>
                      <td className="p-3 font-mono text-[11px]">{r.serviceUnitIds.join(', ')}</td>
                      <td className="p-3 font-bold tabular-nums">{count}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABLES */}
      {section === 'TABLES' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {v13.restaurantTables.map((tb) => (
            <div key={tb.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-sm inline-flex items-center gap-1"><Utensils className="w-3.5 h-3.5" /> {tb.tableNumber}</span>
                <span className="text-[10px] text-slate-500">{tb.maxGuests} khách</span>
              </div>
              <div className="text-[11px] text-slate-500">{tb.area} · {tb.floor}</div>
              <select
                value={tb.status}
                onChange={(e) => {
                  const res = updateTableStatus(tb.id, e.target.value as RestaurantTable['status']);
                  pushToast('info', res.message);
                }}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                <option value="AVAILABLE">Trống</option>
                <option value="RESERVED">Đã đặt</option>
                <option value="OCCUPIED">Có khách</option>
                <option value="CLEANING">Đang dọn</option>
                <option value="BLOCKED">Tạm khóa</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {/* WORKSHOPS */}
      {section === 'WORKSHOPS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {v13.workshopSessions.map((w) => (
            <div key={w.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-mono text-slate-500 inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {w.date} · {w.startTime}–{w.endTime}</div>
              <div className="font-bold text-sm">{w.title}</div>
              <div className="text-xs text-slate-500">Nghệ nhân: {w.artisanName}</div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span className="tabular-nums font-semibold">Đã đặt: {w.bookedCount}/{w.capacity}</span>
                <span className={w.status === 'OPEN' ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>{w.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* STAFF */}
      {section === 'STAFF' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {v13.sharedResources
            .filter((r) => r.type === 'STAFF' || r.type === 'INSTRUCTOR')
            .map((st) => {
              const booked = v13.resourceAllocations.filter((a) => a.resourceId === st.id);
              return (
                <div key={st.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-bold text-sm inline-flex items-center gap-1.5"><Users className="w-4 h-4 text-[#0066FF]" /> {st.name}</div>
                  <div className="text-xs text-slate-500">Kỹ năng: {st.skills?.join(', ') || 'Tổng hợp'}</div>
                  <div className="text-xs text-slate-500">Ca làm: {st.operatingSchedule.openTime}–{st.operatingSchedule.closeTime}</div>
                  <div className="text-xs font-semibold text-emerald-700 tabular-nums">{booked.length} lịch hẹn đang giữ</div>
                </div>
              );
            })}
        </div>
      )}

      {/* QR */}
      {section === 'QR' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {v13.qrEntries.map((qr) => (
            <div key={qr.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                <span>{qr.code}</span>
                <span>{qr.type}</span>
              </div>
              <div className="flex items-center justify-center py-5 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <QrCode className="w-16 h-16 text-slate-800 dark:text-slate-100" />
              </div>
              <div className="font-semibold text-sm">{qr.label}</div>
              <Link to={qr.targetPath} className="text-xs font-semibold text-[#0066FF] hover:underline block truncate">
                Mở đích: {qr.targetPath}
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* LOYALTY */}
      {section === 'LOYALTY' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {v13.loyaltyAccounts.map((acc) => (
            <div key={acc.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 inline-flex items-center gap-1"><Wallet className="w-3.5 h-3.5" /> {acc.scope}</div>
                <div className="font-bold text-base mt-1">{acc.scopeEntityId}</div>
                <div className="text-xs text-slate-500">Hạng: {acc.tier} · Đơn đã tích điểm: {acc.issuedOrderIds.length}</div>
              </div>
              <div className="text-2xl font-bold text-[#0066FF] tabular-nums">{acc.pointsBalance.toLocaleString('vi-VN')} pts</div>
            </div>
          ))}
        </div>
      )}

      {/* DEPARTMENT REVENUE & COST CENTERS */}
      {section === 'FINANCE' && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="font-bold text-sm inline-flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#0066FF]" /> Phân bổ chi phí dùng chung theo tỷ trọng doanh thu (khớp tuyệt đối VND)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input value={expenseTitle} onChange={(e) => setExpenseTitle(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200" />
              <input type="number" step={100000} value={expenseAmount} onChange={(e) => setExpenseAmount(Number(e.target.value))} className="h-9 px-3 rounded-lg border border-slate-200 tabular-nums font-semibold" />
              <button
                type="button"
                onClick={() => {
                  const targets = v13.serviceUnits
                    .filter((u) => u.venueId === 'venue-roar-farm')
                    .slice(0, 4)
                    .map((u) => ({ serviceUnitId: u.id, weight: u.targetMonthlyRevenueVnd }));
                  const res = createSharedExpenseAllocation({
                    expenseTitle,
                    totalAmountVnd: expenseAmount,
                    method: 'REVENUE_SHARE',
                    targets,
                    periodLabel: todayIso().slice(0, 7),
                  });
                  pushToast('success', res.message);
                }}
                className="h-9 rounded-lg bg-[#0066FF] text-white font-semibold"
              >
                Tạo phân bổ chi phí
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left">
                  <th className="p-3 font-semibold">Bộ phận</th>
                  <th className="p-3 font-semibold text-right">Doanh số gộp</th>
                  <th className="p-3 font-semibold text-right">Doanh thu ghi nhận</th>
                  <th className="p-3 font-semibold text-right">Chi hộ NCC</th>
                  <th className="p-3 font-semibold text-right">Chi phí phân bổ</th>
                  <th className="p-3 font-semibold text-right">Lãi vận hành ước tính</th>
                </tr>
              </thead>
              <tbody>
                {pnlRows.map((row) => (
                  <tr key={row.serviceUnitId} className="border-b border-slate-100 last:border-b-0">
                    <td className="p-3 font-semibold">{row.code} — {row.name}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(row.grossSalesVnd, currency)}</td>
                    <td className="p-3 text-right tabular-nums font-bold">{formatCurrency(row.recognizedRevenueVnd, currency)}</td>
                    <td className="p-3 text-right tabular-nums text-slate-500">{formatCurrency(row.passThroughSupplierVnd, currency)}</td>
                    <td className="p-3 text-right tabular-nums text-amber-700">{formatCurrency(row.allocatedSharedExpenseVnd, currency)}</td>
                    <td className={`p-3 text-right tabular-nums font-bold ${row.estimatedOperatingProfitVnd >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {formatCurrency(row.estimatedOperatingProfitVnd, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
