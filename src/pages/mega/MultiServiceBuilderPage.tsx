import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { APP_CONFIG, ENVIRONMENT_PROFILES } from '../../config/app';
import { useI18n } from '../../hooks/useI18n';
import { generateSmartSchedules, type ScheduleAlternative } from '../../services/smartSchedulingEngine';
import { validateServiceCombination } from '../../services/serviceCompatibilityEngine';
import { computeSplitBills } from '../../services/multiServiceOrchestrationService';
import {
  buildPrintableItinerarySummary,
  orchestrateMultiSupplierItinerary,
} from '../../services/operationsAndVisitServiceV6';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type {
  BillingSplitMode,
  BookingParticipant,
  ExecutionMode,
  MultiServiceBooking,
  OptimizationMode,
  RetailOrderAddon,
} from '../../types/multiService';

const EXECUTION_MODES: Array<{ code: ExecutionMode; label: string; desc: string }> = [
  { code: 'SEQUENTIAL', label: 'SEQUENTIAL', desc: 'One service at a time in order' },
  { code: 'PARALLEL', label: 'PARALLEL', desc: 'Run compatible pairs simultaneously' },
  { code: 'HYBRID', label: 'HYBRID', desc: 'Mix sequential & parallel where allowed' },
  { code: 'FLEXIBLE', label: 'FLEXIBLE', desc: 'Auto-optimize around constraints' },
  { code: 'CUSTOM_SEQUENCE', label: 'CUSTOM_SEQUENCE', desc: 'Keep your exact step order' },
];

const OPTIMIZATION_MODES: Array<{ code: OptimizationMode; label: string }> = [
  { code: 'EARLIEST_AVAILABLE', label: 'Earliest available' },
  { code: 'SHORTEST_TOTAL_DURATION', label: 'Shortest total duration' },
  { code: 'MINIMUM_WAITING', label: 'Minimum waiting time' },
  { code: 'SAME_EMPLOYEE_WHEN_POSSIBLE', label: 'Same employee when possible' },
  { code: 'CUSTOMER_PREFERRED_SEQUENCE', label: 'Customer preferred sequence' },
  { code: 'GROUP_FINISH_TOGETHER', label: 'Group finish together' },
  { code: 'MINIMUM_RESOURCE_TRANSFERS', label: 'Minimum room/resource transfers' },
  { code: 'LOWEST_ELIGIBLE_PRICE', label: 'Lowest eligible price' },
];

const BILLING_MODES: Array<{ code: BillingSplitMode; label: string }> = [
  { code: 'UNIFIED', label: 'Unified Single Bill' },
  { code: 'BY_PARTICIPANT', label: 'Split by Participant' },
  { code: 'BY_DEPARTMENT', label: 'Split by Department' },
  { code: 'ROOM_CHARGE', label: 'Charge to Hotel Room' },
];

const RETAIL_CATALOG = [
  { id: 'rt-serum', name: 'Hydra Recovery Serum 30ml', unitId: 'bu-retail', priceVnd: 420000 },
  { id: 'rt-oil', name: 'Lemongrass Aroma Oil 50ml', unitId: 'bu-retail', priceVnd: 260000 },
  { id: 'rt-tea', name: 'Wellness Lotus Herbal Tea', unitId: 'bu-bev', priceVnd: 65000 },
  { id: 'rt-coffee', name: 'Salted Cream Cold Brew', unitId: 'bu-bev', priceVnd: 55000 },
];

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ₫`;
}

function formatTimeUtc(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export default function MultiServiceBuilderPage() {
  const { locale } = useI18n();
  const { ms, loading, hydrate, createBooking } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState('msv-lotus');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(['srv-wash', 'srv-facial']);
  const [participants, setParticipants] = useState<BookingParticipant[]>([
    { id: 'p-1', name: 'Nguyễn Minh An', phone: '0901234567' },
  ]);
  const [newParticipantName, setNewParticipantName] = useState('');
  const [dateIso, setDateIso] = useState('2026-12-23');
  const [preferredStartTime, setPreferredStartTime] = useState('10:00');
  const [preferredStaffId, setPreferredStaffId] = useState('');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('HYBRID');
  const [optimizationMode, setOptimizationMode] = useState<OptimizationMode>('SHORTEST_TOTAL_DURATION');
  const [billingSplitMode, setBillingSplitMode] = useState<BillingSplitMode>('UNIFIED');
  const [hotelReservationId, setHotelReservationId] = useState('');
  const [selectedRetailIds, setSelectedRetailIds] = useState<string[]>([]);
  const [chosenAltId, setChosenAltId] = useState<string | null>(null);
  const [depositPercent, setDepositPercent] = useState(20);
  const [ownerPhone, setOwnerPhone] = useState('0901234567');
  const [saveAsHold, setSaveAsHold] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<MultiServiceBooking | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPrintableSummary, setShowPrintableSummary] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const venue = useMemo(() => ms?.venues.find((v) => v.id === selectedVenueId) ?? ms?.venues[0], [ms, selectedVenueId]);
  const units = useMemo(() => (ms && venue ? ms.businessUnits.filter((u) => u.venueId === venue.id) : []), [ms, venue]);
  const venueServices = useMemo(
    () => (ms && venue ? ms.services.filter((s) => s.venueId === venue.id && (unitFilter === 'ALL' || s.businessUnitId === unitFilter)) : []),
    [ms, venue, unitFilter]
  );
  const venueStaff = useMemo(
    () => (ms && venue ? ms.resources.filter((r) => r.venueId === venue.id && r.kind === 'STAFF') : []),
    [ms, venue]
  );

  const compatCheck = useMemo(() => {
    if (!ms || selectedServiceIds.length === 0) return null;
    return validateServiceCombination(selectedServiceIds, ms.compatibilityRules.filter((r) => r.venueId === venue?.id));
  }, [ms, selectedServiceIds, venue]);

  const scheduleResult = useMemo(() => {
    if (!ms || !venue || selectedServiceIds.length === 0 || participants.length === 0) return null;
    return generateSmartSchedules({
      venueId: venue.id,
      openTime: venue.openTime,
      closeTime: venue.closeTime,
      dateIso,
      preferredStartTime,
      executionMode,
      optimizationMode,
      requests: participants.map((p) => ({
        participant: p,
        serviceIds: selectedServiceIds,
        preferredStaffId: preferredStaffId || undefined,
      })),
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules.filter((r) => r.venueId === venue.id),
      existingBookings: ms.bookings.filter((b) => b.venueId === venue.id),
    });
  }, [ms, venue, selectedServiceIds, participants, dateIso, preferredStartTime, executionMode, optimizationMode, preferredStaffId]);

  const activeAlt: ScheduleAlternative | null = useMemo(() => {
    if (!scheduleResult || scheduleResult.alternatives.length === 0) return null;
    return scheduleResult.alternatives.find((a) => a.id === chosenAltId) ?? scheduleResult.alternatives[0];
  }, [scheduleResult, chosenAltId]);

  const retailAddons: RetailOrderAddon[] = useMemo(
    () =>
      selectedRetailIds
        .map((id) => RETAIL_CATALOG.find((r) => r.id === id))
        .filter((x): x is (typeof RETAIL_CATALOG)[number] => Boolean(x))
        .map((item) => ({
          id: `ra-draft-${item.id}`,
          productName: item.name,
          businessUnitId: item.unitId,
          quantity: 1,
          unitPriceVnd: item.priceVnd,
          totalVnd: item.priceVnd,
        })),
    [selectedRetailIds]
  );

  const retailTotalVnd = retailAddons.reduce((s, r) => s + r.totalVnd, 0);
  const grandTotalVnd = (activeAlt?.totalPriceVnd ?? 0) + retailTotalVnd;
  const depositAmountVnd = Math.round((grandTotalVnd * depositPercent) / 100);

  const handleVenueChange = (venueId: string) => {
    setSelectedVenueId(venueId);
    setUnitFilter('ALL');
    setChosenAltId(null);
    setPreferredStaffId('');
    setConfirmedBooking(null);
    const defaults = ms?.services.filter((s) => s.venueId === venueId).slice(0, 2).map((s) => s.id) ?? [];
    setSelectedServiceIds(defaults);
  };

  const toggleService = (serviceId: string) => {
    setConfirmedBooking(null);
    setChosenAltId(null);
    setSelectedServiceIds((prev) => (prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]));
  };

  const moveService = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= selectedServiceIds.length) return;
    setSelectedServiceIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
    setExecutionMode('CUSTOM_SEQUENCE');
  };

  const addParticipant = () => {
    const trimmed = newParticipantName.trim();
    if (!trimmed) return;
    setParticipants((prev) => [...prev, { id: `p-${Date.now()}`, name: trimmed }]);
    setNewParticipantName('');
  };

  const removeParticipant = (id: string) => {
    if (participants.length <= 1) return;
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleRetail = (id: string) => {
    setSelectedRetailIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleConfirm = async () => {
    if (!venue || !activeAlt) {
      setErrorMsg('Please select at least one feasible schedule alternative.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const created = await createBooking({
        venueId: venue.id,
        ownerName: participants[0]?.name ?? 'Guest',
        ownerPhone: ownerPhone || '0900000000',
        executionMode: activeAlt.executionMode,
        optimizationMode: activeAlt.optimizationMode,
        items: activeAlt.items,
        billingSplitMode,
        depositCollectedVnd: saveAsHold ? 0 : depositAmountVnd,
        retailAddons,
        hotelReservationId: billingSplitMode === 'ROOM_CHARGE' ? hotelReservationId || 'RES-DEMO-101' : undefined,
        asHold: saveAsHold,
      });
      setConfirmedBooking(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !ms) {
    return <div className="p-8 text-sm text-slate-500">Loading Multi-Service Builder...</div>;
  }
  if (!ms || !venue) {
    return <div className="p-8 text-sm text-slate-500">Multi-service catalog unavailable.</div>;
  }

  const profile = ENVIRONMENT_PROFILES[APP_CONFIG.mode];

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0066FF]">
            <Layers className="w-4 h-4" />
            <span>Multi-Service Booking 360 • {profile.label}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Smart Multi-Service Itinerary Builder</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Combine services across departments with real compatibility checks, atomic resource allocation, and split billing.
          </p>
        </div>
        <Link
          to={`/${locale}/app/multi-service/ops`}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:border-[#0066FF] transition-colors"
        >
          <ShieldCheck className="w-4 h-4 text-[#0066FF]" />
          <span>Open Operations Center</span>
        </Link>
      </header>

      {confirmedBooking && (
        <section className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold text-base">
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {confirmedBooking.status === 'HOLD' ? 'Temporary Hold Saved' : 'Unified Booking Confirmed'}: {confirmedBooking.bookingNumber}
              </span>
            </div>
            <span className="text-xs font-mono-num px-2 py-0.5 rounded bg-emerald-200/70 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100">
              {confirmedBooking.items.length} items • DEMO persisted
            </span>
          </div>
          {(() => {
            const split = computeSplitBills(confirmedBooking);
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white/80 dark:bg-slate-900/60 rounded-lg p-3">
                  <div className="text-slate-500">Service + Retail Revenue</div>
                  <div className="font-bold text-sm mt-0.5 font-mono-num">
                    {formatVnd(split.totalServiceRevenueVnd + split.totalRetailRevenueVnd)}
                  </div>
                </div>
                <div className="bg-white/80 dark:bg-slate-900/60 rounded-lg p-3">
                  <div className="text-slate-500">Refundable Deposit (Separate)</div>
                  <div className="font-bold text-sm mt-0.5 font-mono-num text-amber-700 dark:text-amber-300">
                    {formatVnd(split.refundableDepositHeldVnd)}
                  </div>
                </div>
                <div className="bg-white/80 dark:bg-slate-900/60 rounded-lg p-3">
                  <div className="text-slate-500">Balance Due on Visit</div>
                  <div className="font-bold text-sm mt-0.5 font-mono-num text-[#0066FF]">{formatVnd(split.netBalanceDueVnd)}</div>
                </div>
              </div>
            );
          })()}
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/${locale}/app/multi-service/ops`}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
            >
              Manage in Ops Control Center
            </Link>
            <button
              type="button"
              onClick={() => setConfirmedBooking(null)}
              className="px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-900 dark:text-emerald-100 text-xs font-semibold"
            >
              Create Another Booking
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column: Steps 1–8 */}
        <div className="lg:col-span-7 space-y-5">
          {/* Step 1: Venue & Unit Filter */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-[#0066FF] text-white text-xs flex items-center justify-center">1</span>
              Venue & Business Unit
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ms.venues.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleVenueChange(v.id)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    v.id === venue.id
                      ? 'border-[#0066FF] bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="font-semibold text-sm">{v.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {v.city} • {v.openTime}–{v.closeTime} • {v.businessUnitIds.length} units
                  </div>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setUnitFilter('ALL')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                  unitFilter === 'ALL'
                    ? 'bg-[#10233F] text-white border-[#10233F]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                All Units
              </button>
              {units.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUnitFilter(u.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                    unitFilter === u.id
                      ? 'bg-[#10233F] text-white border-[#10233F]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {u.name}
                </button>
              ))}
            </div>
          </section>

          {/* Step 2: Service Selector */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-[#0066FF] text-white text-xs flex items-center justify-center">2</span>
              Select Services ({selectedServiceIds.length} chosen)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {venueServices.map((srv) => {
                const active = selectedServiceIds.includes(srv.id);
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'border-[#0066FF] bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold">{srv.name}</span>
                      <span className="text-xs font-mono-num font-semibold text-[#0066FF] shrink-0">{formatVnd(srv.basePriceVnd)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {srv.standardDurationMinutes}m (+{srv.prepMinutes}m prep / +{srv.cleanMinutes}m clean)
                      {srv.resourceReq.roomType ? ` • ${srv.resourceReq.roomType}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 3: Accessible Order Reordering + Compatibility Feedback */}
          {selectedServiceIds.length > 0 && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-[#0066FF] text-white text-xs flex items-center justify-center">3</span>
                  Preferred Sequence (Accessible Reorder)
                </h2>
                <span className="text-[11px] text-slate-500">Use arrows to reorder steps</span>
              </div>
              <div className="space-y-2">
                {selectedServiceIds.map((sid, idx) => {
                  const srv = ms.services.find((s) => s.id === sid);
                  if (!srv) return null;
                  return (
                    <div
                      key={sid}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono-num font-bold text-slate-400 w-5">{idx + 1}.</span>
                        <span className="text-sm font-medium truncate">{srv.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveService(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${srv.name} up`}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-600 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveService(idx, 1)}
                          disabled={idx === selectedServiceIds.length - 1}
                          aria-label={`Move ${srv.name} down`}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-600 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {compatCheck && !compatCheck.valid && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>{compatCheck.errors.join(' ')}</div>
                </div>
              )}
              {compatCheck && compatCheck.parallelAllowedPairs.length > 0 && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-2.5">
                  Compatible for parallel execution: {compatCheck.parallelAllowedPairs.length} pair(s) can run simultaneously when staff are free.
                </div>
              )}
            </section>
          )}

          {/* Step 4: Participants & Timing */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-[#0066FF] text-white text-xs flex items-center justify-center">4</span>
              <Users className="w-4 h-4 text-slate-500" />
              Participants, Date & Preferences
            </h2>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                  >
                    <span>{p.name}</span>
                    {participants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeParticipant(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newParticipantName}
                  onChange={(e) => setNewParticipantName(e.target.value)}
                  placeholder="Add participant (group booking)..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={addParticipant}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10233F] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Guest
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Date
                </span>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Start Time
                </span>
                <input
                  type="time"
                  value={preferredStartTime}
                  onChange={(e) => setPreferredStartTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Preferred Staff</span>
                <select
                  value={preferredStaffId}
                  onChange={(e) => setPreferredStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                >
                  <option value="">Any Qualified Staff</option>
                  {venueStaff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Execution Mode</span>
                <select
                  value={executionMode}
                  onChange={(e) => setExecutionMode(e.target.value as ExecutionMode)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                >
                  {EXECUTION_MODES.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label} — {m.desc}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Optimization Strategy</span>
                <select
                  value={optimizationMode}
                  onChange={(e) => setOptimizationMode(e.target.value as OptimizationMode)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                >
                  {OPTIMIZATION_MODES.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(
                [
                  { id: 'FASTEST_VISIT', label: 'FASTEST_VISIT', mode: 'SHORTEST_TOTAL_DURATION' as OptimizationMode },
                  { id: 'EARLIEST_AVAILABLE', label: 'EARLIEST_AVAILABLE', mode: 'EARLIEST_AVAILABLE' as OptimizationMode },
                  { id: 'PREFERRED_STAFF', label: 'PREFERRED_STAFF', mode: 'SAME_EMPLOYEE_WHEN_POSSIBLE' as OptimizationMode },
                  { id: 'SAME_ROOM_WHERE_POSSIBLE', label: 'SAME_ROOM_WHERE_POSSIBLE', mode: 'MINIMUM_RESOURCE_TRANSFERS' as OptimizationMode },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setOptimizationMode(preset.mode)}
                  className={`px-2 py-1 rounded text-[11px] font-mono-num font-semibold border transition-colors ${
                    optimizationMode === preset.mode
                      ? 'bg-[#0066FF] text-white border-[#0066FF]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0066FF]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {/* Step 5: Retail & Beverage Add-ons */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-[#0066FF] text-white text-xs flex items-center justify-center">5</span>
              <ShoppingBag className="w-4 h-4 text-slate-500" />
              Retail & Refreshment Add-ons
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {RETAIL_CATALOG.map((item) => {
                const checked = selectedRetailIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleRetail(item.id)}
                    className={`text-left p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                      checked
                        ? 'border-[#0066FF] bg-blue-50/70 dark:bg-blue-950/30 font-semibold'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="font-mono-num shrink-0">{formatVnd(item.priceVnd)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right column: Live Smart Schedule Alternatives & Checkout */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#00B8A9]" />
                Generated Smart Schedules
              </h2>
              <span className="text-[11px] font-medium text-slate-500">Live conflict check</span>
            </div>

            {!scheduleResult || !scheduleResult.feasible ? (
              <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs space-y-2 text-amber-900 dark:text-amber-200">
                <div className="font-semibold">No feasible schedule for current selection</div>
                {scheduleResult?.unavailableReasons.map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
                {scheduleResult && scheduleResult.suggestedAlternatives.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="font-semibold">Suggested slots:</div>
                    {scheduleResult.suggestedAlternatives.map((s) => (
                      <button
                        key={s.startTime}
                        type="button"
                        onClick={() => setPreferredStartTime(s.startTime)}
                        className="block underline text-[#0066FF]"
                      >
                        Switch to {s.startTime} ({s.reason})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  {scheduleResult.alternatives.map((alt) => {
                    const selected = activeAlt?.id === alt.id;
                    return (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => setChosenAltId(alt.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          selected
                            ? 'border-[#0066FF] bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{alt.label}</span>
                          <span className="text-xs font-mono-num font-bold text-[#0066FF]">{formatVnd(alt.totalPriceVnd)}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono-num">
                          <span>Service: {alt.totalServiceDurationMinutes}m</span>
                          <span>Visit: {alt.actualVisitDurationMinutes}m</span>
                          <span>Wait: {alt.totalWaitingMinutes}m</span>
                          {alt.parallelPairCount > 0 && <span className="text-emerald-600 font-semibold">{alt.parallelPairCount} parallel</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeAlt && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                    <div className="text-xs font-semibold text-slate-500">Assigned Resource Itinerary</div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {activeAlt.items.map((item) => (
                        <div key={item.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs">
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="truncate">{item.serviceName}</span>
                            <span className="font-mono-num text-[11px] shrink-0">
                              {formatTimeUtc(item.startAt)}–{formatTimeUtc(item.endAt)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {item.participantName} • Staff: {item.assignedStaffIds.join(', ')}
                            {item.assignedRoomId ? ` • Room: ${item.assignedRoomId}` : ''}
                            {item.assignedEquipmentIds.length ? ` • Eq: ${item.assignedEquipmentIds.join(', ')}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">Billing Split Mode</span>
                      <select
                        value={billingSplitMode}
                        onChange={(e) => setBillingSplitMode(e.target.value as BillingSplitMode)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                      >
                        {BILLING_MODES.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">Contact Phone</span>
                      <input
                        type="text"
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
                      />
                    </label>
                  </div>

                  {billingSplitMode === 'ROOM_CHARGE' && (
                    <label className="block space-y-1">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">Hotel Reservation ID</span>
                      <input
                        type="text"
                        value={hotelReservationId}
                        onChange={(e) => setHotelReservationId(e.target.value)}
                        placeholder="e.g. RES-DEMO-101"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
                      />
                    </label>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">Simulated Deposit ({depositPercent}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={10}
                      value={depositPercent}
                      onChange={(e) => setDepositPercent(Number(e.target.value))}
                      className="w-32"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={saveAsHold} onChange={(e) => setSaveAsHold(e.target.checked)} />
                    <span>Save as 15-minute temporary HOLD (auto-expires if unconfirmed)</span>
                  </label>

                  <div className="space-y-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 font-mono-num">
                    <div className="flex justify-between">
                      <span>Services Total</span>
                      <span>{formatVnd(activeAlt?.totalPriceVnd ?? 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Retail Add-ons</span>
                      <span>{formatVnd(retailTotalVnd)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-sm border-t border-slate-200 dark:border-slate-700 pt-1.5">
                      <span>Total Due</span>
                      <span>{formatVnd(grandTotalVnd)}</span>
                    </div>
                    <div className="flex justify-between text-amber-700 dark:text-amber-300">
                      <span>Simulated Deposit (non-revenue)</span>
                      <span>{saveAsHold ? '0 ₫' : formatVnd(depositAmountVnd)}</span>
                    </div>
                  </div>

                  {errorMsg && <div className="text-red-600 text-xs">{errorMsg}</div>}

                  <button
                    type="button"
                    disabled={submitting || !activeAlt}
                    onClick={() => void handleConfirm()}
                    className="w-full py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold text-sm disabled:opacity-50 transition-colors"
                  >
                    {submitting
                      ? 'Saving...'
                      : saveAsHold
                        ? 'Create Temporary Hold (DEMO)'
                        : 'Confirm Multi-Service Booking (DEMO)'}
                  </button>
                  <p className="text-[11px] text-slate-500 text-center">
                    No real payment is charged. Data persists locally in IndexedDB.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Phase 06 — Multi-Supplier Experience & Coffee Visit Overview */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#10233F] dark:text-white">
                Multi-Supplier Itinerary &amp; Mid-Visit Add-on Orchestration
              </h2>
              <p className="text-xs text-slate-500">
                Link independent suppliers (Hotel + Airport Pickup + Motorbike + Spa + Restaurant + Local Tour) without forcing all items into a single venue. Each supplier maintains its own confirmation status, deposit policy, and timeline.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowPrintableSummary((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:border-[#0066FF]"
              >
                {showPrintableSummary ? 'Hide Printable Summary' : 'Printable Itinerary Summary'}
              </button>
              <Link
                to={`/${locale}/cart`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10233F] hover:bg-[#1a345a] text-white px-3 py-1.5 text-xs font-semibold"
              >
                Open Universal Multi-Supplier Cart
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {[
              { step: '01 · Stay', title: 'Hotel Check-In', supplier: 'PMS Property Supplier', status: 'INDEPENDENT', note: 'Date-range availability' },
              { step: '02 · Transfer', title: 'Airport Pickup', supplier: 'Mobility Partner', status: 'SEPARATE_HOLD', note: 'Flight buffer synced' },
              { step: '03 · Mobility', title: 'Motorbike Rental', supplier: 'Fleet Operator', status: 'DEPOSIT_HELD', note: 'Security deposit separate' },
              { step: '04 · Wellness', title: 'Spa Seq / Parallel', supplier: 'Serene Lotus Center', status: 'RESOURCE_LOCKED', note: 'Staff + bed + room' },
              { step: '05 · Dining', title: 'Coffee + Pre-Order', supplier: 'Roastery & Bistro', status: 'COMBINED_BILL', note: 'Mid-visit add-ons ready' },
              { step: '06 · Tour', title: 'Local Day Tour', supplier: 'Tour Departure Desk', status: 'CAPACITY_CHECKED', note: 'Exact seat count' },
            ].map((leg) => (
              <div key={leg.step} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066FF]">{leg.step}</div>
                <div className="font-bold text-[#10233F] dark:text-white">{leg.title}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">{leg.supplier}</div>
                <div className="text-[10px] font-mono-num text-emerald-700 dark:text-emerald-400">{leg.status}</div>
                <div className="text-[10px] text-slate-500">{leg.note}</div>
              </div>
            ))}
          </div>
          {showPrintableSummary && (
            <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono-num whitespace-pre-wrap overflow-x-auto">
              {buildPrintableItinerarySummary(
                orchestrateMultiSupplierItinerary(
                  confirmedBooking?.bookingNumber ?? 'DEMO-ITINERARY-PREVIEW',
                  (activeAlt?.items ?? []).map((item, idx) => ({
                    lineId: item.id,
                    supplierId: idx % 2 === 0 ? venue.id : 'sup-demo-partner',
                    supplierName: idx % 2 === 0 ? venue.name : 'Independent Partner (DEMO)',
                    itemType: 'SCHEDULED_SERVICE',
                    title: item.serviceName,
                    participantIds: [item.participantId],
                    startAt: item.startAt,
                    endAt: item.endAt,
                    priceVnd: item.netPriceVnd,
                    status: confirmedBooking ? 'CONFIRMED' : 'PENDING_CONFIRMATION',
                  }))
                )
              )}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
