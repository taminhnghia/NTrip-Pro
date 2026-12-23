// ============================================================================
// NTRIP PRO — MEGA RELEASE 06 · PHASES 05, 07, 08
// Smart Multi-Service Visit Builder V3, Multi-Supplier Itinerary Orchestrator,
// Operational Preparation Task Engine, and Mid-Visit Add-On Billing Helper.
// ============================================================================

import type { CanonicalItemType15 } from '../types/release03';
import { createStableId } from '../utils/timezone';
import { computePeakConcurrentUsage } from './universalResourceCalendar';
import {
  DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES,
  estimateTravelBufferMinutes,
  type GeoPoint,
} from './geoProviderAdapters';

export type VisitOptimizationStrategy =
  | 'FASTEST_VISIT'
  | 'EARLIEST_AVAILABLE'
  | 'PREFERRED_STAFF'
  | 'SAME_ROOM_WHERE_POSSIBLE';

export interface VisitParticipantInput {
  id: string;
  name: string;
}

export interface VisitServiceLineInput {
  lineId: string;
  serviceId: string;
  serviceName: string;
  participantId: string;
  durationMinutes: number;
  prepMinutes?: number;
  cleanMinutes?: number;
  priceVnd: number;
  depositVnd?: number;
  preferredStaffId?: string;
  availableStaffIds: string[];
  preferredRoomId?: string;
  availableRoomIds: string[];
  allowSimultaneousWithTags?: string[];
  compatibilityTag?: string;
  dependsOnLineIds?: string[];
}

export interface VisitScheduleSegment {
  lineId: string;
  serviceId: string;
  serviceName: string;
  participantId: string;
  staffId: string;
  roomId: string;
  startAt: string;
  endAt: string;
  waitMinutes: number;
  priceVnd: number;
  depositVnd: number;
}

export interface VisitSchedulePlan {
  strategy: VisitOptimizationStrategy;
  segments: VisitScheduleSegment[];
  startAt: string;
  endAt: string;
  totalDurationMinutes: number;
  totalWaitingMinutes: number;
  subtotalVnd: number;
  depositVnd: number;
  totalVnd: number;
  preferredStaffMatches: number;
  distinctRoomsUsed: number;
  conflicts: string[];
}

export interface SmartVisitBuildResult {
  ok: boolean;
  recommended?: VisitSchedulePlan;
  alternative?: VisitSchedulePlan;
  warnings: string[];
  error?: string;
}

const MIN_MS = 60_000;

function hasConflictForResource(
  existing: Array<{ startMs: number; endMs: number }>,
  startMs: number,
  endMs: number
): boolean {
  const res = computePeakConcurrentUsage(
    existing.map((e) => ({ startMs: e.startMs, endMs: e.endMs, quantity: 1 })),
    startMs,
    endMs
  );
  return res.peakConcurrentQty >= 1;
}

function buildPlanForStrategy(params: {
  participants: VisitParticipantInput[];
  lines: VisitServiceLineInput[];
  arrivalStartMs: number;
  maxWaitingMinutes: number;
  strategy: VisitOptimizationStrategy;
}): VisitSchedulePlan {
  const { lines, arrivalStartMs, maxWaitingMinutes, strategy } = params;
  const staffBusy = new Map<string, Array<{ startMs: number; endMs: number }>>();
  const roomBusy = new Map<string, Array<{ startMs: number; endMs: number }>>();
  const participantBusy = new Map<string, Array<{ startMs: number; endMs: number; tag?: string; allowWith: string[] }>>();
  const scheduledByLine = new Map<string, VisitScheduleSegment>();
  const preferredRoomByParticipant = new Map<string, string>();
  const segments: VisitScheduleSegment[] = [];
  const conflicts: string[] = [];

  // Respect explicit dependencies with topological ordering
  const remaining = [...lines];
  const ordered: VisitServiceLineInput[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (remaining.length > 0 && guard < lines.length * 2 + 5) {
    guard += 1;
    const idx = remaining.findIndex((l) => (l.dependsOnLineIds ?? []).every((d) => seen.has(d)));
    if (idx < 0) {
      ordered.push(...remaining);
      break;
    }
    const [picked] = remaining.splice(idx, 1);
    ordered.push(picked);
    seen.add(picked.lineId);
  }

  for (const line of ordered) {
    const dur = Math.max(5, Math.floor(line.durationMinutes));
    const prep = Math.max(0, Math.floor(line.prepMinutes ?? 0));
    const clean = Math.max(0, Math.floor(line.cleanMinutes ?? 0));

    let earliestMs = arrivalStartMs;
    for (const depId of line.dependsOnLineIds ?? []) {
      const dep = scheduledByLine.get(depId);
      if (dep) earliestMs = Math.max(earliestMs, Date.parse(dep.endAt));
    }

    // Determine candidate staff order based on strategy
    const staffCandidates = [...line.availableStaffIds];
    if (line.preferredStaffId && staffCandidates.includes(line.preferredStaffId)) {
      if (strategy === 'PREFERRED_STAFF' || strategy === 'SAME_ROOM_WHERE_POSSIBLE') {
        staffCandidates.sort((a, b) => (a === line.preferredStaffId ? -1 : b === line.preferredStaffId ? 1 : 0));
      }
    }

    // Determine candidate room order based on strategy
    const roomCandidates = [...line.availableRoomIds];
    const stickyRoom = preferredRoomByParticipant.get(line.participantId);
    if (strategy === 'SAME_ROOM_WHERE_POSSIBLE') {
      roomCandidates.sort((a, b) => {
        if (a === stickyRoom) return -1;
        if (b === stickyRoom) return 1;
        if (a === line.preferredRoomId) return -1;
        if (b === line.preferredRoomId) return 1;
        return 0;
      });
    } else if (line.preferredRoomId && roomCandidates.includes(line.preferredRoomId)) {
      roomCandidates.sort((a, b) => (a === line.preferredRoomId ? -1 : b === line.preferredRoomId ? 1 : 0));
    }

    // Search forward in 15-minute increments for the earliest conflict-free slot
    let bestChoice: { startMs: number; endMs: number; staffId: string; roomId: string } | null = null;
    for (let offset = 0; offset <= 8 * 60; offset += 15) {
      const startMs = earliestMs + offset * MIN_MS;
      const endMs = startMs + dur * MIN_MS;
      const blockStart = startMs - prep * MIN_MS;
      const blockEnd = endMs + clean * MIN_MS;

      // Participant overlap check (allow compatible simultaneous services!)
      const pSlots = participantBusy.get(line.participantId) ?? [];
      const pConflict = pSlots.some((s) => {
        if (!(startMs < s.endMs && s.startMs < endMs)) return false;
        const mutual =
          Boolean(line.compatibilityTag && s.allowWith.includes(line.compatibilityTag)) ||
          Boolean(s.tag && (line.allowSimultaneousWithTags ?? []).includes(s.tag));
        return !mutual;
      });
      if (pConflict) continue;

      // Find first available staff + room
      const freeStaff = staffCandidates.find((stId) => !hasConflictForResource(staffBusy.get(stId) ?? [], blockStart, blockEnd));
      const freeRoom = roomCandidates.find((rmId) => !hasConflictForResource(roomBusy.get(rmId) ?? [], blockStart, blockEnd));
      if (freeStaff && freeRoom) {
        bestChoice = { startMs, endMs, staffId: freeStaff, roomId: freeRoom };
        break;
      }
    }

    if (!bestChoice) {
      conflicts.push(`No conflict-free slot found for "${line.serviceName}" (${line.participantId}).`);
      continue;
    }

    const waitMinutes = Math.max(0, Math.round((bestChoice.startMs - earliestMs) / MIN_MS));
    if (waitMinutes > maxWaitingMinutes) {
      conflicts.push(`Wait time for "${line.serviceName}" (${waitMinutes}m) exceeds limit (${maxWaitingMinutes}m).`);
    }

    const bStart = bestChoice.startMs - prep * MIN_MS;
    const bEnd = bestChoice.endMs + clean * MIN_MS;
    staffBusy.set(bestChoice.staffId, [...(staffBusy.get(bestChoice.staffId) ?? []), { startMs: bStart, endMs: bEnd }]);
    roomBusy.set(bestChoice.roomId, [...(roomBusy.get(bestChoice.roomId) ?? []), { startMs: bStart, endMs: bEnd }]);
    participantBusy.set(line.participantId, [
      ...(participantBusy.get(line.participantId) ?? []),
      {
        startMs: bestChoice.startMs,
        endMs: bestChoice.endMs,
        tag: line.compatibilityTag,
        allowWith: line.allowSimultaneousWithTags ?? [],
      },
    ]);
    if (!preferredRoomByParticipant.has(line.participantId)) {
      preferredRoomByParticipant.set(line.participantId, bestChoice.roomId);
    }

    const seg: VisitScheduleSegment = {
      lineId: line.lineId,
      serviceId: line.serviceId,
      serviceName: line.serviceName,
      participantId: line.participantId,
      staffId: bestChoice.staffId,
      roomId: bestChoice.roomId,
      startAt: new Date(bestChoice.startMs).toISOString(),
      endAt: new Date(bestChoice.endMs).toISOString(),
      waitMinutes,
      priceVnd: line.priceVnd,
      depositVnd: line.depositVnd ?? Math.round(line.priceVnd * 0.3),
    };
    scheduledByLine.set(line.lineId, seg);
    segments.push(seg);
  }

  const startMsAll = segments.length ? Math.min(...segments.map((s) => Date.parse(s.startAt))) : arrivalStartMs;
  const endMsAll = segments.length ? Math.max(...segments.map((s) => Date.parse(s.endAt))) : arrivalStartMs;
  const subtotalVnd = segments.reduce((sum, s) => sum + s.priceVnd, 0);
  const depositVnd = segments.reduce((sum, s) => sum + s.depositVnd, 0);
  const preferredStaffMatches = segments.filter((s) => {
    const orig = lines.find((l) => l.lineId === s.lineId);
    return Boolean(orig?.preferredStaffId && s.staffId === orig.preferredStaffId);
  }).length;
  const distinctRoomsUsed = new Set(segments.map((s) => s.roomId)).size;

  return {
    strategy,
    segments,
    startAt: new Date(startMsAll).toISOString(),
    endAt: new Date(endMsAll).toISOString(),
    totalDurationMinutes: Math.max(0, Math.round((endMsAll - startMsAll) / MIN_MS)),
    totalWaitingMinutes: segments.reduce((sum, s) => sum + s.waitMinutes, 0),
    subtotalVnd,
    depositVnd,
    totalVnd: subtotalVnd,
    preferredStaffMatches,
    distinctRoomsUsed,
    conflicts,
  };
}

/**
 * Generates a recommended schedule plus an alternative optimization schedule.
 */
export function buildSmartVisitPlansV3(input: {
  participants: VisitParticipantInput[];
  lines: VisitServiceLineInput[];
  arrivalStartAt: string;
  maxWaitingMinutes?: number;
  strategy: VisitOptimizationStrategy;
}): SmartVisitBuildResult {
  const arrivalStartMs = Date.parse(input.arrivalStartAt);
  if (!Number.isFinite(arrivalStartMs)) {
    return { ok: false, warnings: [], error: 'Invalid arrivalStartAt timestamp.' };
  }
  if (input.lines.length === 0) {
    return { ok: false, warnings: [], error: 'At least one service line is required.' };
  }

  const maxWait = input.maxWaitingMinutes ?? 45;
  const recommended = buildPlanForStrategy({
    participants: input.participants,
    lines: input.lines,
    arrivalStartMs,
    maxWaitingMinutes: maxWait,
    strategy: input.strategy,
  });

  const altStrategy: VisitOptimizationStrategy =
    input.strategy === 'FASTEST_VISIT' ? 'PREFERRED_STAFF' : 'FASTEST_VISIT';
  const alternative = buildPlanForStrategy({
    participants: input.participants,
    lines: input.lines,
    arrivalStartMs,
    maxWaitingMinutes: maxWait,
    strategy: altStrategy,
  });

  const warnings = [...recommended.conflicts];
  return {
    ok: recommended.segments.length === input.lines.length && recommended.conflicts.length === 0,
    recommended,
    alternative,
    warnings,
  };
}

// ============================================================================
// PHASE 08: OPERATIONAL PREPARATION TASK WORKFLOW
// ============================================================================

export type PreparationTaskStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED';

export type OperationalStationQueue =
  | 'KITCHEN'
  | 'COFFEE_BAR'
  | 'TREATMENT_ROOM'
  | 'VEHICLE_HANDOVER'
  | 'EQUIPMENT_HANDOVER'
  | 'TOUR_DEPARTURE'
  | 'FRONT_DESK';

export interface PreparationTask {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  station: OperationalStationQueue;
  title: string;
  status: PreparationTaskStatus;
  assignedTo?: string;
  dueAt: string;
  auditLog: Array<{ status: PreparationTaskStatus; actorId: string; at: string; note?: string }>;
  createdAt: string;
  updatedAt: string;
}

const LEGAL_PREP_TRANSITIONS: Record<PreparationTaskStatus, PreparationTaskStatus[]> = {
  PENDING: ['ASSIGNED', 'IN_PROGRESS', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'READY', 'CANCELLED'],
  IN_PROGRESS: ['READY', 'DELIVERED', 'CANCELLED'],
  READY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [], // Immutable in audit trail
  CANCELLED: [],
};

export function stationForItemType(itemType: CanonicalItemType15, title?: string): OperationalStationQueue {
  if (itemType === 'FOOD_BEVERAGE') {
    return /coffee|espresso|latte|matcha|tea|cà phê|bakery/i.test(title ?? '') ? 'COFFEE_BAR' : 'KITCHEN';
  }
  if (itemType === 'SCHEDULED_SERVICE' || itemType === 'SERVICE_PACKAGE') return 'TREATMENT_ROOM';
  if (itemType === 'VEHICLE_RENTAL') return 'VEHICLE_HANDOVER';
  if (itemType === 'EQUIPMENT_RENTAL' || itemType === 'SPORTS_COURT') return 'EQUIPMENT_HANDOVER';
  if (itemType === 'TOUR' || itemType === 'WORKSHOP' || itemType === 'TICKET') return 'TOUR_DEPARTURE';
  return 'FRONT_DESK';
}

export function generatePreparationTasksFromLines(
  orderId: string,
  lines: Array<{
    lineId: string;
    venueId: string;
    itemType: CanonicalItemType15;
    title: string;
    dueAt: string;
  }>,
  nowIso = new Date().toISOString()
): PreparationTask[] {
  return lines.map((l) => ({
    id: createStableId('prep'),
    orderId,
    lineId: l.lineId,
    venueId: l.venueId,
    station: stationForItemType(l.itemType, l.title),
    title: l.title,
    status: 'PENDING',
    dueAt: l.dueAt,
    auditLog: [{ status: 'PENDING', actorId: 'system-generator', at: nowIso }],
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function transitionPreparationTaskStatus(
  task: PreparationTask,
  nextStatus: PreparationTaskStatus,
  actorId: string,
  nowIso = new Date().toISOString(),
  note?: string
): { ok: boolean; task: PreparationTask; error?: string } {
  const allowed = LEGAL_PREP_TRANSITIONS[task.status];
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      task,
      error: `Illegal preparation task transition "${task.status}" -> "${nextStatus}".`,
    };
  }
  return {
    ok: true,
    task: {
      ...task,
      status: nextStatus,
      assignedTo: nextStatus === 'ASSIGNED' ? actorId : task.assignedTo,
      auditLog: [...task.auditLog, { status: nextStatus, actorId, at: nowIso, note }],
      updatedAt: nowIso,
    },
  };
}

export function syncPreparationTasksOnReschedule(
  tasks: PreparationTask[],
  orderId: string,
  lineId: string,
  newDueAt: string,
  nowIso = new Date().toISOString()
): PreparationTask[] {
  return tasks.map((t) => {
    if (t.orderId !== orderId || t.lineId !== lineId) return t;
    if (t.status === 'DELIVERED' || t.status === 'CANCELLED') return t;
    return {
      ...t,
      dueAt: newDueAt,
      auditLog: [...t.auditLog, { status: t.status, actorId: 'reschedule-sync', at: nowIso, note: `Rescheduled dueAt to ${newDueAt}` }],
      updatedAt: nowIso,
    };
  });
}

export function syncPreparationTasksOnCancel(
  tasks: PreparationTask[],
  orderId: string,
  lineId?: string,
  nowIso = new Date().toISOString()
): PreparationTask[] {
  return tasks.map((t) => {
    if (t.orderId !== orderId) return t;
    if (lineId && t.lineId !== lineId) return t;
    // Completed/delivered tasks stay intact in audit trail!
    if (t.status === 'DELIVERED' || t.status === 'CANCELLED') return t;
    return {
      ...t,
      status: 'CANCELLED',
      auditLog: [...t.auditLog, { status: 'CANCELLED', actorId: 'cancel-sync', at: nowIso, note: 'Unfulfilled task cancelled with booking.' }],
      updatedAt: nowIso,
    };
  });
}

// ============================================================================
// PHASE 08: MID-VISIT ADDITIONAL PURCHASES (SINGLE COMBINED BILL)
// ============================================================================

export interface CombinedVisitBill {
  parentOrderId: string;
  currency: 'VND';
  lines: Array<{
    id: string;
    idempotencyKey?: string;
    title: string;
    quantity: number;
    unitPriceVnd: number;
    totalVnd: number;
    source: 'INITIAL_BOOKING' | 'MID_VISIT_ADDON';
    addedAt: string;
  }>;
  subtotalVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  updatedAt: string;
}

export function appendMidVisitAddonToBill(
  bill: CombinedVisitBill,
  addon: {
    idempotencyKey: string;
    title: string;
    quantity: number;
    unitPriceVnd: number;
  },
  nowIso = new Date().toISOString()
): { ok: boolean; bill: CombinedVisitBill; duplicate?: boolean; error?: string } {
  if (!Number.isInteger(addon.quantity) || addon.quantity <= 0 || addon.unitPriceVnd < 0) {
    return { ok: false, bill, error: 'Add-on quantity must be a positive integer and price non-negative.' };
  }
  const existing = bill.lines.find((l) => l.idempotencyKey && l.idempotencyKey === addon.idempotencyKey);
  if (existing) {
    return { ok: true, bill, duplicate: true };
  }
  const lineTotal = addon.quantity * addon.unitPriceVnd;
  const nextLines = [
    ...bill.lines,
    {
      id: createStableId('addon'),
      idempotencyKey: addon.idempotencyKey,
      title: addon.title,
      quantity: addon.quantity,
      unitPriceVnd: addon.unitPriceVnd,
      totalVnd: lineTotal,
      source: 'MID_VISIT_ADDON' as const,
      addedAt: nowIso,
    },
  ];
  const subtotalVnd = nextLines.reduce((s, l) => s + l.totalVnd, 0);
  return {
    ok: true,
    bill: {
      ...bill,
      lines: nextLines,
      subtotalVnd,
      outstandingVnd: Math.max(0, subtotalVnd - bill.paidVnd),
      updatedAt: nowIso,
    },
  };
}

// ============================================================================
// PHASE 07: MULTI-SUPPLIER TRIP & VISIT ORCHESTRATOR
// ============================================================================

export type SupplierConfirmationStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'ALTERNATIVE_PROPOSED'
  | 'CANCELLED';

export interface MultiSupplierItineraryItem {
  lineId: string;
  supplierId: string;
  supplierName: string;
  itemType: CanonicalItemType15;
  title: string;
  participantIds: string[];
  startAt: string;
  endAt: string;
  priceVnd: number;
  status: SupplierConfirmationStatus;
  coordinates?: GeoPoint;
  customTravelMinutes?: number;
  proposedAlternative?: {
    altTitle: string;
    altStartAt: string;
    altEndAt: string;
    altPriceVnd: number;
    customerApproved: boolean;
  };
}

export interface MultiSupplierOrchestrationResult {
  parentOrderId: string;
  supplierGroups: Array<{
    supplierId: string;
    supplierName: string;
    status: SupplierConfirmationStatus;
    subtotalVnd: number;
    items: MultiSupplierItineraryItem[];
  }>;
  travelTimeAssumptions: Array<{
    fromLineId: string;
    toLineId: string;
    estimatedMinutes: number;
    distanceKm?: number;
    basis?: 'CUSTOM_OVERRIDE' | 'DISTANCE_ESTIMATE' | 'DEFAULT_FALLBACK';
    isDemoAssumption: true;
    note: string;
  }>;
  participantConflicts: string[];
  parentOrderTotalVnd: number;
  activeSubordersTotalVnd: number;
  reconciliationBalanced: boolean;
  deltaVnd: number;
}

const DEMO_INTER_SUPPLIER_TRAVEL_MINUTES = DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES;

export function orchestrateMultiSupplierItinerary(
  parentOrderId: string,
  items: MultiSupplierItineraryItem[],
  declaredParentTotalVnd?: number
): MultiSupplierOrchestrationResult {
  const bySupplier = new Map<string, MultiSupplierItineraryItem[]>();
  for (const item of items) {
    const arr = bySupplier.get(item.supplierId) ?? [];
    arr.push(item);
    bySupplier.set(item.supplierId, arr);
  }

  const supplierGroups = Array.from(bySupplier.entries()).map(([supplierId, list]) => {
    const active = list.filter((i) => i.status !== 'CANCELLED' && i.status !== 'REJECTED');
    const subtotalVnd = active.reduce((s, i) => s + i.priceVnd, 0);
    const groupStatus: SupplierConfirmationStatus = list.every((i) => i.status === 'CONFIRMED')
      ? 'CONFIRMED'
      : list.some((i) => i.status === 'ALTERNATIVE_PROPOSED')
        ? 'ALTERNATIVE_PROPOSED'
        : list.some((i) => i.status === 'REJECTED')
          ? 'REJECTED'
          : list.every((i) => i.status === 'CANCELLED')
            ? 'CANCELLED'
            : 'PENDING_CONFIRMATION';
    return {
      supplierId,
      supplierName: list[0]?.supplierName ?? supplierId,
      status: groupStatus,
      subtotalVnd,
      items: list,
    };
  });

  // Sort active items chronologically to check participant conflicts + travel-time assumptions
  const sortedActive = [...items]
    .filter((i) => i.status !== 'CANCELLED' && i.status !== 'REJECTED')
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));

  const participantConflicts: string[] = [];
  const travelTimeAssumptions: MultiSupplierOrchestrationResult['travelTimeAssumptions'] = [];

  for (let i = 0; i < sortedActive.length; i++) {
    for (let j = i + 1; j < sortedActive.length; j++) {
      const a = sortedActive[i];
      const b = sortedActive[j];
      const sharedParticipants = a.participantIds.filter((p) => b.participantIds.includes(p));
      if (sharedParticipants.length === 0) continue;

      const aEnd = Date.parse(a.endAt);
      const bStart = Date.parse(b.startAt);
      const bufferEstimate =
        a.supplierId !== b.supplierId
          ? estimateTravelBufferMinutes({
              fromCoords: a.coordinates,
              toCoords: b.coordinates,
              customMinutes: b.customTravelMinutes ?? a.customTravelMinutes,
              fallbackMinutes: DEMO_INTER_SUPPLIER_TRAVEL_MINUTES,
            })
          : { minutes: 0, basis: 'DEFAULT_FALLBACK' as const, distanceKm: undefined };
      const travelNeeded = bufferEstimate.minutes;

      if (bStart < aEnd) {
        participantConflicts.push(
          `Participant(s) ${sharedParticipants.join(', ')} double-booked between "${a.title}" and "${b.title}".`
        );
      } else if (travelNeeded > 0 && bStart - aEnd < travelNeeded * MIN_MS) {
        participantConflicts.push(
          `Insufficient travel buffer (${Math.round((bStart - aEnd) / MIN_MS)}m < ${travelNeeded}m DEMO ${bufferEstimate.basis === 'DISTANCE_ESTIMATE' ? 'distance estimate' : 'assumption'}) between "${a.title}" and "${b.title}".`
        );
      }

      if (travelNeeded > 0 && j === i + 1) {
        const distPart = bufferEstimate.distanceKm !== undefined ? ` (~${bufferEstimate.distanceKm} km est.)` : '';
        travelTimeAssumptions.push({
          fromLineId: a.lineId,
          toLineId: b.lineId,
          estimatedMinutes: travelNeeded,
          distanceKm: bufferEstimate.distanceKm,
          basis: bufferEstimate.basis,
          isDemoAssumption: true,
          note: `Estimated ${travelNeeded} min transfer${distPart} between ${a.supplierName} and ${b.supplierName} (DEMO ${bufferEstimate.basis.toLowerCase()}).`,
        });
      }
    }
  }

  const activeSubordersTotalVnd = supplierGroups.reduce((s, g) => s + g.subtotalVnd, 0);
  const parentOrderTotalVnd = declaredParentTotalVnd ?? activeSubordersTotalVnd;
  const deltaVnd = parentOrderTotalVnd - activeSubordersTotalVnd;

  return {
    parentOrderId,
    supplierGroups,
    travelTimeAssumptions,
    participantConflicts,
    parentOrderTotalVnd,
    activeSubordersTotalVnd,
    reconciliationBalanced: deltaVnd === 0,
    deltaVnd,
  };
}

/**
 * Handles partial supplier rejection WITHOUT silent replacement.
 * Only replaces the item when customerApproved === true.
 */
export function applySupplierRejectionWithAlternative(
  items: MultiSupplierItineraryItem[],
  params: {
    supplierId: string;
    lineId: string;
    alternative?: {
      altTitle: string;
      altStartAt: string;
      altEndAt: string;
      altPriceVnd: number;
    };
    customerApproved: boolean;
  }
): MultiSupplierItineraryItem[] {
  return items.map((item) => {
    if (item.supplierId !== params.supplierId || item.lineId !== params.lineId) return item;
    if (!params.alternative) {
      return { ...item, status: 'REJECTED' };
    }
    if (params.customerApproved) {
      return {
        ...item,
        title: params.alternative.altTitle,
        startAt: params.alternative.altStartAt,
        endAt: params.alternative.altEndAt,
        priceVnd: params.alternative.altPriceVnd,
        status: 'CONFIRMED',
        proposedAlternative: {
          ...params.alternative,
          customerApproved: true,
        },
      };
    }
    return {
      ...item,
      status: 'ALTERNATIVE_PROPOSED',
      proposedAlternative: {
        ...params.alternative,
        customerApproved: false,
      },
    };
  });
}

export function buildPrintableItinerarySummary(result: MultiSupplierOrchestrationResult): string {
  const lines: string[] = [
    `NTRIP PRO — DEMO ITINERARY SUMMARY (${result.parentOrderId})`,
    `Active Total: ${result.activeSubordersTotalVnd.toLocaleString('en-US')} VND | Balanced: ${result.reconciliationBalanced ? 'YES' : `DELTA ${result.deltaVnd}`}`,
    '',
  ];
  for (const g of result.supplierGroups) {
    lines.push(`[${g.status}] ${g.supplierName} — ${g.subtotalVnd.toLocaleString('en-US')} VND`);
    for (const item of g.items) {
      lines.push(`  - ${item.startAt.slice(0, 16)} → ${item.endAt.slice(0, 16)} | ${item.title} (${item.status}) ${item.priceVnd.toLocaleString('en-US')} VND`);
    }
  }
  if (result.travelTimeAssumptions.length > 0) {
    lines.push('', 'DEMO Transfer Assumptions:');
    for (const tr of result.travelTimeAssumptions) {
      lines.push(`  * ${tr.note}`);
    }
  }
  if (result.participantConflicts.length > 0) {
    lines.push('', 'Scheduling Warnings:');
    for (const c of result.participantConflicts) {
      lines.push(`  ! ${c}`);
    }
  }
  return lines.join('\n');
}
