import type {
  ChannelConfig,
  FinancialTransaction,
  PhysicalRoom,
  Property,
  Reservation,
  RoomType,
} from '../types/domain';
import { addDaysIso, dateRangesOverlap, diffNights } from '../utils/date';

export interface DashboardKpis {
  roomRevenueVnd: number;
  serviceRevenueVnd: number;
  totalRevenueVnd: number;
  operatingExpensesVnd: number;
  estimatedProfitVnd: number;
  occupancyRate: number;
  adrVnd: number;
  revparVnd: number;
  newBookingsCount: number;
  cancellationsCount: number;
  cancellationRate: number;
  directBookingRatio: number;
  avgLengthOfStay: number;
  outstandingReceivablesVnd: number;
  upcomingPaymentsVnd: number;
  availableRoomsNow: number;
  occupiedRoomsNow: number;
  maintenanceRoomsNow: number;
  avgSatisfaction: number;
  soldRoomNights: number;
  availableRoomNights: number;
}

const RECOGNIZED_STATUSES = new Set<Reservation['status']>(['CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'CONFIRMED']);

export function computeKpis(params: {
  reservations: Reservation[];
  rooms: PhysicalRoom[];
  transactions: FinancialTransaction[];
  properties: Property[];
  startDate: string; // inclusive YYYY-MM-DD
  endDate: string; // inclusive YYYY-MM-DD
}): DashboardKpis {
  const { reservations, rooms, transactions, properties, startDate, endDate } = params;
  const endExclusive = addDaysIso(endDate, 1);
  const rangeDays = Math.max(1, diffNights(startDate, endExclusive));

  const activeRooms = rooms.filter((r) => r.active && r.operationalStatus === 'ACTIVE');
  const maintenanceRoomsNow = rooms.filter((r) => r.active && r.operationalStatus !== 'ACTIVE').length;
  const occupiedRoomsNow = rooms.filter((r) => r.active && r.occupancyStatus === 'OCCUPIED').length;
  const availableRoomsNow = rooms.filter((r) => r.active && r.operationalStatus === 'ACTIVE' && r.occupancyStatus === 'VACANT').length;

  const availableRoomNights = activeRooms.length * rangeDays;

  let soldRoomNights = 0;
  let roomRevenueVnd = 0;
  let serviceRevenueVnd = 0;
  let newBookingsCount = 0;
  let cancellationsCount = 0;
  let directCount = 0;
  let completedStaysCount = 0;
  let completedStayNights = 0;

  for (const res of reservations) {
    const inPeriodCreated = res.arrivalDate >= startDate && res.arrivalDate <= endDate;
    if (inPeriodCreated) {
      newBookingsCount++;
      if (res.status === 'CANCELLED') cancellationsCount++;
      if (res.status !== 'CANCELLED' && (res.source === 'DIRECT_WEBSITE' || res.source === 'WALK_IN' || res.source === 'PHONE' || res.source === 'ZALO' || res.source === 'FACEBOOK')) {
        directCount++;
      }
    }

    if (res.status === 'CANCELLED' || res.status === 'NO_SHOW' || res.status === 'DRAFT' || res.status === 'HELD') {
      continue;
    }

    if (RECOGNIZED_STATUSES.has(res.status) && dateRangesOverlap(startDate, endExclusive, res.arrivalDate, res.departureDate)) {
      const overlapStart = res.arrivalDate > startDate ? res.arrivalDate : startDate;
      const overlapEnd = res.departureDate < endExclusive ? res.departureDate : endExclusive;
      const overlapNights = Math.max(0, diffNights(overlapStart, overlapEnd));
      if (overlapNights > 0 && res.nights > 0) {
        soldRoomNights += overlapNights;
        const share = overlapNights / res.nights;
        roomRevenueVnd += Math.round((res.roomSubtotalVnd - res.discountVnd) * share);
        serviceRevenueVnd += Math.round(res.servicesTotalVnd * share);
      }
    }

    if ((res.status === 'CHECKED_OUT' || res.status === 'COMPLETED') && inPeriodCreated) {
      completedStaysCount++;
      completedStayNights += res.nights;
    }
  }

  // Note: Refundable security deposits are NEVER counted as revenue
  const totalRevenueVnd = roomRevenueVnd + serviceRevenueVnd;

  const operatingExpensesVnd = transactions
    .filter((t) => t.type === 'EXPENSE' && t.status !== 'VOID' && t.transactionDate >= startDate && t.transactionDate <= endDate)
    .reduce((sum, t) => sum + t.amountVnd, 0);

  const upcomingPaymentsVnd = transactions
    .filter((t) => t.type === 'EXPENSE' && (t.status === 'PENDING' || t.status === 'OVERDUE'))
    .reduce((sum, t) => sum + t.amountVnd, 0);

  const outstandingReceivablesVnd = reservations
    .filter((r) => r.status !== 'CANCELLED' && r.status !== 'NO_SHOW' && r.status !== 'DRAFT')
    .reduce((sum, r) => sum + r.outstandingBalanceVnd, 0);

  const occupancyRate = availableRoomNights > 0 ? Math.min(100, (soldRoomNights / availableRoomNights) * 100) : 0;
  const adrVnd = soldRoomNights > 0 ? Math.round(roomRevenueVnd / soldRoomNights) : 0;
  const revparVnd = availableRoomNights > 0 ? Math.round(roomRevenueVnd / availableRoomNights) : 0;
  const cancellationRate = newBookingsCount > 0 ? (cancellationsCount / newBookingsCount) * 100 : 0;
  const nonCancelled = Math.max(0, newBookingsCount - cancellationsCount);
  const directBookingRatio = nonCancelled > 0 ? (directCount / nonCancelled) * 100 : 0;
  const avgLengthOfStay = completedStaysCount > 0 ? completedStayNights / completedStaysCount : 0;

  const avgSatisfaction =
    properties.length > 0 ? properties.reduce((s, p) => s + p.rating, 0) / properties.length : 0;

  return {
    roomRevenueVnd,
    serviceRevenueVnd,
    totalRevenueVnd,
    operatingExpensesVnd,
    estimatedProfitVnd: totalRevenueVnd - operatingExpensesVnd,
    occupancyRate: Math.round(occupancyRate * 10) / 10,
    adrVnd,
    revparVnd,
    newBookingsCount,
    cancellationsCount,
    cancellationRate: Math.round(cancellationRate * 10) / 10,
    directBookingRatio: Math.round(directBookingRatio * 10) / 10,
    avgLengthOfStay: Math.round(avgLengthOfStay * 10) / 10,
    outstandingReceivablesVnd,
    upcomingPaymentsVnd,
    availableRoomsNow,
    occupiedRoomsNow,
    maintenanceRoomsNow,
    avgSatisfaction: Math.round(avgSatisfaction * 10) / 10,
    soldRoomNights,
    availableRoomNights,
  };
}

export function buildDailyTrendSeries(params: {
  reservations: Reservation[];
  rooms: PhysicalRoom[];
  startDate: string;
  days: number;
}): Array<{ date: string; label: string; revenue: number; occupancy: number; bookings: number }> {
  const { reservations, rooms, startDate, days } = params;
  const activeCount = rooms.filter((r) => r.active && r.operationalStatus === 'ACTIVE').length;
  const out: Array<{ date: string; label: string; revenue: number; occupancy: number; bookings: number }> = [];

  for (let i = 0; i < days; i++) {
    const d = addDaysIso(startDate, i);
    const next = addDaysIso(d, 1);
    let revenue = 0;
    let occupied = 0;
    let bookings = 0;
    for (const r of reservations) {
      if (r.arrivalDate === d) bookings++;
      if (r.status !== 'CANCELLED' && r.status !== 'NO_SHOW' && r.status !== 'DRAFT' && dateRangesOverlap(d, next, r.arrivalDate, r.departureDate)) {
        occupied++;
        if (r.nights > 0) {
          revenue += Math.round((r.roomSubtotalVnd - r.discountVnd + r.servicesTotalVnd) / r.nights);
        }
      }
    }
    out.push({
      date: d,
      label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
      revenue,
      occupancy: activeCount > 0 ? Math.min(100, Math.round((occupied / activeCount) * 1000) / 10) : 0,
      bookings,
    });
  }
  return out;
}

export function buildChannelPerformance(params: {
  reservations: Reservation[];
  channels: ChannelConfig[];
}): Array<{
  source: string;
  name: string;
  bookings: number;
  grossRevenueVnd: number;
  commissionRate: number;
  commissionVnd: number;
  netRevenueVnd: number;
}> {
  const { reservations, channels } = params;
  const rateMap = new Map(channels.map((c) => [c.source, c]));
  const agg = new Map<string, { bookings: number; gross: number }>();

  for (const r of reservations) {
    if (r.status === 'CANCELLED' || r.status === 'DRAFT' || r.status === 'NO_SHOW') continue;
    const prev = agg.get(r.source) ?? { bookings: 0, gross: 0 };
    prev.bookings++;
    prev.gross += r.roomSubtotalVnd - r.discountVnd;
    agg.set(r.source, prev);
  }

  return Array.from(agg.entries())
    .map(([source, val]) => {
      const ch = rateMap.get(source as ChannelConfig['source']);
      const rate = ch?.commissionRate ?? 0;
      const commission = Math.round(val.gross * (rate / 100));
      return {
        source,
        name: ch?.name ?? source,
        bookings: val.bookings,
        grossRevenueVnd: val.gross,
        commissionRate: rate,
        commissionVnd: commission,
        netRevenueVnd: val.gross - commission,
      };
    })
    .sort((a, b) => b.grossRevenueVnd - a.grossRevenueVnd);
}

export function buildRoomTypePerformance(params: {
  reservations: Reservation[];
  roomTypes: RoomType[];
}): Array<{ roomTypeId: string; name: string; bookings: number; nights: number; revenueVnd: number }> {
  const { reservations, roomTypes } = params;
  const agg = new Map<string, { bookings: number; nights: number; revenueVnd: number }>();
  for (const r of reservations) {
    if (r.status === 'CANCELLED' || r.status === 'DRAFT' || r.status === 'NO_SHOW') continue;
    const prev = agg.get(r.roomTypeId) ?? { bookings: 0, nights: 0, revenueVnd: 0 };
    prev.bookings++;
    prev.nights += r.nights;
    prev.revenueVnd += r.roomSubtotalVnd - r.discountVnd;
    agg.set(r.roomTypeId, prev);
  }
  return roomTypes
    .map((rt) => ({
      roomTypeId: rt.id,
      name: rt.name,
      ...(agg.get(rt.id) ?? { bookings: 0, nights: 0, revenueVnd: 0 }),
    }))
    .filter((x) => x.bookings > 0)
    .sort((a, b) => b.revenueVnd - a.revenueVnd)
    .slice(0, 10);
}
