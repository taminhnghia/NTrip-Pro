import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Bike,
  Car,
  ChevronLeft,
  ChevronRight,
  Compass,
  Plus,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { SafeImage } from '../../components/common/SafeImage';
import { getScopedFleetVehicles } from '../../services/fleetService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { useMobilityStore } from '../../stores/useMobilityStore';
import type { ExtendedVehicleCategory, ExtendedVehicleStatus, FleetOwnershipType, FleetVehicleRecord } from '../../types/v14';
import { formatCurrency } from '../../utils/currency';
import { HERO_ASSETS } from '../../config/brand';

const PAGE_SIZE = 16;

const CATEGORY_OPTIONS: ExtendedVehicleCategory[] = [
  'SCOOTER',
  'MANUAL_MOTORBIKE',
  'ELECTRIC_MOTORBIKE',
  'PREMIUM_MOTORBIKE',
  'BICYCLE',
  'E_BICYCLE',
  'SELF_DRIVE_CAR',
  'CHAUFFEUR_CAR',
  'SUV',
  'MPV',
  'MINIVAN',
];

const STATUS_OPTIONS: ExtendedVehicleStatus[] = [
  'AVAILABLE',
  'RESERVED',
  'RENTED',
  'RETURN_OVERDUE',
  'MAINTENANCE',
  'DAMAGED',
  'OUT_OF_SERVICE',
];

const OWNERSHIP_OPTIONS: FleetOwnershipType[] = [
  'OWNED_FLEET',
  'MANAGED_FLEET',
  'PARTNER_FLEET',
  'HYBRID_FLEET',
];

export function PartnerFleetPage() {
  const { db, currency, activeUserId, selectedPropertyId, pushToast } = useAppStore();
  const currentUser = db?.employees.find((e) => e.id === activeUserId);
  const activePersona = useMarketplaceStore((s) => s.activePersona);
  const { v14, hydrate, addVehicle, updateVehicle, archiveVehicle } = useMobilityStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const defaultTab =
    activePersona === 'TOUR_OPERATOR'
      ? 'TOURS'
      : activePersona === 'DRIVER'
        ? 'TRIPS'
        : activePersona === 'LOCAL_SERVICE_PARTNER'
          ? 'SERVICES'
          : 'VEHICLES';

  const [tab, setTab] = useState<'VEHICLES' | 'TOURS' | 'TRIPS' | 'SERVICES'>(defaultTab);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [selectedVehicle, setSelectedVehicle] = useState<FleetVehicleRecord | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Vehicle form state
  const [newPlate, setNewPlate] = useState('');
  const [newBrand, setNewBrand] = useState('Honda');
  const [newModel, setNewModel] = useState('Vision 110');
  const [newCategory, setNewCategory] = useState<ExtendedVehicleCategory>('SCOOTER');
  const [newOwnership, setNewOwnership] = useState<FleetOwnershipType>('OWNED_FLEET');
  const [newDailyRate, setNewDailyRate] = useState(160000);
  const [newDeposit, setNewDeposit] = useState(1000000);

  const mkt = db?.marketplace;
  const scopedVehicles = useMemo(() => {
    const all = v14?.fleetVehicles ?? [];
    if (!all.length) return [];
    const role = currentUser?.roleCode ?? 'SUPER_ADMIN';
    return getScopedFleetVehicles(all, {
      role,
      companyId: currentUser?.companyId,
      propertyId: role === 'SUPER_ADMIN' ? (selectedPropertyId === 'ALL' ? undefined : selectedPropertyId) : selectedPropertyId === 'ALL' ? currentUser?.propertyIds?.[0] : selectedPropertyId,
    }).filter((v) => v.active);
  }, [v14?.fleetVehicles, currentUser, selectedPropertyId]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedVehicles.filter((v) => {
      if (categoryFilter !== 'ALL' && v.vehicleCategory !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && v.operationalStatus !== statusFilter) return false;
      if (ownershipFilter !== 'ALL' && v.ownershipType !== ownershipFilter) return false;
      if (q) {
        const hay = `${v.registrationPlate} ${v.brand} ${v.model} ${v.currentLocation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedVehicles, search, categoryFilter, statusFilter, ownershipFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredVehicles.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedVehicles = filteredVehicles.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const utilizationStats = useMemo(() => {
    const total = scopedVehicles.length;
    const avail = scopedVehicles.filter((v) => v.operationalStatus === 'AVAILABLE').length;
    const rented = scopedVehicles.filter((v) => v.operationalStatus === 'RENTED' || v.operationalStatus === 'RETURN_OVERDUE').length;
    const maint = scopedVehicles.filter((v) => v.operationalStatus === 'MAINTENANCE' || v.operationalStatus === 'DAMAGED').length;
    const rate = total > 0 ? Math.round((rented / total) * 1000) / 10 : 0;
    return { total, avail, rented, maint, rate };
  }, [scopedVehicles]);

  if (!mkt) return null;

  const transferListings = mkt.listings.filter((l) => l.category === 'TRANSFER');
  const localServiceListings = mkt.listings.filter(
    (l) => l.category === 'RESTAURANT' || l.category === 'COFFEE' || l.category === 'SPA',
  );

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPropertyId =
      selectedPropertyId && selectedPropertyId !== 'ALL' ? selectedPropertyId : db?.properties[0]?.id ?? 'prop-1';
    const prop = db?.properties.find((p) => p.id === targetPropertyId);
    const now = new Date().toISOString();
    const isCar = ['SELF_DRIVE_CAR', 'CHAUFFEUR_CAR', 'SUV', 'MPV', 'MINIVAN'].includes(newCategory);
    const isBike = newCategory === 'BICYCLE' || newCategory === 'E_BICYCLE';
    const isEv = newCategory === 'ELECTRIC_MOTORBIKE' || newCategory === 'E_BICYCLE';
    const res = await addVehicle({
      id: `veh-custom-${Date.now()}`,
      companyId: prop?.companyId ?? currentUser?.companyId ?? 'comp-ntrip',
      propertyId: targetPropertyId,
      registrationPlate: newPlate.trim().toUpperCase(),
      brand: newBrand.trim(),
      model: newModel.trim(),
      manufacturingYear: new Date().getFullYear(),
      color: 'White',
      vehicleCategory: newCategory,
      transmission: isBike ? 'NONE' : 'AUTOMATIC',
      fuelType: isBike && !isEv ? 'HUMAN' : isEv ? 'ELECTRIC' : 'PETROL',
      batteryLevel: isEv ? 100 : undefined,
      fuelLevel: !isEv && !isBike ? 100 : undefined,
      odometerKm: 0,
      passengerCapacity: isCar ? 5 : isBike ? 1 : 2,
      images: [isCar ? HERO_ASSETS.centralHotel : isBike ? HERO_ASSETS.tourHoiAn : HERO_ASSETS.rideDaLat],
      hourlyRateVnd: Math.round(newDailyRate * 0.22),
      halfDayRateVnd: Math.round(newDailyRate * 0.65),
      dailyRateVnd: newDailyRate,
      per24hRateVnd: newDailyRate,
      overnightRateVnd: Math.round(newDailyRate * 0.75),
      weeklyRateVnd: newDailyRate * 6,
      monthlyRateVnd: newDailyRate * 22,
      depositAmountVnd: newDeposit,
      deliveryFeeVnd: isCar ? 120000 : 30000,
      pickupFeeVnd: isCar ? 120000 : 30000,
      lateHourlyFeeVnd: Math.round(newDailyRate * 0.25),
      extraKmRateVnd: isCar ? 12000 : 5000,
      includedKmPerDay: isCar ? 150 : 100,
      insuranceInfo: 'Standard coverage',
      insuranceExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      registrationExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      nextMaintenanceKm: 5000,
      nextMaintenanceDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      ownershipType: newOwnership,
      currentLocation: prop?.name ?? 'Main Desk',
      operationalStatus: 'AVAILABLE',
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    if (!res.ok) {
      pushToast('error', res.error ?? 'Failed to add vehicle');
      return;
    }
    pushToast('success', `Added vehicle ${newPlate.toUpperCase()}`);
    setNewPlate('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet & Supplier Operations"
        subtitle={`${scopedVehicles.length} scoped vehicles (${utilizationStats.rate}% utilization) · ${mkt.tours.length} tours · ${transferListings.length} transfers`}
        actions={
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Vehicle
          </button>
        }
      />

      {/* Live Utilization Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Scoped Fleet</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{utilizationStats.total}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Available</div>
          <div className="text-xl font-bold tabular-nums text-emerald-600 mt-0.5">{utilizationStats.avail}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Rented / Overdue</div>
          <div className="text-xl font-bold tabular-nums text-[#0066FF] mt-0.5">{utilizationStats.rented}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Maintenance</div>
          <div className="text-xl font-bold tabular-nums text-amber-600 mt-0.5">{utilizationStats.maint}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Utilization</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{utilizationStats.rate}%</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('VEHICLES')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'VEHICLES' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Bike className="w-4 h-4" /> Fleet ({scopedVehicles.length})
        </button>
        <button type="button" onClick={() => setTab('TOURS')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'TOURS' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Compass className="w-4 h-4" /> Tours ({mkt.tours.length})
        </button>
        <button type="button" onClick={() => setTab('TRIPS')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'TRIPS' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <Car className="w-4 h-4" /> Transfers ({transferListings.length})
        </button>
        <button type="button" onClick={() => setTab('SERVICES')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${tab === 'SERVICES' ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}>
          <UtensilsCrossed className="w-4 h-4" /> F&B / Spa ({localServiceListings.length})
        </button>
      </div>

      {tab === 'VEHICLES' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search plate, brand, model, location..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All categories</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
            <select
              value={ownershipFilter}
              onChange={(e) => {
                setOwnershipFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All ownership</option>
              {OWNERSHIP_OPTIONS.map((o) => (
                <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Plate</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Ownership</th>
                  <th className="px-4 py-3 font-semibold">Daily Rate</th>
                  <th className="px-4 py-3 font-semibold">Deposit</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <SafeImage src={v.images[0]} alt={`${v.brand} ${v.model}`} category="VEHICLE" seedKey={v.id} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                        <div>
                          <div className="font-semibold">{v.brand} {v.model}</div>
                          <div className="text-[11px] text-slate-500">{v.manufacturingYear} · {v.odometerKm.toLocaleString()} km</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium">{v.registrationPlate}</td>
                    <td className="px-4 py-2.5">{v.vehicleCategory.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5 text-[11px]">{v.ownershipType.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5 tabular-nums font-medium">{formatCurrency(v.dailyRateVnd, currency)}</td>
                    <td className="px-4 py-2.5 tabular-nums text-amber-700 dark:text-amber-400">{formatCurrency(v.depositAmountVnd, currency)}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          v.operationalStatus === 'AVAILABLE'
                            ? 'text-emerald-600'
                            : v.operationalStatus === 'RETURN_OVERDUE' || v.operationalStatus === 'DAMAGED'
                              ? 'text-rose-600'
                              : v.operationalStatus === 'MAINTENANCE'
                                ? 'text-amber-600'
                                : 'text-[#0066FF]'
                        }`}
                      >
                        {v.operationalStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedVehicle(v)}
                        className="text-[#0066FF] hover:underline font-medium"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = v.operationalStatus === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
                          void updateVehicle(v.id, { operationalStatus: next });
                          pushToast('success', `${v.registrationPlate} → ${next}`);
                        }}
                        className="text-slate-600 dark:text-slate-300 hover:underline font-medium"
                      >
                        {v.operationalStatus === 'MAINTENANCE' ? 'Mark Ready' : 'Maint.'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {filteredVehicles.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredVehicles.length)} of {filteredVehicles.length} vehicles
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="font-mono">{currentPage}/{totalPages}</span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'TOURS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mkt.tours.slice(0, 24).map((tr) => (
            <div key={tr.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <div className="font-semibold text-sm">{tr.title}</div>
                <span className="font-mono text-xs text-slate-500">{tr.code}</span>
              </div>
              <div className="text-xs text-slate-500">{tr.durationLabel} · {formatCurrency(tr.priceAdultVnd, currency)} / adult</div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
                {tr.departures.slice(0, 3).map((d) => (
                  <div key={d.id} className="flex justify-between tabular-nums">
                    <span>{d.departureDate} · {d.startTime}</span>
                    <span className="font-medium">Booked {d.bookedSeats}/{d.capacity}</span>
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
              <div className="text-xs text-slate-500">{tr.city} · <span className="tabular-nums font-medium">{formatCurrency(tr.priceVnd, currency)}</span></div>
              <div className="text-xs text-[#0066FF] font-semibold">Dispatch SLA: 5 min driver response</div>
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

      {/* Detail Drawer */}
      {selectedVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 space-y-4 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{selectedVehicle.brand} {selectedVehicle.model}</h2>
              <button type="button" onClick={() => setSelectedVehicle(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <SafeImage src={selectedVehicle.images[0]} alt={selectedVehicle.model} category="VEHICLE" seedKey={selectedVehicle.id} className="w-full h-44 rounded-xl object-cover" />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-500 block">Plate</span><span className="font-mono font-semibold">{selectedVehicle.registrationPlate}</span></div>
              <div><span className="text-slate-500 block">Status</span><span className="font-semibold">{selectedVehicle.operationalStatus}</span></div>
              <div><span className="text-slate-500 block">Hourly</span><span className="tabular-nums">{formatCurrency(selectedVehicle.hourlyRateVnd, currency)}</span></div>
              <div><span className="text-slate-500 block">Daily</span><span className="tabular-nums font-semibold">{formatCurrency(selectedVehicle.dailyRateVnd, currency)}</span></div>
              <div><span className="text-slate-500 block">Weekly</span><span className="tabular-nums">{formatCurrency(selectedVehicle.weeklyRateVnd, currency)}</span></div>
              <div><span className="text-slate-500 block">Monthly</span><span className="tabular-nums">{formatCurrency(selectedVehicle.monthlyRateVnd, currency)}</span></div>
              <div><span className="text-slate-500 block">Deposit</span><span className="tabular-nums text-amber-700">{formatCurrency(selectedVehicle.depositAmountVnd, currency)}</span></div>
              <div><span className="text-slate-500 block">Odometer</span><span className="tabular-nums">{selectedVehicle.odometerKm.toLocaleString()} km</span></div>
              <div><span className="text-slate-500 block">Insurance Exp.</span><span>{selectedVehicle.insuranceExpiry}</span></div>
              <div><span className="text-slate-500 block">Next Maint.</span><span>{selectedVehicle.nextMaintenanceDate}</span></div>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-semibold">Maintenance History</div>
              {(v14?.maintenanceRecords ?? []).filter((m) => m.vehicleId === selectedVehicle.id).length === 0 ? (
                <p className="text-slate-500">No maintenance logs recorded for this vehicle.</p>
              ) : (
                (v14?.maintenanceRecords ?? [])
                  .filter((m) => m.vehicleId === selectedVehicle.id)
                  .map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                      <div className="font-medium">{m.maintenanceType} · {m.status}</div>
                      <div className="text-slate-500">{m.description} · {formatCurrency(m.costVnd, currency)}</div>
                    </div>
                  ))
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                void archiveVehicle(selectedVehicle.id);
                pushToast('success', `Archived ${selectedVehicle.registrationPlate}`);
                setSelectedVehicle(null);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50"
            >
              <Archive className="w-4 h-4" /> Archive Vehicle
            </button>
          </div>
        </div>
      )}

      {/* Add Vehicle Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreateVehicle} className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Add Fleet Vehicle</h2>
              <button type="button" onClick={() => setShowAddModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="text-slate-500">Registration Plate *</span>
                <input required value={newPlate} onChange={(e) => setNewPlate(e.target.value)} placeholder="59X1-99888" className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Brand</span>
                <input required value={newBrand} onChange={(e) => setNewBrand(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Model</span>
                <input required value={newModel} onChange={(e) => setNewModel(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Category</span>
                <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as ExtendedVehicleCategory)} className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Ownership</span>
                <select value={newOwnership} onChange={(e) => setNewOwnership(e.target.value as FleetOwnershipType)} className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {OWNERSHIP_OPTIONS.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Daily Rate (VND)</span>
                <input type="number" min={10000} value={newDailyRate} onChange={(e) => setNewDailyRate(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Deposit (VND)</span>
                <input type="number" min={0} value={newDeposit} onChange={(e) => setNewDeposit(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            </div>
            <button type="submit" className="w-full h-10 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white text-xs font-semibold">
              Save Vehicle
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
