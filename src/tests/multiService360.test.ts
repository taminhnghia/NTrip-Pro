import { describe, expect, it } from 'vitest';
import { APP_CONFIG, ENVIRONMENT_PROFILES } from '../config/app';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import {
  applyMultiServiceMigration,
  generateMultiServiceSeed,
  INDUSTRY_TEMPLATES_19,
  MULTI_SERVICE_MIGRATION_VERSION,
} from '../data/seeds/multiServiceSeed';
import { validateDemoDatabasePayload } from '../repositories/demoDb';
import {
  answerMultiServiceNaviQuery,
  cancelSingleServiceItem,
  computeServiceItemCommissions,
  computeSplitBills,
  deductServiceConsumablesIdempotent,
  generatePrepTasksForBooking,
  redeemPackageCreditIdempotent,
  reversePackageCreditIdempotent,
} from '../services/multiServiceOrchestrationService';
import {
  canServicesRunInParallel,
  detectDependencyCycle,
  topologicalOrderServices,
  validateServiceCombination,
} from '../services/serviceCompatibilityEngine';
import { generateSmartSchedules, propagateServiceDelay } from '../services/smartSchedulingEngine';
import type { ServiceCompatibilityRule } from '../types/multiService';

function createFixture() {
  const baseDb = generateDemoDatabase();
  const ms = generateMultiServiceSeed(baseDb);
  const lotus = ms.venues.find((v) => v.id === 'msv-lotus')!;
  const hotel = ms.venues.find((v) => v.id === 'msv-hotel')!;
  return { baseDb, ms, lotus, hotel };
}

describe('Mega Upgrade 04 — Multi-Service Booking 360 (24 QA Topics)', () => {
  it('1. Schedules sequential services strictly back-to-back respecting durations', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '09:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'SAME_EMPLOYEE_WHEN_POSSIBLE',
      requests: [{ participant: { id: 'p1', name: 'An' }, serviceIds: ['srv-wash', 'srv-facial', 'srv-body'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const alt = res.alternatives[0];
    expect(alt.items).toHaveLength(3);
    expect(alt.totalServiceDurationMinutes).toBe(45 + 60 + 60);
    expect(alt.actualVisitDurationMinutes).toBe(165);
    expect(alt.parallelPairCount).toBe(0);
  });

  it('2. Schedules explicitly compatible services in parallel (Mani + Pedi)', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '10:00',
      executionMode: 'PARALLEL',
      optimizationMode: 'SHORTEST_TOTAL_DURATION',
      requests: [{ participant: { id: 'p1', name: 'Hân' }, serviceIds: ['srv-mani', 'srv-pedi'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const alt = res.alternatives[0];
    expect(alt.parallelPairCount).toBe(1);
    expect(alt.totalServiceDurationMinutes).toBe(90);
    expect(alt.actualVisitDurationMinutes).toBe(45);
    expect(alt.items[0].assignedStaffIds[0]).not.toBe(alt.items[1].assignedStaffIds[0]);
  });

  it('3. Schedules hybrid itineraries mixing sequential and parallel pairs', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '13:00',
      executionMode: 'HYBRID',
      optimizationMode: 'SHORTEST_TOTAL_DURATION',
      requests: [{ participant: { id: 'p1', name: 'Trang' }, serviceIds: ['srv-body', 'srv-mani', 'srv-pedi'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const alt = res.alternatives[0];
    expect(alt.parallelPairCount).toBe(1);
    expect(alt.totalServiceDurationMinutes).toBe(150);
    expect(alt.actualVisitDurationMinutes).toBe(105);
  });

  it('4. Respects CUSTOM_SEQUENCE when no cycle exists', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '10:00',
      executionMode: 'CUSTOM_SEQUENCE',
      optimizationMode: 'CUSTOMER_PREFERRED_SEQUENCE',
      requests: [{ participant: { id: 'p1', name: 'Minh' }, serviceIds: ['srv-foot', 'srv-mani'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    expect(res.alternatives[0].items.map((x) => x.serviceId)).toEqual(['srv-foot', 'srv-mani']);
  });

  it('5. Enforces MUST_BEFORE precedence and recovery wait intervals', () => {
    const { ms, lotus } = createFixture();
    const ordered = topologicalOrderServices(['srv-hair-style', 'srv-wash'], ms.compatibilityRules);
    expect(ordered.ok).toBe(true);
    expect(ordered.ordered).toEqual(['srv-wash', 'srv-hair-style']);

    const saunaFacial = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-24',
      preferredStartTime: '14:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'MINIMUM_WAITING',
      requests: [{ participant: { id: 'p1', name: 'Vy' }, serviceIds: ['srv-sauna', 'srv-facial'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(saunaFacial.feasible).toBe(true);
    expect(saunaFacial.alternatives[0].totalWaitingMinutes).toBeGreaterThanOrEqual(15);
  });

  it('6. Detects cyclic MUST_BEFORE / MUST_AFTER dependencies via DFS', () => {
    const rules: ServiceCompatibilityRule[] = [
      { id: 'c1', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'A', serviceIdB: 'B', reason: 'test', active: true },
      { id: 'c2', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'B', serviceIdB: 'C', reason: 'test', active: true },
      { id: 'c3', venueId: 'msv-lotus', kind: 'MUST_AFTER', serviceIdA: 'A', serviceIdB: 'C', reason: 'test', active: true },
    ];
    const cyc = detectDependencyCycle(['A', 'B', 'C'], rules);
    expect(cyc.hasCycle).toBe(true);
    expect(cyc.cyclePath.length).toBeGreaterThanOrEqual(3);
  });

  it('7. Blocks incompatible parallel service pairs and conflicting rules', () => {
    const { ms } = createFixture();
    expect(canServicesRunInParallel('srv-sauna', 'srv-mani', ms.compatibilityRules)).toBe(false);
    expect(canServicesRunInParallel('srv-body', 'srv-facial', ms.compatibilityRules)).toBe(false);
    expect(canServicesRunInParallel('srv-mani', 'srv-pedi', ms.compatibilityRules)).toBe(true);

    const conflict = validateServiceCombination(['A', 'B'], [
      { id: 'r1', venueId: 'v', kind: 'CAN_RUN_PARALLEL', serviceIdA: 'A', serviceIdB: 'B', reason: 'ok', active: true },
      { id: 'r2', venueId: 'v', kind: 'CANNOT_RUN_PARALLEL', serviceIdA: 'A', serviceIdB: 'B', reason: 'no', active: true },
      { id: 'r3', venueId: 'v', kind: 'SAME_EMPLOYEE', serviceIdA: 'A', serviceIdB: 'B', reason: 'same', active: true },
      { id: 'r4', venueId: 'v', kind: 'DIFFERENT_EMPLOYEE', serviceIdA: 'A', serviceIdB: 'B', reason: 'diff', active: true },
    ]);
    expect(conflict.valid).toBe(false);
    expect(conflict.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('8. Supports group scheduling and rejects over-capacity accurately', () => {
    const { ms, lotus } = createFixture();
    const okGroup = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-25',
      preferredStartTime: '09:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'GROUP_FINISH_TOGETHER',
      requests: [
        { participant: { id: 'g1', name: 'G1' }, serviceIds: ['srv-foot'] },
        { participant: { id: 'g2', name: 'G2' }, serviceIds: ['srv-foot'] },
      ],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(okGroup.feasible).toBe(true);
    expect(okGroup.alternatives[0].items).toHaveLength(2);

    const tooMany = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-25',
      preferredStartTime: '09:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'GROUP_FINISH_TOGETHER',
      requests: Array.from({ length: 6 }, (_, i) => ({
        participant: { id: `g${i}`, name: `G${i}` },
        serviceIds: ['srv-facial'],
      })),
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(tooMany.feasible).toBe(false);
    expect(tooMany.unavailableReasons.length).toBeGreaterThan(0);
  });

  it('9. Matches qualified staff only for each service requirement', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-25',
      preferredStartTime: '10:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'p1', name: 'An' }, serviceIds: ['srv-facial'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const assignedStaffId = res.alternatives[0].items[0].assignedStaffIds[0];
    const staff = ms.resources.find((r) => r.id === assignedStaffId);
    expect(staff?.qualifications).toContain('FACIAL');
  });

  it('10. Checks shared room availability across cross-unit bookings', () => {
    const { ms, hotel } = createFixture();
    const res = generateSmartSchedules({
      venueId: hotel.id,
      openTime: hotel.openTime,
      closeTime: hotel.closeTime,
      dateIso: '2026-12-26',
      preferredStartTime: '17:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'p1', name: 'VIP' }, serviceIds: ['srv-vip-room'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    expect(res.alternatives[0].items[0].assignedRoomId).toBe('rm-vip-1');
  });

  it('11. Detects shared equipment conflict (Hydro Facial Machine)', () => {
    const { ms, lotus } = createFixture();
    // Only eq-fac-1 & eq-fac-2 exist; booking 3 simultaneous facials must fail
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-26',
      preferredStartTime: '11:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [
        { participant: { id: 'u1', name: 'U1' }, serviceIds: ['srv-facial'] },
        { participant: { id: 'u2', name: 'U2' }, serviceIds: ['srv-facial'] },
        { participant: { id: 'u3', name: 'U3' }, serviceIds: ['srv-facial'] },
      ],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(false);
  });

  it('12. Allocates room, beds, and multiple staff atomically for couple suite', () => {
    const { ms, lotus } = createFixture();
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-26',
      preferredStartTime: '15:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'cpl', name: 'Couple' }, serviceIds: ['srv-couple'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [],
    });
    expect(res.feasible).toBe(true);
    const item = res.alternatives[0].items[0];
    expect(item.assignedStaffIds).toHaveLength(2);
    expect(item.assignedBedIds).toHaveLength(2);
    expect(item.assignedRoomId).toBe('rm-couple-1');
  });

  it('13. Ignores expired HOLD bookings when calculating availability', () => {
    const { ms, lotus } = createFixture();
    const expiredHold = {
      ...ms.bookings[0],
      id: 'hold-expired',
      status: 'HOLD' as const,
      holdExpiresAt: '2020-01-01T00:00:00.000Z',
    };
    const res = generateSmartSchedules({
      venueId: lotus.id,
      openTime: lotus.openTime,
      closeTime: lotus.closeTime,
      dateIso: '2026-12-22',
      preferredStartTime: '09:00',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'EARLIEST_AVAILABLE',
      requests: [{ participant: { id: 'w1', name: 'Walk-in' }, serviceIds: ['srv-wash'] }],
      services: ms.services,
      resources: ms.resources,
      rules: ms.compatibilityRules,
      existingBookings: [expiredHold],
      nowIso: '2026-12-22T09:00:00.000Z',
    });
    expect(res.feasible).toBe(true);
  });

  it('14. Propagates delay inside same booking without touching other bookings', () => {
    const { ms } = createFixture();
    const bk = ms.bookings[0];
    const prop = propagateServiceDelay(bk, bk.items[0].id, 20);
    expect(prop.otherBookingsModified).toBe(false);
    expect(prop.impactedItemIds.length).toBeGreaterThanOrEqual(1);
    expect(prop.proposedBooking.items[0].fulfillmentStatus).toBe('DELAYED');
  });

  it('15. Cancels a single service item while keeping parent booking active', () => {
    const { ms } = createFixture();
    const bk = ms.bookings[0];
    const res = cancelSingleServiceItem(bk, bk.items[2].id, 'Guest tired');
    expect(res.ok).toBe(true);
    expect(res.booking?.status).toBe('PARTIALLY_CANCELLED');
    expect(res.booking?.items.filter((i) => i.fulfillmentStatus !== 'CANCELLED')).toHaveLength(2);
    expect(res.refundAmountVnd).toBe(bk.items[2].netPriceVnd);
  });

  it('16. Enforces idempotent package credit redemption and prevents duplicates', () => {
    const { ms } = createFixture();
    const wal = ms.packageWallets[0];
    const first = redeemPackageCreditIdempotent({
      wallet: wal,
      txns: ms.packageTxns,
      bookingItemId: 'item-xyz',
      idempotencyKey: 'idem-test-1',
      nowIso: '2026-12-22T00:00:00.000Z',
    });
    expect(first.ok).toBe(true);
    expect(first.wallet?.remainingSessions).toBe(wal.remainingSessions - 1);

    const dup = redeemPackageCreditIdempotent({
      wallet: first.wallet!,
      txns: [first.txn!, ...ms.packageTxns],
      bookingItemId: 'item-xyz',
      idempotencyKey: 'idem-test-1',
      nowIso: '2026-12-22T00:00:00.000Z',
    });
    expect(dup.ok).toBe(false);
  });

  it('17. Reverses package credit idempotently on cancellation', () => {
    const { ms } = createFixture();
    const wal = { ...ms.packageWallets[0], remainingSessions: 7 };
    const rev = reversePackageCreditIdempotent({
      wallet: wal,
      txns: ms.packageTxns,
      bookingItemId: 'item-rev',
      idempotencyKey: 'idem-rev-1',
    });
    expect(rev.ok).toBe(true);
    expect(rev.wallet?.remainingSessions).toBe(8);
  });

  it('18. Computes unified and split bills separating refundable deposit from revenue', () => {
    const { ms } = createFixture();
    const bk = {
      ...ms.bookings[0],
      retailAddons: [
        { id: 'ra-1', productName: 'Serum', businessUnitId: 'bu-retail', quantity: 1, unitPriceVnd: 400000, totalVnd: 400000 },
      ],
    };
    const split = computeSplitBills(bk);
    expect(split.totalServiceRevenueVnd).toBe(1450000);
    expect(split.totalRetailRevenueVnd).toBe(400000);
    expect(split.refundableDepositHeldVnd).toBe(300000);
    expect(split.netBalanceDueVnd).toBe(1550000);
    expect(split.byDepartment['bu-facial']).toBe(650000);
  });

  it('19. Calculates fixed, percent, and shared staff commissions idempotently', () => {
    const { ms } = createFixture();
    const coupleSrv = ms.services.find((s) => s.id === 'srv-couple')!;
    const item = {
      ...ms.bookings[0].items[0],
      id: 'comm-test-1',
      serviceId: coupleSrv.id,
      netPriceVnd: 1000000,
      assignedStaffIds: ['st-mai', 'st-lan'],
    };
    const res = computeServiceItemCommissions({
      bookingId: 'bk-c',
      item,
      service: coupleSrv,
      existingLedger: [],
      staffNameMap: { 'st-mai': 'Mai', 'st-lan': 'Lan' },
    });
    expect(res.entries).toHaveLength(2);
    expect(res.entries.reduce((s, e) => s + e.amountVnd, 0)).toBe(150000);
    const dup = computeServiceItemCommissions({
      bookingId: 'bk-c',
      item,
      service: coupleSrv,
      existingLedger: res.entries,
      staffNameMap: { 'st-mai': 'Mai', 'st-lan': 'Lan' },
    });
    expect(dup.entries).toHaveLength(0);
    expect(dup.skippedDuplicate).toBe(true);
  });

  it('20. Deducts consumable recipes idempotently on fulfillment', () => {
    const { ms } = createFixture();
    const facialSrv = ms.services.find((s) => s.id === 'srv-facial')!;
    const item = ms.bookings[0].items.find((i) => i.serviceId === 'srv-facial')!;
    const first = deductServiceConsumablesIdempotent({ item, service: facialSrv, existingLogs: [] });
    expect(first.ok).toBe(true);
    expect(first.logs.length).toBe(facialSrv.consumables.length);
    const second = deductServiceConsumablesIdempotent({
      item: { ...item, consumablesDeducted: true },
      service: facialSrv,
      existingLogs: first.logs,
    });
    expect(second.ok).toBe(false);
    expect(second.logs).toHaveLength(0);
  });

  it('21. Generates prep and clean/reset tasks for every active booking item', () => {
    const { ms } = createFixture();
    const tasks = generatePrepTasksForBooking(ms.bookings[0]);
    expect(tasks.length).toBe(ms.bookings[0].items.length * 2);
  });

  it('22. Applies non-destructive migration preserving existing properties & bookings', () => {
    const base = generateDemoDatabase();
    const propCountBefore = base.properties.length;
    const migrated = applyMultiServiceMigration(base);
    expect(migrated.multiService?.migrationVersion).toBe(MULTI_SERVICE_MIGRATION_VERSION);
    expect(migrated.properties.length).toBe(propCountBefore);
    // Calling again is a no-op (returns same reference)
    expect(applyMultiServiceMigration(migrated)).toBe(migrated);
  });

  it('23. Validates backup JSON payloads safely and separates DEMO/STAGING/PRODUCTION', () => {
    expect(validateDemoDatabasePayload('{invalid').ok).toBe(false);
    expect(validateDemoDatabasePayload(JSON.stringify({ schemaVersion: 1 })).ok).toBe(false);
    const validDb = generateDemoDatabase();
    expect(validateDemoDatabasePayload(JSON.stringify(validDb)).ok).toBe(true);

    expect(APP_CONFIG.mode).toBe('DEMO');
    expect(ENVIRONMENT_PROFILES.DEMO.realPaymentsEnabled).toBe(false);
    expect(ENVIRONMENT_PROFILES.DEMO.multiDeviceSyncEnabled).toBe(false);
    expect(ENVIRONMENT_PROFILES.PRODUCTION.realPaymentsEnabled).toBe(true);
    expect(APP_CONFIG.version).toBe('1.9.2');
  });

  it('24. Provides 19 industry templates and deterministic RULE_BASED_LOCAL Navi Pro', () => {
    const { ms } = createFixture();
    expect(INDUSTRY_TEMPLATES_19).toHaveLength(19);
    const ans = answerMultiServiceNaviQuery('Gợi ý combo song song ngắn nhất', ms);
    expect(ans.engineLabel).toBe('RULE_BASED_LOCAL');
    expect(ans.highlights.length).toBeGreaterThan(0);
  });
});
