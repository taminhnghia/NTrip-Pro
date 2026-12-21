import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Plus, Users, Wrench } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppStore } from '../../stores/useAppStore';
import { useMobilityStore } from '../../stores/useMobilityStore';
import { formatCurrency } from '../../utils/currency';

interface FleetOperationsPageProps {
  mode: 'CALENDAR' | 'OWNERS' | 'MAINTENANCE' | 'EXPENSES';
}

export function FleetOperationsPage({ mode }: FleetOperationsPageProps) {
  const { db, currency, selectedPropertyId, pushToast, activeUserId } = useAppStore();
  const currentUser = db?.employees.find((e) => e.id === activeUserId);
  const { v14, hydrate, scheduleMaintenance, completeMaintenance, addExpense, generateOwnerSettlement } = useMobilityStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const [expVehicleId, setExpVehicleId] = useState('');
  const [expCategory, setExpCategory] = useState<'MAINTENANCE' | 'FUEL' | 'CLEANING' | 'REPAIR'>('FUEL');
  const [expAmount, setExpAmount] = useState(150000);
  const [expDesc, setExpDesc] = useState('');

  const [maintVehicleId, setMaintVehicleId] = useState('');
  const [maintDesc, setMaintDesc] = useState('Scheduled oil & brake check');
  const [maintCost, setMaintCost] = useState(350000);

  const selectedPropId = selectedPropertyId && selectedPropertyId !== 'ALL' ? selectedPropertyId : undefined;
  const vehicles = useMemo(
    () => (v14?.fleetVehicles ?? []).filter((v) => v.active && (!selectedPropId || v.propertyId === selectedPropId)),
    [v14?.fleetVehicles, selectedPropId],
  );
  const vehicleMap = useMemo(() => new Map((v14?.fleetVehicles ?? []).map((v) => [v.id, v])), [v14?.fleetVehicles]);

  if (!v14) return null;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() + i * 86400000);
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          mode === 'CALENDAR'
            ? 'Fleet Calendar & Timeline'
            : mode === 'OWNERS'
              ? 'Vehicle Owners & Agreements'
              : mode === 'MAINTENANCE'
                ? 'Fleet Maintenance & Conflicts'
                : 'Fleet Expenses'
        }
        subtitle={`${vehicles.length} vehicles · Live schedule, third-party revenue models, maintenance conflict alerts & operating costs`}
      />

      {mode === 'CALENDAR' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold min-w-[180px]"><Calendar className="w-3.5 h-3.5 inline mr-1" /> Vehicle</th>
                {days.map((d) => (
                  <th key={d} className="px-3 py-3 font-semibold text-center tabular-nums">{d.slice(5)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {vehicles.slice(0, 28).map((v) => {
                const vRentals = v14.rentals.filter((r) => r.vehicleId === v.id && !['CANCELLED', 'REJECTED', 'NO_SHOW'].includes(r.status));
                const vMaint = v14.maintenanceRecords.filter((m) => m.vehicleId === v.id && m.status !== 'CANCELLED' && m.status !== 'COMPLETED');
                return (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold">{v.brand} {v.model}</div>
                      <div className="text-[11px] font-mono text-slate-500">{v.registrationPlate}</div>
                    </td>
                    {days.map((day) => {
                      const hasMaint = vMaint.some((m) => m.startDate.slice(0, 10) <= day && m.endDate.slice(0, 10) >= day);
                      const rental = vRentals.find((r) => r.pickupAt.slice(0, 10) <= day && r.returnAt.slice(0, 10) >= day);
                      return (
                        <td key={day} className="px-2 py-2 text-center">
                          {hasMaint ? (
                            <span className="inline-block w-full py-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold text-[10px]">MAINT</span>
                          ) : rental ? (
                            <span className={`inline-block w-full py-1 rounded font-semibold text-[10px] ${rental.status === 'RETURN_OVERDUE' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 dark:bg-blue-950/60 text-[#0066FF]'}`}>
                              {rental.status === 'RETURN_OVERDUE' ? 'OVERDUE' : 'BOOKED'}
                            </span>
                          ) : (
                            <span className="inline-block w-full py-1 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 text-[10px]">FREE</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'OWNERS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {v14.fleetOwners.map((owner) => {
            const agr = v14.managementAgreements.find((a) => a.ownerId === owner.id);
            return (
              <div key={owner.id} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5"><Users className="w-4 h-4 text-[#0066FF]" /> {owner.name}</div>
                    <div className="text-slate-500">{owner.ownerType} · {owner.phone} · {owner.bankAccountLabel}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await generateOwnerSettlement(owner.id, '2026-12');
                      pushToast(res.ok ? 'success' : 'error', res.ok ? `Generated settlement for ${owner.name}` : (res.error ?? 'Error'));
                    }}
                    className="px-2.5 py-1 rounded bg-[#0066FF] text-white font-semibold shrink-0"
                  >
                    Settle
                  </button>
                </div>
                {agr && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
                    <div><span className="text-slate-500 block">Revenue Model</span><span className="font-semibold">{agr.revenueModel.replace(/_/g, ' ')}</span></div>
                    <div><span className="text-slate-500 block">Vehicles</span><span className="font-semibold tabular-nums">{agr.vehicleIds.length} units</span></div>
                    <div><span className="text-slate-500 block">Owner Share</span><span className="tabular-nums">{agr.ownerSharePercent}%</span></div>
                    <div><span className="text-slate-500 block">Fixed Lease / Fee</span><span className="tabular-nums">{formatCurrency(agr.fixedMonthlyLeaseVnd || agr.fixedMonthlyFeeVnd, currency)}</span></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {mode === 'MAINTENANCE' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-end text-xs">
            <label className="flex-1 min-w-[180px] space-y-1">
              <span className="text-slate-500">Vehicle</span>
              <select value={maintVehicleId || vehicles[0]?.id || ''} onChange={(e) => setMaintVehicleId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {vehicles.slice(0, 40).map((v) => <option key={v.id} value={v.id}>{v.registrationPlate} — {v.brand} {v.model}</option>)}
              </select>
            </label>
            <label className="flex-1 min-w-[200px] space-y-1">
              <span className="text-slate-500">Description</span>
              <input value={maintDesc} onChange={(e) => setMaintDesc(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="w-36 space-y-1">
              <span className="text-slate-500">Cost (VND)</span>
              <input type="number" value={maintCost} onChange={(e) => setMaintCost(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <button
              type="button"
              onClick={async () => {
                const v = vehicleMap.get(maintVehicleId || vehicles[0]?.id || '');
                if (!v) return;
                const res = await scheduleMaintenance({
                  companyId: v.companyId,
                  propertyId: v.propertyId,
                  vehicleId: v.id,
                  maintenanceType: 'SCHEDULED',
                  description: maintDesc,
                  startDate: new Date().toISOString(),
                  endDate: new Date(Date.now() + 24 * 3600000).toISOString(),
                  odometerAtServiceKm: v.odometerKm,
                  costVnd: maintCost,
                  downtimeHours: 24,
                  status: 'IN_PROGRESS',
                });
                pushToast(res.conflicts.length > 0 ? 'error' : 'success', res.conflicts.length > 0 ? `Scheduled with ${res.conflicts.length} booking conflict(s)! Reassign vehicle.` : `Scheduled maintenance for ${v.registrationPlate}`);
              }}
              className="h-9 px-4 rounded-lg bg-[#0066FF] text-white font-semibold inline-flex items-center gap-1"
            >
              <Wrench className="w-3.5 h-3.5" /> Schedule
            </button>
          </div>

          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Type & Work</th>
                  <th className="px-4 py-3 font-semibold">Cost</th>
                  <th className="px-4 py-3 font-semibold">Conflicts</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {v14.maintenanceRecords.map((m) => {
                  const v = vehicleMap.get(m.vehicleId);
                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold">{v?.registrationPlate ?? m.vehicleId}</td>
                      <td className="px-4 py-2.5">{m.maintenanceType} — {m.description}</td>
                      <td className="px-4 py-2.5 tabular-nums">{formatCurrency(m.costVnd, currency)}</td>
                      <td className="px-4 py-2.5">
                        {m.hasRentalConflict ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold"><AlertTriangle className="w-3 h-3" /> {m.conflictRentalIds.length} conflict</span>
                        ) : (
                          <span className="text-emerald-600">Clear</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-semibold">{m.status}</td>
                      <td className="px-4 py-2.5 text-right">
                        {m.status !== 'COMPLETED' && (
                          <button type="button" onClick={() => void completeMaintenance(m.id)} className="inline-flex items-center gap-1 text-emerald-600 font-semibold hover:underline">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'EXPENSES' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-end text-xs">
            <label className="flex-1 min-w-[160px] space-y-1">
              <span className="text-slate-500">Vehicle</span>
              <select value={expVehicleId || vehicles[0]?.id || ''} onChange={(e) => setExpVehicleId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {vehicles.slice(0, 40).map((v) => <option key={v.id} value={v.id}>{v.registrationPlate} — {v.model}</option>)}
              </select>
            </label>
            <label className="w-36 space-y-1">
              <span className="text-slate-500">Category</span>
              <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as 'MAINTENANCE' | 'FUEL' | 'CLEANING' | 'REPAIR')} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="FUEL">Fuel</option>
                <option value="CLEANING">Cleaning</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="REPAIR">Repair</option>
              </select>
            </label>
            <label className="w-36 space-y-1">
              <span className="text-slate-500">Amount (VND)</span>
              <input type="number" value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="flex-1 min-w-[180px] space-y-1">
              <span className="text-slate-500">Description</span>
              <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Receipt note..." className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <button
              type="button"
              onClick={async () => {
                const v = vehicleMap.get(expVehicleId || vehicles[0]?.id || '');
                if (!v) return;
                await addExpense({
                  companyId: v.companyId,
                  propertyId: v.propertyId,
                  vehicleId: v.id,
                  category: expCategory,
                  amountVnd: expAmount,
                  description: expDesc || `${expCategory} expense`,
                  incurredAt: new Date().toISOString(),
                  recordedBy: currentUser?.fullName ?? 'Staff',
                });
                pushToast('success', 'Recorded vehicle expense');
                setExpDesc('');
              }}
              className="h-9 px-4 rounded-lg bg-[#0066FF] text-white font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {v14.expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 tabular-nums">{e.incurredAt.slice(0, 10)}</td>
                    <td className="px-4 py-2.5 font-mono">{vehicleMap.get(e.vehicleId)?.registrationPlate ?? e.vehicleId}</td>
                    <td className="px-4 py-2.5 font-semibold">{e.category}</td>
                    <td className="px-4 py-2.5">{e.description}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatCurrency(e.amountVnd, currency)}</td>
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
