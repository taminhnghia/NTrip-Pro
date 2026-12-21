import type {
  ExtendedVehicleCategory,
  FleetVehicleRecord,
  MobilityRentalRecord,
  RentalFulfillmentLeg,
  RentalLifecycleStatus,
  ServiceProviderRelationship,
  VehicleMaintenanceRecord,
} from '../types/v14';

const BLOCKING_RENTAL_STATUSES = new Set<RentalLifecycleStatus>([
  'HELD',
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'READY_FOR_HANDOVER',
  'HANDED_OVER',
  'IN_USE',
  'RETURN_OVERDUE',
  'DISPUTED',
]);

const UNAVAILABLE_VEHICLE_STATUSES = new Set([
  'MAINTENANCE',
  'DAMAGED',
  'OUT_OF_SERVICE',
  'INACTIVE',
]);

export interface FleetScopeContext {
  role: string;
  companyId?: string;
  propertyId?: string;
  partnerId?: string;
  ownerId?: string;
}

/**
 * Enforces strict tenant/property/partner/owner isolation for all fleet listings.
 */
export function getScopedFleetVehicles(
  vehicles: FleetVehicleRecord[],
  scope: FleetScopeContext,
): FleetVehicleRecord[] {
  const isPlatformAdmin = scope.role === 'SUPER_ADMIN' || scope.role === 'PLATFORM_ADMIN';
  return vehicles.filter((v) => {
    if (isPlatformAdmin) {
      if (scope.propertyId && v.propertyId !== scope.propertyId) return false;
      return true;
    }
    if (scope.role === 'PARTNER' || scope.role === 'SUPPLIER') {
      return Boolean(scope.partnerId && v.operatingPartnerId === scope.partnerId);
    }
    if (scope.role === 'VEHICLE_OWNER') {
      return Boolean(scope.ownerId && v.ownerId === scope.ownerId);
    }
    if (scope.companyId && v.companyId !== scope.companyId) return false;
    if (scope.propertyId && v.propertyId !== scope.propertyId) return false;
    return true;
  });
}

export function timeIntervalsOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const aStart = new Date(aStartIso).getTime();
  const aEnd = new Date(aEndIso).getTime();
  const bStart = new Date(bStartIso).getTime();
  const bEnd = new Date(bEndIso).getTime();
  if (![aStart, aEnd, bStart, bEnd].every(Number.isFinite)) return false;
  return aStart < bEnd && bStart < aEnd;
}

export function isRentalActivelyBlocking(rental: MobilityRentalRecord, nowIso: string = new Date().toISOString()): boolean {
  if (!BLOCKING_RENTAL_STATUSES.has(rental.status)) return false;
  if (rental.status === 'HELD' && rental.holdExpiresAt) {
    return new Date(rental.holdExpiresAt).getTime() > new Date(nowIso).getTime();
  }
  return true;
}

export function hasVehicleMaintenanceConflict(
  vehicleId: string,
  startIso: string,
  endIso: string,
  maintenanceRecords: VehicleMaintenanceRecord[],
): VehicleMaintenanceRecord | undefined {
  return maintenanceRecords.find(
    (m) =>
      m.vehicleId === vehicleId &&
      (m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS') &&
      timeIntervalsOverlap(m.startDate, m.endDate, startIso, endIso),
  );
}

export function checkVehicleAvailability(
  vehicle: FleetVehicleRecord,
  pickupAt: string,
  returnAt: string,
  rentals: MobilityRentalRecord[],
  maintenanceRecords: VehicleMaintenanceRecord[],
  excludeRentalId?: string,
  nowIso: string = new Date().toISOString(),
): { available: boolean; reason?: 'INACTIVE' | 'MAINTENANCE_STATUS' | 'MAINTENANCE_SCHEDULE' | 'RENTAL_OVERLAP'; conflictId?: string } {
  if (!vehicle.active) {
    return { available: false, reason: 'INACTIVE' };
  }
  if (UNAVAILABLE_VEHICLE_STATUSES.has(vehicle.operationalStatus)) {
    return { available: false, reason: 'MAINTENANCE_STATUS' };
  }
  const maintConflict = hasVehicleMaintenanceConflict(vehicle.id, pickupAt, returnAt, maintenanceRecords);
  if (maintConflict) {
    return { available: false, reason: 'MAINTENANCE_SCHEDULE', conflictId: maintConflict.id };
  }
  const rentalConflict = rentals.find((r) => {
    if (excludeRentalId && r.id === excludeRentalId) return false;
    const matchesVehicle = r.vehicleId === vehicle.id || Boolean(r.additionalVehicleIds?.includes(vehicle.id));
    if (!matchesVehicle) return false;
    if (!isRentalActivelyBlocking(r, nowIso)) return false;
    return timeIntervalsOverlap(r.pickupAt, r.returnAt, pickupAt, returnAt);
  });
  if (rentalConflict) {
    return { available: false, reason: 'RENTAL_OVERLAP', conflictId: rentalConflict.id };
  }
  return { available: true };
}

export function getAvailableFleetVehicles(
  vehicles: FleetVehicleRecord[],
  rentals: MobilityRentalRecord[],
  maintenanceRecords: VehicleMaintenanceRecord[],
  options: {
    propertyId?: string;
    category?: ExtendedVehicleCategory;
    pickupAt: string;
    returnAt: string;
    nowIso?: string;
  },
): FleetVehicleRecord[] {
  const { propertyId, category, pickupAt, returnAt, nowIso = new Date().toISOString() } = options;
  return vehicles.filter((v) => {
    if (propertyId && v.propertyId !== propertyId) return false;
    if (category && v.vehicleCategory !== category) return false;
    return checkVehicleAvailability(v, pickupAt, returnAt, rentals, maintenanceRecords, undefined, nowIso).available;
  });
}

export interface HybridAllocationProposal {
  totalRequested: number;
  internalCount: number;
  externalCount: number;
  unfulfilledCount: number;
  legs: RentalFulfillmentLeg[];
  internalVehicleIds: string[];
}

/**
 * Splits a multi-vehicle request across available internal/managed fleet first,
 * then fills the shortfall using preferred active external supplier partners.
 */
export function allocateHybridFleet(params: {
  vehicles: FleetVehicleRecord[];
  rentals: MobilityRentalRecord[];
  maintenanceRecords: VehicleMaintenanceRecord[];
  providers: ServiceProviderRelationship[];
  propertyId: string;
  category: ExtendedVehicleCategory;
  quantityRequested: number;
  pickupAt: string;
  returnAt: string;
  referenceRetailDailyVnd: number;
  durationDays: number;
  nowIso?: string;
}): HybridAllocationProposal {
  const {
    vehicles,
    rentals,
    maintenanceRecords,
    providers,
    propertyId,
    category,
    quantityRequested,
    pickupAt,
    returnAt,
    referenceRetailDailyVnd,
    durationDays,
    nowIso = new Date().toISOString(),
  } = params;

  const qty = Math.max(1, Math.floor(quantityRequested));
  const internalCandidates = getAvailableFleetVehicles(vehicles, rentals, maintenanceRecords, {
    propertyId,
    category,
    pickupAt,
    returnAt,
    nowIso,
  }).filter((v) => v.ownershipType === 'OWNED_FLEET' || v.ownershipType === 'MANAGED_FLEET' || v.ownershipType === 'HYBRID_FLEET');

  const assignedInternal = internalCandidates.slice(0, qty);
  const remaining = Math.max(0, qty - assignedInternal.length);
  const legs: RentalFulfillmentLeg[] = [];

  for (const v of assignedInternal) {
    legs.push({
      id: `leg-int-${v.id}`,
      sourceType: 'INTERNAL',
      vehicleId: v.id,
      quantity: 1,
      supplierUnitCostVnd: 0,
      retailUnitPriceVnd: v.dailyRateVnd * Math.max(1, durationDays),
      commissionVnd: 0,
      status: 'ACCEPTED',
    });
  }

  let externalAssigned = 0;
  if (remaining > 0) {
    const sortedProviders = [...providers]
      .filter((p) => p.propertyId === propertyId && p.active)
      .sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.distanceKm - b.distanceKm || b.rating - a.rating);

    const bestProvider = sortedProviders[0];
    if (bestProvider) {
      const retailTotal = referenceRetailDailyVnd * Math.max(1, durationDays);
      const supplierCost = Math.round((retailTotal * bestProvider.negotiatedCostRatePercent) / 100);
      const commission = Math.round((retailTotal * bestProvider.commissionPercent) / 100);
      externalAssigned = remaining;
      legs.push({
        id: `leg-ext-${bestProvider.partnerId}-${Date.now()}`,
        sourceType: 'EXTERNAL_PARTNER',
        partnerId: bestProvider.partnerId,
        partnerName: bestProvider.partnerName,
        quantity: remaining,
        supplierUnitCostVnd: supplierCost,
        retailUnitPriceVnd: retailTotal,
        commissionVnd: commission * remaining,
        status: 'WAITING_SUPPLIER',
        responseDeadlineAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      });
    }
  }

  return {
    totalRequested: qty,
    internalCount: assignedInternal.length,
    externalCount: externalAssigned,
    unfulfilledCount: Math.max(0, qty - assignedInternal.length - externalAssigned),
    legs,
    internalVehicleIds: assignedInternal.map((v) => v.id),
  };
}

export function expireStaleRentalHolds(
  rentals: MobilityRentalRecord[],
  nowIso: string = new Date().toISOString(),
): { nextRentals: MobilityRentalRecord[]; expiredCount: number } {
  const nowMs = new Date(nowIso).getTime();
  let expiredCount = 0;
  const nextRentals = rentals.map((r) => {
    if (r.status === 'HELD' && r.holdExpiresAt && new Date(r.holdExpiresAt).getTime() <= nowMs) {
      expiredCount += 1;
      return { ...r, status: 'CANCELLED' as RentalLifecycleStatus, notes: `${r.notes ?? ''} [HOLD EXPIRED]`.trim(), updatedAt: nowIso };
    }
    return r;
  });
  return { nextRentals, expiredCount };
}

export const RENTAL_TRANSITIONS: Record<RentalLifecycleStatus, RentalLifecycleStatus[]> = {
  DRAFT: ['HELD', 'PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
  HELD: ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
  PENDING_CONFIRMATION: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['READY_FOR_HANDOVER', 'HANDED_OVER', 'CANCELLED', 'NO_SHOW'],
  READY_FOR_HANDOVER: ['HANDED_OVER', 'CANCELLED', 'NO_SHOW'],
  HANDED_OVER: ['IN_USE', 'RETURNED', 'RETURN_OVERDUE', 'DISPUTED'],
  IN_USE: ['RETURN_OVERDUE', 'RETURNED', 'DISPUTED'],
  RETURN_OVERDUE: ['RETURNED', 'DISPUTED'],
  RETURNED: ['INSPECTED', 'DISPUTED'],
  INSPECTED: ['SETTLED', 'DISPUTED'],
  SETTLED: ['COMPLETED', 'DISPUTED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
  DISPUTED: ['INSPECTED', 'SETTLED', 'COMPLETED'],
  NO_SHOW: [],
};

export function canTransitionRentalStatus(from: RentalLifecycleStatus, to: RentalLifecycleStatus): boolean {
  return from === to || RENTAL_TRANSITIONS[from].includes(to);
}

export function detectMaintenanceConflicts(
  vehicleId: string,
  startDate: string,
  endDate: string,
  rentals: MobilityRentalRecord[],
  nowIso: string = new Date().toISOString(),
): string[] {
  return rentals
    .filter(
      (r) =>
        (r.vehicleId === vehicleId || r.additionalVehicleIds?.includes(vehicleId)) &&
        isRentalActivelyBlocking(r, nowIso) &&
        timeIntervalsOverlap(r.pickupAt, r.returnAt, startDate, endDate),
    )
    .map((r) => r.id);
}

export function findReplacementVehicle(
  originalVehicle: FleetVehicleRecord,
  vehicles: FleetVehicleRecord[],
  rentals: MobilityRentalRecord[],
  maintenanceRecords: VehicleMaintenanceRecord[],
  pickupAt: string,
  returnAt: string,
): FleetVehicleRecord | undefined {
  return vehicles.find(
    (v) =>
      v.id !== originalVehicle.id &&
      v.propertyId === originalVehicle.propertyId &&
      v.vehicleCategory === originalVehicle.vehicleCategory &&
      checkVehicleAvailability(v, pickupAt, returnAt, rentals, maintenanceRecords).available,
  );
}
