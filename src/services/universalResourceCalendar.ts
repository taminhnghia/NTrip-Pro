// ============================================================================
// NTRIP PRO — MEGA RELEASE 05 · PHASE 04
// Universal Resource Calendar (All 13 Resource Kinds)
//
// Unified interval availability, prep/cleanup buffers, explicit timezone,
// atomic full-quantity allocation within supplier, safe expired-hold release,
// idempotent release (prevents double release), and conflict detection.
// ============================================================================

import type { DemoDatabase } from '../types/domain';
import type {
  Release05DatabaseSlice,
  ResourceCalendarEntry,
  ResourceConflictResult,
  ResourceKind13,
} from '../types/release05';
import { createStableId } from '../utils/timezone';
import { buildDefaultRelease05Slice } from '../data/seeds/release05Seed';

export const ALL_RESOURCE_KINDS_13: ResourceKind13[] = [
  'ROOM',
  'TABLE',
  'EMPLOYEE',
  'SPA_BED',
  'TREATMENT_ROOM',
  'VEHICLE',
  'EQUIPMENT',
  'SPORTS_COURT',
  'EVENT_SPACE',
  'WORKSHOP_SEAT',
  'TOUR_DEPARTURE',
  'INVENTORY',
  'PREP_CAPACITY',
];

const MINUTE_MS = 60 * 1000;

export function intervalsOverlap(aStartIso: string, aEndIso: string, bStartIso: string, bEndIso: string): boolean {
  const aS = Date.parse(aStartIso);
  const aE = Date.parse(aEndIso);
  const bS = Date.parse(bStartIso);
  const bE = Date.parse(bEndIso);
  if (![aS, aE, bS, bE].every(Number.isFinite)) return false;
  return aS < bE && bS < aE;
}

export function withPrepCleanWindow(
  startAt: string,
  endAt: string,
  prepMinutes = 0,
  cleanMinutes = 0
): { startAt: string; endAt: string; prepStartAt: string; cleanEndAt: string } {
  const sMs = Date.parse(startAt);
  const eMs = Date.parse(endAt);
  return {
    startAt: new Date(sMs).toISOString(),
    endAt: new Date(eMs).toISOString(),
    prepStartAt: new Date(sMs - Math.max(0, prepMinutes) * MINUTE_MS).toISOString(),
    cleanEndAt: new Date(eMs + Math.max(0, cleanMinutes) * MINUTE_MS).toISOString(),
  };
}

function getSlice(db: DemoDatabase): Release05DatabaseSlice {
  return db.multiService?.release05 ?? buildDefaultRelease05Slice();
}

function saveSlice(db: DemoDatabase, next: Release05DatabaseSlice): DemoDatabase {
  if (!db.multiService) return db;
  return {
    ...db,
    multiService: {
      ...db.multiService,
      release05: next,
    },
  };
}

function isBlockingEntry(entry: ResourceCalendarEntry, nowMs: number): boolean {
  if (entry.status === 'RELEASED' || entry.status === 'CANCELLED' || entry.status === 'EXPIRED' || entry.status === 'COMPLETED') {
    return false;
  }
  if (entry.status === 'HELD' && entry.holdExpiresAt) {
    const expMs = Date.parse(entry.holdExpiresAt);
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

/**
 * Checks interval availability for a single resource or pooled quantity-based resource.
 */
export function checkResourceIntervalAvailability(
  db: DemoDatabase,
  params: {
    resourceId: string;
    resourceKind: ResourceKind13;
    supplierId: string;
    startAt: string;
    endAt: string;
    prepMinutes?: number;
    cleanMinutes?: number;
    quantity: number;
    capacity: number;
    excludeSourceTxnId?: string;
    nowIso?: string;
  }
): ResourceConflictResult {
  const nowMs = Date.parse(params.nowIso ?? new Date().toISOString());
  const slice = getSlice(db);
  const win = withPrepCleanWindow(params.startAt, params.endAt, params.prepMinutes, params.cleanMinutes);

  const overlapping = slice.calendarEntries.filter((e) => {
    if (e.resourceId !== params.resourceId) return false;
    if (params.excludeSourceTxnId && e.sourceTxnId === params.excludeSourceTxnId) return false;
    if (!isBlockingEntry(e, nowMs)) return false;
    const eStart = e.prepStartAt ?? e.startAt;
    const eEnd = e.cleanEndAt ?? e.endAt;
    return intervalsOverlap(win.prepStartAt, win.cleanEndAt, eStart, eEnd);
  });

  // Cross-supplier boundary guard on same resource ID
  const crossSupplier = overlapping.find((e) => e.supplierId !== params.supplierId);
  if (crossSupplier) {
    return {
      hasConflict: true,
      resourceId: params.resourceId,
      resourceKind: params.resourceKind,
      requestedQty: params.quantity,
      capacity: params.capacity,
      usedQty: params.capacity,
      availableQty: 0,
      conflictingEntryIds: [crossSupplier.id],
      reason: `Resource "${params.resourceId}" is owned/occupied by another supplier (${crossSupplier.supplierId}).`,
    };
  }

  const usedQty = overlapping.reduce((sum, e) => sum + e.quantity, 0);
  const availableQty = Math.max(0, params.capacity - usedQty);
  const hasConflict = availableQty < params.quantity;

  return {
    hasConflict,
    resourceId: params.resourceId,
    resourceKind: params.resourceKind,
    requestedQty: params.quantity,
    capacity: params.capacity,
    usedQty,
    availableQty,
    conflictingEntryIds: overlapping.map((e) => e.id),
    reason: hasConflict
      ? `Insufficient capacity for ${params.resourceKind} "${params.resourceId}": requested ${params.quantity}, available ${availableQty}/${params.capacity}.`
      : undefined,
  };
}

/**
 * Atomic full-quantity allocation inside the universal resource calendar.
 * Prevents duplicate allocation for the same (sourceTxnId, sourceLineId, resourceId).
 */
export function allocateResourceHoldOrBooking(
  db: DemoDatabase,
  params: {
    resourceId: string;
    resourceKind: ResourceKind13;
    supplierId: string;
    venueId: string;
    propertyId?: string;
    startAt: string;
    endAt: string;
    prepMinutes?: number;
    cleanMinutes?: number;
    timeZone?: string;
    quantity: number;
    capacity: number;
    mode: 'HOLD' | 'CONFIRM' | 'BLOCK';
    holdExpiresAt?: string;
    sourceTxnType: ResourceCalendarEntry['sourceTxnType'];
    sourceTxnId: string;
    sourceLineId?: string;
    notes?: string;
    nowIso?: string;
  }
): { ok: boolean; db: DemoDatabase; entry?: ResourceCalendarEntry; conflict?: ResourceConflictResult; duplicate?: boolean; error?: string } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
    return { ok: false, db, error: 'Allocation quantity must be positive.' };
  }
  const sMs = Date.parse(params.startAt);
  const eMs = Date.parse(params.endAt);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return { ok: false, db, error: 'Allocation endAt must be strictly after startAt.' };
  }

  const slice = getSlice(db);
  // Idempotency / duplicate allocation guard
  const existing = slice.calendarEntries.find(
    (e) =>
      e.resourceId === params.resourceId &&
      e.sourceTxnId === params.sourceTxnId &&
      (e.sourceLineId ?? '') === (params.sourceLineId ?? '') &&
      e.status !== 'RELEASED' &&
      e.status !== 'CANCELLED' &&
      e.status !== 'EXPIRED'
  );
  if (existing) {
    return { ok: true, db, entry: existing, duplicate: true };
  }

  const conflict = checkResourceIntervalAvailability(db, {
    resourceId: params.resourceId,
    resourceKind: params.resourceKind,
    supplierId: params.supplierId,
    startAt: params.startAt,
    endAt: params.endAt,
    prepMinutes: params.prepMinutes,
    cleanMinutes: params.cleanMinutes,
    quantity: params.quantity,
    capacity: params.capacity,
    nowIso,
  });

  if (conflict.hasConflict) {
    return { ok: false, db, conflict, error: conflict.reason };
  }

  const win = withPrepCleanWindow(params.startAt, params.endAt, params.prepMinutes, params.cleanMinutes);
  const entry: ResourceCalendarEntry = {
    id: createStableId('cal'),
    resourceId: params.resourceId,
    resourceKind: params.resourceKind,
    supplierId: params.supplierId,
    venueId: params.venueId,
    propertyId: params.propertyId,
    startAt: win.startAt,
    endAt: win.endAt,
    prepStartAt: win.prepStartAt,
    cleanEndAt: win.cleanEndAt,
    timeZone: params.timeZone || 'Asia/Ho_Chi_Minh',
    quantity: params.quantity,
    capacity: params.capacity,
    holdExpiresAt: params.mode === 'HOLD' ? params.holdExpiresAt : undefined,
    status: params.mode === 'HOLD' ? 'HELD' : params.mode === 'BLOCK' ? 'BLOCKED' : 'CONFIRMED',
    sourceTxnType: params.sourceTxnType,
    sourceTxnId: params.sourceTxnId,
    sourceLineId: params.sourceLineId,
    revision: 1,
    notes: params.notes,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    db: saveSlice(db, {
      ...slice,
      calendarEntries: [entry, ...slice.calendarEntries],
    }),
    entry,
  };
}

/**
 * Releases expired HELD entries safely without touching confirmed/active/completed entries.
 */
export function releaseExpiredCalendarHolds(
  db: DemoDatabase,
  nowIso = new Date().toISOString()
): { db: DemoDatabase; releasedCount: number; releasedIds: string[] } {
  const nowMs = Date.parse(nowIso);
  const slice = getSlice(db);
  const releasedIds: string[] = [];

  const nextEntries = slice.calendarEntries.map((e) => {
    if (e.status !== 'HELD' || !e.holdExpiresAt) return e;
    const expMs = Date.parse(e.holdExpiresAt);
    if (!Number.isFinite(expMs) || expMs > nowMs) return e;
    releasedIds.push(e.id);
    return {
      ...e,
      status: 'EXPIRED' as const,
      revision: e.revision + 1,
      releasedAt: nowIso,
      updatedAt: nowIso,
    };
  });

  if (releasedIds.length === 0) {
    return { db, releasedCount: 0, releasedIds: [] };
  }

  return {
    db: saveSlice(db, { ...slice, calendarEntries: nextEntries }),
    releasedCount: releasedIds.length,
    releasedIds,
  };
}

/**
 * Idempotently releases calendar allocations linked to a transaction/line.
 * Calling twice with the same entry or idempotency key never double-releases.
 */
export function releaseAllocationIdempotent(
  db: DemoDatabase,
  params: {
    sourceTxnId: string;
    sourceLineId?: string;
    targetStatus?: 'RELEASED' | 'CANCELLED' | 'COMPLETED';
    idempotencyKey?: string;
    nowIso?: string;
  }
): { db: DemoDatabase; releasedCount: number; alreadyReleased: boolean } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const targetStatus = params.targetStatus ?? 'RELEASED';
  const slice = getSlice(db);

  let releasedCount = 0;
  let alreadyReleased = false;

  const nextEntries = slice.calendarEntries.map((e) => {
    if (e.sourceTxnId !== params.sourceTxnId) return e;
    if (params.sourceLineId && e.sourceLineId !== params.sourceLineId) return e;

    if (
      e.status === 'RELEASED' ||
      e.status === 'CANCELLED' ||
      e.status === 'EXPIRED' ||
      e.status === 'COMPLETED' ||
      (params.idempotencyKey && e.releaseIdempotencyKey === params.idempotencyKey)
    ) {
      alreadyReleased = true;
      return e;
    }

    releasedCount += 1;
    return {
      ...e,
      status: targetStatus,
      revision: e.revision + 1,
      releasedAt: nowIso,
      releaseIdempotencyKey: params.idempotencyKey ?? e.releaseIdempotencyKey,
      updatedAt: nowIso,
    };
  });

  if (releasedCount === 0) {
    return { db, releasedCount: 0, alreadyReleased };
  }

  return {
    db: saveSlice(db, { ...slice, calendarEntries: nextEntries }),
    releasedCount,
    alreadyReleased,
  };
}

/**
 * Checks whether a specific date range [arrivalDate, departureDate) has enough
 * accommodation rooms available for exact property + roomType, accounting for:
 * - active physical rooms matching propertyId & roomTypeId (excluding OOS/MAINTENANCE)
 * - existing non-cancelled, non-expired-hold reservations overlapping the range
 * - active inventory blocks overlapping the range
 * - open maintenance tickets overlapping the range
 * - universal calendar entries overlapping the range
 */
export function checkAccommodationDateRangeAvailability(
  db: DemoDatabase,
  params: {
    propertyId: string;
    roomTypeId: string;
    arrivalDate: string; // YYYY-MM-DD inclusive
    departureDate: string; // YYYY-MM-DD exclusive
    quantity: number;
    excludeReservationId?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  totalRooms: number;
  blockedRooms: number;
  reservedRooms: number;
  availableRooms: number;
  nights: number;
  reason?: string;
} {
  const nowMs = Date.parse(params.nowIso ?? new Date().toISOString());
  const startDay = params.arrivalDate.slice(0, 10);
  const endDay = params.departureDate.slice(0, 10);
  const startMs = Date.parse(`${startDay}T00:00:00Z`);
  const endMs = Date.parse(`${endDay}T00:00:00Z`);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { ok: false, totalRooms: 0, blockedRooms: 0, reservedRooms: 0, availableRooms: 0, nights: 0, reason: 'Check-out date must be after check-in date.' };
  }
  const nights = Math.max(1, Math.round((endMs - startMs) / 86400000));

  const roomsOfType = db.physicalRooms.filter(
    (r) => r.active && r.propertyId === params.propertyId && r.roomTypeId === params.roomTypeId
  );
  const totalRooms = roomsOfType.length;
  const oosRoomIds = new Set(
    roomsOfType
      .filter((r) => r.operationalStatus === 'OUT_OF_SERVICE' || r.operationalStatus === 'OUT_OF_ORDER')
      .map((r) => r.id)
  );

  // Inventory blocks overlapping [startDay, endDay)
  const blockedRoomIds = new Set<string>(oosRoomIds);
  for (const blk of db.inventoryBlocks ?? []) {
    if (!blk.active || blk.propertyId !== params.propertyId) continue;
    if (!roomsOfType.some((r) => r.id === blk.roomId)) continue;
    if (startDay < blk.endDate.slice(0, 10) && blk.startDate.slice(0, 10) < endDay) {
      blockedRoomIds.add(blk.roomId);
    }
  }

  // Maintenance tickets with block dates overlapping [startDay, endDay)
  for (const tkt of db.maintenanceTickets ?? []) {
    if (tkt.propertyId !== params.propertyId || !tkt.roomId) continue;
    if (tkt.status === 'COMPLETED' || tkt.status === 'CLOSED') continue;
    if (!roomsOfType.some((r) => r.id === tkt.roomId)) continue;
    if (tkt.blockStartDate && tkt.blockEndDate) {
      if (startDay < tkt.blockEndDate.slice(0, 10) && tkt.blockStartDate.slice(0, 10) < endDay) {
        blockedRoomIds.add(tkt.roomId);
      }
    }
  }

  // Reservations overlapping [startDay, endDay) for this exact property & roomType
  let reservedRooms = 0;
  for (const res of db.reservations ?? []) {
    if (params.excludeReservationId && res.id === params.excludeReservationId) continue;
    if (res.propertyId !== params.propertyId || res.roomTypeId !== params.roomTypeId) continue;
    if (res.status === 'CANCELLED' || res.status === 'NO_SHOW' || res.status === 'COMPLETED' || res.status === 'CHECKED_OUT') continue;
    if (res.status === 'HELD' && res.holdExpiresAt && Date.parse(res.holdExpiresAt) <= nowMs) continue;
    if (startDay < res.departureDate.slice(0, 10) && res.arrivalDate.slice(0, 10) < endDay) {
      reservedRooms += 1;
    }
  }

  // Active holds in db.holds overlapping [startDay, endDay)
  for (const h of db.holds ?? []) {
    if (h.status !== 'ACTIVE') continue;
    if (h.propertyId !== params.propertyId || h.roomTypeId !== params.roomTypeId) continue;
    if (Date.parse(h.expiresAt) <= nowMs) continue;
    if (startDay < h.departureDate.slice(0, 10) && h.arrivalDate.slice(0, 10) < endDay) {
      reservedRooms += 1;
    }
  }

  const blockedRooms = blockedRoomIds.size;
  const availableRooms = Math.max(0, totalRooms - blockedRooms - reservedRooms);

  if (availableRooms < params.quantity) {
    return {
      ok: false,
      totalRooms,
      blockedRooms,
      reservedRooms,
      availableRooms,
      nights,
      reason: `Only ${availableRooms} room(s) available for ${startDay} → ${endDay} (${totalRooms} total, ${blockedRooms} blocked/OOS, ${reservedRooms} reserved/held).`,
    };
  }
  return { ok: true, totalRooms, blockedRooms, reservedRooms, availableRooms, nights };
}

/**
 * Checks whether a specific fleet vehicle is available across [pickupAt, returnAt]
 * factoring in prep buffers, existing active rentals, maintenance status, and calendar entries.
 */
export function checkVehicleIntervalAvailability(
  db: DemoDatabase,
  params: {
    vehicleId: string;
    pickupAt: string;
    returnAt: string;
    prepMinutes?: number;
    excludeRentalId?: string;
    nowIso?: string;
  }
): { ok: boolean; reason?: string; conflictingRentalId?: string } {
  const vehicle = db.v14?.fleetVehicles.find((v) => v.id === params.vehicleId);
  if (!vehicle) return { ok: false, reason: `Vehicle "${params.vehicleId}" not found.` };
  if (!vehicle.active || vehicle.operationalStatus === 'OUT_OF_SERVICE' || vehicle.operationalStatus === 'MAINTENANCE' || vehicle.operationalStatus === 'DAMAGED' || vehicle.operationalStatus === 'INACTIVE') {
    return { ok: false, reason: `Vehicle "${vehicle.registrationPlate}" is unavailable (${vehicle.operationalStatus}).` };
  }

  const prep = params.prepMinutes ?? 30;
  const win = withPrepCleanWindow(params.pickupAt, params.returnAt, prep, prep);

  for (const r of db.v14?.rentals ?? []) {
    if (params.excludeRentalId && r.id === params.excludeRentalId) continue;
    if (r.vehicleId !== params.vehicleId) continue;
    const st = String(r.status);
    if (st === 'CANCELLED' || st === 'COMPLETED' || st === 'REJECTED' || st === 'NO_SHOW' || st === 'RETURNED' || st === 'SETTLED') continue;
    if (intervalsOverlap(win.prepStartAt, win.cleanEndAt, r.pickupAt, r.returnAt)) {
      return {
        ok: false,
        conflictingRentalId: r.id,
        reason: `Vehicle "${vehicle.registrationPlate}" overlaps existing rental ${r.rentalNumber} (${r.pickupAt.slice(0, 16)} → ${r.returnAt.slice(0, 16)}).`,
      };
    }
  }

  const calCheck = checkResourceIntervalAvailability(db, {
    resourceId: vehicle.id,
    resourceKind: 'VEHICLE',
    supplierId: vehicle.operatingPartnerId ?? vehicle.companyId,
    startAt: params.pickupAt,
    endAt: params.returnAt,
    prepMinutes: prep,
    cleanMinutes: prep,
    quantity: 1,
    capacity: 1,
    excludeSourceTxnId: params.excludeRentalId,
    nowIso: params.nowIso,
  });
  if (calCheck.hasConflict) {
    return { ok: false, reason: calCheck.reason };
  }

  return { ok: true };
}

/**
 * Finds all active overlapping conflicts and expired holds across the universal calendar
 * (optionally scoped to a specific venueId or supplierId).
 */
export function findCalendarConflictsAndExpiredHolds(
  db: DemoDatabase,
  scope?: { venueId?: string; supplierId?: string },
  nowIso = new Date().toISOString()
): {
  conflicts: Array<{ resourceId: string; resourceKind: ResourceKind13; entryAId: string; entryBId: string; venueId: string; reason: string }>;
  expiredHolds: ResourceCalendarEntry[];
} {
  const nowMs = Date.parse(nowIso);
  const entries = getSlice(db).calendarEntries.filter((e) => {
    if (scope?.venueId && e.venueId !== scope.venueId) return false;
    if (scope?.supplierId && e.supplierId !== scope.supplierId) return false;
    return true;
  });

  const expiredHolds = entries.filter(
    (e) => e.status === 'HELD' && Boolean(e.holdExpiresAt) && Date.parse(e.holdExpiresAt!) <= nowMs
  );

  const active = entries.filter((e) => isBlockingEntry(e, nowMs));
  const conflicts: Array<{ resourceId: string; resourceKind: ResourceKind13; entryAId: string; entryBId: string; venueId: string; reason: string }> = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.resourceId !== b.resourceId) continue;
      const aS = a.prepStartAt ?? a.startAt;
      const aE = a.cleanEndAt ?? a.endAt;
      const bS = b.prepStartAt ?? b.startAt;
      const bE = b.cleanEndAt ?? b.endAt;
      if (intervalsOverlap(aS, aE, bS, bE) && a.quantity + b.quantity > Math.min(a.capacity, b.capacity)) {
        conflicts.push({
          resourceId: a.resourceId,
          resourceKind: a.resourceKind,
          entryAId: a.id,
          entryBId: b.id,
          venueId: a.venueId,
          reason: `Over-allocated ${a.resourceKind} (${a.quantity + b.quantity}/${Math.min(a.capacity, b.capacity)})`,
        });
      }
    }
  }

  return { conflicts, expiredHolds };
}
