// ============================================================================
// NTRIP PRO — MEGA RELEASE 06 · PHASE 02
// Universal Resource Calendar (All 13 Resource Kinds)
//
// Upgrades over Release 05:
// - Sweep-line peak concurrent usage over half-open intervals [start, end),
//   processing end events (-qty) before start events (+qty) at identical timestamps.
// - Authoritative server/canonical capacity lookup (never trusts inflated client caps).
// - Explicit IANA timezone validation and strict interval/integer-quantity checks.
// - Explicit HELD -> CONFIRMED transition (rejects expired holds, no double-alloc).
// - Safe atomic reschedule (validates new interval BEFORE releasing original).
// - Conflicting idempotency / allocation key reuse rejection.
// - Deduplicated accommodation counts across db.reservations and calendarEntries.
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

const DEFAULT_FALLBACK_CAPS: Record<ResourceKind13, number> = {
  ROOM: 1,
  TABLE: 20,
  EMPLOYEE: 1,
  SPA_BED: 1,
  TREATMENT_ROOM: 1,
  VEHICLE: 1,
  EQUIPMENT: 15,
  SPORTS_COURT: 8,
  EVENT_SPACE: 3,
  WORKSHOP_SEAT: 1,
  TOUR_DEPARTURE: 1,
  INVENTORY: 1,
  PREP_CAPACITY: 10,
};

export interface SweepLineInterval {
  startMs: number;
  endMs: number;
  quantity: number;
  id?: string;
}

export interface SweepLinePeakResult {
  peakConcurrentQty: number;
  peakAtMs: number | null;
  peakEntryIds: string[];
}

/**
 * Validates an IANA timezone string (e.g. 'Asia/Ho_Chi_Minh', 'UTC', 'Asia/Tokyo').
 */
export function isValidIanaTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

/**
 * Computes peak concurrent resource usage over the half-open query window
 * [queryStartMs, queryEndMs) using a sweep-line algorithm.
 *
 * Tie-breaking rule: at identical timestamps, END events (-qty) are processed
 * strictly BEFORE START events (+qty), so adjacent bookings [09:00,10:00) and
 * [10:00,11:00) have peak concurrent usage of 1, not 2.
 */
export function computePeakConcurrentUsage(
  intervals: SweepLineInterval[],
  queryStartMs: number,
  queryEndMs: number
): SweepLinePeakResult {
  if (!Number.isFinite(queryStartMs) || !Number.isFinite(queryEndMs) || queryEndMs <= queryStartMs) {
    return { peakConcurrentQty: 0, peakAtMs: null, peakEntryIds: [] };
  }

  type Event = { time: number; delta: number; id?: string };
  const events: Event[] = [];

  for (const iv of intervals) {
    if (!Number.isFinite(iv.startMs) || !Number.isFinite(iv.endMs) || iv.endMs <= iv.startMs) continue;
    if (!Number.isFinite(iv.quantity) || iv.quantity <= 0) continue;
    const clampedStart = Math.max(iv.startMs, queryStartMs);
    const clampedEnd = Math.min(iv.endMs, queryEndMs);
    // Strict half-open overlap check: clampedEnd > clampedStart
    if (clampedEnd <= clampedStart) continue;
    events.push({ time: clampedStart, delta: iv.quantity, id: iv.id });
    events.push({ time: clampedEnd, delta: -iv.quantity, id: iv.id });
  }

  if (events.length === 0) {
    return { peakConcurrentQty: 0, peakAtMs: null, peakEntryIds: [] };
  }

  // Sort by timestamp ascending; END (-qty) before START (+qty) at identical timestamps
  events.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    if (a.delta < 0 && b.delta >= 0) return -1;
    if (b.delta < 0 && a.delta >= 0) return 1;
    return 0;
  });

  let current = 0;
  let peak = 0;
  let peakAtMs: number | null = null;
  const activeIds = new Set<string>();
  let peakEntryIds: string[] = [];

  let i = 0;
  while (i < events.length) {
    const t = events[i].time;
    // Process ALL events at timestamp t together before evaluating peak so
    // end-before-start releases complete atomically at instant t.
    while (i < events.length && events[i].time === t) {
      const ev = events[i];
      current += ev.delta;
      if (ev.id) {
        if (ev.delta > 0) activeIds.add(ev.id);
        else activeIds.delete(ev.id);
      }
      i += 1;
    }
    if (current > peak) {
      peak = current;
      peakAtMs = t;
      peakEntryIds = Array.from(activeIds);
    }
  }

  return { peakConcurrentQty: Math.max(0, peak), peakAtMs, peakEntryIds };
}

/**
 * Resolves authoritative resource capacity from canonical DB records so client
 * metadata cannot inflate capacity above real physical/operational limits.
 */
export function resolveAuthoritativeCapacity(
  db: DemoDatabase,
  params: {
    resourceId: string;
    resourceKind: ResourceKind13;
    clientSuppliedCapacity?: number;
  }
): { capacity: number; source: 'CANONICAL_DB' | 'SERIALIZED_UNIT' | 'DEFAULT_CONFIG' } {
  const { resourceId, resourceKind, clientSuppliedCapacity } = params;

  // Serialized single-unit assets ALWAYS have capacity 1
  if (
    resourceKind === 'VEHICLE' ||
    resourceKind === 'EMPLOYEE' ||
    resourceKind === 'SPA_BED' ||
    resourceKind === 'TREATMENT_ROOM'
  ) {
    return { capacity: 1, source: 'SERIALIZED_UNIT' };
  }

  // Canonical multi-service resource record
  const msRes = db.multiService?.resources?.find((r) => r.id === resourceId);
  if (msRes && Number.isFinite(msRes.capacity) && msRes.capacity > 0) {
    return { capacity: Math.floor(msRes.capacity), source: 'CANONICAL_DB' };
  }

  // Canonical physical room
  const physRoom = db.physicalRooms?.find((r) => r.id === resourceId);
  if (physRoom) {
    return { capacity: 1, source: 'CANONICAL_DB' };
  }

  // Canonical workshop session
  const wsSession = db.marketplace?.v13?.workshopSessions?.find((s) => s.id === resourceId);
  if (wsSession && Number.isFinite(wsSession.capacity) && wsSession.capacity > 0) {
    return { capacity: Math.floor(wsSession.capacity), source: 'CANONICAL_DB' };
  }

  // Canonical tour departure
  const tourDep = db.mega?.departures?.find((d) => d.id === resourceId);
  if (tourDep && Number.isFinite(tourDep.capacity) && tourDep.capacity > 0) {
    return { capacity: Math.floor(tourDep.capacity), source: 'CANONICAL_DB' };
  }

  // Canonical sports/court/venue fallback cap — never let client metadata exceed safe default
  const defaultCap = DEFAULT_FALLBACK_CAPS[resourceKind] ?? 1;
  if (
    typeof clientSuppliedCapacity === 'number' &&
    Number.isInteger(clientSuppliedCapacity) &&
    clientSuppliedCapacity > 0
  ) {
    // Allow narrowing capacity (more restrictive), never inflating above defaultCap
    return {
      capacity: Math.min(clientSuppliedCapacity, defaultCap),
      source: 'DEFAULT_CONFIG',
    };
  }

  return { capacity: defaultCap, source: 'DEFAULT_CONFIG' };
}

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
  if (
    entry.status === 'RELEASED' ||
    entry.status === 'CANCELLED' ||
    entry.status === 'EXPIRED' ||
    entry.status === 'COMPLETED'
  ) {
    return false;
  }
  if (entry.status === 'HELD' && entry.holdExpiresAt) {
    const expMs = Date.parse(entry.holdExpiresAt);
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

/**
 * Checks interval availability using sweep-line peak concurrent usage over
 * half-open intervals [start, end) with end-before-start tie-breaking.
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
    enforceAuthoritativeCapacity?: boolean;
    excludeSourceTxnId?: string;
    excludeSourceLineId?: string;
    nowIso?: string;
  }
): ResourceConflictResult {
  const nowMs = Date.parse(params.nowIso ?? new Date().toISOString());
  const effectiveCapacity = params.enforceAuthoritativeCapacity
    ? resolveAuthoritativeCapacity(db, {
        resourceId: params.resourceId,
        resourceKind: params.resourceKind,
        clientSuppliedCapacity: params.capacity,
      }).capacity
    : params.capacity;

  const sMs = Date.parse(params.startAt);
  const eMs = Date.parse(params.endAt);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return {
      hasConflict: true,
      resourceId: params.resourceId,
      resourceKind: params.resourceKind,
      requestedQty: params.quantity,
      capacity: effectiveCapacity,
      usedQty: effectiveCapacity,
      availableQty: 0,
      conflictingEntryIds: [],
      reason: 'Invalid interval: endAt must be strictly after startAt.',
    };
  }
  if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
    return {
      hasConflict: true,
      resourceId: params.resourceId,
      resourceKind: params.resourceKind,
      requestedQty: params.quantity,
      capacity: effectiveCapacity,
      usedQty: 0,
      availableQty: effectiveCapacity,
      conflictingEntryIds: [],
      reason: 'Allocation quantity must be a positive integer.',
    };
  }

  const slice = getSlice(db);
  const win = withPrepCleanWindow(params.startAt, params.endAt, params.prepMinutes, params.cleanMinutes);
  const qStartMs = Date.parse(win.prepStartAt);
  const qEndMs = Date.parse(win.cleanEndAt);

  const overlapping = slice.calendarEntries.filter((e) => {
    if (e.resourceId !== params.resourceId) return false;
    if (
      params.excludeSourceTxnId &&
      e.sourceTxnId === params.excludeSourceTxnId &&
      (!params.excludeSourceLineId || e.sourceLineId === params.excludeSourceLineId)
    ) {
      return false;
    }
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
      capacity: effectiveCapacity,
      usedQty: effectiveCapacity,
      availableQty: 0,
      conflictingEntryIds: [crossSupplier.id],
      reason: `Resource "${params.resourceId}" is owned/occupied by another supplier (${crossSupplier.supplierId}).`,
    };
  }

  // Sweep-line peak concurrent usage over [qStartMs, qEndMs)
  const sweep = computePeakConcurrentUsage(
    overlapping.map((e) => ({
      id: e.id,
      startMs: Date.parse(e.prepStartAt ?? e.startAt),
      endMs: Date.parse(e.cleanEndAt ?? e.endAt),
      quantity: e.quantity,
    })),
    qStartMs,
    qEndMs
  );

  const usedQty = sweep.peakConcurrentQty;
  const availableQty = Math.max(0, effectiveCapacity - usedQty);
  const hasConflict = availableQty < params.quantity;

  return {
    hasConflict,
    resourceId: params.resourceId,
    resourceKind: params.resourceKind,
    requestedQty: params.quantity,
    capacity: effectiveCapacity,
    usedQty,
    availableQty,
    conflictingEntryIds: hasConflict ? sweep.peakEntryIds : [],
    reason: hasConflict
      ? `Insufficient peak concurrent capacity for ${params.resourceKind} "${params.resourceId}": requested ${params.quantity}, peak used ${usedQty}, available ${availableQty}/${effectiveCapacity}.`
      : undefined,
  };
}

/**
 * Atomic full-quantity allocation inside the universal resource calendar.
 * Prevents duplicate allocation for equivalent payload and REJECTS conflicting
 * key reuse (different interval or quantity for the same active txn/line/resource).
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
    enforceAuthoritativeCapacity?: boolean;
    mode: 'HOLD' | 'CONFIRM' | 'BLOCK';
    holdExpiresAt?: string;
    sourceTxnType: ResourceCalendarEntry['sourceTxnType'];
    sourceTxnId: string;
    sourceLineId?: string;
    notes?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  db: DemoDatabase;
  entry?: ResourceCalendarEntry;
  conflict?: ResourceConflictResult;
  duplicate?: boolean;
  error?: string;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
    return { ok: false, db, error: 'Allocation quantity must be a positive integer.' };
  }
  const sMs = Date.parse(params.startAt);
  const eMs = Date.parse(params.endAt);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return { ok: false, db, error: 'Allocation endAt must be strictly after startAt.' };
  }
  const timeZone = params.timeZone ?? 'Asia/Ho_Chi_Minh';
  if (!isValidIanaTimeZone(timeZone)) {
    return { ok: false, db, error: `Invalid IANA timezone "${params.timeZone}".` };
  }

  const effectiveCapacity = params.enforceAuthoritativeCapacity
    ? resolveAuthoritativeCapacity(db, {
        resourceId: params.resourceId,
        resourceKind: params.resourceKind,
        clientSuppliedCapacity: params.capacity,
      }).capacity
    : params.capacity;

  const slice = getSlice(db);
  // Idempotency / duplicate allocation guard (ignores expired/completed/released/cancelled)
  const existing = slice.calendarEntries.find(
    (e) =>
      e.resourceId === params.resourceId &&
      e.sourceTxnId === params.sourceTxnId &&
      (e.sourceLineId ?? '') === (params.sourceLineId ?? '') &&
      isBlockingEntry(e, nowMs)
  );
  if (existing) {
    const sameInterval =
      Date.parse(existing.startAt) === sMs && Date.parse(existing.endAt) === eMs;
    const sameQty = existing.quantity === params.quantity;
    if (!sameInterval || !sameQty) {
      return {
        ok: false,
        db,
        error: `Conflicting idempotency key reuse for (${params.sourceTxnId}, ${params.sourceLineId ?? ''}, ${params.resourceId}): existing interval/quantity does not match.`,
      };
    }
    return { ok: true, db, entry: existing, duplicate: true };
  }

  if (params.mode === 'HOLD' && params.holdExpiresAt) {
    const expMs = Date.parse(params.holdExpiresAt);
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      return { ok: false, db, error: 'Hold expiration timestamp must be strictly in the future.' };
    }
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
    capacity: effectiveCapacity,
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
    timeZone,
    quantity: params.quantity,
    capacity: effectiveCapacity,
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
 * Explicit HELD -> CONFIRMED transition.
 * Rejects expired holds and never double-allocates capacity.
 */
export function confirmHeldAllocation(
  db: DemoDatabase,
  params: {
    sourceTxnId: string;
    sourceLineId?: string;
    resourceId?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  db: DemoDatabase;
  confirmedCount: number;
  entries: ResourceCalendarEntry[];
  error?: string;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const slice = getSlice(db);

  const targets = slice.calendarEntries.filter(
    (e) =>
      e.sourceTxnId === params.sourceTxnId &&
      (!params.sourceLineId || e.sourceLineId === params.sourceLineId) &&
      (!params.resourceId || e.resourceId === params.resourceId) &&
      (e.status === 'HELD' || e.status === 'CONFIRMED' || e.status === 'EXPIRED')
  );

  if (targets.length === 0) {
    return {
      ok: false,
      db,
      confirmedCount: 0,
      entries: [],
      error: `No held allocation found for transaction "${params.sourceTxnId}".`,
    };
  }

  for (const t of targets) {
    if (t.status === 'EXPIRED') {
      return {
        ok: false,
        db,
        confirmedCount: 0,
        entries: [],
        error: `Cannot confirm expired hold "${t.id}".`,
      };
    }
    if (t.status === 'HELD' && t.holdExpiresAt && Date.parse(t.holdExpiresAt) <= nowMs) {
      return {
        ok: false,
        db,
        confirmedCount: 0,
        entries: [],
        error: `Hold "${t.id}" expired at ${t.holdExpiresAt} and cannot be confirmed.`,
      };
    }
  }

  // Re-verify peak concurrent capacity excluding the transaction's own hold
  for (const t of targets) {
    if (t.status !== 'HELD') continue;
    const conflict = checkResourceIntervalAvailability(db, {
      resourceId: t.resourceId,
      resourceKind: t.resourceKind,
      supplierId: t.supplierId,
      startAt: t.startAt,
      endAt: t.endAt,
      quantity: t.quantity,
      capacity: t.capacity,
      excludeSourceTxnId: t.sourceTxnId,
      excludeSourceLineId: t.sourceLineId,
      nowIso,
    });
    if (conflict.hasConflict) {
      return { ok: false, db, confirmedCount: 0, entries: [], error: conflict.reason };
    }
  }

  const targetIds = new Set(targets.map((t) => t.id));
  let confirmedCount = 0;
  const updatedEntries: ResourceCalendarEntry[] = [];

  const nextEntries = slice.calendarEntries.map((e) => {
    if (!targetIds.has(e.id)) return e;
    if (e.status === 'CONFIRMED') {
      updatedEntries.push(e);
      return e;
    }
    confirmedCount += 1;
    const next: ResourceCalendarEntry = {
      ...e,
      status: 'CONFIRMED',
      holdExpiresAt: undefined,
      revision: e.revision + 1,
      updatedAt: nowIso,
    };
    updatedEntries.push(next);
    return next;
  });

  return {
    ok: true,
    db: saveSlice(db, { ...slice, calendarEntries: nextEntries }),
    confirmedCount,
    entries: updatedEntries,
  };
}

/**
 * Safely reschedules a calendar allocation by validating the NEW interval
 * availability BEFORE mutating/releasing the existing allocation.
 * Failed reschedules leave the original booking untouched.
 */
export function rescheduleCalendarAllocation(
  db: DemoDatabase,
  params: {
    sourceTxnId: string;
    sourceLineId?: string;
    resourceId: string;
    newStartAt: string;
    newEndAt: string;
    prepMinutes?: number;
    cleanMinutes?: number;
    timeZone?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  db: DemoDatabase;
  entry?: ResourceCalendarEntry;
  error?: string;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const sMs = Date.parse(params.newStartAt);
  const eMs = Date.parse(params.newEndAt);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return { ok: false, db, error: 'Reschedule endAt must be strictly after startAt.' };
  }
  if (params.timeZone && !isValidIanaTimeZone(params.timeZone)) {
    return { ok: false, db, error: `Invalid IANA timezone "${params.timeZone}".` };
  }

  const slice = getSlice(db);
  const existing = slice.calendarEntries.find(
    (e) =>
      e.sourceTxnId === params.sourceTxnId &&
      (!params.sourceLineId || e.sourceLineId === params.sourceLineId) &&
      e.resourceId === params.resourceId &&
      (e.status === 'HELD' || e.status === 'CONFIRMED' || e.status === 'ACTIVE')
  );
  if (!existing) {
    return { ok: false, db, error: 'Active allocation to reschedule was not found.' };
  }

  // STEP 1: Validate new interval availability BEFORE touching the original record
  const conflict = checkResourceIntervalAvailability(db, {
    resourceId: existing.resourceId,
    resourceKind: existing.resourceKind,
    supplierId: existing.supplierId,
    startAt: params.newStartAt,
    endAt: params.newEndAt,
    prepMinutes: params.prepMinutes,
    cleanMinutes: params.cleanMinutes,
    quantity: existing.quantity,
    capacity: existing.capacity,
    excludeSourceTxnId: existing.sourceTxnId,
    excludeSourceLineId: existing.sourceLineId,
    nowIso,
  });

  if (conflict.hasConflict) {
    return { ok: false, db, error: conflict.reason };
  }

  // STEP 2: Atomically replace interval on the original entry
  const win = withPrepCleanWindow(params.newStartAt, params.newEndAt, params.prepMinutes, params.cleanMinutes);
  const updated: ResourceCalendarEntry = {
    ...existing,
    startAt: win.startAt,
    endAt: win.endAt,
    prepStartAt: win.prepStartAt,
    cleanEndAt: win.cleanEndAt,
    timeZone: params.timeZone ?? existing.timeZone,
    revision: existing.revision + 1,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    db: saveSlice(db, {
      ...slice,
      calendarEntries: slice.calendarEntries.map((e) => (e.id === existing.id ? updated : e)),
    }),
    entry: updated,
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
 * accommodation rooms available for exact property + roomType.
 * Deduplicates reservations that also have mirrored universal calendar entries.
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
    return {
      ok: false,
      totalRooms: 0,
      blockedRooms: 0,
      reservedRooms: 0,
      availableRooms: 0,
      nights: 0,
      reason: 'Check-out date must be after check-in date.',
    };
  }
  if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
    return {
      ok: false,
      totalRooms: 0,
      blockedRooms: 0,
      reservedRooms: 0,
      availableRooms: 0,
      nights: 0,
      reason: 'Room quantity must be a positive integer.',
    };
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

  // Build sweep-line intervals across reservations, holds, and NON-DUPLICATED calendar entries
  const intervals: SweepLineInterval[] = [];
  const countedReservationIds = new Set<string>();

  for (const res of db.reservations ?? []) {
    if (params.excludeReservationId && res.id === params.excludeReservationId) continue;
    if (res.propertyId !== params.propertyId || res.roomTypeId !== params.roomTypeId) continue;
    if (res.status === 'CANCELLED' || res.status === 'NO_SHOW' || res.status === 'COMPLETED' || res.status === 'CHECKED_OUT') continue;
    if (res.status === 'HELD' && res.holdExpiresAt && Date.parse(res.holdExpiresAt) <= nowMs) continue;
    const rStart = Date.parse(`${res.arrivalDate.slice(0, 10)}T00:00:00Z`);
    const rEnd = Date.parse(`${res.departureDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isFinite(rStart) && Number.isFinite(rEnd) && rEnd > rStart) {
      intervals.push({ id: res.id, startMs: rStart, endMs: rEnd, quantity: 1 });
      countedReservationIds.add(res.id);
    }
  }

  for (const h of db.holds ?? []) {
    if (h.status !== 'ACTIVE') continue;
    if (h.propertyId !== params.propertyId || h.roomTypeId !== params.roomTypeId) continue;
    if (Date.parse(h.expiresAt) <= nowMs) continue;
    const hStart = Date.parse(`${h.arrivalDate.slice(0, 10)}T00:00:00Z`);
    const hEnd = Date.parse(`${h.departureDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isFinite(hStart) && Number.isFinite(hEnd) && hEnd > hStart) {
      intervals.push({ id: h.id, startMs: hStart, endMs: hEnd, quantity: 1 });
      countedReservationIds.add(h.id);
    }
  }

  // Include calendar entries for this property/roomType ONLY if not already mirrored from db.reservations
  const slice = getSlice(db);
  for (const ce of slice.calendarEntries) {
    if (ce.resourceKind !== 'ROOM' || ce.propertyId !== params.propertyId) continue;
    if (ce.resourceId !== params.roomTypeId && !roomsOfType.some((r) => r.id === ce.resourceId)) continue;
    if (!isBlockingEntry(ce, nowMs)) continue;
    if (countedReservationIds.has(ce.sourceTxnId)) continue;
    const cStart = Date.parse(`${ce.startAt.slice(0, 10)}T00:00:00Z`);
    const cEnd = Date.parse(`${ce.endAt.slice(0, 10)}T00:00:00Z`);
    if (Number.isFinite(cStart) && Number.isFinite(cEnd) && cEnd > cStart) {
      intervals.push({ id: ce.id, startMs: cStart, endMs: cEnd, quantity: ce.quantity });
    }
  }

  const peak = computePeakConcurrentUsage(intervals, startMs, endMs);
  const reservedRooms = peak.peakConcurrentQty;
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
      reason: `Only ${availableRooms} room(s) available for ${startDay} → ${endDay} (${totalRooms} total, ${blockedRooms} blocked/OOS, ${reservedRooms} peak reserved/held).`,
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
  const sMs = Date.parse(params.pickupAt);
  const eMs = Date.parse(params.returnAt);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return { ok: false, reason: 'Rental returnAt must be strictly after pickupAt.' };
  }

  const vehicle = db.v14?.fleetVehicles.find((v) => v.id === params.vehicleId);
  if (!vehicle) return { ok: false, reason: `Vehicle "${params.vehicleId}" not found.` };
  if (
    !vehicle.active ||
    vehicle.operationalStatus === 'OUT_OF_SERVICE' ||
    vehicle.operationalStatus === 'MAINTENANCE' ||
    vehicle.operationalStatus === 'DAMAGED' ||
    vehicle.operationalStatus === 'INACTIVE'
  ) {
    return {
      ok: false,
      reason: `Vehicle "${vehicle.registrationPlate}" is unavailable (${vehicle.operationalStatus}).`,
    };
  }

  const prep = params.prepMinutes ?? 30;
  const win = withPrepCleanWindow(params.pickupAt, params.returnAt, prep, prep);

  for (const r of db.v14?.rentals ?? []) {
    if (params.excludeRentalId && r.id === params.excludeRentalId) continue;
    if (r.vehicleId !== params.vehicleId) continue;
    const st = String(r.status);
    if (
      st === 'CANCELLED' ||
      st === 'COMPLETED' ||
      st === 'REJECTED' ||
      st === 'NO_SHOW' ||
      st === 'RETURNED' ||
      st === 'SETTLED'
    ) {
      continue;
    }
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
 * Finds all active over-allocated resources using sweep-line peak concurrency
 * (not naive pairwise sums) and all expired holds across the universal calendar.
 */
export function findCalendarConflictsAndExpiredHolds(
  db: DemoDatabase,
  scope?: { venueId?: string; supplierId?: string },
  nowIso = new Date().toISOString()
): {
  conflicts: Array<{
    resourceId: string;
    resourceKind: ResourceKind13;
    entryAId: string;
    entryBId: string;
    venueId: string;
    reason: string;
  }>;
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
  const byResource = new Map<string, ResourceCalendarEntry[]>();
  for (const e of active) {
    const arr = byResource.get(e.resourceId) ?? [];
    arr.push(e);
    byResource.set(e.resourceId, arr);
  }

  const conflicts: Array<{
    resourceId: string;
    resourceKind: ResourceKind13;
    entryAId: string;
    entryBId: string;
    venueId: string;
    reason: string;
  }> = [];

  for (const [resourceId, group] of byResource.entries()) {
    if (group.length < 2) continue;
    const minStart = Math.min(...group.map((e) => Date.parse(e.prepStartAt ?? e.startAt)));
    const maxEnd = Math.max(...group.map((e) => Date.parse(e.cleanEndAt ?? e.endAt)));
    const minCap = Math.min(...group.map((e) => e.capacity));
    const peak = computePeakConcurrentUsage(
      group.map((e) => ({
        id: e.id,
        startMs: Date.parse(e.prepStartAt ?? e.startAt),
        endMs: Date.parse(e.cleanEndAt ?? e.endAt),
        quantity: e.quantity,
      })),
      minStart,
      maxEnd
    );
    if (peak.peakConcurrentQty > minCap) {
      const aId = peak.peakEntryIds[0] ?? group[0].id;
      const bId = peak.peakEntryIds[1] ?? group[1].id;
      conflicts.push({
        resourceId,
        resourceKind: group[0].resourceKind,
        entryAId: aId,
        entryBId: bId,
        venueId: group[0].venueId,
        reason: `Over-allocated ${group[0].resourceKind} peak ${peak.peakConcurrentQty}/${minCap} at ${peak.peakAtMs ? new Date(peak.peakAtMs).toISOString() : 'unknown'}`,
      });
    }
  }

  return { conflicts, expiredHolds };
}
