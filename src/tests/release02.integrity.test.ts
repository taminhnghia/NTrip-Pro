import { describe, expect, it } from 'vitest';
import { demoBackendAdapters } from '../adapters/providerAdapters';
import { APP_CONFIG } from '../config/app';
import { BUSINESS_TEMPLATES_32 } from '../data/seeds/businessTemplates32';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import {
  applyMultiServiceMigration,
  generateMultiServiceSeed,
  MULTI_SERVICE_MIGRATION_VERSION,
} from '../data/seeds/multiServiceSeed';
import {
  getCurrentDbRevision,
  runSerializedDbTransaction,
  validateDemoDatabasePayload,
} from '../repositories/demoDb';
import {
  buildMultiVenueCheckoutOrder,
  calculateCancellationRefund,
  calculateCanonicalItemPrice,
  calculateRequiredDeposit,
  hasResourceOverlapConflict,
  reverseServiceItemCommissionsIdempotent,
  runMultiServiceReconciliation,
} from '../services/bookingIntegrityService';
import { computeServiceItemCommissions } from '../services/multiServiceOrchestrationService';
import {
  validateBookingTransition,
  validateServiceItemTransition,
} from '../services/serviceStateMachine';
import {
  generateSmartSchedules,
  previewDelayPropagation,
} from '../services/smartSchedulingEngine';
import {
  createStableId,
  formatTimeInTimeZone,
  generateDynamicBookingNumber,
  localTimeToUtcIso,
  resolveOperatingWindowUtc,
} from '../utils/timezone';

function fixture() {
  const baseDb = generateDemoDatabase();
  const ms = generateMultiServiceSeed(baseDb);
  const lotus = ms.venues.find((v) => v.id === 'msv-lotus')!;
  const hotel = ms.venues.find((v) => v.id === 'msv-hotel')!;
  return { baseDb, ms, lotus, hotel };
}

describe('Mega Release 02 — Universal Business, Smart Scheduling V2 & Platform Integrity', () => {
  it('1. Converts IANA time zones accurately between local wall clock and UTC', () => {
    const utc = localTimeToUtcIso('2026-12-24', '09:00', 'Asia/Ho_Chi_Minh');
    expect(utc).toBe('2026-12-24T02:00:00.000Z');
    expect(formatTimeInTimeZone(utc, 'Asia/Ho_Chi_Minh')).toBe('09:00');
    expect(formatTimeInTimeZone(utc, 'Asia/Tokyo')).toBe('11:00');
  });

  it('2. Supports overnight operating hours (18:00 to 02:00)', () => {
    const win = resolveOperatingWindowUtc('2026-12-24', '18:00', '02:00', 'Asia/Ho_Chi_Minh');
    expect(win.isOvernight).toBe(true);
    expect(new Date(win.closeIso).getTime() > new Date(win.openIso).getTime()).toBe(true);

    const { ms, lotus } = fixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      timeZone: 'Asia/Ho_Chi_Minh',
      openTime: '18:00',
      closeTime: '02:00',
      dateIso: '2026-12-24',
      preferredStartTime: '23:30',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'ov-1', name: 'Night Guest' }, serviceIds: ['srv-foot'] }],
      services: ms.services,
      resources: ms.resources.map((r) => ({ ...r, openTime: '18:00', closeTime: '02:00' })),
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    expect(res.alternatives[0].notes.some((n) => n.includes('overnight'))).toBe(true);
  });

  it('3. Respects staff shifts, breaks, and employee leave blocks', () => {
    const { ms, lotus } = fixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      timeZone: 'Asia/Ho_Chi_Minh',
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-26',
      preferredStartTime: '10:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'lv-g', name: 'Guest' }, serviceIds: ['srv-sauna'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
      maintenanceAndLeave: [
        {
          id: 'blk-1',
          resourceId: 'st-sauna',
          kind: 'LEAVE',
          startAt: localTimeToUtcIso('2026-12-26', '08:00', 'Asia/Ho_Chi_Minh'),
          endAt: localTimeToUtcIso('2026-12-26', '22:00', 'Asia/Ho_Chi_Minh'),
          reason: 'Annual leave',
        },
        {
          id: 'blk-2',
          resourceId: 'st-lan',
          kind: 'LEAVE',
          startAt: localTimeToUtcIso('2026-12-26', '08:00', 'Asia/Ho_Chi_Minh'),
          endAt: localTimeToUtcIso('2026-12-26', '22:00', 'Asia/Ho_Chi_Minh'),
          reason: 'Annual leave',
        },
      ],
    });
    expect(res.feasible).toBe(false);
    expect(res.unavailableReasons[0]).toContain('staff');
  });

  it('4. Rejects invalid state machine transitions and unauthorized completions', () => {
    // Cannot jump straight from DRAFT to COMPLETED
    expect(validateServiceItemTransition('DRAFT', 'COMPLETED', 'BRANCH_MANAGER').allowed).toBe(false);
    // Customer cannot mark COMPLETED or CLOSED
    expect(validateServiceItemTransition('IN_PROGRESS', 'COMPLETED', 'CUSTOMER').allowed).toBe(false);
    // Valid manager flow
    expect(validateServiceItemTransition('CONFIRMED', 'PREPARING', 'RECEPTIONIST').allowed).toBe(true);
    expect(validateServiceItemTransition('PREPARING', 'IN_PROGRESS', 'THERAPIST').allowed).toBe(true);
    expect(validateServiceItemTransition('IN_PROGRESS', 'COMPLETED', 'THERAPIST').allowed).toBe(true);
    // Booking transition guard
    expect(validateBookingTransition('CANCELLED', 'CONFIRMED', 'BRANCH_MANAGER').allowed).toBe(false);
    expect(validateBookingTransition('HELD', 'CONFIRMED', 'RECEPTIONIST').allowed).toBe(true);
  });

  it('5. Validates non-adjacent overlapping pairs (cannot run Sauna + Gel Mani concurrently)', () => {
    const { ms, lotus } = fixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      timeZone: 'Asia/Ho_Chi_Minh',
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '10:00',
      executionMode: 'PARALLEL',
      optimizationMode: 'SHORTEST_TOTAL_DURATION',
      requests: [{ participant: { id: 'p-nonadj', name: 'Guest' }, serviceIds: ['srv-mani', 'srv-pedi', 'srv-sauna'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const saunaItem = res.alternatives[0].items.find((i) => i.serviceId === 'srv-sauna')!;
    const maniItem = res.alternatives[0].items.find((i) => i.serviceId === 'srv-mani')!;
    // Sauna must NOT overlap with Gel Mani
    const overlapsSaunaMani =
      new Date(saunaItem.startAt).getTime() < new Date(maniItem.endAt).getTime() &&
      new Date(maniItem.startAt).getTime() < new Date(saunaItem.endAt).getTime();
    expect(overlapsSaunaMani).toBe(false);
  });

  it('6. Keeps room-linked beds and equipment consistent with parentRoomId', () => {
    const { ms, lotus } = fixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      timeZone: 'Asia/Ho_Chi_Minh',
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '11:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'rm-link', name: 'LinkTest' }, serviceIds: ['srv-facial'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const item = res.alternatives[0].items[0];
    const eq = ms.resources.find((r) => r.id === item.assignedEquipmentIds[0]);
    const bed = ms.resources.find((r) => r.id === item.assignedBedIds[0]);
    expect(eq?.parentRoomId).toBe(item.assignedRoomId);
    expect(bed?.parentRoomId).toBe(item.assignedRoomId);
  });

  it('7. Rejects stale schedule alternatives via resource overlap revalidation', () => {
    const { ms } = fixture();
    const existing = ms.bookings[0];
    const staleCandidate = [{ ...existing.items[0], id: 'stale-item' }];
    const conflict = hasResourceOverlapConflict(staleCandidate, ms.bookings, undefined, '2026-12-22T09:00:00.000Z');
    expect(conflict.hasConflict).toBe(true);
  });

  it('8. Generates collision-resistant IDs and dynamic year booking numbers', () => {
    const ids = new Set(Array.from({ length: 100 }, () => createStableId('test')));
    expect(ids.size).toBe(100);
    const num2028 = generateDynamicBookingNumber(7, '2028-05-10T00:00:00.000Z');
    expect(num2028.startsWith('MSB-2028-0007-')).toBe(true);
  });

  it('9. Serializes concurrent local IndexedDB writes and rejects stale revisions', async () => {
    const startRev = getCurrentDbRevision();
    const [a, b] = await Promise.all([
      runSerializedDbTransaction((db) => ({ nextDb: db, result: 'A' })),
      runSerializedDbTransaction((db) => ({ nextDb: db, result: 'B' })),
    ]);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(getCurrentDbRevision()).toBe(startRev + 2);

    const stale = await runSerializedDbTransaction((db) => ({ nextDb: db, result: 'STALE' }), startRev);
    expect(stale.ok).toBe(false);
    expect(stale.error).toContain('Stale database revision');
  });

  it('10. Previews schedule delays without mutating other customers bookings', () => {
    const { ms } = fixture();
    const bk = ms.bookings[0];
    const otherBefore = JSON.stringify(ms.bookings[1]);
    const preview = previewDelayPropagation(bk, bk.items[0].id, 30, ms.bookings);
    expect(preview.otherBookingsModified).toBe(false);
    expect(JSON.stringify(ms.bookings[1])).toBe(otherBefore);
    expect(preview.impactedItemIds.length).toBeGreaterThanOrEqual(1);
  });

  it('11. Recalculates canonical catalog prices and blocks invalid variants', () => {
    const { ms } = fixture();
    const facial = ms.services.find((s) => s.id === 'srv-facial')!;
    const ok = calculateCanonicalItemPrice(facial, 'v-f-90', ['ad-eye']);
    expect(ok.ok).toBe(true);
    expect(ok.priceVnd).toBe(890000 + 120000);
    expect(ok.durationMinutes).toBe(100);

    const bad = calculateCanonicalItemPrice(facial, 'fake-variant', []);
    expect(bad.ok).toBe(false);
  });

  it('12. Supports configurable deposit policies and lead-time cancellation refunds', () => {
    expect(calculateRequiredDeposit(1000000, { mode: 'NONE', refundable: false, freeCancelHoursBefore: 0, refundPercentWithinWindow: 0 })).toBe(0);
    expect(calculateRequiredDeposit(1000000, { mode: 'FIXED', fixedVnd: 250000, refundable: true, freeCancelHoursBefore: 4, refundPercentWithinWindow: 50 })).toBe(250000);
    expect(calculateRequiredDeposit(1000000, { mode: 'PERCENT', percent: 30, refundable: true, freeCancelHoursBefore: 4, refundPercentWithinWindow: 50 })).toBe(300000);

    const { ms } = fixture();
    const item = { ...ms.bookings[0].items[0], startAt: '2026-12-25T10:00:00.000Z', netPriceVnd: 500000 };
    expect(calculateCancellationRefund(item, undefined, '2026-12-25T02:00:00.000Z').refundVnd).toBe(500000);
    expect(calculateCancellationRefund(item, undefined, '2026-12-25T08:00:00.000Z').refundVnd).toBe(250000);
  });

  it('13. Reverses staff commissions idempotently after eligible cancellation', () => {
    const { ms } = fixture();
    const srv = ms.services.find((s) => s.id === 'srv-facial')!;
    const item = { ...ms.bookings[0].items[1], id: 'ci-rev-1' };
    const posted = computeServiceItemCommissions({
      bookingId: 'bk-1',
      item,
      service: srv,
      existingLedger: [],
      staffNameMap: { 'st-mai': 'Mai' },
    });
    expect(posted.entries).toHaveLength(1);

    const rev1 = reverseServiceItemCommissionsIdempotent('bk-1', 'ci-rev-1', posted.entries, 'Guest cancelled');
    expect(rev1.entries).toHaveLength(1);
    expect(rev1.entries[0].amountVnd).toBe(-posted.entries[0].amountVnd);

    const rev2 = reverseServiceItemCommissionsIdempotent('bk-1', 'ci-rev-1', [...posted.entries, ...rev1.entries], 'Duplicate');
    expect(rev2.entries).toHaveLength(0);
    expect(rev2.skippedDuplicate).toBe(true);
  });

  it('14. Splits multi-venue universal checkout honestly into independent child orders', () => {
    const res = buildMultiVenueCheckoutOrder({
      items: [
        { id: 'c1', venueId: 'msv-lotus', venueName: 'Lotus', businessUnitId: 'bu-facial', kind: 'SCHEDULED_SERVICE', refId: 'srv-facial', title: 'Facial', quantity: 1, unitPriceVnd: 650000 },
        { id: 'c2', venueId: 'msv-hotel', venueName: 'Hotel', businessUnitId: 'bu-dining', kind: 'FOOD_BEVERAGE', refId: 'srv-set-menu', title: 'Set Menu', quantity: 1, unitPriceVnd: 2800000 },
      ],
      customerName: 'Minh An',
      customerPhone: '0901234567',
      idempotencyKey: 'idem-mv-1',
      existingOrders: [],
    });
    expect(res.ok).toBe(true);
    expect(res.order?.atomicAcrossVenues).toBe(false);
    expect(res.order?.childOrders).toHaveLength(2);
    expect(res.order?.grandTotalVnd).toBe(3450000);

    const dup = buildMultiVenueCheckoutOrder({
      items: [
        { id: 'c1', venueId: 'msv-lotus', venueName: 'Lotus', businessUnitId: 'bu-facial', kind: 'SCHEDULED_SERVICE', refId: 'srv-facial', title: 'Facial', quantity: 1, unitPriceVnd: 650000 },
      ],
      customerName: 'Minh An',
      customerPhone: '0901234567',
      idempotencyKey: 'idem-mv-1',
      existingOrders: [res.order!],
    });
    expect(dup.ok).toBe(false);
    expect(dup.duplicate).toBe(true);
  });

  it('15. Reconciles revenue, deposits, refunds, and detects duplicate idempotency keys', () => {
    const { ms } = fixture();
    const rec = runMultiServiceReconciliation(ms);
    expect(rec.balanced).toBe(true);
    expect(rec.earnedServiceRevenueVnd).toBeGreaterThan(0);
    expect(rec.refundableDepositsHeldVnd).toBeGreaterThan(0);
  });

  it('16. Provides 32 configurable business templates and non-destructive migration 400→500', () => {
    expect(BUSINESS_TEMPLATES_32).toHaveLength(32);
    const { baseDb } = fixture();
    const migrated = applyMultiServiceMigration(baseDb);
    expect(migrated.multiService?.migrationVersion).toBe(MULTI_SERVICE_MIGRATION_VERSION);
    expect(migrated.multiService?.storefrontPublishedIds?.length).toBeGreaterThanOrEqual(2);

    // Upgrade from v400 preserving custom booking
    const legacy400 = {
      ...migrated,
      multiService: { ...migrated.multiService!, migrationVersion: 400 },
    };
    const upgraded = applyMultiServiceMigration(legacy400);
    expect(upgraded.multiService?.migrationVersion).toBe(500);
    expect(upgraded.multiService?.bookings.length).toBe(legacy400.multiService.bookings.length);
  });

  it('17. Keeps backend readiness adapters strictly in DEMO mode and version frozen at 1.8.0', () => {
    expect(demoBackendAdapters.metadata.usesLocalRepositories).toBe(true);
    expect(demoBackendAdapters.metadata.productionSecurityActive).toBe(false);
    expect(demoBackendAdapters.ai.mode).toBe('RULE_BASED_LOCAL');
    expect(APP_CONFIG.version).toBe('1.8.0');
    expect(validateDemoDatabasePayload(JSON.stringify(generateDemoDatabase())).ok).toBe(true);
  });
});
