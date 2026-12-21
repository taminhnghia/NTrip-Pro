import type {
  BedUnit,
  HoldRecord,
  InventoryBlock,
  PhysicalRoom,
  Reservation,
  RoomType,
} from '../types/domain';
import { dateRangesOverlap, diffNights, listStayNights } from '../utils/date';

const ACTIVE_RES_STATUSES = new Set<Reservation['status']>([
  'HELD',
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
]);

export interface AvailabilityResult {
  available: boolean;
  reason?: string;
  availableCount: number;
  conflictReservationId?: string;
  conflictBlockId?: string;
}

export function isHoldActive(hold: HoldRecord, nowIso: string = new Date().toISOString()): boolean {
  return hold.status === 'ACTIVE' && hold.expiresAt > nowIso;
}

export function expireStaleHolds(holds: HoldRecord[], nowIso: string = new Date().toISOString()): HoldRecord[] {
  return holds.map((h) => (h.status === 'ACTIVE' && h.expiresAt <= nowIso ? { ...h, status: 'EXPIRED' } : h));
}

export function validateDateRange(arrivalDate: string, departureDate: string): { valid: boolean; reason?: string } {
  if (!arrivalDate || !departureDate) {
    return { valid: false, reason: 'INVALID_DATES' };
  }
  const nights = diffNights(arrivalDate, departureDate);
  if (nights <= 0) {
    return { valid: false, reason: 'DEPARTURE_MUST_BE_AFTER_ARRIVAL' };
  }
  return { valid: true };
}

export function validateGuestCapacity(roomType: RoomType, adults: number, children: number): { valid: boolean; reason?: string } {
  if (adults < 1) return { valid: false, reason: 'MIN_ONE_ADULT' };
  if (adults + children > roomType.maxTotalGuests) {
    return { valid: false, reason: 'EXCEEDS_MAX_GUESTS' };
  }
  if (adults > roomType.maxAdults + (roomType.extraBedAllowed ? 1 : 0)) {
    return { valid: false, reason: 'EXCEEDS_MAX_ADULTS' };
  }
  return { valid: true };
}

export function isPhysicalRoomBlocked(
  roomId: string,
  arrivalDate: string,
  departureDate: string,
  blocks: InventoryBlock[]
): InventoryBlock | undefined {
  return blocks.find(
    (b) => b.active && b.roomId === roomId && dateRangesOverlap(arrivalDate, departureDate, b.startDate, b.endDate)
  );
}

export function findConflictingReservation(
  roomId: string,
  arrivalDate: string,
  departureDate: string,
  reservations: Reservation[],
  excludeReservationId?: string
): Reservation | undefined {
  return reservations.find(
    (r) =>
      r.id !== excludeReservationId &&
      r.physicalRoomId === roomId &&
      !r.bedId &&
      ACTIVE_RES_STATUSES.has(r.status) &&
      dateRangesOverlap(arrivalDate, departureDate, r.arrivalDate, r.departureDate)
  );
}

export function checkPhysicalRoomAvailability(params: {
  room: PhysicalRoom;
  arrivalDate: string;
  departureDate: string;
  reservations: Reservation[];
  blocks: InventoryBlock[];
  holds: HoldRecord[];
  excludeReservationId?: string;
  excludeHoldId?: string;
  nowIso?: string;
}): AvailabilityResult {
  const { room, arrivalDate, departureDate, reservations, blocks, holds, excludeReservationId, excludeHoldId, nowIso } = params;
  const dateCheck = validateDateRange(arrivalDate, departureDate);
  if (!dateCheck.valid) {
    return { available: false, reason: dateCheck.reason, availableCount: 0 };
  }
  if (!room.active) {
    return { available: false, reason: 'ROOM_INACTIVE', availableCount: 0 };
  }

  const block = isPhysicalRoomBlocked(room.id, arrivalDate, departureDate, blocks);
  if (block) {
    return { available: false, reason: 'ROOM_BLOCKED_MAINTENANCE', availableCount: 0, conflictBlockId: block.id };
  }

  const conflictRes = findConflictingReservation(room.id, arrivalDate, departureDate, reservations, excludeReservationId);
  if (conflictRes) {
    return {
      available: false,
      reason: 'ROOM_ALREADY_RESERVED',
      availableCount: 0,
      conflictReservationId: conflictRes.id,
    };
  }

  const conflictHold = holds.find(
    (h) =>
      h.id !== excludeHoldId &&
      h.physicalRoomId === room.id &&
      isHoldActive(h, nowIso) &&
      dateRangesOverlap(arrivalDate, departureDate, h.arrivalDate, h.departureDate)
  );
  if (conflictHold) {
    return { available: false, reason: 'ROOM_TEMPORARILY_HELD', availableCount: 0 };
  }

  return { available: true, availableCount: 1 };
}

/**
 * Calculates remaining room-type inventory for a stay interval by taking
 * the minimum available quantity across every requested night (sold-out middle night check!).
 * Ensures room-assigned and unassigned room-type reservations are never double counted.
 */
export function getRoomTypeAvailableCount(params: {
  roomTypeId: string;
  arrivalDate: string;
  departureDate: string;
  physicalRooms: PhysicalRoom[];
  reservations: Reservation[];
  blocks: InventoryBlock[];
  holds: HoldRecord[];
  excludeReservationId?: string;
  excludeHoldId?: string;
  nowIso?: string;
}): number {
  const { roomTypeId, arrivalDate, departureDate, physicalRooms, reservations, blocks, holds, excludeReservationId, excludeHoldId, nowIso } = params;
  const nights = listStayNights(arrivalDate, departureDate);
  if (nights.length === 0) return 0;

  const activeRooms = physicalRooms.filter((r) => r.roomTypeId === roomTypeId && r.active);
  const totalRooms = activeRooms.length;
  if (totalRooms === 0) return 0;

  let minAvail = totalRooms;

  for (const night of nights) {
    const nextDay = new Date(night + 'T00:00:00Z');
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nightEnd = nextDay.toISOString().slice(0, 10);

    const blockedRoomIds = new Set(
      blocks
        .filter((b) => b.active && dateRangesOverlap(night, nightEnd, b.startDate, b.endDate))
        .map((b) => b.roomId)
    );
    const blockedCount = activeRooms.filter((r) => blockedRoomIds.has(r.id)).length;

    const nightRes = reservations.filter(
      (r) =>
        r.id !== excludeReservationId &&
        r.roomTypeId === roomTypeId &&
        !r.bedId &&
        ACTIVE_RES_STATUSES.has(r.status) &&
        dateRangesOverlap(night, nightEnd, r.arrivalDate, r.departureDate)
    );

    // Count distinct occupied physical rooms (ignoring ones already counted as blocked) + unassigned room-type bookings
    const occupiedRoomIds = new Set<string>();
    let unassignedCount = 0;
    for (const r of nightRes) {
      if (r.physicalRoomId) {
        if (!blockedRoomIds.has(r.physicalRoomId)) {
          occupiedRoomIds.add(r.physicalRoomId);
        }
      } else {
        unassignedCount++;
      }
    }

    const activeHolds = holds.filter(
      (h) =>
        h.id !== excludeHoldId &&
        h.roomTypeId === roomTypeId &&
        isHoldActive(h, nowIso) &&
        dateRangesOverlap(night, nightEnd, h.arrivalDate, h.departureDate)
    );

    const holdRoomDeduction = activeHolds.filter(
      (h) => !h.physicalRoomId || (!blockedRoomIds.has(h.physicalRoomId) && !occupiedRoomIds.has(h.physicalRoomId))
    ).length;

    const availableForNight = Math.max(0, totalRooms - blockedCount - occupiedRoomIds.size - unassignedCount - holdRoomDeduction);
    minAvail = Math.min(minAvail, availableForNight);
  }

  return minAvail;
}

export function checkBedAvailability(params: {
  bed: BedUnit;
  arrivalDate: string;
  departureDate: string;
  reservations: Reservation[];
  blocks: InventoryBlock[];
  excludeReservationId?: string;
}): AvailabilityResult {
  const { bed, arrivalDate, departureDate, reservations, blocks, excludeReservationId } = params;
  const dateCheck = validateDateRange(arrivalDate, departureDate);
  if (!dateCheck.valid) return { available: false, reason: dateCheck.reason, availableCount: 0 };
  if (!bed.active || bed.operationalStatus !== 'ACTIVE') {
    return { available: false, reason: 'BED_INACTIVE', availableCount: 0 };
  }
  const block = isPhysicalRoomBlocked(bed.roomId, arrivalDate, departureDate, blocks);
  if (block) {
    return { available: false, reason: 'ROOM_BLOCKED_MAINTENANCE', availableCount: 0, conflictBlockId: block.id };
  }
  const conflict = reservations.find(
    (r) =>
      r.id !== excludeReservationId &&
      r.bedId === bed.id &&
      ACTIVE_RES_STATUSES.has(r.status) &&
      dateRangesOverlap(arrivalDate, departureDate, r.arrivalDate, r.departureDate)
  );
  if (conflict) {
    return { available: false, reason: 'BED_ALREADY_RESERVED', availableCount: 0, conflictReservationId: conflict.id };
  }
  return { available: true, availableCount: 1 };
}

export function canCheckInRoom(room: PhysicalRoom): { allowed: boolean; reason?: string } {
  if (!room.active || room.operationalStatus !== 'ACTIVE') {
    return { allowed: false, reason: 'ROOM_OUT_OF_ORDER' };
  }
  if (room.occupancyStatus === 'OCCUPIED') {
    return { allowed: false, reason: 'ROOM_ALREADY_OCCUPIED' };
  }
  if (room.housekeepingStatus === 'DIRTY' || room.housekeepingStatus === 'CLEANING') {
    return { allowed: false, reason: 'ROOM_NOT_CLEAN' };
  }
  return { allowed: true };
}
