import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarDays, KeyRound, Plus, Wrench, ListChecks, DollarSign } from 'lucide-react';
import { KpiCard } from '../components/common/KpiCard';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { hasPermission } from '../permissions/rbac';
import {
  buildChannelPerformance,
  buildDailyTrendSeries,
  computeKpis,
} from '../services/analyticsService';
import { useAppStore } from '../stores/useAppStore';
import { addDaysIso, diffNights, todayIso } from '../utils/date';

type PeriodKey = 'TODAY' | 'WEEK' | 'MONTH' | 'QUARTER';

export const DashboardPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const { user, activeProperties, rooms, reservations, transactions } = useScopedData();
  const [period, setPeriod] = useState<PeriodKey>('MONTH');

  const today = todayIso();
  const { startDate, endDate } = useMemo(() => {
    if (period === 'TODAY') return { startDate: today, endDate: today };
    if (period === 'WEEK') return { startDate: addDaysIso(today, -6), endDate: today };
    if (period === 'QUARTER') return { startDate: addDaysIso(today, -89), endDate: today };
    return { startDate: addDaysIso(today, -29), endDate: today };
  }, [period, today]);

  const canSeeFinance = !user || hasPermission(user.roleCode, 'view_finance');

  const kpis = useMemo(
    () => computeKpis({ reservations, rooms, transactions, properties: activeProperties, startDate, endDate }),
    [reservations, rooms, transactions, activeProperties, startDate, endDate]
  );

  const dailySeries = useMemo(
    () =>
      buildDailyTrendSeries({
        reservations,
        rooms,
        startDate: period === 'TODAY' ? addDaysIso(today, -6) : startDate,
        days: period === 'TODAY' ? 7 : Math.min(30, Math.max(7, diffNights(startDate, endDate) + 1)),
      }),
    [reservations, rooms, startDate, endDate, period, today]
  );

  const channelPerf = useMemo(
    () => buildChannelPerformance({ reservations, channels: db?.channels ?? [] }).slice(0, 6),
    [reservations, db?.channels]
  );

  const propertyPerf = useMemo(
    () =>
      activeProperties
        .map((p) => {
          const pk = computeKpis({
            reservations: reservations.filter((r) => r.propertyId === p.id),
            rooms: rooms.filter((r) => r.propertyId === p.id),
            transactions: transactions.filter((tx) => tx.propertyId === p.id),
            properties: [p],
            startDate,
            endDate,
          });
          return {
            name: p.code,
            fullName: p.name,
            occupancy: pk.occupancyRate,
            revenue: pk.totalRevenueVnd,
          };
        })
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6),
    [activeProperties, reservations, rooms, transactions, startDate, endDate]
  );

  const todayArrivals = reservations.filter((r) => r.arrivalDate === today && r.status !== 'CANCELLED').slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav_dashboard')}
        subtitle={`${t('welcome_user', { name: user?.fullName ?? 'Guest' })} · ${startDate} → ${endDate} · ${activeProperties.length} cơ sở`}
        actions={
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {([
              ['TODAY', t('today')],
              ['WEEK', t('this_week')],
              ['MONTH', t('this_month')],
              ['QUARTER', t('this_quarter')],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  period === key
                    ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {/* Quick Action Bar */}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => navigate(`/${locale}/reservations/new`)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white text-xs font-semibold transition-colors">
          <Plus className="w-3.5 h-3.5" /> {t('nav_new_reservation')}
        </button>
        <button type="button" onClick={() => navigate(`/${locale}/front-desk`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-xs font-medium">
          <KeyRound className="w-3.5 h-3.5 text-[#0D9488]" /> {t('nav_front_desk')}
        </button>
        <button type="button" onClick={() => navigate(`/${locale}/calendar`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-xs font-medium">
          <CalendarDays className="w-3.5 h-3.5 text-[#0066FF]" /> {t('nav_calendar')}
        </button>
        <button type="button" onClick={() => navigate(`/${locale}/housekeeping`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-xs font-medium">
          <ListChecks className="w-3.5 h-3.5 text-purple-600" /> {t('nav_housekeeping')}
        </button>
        <button type="button" onClick={() => navigate(`/${locale}/maintenance`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-xs font-medium">
          <Wrench className="w-3.5 h-3.5 text-orange-600" /> {t('nav_maintenance')}
        </button>
        {canSeeFinance && (
          <button type="button" onClick={() => navigate(`/${locale}/expenses`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-xs font-medium">
            <DollarSign className="w-3.5 h-3.5 text-amber-600" /> {t('nav_expenses')}
          </button>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {canSeeFinance ? (
          <>
            <KpiCard highlight label={t('kpi_total_revenue')} value={money(kpis.totalRevenueVnd, { compact: true })} subtext={`${kpis.soldRoomNights} đêm phòng`} onClick={() => navigate(`/${locale}/reports`)} />
            <KpiCard label={t('kpi_operating_profit')} value={money(kpis.estimatedProfitVnd, { compact: true })} subtext={`${t('kpi_operating_expenses')}: ${money(kpis.operatingExpensesVnd, { compact: true })}`} onClick={() => navigate(`/${locale}/finance`)} />
            <KpiCard label={t('kpi_occupancy')} value={`${kpis.occupancyRate}%`} subtext={`${kpis.occupiedRoomsNow}/${rooms.length} ${t('rooms')}`} onClick={() => navigate(`/${locale}/room-board`)} />
            <KpiCard label={t('kpi_revpar')} value={money(kpis.revparVnd, { compact: true })} subtext={`ADR: ${money(kpis.adrVnd, { compact: true })}`} onClick={() => navigate(`/${locale}/reports`)} />
          </>
        ) : (
          <>
            <KpiCard highlight label={t('kpi_available_rooms')} value={String(kpis.availableRoomsNow)} subtext={`Trên ${rooms.length} phòng`} onClick={() => navigate(`/${locale}/room-board`)} />
            <KpiCard label={t('kpi_occupied_rooms')} value={String(kpis.occupiedRoomsNow)} onClick={() => navigate(`/${locale}/room-board`)} />
            <KpiCard label={t('kpi_occupancy')} value={`${kpis.occupancyRate}%`} />
            <KpiCard label={t('kpi_maintenance_rooms')} value={String(kpis.maintenanceRoomsNow)} onClick={() => navigate(`/${locale}/maintenance`)} />
          </>
        )}
      </div>

      {/* Secondary Operational KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {canSeeFinance && (
          <>
            <KpiCard label={t('kpi_room_revenue')} value={money(kpis.roomRevenueVnd, { compact: true })} />
            <KpiCard label={t('kpi_service_revenue')} value={money(kpis.serviceRevenueVnd, { compact: true })} />
            <KpiCard label={t('kpi_receivables')} value={money(kpis.outstandingReceivablesVnd, { compact: true })} />
            <KpiCard label={t('kpi_upcoming_payments')} value={money(kpis.upcomingPaymentsVnd, { compact: true })} />
          </>
        )}
        <KpiCard label={t('kpi_new_bookings')} value={String(kpis.newBookingsCount)} />
        <KpiCard label={t('kpi_cancellations')} value={`${kpis.cancellationsCount} (${kpis.cancellationRate}%)`} />
        <KpiCard label={t('kpi_available_rooms')} value={String(kpis.availableRoomsNow)} />
        <KpiCard label={t('kpi_satisfaction')} value={`${kpis.avgSatisfaction} / 5.0`} />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{canSeeFinance ? 'Doanh thu & Công suất theo ngày' : 'Công suất theo ngày (%)'}</h2>
            <span className="text-xs text-slate-500">{dailySeries.length} ngày</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => (canSeeFinance ? `${Math.round(v / 1_000_000)}M` : `${v}%`)} />
                <Tooltip formatter={(val: unknown) => (canSeeFinance ? money(Number(val)) : `${val}%`)} />
                <Area
                  type="monotone"
                  dataKey={canSeeFinance ? 'revenue' : 'occupancy'}
                  stroke="#0066FF"
                  fill="#0066FF"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Hiệu suất kênh bán</h2>
            <button type="button" onClick={() => navigate(`/${locale}/channels`)} className="text-xs text-[#0066FF] hover:underline">
              {t('view_details')}
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelPerf} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => (canSeeFinance ? `${Math.round(v / 1_000_000)}M` : String(v))} />
                <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(val: unknown) => (canSeeFinance ? money(Number(val)) : String(val))} />
                <Bar dataKey={canSeeFinance ? 'grossRevenueVnd' : 'bookings'} fill="#00B8A9" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Property Comparison & Today Arrivals */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-sm font-semibold mb-3">So sánh hiệu suất theo cơ sở</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 text-left font-medium">Cơ sở</th>
                  <th className="py-2 text-right font-medium">Công suất</th>
                  {canSeeFinance && <th className="py-2 text-right font-medium">Doanh thu</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {propertyPerf.map((p) => (
                  <tr key={p.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 font-medium truncate max-w-[240px]">{p.fullName}</td>
                    <td className="py-2.5 text-right tabular-nums">{p.occupancy}%</td>
                    {canSeeFinance && <td className="py-2.5 text-right tabular-nums font-medium">{money(p.revenue)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Khách nhận phòng hôm nay ({todayArrivals.length})</h2>
            <button type="button" onClick={() => navigate(`/${locale}/front-desk`)} className="text-xs text-[#0066FF] hover:underline">
              {t('nav_front_desk')}
            </button>
          </div>
          {todayArrivals.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">{t('no_data')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 text-left font-medium">Mã</th>
                    <th className="py-2 text-left font-medium">Khách</th>
                    <th className="py-2 text-left font-medium">Nguồn</th>
                    <th className="py-2 text-right font-medium">{t('status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {todayArrivals.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => navigate(`/${locale}/reservations/${r.id}`)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 font-mono-num text-[#0066FF]">{r.reservationNumber}</td>
                      <td className="py-2.5 font-medium truncate max-w-[160px]">{r.guestName}</td>
                      <td className="py-2.5 text-slate-500">{r.source}</td>
                      <td className="py-2.5 text-right"><StatusBadge status={r.status} compact /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {canSeeFinance && (
        <p className="text-[11px] text-slate-500">{t('report_management_notice')}</p>
      )}
    </div>
  );
};
