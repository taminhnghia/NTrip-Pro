import React, { useEffect, useState } from 'react';
import {
  Bus,
  Compass,
  Package,
  Ticket,
  Users,
  TrendingUp,
} from 'lucide-react';
import { calculateAssetProfitability } from '../../services/phase03Service';
import { computeTourProfitability, validateAgencyAgreementForBooking } from '../../services/phase04_05Service';
import { useMegaStore } from '../../stores/useMegaStore';
import type { DispatchStatus } from '../../types/mega';

type TabKey = 'equipment' | 'tours' | 'tickets' | 'departures' | 'dispatch' | 'agencies';

export const EquipmentToursPage: React.FC = () => {
  const { mega, hydrate, issueEquipment, returnEquipment, issueTicket, redeemTicket, bookDepartureSeats, updateDispatchStatus } = useMegaStore();
  const [tab, setTab] = useState<TabKey>('equipment');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [ticketGuest, setTicketGuest] = useState('Nguyễn Minh Anh');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  if (!mega) return <div className="p-6 text-sm text-slate-500">Loading Equipment & Tours Hub...</div>;

  const tabs: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'equipment', label: `Equipment (${mega.equipmentAssets.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'tours', label: `Tours (${mega.tourProducts.length})`, icon: <Compass className="w-4 h-4" /> },
    { id: 'tickets', label: `Tickets (${mega.issuedTickets.length})`, icon: <Ticket className="w-4 h-4" /> },
    { id: 'departures', label: `Departures & P&L (${mega.departures.length})`, icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'dispatch', label: `Driver Dispatch (${mega.dispatches.length})`, icon: <Bus className="w-4 h-4" /> },
    { id: 'agencies', label: `Agencies (${mega.agencyAgreements.length})`, icon: <Users className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Equipment, Tours, Tickets & Dispatch Hub</h1>
        <p className="text-sm text-slate-500">Phase 03, 04 & 05 — Serialized/quantity equipment, atomic packages, tour desk, QR attraction tickets (DEMO labeled), departures, guides, driver dispatch & break-even P&L.</p>
      </div>

      {banner && (
        <div className={`px-4 py-3 rounded-xl text-sm font-medium ${banner.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {banner.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium ${
              tab === t.id ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'equipment' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mega.equipmentPackages.map((pkg) => (
              <div key={pkg.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="font-bold text-slate-900 dark:text-white">{pkg.name}</div>
                <div className="text-xs text-slate-500 mt-1">Code: {pkg.code} • Daily: {pkg.dailyRateVnd.toLocaleString('en-US')} ₫ • Deposit: {pkg.depositVnd.toLocaleString('en-US')} ₫</div>
                <div className="text-xs text-slate-400 mt-2">Atomic package: {pkg.components.length} components validated together before confirming.</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Avail / Total</th>
                  <th className="px-4 py-3 text-right">Daily Rate</th>
                  <th className="px-4 py-3 text-right">ROI</th>
                  <th className="px-4 py-3">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.equipmentAssets.slice(0, 18).map((a) => {
                  const prof = calculateAssetProfitability(a);
                  return (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium">{a.name}</div>
                        <div className="text-xs text-slate-400 font-mono">{a.assetCode}{a.serialNumber ? ` • ${a.serialNumber}` : ''}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{a.trackingMode}</td>
                      <td className="px-4 py-3 text-right">{a.availableQuantity} / {a.totalQuantity}</td>
                      <td className="px-4 py-3 text-right">{a.dailyRateVnd.toLocaleString('en-US')} ₫</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600">{prof.roiPercent}%</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${a.condition === 'NEEDS_REPAIR' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{a.condition}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h3 className="font-bold text-sm mb-3">Active Equipment Rentals</h3>
            {mega.equipmentRentals.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-slate-100 dark:border-slate-800 text-sm">
                <div><span className="font-semibold">{r.rentalNumber}</span> — {r.guestName} ({r.status})</div>
                <div className="flex gap-2">
                  {r.status !== 'ISSUED' && r.status !== 'RETURNED' && (
                    <button onClick={async () => { const res = await issueEquipment(r.id); flash(res.ok ? 'ok' : 'err', res.ok ? 'Issued equipment' : res.error || 'Error'); }} className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs">Issue</button>
                  )}
                  {(r.status === 'ISSUED' || r.status === 'PARTIAL_RETURN') && (
                    <button onClick={async () => { const res = await returnEquipment(r.id, r.items[0].assetId, 1, 0); flash(res.ok ? 'ok' : 'err', res.ok ? 'Returned item cleanly' : res.error || 'Error'); }} className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs">Return 1 Unit</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tours' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tour</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Kind</th>
                <th className="px-4 py-3 text-right">Adult Retail</th>
                <th className="px-4 py-3 text-right">Supplier Cost</th>
                <th className="px-4 py-3 text-right">Hotel Comm.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.tourProducts.slice(0, 20).map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-medium">{t.name}</td>
                  <td className="px-4 py-3">{t.destination}</td>
                  <td className="px-4 py-3 text-xs">{t.kind}</td>
                  <td className="px-4 py-3 text-right font-semibold">{t.retailPriceAdultVnd.toLocaleString('en-US')} ₫</td>
                  <td className="px-4 py-3 text-right text-slate-500">{t.supplierCostAdultVnd.toLocaleString('en-US')} ₫</td>
                  <td className="px-4 py-3 text-right text-emerald-600">{t.hotelCommissionPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 font-medium">
            Notice: All attraction QR tickets issued in this workspace are explicitly marked <strong>DEMO_TICKET</strong> (no real third-party theme park barcode connection).
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Guest Name</label>
              <input value={ticketGuest} onChange={(e) => setTicketGuest(e.target.value)} className="px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <button
              onClick={async () => {
                const prod = mega.attractionProducts[0];
                const res = await issueTicket(prod.id, ticketGuest, '2026-12-21');
                flash(res.ok ? 'ok' : 'err', res.ok ? `Issued DEMO ticket ${res.ticketNumber}` : res.error || 'Error');
              }}
              className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium"
            >
              + Issue Demo Attraction Ticket
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ticket #</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">QR Label</th>
                  <th className="px-4 py-3">Uses</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.issuedTickets.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono text-xs">{t.ticketNumber}</td>
                    <td className="px-4 py-3">{t.guestName}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">{t.isDemoTicket ? 'DEMO QR' : 'LIVE QR'}</span>
                    </td>
                    <td className="px-4 py-3">{t.usesUsed} / {t.maxUses}</td>
                    <td className="px-4 py-3 font-semibold text-xs">{t.status}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={async () => {
                          const r = await redeemTicket(t.id, 'Gate Scanner Staff');
                          flash(r.ok ? 'ok' : 'err', r.ok ? `Redeemed ${t.ticketNumber}` : r.error || 'Blocked');
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded text-xs"
                      >
                        Validate / Redeem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'departures' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Departure</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Seats</th>
                <th className="px-4 py-3 text-right">Break-even</th>
                <th className="px-4 py-3 text-right">Est. Profit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Book</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.departures.slice(0, 18).map((d) => {
                const tour = mega.tourProducts.find((t) => t.id === d.tourProductId) || mega.tourProducts[0];
                const guide = mega.guides.find((g) => g.id === d.assignedGuideId);
                const pnl = computeTourProfitability({ tour, departure: d, expenses: mega.tourExpenses, guide });
                return (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium">{d.departureCode}</td>
                    <td className="px-4 py-3">{d.departureDate} {d.departureTime}</td>
                    <td className="px-4 py-3 text-right">{d.confirmedParticipants} / {d.capacity}</td>
                    <td className="px-4 py-3 text-right">{pnl.breakEvenParticipants} pax</td>
                    <td className={`px-4 py-3 text-right font-semibold ${pnl.actualProfitVnd >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{pnl.actualProfitVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-xs font-semibold">{d.status}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={async () => {
                          const r = await bookDepartureSeats(d.id, 2);
                          flash(r.ok ? 'ok' : 'err', r.ok ? `Reserved 2 seats on ${d.departureCode}` : r.error || 'Overselling blocked');
                        }}
                        className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs"
                      >
                        +2 Seats
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'dispatch' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <div className="px-4 py-2 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800">
            Status-based dispatch tracking (no simulated GPS live map tracking claimed).
          </div>
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Dispatch #</th>
                <th className="px-4 py-3">Guest / Route</th>
                <th className="px-4 py-3">Flight</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Advance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.dispatches.slice(0, 15).map((dp) => (
                <tr key={dp.id}>
                  <td className="px-4 py-3 font-mono text-xs">{dp.dispatchNumber}</td>
                  <td className="px-4 py-3">{dp.guestName} — {dp.pickupLocation} → {dp.dropoffLocation}</td>
                  <td className="px-4 py-3 font-mono text-xs">{dp.flightRef ?? '—'}</td>
                  <td className="px-4 py-3 text-right">{dp.customerPriceVnd.toLocaleString('en-US')} ₫</td>
                  <td className="px-4 py-3 text-xs font-semibold">{dp.status}</td>
                  <td className="px-4 py-3">
                    {dp.status !== 'COMPLETED' && dp.status !== 'CANCELLED' && (
                      <button
                        onClick={async () => {
                          const order: DispatchStatus[] = ['REQUESTED', 'ASSIGNED', 'DRIVER_CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'PASSENGER_ON_BOARD', 'COMPLETED'];
                          const idx = order.indexOf(dp.status);
                          const next = order[Math.min(order.length - 1, Math.max(0, idx + 1))];
                          const r = await updateDispatchStatus(dp.id, next);
                          flash(r.ok ? 'ok' : 'err', r.ok ? `${dp.dispatchNumber} → ${next}` : r.error || 'Error');
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded text-xs"
                      >
                        Next Step
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'agencies' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {mega.agencyAgreements.map((ag) => {
            const check = validateAgencyAgreementForBooking(ag);
            return (
              <div key={ag.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">{ag.agencyName}</div>
                <div className="text-xs text-slate-500">{ag.agencyType} • Commission: {ag.commissionPercent}%</div>
                <div className="text-xs">Credit Limit: {ag.creditLimitVnd.toLocaleString('en-US')} ₫</div>
                <div className={`text-xs font-semibold ${check.allowed ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {check.allowed ? '✓ Eligible for new bookings' : `✕ ${check.reason}`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EquipmentToursPage;
