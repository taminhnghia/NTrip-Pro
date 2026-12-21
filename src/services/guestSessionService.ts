import type { Reservation } from '../types/domain';
import type { GuestSession } from '../types/marketplace';
import { todayIso } from '../utils/date';

export type GuestAccessStage = 'PRE_ARRIVAL' | 'ACTIVE_STAY' | 'POST_CHECKOUT';

export interface GuestSessionValidationResult {
  valid: boolean;
  errorCode?:
    | 'SESSION_NOT_FOUND'
    | 'SESSION_INACTIVE'
    | 'SESSION_EXPIRED'
    | 'WRONG_PROPERTY'
    | 'RESERVATION_NOT_FOUND'
    | 'RESERVATION_INELIGIBLE'
    | 'ACTION_FORBIDDEN_POST_CHECKOUT';
  message?: string;
  stage?: GuestAccessStage;
}

export function validateGuestSession(params: {
  session: GuestSession | undefined;
  requestedPropertySlug: string;
  reservation: Reservation | undefined;
  requireActiveStayForAction?: boolean;
  today?: string;
}): GuestSessionValidationResult {
  const { session, requestedPropertySlug, reservation, requireActiveStayForAction = false, today = todayIso() } = params;

  if (!session) {
    return { valid: false, errorCode: 'SESSION_NOT_FOUND', message: 'Không tìm thấy phiên lưu trú.' };
  }
  if (!session.active) {
    return { valid: false, errorCode: 'SESSION_INACTIVE', message: 'Phiên lưu trú đã bị vô hiệu hóa.' };
  }
  if (session.propertySlug !== requestedPropertySlug) {
    return { valid: false, errorCode: 'WRONG_PROPERTY', message: 'Mã lưu trú không thuộc cơ sở lưu trú này.' };
  }
  if (!reservation || reservation.propertyId !== session.propertyId) {
    return { valid: false, errorCode: 'RESERVATION_NOT_FOUND', message: 'Không tìm thấy đặt phòng tương ứng tại cơ sở này.' };
  }
  if (reservation.status === 'CANCELLED' || reservation.status === 'NO_SHOW') {
    return { valid: false, errorCode: 'RESERVATION_INELIGIBLE', message: 'Đặt phòng đã hủy hoặc không còn hiệu lực.' };
  }

  let stage: GuestAccessStage = 'ACTIVE_STAY';
  if (reservation.status === 'CHECKED_OUT' || reservation.status === 'COMPLETED' || session.checkOutDate < today) {
    stage = 'POST_CHECKOUT';
  } else if (reservation.status === 'CONFIRMED' && session.checkInDate > today) {
    stage = 'PRE_ARRIVAL';
  }

  // Allow 14 days post-checkout for historical receipt & review viewing; reject expired tokens afterwards
  if (stage === 'POST_CHECKOUT') {
    const outMs = new Date(session.checkOutDate + 'T23:59:59Z').getTime();
    const nowMs = new Date(today + 'T00:00:00Z').getTime();
    if (nowMs - outMs > 14 * 86400000) {
      return { valid: false, errorCode: 'SESSION_EXPIRED', message: 'Phiên QR đã hết hạn (quá 14 ngày sau trả phòng).' };
    }
    if (requireActiveStayForAction) {
      return {
        valid: false,
        errorCode: 'ACTION_FORBIDDEN_POST_CHECKOUT',
        stage,
        message: 'Khách đã trả phòng: không thể tạo thêm phí ghi folio hoặc yêu cầu dịch vụ phòng.',
      };
    }
  }

  return { valid: true, stage };
}
