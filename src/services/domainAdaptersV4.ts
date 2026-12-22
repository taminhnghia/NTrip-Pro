import type { DemoDatabase, Reservation } from '../types/domain';
import type { CanonicalItemType15, V3TransactionLineItem, V3TransactionOrder } from '../types/release03';
import type {
  DomainAdapterExecutionRecord,
  DomainAdapterOperation,
  EquipmentContractRecord,
  EventHallReservation,
  GiftVoucherIssued,
  MembershipEntitlement,
  RetailOrderRecord,
  SportsCourtReservation,
  TableReservationRecordV4,
} from '../types/release04';
import { createStableId } from '../utils/timezone';
import { buildDefaultRelease04Slice } from '../data/seeds/release04Seed';

export interface ExecutableDomainAdapter {
  itemType: CanonicalItemType15;
  adapterKey: string;
  domainEntityType: DomainAdapterExecutionRecord['domainEntityType'];
  supportedOperations: DomainAdapterOperation[];
  validateCatalog: (line: { refId: string; venueId: string; quantity: number }, db: DemoDatabase) => { ok: boolean; reason?: string };
  checkAvailability: (line: { refId: string; venueId: string; quantity: number; scheduledStartAt?: string }, db: DemoDatabase) => { ok: boolean; availableQty?: number; reason?: string };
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
  }) => { ok: boolean; db: DemoDatabase; record: DomainAdapterExecutionRecord };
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

function updateGenericStatus(
  current: DomainAdapterExecutionRecord['status'],
  action: 'CONFIRM' | 'RELEASE_HOLD' | 'FULFILL' | 'CANCEL' | 'REFUND'
): DomainAdapterExecutionRecord['status'] {
  if (action === 'CONFIRM') return 'CONFIRMED';
  if (action === 'RELEASE_HOLD') return 'RELEASED';
  if (action === 'FULFILL') return 'FULFILLED';
  if (action === 'CANCEL') return 'CANCELLED';
  if (action === 'REFUND') return 'REFUNDED';
  return current;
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

// ============================================================================
// 1. ACCOMMODATION -> real DEMO PMS Reservation in db.reservations
// ============================================================================
const accommodationAdapter: ExecutableDomainAdapter = {
  itemType: 'ACCOMMODATION',
  adapterKey: 'ADAPTER_PMS_ACCOMMODATION',
  domainEntityType: 'PMS_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const ok = db.roomTypes.length > 0 && db.properties.length > 0 && line.quantity > 0;
    return ok ? { ok: true } : { ok: false, reason: 'No active PMS property or room type found.' };
  },
  checkAvailability: (line, db) => {
    const cleanVacant = db.physicalRooms.filter((r) => r.active && r.occupancyStatus === 'VACANT').length;
    return cleanVacant >= line.quantity
      ? { ok: true, availableQty: cleanVacant }
      : { ok: false, availableQty: cleanVacant, reason: `Only ${cleanVacant} vacant room(s) available.` };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const prop = db.properties[0];
    const rt = db.roomTypes.find((r) => r.propertyId === prop?.id) ?? db.roomTypes[0];
    if (!prop || !rt) return { ok: false, db, error: 'Missing PMS property/room type.' };
    const startDay = (line.scheduledStartAt ?? nowIso).slice(0, 10);
    const endMs = Date.parse(line.scheduledEndAt ?? new Date(Date.parse(startDay) + 86400000).toISOString());
    const endDay = new Date(endMs).toISOString().slice(0, 10);
    const nights = Math.max(1, Math.round((Date.parse(endDay) - Date.parse(startDay)) / 86400000));
    const resId = createStableId('res-v4');
    const reservation: Reservation = {
      id: resId,
      reservationNumber: `PMS-${order.orderNumber.slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
      externalRef: order.id,
      organizationId: prop.organizationId,
      companyId: prop.companyId,
      propertyId: prop.id,
      roomTypeId: rt.id,
      source: 'NTRIP_PRO_MARKETPLACE',
      guestId: createStableId('gst'),
      guestName: order.customerName,
      guestEmail: order.customerEmail ?? 'guest@demo.ntrip.local',
      guestPhone: order.customerPhone,
      guestNationality: 'VN',
      arrivalDate: startDay,
      departureDate: endDay,
      adults: Math.max(1, line.quantity),
      children: 0,
      nights,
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
      guestRequests: `Created via Transaction Engine V4 (${order.orderNumber})`,
      internalNotes: 'DEMO PMS reservation synced from executable accommodation adapter.',
      serviceLines: [],
      payments: [],
      timeline: [{ id: createStableId('ev'), timestamp: nowIso, actorName: order.customerName, type: 'CREATED', description: `PMS reservation created from V4 order ${order.orderNumber}.` }],
      createdBy: order.customerName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const rec = makeExecRecord({
      orderId: order.id,
      lineId: line.id,
      itemType: 'ACCOMMODATION',
      adapterKey: 'ADAPTER_PMS_ACCOMMODATION',
      domainEntityType: 'PMS_RESERVATION',
      domainEntityId: resId,
      venueId: line.venueId,
      status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
      summary: `PMS ${reservation.reservationNumber} (${startDay} → ${endDay}, ${nights}n)`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord({ ...db, reservations: [reservation, ...db.reservations] }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const nextResStatus: Reservation['status'] | undefined =
      action === 'CONFIRM'
        ? 'CONFIRMED'
        : action === 'FULFILL'
          ? 'COMPLETED'
          : action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'REFUND'
            ? 'CANCELLED'
            : undefined;
    const nextReservations = nextResStatus
      ? db.reservations.map((r) =>
          r.id === record.domainEntityId ? { ...r, status: nextResStatus, updatedAt: nowIso } : r
        )
      : db.reservations;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord({ ...db, reservations: nextReservations }, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 2. VEHICLE_RENTAL -> real DEMO rental contract in db.v14.rentals + vehicle hold
// ============================================================================
const vehicleAdapter: ExecutableDomainAdapter = {
  itemType: 'VEHICLE_RENTAL',
  adapterKey: 'ADAPTER_MOBILITY_VEHICLE',
  domainEntityType: 'VEHICLE_RENTAL_CONTRACT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const count = db.v14?.fleetVehicles.filter((v) => v.active).length ?? 0;
    return count > 0 && line.quantity > 0
      ? { ok: true }
      : { ok: false, reason: 'No active fleet vehicles available in DEMO fleet.' };
  },
  checkAvailability: (line, db) => {
    const avail = db.v14?.fleetVehicles.filter((v) => v.active && v.operationalStatus === 'AVAILABLE').length ?? 0;
    return avail >= 1
      ? { ok: true, availableQty: avail }
      : { ok: false, availableQty: 0, reason: 'No AVAILABLE vehicle in fleet right now.' };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    if (!db.v14) return { ok: false, db, error: 'Fleet module v14 not initialized.' };
    const vehicle = db.v14.fleetVehicles.find((v) => v.id === line.refId && v.operationalStatus === 'AVAILABLE')
      ?? db.v14.fleetVehicles.find((v) => v.active && v.operationalStatus === 'AVAILABLE');
    if (!vehicle) return { ok: false, db, error: 'No available vehicle to reserve.' };
    const rentalId = createStableId('rnt-v4');
    const pickupAt = line.scheduledStartAt ?? nowIso;
    const returnAt = line.scheduledEndAt ?? new Date(Date.parse(pickupAt) + 24 * 3600 * 1000).toISOString();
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
      operatingModel: 'DIRECT_OWNED',
      source: 'MARKETPLACE',
      pricingMode: 'DAILY',
      pickupAt,
      returnAt,
      pickupLocation: db.properties[0]?.name ?? 'Main Reception',
      returnLocation: db.properties[0]?.name ?? 'Main Reception',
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
      status: mode === 'HOLD' ? 'PENDING' : 'CONFIRMED',
      independentAfterCheckout: true,
      notes: `V4 contract linked to ${order.orderNumber}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextVehicles = db.v14.fleetVehicles.map((v) =>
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
      summary: `Rental ${rentalContract.rentalNumber} reserved ${vehicle.brand} ${vehicle.model}`,
      nowIso,
    });
    return {
      ok: true,
      db: withAdapterRecord(
        {
          ...db,
          v14: {
            ...db.v14,
            fleetVehicles: nextVehicles,
            rentals: [rentalContract as never, ...db.v14.rentals],
          },
        },
        rec
      ),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    let nextDb = db;
    if (db.v14) {
      const releaseVeh = action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'FULFILL' || action === 'REFUND';
      const nextVehicles = record.secondaryEntityId && releaseVeh
        ? db.v14.fleetVehicles.map((v) =>
            v.id === record.secondaryEntityId ? { ...v, operationalStatus: 'AVAILABLE' as const } : v
          )
        : action === 'CONFIRM' && record.secondaryEntityId
          ? db.v14.fleetVehicles.map((v) =>
              v.id === record.secondaryEntityId ? { ...v, operationalStatus: 'RESERVED' as const } : v
            )
          : db.v14.fleetVehicles;
      const rentalSt = action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'REFUND' ? 'CANCELLED' : action === 'FULFILL' ? 'COMPLETED' : 'CONFIRMED';
      const nextRentals = db.v14.rentals.map((r) =>
        r.id === record.domainEntityId ? { ...r, status: rentalSt as never, updatedAt: nowIso } : r
      );
      nextDb = { ...db, v14: { ...db.v14, fleetVehicles: nextVehicles, rentals: nextRentals } };
    }
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 3. FOOD_BEVERAGE -> real POS order + Kitchen ticket in db.mega.posOrders
// ============================================================================
const fnbAdapter: ExecutableDomainAdapter = {
  itemType: 'FOOD_BEVERAGE',
  adapterKey: 'ADAPTER_FNB_ORDER',
  domainEntityType: 'POS_KITCHEN_ORDER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Quantity must be positive.' }),
  checkAvailability: () => ({ ok: true, availableQty: 99 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const posOrderId = createStableId('pos-v4');
    const ticketId = createStableId('kds-v4');
    const posOrder = {
      id: posOrderId,
      orderNumber: `POS-${order.orderNumber.slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      propertyId: db.properties[0]?.id ?? 'prop-dalat-01',
      companyId: db.companies[0]?.id ?? 'comp-01',
      outletId: db.mega?.outlets[0]?.id ?? 'out-1',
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
      status: mode === 'HOLD' ? 'DRAFT' : 'SENT_TO_KITCHEN',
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const nextMega = db.mega
      ? {
          ...db.mega,
          posOrders: db.mega.posOrders.map((o) =>
            o.id === record.domainEntityId
              ? {
                  ...o,
                  status: (action === 'FULFILL' ? 'PAID' : action === 'CANCEL' || action === 'REFUND' ? 'CANCELLED' : 'OPEN') as 'PAID' | 'CANCELLED' | 'OPEN',
                  updatedAt: nowIso,
                }
              : o
          ),
        }
      : db.mega;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord({ ...db, mega: nextMega }, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 4. WORKSHOP -> real capacity seat decrement in marketplace.v13.workshopSessions
// ============================================================================
const workshopAdapter: ExecutableDomainAdapter = {
  itemType: 'WORKSHOP',
  adapterKey: 'ADAPTER_WORKSHOP_SESSION',
  domainEntityType: 'WORKSHOP_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const sessions = db.marketplace?.v13?.workshopSessions ?? [];
    return sessions.length > 0 && line.quantity > 0 ? { ok: true } : { ok: false, reason: 'No workshop sessions found.' };
  },
  checkAvailability: (line, db) => {
    const sessions = db.marketplace?.v13?.workshopSessions ?? [];
    const target = sessions.find((s) => s.id === line.refId) ?? sessions.find((s) => s.bookedCount + line.quantity <= s.capacity);
    if (!target) return { ok: false, availableQty: 0, reason: 'No workshop session has enough remaining seats.' };
    const rem = Math.max(0, target.capacity - target.bookedCount);
    return rem >= line.quantity
      ? { ok: true, availableQty: rem }
      : { ok: false, availableQty: rem, reason: `Only ${rem} seat(s) left in workshop.` };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const v13 = db.marketplace?.v13;
    if (!v13) return { ok: false, db, error: 'Workshop catalog v13 not initialized.' };
    const session = v13.workshopSessions.find((s) => s.id === line.refId && s.bookedCount + line.quantity <= s.capacity)
      ?? v13.workshopSessions.find((s) => s.bookedCount + line.quantity <= s.capacity);
    if (!session) return { ok: false, db, error: 'Workshop capacity exceeded.' };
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
        {
          ...db,
          marketplace: { ...db.marketplace!, v13: { ...v13, workshopSessions: nextSessions } },
        },
        rec
      ),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    let nextDb = db;
    const v13 = db.marketplace?.v13;
    if (v13 && (action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'REFUND')) {
      const nextSessions = v13.workshopSessions.map((s) =>
        s.id === record.domainEntityId ? { ...s, bookedCount: Math.max(0, s.bookedCount - 1) } : s
      );
      nextDb = { ...db, marketplace: { ...db.marketplace!, v13: { ...v13, workshopSessions: nextSessions } } };
    }
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 5. TOUR -> real departure seat decrement in db.mega.departures
// ============================================================================
const tourAdapter: ExecutableDomainAdapter = {
  itemType: 'TOUR',
  adapterKey: 'ADAPTER_TOUR_DEPARTURE',
  domainEntityType: 'TOUR_SEAT_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) =>
    (db.mega?.departures.length ?? 0) > 0 && line.quantity > 0 ? { ok: true } : { ok: false, reason: 'No active tour departures.' },
  checkAvailability: (line, db) => {
    const dep = db.mega?.departures.find((d) => d.id === line.refId)
      ?? db.mega?.departures.find((d) => d.confirmedParticipants + line.quantity <= d.capacity);
    if (!dep) return { ok: false, availableQty: 0, reason: 'Tour departure full.' };
    return { ok: true, availableQty: Math.max(0, dep.capacity - dep.confirmedParticipants) };
  },
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    if (!db.mega) return { ok: false, db, error: 'Mega module not initialized.' };
    const dep = db.mega.departures.find((d) => d.id === line.refId && d.confirmedParticipants + line.quantity <= d.capacity)
      ?? db.mega.departures.find((d) => d.confirmedParticipants + line.quantity <= d.capacity);
    if (!dep) return { ok: false, db, error: 'Tour departure capacity exceeded.' };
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
    return { ok: true, db: withAdapterRecord({ ...db, mega: { ...db.mega, departures: nextDeps } }, rec), record: rec };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const nextDb =
      db.mega && (action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'REFUND')
        ? {
            ...db,
            mega: {
              ...db.mega,
              departures: db.mega.departures.map((d) =>
                d.id === record.domainEntityId ? { ...d, confirmedParticipants: Math.max(0, d.confirmedParticipants - 1) } : d
              ),
            },
          }
        : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 6. TICKET -> real DEMO attraction ticket in db.mega.issuedTickets
// ============================================================================
const ticketAdapter: ExecutableDomainAdapter = {
  itemType: 'TICKET',
  adapterKey: 'ADAPTER_ATTRACTION_TICKET',
  domainEntityType: 'ATTRACTION_TICKET',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid ticket quantity.' }),
  checkAvailability: () => ({ ok: true, availableQty: 200 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    if (!db.mega) return { ok: false, db, error: 'Mega module not initialized.' };
    const tktId = createStableId('tkt-v4');
    const ticket = {
      id: tktId,
      ticketNumber: `DEMO-TKT-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
      productId: line.refId,
      productName: line.title,
      guestName: order.customerName,
      visitDate: (line.scheduledStartAt ?? nowIso).slice(0, 10),
      qrCodeToken: `DEMO_QR_${tktId}`,
      status: mode === 'HOLD' ? 'ISSUED' : 'ISSUED',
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const nextMega = db.mega
      ? {
          ...db.mega,
          issuedTickets: db.mega.issuedTickets.map((t) =>
            t.id === record.domainEntityId
              ? { ...t, status: (action === 'FULFILL' ? 'REDEEMED' : action === 'CANCEL' || action === 'REFUND' ? 'CANCELLED' : 'ISSUED') as never }
              : t
          ),
        }
      : db.mega;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord({ ...db, mega: nextMega }, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 7. MEMBERSHIP -> real entitlement in release04.memberships
// ============================================================================
const membershipAdapter: ExecutableDomainAdapter = {
  itemType: 'MEMBERSHIP',
  adapterKey: 'ADAPTER_MEMBERSHIP_PLAN',
  domainEntityType: 'MEMBERSHIP_ENTITLEMENT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid membership quantity.' }),
  checkAvailability: () => ({ ok: true, availableQty: 999 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('mem-v4');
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              memberships: ensureR4(db)!.memberships.map((m) =>
                m.id === record.domainEntityId
                  ? { ...m, status: action === 'CANCEL' || action === 'REFUND' ? ('CANCELLED' as const) : ('ACTIVE' as const) }
                  : m
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 8. GIFT_VOUCHER -> unique voucher issued in release04.giftVouchers
// ============================================================================
const giftVoucherAdapter: ExecutableDomainAdapter = {
  itemType: 'GIFT_VOUCHER',
  adapterKey: 'ADAPTER_GIFT_VOUCHER',
  domainEntityType: 'GIFT_VOUCHER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid voucher quantity.' }),
  checkAvailability: () => ({ ok: true, availableQty: 999 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('gv-v4');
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              giftVouchers: ensureR4(db)!.giftVouchers.map((g) =>
                g.id === record.domainEntityId
                  ? {
                      ...g,
                      status:
                        action === 'FULFILL'
                          ? ('REDEEMED' as const)
                          : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD'
                            ? ('VOIDED' as const)
                            : ('ACTIVE' as const),
                      remainingValueVnd: action === 'FULFILL' || action === 'CANCEL' || action === 'REFUND' ? 0 : g.remainingValueVnd,
                    }
                  : g
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 9. SERVICE_PACKAGE -> real wallet in multiService.packageWallets
// ============================================================================
const servicePackageAdapter: ExecutableDomainAdapter = {
  itemType: 'SERVICE_PACKAGE',
  adapterKey: 'ADAPTER_SERVICE_PACKAGE',
  domainEntityType: 'SERVICE_PACKAGE_WALLET',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const ok = Boolean(db.multiService?.packages.some((p) => p.id === line.refId && p.active));
    return ok ? { ok: true } : { ok: false, reason: 'Package not found or inactive.' };
  },
  checkAvailability: () => ({ ok: true, availableQty: 999 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    const pkg = ms?.packages.find((p) => p.id === line.refId);
    if (!ms || !pkg) return { ok: false, db, error: 'Package not found.' };
    const walletId = createStableId('wal-v4');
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            packageWallets: ms.packageWallets.map((w) =>
              w.id === record.domainEntityId
                ? {
                    ...w,
                    status: action === 'CANCEL' || action === 'REFUND' ? ('EXHAUSTED' as const) : ('ACTIVE' as const),
                    remainingSessions: action === 'CANCEL' || action === 'REFUND' ? 0 : w.remainingSessions,
                  }
                : w
            ),
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 10. RESTAURANT_TABLE -> release04.tableReservations
// ============================================================================
const tableAdapter: ExecutableDomainAdapter = {
  itemType: 'RESTAURANT_TABLE',
  adapterKey: 'ADAPTER_TABLE_RESERVATION',
  domainEntityType: 'TABLE_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Party size must be positive.' }),
  checkAvailability: () => ({ ok: true, availableQty: 20 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('tbl-v4');
    const recordObj: TableReservationRecordV4 = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      guestName: order.customerName,
      partySize: Math.max(1, Number(line.metadata?.partySize ?? line.quantity)),
      diningMode: (line.metadata?.diningMode as TableReservationRecordV4['diningMode']) ?? 'PRE_ORDER',
      scheduledAt: line.scheduledStartAt ?? nowIso,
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
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, tableReservations: [recordObj, ...r4.tableReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextTblStatus: TableReservationRecordV4['status'] =
      action === 'FULFILL' ? 'COMPLETED' : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED';
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              tableReservations: ensureR4(db)!.tableReservations.map((t) =>
                t.id === record.domainEntityId ? { ...t, status: nextTblStatus } : t
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 11. EQUIPMENT_RENTAL -> release04.equipmentContracts
// ============================================================================
const equipmentAdapter: ExecutableDomainAdapter = {
  itemType: 'EQUIPMENT_RENTAL',
  adapterKey: 'ADAPTER_EQUIPMENT_RENTAL',
  domainEntityType: 'EQUIPMENT_RENTAL_CONTRACT',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid equipment quantity.' }),
  checkAvailability: () => ({ ok: true, availableQty: 15 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('eqc-v4');
    const c: EquipmentContractRecord = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      equipmentName: line.title,
      renterName: order.customerName,
      quantity: line.quantity,
      startAt: line.scheduledStartAt ?? nowIso,
      endAt: line.scheduledEndAt ?? new Date(Date.now() + 86400000).toISOString(),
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
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, equipmentContracts: [c, ...r4.equipmentContracts] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextEqStatus: EquipmentContractRecord['status'] =
      action === 'FULFILL' ? 'RETURNED' : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED';
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              equipmentContracts: ensureR4(db)!.equipmentContracts.map((c) =>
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
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 12. SPORTS_COURT -> release04.sportsReservations
// ============================================================================
const sportsAdapter: ExecutableDomainAdapter = {
  itemType: 'SPORTS_COURT',
  adapterKey: 'ADAPTER_SPORTS_COURT',
  domainEntityType: 'SPORTS_COURT_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid court count.' }),
  checkAvailability: () => ({ ok: true, availableQty: 8 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('spt-v4');
    const sr: SportsCourtReservation = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      courtLabel: line.title,
      playerName: order.customerName,
      startAt: line.scheduledStartAt ?? nowIso,
      endAt: line.scheduledEndAt ?? new Date(Date.now() + 3600000).toISOString(),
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
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, sportsReservations: [sr, ...r4.sportsReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextSpStatus: SportsCourtReservation['status'] =
      action === 'FULFILL' ? 'COMPLETED' : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED';
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              sportsReservations: ensureR4(db)!.sportsReservations.map((s) =>
                s.id === record.domainEntityId ? { ...s, status: nextSpStatus } : s
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 13. EVENT_BOOKING -> release04.eventReservations
// ============================================================================
const eventAdapter: ExecutableDomainAdapter = {
  itemType: 'EVENT_BOOKING',
  adapterKey: 'ADAPTER_EVENT_HALL',
  domainEntityType: 'EVENT_HALL_RESERVATION',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid event booking.' }),
  checkAvailability: () => ({ ok: true, availableQty: 3 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('evt-v4');
    const er: EventHallReservation = {
      id,
      orderId: order.id,
      lineId: line.id,
      venueId: line.venueId,
      eventTitle: line.title,
      organizerName: order.customerName,
      guestCount: Math.max(10, Number(line.metadata?.guestCount ?? 50)),
      startAt: line.scheduledStartAt ?? nowIso,
      endAt: line.scheduledEndAt ?? new Date(Date.now() + 4 * 3600000).toISOString(),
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
      db: withAdapterRecord({ ...db, multiService: { ...ms, release04: { ...r4, eventReservations: [er, ...r4.eventReservations] } } }, rec),
      record: rec,
    };
  },
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextEvStatus: EventHallReservation['status'] =
      action === 'FULFILL' ? 'COMPLETED' : action === 'CANCEL' || action === 'REFUND' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED';
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              eventReservations: ensureR4(db)!.eventReservations.map((e) =>
                e.id === record.domainEntityId ? { ...e, status: nextEvStatus } : e
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 14. PHYSICAL_PRODUCT -> release04.retailOrders
// ============================================================================
const retailAdapter: ExecutableDomainAdapter = {
  itemType: 'PHYSICAL_PRODUCT',
  adapterKey: 'ADAPTER_RETAIL_PRODUCT',
  domainEntityType: 'RETAIL_ORDER',
  supportedOperations: ALL_OPS,
  validateCatalog: (line) => (line.quantity > 0 ? { ok: true } : { ok: false, reason: 'Invalid product quantity.' }),
  checkAvailability: () => ({ ok: true, availableQty: 100 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
    const ms = db.multiService;
    if (!ms) return { ok: false, db, error: 'MultiService DB missing.' };
    const r4 = ensureR4(db)!;
    const id = createStableId('ret-v4');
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const ms = db.multiService;
    const nextRetStatus: RetailOrderRecord['status'] =
      action === 'FULFILL' ? 'DELIVERED' : action === 'REFUND' ? 'REFUNDED' : action === 'CANCEL' || action === 'RELEASE_HOLD' ? 'CANCELLED' : 'CONFIRMED';
    const nextDb = ms
      ? {
          ...db,
          multiService: {
            ...ms,
            release04: {
              ...ensureR4(db)!,
              retailOrders: ensureR4(db)!.retailOrders.map((r) =>
                r.id === record.domainEntityId ? { ...r, status: nextRetStatus } : r
              ),
            },
          },
        }
      : db;
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(nextDb, updatedRec), record: updatedRec };
  },
};

// ============================================================================
// 15. SCHEDULED_SERVICE -> linked to multiService.bookings created by engine
// ============================================================================
const scheduledServiceAdapter: ExecutableDomainAdapter = {
  itemType: 'SCHEDULED_SERVICE',
  adapterKey: 'ADAPTER_SCHEDULED_SERVICE',
  domainEntityType: 'MULTI_SERVICE_BOOKING',
  supportedOperations: ALL_OPS,
  validateCatalog: (line, db) => {
    const ok = Boolean(db.multiService?.services.some((s) => s.id === line.refId && s.venueId === line.venueId && s.active));
    return ok ? { ok: true } : { ok: false, reason: 'Scheduled service not found or inactive.' };
  },
  checkAvailability: () => ({ ok: true, availableQty: 1 }),
  createDomainRecord: ({ db, order, line, mode, nowIso }) => {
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
  transitionDomainRecord: ({ db, record, action, nowIso }) => {
    const nextStatus = updateGenericStatus(record.status, action);
    const updatedRec = { ...record, status: nextStatus, updatedAt: nowIso };
    return { ok: true, db: withAdapterRecord(db, updatedRec), record: updatedRec };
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
 * Transitions existing domain adapter records linked to an order/line.
 */
export function transitionAdapterRecordsForLineV4(
  db: DemoDatabase,
  orderId: string,
  lineId: string | undefined,
  action: 'CONFIRM' | 'RELEASE_HOLD' | 'FULFILL' | 'CANCEL' | 'REFUND',
  nowIso = new Date().toISOString()
): DemoDatabase {
  const r4 = ensureR4(db);
  if (!r4) return db;
  const targets = r4.adapterRecords.filter((r) => r.orderId === orderId && (!lineId || r.lineId === lineId));
  let nextDb = db;
  for (const rec of targets) {
    const adapter = EXECUTABLE_DOMAIN_ADAPTERS_15[rec.itemType];
    if (!adapter) continue;
    nextDb = adapter.transitionDomainRecord({ db: nextDb, record: rec, action, nowIso }).db;
  }
  return nextDb;
}
