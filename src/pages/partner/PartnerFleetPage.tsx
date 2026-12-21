import { useState } from 'react';
import { Bike, Car, Compass, UtensilsCrossed } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

export function PartnerFleetPage() {
  const { db, currency } = useAppStore();
  const activePersona = useMarketplaceStore((s) => s.activePersona);
  const defaultTab =
    activePersona === 'TOUR_OPERATOR'
      ? 'TOURS'
      : activePersona === 'DRIVER'
        ? 'TRIPS'
        : activePersona === 'LOCAL_SERVICE_PARTNER'
          ? 'SERVICES'
          : 'VEHICLES';
  const [tab, setTab] = useState<'VEHICLES' | 'TOURS' | 'TRIPS' | 'SERVICES'>(defaultTab);
  const mkt = db?.marketplace;
  if (!mkt) return null;

  const transferListings = mkt.listings.filter((l) => l.category === 'TRANSFER');
  const localServiceListings = mkt.listings.filter(
    (l) => l.category === 'RESTAURANT' || l.category === 'COFFEE' || l.category === 'SPA',
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cổng vận hành nhà cung cấp"
        subtitle={`${mkt.vehicles.length} xe · ${mkt.tours.length} tour · ${transferListings.length} tuyến đưa đón · ${localServiceListings.length} dịch vụ địa phương`}
      />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('VEHICLES')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'VEHICLES' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Bike className="w-4 h-4" /> Đội xe ({mkt.vehicles.length})
        </button>
        <button type="button" onClick={() => setTab('TOURS')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'TOURS' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Compass className="w-4 h-4" /> Tour & Chỗ trống ({mkt.tours.length})
        </button>
        <button type="button" onClick={() => setTab('TRIPS')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'TRIPS' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Car className="w-4 h-4" /> Chuyến đưa đón ({transferListings.length})
        </button>
        <button type="button" onClick={() => setTab('SERVICES')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'SERVICES' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <UtensilsCrossed className="w-4 h-4" /> F&B / Spa ({localServiceListings.length})
        </button>
      </div>

      {tab === 'VEHICLES' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Biển số</th>
                <th className="px-4 py-3 font-semibold">Dòng xe</th>
                <th className="px-4 py-3 font-semibold">Loại</th>
                <th className="px-4 py-3 font-semibold">Giá / ngày</th>
                <th className="px-4 py-3 font-semibold">Tiền cọc riêng</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mkt.vehicles.slice(0, 30).map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3 font-mono font-medium">{v.plateNumber}</td>
                  <td className="px-4 py-3 font-medium">{v.brand} {v.model} ({v.year})</td>
                  <td className="px-4 py-3">{v.category}</td>
                  <td className="px-4 py-3 tabular-nums">{formatCurrency(v.dailyRateVnd, currency)}</td>
                  <td className="px-4 py-3 tabular-nums text-amber-700">{formatCurrency(v.depositVnd, currency)}</td>
                  <td className="px-4 py-3 font-semibold">{v.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'TOURS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mkt.tours.slice(0, 16).map((tr) => (
            <div key={tr.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <div className="font-semibold text-sm">{tr.title}</div>
                <span className="font-mono text-xs text-slate-500">{tr.code}</span>
              </div>
              <div className="text-xs text-slate-500">{tr.durationLabel} · {formatCurrency(tr.priceAdultVnd, currency)} / người lớn</div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
                {tr.departures.slice(0, 3).map((d) => (
                  <div key={d.id} className="flex justify-between tabular-nums">
                    <span>{d.departureDate} · {d.startTime}</span>
                    <span className="font-medium">Đã đặt {d.bookedSeats}/{d.capacity} chỗ</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'TRIPS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {transferListings.map((tr) => (
            <div key={tr.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-semibold text-sm">{tr.title}</div>
              <div className="text-xs text-slate-500">{tr.city} · Giá: <span className="tabular-nums font-medium">{formatCurrency(tr.priceVnd, currency)}</span></div>
              <div className="text-xs text-[#0066FF] font-semibold">Chế độ nhận chuyến: Phản hồi nhanh tài xế (5 phút)</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'SERVICES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {localServiceListings.map((svc) => (
            <div key={svc.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm truncate">{svc.title}</span>
                <span className="text-[11px] font-medium text-slate-500">{svc.category}</span>
              </div>
              <div className="text-xs text-slate-500">{svc.city} · <span className="tabular-nums font-medium">{formatCurrency(svc.priceVnd, currency)}</span></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
