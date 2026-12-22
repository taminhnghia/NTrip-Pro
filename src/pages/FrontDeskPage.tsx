import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bike, KeyRound, LogOut, Plus, Receipt } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useAppStore } from '../stores/useAppStore';
import { useMegaStore } from '../stores/useMegaStore';
import { useMobilityStore } from '../stores/useMobilityStore';
import { todayIso } from '../utils/date';

type TabKey = 'ARRIVALS' | 'IN_HOUSE' | 'DEPARTURES' | 'PENDING';

export const FrontDeskPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const { reservations, rooms } = useScopedData();
  const performCheckIn = useAppStore((s) => s.performCheckIn);
  const performCheckOut = useAppStore((s) => s.performCheckOut);
  const pushToast = useAppStore((s) => s.pushToast);
  const { v14, hydrate } = useMobilityStore();
  const { hydrate: hydrateMega, transferToIndependentAccount } = useMegaStore();
  const [checkoutModalResId, setCheckoutModalResId] = useState<string | null>(null);

  useEffect(() => {
    void hydrate();
    void hydrateMega();
  }, [hydrate, hydrateMega]);

  const [tab, setTab] = useState<TabKey>('ARRIVALS');
  const today = todayIso();
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const activeRentalsByRes = useMemo(() => {
    const map = new Map<string, number>();
    for (const rent of v14?.rentals ?? []) {
      if (rent.reservationId && ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED'].includes(rent.status)) {
        map.set(rent.reservationId, (map.get(rent.reservationId) ?? 0) + 1);
      }
    }
    return map;
  }, [v14?.rentals]);

  const lists = useMemo(() => ({
    ARRIVALS: reservations.filter((r) => r.arrivalDate === today && (r.status === 'CONFIRMED' || r.status === 'PENDING')),
    IN_HOUSE: reservations.filter((r) => r.status === 'CHECKED_IN'),
    DEPARTURES: reservations.filter((r) => r.departureDate === today && r.status === 'CHECKED_IN'),
    PENDING: reservations.filter((r) => r.status === 'PENDING' || r.status === 'HELD'),
  }), [reservations, today]);

  const activeRows = lists[tab];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_front_desk')}
        subtitle={`Business date ${today} · Verify clean rooms & unreturned guest vehicles before check-out`}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => navigate(`/${locale}/app/vehicle-rentals`)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#0066FF]">
              <Bike className="w-3.5 h-3.5 text-[#0066FF]" /> Vehicle Rental
            </button>
            <button type="button" onClick={() => navigate(`/${locale}/reservations/new`)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700">
              <Plus className="w-3.5 h-3.5" /> Walk-in Booking
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
        {([
          ['ARRIVALS', `Arrivals (${lists.ARRIVALS.length})`],
          ['IN_HOUSE', `In-house (${lists.IN_HOUSE.length})`],
          ['DEPARTURES', `Departures (${lists.DEPARTURES.length})`],
          ['PENDING', `Pending (${lists.PENDING.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              tab === key ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left font-medium">Code</th>
                <th className="py-2.5 px-3 text-left font-medium">Guest</th>
                <th className="py-2.5 px-3 text-left font-medium">Room & HK</th>
                <th className="py-2.5 px-3 text-left font-medium">Stay</th>
                <th className="py-2.5 px-3 text-right font-medium">Balance</th>
                <th className="py-2.5 px-3 text-left font-medium">{t('status')}</th>
                <th className="py-2.5 px-3 text-right font-medium">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeRows.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-500">{t('no_data')}</td></tr>
              ) : (
                activeRows.map((r) => {
                  const rm = roomMap.get(r.physicalRoomId ?? '');
                  const activeRentalCount = activeRentalsByRes.get(r.id) ?? 0;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-mono-num">
                        <button type="button" onClick={() => navigate(`/${locale}/reservations/${r.id}`)} className="text-[#0066FF] hover:underline">
                          {r.reservationNumber}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{r.guestName}</div>
                        {activeRentalCount > 0 && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-3 h-3" /> {activeRentalCount} active vehicle(s)
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-semibold">{rm?.roomNumber ?? '—'}</span>
                          {rm && <StatusBadge status={rm.housekeepingStatus} compact />}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">{r.arrivalDate} → {r.departureDate}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium">{money(r.outstandingBalanceVnd)}</td>
                      <td className="py-2.5 px-3"><StatusBadge status={r.status} compact /></td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {(tab === 'ARRIVALS' || tab === 'PENDING') && (
                          <button
                            type="button"
                            onClick={() => {
                              const out = performCheckIn(r.id);
                              pushToast(out.ok ? 'success' : 'error', out.message);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0D9488] text-white font-semibold hover:opacity-90"
                          >
                            <KeyRound className="w-3 h-3" /> Check-in
                          </button>
                        )}
                        {(tab === 'IN_HOUSE' || tab === 'DEPARTURES') && (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/${locale}/app/vehicle-rentals?reservationId=${r.id}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:border-[#0066FF]"
                              title="Rent vehicle for guest"
                            >
                              <Bike className="w-3 h-3 text-[#0066FF]" /> Rent
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/${locale}/app/guest-folios?reservationId=${r.id}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:border-[#0066FF]"
                              title="Open guest folio"
                            >
                              <Receipt className="w-3 h-3 text-[#0066FF]" /> Folio
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (activeRentalCount > 0) {
                                  setCheckoutModalResId(r.id);
                                  return;
                                }
                                const out = performCheckOut(r.id);
                                pushToast(out.ok ? 'success' : 'error', out.message);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#10233F] text-white font-semibold hover:opacity-90"
                            >
                              <LogOut className="w-3 h-3" /> Check-out
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {checkoutModalResId && (() => {
        const res = reservations.find((x) => x.id === checkoutModalResId);
        if (!res) return null;
        const linkedRentals = (v14?.rentals ?? []).filter(
          (rent) => rent.reservationId === res.id && ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED'].includes(rent.status),
        );
        const totalDepositHeld = linkedRentals.reduce((s, x) => s + x.depositCollectedVnd, 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 max-w-lg w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Checkout Coordination (Modes A / B / C)</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {res.guestName} ({res.reservationNumber}) still has <strong>{linkedRentals.length}</strong> active vehicle rental(s).
                  </p>
                </div>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutModalResId(null);
                    navigate(`/${locale}/app/vehicle-returns?reservationId=${res.id}`);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition"
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">Mode A — Return & Settle All First</div>
                  <div className="text-xs text-slate-500 mt-0.5">Open Vehicle Returns to inspect, settle deposit, and close rentals before room check-out.</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const out = performCheckOut(res.id);
                    setCheckoutModalResId(null);
                    pushToast(out.ok ? 'success' : 'error', out.ok ? `Mode B: Checked out room while keeping ${linkedRentals.length} rental(s) active.` : out.message);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500 transition"
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">Mode B — Check Out Room, Keep Rental Active</div>
                  <div className="text-xs text-slate-500 mt-0.5">Close the room stay today; active vehicle rental remains open and linked to this reservation.</div>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await transferToIndependentAccount({
                      sourceReservationId: res.id,
                      guestName: res.guestName,
                      guestPhone: res.guestPhone || '',
                      propertyId: res.propertyId,
                      companyId: res.companyId,
                      transferredServiceIds: linkedRentals.map((x) => x.id),
                      balanceDueVnd: res.outstandingBalanceVnd,
                      depositHeldVnd: totalDepositHeld,
                    });
                    const out = performCheckOut(res.id);
                    setCheckoutModalResId(null);
                    pushToast(out.ok ? 'success' : 'error', out.ok ? `Mode C: Transferred ${linkedRentals.length} service(s) to Independent Guest Account & checked out.` : out.message);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 transition"
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">Mode C — Transfer to Independent Guest Account</div>
                  <div className="text-xs text-slate-500 mt-0.5">Move remaining rentals & {money(totalDepositHeld)} deposit into an independent post-stay account.</div>
                </button>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutModalResId(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
