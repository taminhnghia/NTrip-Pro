import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import { applyV132Migration } from '../data/seeds/v132Seed';
import { applyV140Migration } from '../data/seeds/v140Seed';
import { applyV180Migration } from '../data/seeds/v180Seed';
import { applyMultiServiceMigration, MULTI_SERVICE_MIGRATION_VERSION } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration, RELEASE_03_MIGRATION_VERSION } from '../data/seeds/release03Seed';
import { applyRelease04Migration, RELEASE_04_MIGRATION_VERSION } from '../data/seeds/release04Seed';
import {
  applyRelease05Migration,
  buildDefaultRelease05Slice,
  RELEASE_05_MIGRATION_VERSION,
} from '../data/seeds/release05Seed';
import {
  resolveAccommodationIdentity,
  resolveCanonicalLineIdentity,
  resolveVehicleIdentity,
} from '../services/canonicalIdentityResolver';
import {
  ALL_RESOURCE_KINDS_13,
  allocateResourceHoldOrBooking,
  checkAccommodationDateRangeAvailability,
  checkVehicleIntervalAvailability,
  findCalendarConflictsAndExpiredHolds,
  releaseAllocationIdempotent,
  releaseExpiredCalendarHolds,
} from '../services/universalResourceCalendar';
import {
  ALL_CANONICAL_TYPES_15,
  deriveFiveAxisLifecycle,
  DOMAIN_STATE_MACHINE_MATRIX_15,
  reconcileRelease05Integrity,
  validateDomainTransitionV5,
} from '../services/domainStateMachineV5';
import {
  EXECUTABLE_DOMAIN_ADAPTERS_15,
  executeAdaptersForOrderV4,
  transitionAdapterRecordsForLineV4,
} from '../services/domainAdaptersV4';
import type { DemoDatabase, Property, RoomType, PhysicalRoom } from '../types/domain';
import type { CanonicalItemType15, V3TransactionLineItem, V3TransactionOrder } from '../types/release03';

function createFullR5Db(): DemoDatabase {
  let db = generateDemoDatabase();
  db = { ...db, marketplace: generateMarketplaceSeed(db) };
  db = { ...db, marketplace: { ...db.marketplace!, b2b: generateB2BSeed(db, db.marketplace!) } };
  db = { ...db, marketplace: { ...db.marketplace!, v13: generateV13Seed(db, db.marketplace!) } };
  db = applyV132Migration(db);
  db = applyV140Migration(db);
  db = applyV180Migration(db);
  db = applyMultiServiceMigration(db);
  db = { ...db, multiService: applyRelease03Migration(db.multiService!) };
  db = { ...db, multiService: applyRelease04Migration(db.multiService!) };
  db = { ...db, multiService: applyRelease05Migration(db.multiService!) };
  return db;
}

/**
 * Adds 3 completely independent properties with identical room type name
 * ("Deluxe King") and distinct nightly prices to prove zero cross-property leakage.
 */
function addThreeIndependentPropertiesWithOverlappingRoomNames(base: DemoDatabase): DemoDatabase {
  const specs = [
    { id: 'prop-iso-a', companyId: 'comp-horizon', name: 'Hotel Alpha', rtId: 'rt-iso-a', price: 1200000, rooms: ['rm-iso-a1', 'rm-iso-a2'] },
    { id: 'prop-iso-b', companyId: 'comp-coastal', name: 'Hotel Beta', rtId: 'rt-iso-b', price: 2400000, rooms: ['rm-iso-b1', 'rm-iso-b2'] },
    { id: 'prop-iso-c', companyId: 'comp-highland', name: 'Hotel Gamma', rtId: 'rt-iso-c', price: 3600000, rooms: ['rm-iso-c1'] },
  ];

  const newProps: Property[] = specs.map((s) => ({
    ...base.properties[0],
    id: s.id,
    companyId: s.companyId,
    name: s.name,
    code: s.id.toUpperCase(),
    operatingStatus: 'ACTIVE',
    ntripListingStatus: 'PUBLISHED',
  }));

  const newRoomTypes: RoomType[] = specs.map((s) => ({
    ...base.roomTypes[0],
    id: s.rtId,
    companyId: s.companyId,
    propertyId: s.id,
    code: 'DLX-K',
    name: 'Deluxe King',
    maxAdults: 2,
    maxChildren: 1,
    maxTotalGuests: 3,
    basePriceVnd: s.price,
    weekendPriceVnd: s.price + 200000,
    active: true,
  }));

  const newRooms: PhysicalRoom[] = specs.flatMap((s) =>
    s.rooms.map((rid, idx) => ({
      ...base.physicalRooms[0],
      id: rid,
      companyId: s.companyId,
      propertyId: s.id,
      roomTypeId: s.rtId,
      roomNumber: `${idx + 1}01`,
      occupancyStatus: 'VACANT',
      operationalStatus: 'ACTIVE',
      active: true,
    }))
  );

  return {
    ...base,
    properties: [...base.properties, ...newProps],
    roomTypes: [...base.roomTypes, ...newRoomTypes],
    physicalRooms: [...base.physicalRooms, ...newRooms],
  };
}

function makeLineAndOrder(params: {
  orderId: string;
  lineId: string;
  itemType: CanonicalItemType15;
  venueId: string;
  refId: string;
  quantity?: number;
  startAt?: string;
  endAt?: string;
  unitPrice?: number;
  metadata?: Record<string, string | number | boolean | string[]>;
  mode?: 'HOLD' | 'CONFIRM';
}): { order: V3TransactionOrder; line: V3TransactionLineItem } {
  const nowIso = '2026-12-22T08:00:00.000Z';
  const qty = params.quantity ?? 1;
  const unitPrice = params.unitPrice ?? 1200000;
  const gross = unitPrice * qty;
  const mode = params.mode ?? 'CONFIRM';
  const line: V3TransactionLineItem = {
    id: params.lineId,
    itemType: params.itemType,
    adapterKey: EXECUTABLE_DOMAIN_ADAPTERS_15[params.itemType].adapterKey,
    venueId: params.venueId,
    venueName: params.venueId,
    businessUnitId: 'bu-facial',
    refId: params.refId,
    title: `R5 ${params.itemType}`,
    quantity: qty,
    scheduledStartAt: params.startAt ?? '2027-01-10T14:00:00.000Z',
    scheduledEndAt: params.endAt ?? '2027-01-12T12:00:00.000Z',
    metadata: params.metadata,
    quote: {
      lineId: params.lineId,
      itemType: params.itemType,
      venueId: params.venueId,
      businessUnitId: 'bu-facial',
      refId: params.refId,
      title: `R5 ${params.itemType}`,
      quantity: qty,
      unitBasePriceVnd: unitPrice,
      variantDeltaVnd: 0,
      addonsTotalVnd: 0,
      grossSubtotalVnd: gross,
      adjustments: [],
      discountVnd: 0,
      voucherDiscountVnd: 0,
      membershipDiscountVnd: 0,
      packageCreditAppliedVnd: 0,
      taxableBaseVnd: gross,
      taxPercent: 8,
      taxAmountVnd: Math.round(gross * 0.08),
      serviceFeeVnd: 0,
      netTotalVnd: Math.round(gross * 1.08),
      advanceDepositRequiredVnd: Math.round(gross * 0.3),
      securityDepositRequiredVnd: params.itemType === 'VEHICLE_RENTAL' || params.itemType === 'EQUIPMENT_RENTAL' ? 500000 : 0,
      depositPolicyLevel: 'PLATFORM_DEFAULT',
      cancellationFeeEstimateVnd: 0,
      durationMinutes: 60,
    },
    status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
    paidAmountVnd: mode === 'CONFIRM' ? Math.round(gross * 0.3) : 0,
    refundedAmountVnd: 0,
    securityDepositHeldVnd: mode === 'CONFIRM' && (params.itemType === 'VEHICLE_RENTAL' || params.itemType === 'EQUIPMENT_RENTAL') ? 500000 : 0,
    securityDepositRefundedVnd: 0,
    updatedAt: nowIso,
  };

  const order: V3TransactionOrder = {
    id: params.orderId,
    orderNumber: `R5-${params.orderId.slice(-6)}`,
    idempotencyKey: `idem-${params.orderId}`,
    customerName: 'R5 Guest',
    customerPhone: '0909000111',
    isGuestCheckout: false,
    status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
    supplierOrders: [
      {
        id: `so-${params.orderId}`,
        orderNumber: `SO-${params.orderId.slice(-4)}`,
        venueId: params.venueId,
        venueName: params.venueId,
        lines: [line],
        status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
        grossTotalVnd: gross,
        discountTotalVnd: 0,
        taxTotalVnd: line.quote.taxAmountVnd,
        serviceFeeTotalVnd: 0,
        netTotalVnd: line.quote.netTotalVnd,
        advanceRequiredVnd: line.quote.advanceDepositRequiredVnd,
        securityDepositRequiredVnd: line.quote.securityDepositRequiredVnd,
        cashCollectedVnd: line.paidAmountVnd,
        refundedVnd: 0,
        note: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    grandGrossVnd: gross,
    grandDiscountVnd: 0,
    grandTaxVnd: line.quote.taxAmountVnd,
    grandServiceFeeVnd: 0,
    grandNetTotalVnd: line.quote.netTotalVnd,
    grandAdvanceRequiredVnd: line.quote.advanceDepositRequiredVnd,
    grandSecurityDepositRequiredVnd: line.quote.securityDepositRequiredVnd,
    grandCashCollectedVnd: line.paidAmountVnd,
    grandRefundedVnd: 0,
    atomicAcrossSuppliers: false,
    holdExpiresAt: mode === 'HOLD' ? '2026-12-22T08:15:00.000Z' : undefined,
    refunds: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { order, line };
}

describe('Release 05 — Phase 01: Canonical Identity Resolver (Zero Unsafe Fallbacks)', () => {
  it('rejects unknown property/roomType instead of falling back to db.properties[0]', () => {
    const db = createFullR5Db();
    const res = resolveAccommodationIdentity(db, {
      refId: 'does-not-exist-room-type',
      venueId: 'msv-lotus',
      quantity: 1,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_ENTITY');
  });

  it('rejects cross-property roomType mismatch with CROSS_SUPPLIER_REJECTED', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const res = resolveAccommodationIdentity(db, {
      refId: 'rt-iso-b', // belongs to prop-iso-b
      venueId: 'prop-iso-a',
      quantity: 1,
      metadata: { propertyId: 'prop-iso-a', roomTypeId: 'rt-iso-b' },
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('CROSS_SUPPLIER_REJECTED');
  });

  it('rejects unknown vehicle instead of substituting first available fleet vehicle', () => {
    const db = createFullR5Db();
    const res = resolveVehicleIdentity(db, {
      refId: 'veh-ghost-999',
      venueId: db.properties[0].id,
      quantity: 1,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_ENTITY');
  });

  it('rejects unknown workshop session and tour departure cleanly', () => {
    const db = createFullR5Db();
    expect(resolveCanonicalLineIdentity(db, 'WORKSHOP', { refId: 'ws-ghost', venueId: 'msv-lotus', quantity: 1 }).ok).toBe(false);
    expect(resolveCanonicalLineIdentity(db, 'TOUR', { refId: 'tour-ghost', venueId: 'msv-lotus', quantity: 1 }).ok).toBe(false);
  });

  it('records explicit accepted substitution audit when customer opts in', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const { order, line } = makeLineAndOrder({
      orderId: 'ord-sub-1',
      lineId: 'ln-sub-1',
      itemType: 'ACCOMMODATION',
      venueId: 'prop-iso-a',
      refId: 'rt-iso-a',
      metadata: {
        acceptedSubstitution: true,
        substitutedVenueId: 'prop-iso-b',
        substitutedRefId: 'rt-iso-b',
        substitutionReason: 'Guest accepted upgrade to Hotel Beta',
        adults: 2,
      },
    });
    const res = EXECUTABLE_DOMAIN_ADAPTERS_15.ACCOMMODATION.createDomainRecord({
      db,
      order,
      line,
      mode: 'CONFIRM',
      nowIso: order.createdAt,
    });
    expect(res.ok).toBe(true);
    expect(res.db.reservations[0].propertyId).toBe('prop-iso-b');
    expect(res.db.multiService!.release05!.substitutions).toHaveLength(1);
    expect(res.db.multiService!.release05!.substitutions[0].originalRefId).toBe('rt-iso-a');
    expect(res.db.multiService!.release05!.substitutions[0].substitutedRefId).toBe('rt-iso-b');
  });
});

describe('Release 05 — Phase 02: Accommodation Booking Correctness (3 Independent Properties)', () => {
  it('isolates 3 independent properties with identical "Deluxe King" room name & distinct prices', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const oA = makeLineAndOrder({ orderId: 'oa', lineId: 'la', itemType: 'ACCOMMODATION', venueId: 'prop-iso-a', refId: 'rt-iso-a', unitPrice: 1200000, metadata: { propertyId: 'prop-iso-a', roomTypeId: 'rt-iso-a', adults: 2 } });
    const oB = makeLineAndOrder({ orderId: 'ob', lineId: 'lb', itemType: 'ACCOMMODATION', venueId: 'prop-iso-b', refId: 'rt-iso-b', unitPrice: 2400000, metadata: { propertyId: 'prop-iso-b', roomTypeId: 'rt-iso-b', adults: 2 } });
    const oC = makeLineAndOrder({ orderId: 'oc', lineId: 'lc', itemType: 'ACCOMMODATION', venueId: 'prop-iso-c', refId: 'rt-iso-c', unitPrice: 3600000, metadata: { propertyId: 'prop-iso-c', roomTypeId: 'rt-iso-c', adults: 2 } });

    const r1 = executeAdaptersForOrderV4(db, oA.order, 'CONFIRM');
    const r2 = executeAdaptersForOrderV4(r1.db, oB.order, 'CONFIRM');
    const r3 = executeAdaptersForOrderV4(r2.db, oC.order, 'CONFIRM');

    expect(r3.errors).toHaveLength(0);
    expect(r3.db.reservations.find((r) => r.externalRef === 'oa')?.propertyId).toBe('prop-iso-a');
    expect(r3.db.reservations.find((r) => r.externalRef === 'oa')?.nightlyRateVnd).toBe(1200000);
    expect(r3.db.reservations.find((r) => r.externalRef === 'ob')?.propertyId).toBe('prop-iso-b');
    expect(r3.db.reservations.find((r) => r.externalRef === 'ob')?.nightlyRateVnd).toBe(2400000);
    expect(r3.db.reservations.find((r) => r.externalRef === 'oc')?.propertyId).toBe('prop-iso-c');
    expect(r3.db.reservations.find((r) => r.externalRef === 'oc')?.nightlyRateVnd).toBe(3600000);
  });

  it('prevents overbooking on overlapping date ranges while allowing non-overlapping dates', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const first = makeLineAndOrder({
      orderId: 'occ-1',
      lineId: 'l-occ-1',
      itemType: 'ACCOMMODATION',
      venueId: 'prop-iso-c', // only 1 room
      refId: 'rt-iso-c',
      startAt: '2027-02-01T14:00:00.000Z',
      endAt: '2027-02-03T12:00:00.000Z',
      metadata: { propertyId: 'prop-iso-c', roomTypeId: 'rt-iso-c', adults: 2 },
    });
    const res1 = executeAdaptersForOrderV4(db, first.order, 'CONFIRM');
    expect(res1.errors).toHaveLength(0);

    // Overlapping date MUST fail
    const overlap = checkAccommodationDateRangeAvailability(res1.db, {
      propertyId: 'prop-iso-c',
      roomTypeId: 'rt-iso-c',
      arrivalDate: '2027-02-02',
      departureDate: '2027-02-04',
      quantity: 1,
    });
    expect(overlap.ok).toBe(false);
    expect(overlap.availableRooms).toBe(0);

    // Non-overlapping date MUST succeed
    const adjacent = checkAccommodationDateRangeAvailability(res1.db, {
      propertyId: 'prop-iso-c',
      roomTypeId: 'rt-iso-c',
      arrivalDate: '2027-02-03',
      departureDate: '2027-02-05',
      quantity: 1,
    });
    expect(adjacent.ok).toBe(true);
    expect(adjacent.availableRooms).toBe(1);
  });

  it('enforces guest capacity separately from room quantity and respects maintenance blocks', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const overGuest = EXECUTABLE_DOMAIN_ADAPTERS_15.ACCOMMODATION.checkAvailability(
      {
        refId: 'rt-iso-c',
        venueId: 'prop-iso-c',
        quantity: 1,
        scheduledStartAt: '2027-03-01T14:00:00.000Z',
        scheduledEndAt: '2027-03-02T12:00:00.000Z',
        metadata: { propertyId: 'prop-iso-c', roomTypeId: 'rt-iso-c', adults: 4, children: 1 },
      },
      db
    );
    expect(overGuest.ok).toBe(false);

    const blockedDb: DemoDatabase = {
      ...db,
      inventoryBlocks: [
        ...db.inventoryBlocks,
        {
          id: 'blk-iso-1',
          companyId: 'comp-highland',
          propertyId: 'prop-iso-c',
          roomId: 'rm-iso-c1',
          startDate: '2027-03-01',
          endDate: '2027-03-05',
          reason: 'MAINTENANCE',
          note: 'AC repair',
          active: true,
          createdAt: '2026-12-22T00:00:00.000Z',
        },
      ],
    };
    const duringBlock = checkAccommodationDateRangeAvailability(blockedDb, {
      propertyId: 'prop-iso-c',
      roomTypeId: 'rt-iso-c',
      arrivalDate: '2027-03-02',
      departureDate: '2027-03-04',
      quantity: 1,
    });
    expect(duringBlock.ok).toBe(false);
    expect(duringBlock.blockedRooms).toBe(1);
  });

  it('expired accommodation HOLD releases availability and targeted CANCEL affects only matching reservation', () => {
    const db = addThreeIndependentPropertiesWithOverlappingRoomNames(createFullR5Db());
    const held = makeLineAndOrder({
      orderId: 'hold-exp-1',
      lineId: 'l-he-1',
      itemType: 'ACCOMMODATION',
      venueId: 'prop-iso-c',
      refId: 'rt-iso-c',
      mode: 'HOLD',
      startAt: '2027-04-01T14:00:00.000Z',
      endAt: '2027-04-03T12:00:00.000Z',
      metadata: { propertyId: 'prop-iso-c', roomTypeId: 'rt-iso-c', adults: 2 },
    });
    const resHeld = executeAdaptersForOrderV4(db, held.order, 'HOLD', '2026-12-22T08:00:00.000Z');
    // After expiry (08:30 > 08:15), room is available again
    const afterExpiry = checkAccommodationDateRangeAvailability(resHeld.db, {
      propertyId: 'prop-iso-c',
      roomTypeId: 'rt-iso-c',
      arrivalDate: '2027-04-01',
      departureDate: '2027-04-03',
      quantity: 1,
      nowIso: '2026-12-22T08:30:00.000Z',
    });
    expect(afterExpiry.ok).toBe(true);

    // Targeted cancel affects only hold-exp-1 reservation
    const other = makeLineAndOrder({
      orderId: 'keep-a',
      lineId: 'l-keep-a',
      itemType: 'ACCOMMODATION',
      venueId: 'prop-iso-a',
      refId: 'rt-iso-a',
      startAt: '2027-04-01T14:00:00.000Z',
      endAt: '2027-04-03T12:00:00.000Z',
      metadata: { propertyId: 'prop-iso-a', roomTypeId: 'rt-iso-a', adults: 2 },
    });
    const both = executeAdaptersForOrderV4(resHeld.db, other.order, 'CONFIRM');
    const cancelled = transitionAdapterRecordsForLineV4(both.db, 'hold-exp-1', 'l-he-1', 'CANCEL');
    expect(cancelled.reservations.find((r) => r.externalRef === 'hold-exp-1')?.status).toBe('CANCELLED');
    expect(cancelled.reservations.find((r) => r.externalRef === 'keep-a')?.status).toBe('CONFIRMED');
  });
});

describe('Release 05 — Phase 03: Mobility & Equipment Interval Availability', () => {
  it('blocks overlapping vehicle rental with prep buffer and allows later interval', () => {
    const db = createFullR5Db();
    const veh = db.v14!.fleetVehicles.find((v) => v.active && v.operationalStatus === 'AVAILABLE')!;
    const first = makeLineAndOrder({
      orderId: 'veh-1',
      lineId: 'lv-1',
      itemType: 'VEHICLE_RENTAL',
      venueId: veh.propertyId,
      refId: veh.id,
      startAt: '2027-05-01T08:00:00.000Z',
      endAt: '2027-05-02T08:00:00.000Z',
    });
    const res1 = executeAdaptersForOrderV4(db, first.order, 'CONFIRM');
    expect(res1.errors).toHaveLength(0);

    // 10 min after return violates 30-min prep buffer
    const tooSoon = checkVehicleIntervalAvailability(
      { ...res1.db, v14: { ...res1.db.v14!, fleetVehicles: res1.db.v14!.fleetVehicles.map((v) => (v.id === veh.id ? { ...v, operationalStatus: 'AVAILABLE' as const } : v)) } },
      { vehicleId: veh.id, pickupAt: '2027-05-02T08:10:00.000Z', returnAt: '2027-05-03T08:00:00.000Z', prepMinutes: 30 }
    );
    expect(tooSoon.ok).toBe(false);

    // 2 hours after return succeeds
    const later = checkVehicleIntervalAvailability(
      { ...res1.db, v14: { ...res1.db.v14!, fleetVehicles: res1.db.v14!.fleetVehicles.map((v) => (v.id === veh.id ? { ...v, operationalStatus: 'AVAILABLE' as const } : v)) } },
      { vehicleId: veh.id, pickupAt: '2027-05-02T10:00:00.000Z', returnAt: '2027-05-03T10:00:00.000Z', prepMinutes: 30 }
    );
    expect(later.ok).toBe(true);
  });

  it('enforces atomic full-quantity equipment allocation', () => {
    const db = createFullR5Db();
    const o1 = makeLineAndOrder({
      orderId: 'eq-1',
      lineId: 'leq-1',
      itemType: 'EQUIPMENT_RENTAL',
      venueId: 'msv-lotus',
      refId: 'tent-4p',
      quantity: 3,
      metadata: { equipmentCapacity: 4 },
    });
    const r1 = executeAdaptersForOrderV4(db, o1.order, 'CONFIRM');
    expect(r1.errors).toHaveLength(0);

    // Requesting 2 when only 1 remains MUST fail atomically (0 partial allocation)
    const o2 = makeLineAndOrder({
      orderId: 'eq-2',
      lineId: 'leq-2',
      itemType: 'EQUIPMENT_RENTAL',
      venueId: 'msv-lotus',
      refId: 'tent-4p',
      quantity: 2,
      metadata: { equipmentCapacity: 4 },
    });
    const r2 = executeAdaptersForOrderV4(r1.db, o2.order, 'CONFIRM');
    expect(r2.errors.length).toBeGreaterThan(0);
    expect(r2.db.multiService!.release04!.equipmentContracts).toHaveLength(1);
  });
});

describe('Release 05 — Phase 04: Universal Resource Calendar (13 Kinds)', () => {
  it('supports allocation across all 13 canonical resource kinds with duplicate & double-release guards', () => {
    expect(ALL_RESOURCE_KINDS_13).toHaveLength(13);
    let db = createFullR5Db();
    for (const kind of ALL_RESOURCE_KINDS_13) {
      const alloc = allocateResourceHoldOrBooking(db, {
        resourceId: `res-${kind.toLowerCase()}`,
        resourceKind: kind,
        supplierId: 'comp-horizon',
        venueId: 'msv-lotus',
        startAt: '2027-06-01T09:00:00.000Z',
        endAt: '2027-06-01T11:00:00.000Z',
        quantity: 1,
        capacity: 2,
        mode: 'HOLD',
        holdExpiresAt: '2026-12-22T09:00:00.000Z',
        sourceTxnType: 'SCHEDULED_SERVICE',
        sourceTxnId: `txn-${kind}`,
        sourceLineId: 'ln-1',
        nowIso: '2026-12-22T08:00:00.000Z',
      });
      expect(alloc.ok).toBe(true);
      db = alloc.db;

      // Duplicate allocation guard (checked while hold is still active)
      const dup = allocateResourceHoldOrBooking(db, {
        resourceId: `res-${kind.toLowerCase()}`,
        resourceKind: kind,
        supplierId: 'comp-horizon',
        venueId: 'msv-lotus',
        startAt: '2027-06-01T09:00:00.000Z',
        endAt: '2027-06-01T11:00:00.000Z',
        quantity: 1,
        capacity: 2,
        mode: 'HOLD',
        sourceTxnType: 'SCHEDULED_SERVICE',
        sourceTxnId: `txn-${kind}`,
        sourceLineId: 'ln-1',
        nowIso: '2026-12-22T08:05:00.000Z',
      });
      expect(dup.duplicate).toBe(true);
    }

    // Safe expired hold release
    const exp = findCalendarConflictsAndExpiredHolds(db, undefined, '2026-12-22T10:00:00.000Z');
    expect(exp.expiredHolds).toHaveLength(13);
    const released = releaseExpiredCalendarHolds(db, '2026-12-22T10:00:00.000Z');
    expect(released.releasedCount).toBe(13);

    // Double-release prevention
    const again = releaseAllocationIdempotent(released.db, {
      sourceTxnId: 'txn-ROOM',
      sourceLineId: 'ln-1',
    });
    expect(again.releasedCount).toBe(0);
    expect(again.alreadyReleased).toBe(true);
  });
});

describe('Release 05 — Phase 05: Validated 15-Type Domain State Machines & Reconciliation', () => {
  it('defines state machines for all 15 canonical item types', () => {
    expect(ALL_CANONICAL_TYPES_15).toHaveLength(15);
    for (const type of ALL_CANONICAL_TYPES_15) {
      expect(DOMAIN_STATE_MACHINE_MATRIX_15[type].itemType).toBe(type);
    }
  });

  it('blocks illegal transitions: fulfill after cancel, confirm after refund, duplicate fulfill, duplicate release, unauthorized, cross-supplier', () => {
    expect(validateDomainTransitionV5({ itemType: 'ACCOMMODATION', currentStatus: 'CANCELLED', action: 'FULFILL' }).ok).toBe(false);
    expect(validateDomainTransitionV5({ itemType: 'ACCOMMODATION', currentStatus: 'REFUNDED', action: 'CONFIRM' }).ok).toBe(false);
    expect(validateDomainTransitionV5({ itemType: 'WORKSHOP', currentStatus: 'FULFILLED', action: 'FULFILL' }).code).toBe('DUPLICATE_FULFILL');
    expect(validateDomainTransitionV5({ itemType: 'VEHICLE_RENTAL', currentStatus: 'RELEASED', action: 'RELEASE_HOLD' }).code).toBe('DUPLICATE_RELEASE');
    expect(validateDomainTransitionV5({ itemType: 'ACCOMMODATION', currentStatus: 'CONFIRMED', action: 'REFUND', actorRole: 'CUSTOMER' }).code).toBe('UNAUTHORIZED_ACTOR');
    expect(validateDomainTransitionV5({ itemType: 'ACCOMMODATION', currentStatus: 'CONFIRMED', action: 'FULFILL', actorRole: 'EMPLOYEE', recordVenueId: 'prop-iso-a', actorVenueId: 'prop-iso-b' }).code).toBe('CROSS_SUPPLIER_REJECTED');
  });

  it('refund on COMPLETED/FULFILLED service preserves completion and does NOT restore consumed workshop seats', () => {
    const db = createFullR5Db();
    const ws = db.marketplace!.v13!.workshopSessions[0];
    const startBooked = ws.bookedCount;
    const { order, line } = makeLineAndOrder({
      orderId: 'ws-comp-ref',
      lineId: 'l-ws-1',
      itemType: 'WORKSHOP',
      venueId: 'msv-lotus',
      refId: ws.id,
      quantity: 2,
    });
    const created = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(created.db.marketplace!.v13!.workshopSessions.find((s) => s.id === ws.id)?.bookedCount).toBe(startBooked + 2);

    const fulfilled = transitionAdapterRecordsForLineV4(created.db, order.id, line.id, 'FULFILL');
    const refunded = transitionAdapterRecordsForLineV4(fulfilled, order.id, line.id, 'REFUND');
    // Seats remain consumed because the workshop already took place!
    expect(refunded.marketplace!.v13!.workshopSessions.find((s) => s.id === ws.id)?.bookedCount).toBe(startBooked + 2);
  });

  it('derives 5-axis lifecycle state accurately and detects reconciliation exceptions', () => {
    const axes = deriveFiveAxisLifecycle({
      itemType: 'GIFT_VOUCHER',
      adapterStatus: 'CONFIRMED',
      paidAmountVnd: 500000,
      netTotalVnd: 500000,
      refundedAmountVnd: 0,
      securityDepositHeldVnd: 0,
      securityDepositRefundedVnd: 0,
    });
    expect(axes).toEqual({
      bookingStatus: 'CONFIRMED',
      financialStatus: 'PAID_SIMULATED',
      serviceExecutionStatus: 'NOT_STARTED',
      resourceStatus: 'ALLOCATED',
      entitlementStatus: 'ACTIVE',
    });

    const db = createFullR5Db();
    const report = reconcileRelease05Integrity(db);
    expect(report.balanced).toBe(true);
    expect(report.exceptions).toHaveLength(0);
  });
});

describe('Release 05 — Migration 800, PWA Hardening, Vercel SPA & CI Integrity', () => {
  it('stamps release05 migrationVersion=800 non-destructively while keeping 500/600/700', () => {
    const db = createFullR5Db();
    expect(db.multiService!.migrationVersion).toBe(MULTI_SERVICE_MIGRATION_VERSION);
    expect(db.multiService!.release03!.migrationVersion).toBe(RELEASE_03_MIGRATION_VERSION);
    expect(db.multiService!.release04!.migrationVersion).toBe(RELEASE_04_MIGRATION_VERSION);
    expect(db.multiService!.release05!.migrationVersion).toBe(RELEASE_05_MIGRATION_VERSION);

    const existingSlice = buildDefaultRelease05Slice();
    existingSlice.substitutions.push({
      id: 'sub-keep',
      orderId: 'o1',
      lineId: 'l1',
      itemType: 'ACCOMMODATION',
      originalRefId: 'a',
      substitutedRefId: 'b',
      originalVenueId: 'v1',
      substitutedVenueId: 'v2',
      reason: 'keep',
      requestedBy: 'guest',
      acceptedAt: '2026-12-22T00:00:00.000Z',
      createdAt: '2026-12-22T00:00:00.000Z',
    });
    const reMigrated = applyRelease05Migration({ ...db.multiService!, release05: existingSlice });
    expect(reMigrated.release05!.substitutions.some((s) => s.id === 'sub-keep')).toBe(true);
  });

  it('hardens public/sw.js with build ID versioning, prefix cleanup, static allowlist, and SKIP_WAITING', () => {
    const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(sw).toContain('__SW_BUILD_ID__');
    expect(sw).toContain('k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME');
    expect(sw).toContain("url.pathname.endsWith('.json') && url.pathname !== '/manifest.json'");
    expect(sw).toContain("event.data.type === 'SKIP_WAITING'");
    expect(sw).not.toContain('self.skipWaiting();\n  event.waitUntil');
    expect(sw).not.toContain('indexedDB');
  });

  it('stamps sw.js in vite.config.ts, preserves vercel.json SPA rewrites, and upgrades CI to Node 22 + Playwright', () => {
    const viteCfg = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('__SW_BUILD_ID__');
    expect(viteCfg).toContain('VERCEL_GIT_COMMIT_SHA');

    const vercel = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
    for (const loc of ['/vi/', '/en/', '/zh/', '/ja/']) {
      expect(vercel).toContain(loc);
    }

    const ci = fs.readFileSync(path.resolve('.github/workflows/ci.yml'), 'utf8');
    expect(ci).toContain('oven-sh/setup-bun@v2');
    expect(ci).toContain('bun install --frozen-lockfile');
    expect(ci).toContain("node-version: '22'");
    expect(ci).toContain('bunx playwright install --with-deps chromium');
    expect(ci).toContain('bun run test:e2e');
    expect(ci).toContain('actions/upload-artifact@v4');
  });

  it('keeps package.json and APP_CONFIG at 1.9.0 RC pending real browser E2E + Vercel deployment gate', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
      version: string;
      devDependencies: Record<string, string>;
    };
    expect(pkg.version).toBe('1.9.0');
    expect(pkg.devDependencies['@playwright/test']).toBeDefined();
  });
});
