import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import { applyV132Migration } from '../data/seeds/v132Seed';
import { applyV140Migration } from '../data/seeds/v140Seed';
import { applyV180Migration } from '../data/seeds/v180Seed';
import { applyMultiServiceMigration } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration } from '../data/seeds/release03Seed';
import { applyRelease04Migration } from '../data/seeds/release04Seed';
import { applyRelease05Migration } from '../data/seeds/release05Seed';
import type { DemoDatabase } from '../types/domain';
import {
  allocateResourceHoldOrBooking,
  checkAccommodationDateRangeAvailability,
  checkResourceIntervalAvailability,
  computePeakConcurrentUsage,
  confirmHeldAllocation,
  findCalendarConflictsAndExpiredHolds,
  isValidIanaTimeZone,
  rescheduleCalendarAllocation,
  resolveAuthoritativeCapacity,
} from '../services/universalResourceCalendar';
import { validateAndResolveStrictInterval } from '../services/domainAdaptersV4';
import { validateDomainTransitionV5 } from '../services/domainStateMachineV5';
import {
  appendMidVisitAddonToBill,
  applySupplierRejectionWithAlternative,
  buildPrintableItinerarySummary,
  buildSmartVisitPlansV3,
  generatePreparationTasksFromLines,
  orchestrateMultiSupplierItinerary,
  syncPreparationTasksOnCancel,
  syncPreparationTasksOnReschedule,
  transitionPreparationTaskStatus,
} from '../services/operationsAndVisitServiceV6';

function createInitialDemoDatabase(): DemoDatabase {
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

const BASE_NOW = '2026-12-22T08:00:00.000Z';

describe('Mega Release 06 — CI Recovery & Canonical Package Manager', () => {
  it('commits bun.lock as canonical lockfile with no mixed package-lock.json', () => {
    expect(existsSync(resolve(process.cwd(), 'bun.lock'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'package-lock.json'))).toBe(false);
  });

  it('configures GitHub Actions CI to use Bun frozen lockfile instead of npm ci', () => {
    const ciYml = readFileSync(resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
    expect(ciYml).toContain('oven-sh/setup-bun@v2');
    expect(ciYml).toContain('bun install --frozen-lockfile');
    expect(ciYml).toContain('bun run test:e2e');
    expect(ciYml).not.toContain('npm ci');
    expect(ciYml).not.toContain("cache: 'npm'");
  });

  it('aligns playwright.config.ts webServer command with Bun', () => {
    const pw = readFileSync(resolve(process.cwd(), 'playwright.config.ts'), 'utf8');
    expect(pw).toContain('bun run preview');
    expect(pw).not.toContain('npm run preview');
  });
});

describe('Mega Release 06 — Sweep-Line Peak Concurrent Capacity Engine', () => {
  it('allows adjacent bookings via sweep-line peak concurrency (prompt example: cap=2, A=09-10 qty 1, B=10-11 qty 1, new=09-11 qty 1)', () => {
    const db0 = createInitialDemoDatabase();
    const resA = allocateResourceHoldOrBooking(db0, {
      resourceId: 'eq-pool-r6',
      resourceKind: 'EQUIPMENT',
      supplierId: 'sup-r6',
      venueId: 'msv-lotus',
      startAt: '2026-12-23T09:00:00.000Z',
      endAt: '2026-12-23T10:00:00.000Z',
      quantity: 1,
      capacity: 2,
      mode: 'CONFIRM',
      sourceTxnType: 'EQUIPMENT_RENTAL',
      sourceTxnId: 'txn-a',
      sourceLineId: 'l-a',
      nowIso: BASE_NOW,
    });
    expect(resA.ok).toBe(true);

    const resB = allocateResourceHoldOrBooking(resA.db, {
      resourceId: 'eq-pool-r6',
      resourceKind: 'EQUIPMENT',
      supplierId: 'sup-r6',
      venueId: 'msv-lotus',
      startAt: '2026-12-23T10:00:00.000Z',
      endAt: '2026-12-23T11:00:00.000Z',
      quantity: 1,
      capacity: 2,
      mode: 'CONFIRM',
      sourceTxnType: 'EQUIPMENT_RENTAL',
      sourceTxnId: 'txn-b',
      sourceLineId: 'l-b',
      nowIso: BASE_NOW,
    });
    expect(resB.ok).toBe(true);

    const check = checkResourceIntervalAvailability(resB.db, {
      resourceId: 'eq-pool-r6',
      resourceKind: 'EQUIPMENT',
      supplierId: 'sup-r6',
      startAt: '2026-12-23T09:00:00.000Z',
      endAt: '2026-12-23T11:00:00.000Z',
      quantity: 1,
      capacity: 2,
      nowIso: BASE_NOW,
    });
    expect(check.hasConflict).toBe(false);
    expect(check.usedQty).toBe(1);
    expect(check.availableQty).toBe(1);

    const resC = allocateResourceHoldOrBooking(resB.db, {
      resourceId: 'eq-pool-r6',
      resourceKind: 'EQUIPMENT',
      supplierId: 'sup-r6',
      venueId: 'msv-lotus',
      startAt: '2026-12-23T09:00:00.000Z',
      endAt: '2026-12-23T11:00:00.000Z',
      quantity: 1,
      capacity: 2,
      mode: 'CONFIRM',
      sourceTxnType: 'EQUIPMENT_RENTAL',
      sourceTxnId: 'txn-c',
      sourceLineId: 'l-c',
      nowIso: BASE_NOW,
    });
    expect(resC.ok).toBe(true);

    // Adjacent bookings MUST NOT be falsely reported as a calendar conflict
    const scan = findCalendarConflictsAndExpiredHolds(resC.db, { venueId: 'msv-lotus' }, BASE_NOW);
    expect(scan.conflicts.some((c) => c.resourceId === 'eq-pool-r6')).toBe(false);

    // Adding another overlapping booking during 09:30-10:30 MUST fail (peak would become 3/2)
    const overflow = allocateResourceHoldOrBooking(resC.db, {
      resourceId: 'eq-pool-r6',
      resourceKind: 'EQUIPMENT',
      supplierId: 'sup-r6',
      venueId: 'msv-lotus',
      startAt: '2026-12-23T09:30:00.000Z',
      endAt: '2026-12-23T10:30:00.000Z',
      quantity: 1,
      capacity: 2,
      mode: 'CONFIRM',
      sourceTxnType: 'EQUIPMENT_RENTAL',
      sourceTxnId: 'txn-overflow',
      sourceLineId: 'l-over',
      nowIso: BASE_NOW,
    });
    expect(overflow.ok).toBe(false);
    expect(overflow.conflict?.usedQty).toBe(2);
  });

  it('processes END events strictly before START events at identical timestamps', () => {
    const t0 = Date.parse('2026-12-23T09:00:00.000Z');
    const t1 = Date.parse('2026-12-23T10:00:00.000Z');
    const t2 = Date.parse('2026-12-23T11:00:00.000Z');
    const peak = computePeakConcurrentUsage(
      [
        { id: 'a', startMs: t0, endMs: t1, quantity: 3 },
        { id: 'b', startMs: t1, endMs: t2, quantity: 3 },
      ],
      t0,
      t2
    );
    expect(peak.peakConcurrentQty).toBe(3);
  });

  it('prevents client metadata from inflating authoritative serialized/default capacity', () => {
    const db = createInitialDemoDatabase();
    const veh = resolveAuthoritativeCapacity(db, {
      resourceId: 'any-veh',
      resourceKind: 'VEHICLE',
      clientSuppliedCapacity: 99,
    });
    expect(veh.capacity).toBe(1);
    expect(veh.source).toBe('SERIALIZED_UNIT');

    const eq = resolveAuthoritativeCapacity(db, {
      resourceId: 'non-canonical-eq',
      resourceKind: 'EQUIPMENT',
      clientSuppliedCapacity: 999,
    });
    expect(eq.capacity).toBe(15); // Capped at safe default, never inflated to 999
  });

  it('deduplicates mirrored calendar entries when computing accommodation room availability', () => {
    const db = createInitialDemoDatabase();
    const propId = db.properties[0]?.id;
    const rtId = db.roomTypes.find((r) => r.propertyId === propId)?.id;
    expect(propId && rtId).toBeTruthy();

    const baseAvail = checkAccommodationDateRangeAvailability(db, {
      propertyId: propId!,
      roomTypeId: rtId!,
      arrivalDate: '2027-02-10',
      departureDate: '2027-02-12',
      quantity: 1,
      nowIso: BASE_NOW,
    });
    expect(baseAvail.ok).toBe(true);

    // Mirror an existing ACTIVE reservation ID into calendarEntries — MUST NOT double count
    const existingRes = db.reservations.find(
      (r) =>
        r.propertyId === propId &&
        r.roomTypeId === rtId &&
        r.status !== 'CANCELLED' &&
        r.status !== 'NO_SHOW' &&
        r.status !== 'COMPLETED' &&
        r.status !== 'CHECKED_OUT'
    );
    if (existingRes && db.multiService) {
      const mirroredDb = allocateResourceHoldOrBooking(db, {
        resourceId: existingRes.roomTypeId,
        resourceKind: 'ROOM',
        supplierId: propId!,
        venueId: propId!,
        propertyId: propId!,
        startAt: `${existingRes.arrivalDate}T14:00:00.000Z`,
        endAt: `${existingRes.departureDate}T12:00:00.000Z`,
        quantity: 1,
        capacity: 10,
        mode: 'CONFIRM',
        sourceTxnType: 'PMS_RESERVATION',
        sourceTxnId: existingRes.id,
        sourceLineId: 'mirror-1',
        nowIso: BASE_NOW,
      });
      const r1 = checkAccommodationDateRangeAvailability(db, {
        propertyId: propId!,
        roomTypeId: rtId!,
        arrivalDate: existingRes.arrivalDate,
        departureDate: existingRes.departureDate,
        quantity: 1,
        nowIso: BASE_NOW,
      });
      const r2 = checkAccommodationDateRangeAvailability(mirroredDb.db, {
        propertyId: propId!,
        roomTypeId: rtId!,
        arrivalDate: existingRes.arrivalDate,
        departureDate: existingRes.departureDate,
        quantity: 1,
        nowIso: BASE_NOW,
      });
      expect(r2.reservedRooms).toBe(r1.reservedRooms);
    }
  });
});

describe('Mega Release 06 — Strict Date, Time, Timezone & Quantity Validation', () => {
  it('rejects malformed dates, end <= start, invalid timezones, non-integer quantities, and past bookings', () => {
    expect(
      validateAndResolveStrictInterval({ scheduledStartAt: 'not-a-date', scheduledEndAt: '2026-12-23T12:00:00Z' }, { nowIso: BASE_NOW }).ok
    ).toBe(false);
    expect(
      validateAndResolveStrictInterval({ scheduledStartAt: '2026-12-23T12:00:00Z', scheduledEndAt: '2026-12-23T10:00:00Z' }, { nowIso: BASE_NOW }).code
    ).toBe('INVALID_INTERVAL');
    expect(
      validateAndResolveStrictInterval({ scheduledStartAt: '2026-12-23T10:00:00Z', scheduledEndAt: '2026-12-23T12:00:00Z', timeZone: 'Mars/Olympus' }, { nowIso: BASE_NOW }).code
    ).toBe('INVALID_TIMEZONE');
    expect(
      validateAndResolveStrictInterval({ scheduledStartAt: '2026-12-23T10:00:00Z', scheduledEndAt: '2026-12-23T12:00:00Z', quantity: 1.5 }, { nowIso: BASE_NOW }).code
    ).toBe('INVALID_QUANTITY');
    expect(
      validateAndResolveStrictInterval({ scheduledStartAt: '2026-12-21T10:00:00Z', scheduledEndAt: '2026-12-21T12:00:00Z' }, { nowIso: BASE_NOW, allowPast: false }).code
    ).toBe('PAST_BOOKING');
  });

  it('supports midnight crossings and valid IANA timezone conversions', () => {
    expect(isValidIanaTimeZone('Asia/Ho_Chi_Minh')).toBe(true);
    expect(isValidIanaTimeZone('Asia/Tokyo')).toBe(true);
    expect(isValidIanaTimeZone('Invalid/Zone')).toBe(false);

    const midnight = validateAndResolveStrictInterval(
      {
        scheduledStartAt: '2026-12-23T23:00:00+07:00',
        scheduledEndAt: '2026-12-24T02:00:00+07:00',
        timeZone: 'Asia/Ho_Chi_Minh',
        quantity: 2,
      },
      { nowIso: BASE_NOW, allowPast: false }
    );
    expect(midnight.ok).toBe(true);
    expect(Date.parse(midnight.endAt!) - Date.parse(midnight.startAt!)).toBe(3 * 3600 * 1000);
  });
});

describe('Mega Release 06 — Hold Lifecycle, Idempotency, Safe Reschedule & Actor Guards', () => {
  it('enforces HELD -> CONFIRMED without double-allocation and rejects expired holds', () => {
    const db0 = createInitialDemoDatabase();
    const held = allocateResourceHoldOrBooking(db0, {
      resourceId: 'room-spa-r6',
      resourceKind: 'TREATMENT_ROOM',
      supplierId: 'sup-spa',
      venueId: 'msv-lotus',
      startAt: '2026-12-24T10:00:00.000Z',
      endAt: '2026-12-24T11:00:00.000Z',
      quantity: 1,
      capacity: 1,
      mode: 'HOLD',
      holdExpiresAt: '2026-12-22T08:15:00.000Z',
      sourceTxnType: 'SCHEDULED_SERVICE',
      sourceTxnId: 'txn-hold-r6',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });
    expect(held.ok).toBe(true);

    // Reject expired confirmation
    const expiredConfirm = confirmHeldAllocation(held.db, {
      sourceTxnId: 'txn-hold-r6',
      nowIso: '2026-12-22T08:30:00.000Z',
    });
    expect(expiredConfirm.ok).toBe(false);

    // Valid confirmation before expiry succeeds & does NOT double-allocate
    const validConfirm = confirmHeldAllocation(held.db, {
      sourceTxnId: 'txn-hold-r6',
      nowIso: '2026-12-22T08:05:00.000Z',
    });
    expect(validConfirm.ok).toBe(true);
    expect(validConfirm.confirmedCount).toBe(1);
    expect(validConfirm.entries[0].status).toBe('CONFIRMED');
  });

  it('rejects conflicting reuse of same allocation key while allowing exact idempotent retry', () => {
    const db0 = createInitialDemoDatabase();
    const first = allocateResourceHoldOrBooking(db0, {
      resourceId: 'court-r6-1',
      resourceKind: 'SPORTS_COURT',
      supplierId: 'sup-sport',
      venueId: 'msv-lotus',
      startAt: '2026-12-25T14:00:00.000Z',
      endAt: '2026-12-25T15:00:00.000Z',
      quantity: 1,
      capacity: 4,
      mode: 'CONFIRM',
      sourceTxnType: 'SPORTS_COURT',
      sourceTxnId: 'txn-idem-r6',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });
    expect(first.ok).toBe(true);

    const retrySame = allocateResourceHoldOrBooking(first.db, {
      resourceId: 'court-r6-1',
      resourceKind: 'SPORTS_COURT',
      supplierId: 'sup-sport',
      venueId: 'msv-lotus',
      startAt: '2026-12-25T14:00:00.000Z',
      endAt: '2026-12-25T15:00:00.000Z',
      quantity: 1,
      capacity: 4,
      mode: 'CONFIRM',
      sourceTxnType: 'SPORTS_COURT',
      sourceTxnId: 'txn-idem-r6',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });
    expect(retrySame.ok).toBe(true);
    expect(retrySame.duplicate).toBe(true);

    const retryConflict = allocateResourceHoldOrBooking(first.db, {
      resourceId: 'court-r6-1',
      resourceKind: 'SPORTS_COURT',
      supplierId: 'sup-sport',
      venueId: 'msv-lotus',
      startAt: '2026-12-25T16:00:00.000Z',
      endAt: '2026-12-25T17:00:00.000Z',
      quantity: 2,
      capacity: 4,
      mode: 'CONFIRM',
      sourceTxnType: 'SPORTS_COURT',
      sourceTxnId: 'txn-idem-r6',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });
    expect(retryConflict.ok).toBe(false);
  });

  it('preserves original booking when reschedule fails due to conflict', () => {
    const db0 = createInitialDemoDatabase();
    const b1 = allocateResourceHoldOrBooking(db0, {
      resourceId: 'veh-r6-1',
      resourceKind: 'VEHICLE',
      supplierId: 'sup-fleet',
      venueId: 'msv-lotus',
      startAt: '2026-12-26T08:00:00.000Z',
      endAt: '2026-12-26T10:00:00.000Z',
      quantity: 1,
      capacity: 1,
      mode: 'CONFIRM',
      sourceTxnType: 'VEHICLE_RENTAL',
      sourceTxnId: 'txn-r1',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });
    const b2 = allocateResourceHoldOrBooking(b1.db, {
      resourceId: 'veh-r6-1',
      resourceKind: 'VEHICLE',
      supplierId: 'sup-fleet',
      venueId: 'msv-lotus',
      startAt: '2026-12-26T12:00:00.000Z',
      endAt: '2026-12-26T14:00:00.000Z',
      quantity: 1,
      capacity: 1,
      mode: 'CONFIRM',
      sourceTxnType: 'VEHICLE_RENTAL',
      sourceTxnId: 'txn-r2',
      sourceLineId: 'l1',
      nowIso: BASE_NOW,
    });

    const failedMove = rescheduleCalendarAllocation(b2.db, {
      sourceTxnId: 'txn-r1',
      sourceLineId: 'l1',
      resourceId: 'veh-r6-1',
      newStartAt: '2026-12-26T12:30:00.000Z',
      newEndAt: '2026-12-26T13:30:00.000Z',
      nowIso: BASE_NOW,
    });
    expect(failedMove.ok).toBe(false);
    // Original booking r1 remains untouched at 08:00-10:00
    const kept = failedMove.db.multiService?.release05?.calendarEntries.find((e) => e.sourceTxnId === 'txn-r1');
    expect(kept?.startAt).toBe('2026-12-26T08:00:00.000Z');
    expect(kept?.status).toBe('CONFIRMED');
  });

  it('rejects omitted actor role when requireExplicitActor is enabled instead of escalating to ADMIN', () => {
    const check = validateDomainTransitionV5({
      itemType: 'ACCOMMODATION',
      currentStatus: 'CONFIRMED',
      action: 'REFUND',
      requireExplicitActor: true,
    });
    expect(check.ok).toBe(false);
    expect(check.code).toBe('MISSING_ACTOR_CONTEXT');
  });
});

describe('Mega Release 06 — Visit Builder V3, Prep Tasks, Combined Bill & Multi-Supplier Orchestration', () => {
  it('builds recommended + alternative multi-service schedules respecting strategy and parallel tags', () => {
    const res = buildSmartVisitPlansV3({
      participants: [{ id: 'p1', name: 'An' }, { id: 'p2', name: 'Binh' }],
      arrivalStartAt: '2026-12-23T09:00:00.000Z',
      strategy: 'PREFERRED_STAFF',
      lines: [
        {
          lineId: 'l1',
          serviceId: 's-hair',
          serviceName: 'Hair Wash',
          participantId: 'p1',
          durationMinutes: 45,
          priceVnd: 250000,
          preferredStaffId: 'st-2',
          availableStaffIds: ['st-1', 'st-2'],
          availableRoomIds: ['r-1'],
          compatibilityTag: 'WASH',
          allowSimultaneousWithTags: ['MASK'],
        },
        {
          lineId: 'l2',
          serviceId: 's-mask',
          serviceName: 'Hydra Mask',
          participantId: 'p1',
          durationMinutes: 30,
          priceVnd: 350000,
          availableStaffIds: ['st-3'],
          availableRoomIds: ['r-1'],
          compatibilityTag: 'MASK',
          allowSimultaneousWithTags: ['WASH'],
        },
        {
          lineId: 'l3',
          serviceId: 's-massage',
          serviceName: 'Couple Massage',
          participantId: 'p2',
          durationMinutes: 60,
          priceVnd: 650000,
          availableStaffIds: ['st-4'],
          availableRoomIds: ['r-2'],
        },
      ],
    });
    expect(res.ok).toBe(true);
    expect(res.recommended?.preferredStaffMatches).toBe(1);
    expect(res.alternative).toBeDefined();
    expect(res.recommended?.totalVnd).toBe(1250000);
  });

  it('tracks preparation task lifecycle, reschedule sync, and preserves delivered tasks on cancel', () => {
    const tasks = generatePreparationTasksFromLines(
      'ord-r6',
      [
        { lineId: 'l-coffee', venueId: 'v1', itemType: 'FOOD_BEVERAGE', title: 'Salted Coffee', dueAt: '2026-12-23T10:00:00Z' },
        { lineId: 'l-spa', venueId: 'v1', itemType: 'SCHEDULED_SERVICE', title: 'Aroma Spa', dueAt: '2026-12-23T11:00:00Z' },
      ],
      BASE_NOW
    );
    expect(tasks[0].station).toBe('COFFEE_BAR');
    expect(tasks[1].station).toBe('TREATMENT_ROOM');

    // Move coffee task all the way to DELIVERED
    let t0 = tasks[0];
    for (const st of ['ASSIGNED', 'IN_PROGRESS', 'READY', 'DELIVERED'] as const) {
      const step = transitionPreparationTaskStatus(t0, st, 'barista-1', BASE_NOW);
      expect(step.ok).toBe(true);
      t0 = step.task;
    }

    // Reschedule spa task
    const moved = syncPreparationTasksOnReschedule([t0, tasks[1]], 'ord-r6', 'l-spa', '2026-12-23T14:00:00Z', BASE_NOW);
    expect(moved[1].dueAt).toBe('2026-12-23T14:00:00Z');
    // Delivered coffee task stays untouched
    expect(moved[0].dueAt).toBe('2026-12-23T10:00:00Z');

    // Cancel order: unfulfilled spa task cancels, delivered coffee remains in audit trail
    const afterCancel = syncPreparationTasksOnCancel(moved, 'ord-r6', undefined, BASE_NOW);
    expect(afterCancel[0].status).toBe('DELIVERED');
    expect(afterCancel[1].status).toBe('CANCELLED');
  });

  it('appends mid-visit add-ons idempotently to combined bill without duplicating order', () => {
    const bill = {
      parentOrderId: 'ord-visit-1',
      currency: 'VND' as const,
      lines: [
        { id: 'base', title: 'Table Pre-order', quantity: 1, unitPriceVnd: 200000, totalVnd: 200000, source: 'INITIAL_BOOKING' as const, addedAt: BASE_NOW },
      ],
      subtotalVnd: 200000,
      paidVnd: 200000,
      outstandingVnd: 0,
      updatedAt: BASE_NOW,
    };
    const a1 = appendMidVisitAddonToBill(bill, { idempotencyKey: 'add-1', title: 'Extra Latte', quantity: 2, unitPriceVnd: 55000 }, BASE_NOW);
    expect(a1.ok).toBe(true);
    expect(a1.bill.parentOrderId).toBe('ord-visit-1');
    expect(a1.bill.subtotalVnd).toBe(310000);
    expect(a1.bill.outstandingVnd).toBe(110000);

    const dup = appendMidVisitAddonToBill(a1.bill, { idempotencyKey: 'add-1', title: 'Extra Latte', quantity: 2, unitPriceVnd: 55000 }, BASE_NOW);
    expect(dup.duplicate).toBe(true);
    expect(dup.bill.lines).toHaveLength(2);
  });

  it('orchestrates multi-supplier itinerary with DEMO transfer assumptions and never silently replaces rejected lines', () => {
    const items = [
      {
        lineId: 'it-1',
        supplierId: 'sup-hotel',
        supplierName: 'Sea Hotel',
        itemType: 'ACCOMMODATION' as const,
        title: 'Deluxe Room',
        participantIds: ['p1'],
        startAt: '2026-12-23T08:00:00.000Z',
        endAt: '2026-12-23T10:00:00.000Z',
        priceVnd: 1200000,
        status: 'CONFIRMED' as const,
      },
      {
        lineId: 'it-2',
        supplierId: 'sup-spa',
        supplierName: 'Lotus Spa',
        itemType: 'SCHEDULED_SERVICE' as const,
        title: 'Aroma Therapy',
        participantIds: ['p1'],
        startAt: '2026-12-23T10:10:00.000Z', // Only 10m gap < 25m DEMO transfer assumption!
        endAt: '2026-12-23T11:30:00.000Z',
        priceVnd: 600000,
        status: 'PENDING_CONFIRMATION' as const,
      },
    ];
    const orch = orchestrateMultiSupplierItinerary('trip-r6', items, 1800000);
    expect(orch.reconciliationBalanced).toBe(true);
    expect(orch.travelTimeAssumptions[0].isDemoAssumption).toBe(true);
    expect(orch.participantConflicts.some((c) => c.includes('travel buffer'))).toBe(true);

    // Partial rejection with unapproved alternative MUST NOT silently replace title/price
    const proposed = applySupplierRejectionWithAlternative(items, {
      supplierId: 'sup-spa',
      lineId: 'it-2',
      alternative: { altTitle: 'Evening Spa', altStartAt: '2026-12-23T18:00:00.000Z', altEndAt: '2026-12-23T19:30:00.000Z', altPriceVnd: 650000 },
      customerApproved: false,
    });
    expect(proposed[1].status).toBe('ALTERNATIVE_PROPOSED');
    expect(proposed[1].title).toBe('Aroma Therapy');

    // Approved alternative applies cleanly
    const approved = applySupplierRejectionWithAlternative(items, {
      supplierId: 'sup-spa',
      lineId: 'it-2',
      alternative: { altTitle: 'Evening Spa', altStartAt: '2026-12-23T18:00:00.000Z', altEndAt: '2026-12-23T19:30:00.000Z', altPriceVnd: 650000 },
      customerApproved: true,
    });
    expect(approved[1].status).toBe('CONFIRMED');
    expect(approved[1].title).toBe('Evening Spa');

    const printable = buildPrintableItinerarySummary(orchestrateMultiSupplierItinerary('trip-r6', approved));
    expect(printable).toContain('NTRIP PRO — DEMO ITINERARY SUMMARY');
    expect(printable).toContain('Evening Spa');
  });
});
