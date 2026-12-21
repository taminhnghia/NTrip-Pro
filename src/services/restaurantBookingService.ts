import type {
  RestaurantBookingMode,
  RestaurantTable,
  TableReservationRecord,
} from '../types/v13';
import { intervalsOverlap } from './sharedResourceService';

function addMinutesHhmm(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function isTableAvailableForSlot(params: {
  table: RestaurantTable;
  reservations: TableReservationRecord[];
  date: string;
  arrivalTime: string;
  durationMinutes?: number;
}): { ok: boolean; reason?: string } {
  const { table, reservations, date, arrivalTime, durationMinutes = 90 } = params;
  if (table.status === 'BLOCKED' || table.status === 'CLEANING') {
    return { ok: false, reason: `Bàn ${table.tableNumber} đang tạm khóa hoặc dọn dẹp.` };
  }
  const reqEnd = addMinutesHhmm(arrivalTime, durationMinutes + table.turnaroundMinutes);
  const conflict = reservations.find((r) => {
    if (r.tableId !== table.id || r.date !== date) return false;
    if (r.status === 'CANCELLED' || r.status === 'COMPLETED') return false;
    const existEnd = addMinutesHhmm(r.arrivalTime, r.durationMinutes + table.turnaroundMinutes);
    return intervalsOverlap(arrivalTime, reqEnd, r.arrivalTime, existEnd);
  });
  if (conflict) {
    return { ok: false, reason: `Bàn ${table.tableNumber} đã có khách đặt lúc ${conflict.arrivalTime}.` };
  }
  return { ok: true };
}

export function getAvailableTablesForSlot(params: {
  tables: RestaurantTable[];
  reservations: TableReservationRecord[];
  venueId: string;
  serviceUnitId?: string;
  date: string;
  arrivalTime: string;
  adults: number;
  children: number;
  area?: string;
  durationMinutes?: number;
}): (RestaurantTable & { availableForSlot: boolean; unavailableReason?: string })[] {
  const totalGuests = Math.max(1, params.adults + params.children);
  return params.tables
    .filter((tb) => {
      if (tb.venueId !== params.venueId) return false;
      if (params.serviceUnitId && tb.serviceUnitId && tb.serviceUnitId !== params.serviceUnitId) return false;
      if (params.area && params.area !== 'ALL' && tb.area !== params.area) return false;
      if (tb.maxGuests < totalGuests) return false;
      return true;
    })
    .map((tb) => {
      const check = isTableAvailableForSlot({
        table: tb,
        reservations: params.reservations,
        date: params.date,
        arrivalTime: params.arrivalTime,
        durationMinutes: params.durationMinutes,
      });
      return {
        ...tb,
        availableForSlot: check.ok,
        unavailableReason: check.reason,
      };
    });
}

export function validateTableReservation(params: {
  bookingMode: RestaurantBookingMode;
  table?: RestaurantTable;
  reservations: TableReservationRecord[];
  date: string;
  arrivalTime: string;
  adults: number;
  children: number;
  customerName: string;
  customerPhone: string;
  durationMinutes?: number;
}): { ok: boolean; code?: string; message?: string } {
  const { bookingMode, table, reservations, date, arrivalTime, adults, children, customerName, customerPhone, durationMinutes = 90 } = params;
  if (!customerName.trim() || !customerPhone.trim()) {
    return { ok: false, code: 'MISSING_CONTACT', message: 'Vui lòng nhập họ tên và số điện thoại liên hệ.' };
  }
  if (adults + children < 1) {
    return { ok: false, code: 'INVALID_GUEST_COUNT', message: 'Số lượng khách tối thiểu là 1 người.' };
  }
  // Takeaway does not require a table
  if (bookingMode === 'TAKEAWAY') {
    return { ok: true };
  }
  if (!table && bookingMode !== 'CATERING_QUOTE') {
    return { ok: false, code: 'TABLE_REQUIRED', message: 'Vui lòng chọn bàn trống phù hợp.' };
  }
  if (table) {
    const totalGuests = adults + children;
    if (totalGuests > table.maxGuests) {
      return {
        ok: false,
        code: 'TABLE_CAPACITY_EXCEEDED',
        message: `Bàn ${table.tableNumber} tối đa ${table.maxGuests} khách (bạn chọn ${totalGuests} khách).`,
      };
    }
    const avail = isTableAvailableForSlot({ table, reservations, date, arrivalTime, durationMinutes });
    if (!avail.ok) {
      return { ok: false, code: 'DUPLICATE_TABLE_RESERVATION', message: avail.reason };
    }
  }
  return { ok: true };
}
