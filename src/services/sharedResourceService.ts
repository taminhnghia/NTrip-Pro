import type { OperatingSchedule, ResourceAllocation, ServiceUnit, SharedResource } from '../types/v13';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function intervalsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export function isWithinOperatingSchedule(
  schedule: OperatingSchedule,
  date: string,
  startTime: string,
  endTime: string,
): { ok: boolean; reason?: string } {
  if (schedule.closedDates?.includes(date)) {
    return { ok: false, reason: `Cơ sở đóng cửa ngày ${date}.` };
  }
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (schedule.daysOfWeek.length > 0 && !schedule.daysOfWeek.includes(day)) {
    return { ok: false, reason: 'Không hoạt động vào thứ đã chọn.' };
  }
  if (toMinutes(startTime) < toMinutes(schedule.openTime) || toMinutes(endTime) > toMinutes(schedule.closeTime)) {
    return {
      ok: false,
      reason: `Ngoài giờ hoạt động (${schedule.openTime}–${schedule.closeTime}).`,
    };
  }
  return { ok: true };
}

export function checkServiceUnitOpen(
  unit: ServiceUnit | undefined,
  date: string,
  startTime: string,
  endTime: string,
): { ok: boolean; reason?: string } {
  if (!unit || !unit.active || !unit.acceptingBookings) {
    return { ok: false, reason: 'Bộ phận dịch vụ hiện đang tạm đóng hoặc ngừng nhận đặt chỗ.' };
  }
  return isWithinOperatingSchedule(unit.operatingSchedule, date, startTime, endTime);
}

export interface ResourceCheckResult {
  ok: boolean;
  code?: 'RESOURCE_NOT_FOUND' | 'RESOURCE_MAINTENANCE' | 'OUTSIDE_HOURS' | 'RESOURCE_CONFLICT' | 'CAPACITY_EXCEEDED' | 'STAFF_DOUBLE_BOOKED';
  message?: string;
  suggestedSlots?: { startTime: string; endTime: string }[];
}

export function suggestAlternativeSlots(
  resource: SharedResource,
  allocations: ResourceAllocation[],
  date: string,
  durationMinutes: number,
): { startTime: string; endTime: string }[] {
  const suggestions: { startTime: string; endTime: string }[] = [];
  const open = toMinutes(resource.operatingSchedule.openTime);
  const close = toMinutes(resource.operatingSchedule.closeTime);
  const active = allocations.filter(
    (a) => a.resourceId === resource.id && a.date === date && (a.status === 'CONFIRMED' || a.status === 'HELD'),
  );

  for (let start = open; start + durationMinutes <= close && suggestions.length < 3; start += 60) {
    const end = start + durationMinutes;
    const bufferEnd = end + resource.cleanupMinutes;
    const sStr = fromMinutes(start);
    const eStr = fromMinutes(end);
    const bStr = fromMinutes(bufferEnd);
    const conflict = active.some((a) => intervalsOverlap(sStr, bStr, a.startTime, a.bufferEndTime));
    if (!conflict) {
      suggestions.push({ startTime: sStr, endTime: eStr });
    }
  }
  return suggestions;
}

/**
 * Authoritative shared resource calendar check:
 * Validates exclusive resources, cleanup buffers, capacity pools, staff double-booking,
 * maintenance blocks, and operating hours — across ALL service units sharing the resource.
 */
export function checkSharedResourceAvailability(params: {
  resource: SharedResource | undefined;
  allocations: ResourceAllocation[];
  date: string;
  startTime: string;
  endTime: string;
  unitsRequested?: number;
}): ResourceCheckResult {
  const { resource, allocations, date, startTime, endTime, unitsRequested = 1 } = params;
  if (!resource) {
    return { ok: false, code: 'RESOURCE_NOT_FOUND', message: 'Không tìm thấy tài nguyên yêu cầu.' };
  }
  if (!resource.active || resource.status !== 'AVAILABLE') {
    return { ok: false, code: 'RESOURCE_MAINTENANCE', message: `Tài nguyên "${resource.name}" đang bảo trì hoặc tạm khóa.` };
  }
  const hours = isWithinOperatingSchedule(resource.operatingSchedule, date, startTime, endTime);
  if (!hours.ok) {
    return { ok: false, code: 'OUTSIDE_HOURS', message: hours.reason };
  }

  const durationMinutes = Math.max(15, toMinutes(endTime) - toMinutes(startTime));
  const bufferEndTime = fromMinutes(toMinutes(endTime) + resource.cleanupMinutes);

  const overlapping = allocations.filter(
    (a) =>
      a.resourceId === resource.id &&
      a.date === date &&
      isAllocationActive(a) &&
      intervalsOverlap(startTime, bufferEndTime, a.startTime, a.bufferEndTime),
  );

  if (resource.exclusive && overlapping.length > 0) {
    const isStaff = resource.type === 'STAFF' || resource.type === 'INSTRUCTOR' || resource.type === 'DRIVER';
    return {
      ok: false,
      code: isStaff ? 'STAFF_DOUBLE_BOOKED' : 'RESOURCE_CONFLICT',
      message: isStaff
        ? `Chuyên viên / giảng viên "${resource.name}" đã có lịch trùng trong khung giờ ${startTime}–${endTime} (bao gồm thời gian dọn/chuẩn bị).`
        : `Tài nguyên "${resource.name}" đã được đặt hoặc đang trong thời gian dọn dẹp (${startTime}–${endTime}).`,
      suggestedSlots: suggestAlternativeSlots(resource, allocations, date, durationMinutes),
    };
  }

  const usedUnits = overlapping.reduce((s, a) => s + a.unitsReserved, 0);
  if (usedUnits + unitsRequested > resource.capacity) {
    return {
      ok: false,
      code: 'CAPACITY_EXCEEDED',
      message: `Tài nguyên "${resource.name}" chỉ còn ${Math.max(0, resource.capacity - usedUnits)}/${resource.capacity} suất trống.`,
      suggestedSlots: suggestAlternativeSlots(resource, allocations, date, durationMinutes),
    };
  }

  return { ok: true };
}

export function validateConsecutiveSlots(
  resource: SharedResource,
  allocations: ResourceAllocation[],
  date: string,
  slots: { startTime: string; endTime: string }[],
): ResourceCheckResult {
  for (const slot of slots) {
    const check = checkSharedResourceAvailability({
      resource,
      allocations,
      date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      unitsRequested: 1,
    });
    if (!check.ok) return check;
  }
  return { ok: true };
}

export function buildResourceAllocationRecord(params: {
  id: string;
  resource: SharedResource;
  serviceUnitId: string;
  orderId: string;
  fulfillmentGroupId: string;
  date: string;
  startTime: string;
  endTime: string;
  unitsReserved?: number;
  note?: string;
}): ResourceAllocation {
  return {
    id: params.id,
    resourceId: params.resource.id,
    serviceUnitId: params.serviceUnitId,
    orderId: params.orderId,
    fulfillmentGroupId: params.fulfillmentGroupId,
    date: params.date,
    startTime: params.startTime,
    endTime: params.endTime,
    bufferEndTime: fromMinutes(toMinutes(params.endTime) + params.resource.cleanupMinutes),
    unitsReserved: params.unitsReserved ?? 1,
    status: 'CONFIRMED',
    note: params.note,
  };
}

export function isAllocationActive(alloc: ResourceAllocation, nowMs = Date.now()): boolean {
  if (alloc.status === 'CONFIRMED') return true;
  if (alloc.status === 'HELD') {
    if (!alloc.expiresAt) return true;
    return new Date(alloc.expiresAt).getTime() > nowMs;
  }
  return false;
}

export function filterActiveAllocations(allocations: ResourceAllocation[], nowMs = Date.now()): ResourceAllocation[] {
  return allocations.filter((a) => isAllocationActive(a, nowMs));
}

export function buildTemporaryHoldRecord(params: {
  id: string;
  resource: SharedResource;
  serviceUnitId: string;
  cartItemId: string;
  date: string;
  startTime: string;
  endTime: string;
  holdMinutes?: number;
  unitsReserved?: number;
  note?: string;
}): ResourceAllocation {
  const expiresAt = new Date(Date.now() + (params.holdMinutes ?? 10) * 60_000).toISOString();
  return {
    id: params.id,
    resourceId: params.resource.id,
    serviceUnitId: params.serviceUnitId,
    orderId: `cart-hold-${params.cartItemId}`,
    fulfillmentGroupId: `fg-hold-${params.cartItemId}`,
    cartItemId: params.cartItemId,
    date: params.date,
    startTime: params.startTime,
    endTime: params.endTime,
    bufferEndTime: fromMinutes(toMinutes(params.endTime) + params.resource.cleanupMinutes),
    unitsReserved: params.unitsReserved ?? 1,
    status: 'HELD',
    expiresAt,
    note: params.note,
  };
}

export function getEligibleStaffForServiceUnit(
  resources: SharedResource[],
  venueId: string,
  serviceUnitId: string,
): SharedResource[] {
  return resources.filter(
    (r) =>
      r.active &&
      r.venueId === venueId &&
      (r.type === 'STAFF' || r.type === 'INSTRUCTOR') &&
      (r.serviceUnitIds.length === 0 || r.serviceUnitIds.includes(serviceUnitId)),
  );
}
