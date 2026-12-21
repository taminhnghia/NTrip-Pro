import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Bike, CheckCircle2, ClipboardCheck, Printer, RotateCcw, Split, X } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { SafeImage } from '../../components/common/SafeImage';
import { allocateHybridFleet } from '../../services/fleetService';
import { calculateFlexibleRentalPricing, calculateLateReturnFee } from '../../services/rentalPricingService';
import { useAppStore } from '../../stores/useAppStore';
import { useMobilityStore } from '../../stores/useMobilityStore';
import type { FolioPaymentOption, MobilityRentalRecord, RentalBillingMode } from '../../types/v14';
import { formatCurrency } from '../../utils/currency';

interface VehicleRentalsPageProps {
  mode: 'RENTALS' | 'HANDOVER' | 'RETURNS';
}

const BILLING_MODES: RentalBillingMode[] = [
  'HOURLY',
  'HALF_DAY',
  'CALENDAR_DAY',
  'PER_24H',
  'OVERNIGHT',
  'WEEKLY',
  'MONTHLY',
  'CUSTOM',
];

export function VehicleRentalsPage({ mode }: VehicleRentalsPageProps) {
  const [params] = useSearchParams();
  const initialResId = params.get('reservationId') ?? '';
  const { db, currency, activeUserId, selectedPropertyId: rawPropId, pushToast } = useAppStore();
  const currentUser = db?.employees.find((e) => e.id === activeUserId);
  const { v14, hydrate, createRental, transitionRentalStatus, submitHandover, submitReturn, resolveDispute } = useMobilityStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const [customerType, setCustomerType] = useState<'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER'>(initialResId ? 'IN_HOUSE_GUEST' : 'WALK_IN_CUSTOMER');
  const [reservationId, setReservationId] = useState(initialResId);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('0909123456');
  const [vehicleId, setVehicleId] = useState('');
  const [billingMode, setBillingMode] = useState<RentalBillingMode>('PER_24H');
  const [paymentOption, setPaymentOption] = useState<FolioPaymentOption>(initialResId ? 'CHARGE_TO_ROOM' : 'PAY_NOW');
  const [pickupAt, setPickupAt] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [returnAt, setReturnAt] = useState(() => new Date(Date.now() + 49 * 3600000).toISOString().slice(0, 16));
  const [deliveryRequested, setDeliveryRequested] = useState(false);
  const [separateConfirmed, setSeparateConfirmed] = useState(false);
  const [quantityNeeded, setQuantityNeeded] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showWizard, setShowWizard] = useState(Boolean(initialResId));

  // Handover / Return modal state
  const [handoverTarget, setHandoverTarget] = useState<MobilityRentalRecord | null>(null);
  const [hoOdo, setHoOdo] = useState(0);
  const [hoHelmets, setHoHelmets] = useState(2);
  const [hoKeys, setHoKeys] = useState(1);
  const [hoDamage, setHoDamage] = useState('None');

  const [returnTarget, setReturnTarget] = useState<MobilityRentalRecord | null>(null);
  const [retOdo, setRetOdo] = useState(0);
  const [retDamage, setRetDamage] = useState('');
  const [retDeduct, setRetDeduct] = useState(0);

  const selectedPropertyId =
    rawPropId && rawPropId !== 'ALL'
      ? rawPropId
      : db?.properties[0]?.id ?? '';

  const inHouseReservations = useMemo(
    () => (db?.reservations ?? []).filter((r) => r.status === 'CHECKED_IN' || r.status === 'CONFIRMED'),
    [db?.reservations],
  );

  const selectedReservation = inHouseReservations.find((r) => r.id === reservationId);

  const vehicles = useMemo(
    () => (v14?.fleetVehicles ?? []).filter((v) => v.active && (!selectedPropertyId || v.propertyId === selectedPropertyId)),
    [v14?.fleetVehicles, selectedPropertyId],
  );

  const availableVehicles = useMemo(
    () => vehicles.filter((v) => v.operationalStatus === 'AVAILABLE'),
    [vehicles],
  );

  const selectedVehicle = availableVehicles.find((v) => v.id === vehicleId) ?? availableVehicles[0];

  const pricingPreview = useMemo(() => {
    if (!selectedVehicle) return null;
    const rule = v14?.pricingRules.find((r) => r.propertyId === selectedVehicle.propertyId);
    return calculateFlexibleRentalPricing({
      vehicle: selectedVehicle,
      pickupAt: new Date(pickupAt).toISOString(),
      returnAt: new Date(returnAt).toISOString(),
      billingMode,
      customerType,
      pricingRule: rule,
      deliveryRequested,
    });
  }, [selectedVehicle, v14?.pricingRules, pickupAt, returnAt, billingMode, customerType, deliveryRequested]);

  const hybridProposal = useMemo(() => {
    if (!selectedVehicle || !v14 || quantityNeeded <= 1) return null;
    return allocateHybridFleet({
      vehicles: v14.fleetVehicles,
      rentals: v14.rentals,
      maintenanceRecords: v14.maintenanceRecords,
      providers: v14.providerRelationships,
      propertyId: selectedVehicle.propertyId,
      category: selectedVehicle.vehicleCategory,
      quantityRequested: quantityNeeded,
      pickupAt: new Date(pickupAt).toISOString(),
      returnAt: new Date(returnAt).toISOString(),
      referenceRetailDailyVnd: selectedVehicle.dailyRateVnd,
      durationDays: pricingPreview?.durationUnits ?? 1,
    });
  }, [selectedVehicle, v14, quantityNeeded, pickupAt, returnAt, pricingPreview]);

  const scopedRentals = useMemo(() => {
    const all = (v14?.rentals ?? []).filter((r) => !selectedPropertyId || r.propertyId === selectedPropertyId);
    if (mode === 'HANDOVER') {
      return all.filter((r) => ['CONFIRMED', 'READY_FOR_HANDOVER', 'PENDING_CONFIRMATION'].includes(r.status));
    }
    if (mode === 'RETURNS') {
      return all.filter((r) => ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED', 'RETURNED'].includes(r.status));
    }
    return statusFilter === 'ALL' ? all : all.filter((r) => r.status === statusFilter);
  }, [v14?.rentals, selectedPropertyId, mode, statusFilter]);

  const vehicleMap = useMemo(() => new Map((v14?.fleetVehicles ?? []).map((v) => [v.id, v])), [v14?.fleetVehicles]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    const res = await createRental({
      propertyId: selectedVehicle.propertyId,
      companyId: selectedVehicle.companyId,
      vehicleId: selectedVehicle.id,
      customerType,
      guestId: selectedReservation?.guestId,
      guestName: customerType === 'IN_HOUSE_GUEST' && selectedReservation ? selectedReservation.guestName : guestName.trim(),
      guestPhone: guestPhone.trim(),
      reservationId: customerType === 'IN_HOUSE_GUEST' ? selectedReservation?.id : undefined,
      roomNumber: customerType === 'IN_HOUSE_GUEST' ? db?.physicalRooms.find((rm) => rm.id === selectedReservation?.physicalRoomId)?.roomNumber : undefined,
      pickupAt: new Date(pickupAt).toISOString(),
      returnAt: new Date(returnAt).toISOString(),
      pickupLocation: deliveryRequested ? 'Hotel Lobby' : 'Mobility Desk',
      returnLocation: 'Mobility Desk',
      billingMode,
      paymentOption,
      deliveryRequested,
      separateSettlementConfirmed: separateConfirmed,
      expectedCheckoutTime: selectedReservation?.departureDate,
      createdBy: currentUser?.fullName ?? 'Front Desk',
    });
    if (!res.ok) {
      pushToast('error', res.error ?? 'Failed to create rental');
      return;
    }
    pushToast('success', `Created rental ${res.rental?.rentalNumber}`);
    setShowWizard(false);
  };

  const title =
    mode === 'HANDOVER'
      ? 'Vehicle Handover Queue'
      : mode === 'RETURNS'
        ? 'Vehicle Returns & Disputes'
        : 'Vehicle Rentals';

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={`${scopedRentals.length} records · Full 16-status workflow, hybrid fleet split, checklists & separate deposit ledger`}
        actions={
          <div className="flex items-center gap-2 no-print">
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            {mode === 'RENTALS' && (
              <button type="button" onClick={() => setShowWizard((s) => !s)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white text-xs font-semibold">
                <Bike className="w-3.5 h-3.5" /> {showWizard ? 'Hide Wizard' : 'New Rental'}
              </button>
            )}
          </div>
        }
      />

      {showWizard && mode === 'RENTALS' && (
        <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">New Vehicle Rental Wizard</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button type="button" onClick={() => { setCustomerType('IN_HOUSE_GUEST'); setPaymentOption('CHARGE_TO_ROOM'); }} className={`px-3 py-1 rounded font-medium ${customerType === 'IN_HOUSE_GUEST' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}>In-house Guest</button>
              <button type="button" onClick={() => { setCustomerType('WALK_IN_CUSTOMER'); setPaymentOption('PAY_NOW'); }} className={`px-3 py-1 rounded font-medium ${customerType === 'WALK_IN_CUSTOMER' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}>Walk-in Customer</button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {customerType === 'IN_HOUSE_GUEST' ? (
              <label className="space-y-1">
                <span className="text-slate-500">Checked-in Reservation *</span>
                <select required value={reservationId} onChange={(e) => setReservationId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">Select guest stay...</option>
                  {inHouseReservations.map((r) => (
                    <option key={r.id} value={r.id}>{r.reservationNumber} — {r.guestName} ({r.arrivalDate}→{r.departureDate})</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="space-y-1">
                <span className="text-slate-500">Customer Name *</span>
                <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            )}
            <label className="space-y-1">
              <span className="text-slate-500">Phone *</span>
              <input required value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Vehicle * ({availableVehicles.length} ready)</span>
              <select required value={selectedVehicle?.id ?? ''} onChange={(e) => setVehicleId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {availableVehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.registrationPlate} — {v.brand} {v.model} ({formatCurrency(v.dailyRateVnd, currency)}/d · {v.ownershipType})</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Pickup Time</span>
              <input type="datetime-local" value={pickupAt} onChange={(e) => setPickupAt(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Return Time</span>
              <input type="datetime-local" value={returnAt} onChange={(e) => setReturnAt(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Billing Mode</span>
              <select value={billingMode} onChange={(e) => setBillingMode(e.target.value as RentalBillingMode)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {BILLING_MODES.map((m) => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Payment Option</span>
              <select value={paymentOption} onChange={(e) => setPaymentOption(e.target.value as FolioPaymentOption)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="PAY_NOW">Pay Now</option>
                {customerType === 'IN_HOUSE_GUEST' && <option value="CHARGE_TO_ROOM">Charge to Room Folio</option>}
                {customerType === 'IN_HOUSE_GUEST' && <option value="PAY_AT_CHECKOUT">Pay at Checkout</option>}
                <option value="PAY_TO_PARTNER">Pay to Partner</option>
                <option value="SPLIT_PAYMENT">Split Payment</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Fleet Quantity (Hybrid Split)</span>
              <input type="number" min={1} max={15} value={quantityNeeded} onChange={(e) => setQuantityNeeded(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <div className="flex flex-col justify-end gap-1.5">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={deliveryRequested} onChange={(e) => setDeliveryRequested(e.target.checked)} /> Delivery to lobby/address</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={separateConfirmed} onChange={(e) => setSeparateConfirmed(e.target.checked)} /> Confirm separate post-checkout settlement</label>
            </div>
          </div>

          {hybridProposal && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs flex items-center gap-2">
              <Split className="w-4 h-4 text-[#0066FF] shrink-0" />
              <span>
                Hybrid Proposal for {hybridProposal.totalRequested} vehicles: <strong>{hybridProposal.internalCount} internal</strong> + <strong>{hybridProposal.externalCount} external partner</strong>
                {hybridProposal.unfulfilledCount > 0 ? ` (${hybridProposal.unfulfilledCount} short)` : ''}.
              </span>
            </div>
          )}

          {pricingPreview && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-semibold">{pricingPreview.durationUnits} × {pricingPreview.unitLabel} · {pricingPreview.billingModeExplanation}</div>
                {pricingPreview.guestDiscountVnd > 0 && <div className="text-emerald-600">In-house guest discount: -{formatCurrency(pricingPreview.guestDiscountVnd, currency)}</div>}
              </div>
              <div className="flex items-center gap-5 tabular-nums">
                <div><span className="text-slate-500 block">Rental Revenue</span><span className="font-bold text-sm">{formatCurrency(pricingPreview.rentalRevenueSubtotalVnd, currency)}</span></div>
                <div><span className="text-slate-500 block">Refundable Deposit</span><span className="font-bold text-sm text-amber-700">{formatCurrency(pricingPreview.refundableDepositVnd, currency)}</span></div>
                <button type="submit" className="h-9 px-4 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white font-semibold">Confirm Rental</button>
              </div>
            </div>
          )}
        </form>
      )}

      {mode === 'RENTALS' && (
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'CONFIRMED', 'PENDING_CONFIRMATION', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED', 'COMPLETED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${statusFilter === st ? 'bg-[#10233F] text-white border-[#10233F]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'}`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Rental #</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Vehicle</th>
              <th className="px-4 py-3 font-semibold">Window</th>
              <th className="px-4 py-3 font-semibold">Revenue</th>
              <th className="px-4 py-3 font-semibold">Deposit</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {scopedRentals.slice(0, 60).map((r) => {
              const veh = vehicleMap.get(r.vehicleId);
              return (
                <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono font-semibold">{r.rentalNumber}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{r.guestName}</div>
                    <div className="text-[11px] text-slate-500">{r.customerType === 'IN_HOUSE_GUEST' ? `Room ${r.roomNumber ?? '—'}` : 'Walk-in'}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{veh ? `${veh.brand} ${veh.model}` : r.vehicleId}</div>
                    <div className="text-[11px] font-mono text-slate-500">{veh?.registrationPlate} · {r.ownershipType.replace(/_/g, ' ')}</div>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-[11px]">
                    <div>{r.pickupAt.slice(0, 16).replace('T', ' ')}</div>
                    <div className="text-slate-500">→ {r.returnAt.slice(0, 16).replace('T', ' ')}</div>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums font-medium">{formatCurrency(r.pricingSnapshot.rentalRevenueSubtotalVnd, currency)}</td>
                  <td className="px-4 py-2.5 tabular-nums">
                    <div className="text-amber-700 dark:text-amber-400">{formatCurrency(r.pricingSnapshot.refundableDepositVnd, currency)}</div>
                    <div className="text-[10px] text-slate-500">{r.depositStatus}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`font-semibold text-[11px] ${r.status === 'RETURN_OVERDUE' || r.status === 'DISPUTED' ? 'text-rose-600' : r.status === 'COMPLETED' ? 'text-emerald-600' : 'text-[#0066FF]'}`}>
                      {r.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                    {['PENDING_CONFIRMATION', 'CONFIRMED', 'READY_FOR_HANDOVER'].includes(r.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setHandoverTarget(r);
                          setHoOdo(veh?.odometerKm ?? 0);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0066FF] text-white font-semibold"
                      >
                        <ClipboardCheck className="w-3 h-3" /> Handover
                      </button>
                    )}
                    {['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE'].includes(r.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setReturnTarget(r);
                          setRetOdo((veh?.odometerKm ?? 0) + 50);
                          setRetDamage('');
                          setRetDeduct(0);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0D9488] text-white font-semibold"
                      >
                        <RotateCcw className="w-3 h-3" /> Return
                      </button>
                    )}
                    {r.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const out = await transitionRentalStatus(r.id, 'CANCELLED');
                          pushToast(out.ok ? 'success' : 'error', out.ok ? `Cancelled ${r.rentalNumber}` : (out.error ?? 'Error'));
                        }}
                        className="text-rose-600 hover:underline font-medium"
                      >
                        Cancel
                      </button>
                    )}
                    {r.status === 'DISPUTED' && r.disputeId && (
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveDispute(r.disputeId!, 200000, false, 'Resolved via inspection review.');
                          pushToast('success', `Resolved dispute for ${r.rentalNumber}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Resolve
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Handover Modal */}
      {handoverTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Handover Checklist — {handoverTarget.rentalNumber}</h2>
              <button type="button" onClick={() => setHandoverTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1"><span className="text-slate-500">Start Odometer (km)</span><input type="number" value={hoOdo} onChange={(e) => setHoOdo(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
              <label className="space-y-1"><span className="text-slate-500">Helmets</span><input type="number" value={hoHelmets} onChange={(e) => setHoHelmets(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
              <label className="space-y-1"><span className="text-slate-500">Keys</span><input type="number" value={hoKeys} onChange={(e) => setHoKeys(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
              <label className="space-y-1"><span className="text-slate-500">Existing Damage</span><input value={hoDamage} onChange={(e) => setHoDamage(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
            </div>
            <button
              type="button"
              onClick={async () => {
                const veh = vehicleMap.get(handoverTarget.vehicleId);
                await submitHandover(handoverTarget.id, {
                  agreementRef: `AGR-${handoverTarget.rentalNumber}`,
                  authorizedRenterName: handoverTarget.guestName,
                  driverEligibilityStatus: 'VERIFIED',
                  vehicleCondition: 'Inspected & clean',
                  existingDamage: hoDamage,
                  photoFront: veh?.images[0] ?? '',
                  photoRear: veh?.images[0] ?? '',
                  photoLeft: veh?.images[0] ?? '',
                  photoRight: veh?.images[0] ?? '',
                  odometerKm: hoOdo,
                  helmetQuantity: hoHelmets,
                  keysCount: hoKeys,
                  accessories: ['Helmet', 'Raincoat'],
                  handoverEmployeeId: currentUser?.id ?? 'emp-1',
                  handoverEmployeeName: currentUser?.fullName ?? 'Staff',
                  handoverAt: new Date().toISOString(),
                  customerAcknowledged: true,
                });
                pushToast('success', `Handed over ${handoverTarget.rentalNumber}`);
                setHandoverTarget(null);
              }}
              className="w-full h-10 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
            >
              Confirm Handover & Collect Deposit
            </button>
          </div>
        </div>
      )}

      {/* Return & Comparison Modal */}
      {returnTarget && (() => {
        const veh = vehicleMap.get(returnTarget.vehicleId);
        const late = veh ? calculateLateReturnFee(veh, returnTarget.returnAt, new Date().toISOString()) : { lateHours: 0, lateFeeVnd: 0 };
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl p-6 space-y-4 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Return Inspection — {returnTarget.rentalNumber}</h2>
                <button type="button" onClick={() => setReturnTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              {veh && (
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 space-y-1">
                    <div className="font-semibold">Before (Handover)</div>
                    <SafeImage src={veh.images[0]} alt="before" category="VEHICLE" seedKey={`${veh.id}-before`} className="w-full h-24 rounded object-cover" />
                    <div>Odo: {returnTarget.handoverChecklist?.odometerKm ?? veh.odometerKm} km</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 space-y-1">
                    <div className="font-semibold">After (Return)</div>
                    <SafeImage src={veh.images[0]} alt="after" category="VEHICLE" seedKey={`${veh.id}-after`} className="w-full h-24 rounded object-cover" />
                    <div>Odo: {retOdo} km</div>
                  </div>
                </div>
              )}
              {late.lateHours > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> Late return: {late.lateHours}h → automatic fee {formatCurrency(late.lateFeeVnd, currency)}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1"><span className="text-slate-500">Return Odometer (km)</span><input type="number" value={retOdo} onChange={(e) => setRetOdo(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
                <label className="space-y-1"><span className="text-slate-500">Damage Deduction (VND)</span><input type="number" min={0} value={retDeduct} onChange={(e) => setRetDeduct(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
                <label className="col-span-2 space-y-1"><span className="text-slate-500">New Damage / Dispute Note (leave blank if clean)</span><input value={retDamage} onChange={(e) => setRetDamage(e.target.value)} placeholder="Describe any scratch or missing item..." className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await submitReturn(
                    returnTarget.id,
                    {
                      actualReturnAt: new Date().toISOString(),
                      odometerKm: retOdo,
                      newDamage: retDamage || 'None',
                      missingAccessories: [],
                      cleaningRequired: false,
                      additionalCharges: [],
                      refundableDepositVnd: returnTarget.depositCollectedVnd,
                      returnEmployeeId: currentUser?.id ?? 'emp-1',
                      returnEmployeeName: currentUser?.fullName ?? 'Staff',
                      customerAcknowledged: true,
                      staffReviewed: true,
                    },
                    retDeduct,
                    retDamage || undefined,
                  );
                  pushToast('success', retDamage ? `Opened dispute for ${returnTarget.rentalNumber}` : `Completed return ${returnTarget.rentalNumber}`);
                  setReturnTarget(null);
                }}
                className="w-full h-10 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
              >
                {retDamage ? 'Submit Return & Open Dispute' : 'Complete Return & Refund Deposit'}
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
