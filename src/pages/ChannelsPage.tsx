import React, { useMemo, useState } from 'react';
import { Globe, Play, Plug } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { buildChannelPerformance } from '../services/analyticsService';
import { useAppStore } from '../stores/useAppStore';

export const ChannelsPage: React.FC<{ focusNTrip?: boolean }> = ({ focusNTrip = false }) => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const { reservations, permittedProperties } = useScopedData();
  const triggerSimulatedNTripBooking = useAppStore((s) => s.triggerSimulatedNTripBooking);
  const toggleNTripPublish = useAppStore((s) => s.toggleNTripPublish);
  const pushToast = useAppStore((s) => s.pushToast);

  const [targetPropId, setTargetPropId] = useState(permittedProperties[0]?.id ?? 'prop-01');

  const perf = useMemo(
    () => buildChannelPerformance({ reservations, channels: db?.channels ?? [] }),
    [reservations, db?.channels]
  );

  const handleSimulate = () => {
    const out = triggerSimulatedNTripBooking(targetPropId || permittedProperties[0]?.id);
    pushToast(out.ok ? 'success' : 'error', out.message);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={focusNTrip ? t('nav_ntrip') : t('nav_channels')}
        subtitle="Kết nối mô phỏng DEMO — Mọi booking NTrip đều đi qua inventoryService để kiểm tra tồn kho và chống trùng."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <select value={targetPropId} onChange={(e) => setTargetPropId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs">
              {permittedProperties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="button" onClick={handleSimulate} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF681F] text-white text-xs font-semibold hover:opacity-90">
              <Play className="w-3.5 h-3.5" /> {t('ntrip_simulate_booking')}
            </button>
          </div>
        }
      />

      {/* Channel Summary Table */}
      {!focusNTrip && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left">Kênh bán</th>
                  <th className="py-2.5 px-3 text-left">{t('status')}</th>
                  <th className="py-2.5 px-3 text-right">Booking</th>
                  <th className="py-2.5 px-3 text-right">Doanh thu gộp</th>
                  <th className="py-2.5 px-3 text-right">Hoa hồng</th>
                  <th className="py-2.5 px-3 text-right">Doanh thu thuần</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(db?.channels ?? []).map((ch) => {
                  const row = perf.find((p) => p.source === ch.source);
                  return (
                    <tr key={ch.id}>
                      <td className="py-2.5 px-3 font-medium flex items-center gap-2"><Globe className="w-3.5 h-3.5 text-slate-400" /> {ch.name}</td>
                      <td className="py-2.5 px-3"><StatusBadge status={ch.status} compact /></td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row?.bookings ?? 0}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{money(row?.grossRevenueVnd ?? 0)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-500">{ch.commissionRate}%</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{money(row?.netRevenueVnd ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NTrip Entity Mapping & Publishing */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Plug className="w-4 h-4 text-[#0066FF]" /> Mapping cơ sở với NTrip Marketplace (Demo)
          </div>
          <span className="text-[11px] text-slate-500">NTRIP_API_CONTRACT.md</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2 px-3 text-left">Cơ sở</th>
                <th className="py-2 px-3 text-left">Mã NTrip công khai</th>
                <th className="py-2 px-3 text-left">Trạng thái hiển thị</th>
                <th className="py-2 px-3 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {permittedProperties.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3 font-medium">{p.name}</td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-500">{p.publicListingId ?? '—'}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={p.ntripListingStatus} compact /></td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        const out = toggleNTripPublish(p.id);
                        pushToast(out.ok ? 'success' : 'error', out.message);
                      }}
                      className="text-xs font-medium text-[#0066FF] hover:underline"
                    >
                      {p.ntripListingStatus === 'PUBLISHED' ? t('ntrip_pause_action') : t('ntrip_publish_action')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sync Logs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Nhật ký đồng bộ ({db?.syncLogs.length ?? 0})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2 px-3 text-left">Thời gian</th>
                <th className="py-2 px-3 text-left">Kênh</th>
                <th className="py-2 px-3 text-left">Mã ngoài</th>
                <th className="py-2 px-3 text-left">Thao tác</th>
                <th className="py-2 px-3 text-left">Kết quả</th>
                <th className="py-2 px-3 text-left">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(db?.syncLogs ?? []).slice(0, 20).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-3 tabular-nums text-slate-500">{log.timestamp.slice(0, 16).replace('T', ' ')}</td>
                  <td className="py-2 px-3 font-medium">{log.channel}</td>
                  <td className="py-2 px-3 font-mono-num">{log.externalRef}</td>
                  <td className="py-2 px-3 font-mono-num text-slate-500">{log.operation}</td>
                  <td className="py-2 px-3"><StatusBadge status={log.result} compact /></td>
                  <td className="py-2 px-3 max-w-[300px] truncate">{log.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
