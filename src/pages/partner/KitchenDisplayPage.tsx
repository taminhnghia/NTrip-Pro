import { useState } from 'react';
import { Clock, Flame, CheckCircle2, PlayCircle, ChefHat, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { KitchenStation, KitchenTicketStatus } from '../../types/v13';

const STATIONS: { id: KitchenStation | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'Tất cả quầy' },
  { id: 'COFFEE_BAR', label: 'Coffee Bar' },
  { id: 'BEVERAGE_BAR', label: 'Beverage Bar' },
  { id: 'HOT_KITCHEN', label: 'Bếp nóng' },
  { id: 'COLD_KITCHEN', label: 'Bếp lạnh' },
  { id: 'BAKERY', label: 'Bánh tươi' },
  { id: 'DESSERT', label: 'Tráng miệng' },
];

const COLUMNS: { status: KitchenTicketStatus; label: string; next?: KitchenTicketStatus; nextLabel?: string; accent: string }[] = [
  { status: 'SCHEDULED', label: 'Hẹn giờ trước', next: 'PREPARING', nextLabel: 'Bắt đầu pha/nấu', accent: 'border-indigo-200 bg-indigo-50/40' },
  { status: 'RECEIVED', label: 'Vừa nhận', next: 'ACCEPTED', nextLabel: 'Nhận đơn', accent: 'border-amber-200 bg-amber-50/40' },
  { status: 'ACCEPTED', label: 'Đã nhận', next: 'PREPARING', nextLabel: 'Chế biến', accent: 'border-sky-200 bg-sky-50/40' },
  { status: 'PREPARING', label: 'Đang làm', next: 'READY', nextLabel: 'Hoàn tất món', accent: 'border-orange-200 bg-orange-50/40' },
  { status: 'READY', label: 'Sẵn sàng phục vụ', next: 'SERVED', nextLabel: 'Đã giao bàn', accent: 'border-emerald-200 bg-emerald-50/40' },
];

export function KitchenDisplayPage() {
  const { db, pushToast } = useAppStore();
  const { updateKitchenTicketStatus } = useMarketplaceStore();
  const [station, setStation] = useState<KitchenStation | 'ALL'>('ALL');
  const v13 = db?.marketplace?.v13;

  if (!v13) return null;

  const tickets = v13.kitchenTickets.filter((t) => station === 'ALL' || t.station === station);
  const activeCount = tickets.filter((t) => ['RECEIVED', 'ACCEPTED', 'PREPARING'].includes(t.status)).length;
  const scheduledCount = tickets.filter((t) => t.status === 'SCHEDULED').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
            <ChefHat className="w-4 h-4 text-[#0066FF]" /> Kitchen & Bar Display System (KDS)
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Điều phối Bếp & Quầy pha chế</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Phân tách đơn làm ngay và đơn hẹn giờ trước (tránh pha chế quá sớm gây hỏng chất lượng).
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500">Đang xử lý:</span>{' '}
            <span className="font-bold text-base tabular-nums">{activeCount}</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500">Hẹn giờ:</span>{' '}
            <span className="font-bold text-base tabular-nums text-indigo-600">{scheduledCount}</span>
          </div>
        </div>
      </div>

      {/* Station Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {STATIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStation(s.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              station === s.id ? 'bg-[#10233F] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {COLUMNS.map((col) => {
          const colTickets = tickets.filter((t) => t.status === col.status);
          return (
            <div key={col.status} className={`rounded-2xl border p-3 space-y-3 min-h-[340px] ${col.accent} dark:bg-slate-900/50 dark:border-slate-800`}>
              <div className="flex items-center justify-between px-1">
                <h2 className="font-bold text-xs uppercase tracking-wider">{col.label}</h2>
                <span className="text-xs font-bold tabular-nums text-slate-600">{colTickets.length}</span>
              </div>

              {colTickets.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-10">Chưa có ticket</div>
              ) : (
                colTickets.map((tk) => {
                  const minutesUntil = Math.round((new Date(tk.requestedServingAt).getTime() - Date.now()) / 60000);
                  const tooEarly = tk.status === 'SCHEDULED' && minutesUntil > tk.leadTimeMinutes + 15;
                  return (
                    <div key={tk.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-[#0066FF]">{tk.orderNumber}</span>
                        <span className={`font-semibold ${tk.priority === 'RUSH' ? 'text-rose-600' : tk.priority === 'HIGH' ? 'text-amber-600' : 'text-slate-500'}`}>
                          {tk.priority === 'RUSH' ? <Flame className="w-3.5 h-3.5 inline" /> : null} {tk.orderMode}
                        </span>
                      </div>

                      <div className="font-bold text-sm leading-snug">
                        {tk.quantity}× {tk.productName}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">{tk.optionsSummary}</div>
                      {tk.tableRef && <div className="text-[11px] font-semibold text-emerald-700">{tk.tableRef}</div>}
                      {tk.notes && <div className="text-[11px] italic text-slate-500 bg-slate-50 dark:bg-slate-800 p-2 rounded-lg">“{tk.notes}”</div>}

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" /> {tk.station}
                        </span>
                        <span className="tabular-nums">
                          {minutesUntil > 0 ? `Còn ${minutesUntil}p` : 'Đến giờ'}
                        </span>
                      </div>

                      {tooEarly && (
                        <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>Đơn hẹn giờ (lead time {tk.leadTimeMinutes}p) — nên giữ đến sát giờ phục vụ.</span>
                        </div>
                      )}

                      {col.next && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = updateKitchenTicketStatus(tk.id, col.next!);
                            pushToast('success', res.message);
                          }}
                          className="w-full h-9 rounded-lg bg-[#10233F] hover:bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          {col.next === 'SERVED' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                          {col.nextLabel}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
