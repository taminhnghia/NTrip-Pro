// ============================================================================
// NTRIP PRO — MEGA RELEASE 10 · SECTIONS 03, 04 & 05
// Atomic Booking Engine V2 & Shared Inventory Manager
//
// Core invariants:
// - Never trusts client-provided prices or totals (recomputes from catalog).
// - Enforces strict lifecycle state transitions with optimistic concurrency.
// - Prevents overselling under concurrent requests via capacity reservation.
// - Rejects reused idempotency keys when the request payload hash differs.
// - Supports ALL_OR_NOTHING and PARTIAL_CONFIRMATION multi-service policies.
// - Emits append-only ledger, audit, and outbox events (realMoneyMoved=false).
// ============================================================================

export type BookingLifecycleStatusV2 =
  | 'DRAFT'
  | 'QUOTED'
  | 'HELD'
  | 'CONFIRMED'
  | 'IN_SERVICE'
  | 'COMPLETED'
  | 'PARTIALLY_CANCELLED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'NO_SHOW'
  | 'FAILED';

export type ConfirmationPolicy = 'ALL_OR_NOTHING' | 'PARTIAL_CONFIRMATION';

export type MultiServiceCategoryV2 =
  | 'ACCOMMODATION'
  | 'TOUR'
  | 'TRANSPORTATION'
  | 'CAR_RENTAL'
  | 'MOTORBIKE_RENTAL'
  | 'RESTAURANT'
  | 'TABLE_RESERVATION'
  | 'COFFEE_SHOP'
  | 'SPA_WELLNESS'
  | 'WORKSHOP'
  | 'ENTERTAINMENT'
  | 'LOCAL_EXPERIENCE'
  | 'EVENT_TICKET'
  | 'RETAIL_PRODUCT';

export type SharedResourceKind =
  | 'ROOM'
  | 'TABLE'
  | 'VEHICLE'
  | 'TOUR_CAPACITY'
  | 'SPA_ROOM'
  | 'STAFF'
  | 'WORKSHOP_SEAT'
  | 'EVENT_TICKET'
  | 'EQUIPMENT'
  | 'TIME_SLOT';

export interface CatalogServiceItemV2 {
  serviceId: string;
  tenantId: string;
  partnerId: string;
  venueId: string;
  category: MultiServiceCategoryV2;
  resourceKind: SharedResourceKind;
  name: string;
  unitPriceMinor: number; // integer minor currency units
  currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  maxDiscountBps: number; // e.g., 2000 = max 20%
  active: boolean;
}

export interface InventoryBucketV2 {
  bucketId: string;
  tenantId: string;
  resourceId: string;
  resourceKind: SharedResourceKind;
  slotStart: string;
  slotEnd: string;
  totalCapacity: number;
  reservedCapacity: number;
}

export interface BookingItemV2 {
  itemId: string;
  serviceId: string;
  partnerId: string;
  venueId: string;
  bucketId: string;
  category: MultiServiceCategoryV2;
  quantity: number;
  serviceStartAt: string;
  serviceEndAt: string;
  unitPriceMinor: number;
  discountMinor: number;
  netTotalMinor: number;
  status: 'HELD' | 'CONFIRMED' | 'IN_SERVICE' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
}

export interface BookingTimelineEntry {
  at: string;
  actorId: string;
  actorRole: string;
  action: string;
  fromStatus: BookingLifecycleStatusV2 | null;
  toStatus: BookingLifecycleStatusV2;
  note: string;
}

export interface LedgerEntryV2 {
  id: string;
  tenantId: string;
  bookingId: string;
  idempotencyKey: string;
  accountCode: string;
  side: 'DEBIT' | 'CREDIT';
  amountMinor: number;
  currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  memo: string;
  realMoneyMoved: false;
  recordedAt: string;
}

export interface OutboxEventV2 {
  eventId: string;
  tenantId: string;
  eventType: string;
  correlationId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'DISPATCHED' | 'FAILED' | 'DEAD_LETTER';
  attempts: number;
  createdAt: string;
}

export interface BookingRecordV2 {
  bookingId: string;
  tenantId: string;
  customerId: string;
  currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  policy: ConfirmationPolicy;
  status: BookingLifecycleStatusV2;
  grossTotalMinor: number;
  discountTotalMinor: number;
  netTotalMinor: number;
  holdExpiresAt: string | null;
  revision: number;
  items: BookingItemV2[];
  timeline: BookingTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface BookingEngineError {
  ok: false;
  code:
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'CROSS_TENANT_DENIED'
    | 'INVALID_SERVICE'
    | 'PRICE_TAMPERED'
    | 'CAPACITY_EXHAUSTED'
    | 'HOLD_EXPIRED'
    | 'CONFLICT_REVISION'
    | 'INVALID_TRANSITION'
    | 'IDEMPOTENCY_PAYLOAD_MISMATCH'
    | 'NOT_FOUND';
  message: string;
}

const ALLOWED_TRANSITIONS: Record<BookingLifecycleStatusV2, readonly BookingLifecycleStatusV2[]> = {
  DRAFT: ['QUOTED', 'HELD', 'CANCELLED'],
  QUOTED: ['HELD', 'CANCELLED', 'EXPIRED'],
  HELD: ['CONFIRMED', 'CANCELLED', 'EXPIRED', 'FAILED'],
  CONFIRMED: ['IN_SERVICE', 'PARTIALLY_CANCELLED', 'CANCELLED', 'NO_SHOW'],
  IN_SERVICE: ['COMPLETED', 'PARTIALLY_CANCELLED'],
  PARTIALLY_CANCELLED: ['IN_SERVICE', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
  NO_SHOW: [],
  FAILED: [],
};

const STAFF_MUTATION_ROLES = new Set([
  'PLATFORM_ADMIN',
  'COMPANY_OWNER',
  'PROPERTY_MANAGER',
  'RECEPTIONIST',
  'PARTNER',
]);

/** Deterministic non-cryptographic canonical fingerprint for idempotency payload checks. */
export function computeCanonicalPayloadHash(payload: unknown): string {
  const canonical = JSON.stringify(payload, (_k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(v as Record<string, unknown>).sort()) {
        sorted[key] = (v as Record<string, unknown>)[key];
      }
      return sorted;
    }
    return v;
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `h2:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface TransactionalBookingStore {
  catalog: Map<string, CatalogServiceItemV2>;
  buckets: Map<string, InventoryBucketV2>;
  bookings: Map<string, BookingRecordV2>;
  ledger: LedgerEntryV2[];
  outbox: OutboxEventV2[];
  idempotency: Map<string, { requestHash: string; result: unknown }>;
}

export function createTransactionalBookingStore(seed?: {
  catalog?: CatalogServiceItemV2[];
  buckets?: InventoryBucketV2[];
}): TransactionalBookingStore {
  const catalog = new Map<string, CatalogServiceItemV2>();
  const buckets = new Map<string, InventoryBucketV2>();
  for (const s of seed?.catalog ?? []) catalog.set(s.serviceId, { ...s });
  for (const b of seed?.buckets ?? []) buckets.set(b.bucketId, { ...b });
  return {
    catalog,
    buckets,
    bookings: new Map(),
    ledger: [],
    outbox: [],
    idempotency: new Map(),
  };
}

export interface HoldBookingRequest {
  tenantId: string;
  actorId: string;
  actorRole: string;
  customerId: string;
  bookingId: string;
  policy: ConfirmationPolicy;
  idempotencyKey: string;
  holdMinutes?: number;
  nowIso?: string;
  requestedItems: Array<{
    itemId: string;
    serviceId: string;
    bucketId: string;
    quantity: number;
    requestedDiscountMinor?: number;
    clientSubmittedTotalMinor?: number;
    serviceStartAt: string;
    serviceEndAt: string;
  }>;
}

export function createBookingHoldV2(
  store: TransactionalBookingStore,
  req: HoldBookingRequest
): { ok: true; booking: BookingRecordV2; duplicate: boolean } | BookingEngineError {
  const nowMs = req.nowIso ? Date.parse(req.nowIso) : Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const requestHash = computeCanonicalPayloadHash({
    tenantId: req.tenantId,
    customerId: req.customerId,
    policy: req.policy,
    items: req.requestedItems.map((i) => ({
      serviceId: i.serviceId,
      bucketId: i.bucketId,
      quantity: i.quantity,
      discount: i.requestedDiscountMinor ?? 0,
    })),
  });

  const idemKey = `${req.tenantId}:HOLD:${req.idempotencyKey}`;
  const prior = store.idempotency.get(idemKey);
  if (prior) {
    if (prior.requestHash !== requestHash) {
      return {
        ok: false,
        code: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
        message: 'Idempotency key was already used with a different booking payload.',
      };
    }
    return { ok: true, booking: prior.result as BookingRecordV2, duplicate: true };
  }

  // Snapshot inventory reservations so ALL_OR_NOTHING rolls back cleanly
  const reservedDeltas: Array<{ bucket: InventoryBucketV2; delta: number }> = [];
  const items: BookingItemV2[] = [];

  for (const line of req.requestedItems) {
    const svc = store.catalog.get(line.serviceId);
    if (!svc || !svc.active) {
      if (req.policy === 'ALL_OR_NOTHING') {
        return { ok: false, code: 'INVALID_SERVICE', message: `Service ${line.serviceId} is unavailable.` };
      }
      continue;
    }
    if (svc.tenantId !== req.tenantId) {
      return { ok: false, code: 'CROSS_TENANT_DENIED', message: 'Cross-tenant service reference rejected.' };
    }

    const qty = Math.max(1, Math.floor(line.quantity));
    const expectedGross = svc.unitPriceMinor * qty;
    const maxAllowedDiscount = Math.floor((expectedGross * svc.maxDiscountBps) / 10_000);
    const appliedDiscount = Math.min(Math.max(0, Math.floor(line.requestedDiscountMinor ?? 0)), maxAllowedDiscount);
    const serverNetTotal = expectedGross - appliedDiscount;

    // Never trust client-provided financial totals
    if (
      line.clientSubmittedTotalMinor !== undefined &&
      line.clientSubmittedTotalMinor !== serverNetTotal
    ) {
      return {
        ok: false,
        code: 'PRICE_TAMPERED',
        message: `Client-submitted total (${line.clientSubmittedTotalMinor}) rejected; server quote is ${serverNetTotal}.`,
      };
    }

    const bucket = store.buckets.get(line.bucketId);
    if (!bucket || bucket.tenantId !== req.tenantId) {
      return { ok: false, code: 'CROSS_TENANT_DENIED', message: 'Inventory bucket missing or outside tenant scope.' };
    }
    const available = bucket.totalCapacity - bucket.reservedCapacity;
    if (available < qty) {
      if (req.policy === 'ALL_OR_NOTHING') {
        // Atomic rollback of any prior deltas
        for (const d of reservedDeltas) d.bucket.reservedCapacity -= d.delta;
        return {
          ok: false,
          code: 'CAPACITY_EXHAUSTED',
          message: `Insufficient capacity for ${svc.name}: requested ${qty}, available ${available}.`,
        };
      }
      items.push({
        itemId: line.itemId,
        serviceId: svc.serviceId,
        partnerId: svc.partnerId,
        venueId: svc.venueId,
        bucketId: bucket.bucketId,
        category: svc.category,
        quantity: qty,
        serviceStartAt: line.serviceStartAt,
        serviceEndAt: line.serviceEndAt,
        unitPriceMinor: svc.unitPriceMinor,
        discountMinor: appliedDiscount,
        netTotalMinor: 0,
        status: 'FAILED',
      });
      continue;
    }

    bucket.reservedCapacity += qty;
    reservedDeltas.push({ bucket, delta: qty });
    items.push({
      itemId: line.itemId,
      serviceId: svc.serviceId,
      partnerId: svc.partnerId,
      venueId: svc.venueId,
      bucketId: bucket.bucketId,
      category: svc.category,
      quantity: qty,
      serviceStartAt: line.serviceStartAt,
      serviceEndAt: line.serviceEndAt,
      unitPriceMinor: svc.unitPriceMinor,
      discountMinor: appliedDiscount,
      netTotalMinor: serverNetTotal,
      status: 'HELD',
    });
  }

  const activeItems = items.filter((i) => i.status === 'HELD');
  if (activeItems.length === 0) {
    return { ok: false, code: 'CAPACITY_EXHAUSTED', message: 'No requested service lines could be reserved.' };
  }

  const grossTotalMinor = activeItems.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
  const discountTotalMinor = activeItems.reduce((s, i) => s + i.discountMinor, 0);
  const netTotalMinor = grossTotalMinor - discountTotalMinor;
  const currency = store.catalog.get(activeItems[0].serviceId)?.currency ?? 'VND';
  const holdMinutes = Math.max(1, Math.min(req.holdMinutes ?? 15, 1440));

  const booking: BookingRecordV2 = {
    bookingId: req.bookingId,
    tenantId: req.tenantId,
    customerId: req.customerId,
    currency,
    policy: req.policy,
    status: 'HELD',
    grossTotalMinor,
    discountTotalMinor,
    netTotalMinor,
    holdExpiresAt: new Date(nowMs + holdMinutes * 60_000).toISOString(),
    revision: 1,
    items,
    timeline: [
      {
        at: nowIso,
        actorId: req.actorId,
        actorRole: req.actorRole,
        action: 'HOLD_CREATED',
        fromStatus: 'DRAFT',
        toStatus: 'HELD',
        note: `Held ${activeItems.length}/${items.length} line(s) under ${req.policy}.`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.bookings.set(booking.bookingId, booking);
  store.idempotency.set(idemKey, { requestHash, result: booking });
  return { ok: true, booking, duplicate: false };
}

export function transitionBookingV2(
  store: TransactionalBookingStore,
  params: {
    tenantId: string;
    actorId: string;
    actorRole: string;
    bookingId: string;
    targetStatus: BookingLifecycleStatusV2;
    expectedRevision: number;
    idempotencyKey: string;
    reason?: string;
    nowIso?: string;
  }
): { ok: true; booking: BookingRecordV2; duplicate: boolean } | BookingEngineError {
  if (!STAFF_MUTATION_ROLES.has(params.actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: `Role "${params.actorRole}" is not authorized to transition booking state.`,
    };
  }

  const booking = store.bookings.get(params.bookingId);
  if (!booking) {
    return { ok: false, code: 'NOT_FOUND', message: 'Booking not found.' };
  }
  if (booking.tenantId !== params.tenantId) {
    return { ok: false, code: 'CROSS_TENANT_DENIED', message: 'Cross-tenant booking mutation rejected.' };
  }

  const requestHash = computeCanonicalPayloadHash({
    bookingId: params.bookingId,
    targetStatus: params.targetStatus,
    expectedRevision: params.expectedRevision,
  });
  const idemKey = `${params.tenantId}:TX:${params.idempotencyKey}`;
  const prior = store.idempotency.get(idemKey);
  if (prior) {
    if (prior.requestHash !== requestHash) {
      return {
        ok: false,
        code: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
        message: 'Idempotency key reused with a modified transition payload.',
      };
    }
    return { ok: true, booking: prior.result as BookingRecordV2, duplicate: true };
  }

  if (booking.revision !== params.expectedRevision) {
    return {
      ok: false,
      code: 'CONFLICT_REVISION',
      message: `Expected revision ${params.expectedRevision}, current revision is ${booking.revision}.`,
    };
  }

  const allowed = ALLOWED_TRANSITIONS[booking.status];
  if (!allowed.includes(params.targetStatus)) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: `Transition ${booking.status} -> ${params.targetStatus} is disallowed.`,
    };
  }

  const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (
    booking.status === 'HELD' &&
    params.targetStatus === 'CONFIRMED' &&
    booking.holdExpiresAt &&
    Date.parse(booking.holdExpiresAt) < nowMs
  ) {
    // Auto-expire and release inventory safely
    for (const item of booking.items) {
      if (item.status === 'HELD') {
        const bucket = store.buckets.get(item.bucketId);
        if (bucket) bucket.reservedCapacity = Math.max(0, bucket.reservedCapacity - item.quantity);
        item.status = 'CANCELLED';
      }
    }
    booking.status = 'EXPIRED';
    booking.revision += 1;
    booking.updatedAt = nowIso;
    return { ok: false, code: 'HOLD_EXPIRED', message: 'Booking hold expired before confirmation.' };
  }

  const prevStatus = booking.status;
  booking.status = params.targetStatus;
  booking.revision += 1;
  booking.updatedAt = nowIso;

  if (params.targetStatus === 'CONFIRMED') {
    for (const item of booking.items) {
      if (item.status === 'HELD') item.status = 'CONFIRMED';
    }
    store.ledger.push({
      id: `ldg-${booking.bookingId}-rev-${booking.revision}`,
      tenantId: booking.tenantId,
      bookingId: booking.bookingId,
      idempotencyKey: `ledger:${booking.bookingId}:confirm:${params.idempotencyKey}`,
      accountCode: 'DEFERRED_REVENUE_DEMO',
      side: 'CREDIT',
      amountMinor: booking.netTotalMinor,
      currency: booking.currency,
      memo: `Simulated booking confirmation (${booking.bookingId})`,
      realMoneyMoved: false,
      recordedAt: nowIso,
    });
  } else if (params.targetStatus === 'CANCELLED' || params.targetStatus === 'EXPIRED' || params.targetStatus === 'FAILED') {
    for (const item of booking.items) {
      if (item.status === 'HELD' || item.status === 'CONFIRMED') {
        const bucket = store.buckets.get(item.bucketId);
        if (bucket) bucket.reservedCapacity = Math.max(0, bucket.reservedCapacity - item.quantity);
        item.status = 'CANCELLED';
      }
    }
    if (prevStatus === 'CONFIRMED') {
      // Compensating ledger entry instead of mutating prior entry
      store.ledger.push({
        id: `ldg-${booking.bookingId}-rev-${booking.revision}`,
        tenantId: booking.tenantId,
        bookingId: booking.bookingId,
        idempotencyKey: `ledger:${booking.bookingId}:reverse:${params.idempotencyKey}`,
        accountCode: 'DEFERRED_REVENUE_DEMO',
        side: 'DEBIT',
        amountMinor: booking.netTotalMinor,
        currency: booking.currency,
        memo: `Compensating reversal (${params.targetStatus})`,
        realMoneyMoved: false,
        recordedAt: nowIso,
      });
    }
  } else if (params.targetStatus === 'COMPLETED') {
    for (const item of booking.items) {
      if (item.status === 'IN_SERVICE' || item.status === 'CONFIRMED') item.status = 'COMPLETED';
    }
  } else if (params.targetStatus === 'IN_SERVICE') {
    for (const item of booking.items) {
      if (item.status === 'CONFIRMED') item.status = 'IN_SERVICE';
    }
  }

  booking.timeline.push({
    at: nowIso,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: `STATUS_${params.targetStatus}`,
    fromStatus: prevStatus,
    toStatus: params.targetStatus,
    note: params.reason ?? '',
  });

  store.outbox.push({
    eventId: `out-${booking.bookingId}-${booking.revision}`,
    tenantId: booking.tenantId,
    eventType:
      params.targetStatus === 'CONFIRMED'
        ? 'booking.confirmed'
        : params.targetStatus === 'CANCELLED' || params.targetStatus === 'EXPIRED'
          ? 'booking.cancelled'
          : 'fulfillment.updated',
    correlationId: params.idempotencyKey,
    idempotencyKey: `outbox:${booking.bookingId}:${params.idempotencyKey}`,
    payload: { bookingId: booking.bookingId, status: params.targetStatus, revision: booking.revision },
    status: 'PENDING',
    attempts: 0,
    createdAt: nowIso,
  });

  store.idempotency.set(idemKey, { requestHash, result: booking });
  return { ok: true, booking, duplicate: false };
}

export function rescheduleBookingItemV2(
  store: TransactionalBookingStore,
  params: {
    tenantId: string;
    actorId: string;
    actorRole: string;
    bookingId: string;
    itemId: string;
    newBucketId: string;
    newStartAt: string;
    newEndAt: string;
    expectedRevision: number;
  }
): { ok: true; booking: BookingRecordV2 } | BookingEngineError {
  if (!STAFF_MUTATION_ROLES.has(params.actorRole)) {
    return { ok: false, code: 'FORBIDDEN', message: 'Unauthorized to reschedule booking item.' };
  }
  const booking = store.bookings.get(params.bookingId);
  if (!booking) return { ok: false, code: 'NOT_FOUND', message: 'Booking not found.' };
  if (booking.tenantId !== params.tenantId) return { ok: false, code: 'CROSS_TENANT_DENIED', message: 'Cross-tenant denied.' };
  if (booking.revision !== params.expectedRevision) {
    return { ok: false, code: 'CONFLICT_REVISION', message: 'Revision conflict.' };
  }
  const item = booking.items.find((i) => i.itemId === params.itemId);
  if (!item || (item.status !== 'HELD' && item.status !== 'CONFIRMED')) {
    return { ok: false, code: 'INVALID_TRANSITION', message: 'Item cannot be rescheduled in current state.' };
  }
  const oldBucket = store.buckets.get(item.bucketId);
  const newBucket = store.buckets.get(params.newBucketId);
  if (!newBucket || newBucket.tenantId !== params.tenantId) {
    return { ok: false, code: 'CROSS_TENANT_DENIED', message: 'Target bucket missing or outside tenant.' };
  }
  if (newBucket.totalCapacity - newBucket.reservedCapacity < item.quantity) {
    return { ok: false, code: 'CAPACITY_EXHAUSTED', message: 'Target reschedule slot has insufficient capacity.' };
  }
  if (oldBucket) oldBucket.reservedCapacity = Math.max(0, oldBucket.reservedCapacity - item.quantity);
  newBucket.reservedCapacity += item.quantity;
  item.bucketId = newBucket.bucketId;
  item.serviceStartAt = params.newStartAt;
  item.serviceEndAt = params.newEndAt;
  booking.revision += 1;
  booking.updatedAt = new Date().toISOString();
  booking.timeline.push({
    at: booking.updatedAt,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: 'ITEM_RESCHEDULED',
    fromStatus: booking.status,
    toStatus: booking.status,
    note: `Item ${item.itemId} moved to ${params.newStartAt}–${params.newEndAt}`,
  });
  return { ok: true, booking };
}

export function sweepExpiredHoldsV2(
  store: TransactionalBookingStore,
  tenantId: string,
  nowIso?: string
): { releasedBookings: number; releasedUnits: number } {
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  let releasedBookings = 0;
  let releasedUnits = 0;

  for (const booking of store.bookings.values()) {
    if (booking.tenantId !== tenantId || booking.status !== 'HELD') continue;
    if (!booking.holdExpiresAt || Date.parse(booking.holdExpiresAt) >= nowMs) continue;

    for (const item of booking.items) {
      if (item.status === 'HELD') {
        const bucket = store.buckets.get(item.bucketId);
        if (bucket) {
          bucket.reservedCapacity = Math.max(0, bucket.reservedCapacity - item.quantity);
          releasedUnits += item.quantity;
        }
        item.status = 'CANCELLED';
      }
    }
    booking.status = 'EXPIRED';
    booking.revision += 1;
    booking.updatedAt = new Date(nowMs).toISOString();
    booking.timeline.push({
      at: booking.updatedAt,
      actorId: 'SYSTEM_SWEEP',
      actorRole: 'PLATFORM_ADMIN',
      action: 'HOLD_EXPIRED',
      fromStatus: 'HELD',
      toStatus: 'EXPIRED',
      note: 'Hold expired and inventory released automatically.',
    });
    releasedBookings += 1;
  }

  return { releasedBookings, releasedUnits };
}

export function computeCapacityAlerts(
  store: TransactionalBookingStore,
  tenantId: string,
  thresholdPct = 85
): Array<{ bucketId: string; resourceId: string; resourceKind: SharedResourceKind; utilizationPct: number; remaining: number }> {
  const alerts: Array<{ bucketId: string; resourceId: string; resourceKind: SharedResourceKind; utilizationPct: number; remaining: number }> = [];
  for (const b of store.buckets.values()) {
    if (b.tenantId !== tenantId || b.totalCapacity <= 0) continue;
    const utilizationPct = Math.round((b.reservedCapacity / b.totalCapacity) * 100);
    if (utilizationPct >= thresholdPct) {
      alerts.push({
        bucketId: b.bucketId,
        resourceId: b.resourceId,
        resourceKind: b.resourceKind,
        utilizationPct,
        remaining: Math.max(0, b.totalCapacity - b.reservedCapacity),
      });
    }
  }
  return alerts;
}
