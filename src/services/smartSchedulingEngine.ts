import type { MaintenanceOrLeaveBlock } from '../types/release02';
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
import {
  createStableId,
  formatTimeInTimeZone,
  getLocalPartsInTimeZone,
  hhmmToMinutes,
  localTimeToUtcIso,
  resolveOperatingWindowUtc,
} from '../utils/timezone';
import { canServicesRunInParallel, validateServiceCombination } from './serviceCompatibilityEngine';

export interface ParticipantServiceRequest {
  participant: BookingParticipant;
  serviceIds: string[];
  preferredStaffId?: string;
}

export interface SchedulingInput {
  venueId: string;
  timeZone?: string; // IANA timezone, defaults to Asia/Ho_Chi_Minh
  openTime: string; // HH:mm
  closeTime: string; // HH:mm (supports overnight e.g. 18:00–02:00)
  dateIso: string; // YYYY-MM-DD (local date in venue timezone)
  preferredStartTime: string; // HH:mm (local time in venue timezone)
  executionMode: ExecutionMode;
  optimizationMode: OptimizationMode;
  requests: ParticipantServiceRequest[];
  services: UniversalService[];
  resources: SharedPhysicalResource[];
  rules: ServiceCompatibilityRule[];
  existingBookings: MultiServiceBooking[];
  maintenanceAndLeave?: MaintenanceOrLeaveBlock[];
  nowIso?: string;
}

export interface ScheduleAlternative {
  id: string;
  label: string;
  timeZone: string;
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
  timeZone: string;
  alternatives: ScheduleAlternative[];
  unavailableReasons: string[];
  suggestedAlternatives: Array<{ startTime: string; reason: string }>;
}

const MINUTE_MS = 60 * 1000;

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
  reason?: string;
}

function buildBusySlots(
  existingBookings: MultiServiceBooking[],
  maintenanceAndLeave: MaintenanceOrLeaveBlock[] = [],
  nowIso?: string
): BusySlot[] {
  const nowMs = new Date(nowIso ?? new Date().toISOString()).getTime();
  const busy: BusySlot[] = [];

  for (const block of maintenanceAndLeave) {
    busy.push({ resourceId: block.resourceId, startAt: block.startAt, endAt: block.endAt, reason: block.kind });
  }

  for (const bk of existingBookings) {
    if (bk.status === 'CANCELLED' || bk.status === 'NO_SHOW') continue;
    // Expired holds do NOT block availability
    if ((bk.status === 'HOLD' || bk.status === 'HELD') && bk.holdExpiresAt && new Date(bk.holdExpiresAt).getTime() <= nowMs) {
      continue;
    }
    for (const item of bk.items) {
      if (item.fulfillmentStatus === 'CANCELLED' || item.fulfillmentStatus === 'NO_SHOW') continue;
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

/**
 * Checks whether a resource's shift schedule allows the [startAt, endAt] interval inside the venue time zone.
 */
function isWithinResourceShift(
  resource: SharedPhysicalResource,
  startAt: string,
  endAt: string,
  timeZone: string
): boolean {
  const localStart = getLocalPartsInTimeZone(new Date(startAt), timeZone);
  const startDateIso = `${localStart.year}-${String(localStart.month).padStart(2, '0')}-${String(localStart.day).padStart(2, '0')}`;

  if (resource.shifts && resource.shifts.length > 0) {
    const shift = resource.shifts.find((s) => s.dayOfWeek === localStart.weekday);
    if (!shift) return false;
    const win = resolveOperatingWindowUtc(startDateIso, shift.startTime, shift.endTime, timeZone);
    if (new Date(startAt).getTime() < new Date(win.openIso).getTime() || new Date(endAt).getTime() > new Date(win.closeIso).getTime()) {
      return false;
    }
    if (shift.breakStart && shift.breakEnd) {
      const brk = resolveOperatingWindowUtc(startDateIso, shift.breakStart, shift.breakEnd, timeZone);
      if (overlaps(startAt, endAt, brk.openIso, brk.closeIso)) return false;
    }
    return true;
  }

  // Fallback to resource openTime / closeTime
  if (resource.openTime && resource.closeTime) {
    const win = resolveOperatingWindowUtc(startDateIso, resource.openTime, resource.closeTime, timeZone);
    // Allow overnight fallback when shift starts after midnight of previous day
    const prevWin = resolveOperatingWindowUtc(
      `${new Date(Date.UTC(localStart.year, localStart.month - 1, localStart.day - 1)).toISOString().slice(0, 10)}`,
      resource.openTime,
      resource.closeTime,
      timeZone
    );
    const fitsToday =
      new Date(startAt).getTime() >= new Date(win.openIso).getTime() &&
      new Date(endAt).getTime() <= new Date(win.closeIso).getTime();
    const fitsPrevOvernight =
      prevWin.isOvernight &&
      new Date(startAt).getTime() >= new Date(prevWin.openIso).getTime() &&
      new Date(endAt).getTime() <= new Date(prevWin.closeIso).getTime();
    return fitsToday || fitsPrevOvernight;
  }
  return true;
}

/**
 * Bounded deterministic candidate allocator respecting:
 * - qualifications, shifts, breaks, leave, maintenance
 * - room-to-bed / room-to-equipment parentRoomId consistency
 * - SAME_STAFF / DIFFERENT_STAFF / SAME_ROOM compatibility constraints
 */
function allocateResourcesAtomicV2(
  service: UniversalService,
  prepStartAt: string,
  cleanEndAt: string,
  timeZone: string,
  allResources: SharedPhysicalResource[],
  busy: BusySlot[],
  preferredStaffId?: string,
  forcedStaffId?: string,
  excludedStaffIds: string[] = [],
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

  // 1. Staff matching qualifications, shifts, leave, and SAME/DIFFERENT_STAFF constraints
  const eligibleStaff = venueRes.filter((r) => {
    if (r.kind !== 'STAFF') return false;
    if (excludedStaffIds.includes(r.id)) return false;
    if (forcedStaffId && r.id !== forcedStaffId) return false;
    if (service.resourceReq.requiredQualifications.length > 0) {
      if (!service.resourceReq.requiredQualifications.every((q) => r.qualifications.includes(q))) return false;
    }
    return isWithinResourceShift(r, prepStartAt, cleanEndAt, timeZone) && isResourceFree(r.id, prepStartAt, cleanEndAt, busy);
  });

  const sortedStaff = [...eligibleStaff].sort((a, b) => {
    if (preferredStaffId && a.id === preferredStaffId) return -1;
    if (preferredStaffId && b.id === preferredStaffId) return 1;
    return a.id.localeCompare(b.id);
  });

  if (sortedStaff.length < service.resourceReq.staffCount) {
    return {
      ok: false,
      staffIds: [],
      bedIds: [],
      equipmentIds: [],
      reason: `Insufficient qualified/available staff for ${service.name} (need ${service.resourceReq.staffCount}, free ${sortedStaff.length}).`,
    };
  }
  const chosenStaff = sortedStaff.slice(0, service.resourceReq.staffCount).map((s) => s.id);

  // 2. Room selection (bounded candidate search across free rooms so beds/equipment linked to rooms can match!)
  const needBeds = service.resourceReq.bedCount ?? 0;
  const needEq = service.resourceReq.equipmentCount ?? 0;

  const candidateRooms: Array<SharedPhysicalResource | undefined> = service.resourceReq.roomType
    ? venueRes
        .filter((r) => r.kind === 'ROOM' && (r.resourceType === service.resourceReq.roomType || r.id === requiredRoomId))
        .filter((rm) => (!requiredRoomId || rm.id === requiredRoomId) && isResourceFree(rm.id, prepStartAt, cleanEndAt, busy))
    : requiredRoomId
      ? venueRes.filter((r) => r.kind === 'ROOM' && r.id === requiredRoomId && isResourceFree(r.id, prepStartAt, cleanEndAt, busy))
      : [undefined];

  if (candidateRooms.length === 0) {
    return {
      ok: false,
      staffIds: [],
      bedIds: [],
      equipmentIds: [],
      reason: `No available ${service.resourceReq.roomType ?? requiredRoomId} room for ${service.name}.`,
    };
  }

  let lastReason = '';
  for (const room of candidateRooms) {
    // 3. Beds (prefer beds linked to this room if parentRoomId is declared)
    const freeBeds = venueRes.filter((r) => {
      if (r.kind !== 'BED') return false;
      if (room && r.parentRoomId && r.parentRoomId !== room.id) return false;
      return isResourceFree(r.id, prepStartAt, cleanEndAt, busy);
    });
    if (freeBeds.length < needBeds) {
      lastReason = `Need ${needBeds} compatible bed(s) for ${service.name}, only ${freeBeds.length} free.`;
      continue;
    }

    // 4. Equipment (respect parentRoomId if linked to a physical room)
    const freeEq =
      needEq > 0 && service.resourceReq.equipmentCategory
        ? venueRes.filter((r) => {
            if (r.kind !== 'EQUIPMENT') return false;
            if (r.resourceType !== service.resourceReq.equipmentCategory) return false;
            if (room && r.parentRoomId && r.parentRoomId !== room.id) return false;
            return isResourceFree(r.id, prepStartAt, cleanEndAt, busy);
          })
        : [];
    if (needEq > 0 && freeEq.length < needEq) {
      lastReason = `Equipment conflict: ${service.resourceReq.equipmentCategory} unavailable for ${service.name}.`;
      continue;
    }

    return {
      ok: true,
      staffIds: chosenStaff,
      roomId: room?.id,
      bedIds: freeBeds.slice(0, needBeds).map((b) => b.id),
      equipmentIds: freeEq.slice(0, needEq).map((e) => e.id),
    };
  }

  return {
    ok: false,
    staffIds: [],
    bedIds: [],
    equipmentIds: [],
    reason: lastReason || `Unable to allocate compatible resources atomically for ${service.name}.`,
  };
}

function scheduleSingleOption(
  input: SchedulingInput,
  startTimeOverride: string,
  execMode: ExecutionMode,
  optMode: OptimizationMode
): { ok: boolean; alternative?: ScheduleAlternative; reason?: string } {
  const timeZone = input.timeZone || 'Asia/Ho_Chi_Minh';
  const { openIso, closeIso, isOvernight } = resolveOperatingWindowUtc(
    input.dateIso,
    input.openTime,
    input.closeTime,
    timeZone
  );

  // If overnight and preferred start is after midnight (e.g. 00:30 when open 18:00–02:00), place on next day
  const openMins = hhmmToMinutes(input.openTime);
  const reqMins = hhmmToMinutes(startTimeOverride);
  let anchorDateIso = input.dateIso;
  if (isOvernight && reqMins < openMins && reqMins <= hhmmToMinutes(input.closeTime)) {
    const [y, m, d] = input.dateIso.split('-').map((n) => Number(n || 0));
    const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
    anchorDateIso = nextDay.toISOString().slice(0, 10);
  }
  const anchorIso = localTimeToUtcIso(anchorDateIso, startTimeOverride, timeZone);

  if (new Date(anchorIso).getTime() < new Date(openIso).getTime()) {
    return {
      ok: false,
      reason: `Preferred start ${startTimeOverride} is before venue opening (${input.openTime} ${timeZone}).`,
    };
  }

  const busy = buildBusySlots(input.existingBookings, input.maintenanceAndLeave, input.nowIso);
  const items: ServiceBookingItem[] = [];
  let parallelPairCount = 0;

  for (const req of input.requests) {
    if (req.serviceIds.length === 0) continue;
    const compat = validateServiceCombination(req.serviceIds, input.rules);
    if (!compat.valid) {
      return { ok: false, reason: compat.errors.join(' | ') };
    }

    const orderedIds =
      execMode === 'CUSTOM_SEQUENCE' && !compat.hasCycle ? req.serviceIds : compat.orderedServiceIds;

    const scheduledForParticipant: Array<{
      serviceId: string;
      startAt: string;
      endAt: string;
      roomId?: string;
      staffIds: string[];
    }> = [];
    let cursorIso = req.participant.preferredArrivalAt || anchorIso;
    let lastStaffId = req.preferredStaffId;

    for (let i = 0; i < orderedIds.length; i++) {
      const sId = orderedIds[i];
      const service = input.services.find((s) => s.id === sId);
      if (!service) return { ok: false, reason: `Service ${sId} not found.` };

      let chosenStart = cursorIso;
      let canParallelWithAny = false;

      // V2: Validate against EVERY already-scheduled overlapping service for this participant (not only prev!)
      if ((execMode === 'PARALLEL' || execMode === 'HYBRID' || execMode === 'FLEXIBLE') && scheduledForParticipant.length > 0) {
        const candidateAnchors = [...scheduledForParticipant]
          .map((s) => s.startAt)
          .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

        for (const anchor of candidateAnchors) {
          const testEnd = addMinutes(anchor, service.standardDurationMinutes);
          const overlapping = scheduledForParticipant.filter((s) => overlaps(anchor, testEnd, s.startAt, s.endAt));
          if (overlapping.length === 0) continue;
          const allCompatible = overlapping.every((ov) => canServicesRunInParallel(ov.serviceId, service.id, input.rules));
          if (allCompatible) {
            chosenStart = anchor;
            canParallelWithAny = true;
            parallelPairCount += overlapping.length;
            break;
          }
        }
      }

      // Enforce MIN_WAIT_INTERVAL / PREP_RECOVERY_INTERVAL against ALL previously scheduled services
      for (const prev of scheduledForParticipant) {
        const waitGap =
          compat.minWaitIntervals.get(`${prev.serviceId}->${service.id}`) ??
          compat.prepRecoveryIntervals.get(`${prev.serviceId}->${service.id}`) ??
          0;
        if (waitGap > 0) {
          const minAllowed = addMinutes(prev.endAt, waitGap);
          if (new Date(chosenStart).getTime() < new Date(minAllowed).getTime()) {
            chosenStart = minAllowed;
            canParallelWithAny = false;
          }
        }
      }

      // Re-verify non-parallel overlap safety across ALL prior items for this participant
      if (!canParallelWithAny) {
        const testEnd = addMinutes(chosenStart, service.standardDurationMinutes);
        for (const prev of scheduledForParticipant) {
          if (overlaps(chosenStart, testEnd, prev.startAt, prev.endAt) && !canServicesRunInParallel(prev.serviceId, service.id, input.rules)) {
            chosenStart = prev.endAt;
          }
        }
      }

      const endAt = addMinutes(chosenStart, service.standardDurationMinutes);
      const prepStartAt = addMinutes(chosenStart, -service.prepMinutes);
      const cleanEndAt = addMinutes(endAt, service.cleanMinutes);

      // Venue closing check (supports overnight)
      if (new Date(cleanEndAt).getTime() > new Date(closeIso).getTime()) {
        return { ok: false, reason: `${service.name} finishes after venue closing time (${input.closeTime} ${timeZone}).` };
      }

      // Service-specific opening hours override
      if (service.openTime && service.closeTime) {
        const srvWin = resolveOperatingWindowUtc(anchorDateIso, service.openTime, service.closeTime, timeZone);
        if (
          new Date(chosenStart).getTime() < new Date(srvWin.openIso).getTime() ||
          new Date(endAt).getTime() > new Date(srvWin.closeIso).getTime()
        ) {
          return {
            ok: false,
            reason: `${service.name} is outside service operating hours (${service.openTime}–${service.closeTime} ${timeZone}).`,
          };
        }
      }

      // Check preferredDepartureAt constraint
      if (req.participant.preferredDepartureAt && new Date(endAt).getTime() > new Date(req.participant.preferredDepartureAt).getTime()) {
        return {
          ok: false,
          reason: `${service.name} exceeds participant ${req.participant.name}'s preferred departure time.`,
        };
      }

      // Enforce SAME_EMPLOYEE / DIFFERENT_EMPLOYEE / SAME_ROOM rules
      let forcedStaffId: string | undefined;
      const excludedStaffIds: string[] = [];
      let requiredRoomId: string | undefined;

      for (const [a, b] of compat.sameEmployeePairs) {
        const peer = a === service.id ? scheduledForParticipant.find((p) => p.serviceId === b) : b === service.id ? scheduledForParticipant.find((p) => p.serviceId === a) : undefined;
        if (peer?.staffIds[0]) forcedStaffId = peer.staffIds[0];
      }
      for (const [a, b] of compat.differentEmployeePairs) {
        const peer = a === service.id ? scheduledForParticipant.find((p) => p.serviceId === b) : b === service.id ? scheduledForParticipant.find((p) => p.serviceId === a) : undefined;
        if (peer) excludedStaffIds.push(...peer.staffIds);
      }
      for (const [a, b] of compat.sameRoomPairs) {
        const peer = a === service.id ? scheduledForParticipant.find((p) => p.serviceId === b) : b === service.id ? scheduledForParticipant.find((p) => p.serviceId === a) : undefined;
        if (peer?.roomId) requiredRoomId = peer.roomId;
      }

      const staffPref =
        optMode === 'SAME_EMPLOYEE_WHEN_POSSIBLE' ? lastStaffId ?? req.preferredStaffId : req.preferredStaffId;

      const alloc = allocateResourcesAtomicV2(
        service,
        prepStartAt,
        cleanEndAt,
        timeZone,
        input.resources,
        busy,
        staffPref,
        forcedStaffId,
        excludedStaffIds,
        requiredRoomId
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
        scheduledForParticipant.length > 0 && !canParallelWithAny
          ? Math.max(
              0,
              Math.round(
                (new Date(chosenStart).getTime() -
                  new Date(scheduledForParticipant[scheduledForParticipant.length - 1].endAt).getTime()) /
                  MINUTE_MS
              )
            )
          : 0;

      const item: ServiceBookingItem = {
        id: createStableId(`sbi-${req.participant.id}`),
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
        fulfillmentStatus: 'CONFIRMED',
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

      if (!canParallelWithAny) {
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
      timeZone,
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
      notes: [
        `Time zone: ${timeZone}${isOvernight ? ' (overnight hours active)' : ''}.`,
        parallelPairCount > 0
          ? `Runs ${parallelPairCount} explicitly compatible service pair(s) in parallel.`
          : 'Sequential itinerary respecting precedence, shifts, and resource buffers.',
      ],
    },
  };
}

/**
 * Main deterministic Smart Scheduling Engine V2.
 * Never fabricates availability — checks real shifts, leave, maintenance, buffers, and non-adjacent overlaps.
 */
export function generateSmartSchedules(input: SchedulingInput): SchedulingResult {
  const timeZone = input.timeZone || 'Asia/Ho_Chi_Minh';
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

  // Probe bounded future slots (+30m, +60m, +90m, +120m) in venue local timezone
  const suggestedAlternatives: Array<{ startTime: string; reason: string }> = [];
  const { openIso, closeIso } = resolveOperatingWindowUtc(input.dateIso, input.openTime, input.closeTime, timeZone);
  const baseUtc = localTimeToUtcIso(input.dateIso, input.preferredStartTime, timeZone);
  const baseMs = Math.max(new Date(baseUtc).getTime(), new Date(openIso).getTime());

  for (const offset of [30, 60, 90, 120]) {
    const candMs = baseMs + offset * MINUTE_MS;
    if (candMs >= new Date(closeIso).getTime()) continue;
    const altTime = formatTimeInTimeZone(new Date(candMs).toISOString(), timeZone);
    const alt = scheduleSingleOption(input, altTime, input.executionMode, input.optimizationMode);
    if (alt.ok && alt.alternative) {
      suggestedAlternatives.push({
        startTime: altTime,
        reason: `Available at ${altTime} ${timeZone} (finishes in ${alt.alternative.actualVisitDurationMinutes} min)`,
      });
      if (alternatives.length < 3) {
        alternatives.push(alt.alternative);
      }
    }
  }

  return {
    feasible: alternatives.length > 0,
    timeZone,
    alternatives,
    unavailableReasons,
    suggestedAlternatives,
  };
}

/**
 * Delay Propagation Preview (non-mutating):
 * Inspects downstream impact inside the SAME booking AND detects conflicts against OTHER customers' bookings.
 */
export function previewDelayPropagation(
  booking: MultiServiceBooking,
  delayedItemId: string,
  delayMinutes: number,
  allBookings: MultiServiceBooking[] = []
): {
  impactedItemIds: string[];
  proposedBooking: MultiServiceBooking;
  externalBookingConflicts: Array<{ bookingId: string; bookingNumber: string; resourceId: string; reason: string }>;
  otherBookingsModified: false;
} {
  const safeDelay = Math.max(0, Math.round(delayMinutes));
  const target = booking.items.find((i) => i.id === delayedItemId);
  if (!target || safeDelay === 0) {
    return { impactedItemIds: [], proposedBooking: booking, externalBookingConflicts: [], otherBookingsModified: false };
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

  // Check if delayed items collide with any OTHER customer's confirmed bookings
  const externalBookingConflicts: Array<{ bookingId: string; bookingNumber: string; resourceId: string; reason: string }> = [];
  for (const other of allBookings) {
    if (other.id === booking.id || other.status === 'CANCELLED' || other.status === 'NO_SHOW') continue;
    for (const oItem of other.items) {
      if (oItem.fulfillmentStatus === 'CANCELLED' || oItem.fulfillmentStatus === 'NO_SHOW') continue;
      for (const pItem of nextItems) {
        if (!overlaps(pItem.prepStartAt, pItem.cleanEndAt, oItem.prepStartAt, oItem.cleanEndAt)) continue;
        const staffHit = pItem.assignedStaffIds.find((id) => oItem.assignedStaffIds.includes(id));
        if (staffHit) {
          externalBookingConflicts.push({
            bookingId: other.id,
            bookingNumber: other.bookingNumber,
            resourceId: staffHit,
            reason: `Delay pushes ${pItem.serviceName} into ${other.bookingNumber}'s staff slot (${staffHit}).`,
          });
        }
        if (pItem.assignedRoomId && oItem.assignedRoomId && pItem.assignedRoomId === oItem.assignedRoomId) {
          externalBookingConflicts.push({
            bookingId: other.id,
            bookingNumber: other.bookingNumber,
            resourceId: pItem.assignedRoomId,
            reason: `Delay pushes ${pItem.serviceName} into ${other.bookingNumber}'s room (${pItem.assignedRoomId}).`,
          });
        }
      }
    }
  }

  const nextVisit = booking.visitSession
    ? {
        ...booking.visitSession,
        status: 'DELAYED' as const,
        events: [
          ...booking.visitSession.events,
          {
            id: createStableId('ev-delay'),
            at: new Date().toISOString(),
            kind: 'DELAY' as const,
            message: `${target.serviceName} delayed by ${safeDelay}m. ${impactedItemIds.length} downstream item(s) adjusted. ${externalBookingConflicts.length} external conflict(s) flagged.`,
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
    externalBookingConflicts,
    otherBookingsModified: false,
  };
}

/**
 * Backward-compatible alias calling previewDelayPropagation.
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
  const res = previewDelayPropagation(booking, delayedItemId, delayMinutes, []);
  return {
    impactedItemIds: res.impactedItemIds,
    proposedBooking: res.proposedBooking,
    otherBookingsModified: res.otherBookingsModified,
  };
}
