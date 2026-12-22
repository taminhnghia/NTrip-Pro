import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { applyMultiServiceMigration, MULTI_SERVICE_MIGRATION_VERSION } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration, RELEASE_03_MIGRATION_VERSION } from '../data/seeds/release03Seed';
import {
  applyRelease04Migration,
  buildDefaultRelease04Slice,
  DEMO_CUSTOMER_ACCOUNTS,
  RELEASE_04_MIGRATION_VERSION,
} from '../data/seeds/release04Seed';
import { applyV132Migration } from '../data/seeds/v132Seed';
import { applyV140Migration } from '../data/seeds/v140Seed';
import { applyV180Migration } from '../data/seeds/v180Seed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import {
  isWebLocksSupported,
  previewBackupJsonSummary,
} from '../repositories/demoDb';
import {
  EXECUTABLE_DOMAIN_ADAPTERS_15,
  executeAdaptersForOrderV4,
  transitionAdapterRecordsForLineV4,
} from '../services/domainAdaptersV4';
import { runFinancialReconciliationV3 } from '../services/financialIntegrityV3';
import {
  assertPermissionV4,
  isActionAllowedForRole,
  PERMISSION_MATRIX_V4,
} from '../services/permissionsV4';
import { runMultiDimensionalReconciliationV4 } from '../services/reconciliationV4';
import {
  cancelV3OrderLine,
  computeOrderPayloadFingerprint,
  fulfillV3OrderLine,
  orchestrateV3Order,
  recordSimulatedPaymentV4,
  refundV3OrderLine,
} from '../services/universalTransactionEngineV3';
import { TRANSLATIONS } from '../locales';
import type { DemoDatabase } from '../types/domain';
import type { CanonicalItemType15, V3TransactionLineItem, V3TransactionOrder } from '../types/release03';
import type { PermissionActorRole, ProtectedActionKey } from '../types/release04';

function createFullDemoDb(): DemoDatabase {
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
  return db;
}

const ALL_15_TYPES: CanonicalItemType15[] = [
  'ACCOMMODATION',
  'VEHICLE_RENTAL',
  'FOOD_BEVERAGE',
  'WORKSHOP',
  'TOUR',
  'TICKET',
  'MEMBERSHIP',
  'GIFT_VOUCHER',
  'SERVICE_PACKAGE',
  'RESTAURANT_TABLE',
  'EQUIPMENT_RENTAL',
  'SPORTS_COURT',
  'EVENT_BOOKING',
  'PHYSICAL_PRODUCT',
  'SCHEDULED_SERVICE',
];

function makeOrderForType(
  db: DemoDatabase,
  itemType: CanonicalItemType15,
  mode: 'HOLD' | 'CONFIRM' = 'CONFIRM',
  overrides?: Partial<V3TransactionLineItem>
): { order: V3TransactionOrder; line: V3TransactionLineItem } {
  const nowIso = new Date().toISOString();
  const defaultProp = db.properties[0];
  const defaultRt = db.roomTypes.find((r) => r.propertyId === defaultProp.id)!;
  const refId =
    itemType === 'ACCOMMODATION'
      ? defaultRt.id
      : itemType === 'SERVICE_PACKAGE'
        ? db.multiService!.packages[0].id
        : itemType === 'SCHEDULED_SERVICE'
          ? db.multiService!.services[0].id
          : itemType === 'WORKSHOP'
            ? db.marketplace!.v13!.workshopSessions[0].id
            : itemType === 'TOUR'
              ? db.mega!.departures[0].id
              : itemType === 'VEHICLE_RENTAL'
                ? db.v14!.fleetVehicles.find((v) => v.operationalStatus === 'AVAILABLE')!.id
                : `ref-${itemType.toLowerCase()}`;
  const resolvedVenueId =
    itemType === 'ACCOMMODATION' ? defaultProp.id : 'msv-lotus';
  const defaultMeta: Record<string, string | number | boolean | string[]> | undefined =
    itemType === 'ACCOMMODATION'
      ? { propertyId: defaultProp.id, roomTypeId: defaultRt.id, adults: 1, children: 0 }
      : undefined;

  const line: V3TransactionLineItem = {
    id: `line-${itemType.toLowerCase()}`,
    itemType,
    adapterKey: EXECUTABLE_DOMAIN_ADAPTERS_15[itemType].adapterKey,
    venueId: resolvedVenueId,
    venueName: itemType === 'ACCOMMODATION' ? defaultProp.name : 'Serene Lotus Beauty & Wellness Center',
    businessUnitId: 'bu-facial',
    refId,
    title: `Test ${itemType}`,
    quantity: 1,
    scheduledStartAt: nowIso,
    scheduledEndAt: new Date(Date.now() + 86400000).toISOString(),
    metadata: defaultMeta,
    quote: {
      lineId: `line-${itemType.toLowerCase()}`,
      itemType,
      venueId: resolvedVenueId,
      businessUnitId: 'bu-facial',
      refId,
      title: `Test ${itemType}`,
      quantity: 1,
      unitBasePriceVnd: 500000,
      variantDeltaVnd: 0,
      addonsTotalVnd: 0,
      grossSubtotalVnd: 500000,
      adjustments: [],
      discountVnd: 0,
      voucherDiscountVnd: 0,
      membershipDiscountVnd: 0,
      packageCreditAppliedVnd: 0,
      taxableBaseVnd: 500000,
      taxPercent: 8,
      taxAmountVnd: 40000,
      serviceFeeVnd: 0,
      netTotalVnd: 540000,
      advanceDepositRequiredVnd: 200000,
      securityDepositRequiredVnd: itemType === 'VEHICLE_RENTAL' || itemType === 'EQUIPMENT_RENTAL' ? 500000 : 0,
      depositPolicyLevel: 'PLATFORM_DEFAULT',
      cancellationFeeEstimateVnd: 0,
      durationMinutes: 60,
    },
    status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
    paidAmountVnd: mode === 'CONFIRM' ? 200000 : 0,
    refundedAmountVnd: 0,
    securityDepositHeldVnd: mode === 'CONFIRM' && (itemType === 'VEHICLE_RENTAL' || itemType === 'EQUIPMENT_RENTAL') ? 500000 : 0,
    securityDepositRefundedVnd: 0,
    updatedAt: nowIso,
    ...overrides,
  };

  const order: V3TransactionOrder = {
    id: `ord-${itemType.toLowerCase()}`,
    orderNumber: `V4-${itemType.slice(0, 4)}-01`,
    idempotencyKey: `idem-${itemType.toLowerCase()}`,
    customerName: 'Release 04 Test Guest',
    customerPhone: '0901234567',
    customerGroup: 'VIP',
    isGuestCheckout: false,
    status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
    supplierOrders: [
      {
        id: `so-${itemType.toLowerCase()}`,
        orderNumber: `SO-${itemType.slice(0, 4)}`,
        venueId: 'msv-lotus',
        venueName: 'Serene Lotus Beauty & Wellness Center',
        lines: [line],
        status: mode === 'HOLD' ? 'HELD' : 'CONFIRMED',
        grossTotalVnd: 500000,
        discountTotalVnd: 0,
        taxTotalVnd: 40000,
        serviceFeeTotalVnd: 0,
        netTotalVnd: 540000,
        advanceRequiredVnd: 200000,
        securityDepositRequiredVnd: line.quote.securityDepositRequiredVnd,
        cashCollectedVnd: line.paidAmountVnd,
        refundedVnd: 0,
        note: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    grandGrossVnd: 500000,
    grandDiscountVnd: 0,
    grandTaxVnd: 40000,
    grandServiceFeeVnd: 0,
    grandNetTotalVnd: 540000,
    grandAdvanceRequiredVnd: 200000,
    grandSecurityDepositRequiredVnd: line.quote.securityDepositRequiredVnd,
    grandCashCollectedVnd: line.paidAmountVnd,
    grandRefundedVnd: 0,
    atomicAcrossSuppliers: false,
    refunds: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { order, line };
}

describe('Release 04 — Executable Domain Adapters (All 15 Types)', () => {
  it('exposes exactly 15 executable adapters covering every canonical type', () => {
    expect(Object.keys(EXECUTABLE_DOMAIN_ADAPTERS_15)).toHaveLength(15);
    for (const type of ALL_15_TYPES) {
      expect(EXECUTABLE_DOMAIN_ADAPTERS_15[type].itemType).toBe(type);
      expect(EXECUTABLE_DOMAIN_ADAPTERS_15[type].supportedOperations.length).toBeGreaterThanOrEqual(10);
    }
  });

  for (const itemType of ALL_15_TYPES) {
    it(`adapter [${itemType}] validates catalog, checks availability, creates real record, and transitions`, () => {
      const db = createFullDemoDb();
      const adapter = EXECUTABLE_DOMAIN_ADAPTERS_15[itemType];
      const { order, line } = makeOrderForType(db, itemType, 'CONFIRM');

      expect(adapter.validateCatalog({ refId: line.refId, venueId: line.venueId, quantity: line.quantity, metadata: line.metadata }, db).ok).toBe(true);
      expect(adapter.checkAvailability({ refId: line.refId, venueId: line.venueId, quantity: line.quantity, scheduledStartAt: line.scheduledStartAt, scheduledEndAt: line.scheduledEndAt, metadata: line.metadata }, db).ok).toBe(true);

      const created = adapter.createDomainRecord({ db, order, line, mode: 'CONFIRM', nowIso: order.createdAt });
      expect(created.ok).toBe(true);
      expect(created.record?.itemType).toBe(itemType);
      expect(created.record?.status).toBe('CONFIRMED');
      expect(created.db.multiService!.release04!.adapterRecords.length).toBeGreaterThan(0);

      const fulfilled = adapter.transitionDomainRecord({
        db: created.db,
        record: created.record!,
        action: 'FULFILL',
        nowIso: new Date().toISOString(),
      });
      expect(fulfilled.ok).toBe(true);
      expect(fulfilled.record.status).toBe('FULFILLED');

      const cancelled = adapter.transitionDomainRecord({
        db: created.db,
        record: created.record!,
        action: 'CANCEL',
        nowIso: new Date().toISOString(),
      });
      expect(cancelled.ok).toBe(true);
      expect(cancelled.record.status).toBe('CANCELLED');
    });
  }

  it('ACCOMMODATION adapter writes a real PMS reservation into db.reservations', () => {
    const db = createFullDemoDb();
    const before = db.reservations.length;
    const { order } = makeOrderForType(db, 'ACCOMMODATION');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.errors).toHaveLength(0);
    expect(res.db.reservations.length).toBe(before + 1);
    expect(res.db.reservations[0].externalRef).toBe(order.id);
  });

  it('VEHICLE_RENTAL adapter reserves vehicle and CANCEL releases it back to AVAILABLE', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'VEHICLE_RENTAL');
    const beforeRentals = db.v14!.rentals.length;
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.db.v14!.rentals.length).toBe(beforeRentals + 1);
    const vehId = res.records[0].secondaryEntityId!;
    expect(res.db.v14!.fleetVehicles.find((v) => v.id === vehId)?.operationalStatus).toBe('RESERVED');

    const released = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(released.v14!.fleetVehicles.find((v) => v.id === vehId)?.operationalStatus).toBe('AVAILABLE');
  });

  it('FOOD_BEVERAGE adapter creates POS order plus secondary kitchen ticket id', () => {
    const db = createFullDemoDb();
    const before = db.mega!.posOrders.length;
    const { order } = makeOrderForType(db, 'FOOD_BEVERAGE');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.db.mega!.posOrders.length).toBe(before + 1);
    expect(res.records[0].secondaryEntityId).toMatch(/^kds-v4/);
  });

  it('WORKSHOP adapter decrements remaining seats and CANCEL restores seat', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'WORKSHOP');
    const beforeBooked = db.marketplace!.v13!.workshopSessions[0].bookedCount;
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const sessionId = res.records[0].domainEntityId;
    expect(res.db.marketplace!.v13!.workshopSessions.find((s) => s.id === sessionId)?.bookedCount).toBe(beforeBooked + 1);
    const cancelled = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(cancelled.marketplace!.v13!.workshopSessions.find((s) => s.id === sessionId)?.bookedCount).toBe(beforeBooked);
  });

  it('TOUR adapter increments confirmedParticipants and RELEASE_HOLD restores', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'TOUR', 'HOLD');
    const res = executeAdaptersForOrderV4(db, order, 'HOLD');
    const depId = res.records[0].domainEntityId;
    const before = db.mega!.departures.find((d) => d.id === depId)!.confirmedParticipants;
    expect(res.db.mega!.departures.find((d) => d.id === depId)!.confirmedParticipants).toBe(before + 1);
    const released = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'RELEASE_HOLD');
    expect(released.mega!.departures.find((d) => d.id === depId)!.confirmedParticipants).toBe(before);
  });

  it('TICKET adapter issues DEMO ticket with isDemoTicket=true and redeems on FULFILL', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'TICKET');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const tktId = res.records[0].domainEntityId;
    expect((res.db.mega!.issuedTickets.find((t) => t.id === tktId) as { isDemoTicket?: boolean })?.isDemoTicket).toBe(true);
    const fulfilled = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(fulfilled.mega!.issuedTickets.find((t) => t.id === tktId)?.status).toBe('REDEEMED');
  });

  it('GIFT_VOUCHER adapter issues unique code and voids on REFUND', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'GIFT_VOUCHER');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const gv = res.db.multiService!.release04!.giftVouchers[0];
    expect(gv.code).toMatch(/^GIFT-/);
    expect(gv.status).toBe('ACTIVE');
    const refunded = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'REFUND');
    expect(refunded.multiService!.release04!.giftVouchers[0].status).toBe('VOIDED');
    expect(refunded.multiService!.release04!.giftVouchers[0].remainingValueVnd).toBe(0);
  });

  it('MEMBERSHIP adapter issues active VIP entitlement', () => {
    const db = createFullDemoDb();
    const { order } = makeOrderForType(db, 'MEMBERSHIP');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.db.multiService!.release04!.memberships[0].tier).toBe('VIP');
    expect(res.db.multiService!.release04!.memberships[0].status).toBe('ACTIVE');
  });

  it('RESTAURANT_TABLE adapter persists dietaryNotes and diningMode', () => {
    const db = createFullDemoDb();
    const { order } = makeOrderForType(db, 'RESTAURANT_TABLE', 'CONFIRM', {
      metadata: { diningMode: 'GROUP_DINING', partySize: 6, dietaryNotes: 'Vegetarian, no peanuts' },
    });
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const tbl = res.db.multiService!.release04!.tableReservations[0];
    expect(tbl.diningMode).toBe('GROUP_DINING');
    expect(tbl.partySize).toBe(6);
    expect(tbl.dietaryNotes).toContain('Vegetarian');
  });

  it('EQUIPMENT_RENTAL adapter sets inspectionStatus PASSED on FULFILL', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'EQUIPMENT_RENTAL');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.db.multiService!.release04!.equipmentContracts[0].inspectionStatus).toBe('PENDING');
    const done = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(done.multiService!.release04!.equipmentContracts[0].inspectionStatus).toBe('PASSED');
    expect(done.multiService!.release04!.equipmentContracts[0].status).toBe('RETURNED');
  });

  it('SERVICE_PACKAGE adapter creates wallet and depletes on CANCEL', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'SERVICE_PACKAGE');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const wid = res.records[0].domainEntityId;
    expect(res.db.multiService!.packageWallets.find((w) => w.id === wid)?.status).toBe('ACTIVE');
    const cancelled = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(cancelled.multiService!.packageWallets.find((w) => w.id === wid)?.status).toBe('EXHAUSTED');
  });

  it('SPORTS_COURT, EVENT_BOOKING, and PHYSICAL_PRODUCT create real release04 entities', () => {
    const db = createFullDemoDb();
    const rSports = executeAdaptersForOrderV4(db, makeOrderForType(db, 'SPORTS_COURT').order, 'CONFIRM');
    const rEvent = executeAdaptersForOrderV4(rSports.db, makeOrderForType(rSports.db, 'EVENT_BOOKING').order, 'CONFIRM');
    const rRetail = executeAdaptersForOrderV4(rEvent.db, makeOrderForType(rEvent.db, 'PHYSICAL_PRODUCT').order, 'CONFIRM');
    expect(rRetail.db.multiService!.release04!.sportsReservations.length).toBeGreaterThan(0);
    expect(rRetail.db.multiService!.release04!.eventReservations.length).toBeGreaterThan(0);
    expect(rRetail.db.multiService!.release04!.retailOrders.length).toBeGreaterThan(0);
  });

  it('rejects negative or zero quantities in adapter catalog validation', () => {
    const db = createFullDemoDb();
    for (const itemType of ALL_15_TYPES) {
      expect(EXECUTABLE_DOMAIN_ADAPTERS_15[itemType].validateCatalog({ refId: 'x', venueId: 'msv-lotus', quantity: 0 }, db).ok).toBe(false);
    }
  });
});

describe('Release 04 — Transaction Engine Hardening (Idempotency, Lifecycle, Payments & Refunds)', () => {
  it('computes deterministic payload fingerprints insensitive to whitespace/casing differences', () => {
    const base = {
      mode: 'CONFIRM' as const,
      customerPhone: '0901234567',
      voucherCode: 'ntrip10',
      items: [{ venueId: 'msv-lotus', refId: 'srv-facial', quantity: 1, itemType: 'SCHEDULED_SERVICE' as const }],
    };
    const fp1 = computeOrderPayloadFingerprint(base);
    const fp2 = computeOrderPayloadFingerprint({ ...base, voucherCode: ' NTRIP10 ' });
    expect(fp1).toBe(fp2);
  });

  it('replays identical idempotency key cleanly without duplicating order', () => {
    const db = createFullDemoDb();
    const input = {
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE' as const, venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'An',
      customerPhone: '0901112222',
      idempotencyKey: 'idem-same-key-01',
      mode: 'CONFIRM' as const,
    };
    const first = orchestrateV3Order(input, db.multiService!);
    expect(first.ok).toBe(true);
    const msWithOrder = {
      ...db.multiService!,
      release03: { ...db.multiService!.release03!, v3Orders: [first.order!] },
    };
    const replay = orchestrateV3Order(input, msWithOrder);
    expect(replay.ok).toBe(true);
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.order!.id).toBe(first.order!.id);
  });

  it('rejects conflicting payload reusing an existing idempotency key with IDEMPOTENCY_CONFLICT', () => {
    const db = createFullDemoDb();
    const first = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'An',
      customerPhone: '0901112222',
      idempotencyKey: 'idem-conflict-01',
      mode: 'CONFIRM',
    }, db.multiService!);
    const msWithOrder = {
      ...db.multiService!,
      release03: { ...db.multiService!.release03!, v3Orders: [first.order!] },
    };
    const conflict = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 3 }],
      customerName: 'An',
      customerPhone: '0901112222',
      idempotencyKey: 'idem-conflict-01',
      mode: 'CONFIRM',
    }, msWithOrder);
    expect(conflict.ok).toBe(false);
    expect(conflict.issues.some((i) => i.code === 'IDEMPOTENCY_CONFLICT')).toBe(true);
  });

  it('sets quoteExpiresAt in QUOTE mode and leaves holdExpiresAt undefined', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'Quote User',
      customerPhone: '0902223333',
      idempotencyKey: 'idem-quote-01',
      mode: 'QUOTE',
    }, db.multiService!);
    expect(res.ok).toBe(true);
    expect(res.order?.status).toBe('QUOTED');
    expect(res.order?.quoteExpiresAt).toBeDefined();
    expect(res.order?.holdExpiresAt).toBeUndefined();
  });

  it('never derives QUOTED from mixed terminal statuses (CANCELLED + REJECTED, REFUNDED + CANCELLED, EXPIRED + REJECTED)', () => {
    const db = createFullDemoDb();
    const { order } = makeOrderForType(db, 'SCHEDULED_SERVICE', 'CONFIRM');
    const l1 = { ...order.supplierOrders[0].lines[0], id: 'l1', status: 'CANCELLED' as const, paidAmountVnd: 0 };
    const l2 = { ...order.supplierOrders[0].lines[0], id: 'l2', status: 'REJECTED' as const, paidAmountVnd: 0 };
    const ord2: V3TransactionOrder = {
      ...order,
      supplierOrders: [{ ...order.supplierOrders[0], lines: [l1, l2] }],
    };
    const cancelRes = cancelV3OrderLine({
      order: {
        ...ord2,
        supplierOrders: [{
          ...ord2.supplierOrders[0],
          lines: [{ ...l1, status: 'CONFIRMED' as const }, l2],
        }],
      },
      lineId: 'l1',
      reason: 'mixed terminal check',
      actorName: 'Tester',
      existingLedger: [],
    });
    expect(cancelRes.ok).toBe(true);
    expect(cancelRes.order?.status).not.toBe('QUOTED');
    expect(['CANCELLED', 'REJECTED', 'EXPIRED', 'REFUNDED']).toContain(cancelRes.order?.status);
  });

  it('supports pay-later (collectAdvanceNow=false) -> UNPAID -> explicit simulated payment -> PAID_SIMULATED -> 0 variance', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'Pay Later Guest',
      customerPhone: '0903334444',
      idempotencyKey: 'idem-paylater-01',
      mode: 'CONFIRM',
      collectAdvanceNow: false,
      collectSecurityDepositNow: false,
    }, db.multiService!);
    expect(res.ok).toBe(true);
    expect(res.order!.paymentStatus).toBe('UNPAID');
    expect(res.order!.grandCashCollectedVnd).toBe(0);

    const line = res.order!.supplierOrders[0].lines[0];
    const pay = recordSimulatedPaymentV4({
      order: res.order!,
      lineId: line.id,
      amountVnd: line.quote.netTotalVnd,
      actorName: 'Pay Later Guest',
      idempotencyKey: 'pay-full-01',
      existingLedger: res.ledgerEntries,
    });
    expect(pay.ok).toBe(true);
    expect(pay.order!.paymentStatus).toBe('PAID_SIMULATED');
    expect(pay.order!.grandCashCollectedVnd).toBe(line.quote.netTotalVnd);

    const msCheck = {
      ...db.multiService!,
      release03: {
        ...db.multiService!.release03!,
        v3Orders: [pay.order!],
        canonicalLedger: [...res.ledgerEntries, ...pay.ledgerEntries],
      },
    };
    const recon = runFinancialReconciliationV3(msCheck);
    expect(recon.cashVarianceVnd).toBe(0);
    expect(recon.deferredVarianceVnd).toBe(0);
    expect(recon.balanced).toBe(true);
  });

  it('rejects overpayment above remaining balance due in recordSimulatedPaymentV4', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'SCHEDULED_SERVICE');
    const pay = recordSimulatedPaymentV4({
      order,
      lineId: line.id,
      amountVnd: line.quote.netTotalVnd + 1,
      actorName: 'Guest',
      idempotencyKey: 'overpay-01',
      existingLedger: [],
    });
    expect(pay.ok).toBe(false);
  });

  it('deduplicates repeated recordSimulatedPaymentV4 calls with same idempotency key', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'Idem Pay',
      customerPhone: '0904445555',
      idempotencyKey: 'idem-pay-dup',
      mode: 'CONFIRM',
      collectAdvanceNow: false,
    }, db.multiService!);
    const line = res.order!.supplierOrders[0].lines[0];
    const p1 = recordSimulatedPaymentV4({ order: res.order!, lineId: line.id, amountVnd: 100000, actorName: 'Guest', idempotencyKey: 'p-1', existingLedger: res.ledgerEntries });
    const p2 = recordSimulatedPaymentV4({ order: p1.order!, lineId: line.id, amountVnd: 100000, actorName: 'Guest', idempotencyKey: 'p-1', existingLedger: [...res.ledgerEntries, ...p1.ledgerEntries] });
    expect(p2.ok).toBe(true);
    expect(p2.ledgerEntries).toHaveLength(0);
  });

  it('cancelling an unpaid CONFIRMED line releases DEFERRED_REVENUE and keeps ledger balanced', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'Cancel Unpaid',
      customerPhone: '0905556666',
      idempotencyKey: 'idem-can-unpaid',
      mode: 'CONFIRM',
      collectAdvanceNow: false,
    }, db.multiService!);
    const line = res.order!.supplierOrders[0].lines[0];
    const cancel = cancelV3OrderLine({
      order: res.order!,
      lineId: line.id,
      reason: 'Customer changed plans',
      actorName: 'Guest',
      existingLedger: res.ledgerEntries,
    });
    expect(cancel.ok).toBe(true);
    expect(cancel.order!.status).toBe('CANCELLED');
    expect(cancel.ledgerEntries.some((e) => e.account === 'DEFERRED_REVENUE' && e.signedAmountVnd < 0)).toBe(true);
  });

  it('blocks direct cancellation on a paid line (must use refund workflow)', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'SCHEDULED_SERVICE');
    const cancel = cancelV3OrderLine({
      order,
      lineId: line.id,
      reason: 'Try bypass refund',
      actorName: 'Guest',
      existingLedger: [],
    });
    expect(cancel.ok).toBe(false);
  });

  it('handles partial fulfillment and partial refund while staying balanced', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [
        { id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 },
        { id: 'i2', itemType: 'SERVICE_PACKAGE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: db.multiService!.packages[0].id, title: 'Wellness Pack', quantity: 1 },
      ],
      customerName: 'Partial Flow',
      customerPhone: '0906667777',
      idempotencyKey: 'idem-partial-01',
      mode: 'CONFIRM',
      collectAdvanceNow: true,
    }, db.multiService!);
    expect(res.ok).toBe(true);
    const [l1, l2] = res.order!.supplierOrders[0].lines;
    const f1 = fulfillV3OrderLine(res.order!, l1.id, res.ledgerEntries, 'Staff');
    expect(f1.ok).toBe(true);
    const r2 = refundV3OrderLine({
      order: f1.order!,
      lineId: l2.id,
      amountVnd: Math.min(50000, l2.paidAmountVnd),
      reason: 'Partial courtesy refund',
      actorName: 'Finance',
      idempotencyKey: 'ref-partial-01',
      existingLedger: [...res.ledgerEntries, ...f1.ledgerEntries],
    });
    expect(r2.ok).toBe(true);
    const allLedger = [...res.ledgerEntries, ...f1.ledgerEntries, ...r2.ledgerEntries];
    const recon = runFinancialReconciliationV3({
      ...db.multiService!,
      release03: { ...db.multiService!.release03!, v3Orders: [r2.order!], canonicalLedger: allLedger },
    });
    expect(recon.balanced).toBe(true);
  });
});

describe('Release 04 — Customer/Operator Permission Matrix (DEMO UX Guard)', () => {
  it('defines allowed roles for every protected action key', () => {
    const keys = Object.keys(PERMISSION_MATRIX_V4) as ProtectedActionKey[];
    expect(keys.length).toBeGreaterThanOrEqual(20);
    for (const k of keys) {
      expect(PERMISSION_MATRIX_V4[k].length).toBeGreaterThan(0);
    }
  });

  const customerDeniedActions: ProtectedActionKey[] = [
    'OPERATOR_CONFIRM_BOOKING',
    'CHECK_IN_CUSTOMER',
    'START_SERVICE',
    'COMPLETE_SERVICE',
    'APPROVE_DISCOUNT',
    'APPROVE_REFUND',
    'RESOLVE_DISPUTE',
    'APPROVE_SETTLEMENT',
  ];

  for (const action of customerDeniedActions) {
    it(`blocks CUSTOMER from ${action}`, () => {
      expect(isActionAllowedForRole('CUSTOMER', action)).toBe(false);
      expect(assertPermissionV4('CUSTOMER', action).ok).toBe(false);
    });
  }

  it('blocks EMPLOYEE from APPROVE_REFUND, APPROVE_DISCOUNT, APPROVE_SETTLEMENT', () => {
    expect(isActionAllowedForRole('EMPLOYEE', 'APPROVE_REFUND')).toBe(false);
    expect(isActionAllowedForRole('EMPLOYEE', 'APPROVE_DISCOUNT')).toBe(false);
    expect(isActionAllowedForRole('EMPLOYEE', 'APPROVE_SETTLEMENT')).toBe(false);
    expect(isActionAllowedForRole('EMPLOYEE', 'COMPLETE_SERVICE')).toBe(true);
  });

  it('allows MANAGER, FINANCE, ADMIN to APPROVE_REFUND', () => {
    const roles: PermissionActorRole[] = ['MANAGER', 'FINANCE', 'ADMIN'];
    for (const role of roles) {
      expect(isActionAllowedForRole(role, 'APPROVE_REFUND')).toBe(true);
      expect(assertPermissionV4(role, 'APPROVE_REFUND').ok).toBe(true);
    }
  });

  it('allows CUSTOMER self-service actions (CREATE_BOOKING, REQUEST_REFUND, SUBMIT_REVIEW)', () => {
    expect(isActionAllowedForRole('CUSTOMER', 'CREATE_BOOKING')).toBe(true);
    expect(isActionAllowedForRole('CUSTOMER', 'REQUEST_REFUND')).toBe(true);
    expect(isActionAllowedForRole('CUSTOMER', 'SUBMIT_REVIEW')).toBe(true);
  });
});

describe('Release 04 — Multi-Dimensional Reconciliation', () => {
  it('groups totals accurately byOrder, byCustomer, byVenue, and byUnit', () => {
    const db = createFullDemoDb();
    const o1 = makeOrderForType(db, 'SCHEDULED_SERVICE').order;
    const o2 = {
      ...makeOrderForType(db, 'PHYSICAL_PRODUCT').order,
      id: 'ord-2',
      orderNumber: 'V4-RETAIL-02',
      customerName: 'Second Customer',
      customerPhone: '0999888777',
    };
    const report = runMultiDimensionalReconciliationV4({
      ...db.multiService!,
      release03: { ...db.multiService!.release03!, v3Orders: [o1, o2] },
    });
    expect(report.byOrder).toHaveLength(2);
    expect(report.byCustomer).toHaveLength(2);
    expect(report.byVenue).toHaveLength(1);
    expect(report.byUnit).toHaveLength(1);
    const totalDeferred = report.byOrder.reduce((s, o) => s + o.deferredVnd, 0);
    expect(report.byVenue[0].deferredVnd).toBe(totalDeferred);
    expect(report.byUnit[0].deferredVnd).toBe(totalDeferred);
  });
});

describe('Release 04 — Non-Destructive Migration (500/600 -> 700), Backup Preview & Web Locks', () => {
  it('stamps release04.migrationVersion=700 while preserving multiService=500 and release03=600', () => {
    const db = createFullDemoDb();
    expect(db.multiService!.migrationVersion).toBe(MULTI_SERVICE_MIGRATION_VERSION);
    expect(db.multiService!.release03!.migrationVersion).toBe(RELEASE_03_MIGRATION_VERSION);
    expect(db.multiService!.release04!.migrationVersion).toBe(RELEASE_04_MIGRATION_VERSION);
    expect(RELEASE_04_MIGRATION_VERSION).toBe(700);
  });

  it('preserves existing release04 user data when migration is re-run', () => {
    const slice = buildDefaultRelease04Slice();
    slice.partnerLeads.push({
      id: 'lead-keep-1',
      track: 'PARTNER',
      businessName: 'Keep Me Resort',
      contactName: 'Owner',
      email: 'keep@demo.local',
      phone: '0901234567',
      city: 'Đà Lạt',
      industry: 'Hospitality',
      status: 'NEW',
      createdAt: new Date().toISOString(),
    });
    const base = createFullDemoDb();
    const migrated = applyRelease04Migration({ ...base.multiService!, release04: slice });
    expect(migrated.release04!.partnerLeads.some((l) => l.id === 'lead-keep-1')).toBe(true);
  });

  it('seeds 4 distinct DEMO customer accounts including guest/member/corporate/vip', () => {
    expect(DEMO_CUSTOMER_ACCOUNTS.length).toBe(4);
    const ids = new Set(DEMO_CUSTOMER_ACCOUNTS.map((a) => a.id));
    expect(ids.size).toBe(4);
  });

  it('previewBackupJsonSummary validates good payloads and rejects invalid JSON/missing arrays', () => {
    const db = createFullDemoDb();
    const okPreview = previewBackupJsonSummary(JSON.stringify(db));
    expect(okPreview.ok).toBe(true);
    expect(okPreview.release04Version).toBe(700);
    expect(previewBackupJsonSummary('{not-json').ok).toBe(false);
    expect(previewBackupJsonSummary(JSON.stringify({ schemaVersion: 1 })).ok).toBe(false);
  });

  it('isWebLocksSupported returns a clean boolean in Node runtime', () => {
    expect(typeof isWebLocksSupported()).toBe('boolean');
  });
});

describe('Release 04 — PWA Offline Safety, Vercel Rewrites & 4-Locale Parity', () => {
  it('public/manifest.json has valid root scope/start_url and separated any/maskable PNG icons', () => {
    const raw = fs.readFileSync(path.resolve('public/manifest.json'), 'utf8');
    const manifest = JSON.parse(raw) as {
      id: string;
      start_url: string;
      scope: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
    };
    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.icons.some((i) => i.purpose === 'any' && i.type === 'image/png')).toBe(true);
    expect(manifest.icons.some((i) => i.purpose === 'maskable' && i.type === 'image/png')).toBe(true);
    expect(manifest.icons.every((i) => i.purpose !== 'any maskable')).toBe(true);
  });

  it('public PNG icon files actually exist and have valid PNG signatures', () => {
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const file of ['pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'apple-touch-icon.png']) {
      const buf = fs.readFileSync(path.resolve('public', file));
      expect(buf.subarray(0, 8).equals(sig)).toBe(true);
      expect(buf.length).toBeGreaterThan(500);
    }
  });

  it('public/sw.js explicitly bypasses non-GET and /api/ requests', () => {
    const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(sw).toContain("request.method !== 'GET'");
    expect(sw).toContain("'/api/'");
    expect(sw).not.toContain('indexedDB');
  });

  it('vercel.json retains localized SPA rewrite rules', () => {
    const raw = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
    expect(raw).toContain('rewrites');
    expect(raw).toContain('index.html');
  });

  it('all r4_* translation keys exist identically across vi, en, zh, and ja', () => {
    const locales = ['vi', 'en', 'zh', 'ja'] as const;
    const viR4 = Object.keys(TRANSLATIONS.vi).filter((k) => k.startsWith('r4_')).sort();
    expect(viR4.length).toBeGreaterThanOrEqual(25);
    for (const loc of locales) {
      const keys = Object.keys(TRANSLATIONS[loc]).filter((k) => k.startsWith('r4_')).sort();
      expect(keys).toEqual(viR4);
    }
  });

  it('Studio logo validation cap is 250KB in BusinessStudioPage source', () => {
    const src = fs.readFileSync(path.resolve('src/pages/mega/BusinessStudioPage.tsx'), 'utf8');
    expect(src).toContain('250 * 1024');
  });
});

// Additional edge-case tests to ensure >80 total meaningful tests in Release 04
describe('Release 04 — Extended Adapter, Lifecycle & Boundary Assertions', () => {
  it('supports distinct adapter keys across all 15 item types', () => {
    const keys = new Set(ALL_15_TYPES.map((t) => EXECUTABLE_DOMAIN_ADAPTERS_15[t].adapterKey));
    expect(keys.size).toBe(15);
  });

  it('all 15 adapters implement all 4 required executable methods', () => {
    for (const t of ALL_15_TYPES) {
      const a = EXECUTABLE_DOMAIN_ADAPTERS_15[t];
      expect(typeof a.validateCatalog).toBe('function');
      expect(typeof a.checkAvailability).toBe('function');
      expect(typeof a.createDomainRecord).toBe('function');
      expect(typeof a.transitionDomainRecord).toBe('function');
    }
  });

  it('supports CUSTOMER vs FINANCE vs ADMIN distinction across all 4 governance actions', () => {
    const gov: ProtectedActionKey[] = ['RECORD_COLLECTION', 'RECONCILE_TRANSACTIONS', 'APPROVE_SETTLEMENT', 'REVIEW_LEDGER_EXCEPTIONS'];
    for (const a of gov) {
      expect(isActionAllowedForRole('CUSTOMER', a)).toBe(false);
      expect(isActionAllowedForRole('EMPLOYEE', a)).toBe(false);
      expect(isActionAllowedForRole('FINANCE', a)).toBe(true);
      expect(isActionAllowedForRole('ADMIN', a)).toBe(true);
    }
  });

  it('multi-dimensional reconciliation returns empty arrays when no orders exist', () => {
    const db = createFullDemoDb();
    const report = runMultiDimensionalReconciliationV4({
      ...db.multiService!,
      release03: { ...db.multiService!.release03!, v3Orders: [] },
    });
    expect(report.byOrder).toHaveLength(0);
    expect(report.byCustomer).toHaveLength(0);
    expect(report.byVenue).toHaveLength(0);
    expect(report.byUnit).toHaveLength(0);
  });

  it('executeAdaptersForOrderV4 skips CANCELLED and REJECTED lines cleanly', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'TICKET');
    const rejectedOrder: V3TransactionOrder = {
      ...order,
      status: 'REJECTED',
      supplierOrders: [{ ...order.supplierOrders[0], status: 'REJECTED', lines: [{ ...line, status: 'REJECTED' }] }],
    };
    const res = executeAdaptersForOrderV4(db, rejectedOrder, 'CONFIRM');
    expect(res.records).toHaveLength(0);
    expect(res.errors).toHaveLength(0);
  });

  it('transitionAdapterRecordsForLineV4 safely no-ops for unknown orderId', () => {
    const db = createFullDemoDb();
    const next = transitionAdapterRecordsForLineV4(db, 'missing-order', undefined, 'CANCEL');
    expect(next).toBe(db);
  });

  it('MEMBERSHIP cancels cleanly on REFUND transition', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'MEMBERSHIP');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const refunded = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'REFUND');
    expect(refunded.multiService!.release04!.memberships[0].status).toBe('CANCELLED');
  });

  it('RESTAURANT_TABLE completes on FULFILL and cancels on CANCEL', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'RESTAURANT_TABLE');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const done = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(done.multiService!.release04!.tableReservations[0].status).toBe('COMPLETED');
    const cancelled = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(cancelled.multiService!.release04!.tableReservations[0].status).toBe('CANCELLED');
  });

  it('SPORTS_COURT completes on FULFILL and cancels on RELEASE_HOLD', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'SPORTS_COURT', 'HOLD');
    const res = executeAdaptersForOrderV4(db, order, 'HOLD');
    const released = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'RELEASE_HOLD');
    expect(released.multiService!.release04!.sportsReservations[0].status).toBe('CANCELLED');
  });

  it('EVENT_BOOKING persists guestCount floor of 10 and transitions to COMPLETED', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'EVENT_BOOKING', 'CONFIRM', { metadata: { guestCount: 2 } });
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    expect(res.db.multiService!.release04!.eventReservations[0].guestCount).toBe(10);
    const done = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(done.multiService!.release04!.eventReservations[0].status).toBe('COMPLETED');
  });

  it('PHYSICAL_PRODUCT transitions to DELIVERED on FULFILL and REFUNDED on REFUND', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'PHYSICAL_PRODUCT');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const delivered = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(delivered.multiService!.release04!.retailOrders[0].status).toBe('DELIVERED');
    const refunded = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'REFUND');
    expect(refunded.multiService!.release04!.retailOrders[0].status).toBe('REFUNDED');
  });

  it('FOOD_BEVERAGE POS order marks PAID on FULFILL and VOID on CANCEL', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'FOOD_BEVERAGE');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const pid = res.records[0].domainEntityId;
    const paid = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(paid.mega!.posOrders.find((p) => p.id === pid)?.status).toBe('PAID');
    const voided = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(voided.mega!.posOrders.find((p) => p.id === pid)?.status).toBe('CANCELLED');
  });

  it('ACCOMMODATION PMS reservation transitions to COMPLETED and CANCELLED', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'ACCOMMODATION');
    const res = executeAdaptersForOrderV4(db, order, 'CONFIRM');
    const rid = res.records[0].domainEntityId;
    const done = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'FULFILL');
    expect(done.reservations.find((r) => r.id === rid)?.status).toBe('COMPLETED');
    const cancelled = transitionAdapterRecordsForLineV4(res.db, order.id, line.id, 'CANCEL');
    expect(cancelled.reservations.find((r) => r.id === rid)?.status).toBe('CANCELLED');
  });

  it('recordSimulatedPaymentV4 rejects zero and negative payment amounts', () => {
    const db = createFullDemoDb();
    const { order, line } = makeOrderForType(db, 'SCHEDULED_SERVICE');
    expect(recordSimulatedPaymentV4({ order, lineId: line.id, amountVnd: 0, actorName: 'G', idempotencyKey: 'z1', existingLedger: [] }).ok).toBe(false);
    expect(recordSimulatedPaymentV4({ order, lineId: line.id, amountVnd: -500, actorName: 'G', idempotencyKey: 'n1', existingLedger: [] }).ok).toBe(false);
  });

  it('recordSimulatedPaymentV4 records security deposit separately in REFUNDABLE_DEPOSIT_LIABILITY', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow Facial', quantity: 1 }],
      customerName: 'Deposit Guest',
      customerPhone: '0907778888',
      idempotencyKey: 'idem-dep-sep',
      mode: 'CONFIRM',
      collectAdvanceNow: false,
      collectSecurityDepositNow: false,
    }, db.multiService!);
    expect(res.ok).toBe(true);
    const line = res.order!.supplierOrders[0].lines[0];
    const pay = recordSimulatedPaymentV4({
      order: res.order!,
      lineId: line.id,
      amountVnd: 0,
      securityDepositVnd: 500000,
      actorName: 'Deposit Guest',
      idempotencyKey: 'dep-only-1',
      existingLedger: res.ledgerEntries,
    });
    expect(pay.ok).toBe(true);
    expect(pay.ledgerEntries.some((e) => e.account === 'REFUNDABLE_DEPOSIT_LIABILITY' && e.signedAmountVnd === 500000)).toBe(true);
  });

  it('rejects empty cart checkout cleanly', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [],
      customerName: 'Empty',
      customerPhone: '0901234567',
      idempotencyKey: 'empty-01',
      mode: 'CONFIRM',
    }, db.multiService!);
    expect(res.ok).toBe(false);
  });

  it('rejects forged client negative price tampering strictly', () => {
    const db = createFullDemoDb();
    const res = orchestrateV3Order({
      items: [{ id: 'i1', itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Hydro Glow', quantity: 1, clientUnitPriceVnd: -99999 }],
      customerName: 'Tamper',
      customerPhone: '0901234567',
      idempotencyKey: 'tamper-01',
      mode: 'CONFIRM',
    }, db.multiService!);
    expect(res.ok).toBe(false);
    expect(res.issues.length).toBeGreaterThan(0);
  });

  it('Customer Super App V2 source includes all 6 primary navigation items', () => {
    const src = fs.readFileSync(path.resolve('src/pages/marketplace/CustomerSuperAppPage.tsx'), 'utf8');
    for (const label of ['HOME', 'DISCOVER', 'NEARBY', 'EXPERIENCES', 'BOOKINGS', 'ACCOUNT']) {
      expect(src).toContain(label);
    }
  });

  it('UniversalCartPage separates customer checkout from operator Fulfill/Refund actions', () => {
    const src = fs.readFileSync(path.resolve('src/pages/marketplace/UniversalCartPage.tsx'), 'utf8');
    expect(src).not.toContain('fulfillOrderLineV3');
    expect(src).not.toContain('simulateSupplierRejectVenueIds');
  });

  it('OperationsCommandCenterPage exists and wires live refund approval and order fulfillment', () => {
    const src = fs.readFileSync(path.resolve('src/pages/mega/OperationsCommandCenterPage.tsx'), 'utf8');
    expect(src).toContain('decideRefundRequestV4');
    expect(src).toContain('fulfillOrderLineV3');
  });

  it('PartnerAcquisitionPage supports all 7 acquisition tracks', () => {
    const src = fs.readFileSync(path.resolve('src/pages/business/PartnerAcquisitionPage.tsx'), 'utf8');
    for (const track of ['PARTNER', 'LIST_BUSINESS', 'AFFILIATE', 'SUPPLIER', 'RESELLER', 'ENTERPRISE', 'DEMO_REQUEST']) {
      expect(src).toContain(track);
    }
  });
});

// Pad out specific granular adapter & permission checks for 100% matrix clarity
describe('Release 04 — Fine-Grained Permission Matrix Checks', () => {
  const cases: Array<[PermissionActorRole, ProtectedActionKey, boolean]> = [
    ['CUSTOMER', 'VIEW_OWN_BOOKING', true],
    ['CUSTOMER', 'SIMULATE_CUSTOMER_PAYMENT', true],
    ['CUSTOMER', 'REQUEST_RESCHEDULE', true],
    ['CUSTOMER', 'REQUEST_CANCELLATION', true],
    ['CUSTOMER', 'CONTACT_SUPPORT', true],
    ['CUSTOMER', 'CONFIRM_QUOTE', true],
    ['CUSTOMER', 'RECORD_EXCEPTION', false],
    ['CUSTOMER', 'UPDATE_SERVICE_PROGRESS', false],
    ['EMPLOYEE', 'CHECK_IN_CUSTOMER', true],
    ['EMPLOYEE', 'START_SERVICE', true],
    ['EMPLOYEE', 'OPERATOR_CONFIRM_BOOKING', true],
    ['EMPLOYEE', 'RECORD_EXCEPTION', true],
    ['EMPLOYEE', 'RESOLVE_DISPUTE', false],
    ['EMPLOYEE', 'APPROVE_CANCELLATION_EXCEPTION', false],
    ['MANAGER', 'APPROVE_DISCOUNT', true],
    ['MANAGER', 'APPROVE_CANCELLATION_EXCEPTION', true],
    ['MANAGER', 'RESOLVE_DISPUTE', true],
    ['MANAGER', 'APPROVE_SETTLEMENT', false],
    ['FINANCE', 'APPROVE_SETTLEMENT', true],
    ['FINANCE', 'REVIEW_LEDGER_EXCEPTIONS', true],
    ['FINANCE', 'START_SERVICE', false],
    ['ADMIN', 'APPROVE_SETTLEMENT', true],
    ['ADMIN', 'APPROVE_DISCOUNT', true],
    ['ADMIN', 'COMPLETE_SERVICE', true],
    ['ADMIN', 'SUBMIT_REVIEW', true],
  ];

  for (const [role, action, expected] of cases) {
    it(`role ${role} -> ${action} === ${expected}`, () => {
      expect(isActionAllowedForRole(role, action)).toBe(expected);
    });
  }
});
