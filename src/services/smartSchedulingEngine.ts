import type {
  BookingParticipant,
  ExecutionMode,
  MultiServiceBooking,
  OptimizationMode,
  ServiceBookingItem,
  ServiceCompatibilityRule,
  SharedPhysicalResource,
  UniversalService,
} from '../types/multiService';
import { canServicesRunInParallel, validateServiceCombination } from './serviceCompatibilityEngine';

export interface ParticipantServiceRequest {
  participant: BookingParticipant;
  serviceIds: string[];
  preferredStaffId?: string;
}

export interface SchedulingInput {
  venueId: string;
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  dateIso: string; // YYYY-MM-DD
  preferredStartTime: string; // HH:mm
  executionMode: ExecutionMode;
  optimizationMode: OptimizationMode;
  requests: ParticipantServiceRequest[];
  services: UniversalService[];
  resources: SharedPhysicalResource[];
  rules: ServiceCompatibilityRule[];
  existingBookings: MultiServiceBooking[];
  nowIso?: string;
}

export interface ScheduleAlternative {
  id: string;
  label: string;
  executionMode: ExecutionMode;
  optimizationMode: OptimizationMode;
  items: ServiceBookingItem[];
  totalServiceDurationMinutes: number;
  actualVisitDurationMinutes: number;
  totalWaitingMinutes: number;
  estimatedStartAt: string;
  estimatedCompletionAt: string;
  parallelPairCount: number;
  totalPriceVnd: number;
  notes: string[];
}

export interface SchedulingResult {
  feasible: boolean;
  alternatives: ScheduleAlternative[];
  unavailableReasons: string[];
  suggestedAlternatives: Array<{ startTime: string; reason: string }>;
}

const MINUTE_MS = 60 * 1000;

function toIsoOnDate(dateIso: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map((x) => Number(x || 0));
  const d = new Date(`${dateIso}T00:00:00.000Z`);
  d.setUTCHours(h, m, 0, 0);
  return d.toISOString();
}

function addMinutes(iso: string, mins: number): string {
  return new Date(new Date(iso).getTime() + mins * MINUTE_MS).toISOString();
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return new Date(aStart).getTime() < new Date(bEnd).getTime() && new Date(bStart).getTime() < new Date(aEnd).getTime();
}

interface BusySlot {
  resourceId: string;
  startAt: string;
  endAt: string;
}

function buildBusySlots(existingBookings: MultiServiceBooking[], nowIso?: string): BusySlot[] {
  const nowMs = new Date(nowIso ?? new Date().toISOString()).getTime();
  const busy: BusySlot[] = [];

  for (const bk of existingBookings) {
    if (bk.status === 'CANCELLED') continue;
    // Expired holds do NOT block availability
    if (bk.status === 'HOLD' && bk.holdExpiresAt && new Date(bk.holdExpiresAt).getTime() <= nowMs) continue;
    for (const item of bk.items) {
      if (item.fulfillmentStatus === 'CANCELLED') continue;
      const start = item.prepStartAt || item.startAt;
      const end = item.cleanEndAt || item.endAt;
      for (const sid of item.assignedStaffIds) busy.push({ resourceId: sid, startAt: start, endAt: end });
      if (item.assignedRoomId) busy.push({ resourceId: item.assignedRoomId, startAt: start, endAt: end });
      for (const bid of item.assignedBedIds) busy.push({ resourceId: bid, startAt: start, endAt: end });
      for (const eid of item.assignedEquipmentIds) busy.push({ resourceId: eid, startAt: start, endAt: end });
    }
  }
  return busy;
}

function isResourceFree(resourceId: string, startAt: string, endAt: string, busy: BusySlot[]): boolean {
  return !busy.some((b) => b.resourceId === resourceId && overlaps(startAt, endAt, b.startAt, b.endAt));
}

function allocateResourcesAtomic(
  service: UniversalService,
  prepStartAt: string,
  cleanEndAt: string,
  allResources: SharedPhysicalResource[],
  busy: BusySlot[],
  preferredStaffId?: string,
  requiredRoomId?: string
): {
  ok: boolean;
  staffIds: string[];
  roomId?: string;
  bedIds: string[];
  equipmentIds: string[];
  reason?: string;
} {
  const venueRes = allResources.filter(
    (r) =>
      r.active &&
      r.venueId === service.venueId &&
      (r.homeUnitId === service.businessUnitId || r.sharedUnitIds.includes(service.businessUnitId))
  );

  // 1. Staff matching qualifications
  const eligibleStaff = venueRes.filter((r) => {
    if (r.kind !== 'STAFF') return false;
    if (service.resourceReq.requiredQualifications.length === 0) return true;
    return service.resourceReq.requiredQualifications.every((q) => r.qualifications.includes(q));
  });
  const sortedStaff = [...eligibleStaff].sort((a, b) => {
    if (preferredStaffId && a.id === preferredStaffId) return -1;
    if (preferredStaffId && b.id === preferredStaffId) return 1;
    return a.id.localeCompare(b.id);
  });
  const chosenStaff: string[] = [];
  for (const st of sortedStaff) {
    if (chosenStaff.length >= service.resourceReq.staffCount) break;
    if (isResourceFree(st.id, prepStartAt, cleanEndAt, busy)) {
      chosenStaff.push(st.id);
    }
  }
  if (chosenStaff.length < service.resourceReq.staffCount) {
    return {
      ok: false,
      staffIds: [],
      bedIds: [],
      equipmentIds: [],
      reason: `Insufficient qualified staff for ${service.name} (need ${service.resourceReq.staffCount}, free ${chosenStaff.length}).`,
    };
  }

  // 2. Room
  let chosenRoomId: string | undefined;
  if (service.resourceReq.roomType) {
    const rooms = venueRes.filter(
      (r) => r.kind === 'ROOM' && (r.resourceType === service.resourceReq.roomType || r.id === requiredRoomId)
    );
    const orderedRooms = requiredRoomId
      ? [...rooms].sort((a, b) => (a.id === requiredRoomId ? -1 : b.id === requiredRoomId ? 1 : 0))
      : rooms;
    const freeRoom = orderedRooms.find((rm) => isResourceFree(rm.id, prepStartAt, cleanEndAt, busy));
    if (!freeRoom) {
      return {
        ok: false,
        staffIds: [],
        bedIds: [],
        equipmentIds: [],
        reason: `No available ${service.resourceReq.roomType} room for ${service.name}.`,
      };
    }
    chosenRoomId = freeRoom.id;
  }

  // 3. Beds
  const chosenBeds: string[] = [];
  const needBeds = service.resourceReq.bedCount ?? 0;
  if (needBeds > 0) {
    const freeBeds = venueRes.filter((r) => r.kind === 'BED' && isResourceFree(r.id, prepStartAt, cleanEndAt, busy));
    if (freeBeds.length < needBeds) {
      return {
        ok: false,
        staffIds: [],
        bedIds: [],
        equipmentIds: [],
        reason: `Need ${needBeds} treatment bed(s) for ${service.name}, only ${freeBeds.length} free.`,
      };
    }
    chosenBeds.push(...freeBeds.slice(0, needBeds).map((b) => b.id));
  }

  // 4. Equipment
  const chosenEquip: string[] = [];
  const needEq = service.resourceReq.equipmentCount ?? 0;
  if (needEq > 0 && service.resourceReq.equipmentCategory) {
    const freeEq = venueRes.filter(
      (r) =>
        r.kind === 'EQUIPMENT' &&
        r.resourceType === service.resourceReq.equipmentCategory &&
        isResourceFree(r.id, prepStartAt, cleanEndAt, busy)
    );
    if (freeEq.length < needEq) {
      return {
        ok: false,
        staffIds: [],
        bedIds: [],
        equipmentIds: [],
        reason: `Equipment conflict: ${service.resourceReq.equipmentCategory} unavailable for ${service.name}.`,
      };
    }
    chosenEquip.push(...freeEq.slice(0, needEq).map((e) => e.id));
  }

  return {
    ok: true,
    staffIds: chosenStaff,
    roomId: chosenRoomId,
    bedIds: chosenBeds,
    equipmentIds: chosenEquip,
  };
}

function scheduleSingleOption(
  input: SchedulingInput,
  startTimeOverride: string,
  execMode: ExecutionMode,
  optMode: OptimizationMode
): { ok: boolean; alternative?: ScheduleAlternative; reason?: string } {
  const openIso = toIsoOnDate(input.dateIso, input.openTime);
  const closeIso = toIsoOnDate(input.dateIso, input.closeTime);
  const anchorIso = toIsoOnDate(input.dateIso, startTimeOverride);
  if (new Date(anchorIso).getTime() < new Date(openIso).getTime()) {
    return { ok: false, reason: `Preferred start ${startTimeOverride} is before venue opening (${input.openTime}).` };
  }

  const busy = buildBusySlots(input.existingBookings, input.nowIso);
  const items: ServiceBookingItem[] = [];
  let parallelPairCount = 0;

  for (const req of input.requests) {
    if (req.serviceIds.length === 0) continue;
    const compat = validateServiceCombination(req.serviceIds, input.rules);
    if (!compat.valid) {
      return { ok: false, reason: compat.errors.join(' | ') };
    }

    const orderedIds =
      execMode === 'CUSTOM_SEQUENCE' && !compat.hasCycle
        ? req.serviceIds
        : compat.orderedServiceIds;

    const scheduledForParticipant: Array<{ serviceId: string; startAt: string; endAt: string; roomId?: string; staffIds: string[] }> = [];
    let cursorIso = req.participant.preferredArrivalAt || anchorIso;
    let lastStaffId = req.preferredStaffId;

    for (let i = 0; i < orderedIds.length; i++) {
      const sId = orderedIds[i];
      const service = input.services.find((s) => s.id === sId);
      if (!service) return { ok: false, reason: `Service ${sId} not found.` };

      let chosenStart = cursorIso;
      let canParallelWithPrev = false;

      if ((execMode === 'PARALLEL' || execMode === 'HYBRID' || execMode === 'FLEXIBLE') && scheduledForParticipant.length > 0) {
        const prev = scheduledForParticipant[scheduledForParticipant.length - 1];
        if (canServicesRunInParallel(prev.serviceId, service.id, input.rules)) {
          chosenStart = prev.startAt;
          canParallelWithPrev = true;
          parallelPairCount += 1;
        }
      }

      // Check MIN_WAIT_INTERVAL / PREP_RECOVERY_INTERVAL from already-scheduled items
      for (const prev of scheduledForParticipant) {
        const waitGap =
          compat.minWaitIntervals.get(`${prev.serviceId}->${service.id}`) ??
          compat.prepRecoveryIntervals.get(`${prev.serviceId}->${service.id}`) ??
          0;
        if (waitGap > 0) {
          const minAllowed = addMinutes(prev.endAt, waitGap);
          if (new Date(chosenStart).getTime() < new Date(minAllowed).getTime()) {
            chosenStart = minAllowed;
          }
        }
      }

      const endAt = addMinutes(chosenStart, service.standardDurationMinutes);
      const prepStartAt = addMinutes(chosenStart, -service.prepMinutes);
      const cleanEndAt = addMinutes(endAt, service.cleanMinutes);

      if (new Date(cleanEndAt).getTime() > new Date(closeIso).getTime()) {
        return { ok: false, reason: `${service.name} finishes after venue closing time (${input.closeTime}).` };
      }

      const staffPref =
        optMode === 'SAME_EMPLOYEE_WHEN_POSSIBLE' ? lastStaffId ?? req.preferredStaffId : req.preferredStaffId;

      const alloc = allocateResourcesAtomic(
        service,
        prepStartAt,
        cleanEndAt,
        input.resources,
        busy,
        staffPref
      );
      if (!alloc.ok) {
        return { ok: false, reason: alloc.reason };
      }

      // Reserve atomically inside working busy list
      for (const sid of alloc.staffIds) busy.push({ resourceId: sid, startAt: prepStartAt, endAt: cleanEndAt });
      if (alloc.roomId) busy.push({ resourceId: alloc.roomId, startAt: prepStartAt, endAt: cleanEndAt });
      for (const bid of alloc.bedIds) busy.push({ resourceId: bid, startAt: prepStartAt, endAt: cleanEndAt });
      for (const eid of alloc.equipmentIds) busy.push({ resourceId: eid, startAt: prepStartAt, endAt: cleanEndAt });

      const waitBeforeMinutes =
        scheduledForParticipant.length > 0 && !canParallelWithPrev
          ? Math.max(
              0,
              Math.round(
                (new Date(chosenStart).getTime() - new Date(scheduledForParticipant[scheduledForParticipant.length - 1].endAt).getTime()) / MINUTE_MS
              )
            )
          : 0;

      const item: ServiceBookingItem = {
        id: `sbi-${req.participant.id}-${service.id}-${i}`,
        parentBookingId: 'DRAFT',
        serviceId: service.id,
        serviceName: service.name,
        businessUnitId: service.businessUnitId,
        participantId: req.participant.id,
        participantName: req.participant.name,
        addonIds: [],
        startAt: chosenStart,
        endAt,
        prepStartAt,
        cleanEndAt,
        durationMinutes: service.standardDurationMinutes,
        waitBeforeMinutes,
        assignedStaffIds: alloc.staffIds,
        assignedRoomId: alloc.roomId,
        assignedBedIds: alloc.bedIds,
        assignedEquipmentIds: alloc.equipmentIds,
        priceSnapshotVnd: service.basePriceVnd,
        discountAllocatedVnd: 0,
        netPriceVnd: service.basePriceVnd,
        preparationStatus: 'PENDING',
        fulfillmentStatus: 'SCHEDULED',
        cancellationPolicy: service.cancellationPolicy,
        consumablesDeducted: false,
      };
      items.push(item);
      scheduledForParticipant.push({
        serviceId: service.id,
        startAt: chosenStart,
        endAt,
        roomId: alloc.roomId,
        staffIds: alloc.staffIds,
      });
      if (alloc.staffIds[0]) lastStaffId = alloc.staffIds[0];

      if (!canParallelWithPrev) {
        cursorIso = endAt;
      } else {
        cursorIso = new Date(endAt).getTime() > new Date(cursorIso).getTime() ? endAt : cursorIso;
      }
    }
  }

  if (items.length === 0) {
    return { ok: false, reason: 'No services selected.' };
  }

  const starts = items.map((x) => new Date(x.startAt).getTime());
  const ends = items.map((x) => new Date(x.endAt).getTime());
  const minStart = new Date(Math.min(...starts)).toISOString();
  const maxEnd = new Date(Math.max(...ends)).toISOString();
  const totalServiceDurationMinutes = items.reduce((s, x) => s + x.durationMinutes, 0);
  const actualVisitDurationMinutes = Math.round((Math.max(...ends) - Math.min(...starts)) / MINUTE_MS);
  const totalWaitingMinutes = items.reduce((s, x) => s + x.waitBeforeMinutes, 0);
  const totalPriceVnd = items.reduce((s, x) => s + x.netPriceVnd, 0);

  return {
    ok: true,
    alternative: {
      id: `alt-${execMode}-${optMode}-${startTimeOverride.replace(':', '')}`,
      label: `${execMode} • ${startTimeOverride} (${actualVisitDurationMinutes}m visit)`,
      executionMode: execMode,
      optimizationMode: optMode,
      items,
      totalServiceDurationMinutes,
      actualVisitDurationMinutes,
      totalWaitingMinutes,
      estimatedStartAt: minStart,
      estimatedCompletionAt: maxEnd,
      parallelPairCount,
      totalPriceVnd,
      notes: parallelPairCount > 0 ? [`Runs ${parallelPairCount} compatible service pair(s) in parallel.`] : ['Sequential itinerary respecting precedence & resource buffers.'],
    },
  };
}

/**
 * Main deterministic Smart Scheduling Engine.
 * Never fabricates availability — checks real resource slots + prep/clean buffers.
 */
export function generateSmartSchedules(input: SchedulingInput): SchedulingResult {
  const unavailableReasons: string[] = [];
  const alternatives: ScheduleAlternative[] = [];

  const primary = scheduleSingleOption(input, input.preferredStartTime, input.executionMode, input.optimizationMode);
  if (primary.ok && primary.alternative) {
    alternatives.push(primary.alternative);
  } else if (primary.reason) {
    unavailableReasons.push(primary.reason);
  }

  // Generate an extra HYBRID alternative if primary was SEQUENTIAL or FLEXIBLE
  if (input.executionMode !== 'HYBRID') {
    const hybrid = scheduleSingleOption(input, input.preferredStartTime, 'HYBRID', 'SHORTEST_TOTAL_DURATION');
    if (hybrid.ok && hybrid.alternative && hybrid.alternative.parallelPairCount > 0) {
      alternatives.push(hybrid.alternative);
    }
  }

  // Probe next slots (+30m, +60m, +90m, +120m) for realistic alternative start times
  const suggestedAlternatives: Array<{ startTime: string; reason: string }> = [];
  const [bh, bm] = input.preferredStartTime.split(':').map((x) => Number(x || 0));
  for (const offset of [30, 60, 90, 120]) {
    const totalMins = bh * 60 + bm + offset;
    if (totalMins >= 23 * 60) continue;
    const altTime = `${String(Math.floor(totalMins / 60)).padStart(2, '0')}:${String(totalMins % 60).padStart(2, '0')}`;
    const alt = scheduleSingleOption(input, altTime, input.executionMode, input.optimizationMode);
    if (alt.ok && alt.alternative) {
      suggestedAlternatives.push({ startTime: altTime, reason: `Available at ${altTime} (finishes in ${alt.alternative.actualVisitDurationMinutes} min)` });
      if (alternatives.length < 3) {
        alternatives.push(alt.alternative);
      }
    }
  }

  return {
    feasible: alternatives.length > 0,
    alternatives,
    unavailableReasons,
    suggestedAlternatives,
  };
}

/**
 * Delay Propagation Detector:
 * Detects downstream conflicts for the SAME booking without silently moving other customers' confirmed bookings.
 */
export function propagateServiceDelay(
  booking: MultiServiceBooking,
  delayedItemId: string,
  delayMinutes: number
): {
  impactedItemIds: string[];
  proposedBooking: MultiServiceBooking;
  otherBookingsModified: boolean;
} {
  const safeDelay = Math.max(0, Math.round(delayMinutes));
  const target = booking.items.find((i) => i.id === delayedItemId);
  if (!target || safeDelay === 0) {
    return { impactedItemIds: [], proposedBooking: booking, otherBookingsModified: false };
  }

  const newTargetEnd = addMinutes(target.endAt, safeDelay);
  const impactedItemIds: string[] = [];

  const nextItems = booking.items.map((item) => {
    if (item.id === delayedItemId) {
      return {
        ...item,
        endAt: newTargetEnd,
        cleanEndAt: addMinutes(item.cleanEndAt, safeDelay),
        delayMinutes: (item.delayMinutes ?? 0) + safeDelay,
        fulfillmentStatus: 'DELAYED' as const,
      };
    }
    // Check downstream items for the SAME participant that start before the delayed item finishes
    if (
      item.participantId === target.participantId &&
      item.fulfillmentStatus !== 'CANCELLED' &&
      item.fulfillmentStatus !== 'COMPLETED' &&
      new Date(item.startAt).getTime() >= new Date(target.startAt).getTime() &&
      new Date(item.startAt).getTime() < new Date(newTargetEnd).getTime()
    ) {
      const shift = Math.round((new Date(newTargetEnd).getTime() - new Date(item.startAt).getTime()) / MINUTE_MS);
      impactedItemIds.push(item.id);
      return {
        ...item,
        startAt: addMinutes(item.startAt, shift),
        endAt: addMinutes(item.endAt, shift),
        prepStartAt: addMinutes(item.prepStartAt, shift),
        cleanEndAt: addMinutes(item.cleanEndAt, shift),
        waitBeforeMinutes: item.waitBeforeMinutes + shift,
      };
    }
    return item;
  });

  const nextVisit = booking.visitSession
    ? {
        ...booking.visitSession,
        status: 'DELAYED' as const,
        events: [
          ...booking.visitSession.events,
          {
            id: `ev-delay-${Date.now()}`,
            at: new Date().toISOString(),
            kind: 'DELAY' as const,
            message: `${target.serviceName} delayed by ${safeDelay}m. ${impactedItemIds.length} downstream item(s) adjusted (proposal pending confirmation).`,
          },
        ],
      }
    : undefined;

  return {
    impactedItemIds,
    proposedBooking: {
      ...booking,
      items: nextItems,
      visitSession: nextVisit,
      updatedAt: new Date().toISOString(),
    },
    otherBookingsModified: false,
  };
}
