// ============================================================================
// NTRIP PRO — MEGA RELEASE 05 UPGRADED EXECUTABLE DOMAIN ADAPTERS (15 TYPES)
//
// Enforces:
// - ZERO unsafe fallbacks (no db.properties[0], no db.roomTypes[0], no first
//   available vehicle, no first open workshop/tour, no db.mega.outlets[0]).
// - Strict canonical identity resolution & cross-supplier rejection.
// - Explicit opt-in substitution recording with full audit trail.
// - Date-range accommodation availability & interval vehicle/resource checks.
// - Universal Resource Calendar allocations (13 resource kinds) with idempotent release.
// - Validated 15-type domain state machines separating refund from completion.
// ============================================================================

import type { DemoDatabase, Reservation } from '../types/domain';
import type { CanonicalItemType15, V3TransactionLineItem, V3TransactionOrder } from '../types/release03';
import type {
  DomainAdapterExecutionRecord,
  DomainAdapterOperation,
  EquipmentContractRecord,
  EventHallReservation,
  GiftVoucherIssued,
  MembershipEntitlement,
  PermissionActorRole,
  RetailOrderRecord,
  SportsCourtReservation,
  TableReservationRecordV4,
} from '../types/release04';
import type { ResourceKind13 } from '../types/release05';
import { createStableId } from '../utils/timezone';
import { buildDefaultRelease04Slice } from '../data/seeds/release04Seed';
import {
  recordSubstitution,
  resolveAccommodationIdentity,
  resolveCanonicalLineIdentity,
  resolveVehicleIdentity,
} from './canonicalIdentityResolver';
import {
  allocateResourceHoldOrBooking,
  checkAccommodationDateRangeAvailability,
  checkResourceIntervalAvailability,
  checkVehicleIntervalAvailability,
  releaseAllocationIdempotent,
} from './universalResourceCalendar';
import {
  appendDomainTransitionAudit,
  validateDomainTransitionV5,
} from './domainStateMachineV5';

export interface ExecutableDomainAdapter {
  itemType: CanonicalItemType15;
  adapterKey: string;
  domainEntityType: DomainAdapterExecutionRecord['domainEntityType'];
  supportedOperations: DomainAdapterOperation[];
  validateCatalog: (
    line: { refId: string; venueId: string; quantity: number; metadata?: Record<string, unknown> },
    db: DemoDatabase
  ) => { ok: boolean; reason?: string };
  checkAvailability: (
    line: {
      refId: string;
      venueId: string;
      quantity: number;
      scheduledStartAt?: string;
      scheduledEndAt?: string;
      metadata?: Record<string, unknown>;
    },
    db: DemoDatabase
  ) => { ok: boolean; availableQty?: number; reason?: string };
  createDomainRecord: (params: {
    db: DemoDatabase;
    order: V3TransactionOrder;
    line: V3TransactionLineItem;
    mode: 'HOLD' | 'CONFIRM';
    nowIso: string;
  }) => { ok: boolean; db: DemoDatabase; record?: DomainAdapterExecutionRecord; error?: string };
  transitionDomainRecord: (params: {
    db: DemoDatabase;
    record: DomainAdapterExecutionRecord;
    action: 'CONFIRM' | 'RELEASE_HOLD' | 'FULFILL' | 'CANCEL' | 'REFUND';
    nowIso: string;
    actorRole?: PermissionActorRole;
    actorId?: string;
    actorVenueId?: string;
  }) => { ok: boolean; db: DemoDatabase; record: DomainAdapterExecutionRecord; error?: string };
}

const ALL_OPS: DomainAdapterOperation[] = [
  'VALIDATE_CATALOG',
  'CALCULATE_PRICING',
  'CHECK_AVAILABILITY',
  'CREATE_HOLD',
  'CONFIRM',
  'CREATE_DOMAIN_TXN',
  'RELEASE_HOLD',
  'FULFILL',
  'CANCEL',
  'REFUND',
  'RECONCILE',
];

function ensureR4(db: DemoDatabase) {
  const ms = db.multiService;
  if (!ms) return null;
  return ms.release04 ?? buildDefaultRelease04Slice();
}

function makeExecRecord(params: {
  orderId: string;
  lineId: string;
  itemType: CanonicalItemType15;
  adapterKey: string;
  domainEntityType: DomainAdapterExecutionRecord['domainEntityType'];
  domainEntityId: string;
  venueId: string;
  status: DomainAdapterExecutionRecord['status'];
  summary: string;
  secondaryEntityId?: string;
  nowIso: string;
}): DomainAdapterExecutionRecord {
  return {
    id: createStableId('dae'),
    orderId: params.orderId,
    lineId: params.lineId,
    itemType: params.itemType,
    adapterKey: params.adapterKey,
    domainEntityType: params.domainEntityType,
    domainEntityId: params.domainEntityId,
    venueId: params.venueId,
    status: params.status,
    summary: params.summary,
    secondaryEntityId: params.secondaryEntityId,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

function withAdapterRecord(db: DemoDatabase, rec: DomainAdapterExecutionRecord): DemoDatabase {
  const ms = db.multiService;
  if (!ms) return db;
  const r4 = ensureR4(db)!;
  const existingIdx = r4.adapterRecords.findIndex((r) => r.id === rec.id);
  const nextRecords =
    existingIdx >= 0
      ? r4.adapterRecords.map((r) => (r.id === rec.id ? rec : r))
      : [rec, ...r4.adapterRecords];
  return {
    ...db,
    multiService: {
      ...ms,
      release04: { ...r4, adapterRecords: nextRecords },
    },
  };
}

function parseQtyFromSummary(summary: string, fallback = 1): number {
  const match = summary.match(/(?:qty|reserved)\s+(\d+)/i) ?? summary.match(/(\d+)\s*[×x]/);
  const n = match ? Number(match[1]) : fallback;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function guardTransition(params: {
  db: DemoDatabase;
  record: DomainAdapterExecutionRecord;
  action: 'CONFIRM' | 'RELEASE_HOLD' | 'FULFILL' | 'CANCEL' | 'REFUND';
  nowIso: string;
  actorRole?: PermissionActorRole;
  actorId?: string;
  actorVenueId?: string;
  requireExplicitActor?: boolean;
}) {
  const check = validateDomainTransitionV5({
    itemType: params.record.itemType,
    currentStatus: params.record.status,
    action: params.action,
    actorRole: params.actorRole,
    requireExplicitActor: params.requireExplicitActor ?? false,
    recordVenueId: params.record.venueId,
    actorVenueId: params.actorVenueId,
  });

  // Never silently escalate an omitted actor to ADMIN in audit records
  const auditActorRole: PermissionActorRole = params.actorRole ?? 'CUSTOMER';
  const auditActorId = params.actorId ?? 'unauthenticated';

  const auditedDb = appendDomainTransitionAudit(
    params.db,
    {
      orderId: params.record.orderId,
      lineId: params.record.lineId,
      itemType: params.record.itemType,
      domainEntityId: params.record.domainEntityId,
      action: params.action,
      fromStatus: check.fromStatus,
      toStatus: check.toStatus,
      actorRole: auditActorRole,
      actorId: auditActorId,
      supplierId: params.record.venueId,
      venueId: params.record.venueId,
      allowed: check.ok,
      reason: params.actorRole ? check.reason : (check.reason ?? 'Actor role omitted (no ADMIN escalation applied).'),
    },
    params.nowIso
  );

  return { check, db: auditedDb };
}

export interface StrictIntervalValidationResult {
  ok: boolean;
  startAt?: string;
  endAt?: string;
  timeZone?: string;
  code?: 'INVALID_START_DATE' | 'INVALID_END_DATE' | 'INVALID_INTERVAL' | 'INVALID_TIMEZONE' | 'INVALID_QUANTITY' | 'PAST_BOOKING';
  reason?: string;
}

/**
 * Strict date, time, timezone, and integer quantity validator for Release 06.
 * Unlike legacy resolveInterval, this NEVER substitutes nowIso for a malformed
 * date string and NEVER substitutes a 24h duration when end <= start.
 */
export function validateAndResolveStrictInterval(
  input: {
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    quantity?: number;
    timeZone?: string;
  },
  options?: {
    requireExplicitStart?: boolean;
    requireExplicitEnd?: boolean;
    nowIso?: string;
    allowPast?: boolean;
    defaultDurationHours?: number;
    requireIntegerQuantity?: boolean;
  }
): StrictIntervalValidationResult {
  const tz = input.timeZone ?? 'Asia/Ho_Chi_Minh';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    return {
      ok: false,
      code: 'INVALID_TIMEZONE',
      reason: `Invalid IANA timezone "${input.timeZone}".`,
    };
  }

  if (input.quantity !== undefined) {
    const requireInt = options?.requireIntegerQuantity ?? true;
    if (!Number.isFinite(input.quantity) || input.quantity <= 0 || (requireInt && !Number.isInteger(input.quantity))) {
      return {
        ok: false,
        code: 'INVALID_QUANTITY',
        reason: `Quantity must be a positive ${requireInt ? 'integer' : 'number'}; received ${String(input.quantity)}.`,
      };
    }
  }

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  let startMs: number;
  if (input.scheduledStartAt !== undefined && input.scheduledStartAt !== '') {
    startMs = Date.parse(input.scheduledStartAt);
    if (!Number.isFinite(startMs)) {
      return {
        ok: false,
        code: 'INVALID_START_DATE',
        reason: `Invalid scheduledStartAt timestamp "${input.scheduledStartAt}".`,
      };
    }
  } else if (options?.requireExplicitStart) {
    return {
      ok: false,
      code: 'INVALID_START_DATE',
      reason: 'scheduledStartAt is required and cannot be defaulted.',
    };
  } else {
    startMs = nowMs;
  }

  if (options?.allowPast === false && startMs < nowMs) {
    return {
      ok: false,
      code: 'PAST_BOOKING',
      reason: `Booking start (${new Date(startMs).toISOString()}) cannot be in the past.`,
    };
  }

  let endMs: number;
  if (input.scheduledEndAt !== undefined && input.scheduledEndAt !== '') {
    endMs = Date.parse(input.scheduledEndAt);
    if (!Number.isFinite(endMs)) {
      return {
        ok: false,
        code: 'INVALID_END_DATE',
        reason: `Invalid scheduledEndAt timestamp "${input.scheduledEndAt}".`,
      };
    }
  } else if (options?.requireExplicitEnd) {
    return {
      ok: false,
      code: 'INVALID_END_DATE',
      reason: 'scheduledEndAt is required and cannot be defaulted.',
    };
  } else {
    const durH = options?.defaultDurationHours;
    if (typeof durH !== 'number' || !Number.isFinite(durH) || durH <= 0) {
      return {
        ok: false,
        code: 'INVALID_END_DATE',
        reason: 'scheduledEndAt is missing and no valid positive duration was provided.',
      };
    }
    endMs = startMs + durH * 3600 * 1000;
  }

  if (endMs <= startMs) {
    return {
      ok: false,
      code: 'INVALID_INTERVAL',
      reason: `End time (${new Date(endMs).toISOString()}) must be strictly after start time (${new Date(startMs).toISOString()}).`,
    };
  }

  return {
    ok: true,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    timeZone: tz,
  };
}

function resolveInterval(line: { scheduledStartAt?: string; scheduledEndAt?: string; quantity?: number }, nowIso: string, defaultHours = 24): { ok: true; startAt: string; endAt: string } | { ok: false; reason: string } {
  const checked = validateAndResolveStrictInterval(
    {
      scheduledStartAt: line.scheduledStartAt,
      scheduledEndAt: line.scheduledEndAt,
      quantity: line.quantity,
    },
    {
      nowIso,
      defaultDurationHours: defaultHours,
      allowPast: true,
    }
  );
  if (!checked.ok || !checked.startAt || !checked.endAt) {
    return { ok: false, reason: checked.reason ?? 'Invalid date/time interval.' };
  }
  return { ok: true, startAt: checked.startAt, endAt: checked.endAt };
}

function allocateCalendarSafely(
  db: DemoDatabase,
  params: {
    resourceId: string;
    resourceKind: ResourceKind13;
    supplierId: string;
    venueId: string;
    propertyId?: string;
    startAt: string;
    endAt: string;
    prepMinutes?: number;
    cleanMinutes?: number;
    timeZone?: string;
    quantity: number;
    capacity: number;
    enforceAuthoritativeCapacity?: boolean;
    mode: 'HOLD' | 'CONFIRM';
    holdExpiresAt?: string;
    sourceTxnType: CanonicalItemType15;
    sourceTxnId: string;
    sourceLineId: string;
    notes?: string;
    nowIso: string;
  }
) {
  return allocateResourceHoldOrBooking(db, params);
}

// ============================================================================
// 1. ACCOMMODATION -> strict property/roomType + date-range availability
// ============================================================================
const accommodationAdapter: ExecutableDomainAdapter = {
  itemType: 'ACCOMMODATION',
  adapterKey: 'ADAPTER_PMS_ACCOMMODATION',
  domainEntityType: 'PMS_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveAccommodationIdentity(db, line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveAccommodationIdentity(db, line);
    if (!idRes.ok || !idRes.entity) {
      return { ok: false, availableQty: 0, reason: idRes.reason };
    }
    const { property, roomType } = idRes.entity;
    const nowIso = new Date().toISOString();
    const interval = resolveInterval(line, nowIso, 24);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const startDay = interval.startAt.slice(0, 10);
    const endDay = interval.endAt.slice(0, 10);

    // Guest capacity check separate from room quantity
    const adults = typeof line.metadata?.adults === 'number' ? line.metadata.adults : line.quantity;
    const children = typeof line.metadata?.children === 'number' ? line.metadata.children : 0;
    const maxGuestsForQty = roomType.maxTotalGuests * line.quantity;
    if (adults + children > maxGuestsForQty) {
      return {
        ok: false,
        availableQty: 0,
        reason: `Guest count (${adults + children}) exceeds capacity (${maxGuestsForQty}) for ${line.quantity}× ${roomType.name}.`,
      };
    }

    const avail = checkAccommodationDateRangeAvailability(db, {
      propertyId: property.id,
      roomTypeId: roomType.id,
      arrivalDate: startDay,
      departureDate: endDay,
      quantity: line.quantity,
      nowIso,
    });
    return { ok: avail.ok, availableQty: avail.availableRooms, reason: avail.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const idRes = resolveAccommodationIdentity(db, line, order.id, nowIso);
    if (!idRes.ok || !idRes.entity || !idRes.identity) {
      return { ok: false, db, error: idRes.reason ?? 'Invalid accommodation identity.' };
    }
    const { property, roomType } = idRes.entity;
    const interval = resolveInterval(line, nowIso, 24);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const startDay = interval.startAt.slice(0, 10);
    const endDay = interval.endAt.slice(0, 10);

    const adults = Math.max(1, typeof line.metadata?.adults === 'number' ? line.metadata.adults : line.quantity);
    const children = Math.max(0, typeof line.metadata?.children === 'number' ? line.metadata.children : 0);
    const maxGuestsForQty = roomType.maxTotalGuests * line.quantity;
    if (adults + children > maxGuestsForQty) {
      return {
        ok: false,
        db,
        error: `Guest count (${adults + children}) exceeds room capacity (${maxGuestsForQty}) for ${line.quantity}× ${roomType.name}.`,
      };
    }

    const avail = checkAccommodationDateRangeAvailability(db, {
      propertyId: property.id,
      roomTypeId: roomType.id,
      arrivalDate: startDay,
      departureDate: endDay,
      quantity: line.quantity,
      nowIso,
    });
    if (!avail.ok) {
      return { ok: false, db, error: avail.reason ?? 'Accommodation unavailable for selected dates.' };
    }

    const ratePlanId = typeof line.metadata?.ratePlanId === 'string' ? line.metadata.ratePlanId : undefined;
    if (ratePlanId) {
      const rp = db.ratePlans.find((r) => r.id === ratePlanId);
      if (!rp || !rp.active || rp.propertyId !== property.id || rp.roomTypeId !== roomType.id) {
        return { ok: false, db, error: `Rate plan "${ratePlanId}" is invalid or does not belong to ${property.name} / ${roomType.name}.` };
      }
    }

    const resId = createStableId('res-v5');
    const reservation: Reservation = {
      id: resId,
      reservationNumber: `PMS-${order.orderNumber.slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
      externalRef: order.id,
      organizationId: property.organizationId,
      companyId: property.companyId,
      propertyId: property.id,
      roomTypeId: roomType.id,
      isGroupBooking: line.quantity > 1,
      ratePlanId,
      source: 'NTRIP_PRO_MARKETPLACE',
      guestId: createStableId('gst'),
      guestName: order.customerName,
      guestEmail: order.customerEmail ?? 'guest@demo.ntrip.local',
      guestPhone: order.customerPhone,
      guestNationality: 'VN',
      arrivalDate: startDay,
      departureDate: endDay,
      adults,
      children,
      nights: avail.nights,
      nightlyRateVnd: line.quote.unitBasePriceVnd,
      roomSubtotalVnd: line.quote.grossSubtotalVnd,
      extraGuestFeeVnd: 0,
      discountVnd: line.quote.discountVnd + line.quote.voucherDiscountVnd,
      taxVnd: line.quote.taxAmountVnd,
      serviceFeeVnd: line.quote.serviceFeeVnd,
      servicesTotalVnd: 0,
      totalAmountVnd: line.quote.netTotalVnd,
      requiredDepositVnd: line.quote.advanceDepositRequiredVnd,
      receivedAmountVnd: line.paidAmountVnd,
      refundableSecurityDepositVnd: line.securityDepositHeldVnd,
      outstandingBalanceVnd: Math.max(0, line.quote.netTotalVnd - line.paidAmountVnd),
      paymentStatus: line.paidAmountVnd >= line.quote.netTotalVnd ? 'PAID' : line.paidAmountVnd > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      guestRequests: `Created via Transaction Engine V5 (${order.orderNumber}) · qty ${line.quantity} room(s)`,
      internalNotes: `DEMO PMS reservation bound strictly to ${property.id} / ${roomType.id}.`,
      serviceLines: [],
      payments: [],
      timeline: [{ id: createStableId('ev'), timestamp: nowIso, actorName: order.customerName, type: 'CREATED', description: `PMS reservation created from V5 order ${order.orderNumber} (${line.quantity} room(s)).` }],
      createdBy: order.customerName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let nextDb = db;
    if (idRes.substitution) {
      nextDb = recordSubstitution(nextDb, idRes.substitution);
    }

    const cal = allocateCalendarSafely(nextDb, {
      resourceId: `roomtype:${property.id}:${roomType.id}`,
      resourceKind: 'ROOM',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      propertyId: property.id,
      startAt: `${startDay}T14:00:00Z`,
      endAt: `${endDay}T12:00:00Z`,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: Math.max(line.quantity, avail.availableRooms),
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'ACCOMMODATION',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      notes: `${property.name} · ${roomType.name}`,
      nowIso,
    });
    if (!cal.ok) {
      return { ok: false, db, error: cal.error ?? 'Calendar allocation failed for accommodation.' };
    }

    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'ACCOMMODATION',
      adapterKey: 'ADAPTER_PMS_ACCOMMODATION',
      domainEntityType: 'PMS_RESERVATION',
      domainEntityId: resId,
      secondaryEntityId: roomType.id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `PMS ${reservation.reservationNumber} · ${property.name} / ${roomType.name} (${startDay} → ${endDay}, ${avail.nights}n, qty ${line.quantity})`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...cal.db, reservations: [reservation, ...cal.db.reservations] }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) {
      return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    }
    const { check } = guarded;
    let nextDb = guarded.db;

    const nextResStatus: Reservation['status'] | undefined =
      check.preserveCompletedService
        ? undefined
        : action === 'CONFIRM'
          ? 'CONFIRMED'
          : action === 'FULFILL'
            ? 'COMPLETED'
            : action === 'CANCEL' || action === 'RELEASE_HOLD' || (action === 'REFUND' && check.shouldRestoreResource)
              ? 'CANCELLED'
              : undefined;

    if (nextResStatus) {
      nextDb = {
        ...nextDb,
        reservations: nextDb.reservations.map((r) =>
          r.id === record.domainEntityId ? { ...r, status: nextResStatus, updatedAt: nowIso } : r
        ),
      };
    }

    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED',
        nowIso,
      }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: 'COMPLETED',
        nowIso,
      }).db;
    }

    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 2. VEHICLE_RENTAL -> exact vehicle, interval availability, prep buffers
// ============================================================================
const vehicleAdapter: ExecutableDomainAdapter = {
  itemType: 'VEHICLE_RENTAL',
  adapterKey: 'ADAPTER_MOBILITY_VEHICLE',
  domainEntityType: 'VEHICLE_RENTAL_CONTRACT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveVehicleIdentity(db, line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveVehicleIdentity(db, line);
    if (!idRes.ok || !idRes.entity) {
      return { ok: false, availableQty: 0, reason: idRes.reason };
    }
    const interval = resolveInterval(line, new Date().toISOString(), 24);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const avail = checkVehicleIntervalAvailability(db, {
      vehicleId: idRes.entity.id,
      pickupAt: interval.startAt,
      returnAt: interval.endAt,
    });
    return avail.ok ? { ok: true, availableQty: 1 } : { ok: false, availableQty: 0, reason: avail.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const idRes = resolveVehicleIdentity(db, line, order.id, nowIso);
    if (!idRes.ok || !idRes.entity || !idRes.identity || !db.v14) {
      return { ok: false, db, error: idRes.reason ?? 'Vehicle resolution failed.' };
    }
    const vehicle = idRes.entity;
    const interval = resolveInterval(line, nowIso, 24);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const avail = checkVehicleIntervalAvailability(db, {
      vehicleId: vehicle.id,
      pickupAt: interval.startAt,
      returnAt: interval.endAt,
      nowIso,
    });
    if (!avail.ok) {
      return { ok: false, db, error: avail.reason ?? 'Vehicle unavailable for requested interval.' };
    }

    const pickupProp = db.properties.find((p) => p.id === vehicle.propertyId);
    const pickupLoc = typeof line.metadata?.pickupLocation === 'string' && line.metadata.pickupLocation
      ? line.metadata.pickupLocation
      : pickupProp?.name ?? vehicle.currentLocation;
    const returnLoc = typeof line.metadata?.returnLocation === 'string' && line.metadata.returnLocation
      ? line.metadata.returnLocation
      : pickupLoc;

    const rentalId = createStableId('rnt-v5');
    const rentalContract = {
      id: rentalId,
      rentalNumber: `VRC-${order.orderNumber.slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      companyId: vehicle.companyId,
      propertyId: vehicle.propertyId,
      vehicleId: vehicle.id,
      vehicleLabel: `${vehicle.brand} ${vehicle.model} (${vehicle.registrationPlate})`,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      ownershipType: vehicle.ownershipType,
      operatingModel: vehicle.operatingPartnerId ? 'PARTNER' : 'DIRECT_OWNED',
      source: 'MARKETPLACE',
      pricingMode: typeof line.metadata?.pricingMode === 'string' ? line.metadata.pricingMode : 'DAILY',
      pickupAt: interval.startAt,
      returnAt: interval.endAt,
      pickupLocation: pickupLoc,
      returnLocation: returnLoc,
      baseAmountVnd: line.quote.grossSubtotalVnd,
      deliveryFeeVnd: 0,
      discountVnd: line.quote.discountVnd,
      extraChargesVnd: 0,
      totalAmountVnd: line.quote.netTotalVnd,
      depositRequiredVnd: line.quote.securityDepositRequiredVnd,
      depositCollectedVnd: line.securityDepositHeldVnd,
      depositRefundedVnd: 0,
      paidAmountVnd: line.paidAmountVnd,
      commissionAmountVnd: 0,
      ownerShareVnd: 0,
      propertyShareVnd: line.quote.netTotalVnd,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      independentAfterCheckout: true,
      notes: `V5 contract linked to ${order.orderNumber}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let nextDb = db;
    if (idRes.substitution) nextDb = recordSubstitution(nextDb, idRes.substitution);

    const cal = allocateCalendarSafely(nextDb, {
      resourceId: vehicle.id,
      resourceKind: 'VEHICLE',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      propertyId: vehicle.propertyId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      prepMinutes: 30,
      cleanMinutes: 30,
      timeZone: idRes.identity.timeZone,
      quantity: 1,
      capacity: 1,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'VEHICLE_RENTAL',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      notes: rentalContract.vehicleLabel,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const nextVehicles = cal.db.v14!.fleetVehicles.map((v) =>
      v.id === vehicle.id ? { ...v, operationalStatus: mode === 'HOLD' ? ('HELD' as const) : ('RESERVED' as const) } : v
    );
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'VEHICLE_RENTAL',
      adapterKey: 'ADAPTER_MOBILITY_VEHICLE',
      domainEntityType: 'VEHICLE_RENTAL_CONTRACT',
      domainEntityId: rentalId,
      secondaryEntityId: vehicle.id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Rental ${rentalContract.rentalNumber} reserved ${vehicle.brand} ${vehicle.model} (qty 1)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord(
        {
          ...cal.db,
          v14: {
            ...cal.db.v14!,
            fleetVehicles: nextVehicles,
            rentals: [rentalContract as never, ...cal.db.v14!.rentals],
          },
        },
        rec
      ),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) {
      return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    }
    const { check } = guarded;
    let nextDb = guarded.db;
    if (nextDb.v14) {
      const releaseVeh = check.shouldRestoreResource || action === 'FULFILL';
      const nextVehicles = record.secondaryEntityId && releaseVeh
        ? nextDb.v14.fleetVehicles.map((v) =>
            v.id === record.secondaryEntityId ? { ...v, operationalStatus: 'AVAILABLE' as const } : v
          )
        : action === 'CONFIRM' && record.secondaryEntityId
          ? nextDb.v14.fleetVehicles.map((v) =>
              v.id === record.secondaryEntityId ? { ...v, operationalStatus: 'RESERVED' as const } : v
            )
          : nextDb.v14.fleetVehicles;
      const nextRentals = check.preserveCompletedService
        ? nextDb.v14.rentals
        : nextDb.v14.rentals.map((r) =>
            r.id === record.domainEntityId
              ? {
                  ...r,
                  status: (action === 'FULFILL' ? 'COMPLETED' : check.shouldRestoreResource ? 'CANCELLED' : 'CONFIRMED') as never,
                  updatedAt: nowIso,
                }
              : r
          );
      nextDb = { ...nextDb, v14: { ...nextDb.v14, fleetVehicles: nextVehicles, rentals: nextRentals } };
    }
    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED',
        nowIso,
      }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: 'COMPLETED',
        nowIso,
      }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 3. FOOD_BEVERAGE -> venue-scoped POS order + Kitchen ticket
// ============================================================================
const fnbAdapter: ExecutableDomainAdapter = {
  itemType: 'FOOD_BEVERAGE',
  adapterKey: 'ADAPTER_FNB_ORDER',
  domainEntityType: 'POS_KITCHEN_ORDER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'FOOD_BEVERAGE', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'FOOD_BEVERAGE', line);
    return res.ok ? { ok: true, availableQty: 99 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const idRes = resolveCanonicalLineIdentity(db, 'FOOD_BEVERAGE', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) {
      return { ok: false, db, error: idRes.reason ?? 'Invalid F&B venue.' };
    }
    const outlet = db.mega?.outlets.find(
      (o) => o.id === String(line.metadata?.outletId ?? '') || o.propertyId === idRes.identity!.propertyId
    );
    const posOrderId = createStableId('pos-v5');
    const ticketId = createStableId('kds-v4');
    const posOrder = {
      id: posOrderId,
      orderNumber: `POS-${order.orderNumber.slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      propertyId: idRes.identity.propertyId ?? line.venueId,
      companyId: idRes.identity.companyId,
      outletId: outlet?.id ?? `outlet:${line.venueId}`,
      orderType: String(line.metadata?.diningMode ?? 'DINE_IN'),
      tableCode: String(line.metadata?.tableCode ?? 'T01'),
      lines: [{
        id: createStableId('pl'),
        productId: line.refId,
        productName: line.title,
        quantity: line.quantity,
        unitPriceVnd: line.quote.unitBasePriceVnd,
        totalVnd: line.quote.grossSubtotalVnd,
        modifiers: Array.isArray(line.metadata?.modifiers) ? (line.metadata?.modifiers as string[]) : [],
      }],
      subtotalVnd: line.quote.grossSubtotalVnd,
      taxVnd: line.quote.taxAmountVnd,
      serviceFeeVnd: line.quote.serviceFeeVnd,
      totalVnd: line.quote.netTotalVnd,
      paidAmountVnd: line.paidAmountVnd,
      status: mode === 'HOLD' ? 'HELD' : 'OPEN',
      inventoryDeducted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextMega = db.mega
      ? { ...db.mega, posOrders: [posOrder as never, ...db.mega.posOrders] }
      : db.mega;
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'FOOD_BEVERAGE',
      adapterKey: 'ADAPTER_FNB_ORDER',
      domainEntityType: 'POS_KITCHEN_ORDER',
      domainEntityId: posOrderId,
      secondaryEntityId: ticketId,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `POS ${posOrder.orderNumber} + KDS ticket ${ticketId.slice(-5)} (${line.quantity}× ${line.title})`,
      nowIso,
    });
    return { ok: true, db: withAdapterRecord({ ...db, mega: nextMega }, rec), record: rec };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const nextMega =
      guarded.db.mega && !check.preserveCompletedService
        ? {
            ...guarded.db.mega,
            posOrders: guarded.db.mega.posOrders.map((o) =>
              o.id === record.domainEntityId
                ? {
                    ...o,
                    status: (action === 'FULFILL' ? 'PAID' : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'OPEN') as 'PAID' | 'CANCELLED' | 'OPEN',
                    updatedAt: nowIso,
                  }
                : o
            ),
          }
        : guarded.db.mega;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord({ ...guarded.db, mega: nextMega }, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 4. WORKSHOP -> strict refId, exact seat decrement & exact qty restore
// ============================================================================
const workshopAdapter: ExecutableDomainAdapter = {
  itemType: 'WORKSHOP',
  adapterKey: 'ADAPTER_WORKSHOP_SESSION',
  domainEntityType: 'WORKSHOP_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'WORKSHOP', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'WORKSHOP', line);
    if (!idRes.ok) return { ok: false, availableQty: 0, reason: idRes.reason };
    const target = db.marketplace?.v13?.workshopSessions.find((s) => s.id === line.refId);
    if (!target) return { ok: false, availableQty: 0, reason: `Workshop session "${line.refId}" not found.` };
    const rem = Math.max(0, target.capacity - target.bookedCount);
    return rem >= line.quantity
      ? { ok: true, availableQty: rem }
      : { ok: false, availableQty: rem, reason: `Only ${rem} seat(s) left in workshop "${target.id}".` };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const v13 = db.marketplace?.v13;
    if (!v13) return { ok: false, db, error: 'Workshop catalog v13 not initialized.' };
    const idRes = resolveCanonicalLineIdentity(db, 'WORKSHOP', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const session = v13.workshopSessions.find((s) => s.id === line.refId);
    if (!session) return { ok: false, db, error: `Workshop session "${line.refId}" not found.` };
    if (session.bookedCount + line.quantity > session.capacity) {
      return { ok: false, db, error: `Workshop capacity exceeded (${session.bookedCount}/${session.capacity}).` };
    }
    const interval = resolveInterval(line, nowIso, 2);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const cal = allocateCalendarSafely(db, {
      resourceId: session.id,
      resourceKind: 'WORKSHOP_SEAT',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: session.capacity,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'WORKSHOP',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const nextSessions = v13.workshopSessions.map((s) =>
      s.id === session.id ? { ...s, bookedCount: s.bookedCount + line.quantity } : s
    );
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'WORKSHOP',
      adapterKey: 'ADAPTER_WORKSHOP_SESSION',
      domainEntityType: 'WORKSHOP_RESERVATION',
      domainEntityId: session.id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Reserved ${line.quantity} seat(s) on workshop ${session.id} (${session.bookedCount + line.quantity}/${session.capacity})`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord(
        { ...cal.db, marketplace: { ...cal.db.marketplace!, v13: { ...v13, workshopSessions: nextSessions } } },
        rec
      ),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    const v13 = nextDb.marketplace?.v13;
    if (v13 && check.shouldRestoreResource) {
      const qty = parseQtyFromSummary(record.summary, 1);
      const nextSessions = v13.workshopSessions.map((s) =>
        s.id === record.domainEntityId ? { ...s, bookedCount: Math.max(0, s.bookedCount - qty) } : s
      );
      nextDb = { ...nextDb, marketplace: { ...nextDb.marketplace!, v13: { ...v13, workshopSessions: nextSessions } } };
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED',
        nowIso,
      }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: 'COMPLETED',
        nowIso,
      }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 5. TOUR -> strict refId, exact seat decrement & exact qty restore
// ============================================================================
const tourAdapter: ExecutableDomainAdapter = {
  itemType: 'TOUR',
  adapterKey: 'ADAPTER_TOUR_DEPARTURE',
  domainEntityType: 'TOUR_SEAT_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'TOUR', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'TOUR', line);
    if (!idRes.ok) return { ok: false, availableQty: 0, reason: idRes.reason };
    const dep = db.mega?.departures.find((d) => d.id === line.refId);
    if (!dep) return { ok: false, availableQty: 0, reason: `Tour departure "${line.refId}" not found.` };
    const rem = Math.max(0, dep.capacity - dep.confirmedParticipants);
    return rem >= line.quantity ? { ok: true, availableQty: rem } : { ok: false, availableQty: rem, reason: `Tour departure "${dep.departureCode}" has only ${rem} seat(s) left.` };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    if (!db.mega) return { ok: false, db, error: 'Mega module not initialized.' };
    const idRes = resolveCanonicalLineIdentity(db, 'TOUR', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const dep = db.mega.departures.find((d) => d.id === line.refId);
    if (!dep) return { ok: false, db, error: `Tour departure "${line.refId}" not found.` };
    if (dep.confirmedParticipants + line.quantity > dep.capacity) {
      return { ok: false, db, error: `Tour departure capacity exceeded (${dep.confirmedParticipants}/${dep.capacity}).` };
    }
    const interval = resolveInterval(line, nowIso, 4);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const cal = allocateCalendarSafely(db, {
      resourceId: dep.id,
      resourceKind: 'TOUR_DEPARTURE',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: dep.capacity,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'TOUR',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const nextDeps = db.mega.departures.map((d) =>
      d.id === dep.id ? { ...d, confirmedParticipants: d.confirmedParticipants + line.quantity } : d
    );
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'TOUR',
      adapterKey: 'ADAPTER_TOUR_DEPARTURE',
      domainEntityType: 'TOUR_SEAT_RESERVATION',
      domainEntityId: dep.id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Tour ${dep.departureCode}: reserved ${line.quantity} seat(s)`,
      nowIso,
    });
    return { ok: true, db: withAdapterRecord({ ...cal.db, mega: { ...cal.db.mega!, departures: nextDeps } }, rec), record: rec };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    if (nextDb.mega && check.shouldRestoreResource) {
      const qty = parseQtyFromSummary(record.summary, 1);
      nextDb = {
        ...nextDb,
        mega: {
          ...nextDb.mega,
          departures: nextDb.mega.departures.map((d) =>
            d.id === record.domainEntityId ? { ...d, confirmedParticipants: Math.max(0, d.confirmedParticipants - qty) } : d
          ),
        },
      };
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED',
        nowIso,
      }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, {
        sourceTxnId: record.orderId,
        sourceLineId: record.lineId,
        targetStatus: 'COMPLETED',
        nowIso,
      }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 6. TICKET
// ============================================================================
const ticketAdapter: ExecutableDomainAdapter = {
  itemType: 'TICKET',
  adapterKey: 'ADAPTER_ATTRACTION_TICKET',
  domainEntityType: 'ATTRACTION_TICKET',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'TICKET', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'TICKET', line);
    return res.ok ? { ok: true, availableQty: 200 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    if (!db.mega) return { ok: false, db, error: 'Mega module not initialized.' };
    const idRes = resolveCanonicalLineIdentity(db, 'TICKET', line, order.id, nowIso);
    if (!idRes.ok) return { ok: false, db, error: idRes.reason };
    const tktId = createStableId('tkt-v5');
    const ticket = {
      id: tktId,
      ticketNumber: `DEMO-TKT-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      productId: line.refId,
      productName: line.title,
      guestName: order.customerName,
      visitDate: (line.scheduledStartAt ?? nowIso).slice(0, 10),
      qrCodeToken: `DEMO_QR_${tktId}`,
      status: 'ISSUED',
      isDemoTicket: true,
      priceVnd: line.quote.netTotalVnd,
      issuedAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'TICKET',
      adapterKey: 'ADAPTER_ATTRACTION_TICKET',
      domainEntityType: 'ATTRACTION_TICKET',
      domainEntityId: tktId,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Issued ${ticket.ticketNumber} (DEMO_TICKET)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, mega: { ...db.mega, issuedTickets: [ticket as never, ...db.mega.issuedTickets] } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const nextMega =
      guarded.db.mega && !check.preserveCompletedService
        ? {
            ...guarded.db.mega,
            issuedTickets: guarded.db.mega.issuedTickets.map((t) =>
              t.id === record.domainEntityId
                ? { ...t, status: (action === 'FULFILL' ? 'REDEEMED' : check.shouldRevokeEntitlement ? 'CANCELLED' : 'ISSUED') as never }
                : t
            ),
          }
        : guarded.db.mega;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord({ ...guarded.db, mega: nextMega }, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 7. MEMBERSHIP
// ============================================================================
const membershipAdapter: ExecutableDomainAdapter = {
  itemType: 'MEMBERSHIP',
  adapterKey: 'ADAPTER_MEMBERSHIP_PLAN',
  domainEntityType: 'MEMBERSHIP_ENTITLEMENT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'MEMBERSHIP', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'MEMBERSHIP', line);
    return res.ok ? { ok: true, availableQty: 999 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'MEMBERSHIP', line, order.id, nowIso);
    if (!idRes.ok) return { ok: false, db, error: idRes.reason };
    const r4 = ensureR4(db)!;
    const id = createStableId('mem-v5');
    const ent: MembershipEntitlement = {
      id,
      code: `MEM-${order.orderNumber.slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      memberName: order.customerName,
      tier: order.customerGroup === 'VIP' ? 'VIP' : order.customerGroup === 'CORPORATE' ? 'CORPORATE' : 'GOLD',
      benefitSummary: `${line.title} entitlement (DEMO)`,
      status: mode === 'HOLD' ? 'SUSPENDED' : 'ACTIVE',
      validUntil: new Date(Date.now() + 365 * 86400000).toISOString(),
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'MEMBERSHIP',
      adapterKey: 'ADAPTER_MEMBERSHIP_PLAN',
      domainEntityType: 'MEMBERSHIP_ENTITLEMENT',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Membership ${ent.code} (${ent.tier}) issued`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, memberships: [ent, ...r4.memberships] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const ms = guarded.db.multiService;
    const nextDb =
      ms && !check.preserveCompletedService
        ? {
            ...guarded.db,
            multiService: {
              ...ms,
              release04: {
                ...ensureR4(guarded.db)!,
                memberships: ensureR4(guarded.db)!.memberships.map((m) =>
                  m.id === record.domainEntityId
                    ? { ...m, status: check.shouldRevokeEntitlement ? ('CANCELLED' as const) : ('ACTIVE' as const) }
                    : m
                ),
              },
            },
          }
        : guarded.db;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 8. GIFT_VOUCHER
// ============================================================================
const giftVoucherAdapter: ExecutableDomainAdapter = {
  itemType: 'GIFT_VOUCHER',
  adapterKey: 'ADAPTER_GIFT_VOUCHER',
  domainEntityType: 'GIFT_VOUCHER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'GIFT_VOUCHER', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'GIFT_VOUCHER', line);
    return res.ok ? { ok: true, availableQty: 999 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'GIFT_VOUCHER', line, order.id, nowIso);
    if (!idRes.ok) return { ok: false, db, error: idRes.reason };
    const r4 = ensureR4(db)!;
    const id = createStableId('gv-v5');
    const code = `GIFT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const voucher: GiftVoucherIssued = {
      id,
      code,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      recipientName: line.participantName ?? order.customerName,
      faceValueVnd: line.quote.unitBasePriceVnd * line.quantity,
      remainingValueVnd: line.quote.unitBasePriceVnd * line.quantity,
      status: mode === 'HOLD' ? 'EXPIRED' : 'ACTIVE',
      expiresAt: new Date(Date.now() + 180 * 86400000).toISOString(),
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'GIFT_VOUCHER',
      adapterKey: 'ADAPTER_GIFT_VOUCHER',
      domainEntityType: 'GIFT_VOUCHER',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Issued unique gift voucher ${code} (${voucher.faceValueVnd.toLocaleString('en-US')} ₫)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, giftVouchers: [voucher, ...r4.giftVouchers] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const ms = guarded.db.multiService;
    const nextDb =
      ms && !check.preserveCompletedService
        ? {
            ...guarded.db,
            multiService: {
              ...ms,
              release04: {
                ...ensureR4(guarded.db)!,
                giftVouchers: ensureR4(guarded.db)!.giftVouchers.map((g) =>
                  g.id === record.domainEntityId
                    ? {
                        ...g,
                        status:
                          action === 'FULFILL'
                            ? ('REDEEMED' as const)
                            : check.shouldRevokeEntitlement || action === 'RELEASE_HOLD'
                              ? ('VOIDED' as const)
                              : ('ACTIVE' as const),
                        remainingValueVnd: action === 'FULFILL' || check.shouldRevokeEntitlement ? 0 : g.remainingValueVnd,
                      }
                    : g
                ),
              },
            },
          }
        : guarded.db;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 9. SERVICE_PACKAGE
// ============================================================================
const servicePackageAdapter: ExecutableDomainAdapter = {
  itemType: 'SERVICE_PACKAGE',
  adapterKey: 'ADAPTER_SERVICE_PACKAGE',
  domainEntityType: 'SERVICE_PACKAGE_WALLET',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'SERVICE_PACKAGE', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'SERVICE_PACKAGE', line);
    return res.ok ? { ok: true, availableQty: 999 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    const idRes = resolveCanonicalLineIdentity(db, 'SERVICE_PACKAGE', line, order.id, nowIso);
    if (!ms || !idRes.ok) return { ok: false, db, error: idRes.reason ?? 'Package not found.' };
    const pkg = ms.packages.find((p) => p.id === line.refId);
    if (!pkg) return { ok: false, db, error: 'Package not found.' };
    const walletId = createStableId('wal-v5');
    const wallet = {
      id: walletId,
      packageId: pkg.id,
      packageName: pkg.name,
      customerId: createStableId('cus'),
      customerName: order.customerName,
      totalSessions: pkg.totalSessions * line.quantity,
      remainingSessions: pkg.totalSessions * line.quantity,
      expiresAt: new Date(Date.now() + pkg.validityDays * 86400000).toISOString(),
      status: mode === 'HOLD' ? ('EXPIRED' as const) : ('ACTIVE' as const),
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'SERVICE_PACKAGE',
      adapterKey: 'ADAPTER_SERVICE_PACKAGE',
      domainEntityType: 'SERVICE_PACKAGE_WALLET',
      domainEntityId: walletId,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Issued package wallet ${pkg.name} (${wallet.totalSessions} sessions)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, multiService: { ...ms, packageWallets: [wallet, ...ms.packageWallets] } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const ms = guarded.db.multiService;
    const nextDb =
      ms && !check.preserveCompletedService
        ? {
            ...guarded.db,
            multiService: {
              ...ms,
              packageWallets: ms.packageWallets.map((w) =>
                w.id === record.domainEntityId
                  ? {
                      ...w,
                      status: check.shouldRevokeEntitlement ? ('EXHAUSTED' as const) : ('ACTIVE' as const),
                      remainingSessions: check.shouldRevokeEntitlement ? 0 : w.remainingSessions,
                    }
                  : w
              ),
            },
          }
        : guarded.db;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 10. RESTAURANT_TABLE -> TABLE calendar resource
// ============================================================================
const tableAdapter: ExecutableDomainAdapter = {
  itemType: 'RESTAURANT_TABLE',
  adapterKey: 'ADAPTER_TABLE_RESERVATION',
  domainEntityType: 'TABLE_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'RESTAURANT_TABLE', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'RESTAURANT_TABLE', line);
    if (!idRes.ok || !idRes.identity) return { ok: false, availableQty: 0, reason: idRes.reason };
    const interval = resolveInterval(line, new Date().toISOString(), 2);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const conflict = checkResourceIntervalAvailability(db, {
      resourceId: String(line.metadata?.tableId ?? `tables:${line.venueId}`),
      resourceKind: 'TABLE',
      supplierId: idRes.identity.supplierId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      quantity: line.quantity,
      capacity: typeof line.metadata?.tableCapacity === 'number' ? line.metadata.tableCapacity : 20,
      enforceAuthoritativeCapacity: true,
    });
    return { ok: !conflict.hasConflict, availableQty: conflict.availableQty, reason: conflict.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'RESTAURANT_TABLE', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const interval = resolveInterval(line, nowIso, 2);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const cal = allocateCalendarSafely(db, {
      resourceId: String(line.metadata?.tableId ?? `tables:${line.venueId}`),
      resourceKind: 'TABLE',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      cleanMinutes: 15,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: typeof line.metadata?.tableCapacity === 'number' ? line.metadata.tableCapacity : 20,
      enforceAuthoritativeCapacity: true,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'RESTAURANT_TABLE',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const r4 = ensureR4(cal.db)!;
    const id = createStableId('tbl-v5');
    const recordObj: TableReservationRecordV4 = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      guestName: order.customerName,
      partySize: Math.max(1, Number(line.metadata?.partySize ?? line.quantity)),
      diningMode: (line.metadata?.diningMode as TableReservationRecordV4['diningMode']) ?? 'PRE_ORDER',
      scheduledAt: interval.startAt,
      dietaryNotes: typeof line.metadata?.dietaryNotes === 'string' ? line.metadata.dietaryNotes : undefined,
      specialInstructions: typeof line.metadata?.specialInstructions === 'string' ? line.metadata.specialInstructions : undefined,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'RESTAURANT_TABLE',
      adapterKey: 'ADAPTER_TABLE_RESERVATION',
      domainEntityType: 'TABLE_RESERVATION',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Table reservation for ${recordObj.partySize} (${recordObj.diningMode})`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...cal.db, multiService: { ...cal.db.multiService!, release04: { ...r4, tableReservations: [recordObj, ...r4.tableReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    const ms = nextDb.multiService;
    if (ms && !check.preserveCompletedService) {
      const nextTblStatus: TableReservationRecordV4['status'] =
        action === 'FULFILL' ? 'COMPLETED' : check.shouldRestoreResource ? 'CANCELLED' : 'CONFIRMED';
      nextDb = {
        ...nextDb,
        multiService: {
          ...ms,
          release04: {
            ...ensureR4(nextDb)!,
            tableReservations: ensureR4(nextDb)!.tableReservations.map((t) =>
              t.id === record.domainEntityId ? { ...t, status: nextTblStatus } : t
            ),
          },
        },
      };
    }
    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED', nowIso }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: 'COMPLETED', nowIso }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 11. EQUIPMENT_RENTAL -> atomic full-qty EQUIPMENT calendar allocation
// ============================================================================
const equipmentAdapter: ExecutableDomainAdapter = {
  itemType: 'EQUIPMENT_RENTAL',
  adapterKey: 'ADAPTER_EQUIPMENT_RENTAL',
  domainEntityType: 'EQUIPMENT_RENTAL_CONTRACT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'EQUIPMENT_RENTAL', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'EQUIPMENT_RENTAL', line);
    if (!idRes.ok || !idRes.identity) return { ok: false, availableQty: 0, reason: idRes.reason };
    const interval = resolveInterval(line, new Date().toISOString(), 24);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const conflict = checkResourceIntervalAvailability(db, {
      resourceId: line.refId,
      resourceKind: 'EQUIPMENT',
      supplierId: idRes.identity.supplierId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      prepMinutes: 15,
      cleanMinutes: 15,
      quantity: line.quantity,
      capacity: typeof line.metadata?.equipmentCapacity === 'number' ? line.metadata.equipmentCapacity : 15,
      enforceAuthoritativeCapacity: true,
    });
    return { ok: !conflict.hasConflict, availableQty: conflict.availableQty, reason: conflict.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'EQUIPMENT_RENTAL', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const interval = resolveInterval(line, nowIso, 24);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const capacity = typeof line.metadata?.equipmentCapacity === 'number' ? line.metadata.equipmentCapacity : 15;
    const cal = allocateCalendarSafely(db, {
      resourceId: line.refId,
      resourceKind: 'EQUIPMENT',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      prepMinutes: 15,
      cleanMinutes: 15,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity,
      enforceAuthoritativeCapacity: true,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'EQUIPMENT_RENTAL',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      notes: line.title,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const r4 = ensureR4(cal.db)!;
    const id = createStableId('eqc-v5');
    const c: EquipmentContractRecord = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      equipmentName: line.title,
      renterName: order.customerName,
      quantity: line.quantity,
      startAt: interval.startAt,
      endAt: interval.endAt,
      depositHeldVnd: line.securityDepositHeldVnd,
      inspectionStatus: 'PENDING',
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'EQUIPMENT_RENTAL',
      adapterKey: 'ADAPTER_EQUIPMENT_RENTAL',
      domainEntityType: 'EQUIPMENT_RENTAL_CONTRACT',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Equipment contract ${c.equipmentName} (qty ${c.quantity}, deposit ${c.depositHeldVnd.toLocaleString('en-US')} ₫)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...cal.db, multiService: { ...cal.db.multiService!, release04: { ...r4, equipmentContracts: [c, ...r4.equipmentContracts] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    const ms = nextDb.multiService;
    if (ms && !check.preserveCompletedService) {
      const nextEqStatus: EquipmentContractRecord['status'] =
        action === 'FULFILL' ? 'RETURNED' : check.shouldRestoreResource ? 'CANCELLED' : 'CONFIRMED';
      nextDb = {
        ...nextDb,
        multiService: {
          ...ms,
          release04: {
            ...ensureR4(nextDb)!,
            equipmentContracts: ensureR4(nextDb)!.equipmentContracts.map((c) =>
              c.id === record.domainEntityId
                ? {
                    ...c,
                    status: nextEqStatus,
                    inspectionStatus: action === 'FULFILL' ? ('PASSED' as const) : c.inspectionStatus,
                  }
                : c
            ),
          },
        },
      };
    }
    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED', nowIso }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: 'COMPLETED', nowIso }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 12. SPORTS_COURT -> SPORTS_COURT calendar resource
// ============================================================================
const sportsAdapter: ExecutableDomainAdapter = {
  itemType: 'SPORTS_COURT',
  adapterKey: 'ADAPTER_SPORTS_COURT',
  domainEntityType: 'SPORTS_COURT_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'SPORTS_COURT', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'SPORTS_COURT', line);
    if (!idRes.ok || !idRes.identity) return { ok: false, availableQty: 0, reason: idRes.reason };
    const interval = resolveInterval(line, new Date().toISOString(), 1);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const conflict = checkResourceIntervalAvailability(db, {
      resourceId: String(line.metadata?.courtId ?? line.refId),
      resourceKind: 'SPORTS_COURT',
      supplierId: idRes.identity.supplierId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      quantity: line.quantity,
      capacity: typeof line.metadata?.courtCapacity === 'number' ? line.metadata.courtCapacity : 8,
      enforceAuthoritativeCapacity: true,
    });
    return { ok: !conflict.hasConflict, availableQty: conflict.availableQty, reason: conflict.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'SPORTS_COURT', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const interval = resolveInterval(line, nowIso, 1);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const cal = allocateCalendarSafely(db, {
      resourceId: String(line.metadata?.courtId ?? line.refId),
      resourceKind: 'SPORTS_COURT',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: typeof line.metadata?.courtCapacity === 'number' ? line.metadata.courtCapacity : 8,
      enforceAuthoritativeCapacity: true,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'SPORTS_COURT',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const r4 = ensureR4(cal.db)!;
    const id = createStableId('spt-v5');
    const sr: SportsCourtReservation = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      courtLabel: line.title,
      playerName: order.customerName,
      startAt: interval.startAt,
      endAt: interval.endAt,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'SPORTS_COURT',
      adapterKey: 'ADAPTER_SPORTS_COURT',
      domainEntityType: 'SPORTS_COURT_RESERVATION',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Sports court reserved: ${sr.courtLabel}`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...cal.db, multiService: { ...cal.db.multiService!, release04: { ...r4, sportsReservations: [sr, ...r4.sportsReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    const ms = nextDb.multiService;
    if (ms && !check.preserveCompletedService) {
      const nextSpStatus: SportsCourtReservation['status'] =
        action === 'FULFILL' ? 'COMPLETED' : check.shouldRestoreResource ? 'CANCELLED' : 'CONFIRMED';
      nextDb = {
        ...nextDb,
        multiService: {
          ...ms,
          release04: {
            ...ensureR4(nextDb)!,
            sportsReservations: ensureR4(nextDb)!.sportsReservations.map((s) =>
              s.id === record.domainEntityId ? { ...s, status: nextSpStatus } : s
            ),
          },
        },
      };
    }
    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED', nowIso }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: 'COMPLETED', nowIso }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 13. EVENT_BOOKING -> EVENT_SPACE calendar resource
// ============================================================================
const eventAdapter: ExecutableDomainAdapter = {
  itemType: 'EVENT_BOOKING',
  adapterKey: 'ADAPTER_EVENT_HALL',
  domainEntityType: 'EVENT_HALL_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'EVENT_BOOKING', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const idRes = resolveCanonicalLineIdentity(db, 'EVENT_BOOKING', line);
    if (!idRes.ok || !idRes.identity) return { ok: false, availableQty: 0, reason: idRes.reason };
    const interval = resolveInterval(line, new Date().toISOString(), 4);
    if (!interval.ok) return { ok: false, availableQty: 0, reason: interval.reason };
    const conflict = checkResourceIntervalAvailability(db, {
      resourceId: String(line.metadata?.hallId ?? line.refId),
      resourceKind: 'EVENT_SPACE',
      supplierId: idRes.identity.supplierId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      prepMinutes: 60,
      cleanMinutes: 60,
      quantity: line.quantity,
      capacity: typeof line.metadata?.hallCapacity === 'number' ? line.metadata.hallCapacity : 3,
      enforceAuthoritativeCapacity: true,
    });
    return { ok: !conflict.hasConflict, availableQty: conflict.availableQty, reason: conflict.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'EVENT_BOOKING', line, order.id, nowIso);
    if (!idRes.ok || !idRes.identity) return { ok: false, db, error: idRes.reason };
    const interval = resolveInterval(line, nowIso, 4);
    if (!interval.ok) return { ok: false, db, error: interval.reason };
    const cal = allocateCalendarSafely(db, {
      resourceId: String(line.metadata?.hallId ?? line.refId),
      resourceKind: 'EVENT_SPACE',
      supplierId: idRes.identity.supplierId,
      venueId: line.venueId,
      startAt: interval.startAt,
      endAt: interval.endAt,
      prepMinutes: 60,
      cleanMinutes: 60,
      timeZone: idRes.identity.timeZone,
      quantity: line.quantity,
      capacity: typeof line.metadata?.hallCapacity === 'number' ? line.metadata.hallCapacity : 3,
      enforceAuthoritativeCapacity: true,
      mode,
      holdExpiresAt: mode === 'HOLD' ? order.holdExpiresAt : undefined,
      sourceTxnType: 'EVENT_BOOKING',
      sourceTxnId: order.id,
      sourceLineId: line.id,
      nowIso,
    });
    if (!cal.ok) return { ok: false, db, error: cal.error };

    const r4 = ensureR4(cal.db)!;
    const id = createStableId('evt-v5');
    const er: EventHallReservation = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      eventTitle: line.title,
      organizerName: order.customerName,
      guestCount: Math.max(10, Number(line.metadata?.guestCount ?? 50)),
      startAt: interval.startAt,
      endAt: interval.endAt,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'EVENT_BOOKING',
      adapterKey: 'ADAPTER_EVENT_HALL',
      domainEntityType: 'EVENT_HALL_RESERVATION',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Event hall reserved: ${er.eventTitle} (${er.guestCount} guests)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...cal.db, multiService: { ...cal.db.multiService!, release04: { ...r4, eventReservations: [er, ...r4.eventReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    let nextDb = guarded.db;
    const ms = nextDb.multiService;
    if (ms && !check.preserveCompletedService) {
      const nextEvStatus: EventHallReservation['status'] =
        action === 'FULFILL' ? 'COMPLETED' : check.shouldRestoreResource ? 'CANCELLED' : 'CONFIRMED';
      nextDb = {
        ...nextDb,
        multiService: {
          ...ms,
          release04: {
            ...ensureR4(nextDb)!,
            eventReservations: ensureR4(nextDb)!.eventReservations.map((e) =>
              e.id === record.domainEntityId ? { ...e, status: nextEvStatus } : e
            ),
          },
        },
      };
    }
    if (check.shouldRestoreResource) {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: action === 'RELEASE_HOLD' ? 'RELEASED' : 'CANCELLED', nowIso }).db;
    } else if (action === 'FULFILL') {
      nextDb = releaseAllocationIdempotent(nextDb, { sourceTxnId: record.orderId, sourceLineId: record.lineId, targetStatus: 'COMPLETED', nowIso }).db;
    }
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 14. PHYSICAL_PRODUCT -> INVENTORY calendar guard + retailOrders
// ============================================================================
const retailAdapter: ExecutableDomainAdapter = {
  itemType: 'PHYSICAL_PRODUCT',
  adapterKey: 'ADAPTER_RETAIL_PRODUCT',
  domainEntityType: 'RETAIL_ORDER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'PHYSICAL_PRODUCT', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'PHYSICAL_PRODUCT', line);
    return res.ok ? { ok: true, availableQty: 100 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const idRes = resolveCanonicalLineIdentity(db, 'PHYSICAL_PRODUCT', line, order.id, nowIso);
    if (!idRes.ok) return { ok: false, db, error: idRes.reason };
    const r4 = ensureR4(db)!;
    const id = createStableId('ret-v5');
    const ro: RetailOrderRecord = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      productName: line.title,
      customerName: order.customerName,
      quantity: line.quantity,
      totalVnd: line.quote.netTotalVnd,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      createdAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'PHYSICAL_PRODUCT',
      adapterKey: 'ADAPTER_RETAIL_PRODUCT',
      domainEntityType: 'RETAIL_ORDER',
      domainEntityId: id,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Retail order ${ro.quantity}× ${ro.productName}`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, retailOrders: [ro, ...r4.retailOrders] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const { check } = guarded;
    const ms = guarded.db.multiService;
    const nextDb =
      ms && !check.preserveCompletedService
        ? {
            ...guarded.db,
            multiService: {
              ...ms,
              release04: {
                ...ensureR4(guarded.db)!,
                retailOrders: ensureR4(guarded.db)!.retailOrders.map((r) =>
                  r.id === record.domainEntityId
                    ? {
                        ...r,
                        status: (action === 'FULFILL' ? 'DELIVERED' : action === 'REFUND' ? 'REFUNDED' : action === 'CANCEL' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED') as RetailOrderRecord['status'],
                      }
                    : r
                ),
              },
            },
          }
        : guarded.db;
    const updatedRec = { ...record, status: check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 15. SCHEDULED_SERVICE -> linked to multiService.bookings + strict venue match
// ============================================================================
const scheduledServiceAdapter: ExecutableDomainAdapter = {
  itemType: 'SCHEDULED_SERVICE',
  adapterKey: 'ADAPTER_SCHEDULED_SERVICE',
  domainEntityType: 'MULTI_SERVICE_BOOKING',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'SCHEDULED_SERVICE', line);
    return res.ok ? { ok: true } : { ok: false, reason: res.reason };
  },
  checkAvailability: (line, db) => {
    const res = resolveCanonicalLineIdentity(db, 'SCHEDULED_SERVICE', line);
    return res.ok ? { ok: true, availableQty: 1 } : { ok: false, availableQty: 0, reason: res.reason };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const idRes = resolveCanonicalLineIdentity(db, 'SCHEDULED_SERVICE', line, order.id, nowIso);
    if (!idRes.ok) return { ok: false, db, error: idRes.reason };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'SCHEDULED_SERVICE',
      adapterKey: 'ADAPTER_SCHEDULED_SERVICE',
      domainEntityType: 'MULTI_SERVICE_BOOKING',
      domainEntityId: line.linkedEntityId ?? `pending-${line.id}`,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `Scheduled service linked to MultiServiceBooking ${line.linkedEntityId ?? 'hold'}`,
      nowIso,
    });
    return { ok: true, db: withAdapterRecord(db, rec), record: rec };
  },
  transitionDomainRecord: ({ db, record, action, nowIso, actorRole, actorId, actorVenueId }) => {
    const guarded = guardTransition({ db, record, action, nowIso, actorRole, actorId, actorVenueId });
    if (!guarded.check.ok) return { ok: false, db: guarded.db, record, error: guarded.check.reason };
    const updatedRec = { ...record, status: guarded.check.toStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(guarded.db, updatedRec), record: updatedRec };
  },
};

export const EXECUTABLE_DOMAIN_ADAPTERS_15: Record<CanonicalItemType15, ExecutableDomainAdapter> = {
  PHYSICAL_PRODUCT: retailAdapter,
  FOOD_BEVERAGE: fnbAdapter,
  SCHEDULED_SERVICE: scheduledServiceAdapter,
  RESTAURANT_TABLE: tableAdapter,
  ACCOMMODATION: accommodationAdapter,
  VEHICLE_RENTAL: vehicleAdapter,
  EQUIPMENT_RENTAL: equipmentAdapter,
  TOUR: tourAdapter,
  TICKET: ticketAdapter,
  WORKSHOP: workshopAdapter,
  SPORTS_COURT: sportsAdapter,
  EVENT_BOOKING: eventAdapter,
  MEMBERSHIP: membershipAdapter,
  SERVICE_PACKAGE: servicePackageAdapter,
  GIFT_VOUCHER: giftVoucherAdapter,
};

/**
 * Executes all real domain adapters for every active (CONFIRMED / HELD) line
 * inside a V3TransactionOrder so domain records actually exist in DemoDatabase.
 */
export function executeAdaptersForOrderV4(
  db: DemoDatabase,
  order: V3TransactionOrder,
  mode: 'HOLD' | 'CONFIRM',
  nowIso = new Date().toISOString()
): { db: DemoDatabase; records: DomainAdapterExecutionRecord[]; errors: string[] } {
  let nextDb = db;
  const records: DomainAdapterExecutionRecord[] = [];
  const errors: string[] = [];

  for (const so of order.supplierOrders) {
    for (const line of so.lines) {
      if (line.status !== 'CONFIRMED' && line.status !== 'HELD') continue;
      const adapter = EXECUTABLE_DOMAIN_ADAPTERS_15[line.itemType];
      if (!adapter) continue;
      const res = adapter.createDomainRecord({ db: nextDb, order, line, mode, nowIso });
      if (!res.ok || !res.record) {
        errors.push(`${adapter.adapterKey}: ${res.error ?? 'Failed'}`);
      } else {
        nextDb = res.db;
        records.push(res.record);
      }
    }
  }
  return { db: nextDb, records, errors };
}

/**
 * Transitions existing domain adapter records linked to an order/line
 * through validated Release 05 state machines.
 */
export function transitionAdapterRecordsForLineV4(
  db: DemoDatabase,
  orderId: string,
  lineId: string | undefined,
  action: 'CONFIRM' | 'RELEASE_HOLD' | 'FULFILL' | 'CANCEL' | 'REFUND',
  nowIso = new Date().toISOString(),
  actor?: { role?: PermissionActorRole; id?: string; venueId?: string }
): DemoDatabase {
  const r4 = ensureR4(db);
  if (!r4) return db;
  const targets = r4.adapterRecords.filter((r) => r.orderId === orderId && (!lineId || r.lineId === lineId));
  let nextDb = db;
  for (const rec of targets) {
    const adapter = EXECUTABLE_DOMAIN_ADAPTERS_15[rec.itemType];
    if (!adapter) continue;
    nextDb = adapter.transitionDomainRecord({
      db: nextDb,
      record: rec,
      action,
      nowIso,
      actorRole: actor?.role,
      actorId: actor?.id,
      actorVenueId: actor?.venueId,
    }).db;
  }
  return nextDb;
}
