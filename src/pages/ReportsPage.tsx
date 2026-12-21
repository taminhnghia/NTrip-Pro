import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import {
  buildChannelPerformance,
  buildDailyTrendSeries,
  buildRoomTypePerformance,
  computeKpis,
} from '../services/analyticsService';
import { calculateOwnerStatements } from '../services/ownerService';
import { useAppStore } from '../stores/useAppStore';
import { exportToCsv } from '../utils/csv';
import { addDaysIso, todayIso } from '../utils/date';

const REPORT_LIST = [
  ['RP01', 'Daily Operations'],
  ['RP02', 'Revenue by Date'],
  ['RP03', 'Revenue by Property'],
  ['RP04', 'Revenue by Room Type'],
  ['RP05', 'Occupancy'],
  ['RP06', 'ADR & RevPAR'],
  ['RP07', 'Booking Sources'],
  ['RP08', 'Channel Performance'],
  ['RP09', 'Cancellation'],
  ['RP10', 'Guest Nationality'],
  ['RP11', 'Guest History'],
  ['RP12', 'Service Revenue'],
  ['RP13', 'Outstanding Receivables'],
  ['RP14', 'Operating Expenses'],
  ['RP15', 'Estimated Operating Profit'],
  ['RP16', 'Owner Performance'],
  ['RP17', 'Housekeeping Productivity'],
  ['RP18', 'Maintenance Costs'],
  ['RP19', 'Staff Activity'],
  ['RP20', 'Upcoming Payments'],
] as const;

export const ReportsPage: React.FC = () => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { activeProperties, rooms, roomTypes, reservations, transactions, housekeepingTasks, maintenanceTickets, agreements, auditLogs } = useScopedData();
  const [selected, setSelected] = useState<string>('RP03');
  const today = todayIso();
  const startDate = addDaysIso(today, -29);

  const reportData = useMemo((): { headers: string[]; rows: string[][]; rawRows: (string | number)[][] } => {
    if (selected === 'RP02' || selected === 'RP05') {
      const series = buildDailyTrendSeries({ reservations, rooms, startDate, days: 30 });
      return {
        headers: ['Ngày', 'Booking', 'Công suất (%)', 'Doanh thu ước tính'],
        rows: series.map((s) => [s.date, String(s.bookings), `${s.occupancy}%`, money(s.revenue)]),
        rawRows: series.map((s) => [s.date, s.bookings, s.occupancy, s.revenue]),
      };
    }
    if (selected === 'RP04') {
      const rtPerf = buildRoomTypePerformance({ reservations, roomTypes });
      return {
        headers: ['Hạng phòng', 'Booking', 'Đêm phòng', 'Doanh thu'],
        rows: rtPerf.map((r) => [r.name, String(r.bookings), String(r.nights), money(r.revenueVnd)]),
        rawRows: rtPerf.map((r) => [r.name, r.bookings, r.nights, r.revenueVnd]),
      };
    }
    if (selected === 'RP07' || selected === 'RP08') {
      const ch = buildChannelPerformance({ reservations, channels: db?.channels ?? [] });
      return {
        headers: ['Kênh bán', 'Booking', 'DT gộp', 'Hoa hồng (%)', 'DT thuần'],
        rows: ch.map((c) => [c.name, String(c.bookings), money(c.grossRevenueVnd), `${c.commissionRate}%`, money(c.netRevenueVnd)]),
        rawRows: ch.map((c) => [c.name, c.bookings, c.grossRevenueVnd, c.commissionRate, c.netRevenueVnd]),
      };
    }
    if (selected === 'RP09') {
      const cancelled = reservations.filter((r) => r.status === 'CANCELLED');
      return {
        headers: ['Mã booking', 'Khách hàng', 'Ngày đến', 'Nguồn', 'Giá trị'],
        rows: cancelled.map((r) => [r.reservationNumber, r.guestName, r.arrivalDate, r.source, money(r.totalAmountVnd)]),
        rawRows: cancelled.map((r) => [r.reservationNumber, r.guestName, r.arrivalDate, r.source, r.totalAmountVnd]),
      };
    }
    if (selected === 'RP10') {
      const counts = new Map<string, number>();
      reservations.forEach((r) => counts.set(r.guestNationality, (counts.get(r.guestNationality) ?? 0) + 1));
      const rows = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      return {
        headers: ['Quốc tịch', 'Số lượt đặt'],
        rows: rows.map(([n, c]) => [n, String(c)]),
        rawRows: rows,
      };
    }
    if (selected === 'RP13') {
      const ar = reservations.filter((r) => r.status !== 'CANCELLED' && r.outstandingBalanceVnd > 0);
      return {
        headers: ['Mã booking', 'Khách hàng', 'Tổng tiền', 'Đã thu', 'Còn phải thu'],
        rows: ar.slice(0, 60).map((r) => [r.reservationNumber, r.guestName, money(r.totalAmountVnd), money(r.receivedAmountVnd), money(r.outstandingBalanceVnd)]),
        rawRows: ar.map((r) => [r.reservationNumber, r.guestName, r.totalAmountVnd, r.receivedAmountVnd, r.outstandingBalanceVnd]),
      };
    }
    if (selected === 'RP14' || selected === 'RP20') {
      const list = transactions.filter(
        (tx) => tx.type === 'EXPENSE' && (selected === 'RP14' || tx.status === 'PENDING' || tx.status === 'OVERDUE')
      );
      return {
        headers: ['Mã phiếu', 'Danh mục', 'Ngày', 'Số tiền', 'Trạng thái'],
        rows: list.slice(0, 60).map((tx) => [tx.reference, tx.category, tx.transactionDate, money(tx.amountVnd), tx.status]),
        rawRows: list.map((tx) => [tx.reference, tx.category, tx.transactionDate, tx.amountVnd, tx.status]),
      };
    }
    if (selected === 'RP16') {
      const st = calculateOwnerStatements({
        agreements,
        owners: db?.owners ?? [],
        properties: activeProperties,
        rooms,
        reservations,
        transactions,
        startDate,
        endDate: today,
      });
      return {
        headers: ['Số HĐ', 'Chủ sở hữu', 'Cơ sở', 'Mô hình', 'Dự chi chủ'],
        rows: st.map((s) => [s.contractNumber, s.ownerName, s.propertyName, s.model, money(s.estimatedDistributionVnd)]),
        rawRows: st.map((s) => [s.contractNumber, s.ownerName, s.propertyName, s.model, s.estimatedDistributionVnd]),
      };
    }
    if (selected === 'RP17') {
      const counts = new Map<string, number>();
      housekeepingTasks.forEach((h) => counts.set(h.assignedToName ?? 'Unassigned', (counts.get(h.assignedToName ?? 'Unassigned') ?? 0) + 1));
      const rows = Array.from(counts.entries());
      return {
        headers: ['Nhân viên buồng phòng', 'Số công việc'],
        rows: rows.map(([n, c]) => [n, String(c)]),
        rawRows: rows,
      };
    }
    if (selected === 'RP18') {
      return {
        headers: ['Mã phiếu', 'Khu vực', 'Danh mục', 'Dự kiến', 'Thực tế', 'Trạng thái'],
        rows: maintenanceTickets.map((m) => [m.ticketNumber, m.areaName, m.category, money(m.estimatedCostVnd), money(m.actualCostVnd), m.status]),
        rawRows: maintenanceTickets.map((m) => [m.ticketNumber, m.areaName, m.category, m.estimatedCostVnd, m.actualCostVnd, m.status]),
      };
    }
    if (selected === 'RP19') {
      return {
        headers: ['Thời gian', 'Nhân viên', 'Hành động', 'Nội dung'],
        rows: auditLogs.slice(0, 40).map((a) => [a.timestamp.slice(0, 16).replace('T', ' '), a.userName, a.action, a.summary]),
        rawRows: auditLogs.map((a) => [a.timestamp, a.userName, a.action, a.summary]),
      };
    }

    // Default: RP01 / RP03 / RP06 / RP11 / RP12 / RP15 by property
    const rows = activeProperties.map((p) => {
      const k = computeKpis({
        reservations: reservations.filter((r) => r.propertyId === p.id),
        rooms: rooms.filter((r) => r.propertyId === p.id),
        transactions: transactions.filter((tx) => tx.propertyId === p.id),
        properties: [p],
        startDate,
        endDate: today,
      });
      return { name: p.name, occ: k.occupancyRate, adr: k.adrVnd, revpar: k.revparVnd, rev: k.totalRevenueVnd, profit: k.estimatedProfitVnd };
    });
    return {
      headers: ['Cơ sở', 'Công suất (%)', 'ADR', 'RevPAR', 'Tổng doanh thu', 'Lợi nhuận ước tính'],
      rows: rows.map((r) => [r.name, `${r.occ}%`, money(r.adr), money(r.revpar), money(r.rev), money(r.profit)]),
      rawRows: rows.map((r) => [r.name, r.occ, r.adr, r.revpar, r.rev, r.profit]),
    };
  }, [selected, activeProperties, rooms, roomTypes, reservations, transactions, housekeepingTasks, maintenanceTickets, agreements, auditLogs, db?.channels, db?.owners, startDate, today, money]);

  const activeTitle = REPORT_LIST.find(([code]) => code === selected);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_reports')}
        subtitle={t('report_management_notice')}
        actions={
          <div className="flex gap-2 no-print">
            <button type="button" onClick={() => exportToCsv(`ntrip-${selected}.csv`, reportData.headers, reportData.rawRows)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium">
              <Download className="w-3.5 h-3.5" /> {t('export_csv')}
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium">
              <Printer className="w-3.5 h-3.5" /> {t('print')}
            </button>
          </div>
        }
      />

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 max-h-[600px] overflow-y-auto no-print">
          {REPORT_LIST.map(([code, name]) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelected(code)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2 transition-colors ${
                selected === code
                  ? 'bg-[#0066FF] text-white font-semibold'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="font-mono-num text-[11px] opacity-80">{code}</span>
              <span className="truncate">{name}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{activeTitle?.[0]} — {activeTitle?.[1]}</h2>
            <span className="text-xs text-slate-500 tabular-nums">{startDate} → {today}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr>
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 text-left font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-2.5 px-3 tabular-nums whitespace-nowrap">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
