import type {
  GuestJourneyEvent,
  GuestStayStage,
  LuggageFeeMode,
  LuggageRecord,
  LuggageStatus,
  QrLocationEntry,
  QrLocationKind,
  ServiceRequestRecord,
  ServiceRequestStatus,
} from '../types/mega';

// ==================================================
// 5-STAGE GUEST SERVICE HUB VISIBILITY
// ==================================================

export const STAY_STAGE_ACTIONS: Record<GuestStayStage, string[]> = {
  PRE_ARRIVAL: ['AIRPORT_PICKUP', 'EARLY_CHECKIN', 'SPECIAL_REQUEST', 'RENTAL_PREBOOK', 'TOUR_PREBOOK', 'LOCAL_GUIDE', 'HOUSE_RULES'],
  EARLY_ARRIVAL: ['LUGGAGE_STORAGE', 'WELCOME_DRINK', 'CAFE_ORDER', 'RENTAL_NOW', 'TOUR_DESK', 'REST_AREA'],
  CHECKED_IN: ['ROOM_SERVICE', 'FOOD_ORDER', 'HOUSEKEEPING', 'EXTRA_AMENITIES', 'MAINTENANCE', 'LAUNDRY', 'RENTAL_NOW', 'SPA_BOOKING', 'TOUR_BOOKING', 'LATE_CHECKOUT', 'LIVE_FOLIO'],
  PRE_DEPARTURE: ['CHECKOUT_PREP', 'AIRPORT_DROPOFF', 'LUGGAGE_HOLD', 'REVIEW_FOLIO', 'SOUVENIR_ORDER', 'DIRECT_REBOOK'],
  POST_CHECKOUT: ['DIGITAL_INVOICE', 'LOYALTY_BALANCE', 'VOUCHERS', 'FEEDBACK_REVIEW', 'RETURN_DISCOUNT', 'LOST_AND_FOUND'],
};

export function resolveGuestStayStage(params: {
  reservationStatus?: string;
  hoursToCheckIn?: number;
  hoursToCheckOut?: number;
  luggageDropped?: boolean;
}): GuestStayStage {
  const s = (params.reservationStatus ?? '').toUpperCase();
  if (s === 'CHECKED_OUT' || s === 'COMPLETED') return 'POST_CHECKOUT';
  if (s === 'CHECKED_IN') {
    if (typeof params.hoursToCheckOut === 'number' && params.hoursToCheckOut <= 12) {
      return 'PRE_DEPARTURE';
    }
    return 'CHECKED_IN';
  }
  if (params.luggageDropped || (typeof params.hoursToCheckIn === 'number' && params.hoursToCheckIn <= 4 && params.hoursToCheckIn >= -2)) {
    return 'EARLY_ARRIVAL';
  }
  return 'PRE_ARRIVAL';
}

// ==================================================
// ROOM & LOCATION QR MANAGEMENT (NO PII IN URL)
// ==================================================

const FORBIDDEN_PII_PATTERNS = [/email=/i, /phone=/i, /passport=/i, /cccd=/i, /idcard=/i, /@/, /fullname=/i, /name=/i];

export function buildSafeQrEntry(input: {
  propertyId: string;
  kind: QrLocationKind;
  label: string;
  locationCode: string;
  expiresAt?: string;
}): QrLocationEntry {
  const safeCode = input.locationCode.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
  const tokenVersion = 1;
  return {
    id: `qr_${input.propertyId}_${input.kind}_${safeCode}_${Date.now()}`,
    propertyId: input.propertyId,
    kind: input.kind,
    label: input.label,
    locationCode: safeCode,
    publicCatalogPath: `/guest?p=${encodeURIComponent(input.propertyId)}&loc=${encodeURIComponent(safeCode)}&k=${input.kind}&v=${tokenVersion}`,
    tokenVersion,
    expiresAt: input.expiresAt,
    revoked: false,
    createdAt: new Date().toISOString(),
  };
}

export function validateQrPathHasNoPii(path: string): boolean {
  return !FORBIDDEN_PII_PATTERNS.some((re) => re.test(path));
}

export function revokeAndRotateQr(entry: QrLocationEntry): QrLocationEntry {
  const nextVer = entry.tokenVersion + 1;
  return {
    ...entry,
    revoked: false,
    tokenVersion: nextVer,
    publicCatalogPath: `/guest?p=${encodeURIComponent(entry.propertyId)}&loc=${encodeURIComponent(entry.locationCode)}&k=${entry.kind}&v=${nextVer}`,
  };
}

// ==================================================
// SERVICE REQUEST 8-STATUS WORKFLOW & SLA
// ==================================================

export const SERVICE_REQUEST_TRANSITIONS: Record<ServiceRequestStatus, ServiceRequestStatus[]> = {
  NEW: ['ACKNOWLEDGED', 'ASSIGNED', 'IN_PROGRESS', 'CANCELLED', 'ESCALATED'],
  ACKNOWLEDGED: ['ASSIGNED', 'IN_PROGRESS', 'WAITING_GUEST', 'CANCELLED', 'ESCALATED'],
  ASSIGNED: ['IN_PROGRESS', 'WAITING_GUEST', 'COMPLETED', 'CANCELLED', 'ESCALATED'],
  IN_PROGRESS: ['WAITING_GUEST', 'COMPLETED', 'CANCELLED', 'ESCALATED'],
  WAITING_GUEST: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ESCALATED'],
  ESCALATED: ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function transitionServiceRequest(
  record: ServiceRequestRecord,
  toStatus: ServiceRequestStatus,
  assignedTo?: string,
  internalNote?: string
): { ok: boolean; updated?: ServiceRequestRecord; error?: string } {
  if (!SERVICE_REQUEST_TRANSITIONS[record.status].includes(toStatus)) {
    return { ok: false, error: `Invalid service request transition: ${record.status} → ${toStatus}` };
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    updated: {
      ...record,
      status: toStatus,
      assignedTo: assignedTo ?? record.assignedTo,
      internalNote: internalNote ?? record.internalNote,
      acknowledgedAt: toStatus === 'ACKNOWLEDGED' ? now : record.acknowledgedAt,
      completedAt: toStatus === 'COMPLETED' ? now : record.completedAt,
    },
  };
}

export function isServiceRequestSlaBreached(record: ServiceRequestRecord, nowIso?: string): boolean {
  if (record.status === 'COMPLETED' || record.status === 'CANCELLED') return false;
  const elapsedMinutes = (new Date(nowIso ?? new Date().toISOString()).getTime() - new Date(record.createdAt).getTime()) / 60000;
  return elapsedMinutes > record.estimatedMinutes;
}

// ==================================================
// LUGGAGE STORAGE FEE ENGINE & CLAIM GUARD
// ==================================================

export function calculateLuggageFeeVnd(params: {
  feeMode: LuggageFeeMode;
  unitRateVnd: number;
  pieces: number;
  receivedAt: string;
  collectedAt: string;
  customFeeVnd?: number;
}): number {
  const pieces = Math.max(1, Math.round(params.pieces));
  const rate = Math.max(0, Math.round(params.unitRateVnd));
  if (params.feeMode === 'FREE') return 0;
  if (params.feeMode === 'CUSTOM') return Math.max(0, Math.round(params.customFeeVnd ?? rate));
  const diffMs = Math.max(0, new Date(params.collectedAt).getTime() - new Date(params.receivedAt).getTime());
  if (params.feeMode === 'HOURLY') {
    const hours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
    return hours * rate * pieces;
  }
  const days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  return days * rate * pieces;
}

export const LUGGAGE_TRANSITIONS: Record<LuggageStatus, LuggageStatus[]> = {
  RECEIVED: ['STORED', 'READY_FOR_COLLECTION', 'COLLECTED', 'OVERDUE', 'DISPUTED'],
  STORED: ['READY_FOR_COLLECTION', 'COLLECTED', 'OVERDUE', 'DISPUTED'],
  READY_FOR_COLLECTION: ['COLLECTED', 'OVERDUE', 'DISPUTED'],
  OVERDUE: ['READY_FOR_COLLECTION', 'COLLECTED', 'DISPUTED'],
  DISPUTED: ['READY_FOR_COLLECTION', 'COLLECTED'],
  COLLECTED: [],
};

export function collectLuggageWithClaimCode(
  record: LuggageRecord,
  providedClaimCode: string,
  releasedBy: string,
  collectedAtIso?: string
): { ok: boolean; updated?: LuggageRecord; error?: string } {
  if (record.status === 'COLLECTED') {
    return { ok: false, error: `Luggage tag ${record.tagNumber} has already been collected. Double collection blocked.` };
  }
  if (record.claimCode.trim().toUpperCase() !== providedClaimCode.trim().toUpperCase()) {
    return { ok: false, error: 'Invalid luggage claim code.' };
  }
  const collectedAt = collectedAtIso ?? new Date().toISOString();
  const totalFeeVnd = calculateLuggageFeeVnd({
    feeMode: record.feeMode,
    unitRateVnd: record.unitRateVnd,
    pieces: record.pieces,
    receivedAt: record.receivedAt,
    collectedAt,
    customFeeVnd: record.totalFeeVnd,
  });
  return {
    ok: true,
    updated: {
      ...record,
      status: 'COLLECTED',
      releasedBy,
      actualCollectionAt: collectedAt,
      totalFeeVnd,
    },
  };
}

// ==================================================
// CHRONOLOGICAL GUEST JOURNEY BUILDER
// ==================================================

export function buildChronologicalGuestJourney(
  events: GuestJourneyEvent[],
  reservationId?: string
): GuestJourneyEvent[] {
  const filtered = reservationId ? events.filter((e) => e.reservationId === reservationId) : events;
  return [...filtered].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}
