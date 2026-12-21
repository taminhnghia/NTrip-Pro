import type {
  WorkshopCapacityAllocation,
  WorkshopEnrollment,
  WorkshopParticipant,
  WorkshopSessionHold,
  WorkshopSessionRecord,
} from '../types/v13';

export function isWorkshopHoldActive(hold: WorkshopSessionHold, nowMs = Date.now()): boolean {
  if (hold.status !== 'HELD') return false;
  return new Date(hold.expiresAt).getTime() > nowMs;
}

export function releaseExpiredWorkshopHolds(
  holds: WorkshopSessionHold[],
  nowMs = Date.now(),
): WorkshopSessionHold[] {
  return holds.map((h) =>
    h.status === 'HELD' && new Date(h.expiresAt).getTime() <= nowMs
      ? { ...h, status: 'EXPIRED' }
      : h,
  );
}

/**
 * Computes exact authoritative workshop seat availability:
 * available = totalCapacity - confirmedCount - activeValidHolds.
 */
export function getWorkshopCapacityBreakdown(
  session: WorkshopSessionRecord,
  holds: WorkshopSessionHold[] = [],
  nowMs = Date.now(),
): WorkshopCapacityAllocation {
  const activeHeldCount = holds
    .filter((h) => h.sessionId === session.id && isWorkshopHoldActive(h, nowMs))
    .reduce((sum, h) => sum + h.participantsCount, 0);
  const confirmedCount = Math.max(0, session.bookedCount);
  const cancelledCount = Math.max(0, session.cancelledCount ?? 0);
  const availableCount = Math.max(0, session.capacity - confirmedCount - activeHeldCount);

  return {
    totalCapacity: session.capacity,
    confirmedCount,
    activeHeldCount,
    cancelledCount,
    availableCount,
  };
}

export function createWorkshopSessionHold(params: {
  session: WorkshopSessionRecord | undefined;
  holds: WorkshopSessionHold[];
  participantsCount: number;
  cartItemId: string;
  customerName: string;
  holdMinutes?: number;
  nowMs?: number;
}): { ok: boolean; code?: string; message?: string; hold?: WorkshopSessionHold } {
  const { session, holds, participantsCount, cartItemId, customerName, holdMinutes = 10, nowMs = Date.now() } = params;
  if (!session) {
    return { ok: false, code: 'SESSION_NOT_FOUND', message: 'Không tìm thấy buổi workshop.' };
  }
  if (session.status === 'CANCELLED' || session.status === 'COMPLETED') {
    return { ok: false, code: 'SESSION_CLOSED', message: 'Buổi workshop này đã đóng hoặc bị hủy.' };
  }
  const count = Math.floor(participantsCount);
  if (count < 1) {
    return { ok: false, code: 'INVALID_PARTICIPANTS', message: 'Số lượng học viên tối thiểu là 1.' };
  }

  const breakdown = getWorkshopCapacityBreakdown(session, holds, nowMs);
  if (count > breakdown.availableCount) {
    return {
      ok: false,
      code: 'CAPACITY_EXCEEDED',
      message: `Buổi học chỉ còn ${breakdown.availableCount}/${breakdown.totalCapacity} chỗ trống (đang giữ tạm ${breakdown.activeHeldCount} chỗ).`,
    };
  }

  const hold: WorkshopSessionHold = {
    id: `wsh-${nowMs}-${Math.floor(Math.random() * 10000)}`,
    sessionId: session.id,
    venueId: session.venueId,
    serviceUnitId: session.serviceUnitId,
    cartItemId,
    participantsCount: count,
    customerName: customerName.trim() || 'Khách đặt trực tuyến',
    status: 'HELD',
    expiresAt: new Date(nowMs + holdMinutes * 60_000).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
  };

  return { ok: true, hold };
}

export function releaseWorkshopHoldsForCartItems(
  holds: WorkshopSessionHold[],
  cartItemIds: string[],
): WorkshopSessionHold[] {
  const idSet = new Set(cartItemIds);
  return holds.map((h) =>
    idSet.has(h.cartItemId) && h.status === 'HELD' ? { ...h, status: 'RELEASED' } : h,
  );
}

/**
 * Atomically converts active cart holds to confirmed WorkshopEnrollments after checkout.
 * Prevents double inventory deduction and duplicate enrollments for the same orderId+sessionId.
 */
export function confirmWorkshopHoldsOnCheckout(params: {
  sessions: WorkshopSessionRecord[];
  holds: WorkshopSessionHold[];
  enrollments: WorkshopEnrollment[];
  cartItemIds: string[];
  orderId: string;
  customerId: string;
  customerName: string;
  nowMs?: number;
}): {
  ok: boolean;
  code?: string;
  message?: string;
  sessions: WorkshopSessionRecord[];
  holds: WorkshopSessionHold[];
  enrollments: WorkshopEnrollment[];
  createdEnrollments: WorkshopEnrollment[];
} {
  const { sessions, holds, enrollments, cartItemIds, orderId, customerId, customerName, nowMs = Date.now() } = params;
  const cartSet = new Set(cartItemIds);
  const relevantHolds = holds.filter((h) => cartSet.has(h.cartItemId) && h.status === 'HELD');

  if (relevantHolds.length === 0) {
    return { ok: true, sessions, holds, enrollments, createdEnrollments: [] };
  }

  // Validate all holds before mutating anything
  for (const h of relevantHolds) {
    if (!isWorkshopHoldActive(h, nowMs)) {
      return {
        ok: false,
        code: 'HOLD_EXPIRED',
        message: 'Thời gian giữ chỗ workshop trong giỏ đã hết hạn. Vui lòng chọn lại buổi học.',
        sessions,
        holds: releaseExpiredWorkshopHolds(holds, nowMs),
        enrollments,
        createdEnrollments: [],
      };
    }
    const ses = sessions.find((s) => s.id === h.sessionId);
    if (!ses || ses.status === 'CANCELLED' || ses.status === 'COMPLETED') {
      return {
        ok: false,
        code: 'SESSION_UNAVAILABLE',
        message: 'Buổi workshop không còn nhận đăng ký.',
        sessions,
        holds,
        enrollments,
        createdEnrollments: [],
      };
    }
    // Check capacity excluding THIS hold itself
    const otherActiveHeld = holds
      .filter((o) => o.id !== h.id && o.sessionId === h.sessionId && isWorkshopHoldActive(o, nowMs))
      .reduce((s, o) => s + o.participantsCount, 0);
    if (ses.bookedCount + otherActiveHeld + h.participantsCount > ses.capacity) {
      return {
        ok: false,
        code: 'CAPACITY_EXCEEDED',
        message: `Buổi "${ses.title}" không đủ chỗ trống để xác nhận.`,
        sessions,
        holds,
        enrollments,
        createdEnrollments: [],
      };
    }
  }

  const holdIdSet = new Set(relevantHolds.map((h) => h.id));
  const nextHolds = holds.map((h) =>
    holdIdSet.has(h.id) ? { ...h, status: 'CONFIRMED' as const } : h,
  );
  const deltaBySession = new Map<string, number>();
  const createdEnrollments: WorkshopEnrollment[] = [];
  const nextEnrollments = [...enrollments];

  for (const h of relevantHolds) {
    // Prevent duplicate enrollment from same hold
    if (nextEnrollments.some((e) => e.sourceHoldId === h.id || (e.orderId === orderId && e.sessionId === h.sessionId && e.status === 'CONFIRMED'))) {
      continue;
    }
    const ses = sessions.find((s) => s.id === h.sessionId)!;
    deltaBySession.set(h.sessionId, (deltaBySession.get(h.sessionId) ?? 0) + h.participantsCount);

    const participants: WorkshopParticipant[] = Array.from({ length: h.participantsCount }, (_, i) => ({
      fullName: i === 0 ? customerName || h.customerName : `${customerName || h.customerName} (#${i + 1})`,
      ageGroup: 'ADULT',
    }));
    const enrollment: WorkshopEnrollment = {
      id: `ws-enr-${nowMs}-${createdEnrollments.length + 1}`,
      sessionId: h.sessionId,
      venueId: h.venueId,
      serviceUnitId: h.serviceUnitId,
      orderId,
      customerId,
      customerName: customerName || h.customerName,
      participants,
      participantsCount: h.participantsCount,
      unitPriceVnd: ses.priceVnd,
      totalPriceVnd: ses.priceVnd * h.participantsCount,
      status: 'CONFIRMED',
      sourceHoldId: h.id,
      createdAt: new Date(nowMs).toISOString(),
    };
    createdEnrollments.push(enrollment);
    nextEnrollments.unshift(enrollment);
  }

  const nextSessions = sessions.map((s) => {
    const delta = deltaBySession.get(s.id);
    if (!delta) return s;
    const nextBooked = s.bookedCount + delta;
    return {
      ...s,
      bookedCount: nextBooked,
      status: nextBooked >= s.capacity ? ('FULL' as const) : ('OPEN' as const),
    };
  });

  return {
    ok: true,
    sessions: nextSessions,
    holds: nextHolds,
    enrollments: nextEnrollments,
    createdEnrollments,
  };
}

export function cancelWorkshopEnrollmentRecord(params: {
  sessions: WorkshopSessionRecord[];
  enrollments: WorkshopEnrollment[];
  enrollmentId: string;
}): {
  ok: boolean;
  message: string;
  sessions: WorkshopSessionRecord[];
  enrollments: WorkshopEnrollment[];
} {
  const target = params.enrollments.find((e) => e.id === params.enrollmentId);
  if (!target) {
    return { ok: false, message: 'Không tìm thấy đăng ký workshop.', sessions: params.sessions, enrollments: params.enrollments };
  }
  if (target.status === 'CANCELLED') {
    return { ok: false, message: 'Đăng ký này đã được hủy trước đó.', sessions: params.sessions, enrollments: params.enrollments };
  }
  const nowIso = new Date().toISOString();
  const nextEnrollments = params.enrollments.map((e) =>
    e.id === params.enrollmentId ? { ...e, status: 'CANCELLED' as const, cancelledAt: nowIso } : e,
  );
  const nextSessions = params.sessions.map((s) => {
    if (s.id !== target.sessionId) return s;
    const nextBooked = Math.max(0, s.bookedCount - target.participantsCount);
    return {
      ...s,
      bookedCount: nextBooked,
      cancelledCount: (s.cancelledCount ?? 0) + target.participantsCount,
      status: nextBooked < s.capacity && s.status === 'FULL' ? ('OPEN' as const) : s.status,
    };
  });
  return {
    ok: true,
    message: `Đã hủy đăng ký và hoàn lại ${target.participantsCount} chỗ trống.`,
    sessions: nextSessions,
    enrollments: nextEnrollments,
  };
}
