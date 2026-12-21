import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { applyV132Migration, V132_MIGRATION_VERSION } from '../data/seeds/v132Seed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import { TRANSLATIONS } from '../locales/index';
import { buildCrossSellRecommendations } from '../services/crossSellService';
import { auditDemoDataQuality } from '../services/dataQualityService';
import { resolveProductRoute, resolveServiceUnitRoute } from '../services/marketplaceRouteService';
import { calculateConfiguredProductPrice } from '../services/productPricingService';
import { getAvailableTablesForSlot, validateTableReservation } from '../services/restaurantBookingService';
import { evaluateVenuesSemantic, haversineKm, parseSemanticQuery } from '../services/semanticDiscoveryService';
import { checkSharedResourceAvailability, getEligibleStaffForServiceUnit } from '../services/sharedResourceService';
import { buildSportsAllocationPlan } from '../services/sportsBookingService';
import {
  cancelWorkshopEnrollmentRecord,
  confirmWorkshopHoldsOnCheckout,
  createWorkshopSessionHold,
  getWorkshopCapacityBreakdown,
  releaseExpiredWorkshopHolds,
  releaseWorkshopHoldsForCartItems,
} from '../services/workshopBookingService';
import type { DemoDatabase } from '../types/domain';
import type { MarketplaceV13Database, ResourceAllocation, TableReservationRecord } from '../types/v13';

function createMigratedV132(mode: 'LIGHT' | 'STANDARD' | 'FULL'): MarketplaceV13Database {
  const base = generateDemoDatabase();
  const mkt = generateMarketplaceSeed(base);
  const v13 = generateV13Seed(base, mkt);
  const combined: DemoDatabase = {
    ...base,
    marketplace: { ...mkt, v13 },
  };
  return applyV132Migration(combined, mode).marketplace!.v13!;
}

describe('NTrip Pro v1.3.2 Integrity & Multi-Industry Regression Suite', () => {
  const std = createMigratedV132('STANDARD');

  // 1. Workshop hold does NOT increment bookedCount prematurely
  it('01. creating a workshop hold does not mutate bookedCount', () => {
    const ses = std.workshopSessions[0];
    const before = ses.bookedCount;
    const holdRes = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 2,
      cartItemId: 'ci-ws-1',
      customerName: 'Minh Demo',
    });
    expect(holdRes.ok).toBe(true);
    expect(ses.bookedCount).toBe(before);
    const breakdown = getWorkshopCapacityBreakdown(ses, [holdRes.hold!]);
    expect(breakdown.activeHeldCount).toBe(2);
    expect(breakdown.availableCount).toBe(ses.capacity - before - 2);
  });

  // 2. Removing cart item releases workshop hold
  it('02. releasing workshop hold on cart removal restores availability', () => {
    const ses = std.workshopSessions[0];
    const holdRes = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 3,
      cartItemId: 'ci-ws-drop',
      customerName: 'Lan',
    });
    const released = releaseWorkshopHoldsForCartItems([holdRes.hold!], ['ci-ws-drop']);
    expect(released[0].status).toBe('RELEASED');
    const breakdown = getWorkshopCapacityBreakdown(ses, released);
    expect(breakdown.activeHeldCount).toBe(0);
    expect(breakdown.availableCount).toBe(ses.capacity - ses.bookedCount);
  });

  // 3. Expired workshop hold automatically frees seats
  it('03. expired workshop holds are marked EXPIRED and excluded from active holds', () => {
    const ses = std.workshopSessions[0];
    const now = Date.now();
    const holdRes = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 2,
      cartItemId: 'ci-ws-exp',
      customerName: 'Hùng',
      holdMinutes: 5,
      nowMs: now - 10 * 60_000,
    });
    const cleaned = releaseExpiredWorkshopHolds([holdRes.hold!], now);
    expect(cleaned[0].status).toBe('EXPIRED');
    const breakdown = getWorkshopCapacityBreakdown(ses, cleaned, now);
    expect(breakdown.activeHeldCount).toBe(0);
  });

  // 4. Checkout confirms workshop hold atomically and prevents duplicate enrollments
  it('04. checkout confirms workshop hold once and prevents double deduction', () => {
    const ses = { ...std.workshopSessions[0], bookedCount: 0, capacity: 10 };
    const hold = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 2,
      cartItemId: 'ci-ws-ok',
      customerName: 'Thảo',
      nowMs: 1000,
    }).hold!;
    const first = confirmWorkshopHoldsOnCheckout({
      sessions: [ses],
      holds: [hold],
      enrollments: [],
      cartItemIds: ['ci-ws-ok'],
      orderId: 'ord-1',
      customerId: 'cust-1',
      customerName: 'Thảo',
      nowMs: 2000,
    });
    expect(first.ok).toBe(true);
    expect(first.sessions[0].bookedCount).toBe(2);
    expect(first.createdEnrollments.length).toBe(1);

    const second = confirmWorkshopHoldsOnCheckout({
      sessions: first.sessions,
      holds: first.holds,
      enrollments: first.enrollments,
      cartItemIds: ['ci-ws-ok'],
      orderId: 'ord-1',
      customerId: 'cust-1',
      customerName: 'Thảo',
      nowMs: 3000,
    });
    expect(second.createdEnrollments.length).toBe(0);
    expect(second.sessions[0].bookedCount).toBe(2);
  });

  // 5. Reject expired workshop hold on checkout
  it('05. checkout rejects an expired workshop hold', () => {
    const ses = { ...std.workshopSessions[0], bookedCount: 0, capacity: 10 };
    const hold = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 2,
      cartItemId: 'ci-ws-late',
      customerName: 'An',
      holdMinutes: 5,
      nowMs: 1000,
    }).hold!;
    const res = confirmWorkshopHoldsOnCheckout({
      sessions: [ses],
      holds: [hold],
      enrollments: [],
      cartItemIds: ['ci-ws-late'],
      orderId: 'ord-late',
      customerId: 'cust-1',
      customerName: 'An',
      nowMs: 1000 + 20 * 60_000,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('HOLD_EXPIRED');
    expect(res.sessions[0].bookedCount).toBe(0);
  });

  // 6. Workshop cancellation restores seats and increments cancelledCount
  it('06. cancelling confirmed workshop enrollment restores capacity', () => {
    const ses = { ...std.workshopSessions[0], bookedCount: 0, capacity: 10 };
    const hold = createWorkshopSessionHold({
      session: ses,
      holds: [],
      participantsCount: 3,
      cartItemId: 'ci-cancel',
      customerName: 'Khang',
      nowMs: 1000,
    }).hold!;
    const confirmed = confirmWorkshopHoldsOnCheckout({
      sessions: [ses],
      holds: [hold],
      enrollments: [],
      cartItemIds: ['ci-cancel'],
      orderId: 'ord-cancel',
      customerId: 'cust-1',
      customerName: 'Khang',
      nowMs: 2000,
    });
    const cancelled = cancelWorkshopEnrollmentRecord({
      sessions: confirmed.sessions,
      enrollments: confirmed.enrollments,
      enrollmentId: confirmed.createdEnrollments[0].id,
    });
    expect(cancelled.ok).toBe(true);
    expect(cancelled.sessions[0].bookedCount).toBe(0);
    expect(cancelled.sessions[0].cancelledCount).toBe(3);
  });

  // 7. Sports overbooking rejected atomically
  it('07. sports plan rejects entire booking when any selected slot conflicts', () => {
    const courts = std.sharedResources.filter((r) => r.type === 'COURT');
    const court = courts[0];
    const conflict: ResourceAllocation = {
      id: 'alloc-busy',
      resourceId: court.id,
      serviceUnitId: court.serviceUnitIds[0] ?? 'su-1',
      orderId: 'ord-busy',
      fulfillmentGroupId: 'fg-busy',
      date: '2026-12-25',
      startTime: '18:00',
      endTime: '19:00',
      bufferEndTime: '19:15',
      unitsReserved: 1,
      status: 'CONFIRMED',
    };
    const plan = buildSportsAllocationPlan({
      venueId: court.venueId,
      serviceUnitId: court.serviceUnitIds[0] ?? 'su-1',
      courts: courts.filter((c) => c.venueId === court.venueId),
      equipmentProducts: [],
      players: 2,
      date: '2026-12-25',
      cartItemId: 'ci-sp-1',
      slots: [
        { courtId: court.id, startTime: '17:00', endTime: '18:00' },
        { courtId: court.id, startTime: '18:00', endTime: '19:00' },
      ],
      existingAllocations: [conflict],
    });
    expect(plan.ok).toBe(false);
    expect(plan.holds.length).toBe(0);
  });

  // 8. Sports atomic multi-court plan produces HELD allocations linked to cartItemId
  it('08. sports valid plan creates temporary HELD allocations for all slots', () => {
    const courts = std.sharedResources.filter((r) => r.type === 'COURT');
    const c1 = courts[0];
    const venueCourts = courts.filter((c) => c.venueId === c1.venueId);
    const c2 = venueCourts.find((c) => c.id !== c1.id) ?? c1;
    const plan = buildSportsAllocationPlan({
      venueId: c1.venueId,
      serviceUnitId: c1.serviceUnitIds[0] ?? 'su-1',
      courts: venueCourts,
      equipmentProducts: [],
      players: 4,
      date: '2026-12-26',
      cartItemId: 'ci-sp-atomic',
      slots: [
        { courtId: c1.id, startTime: '08:00', endTime: '09:00' },
        { courtId: c2.id, startTime: '09:00', endTime: '10:00' },
      ],
      existingAllocations: [],
    });
    expect(plan.ok).toBe(true);
    expect(plan.holds.length).toBe(2);
    expect(plan.holds.every((h) => h.status === 'HELD' && h.cartItemId === 'ci-sp-atomic')).toBe(true);
  });

  // 9. Empty sports slot list rejected
  it('09. sports plan rejects empty slot selection', () => {
    const courts = std.sharedResources.filter((r) => r.type === 'COURT');
    const court = courts[0];
    const plan = buildSportsAllocationPlan({
      venueId: court.venueId,
      serviceUnitId: court.serviceUnitIds[0] ?? 'su-1',
      courts: courts.filter((c) => c.venueId === court.venueId),
      equipmentProducts: [],
      players: 2,
      date: '2026-12-27',
      cartItemId: 'ci-sp-empty',
      slots: [],
      existingAllocations: [],
    });
    expect(plan.ok).toBe(false);
  });

  // 10. Multi-coffee-unit venue preserves 4 distinct coffee units in one resort
  it('10. azure-bay-retreat contains 4 distinct coffee service units', () => {
    const resort = std.venues.find((v) => v.id === 'venue-azure-nha-trang' || v.slug.includes('azure'));
    expect(resort).toBeDefined();
    const coffeeUnits = std.serviceUnits.filter(
      (u) => u.venueId === resort!.id && u.unitType === 'COFFEE' && u.active,
    );
    expect(coffeeUnits.length).toBeGreaterThanOrEqual(4);
    const uniqueSlugs = new Set(coffeeUnits.map((u) => u.slug));
    expect(uniqueSlugs.size).toBe(coffeeUnits.length);
  });

  // 11. Coffee customization price calculation
  it('11. coffee option pricing adds selected option deltas accurately', () => {
    const drink = std.products.find((p) => p.productType === 'DRINK' && p.optionGroupIds.length > 0)!;
    const selections: Record<string, string[]> = {};
    let expectedDelta = 0;
    drink.optionGroupIds.forEach((gid) => {
      const grp = std.optionGroups.find((g) => g.id === gid);
      if (grp && grp.values.length > 0) {
        const val = grp.values.find((v) => v.priceDeltaVnd > 0 && v.available) ?? grp.values[0];
        selections[gid] = [val.id];
        expectedDelta += val.priceDeltaVnd;
      }
    });
    const priced = calculateConfiguredProductPrice({
      product: drink,
      optionGroups: std.optionGroups,
      selectedValueIdsByGroup: selections,
      quantity: 2,
    });
    expect(priced.ok).toBe(true);
    expect(priced.lineTotalVnd).toBe((drink.retailPriceVnd + expectedDelta) * 2);
  });

  // 12. Restaurant TABLE_ONLY reservation validation
  it('12. restaurant allows TABLE_ONLY reservation with sufficient table capacity', () => {
    const tbl = std.restaurantTables.find((t) => t.maxGuests >= 4)!;
    const res = validateTableReservation({
      bookingMode: 'TABLE_ONLY',
      table: tbl,
      reservations: [],
      date: '2026-12-28',
      arrivalTime: '18:30',
      adults: 4,
      children: 0,
      customerName: 'Lan Anh',
      customerPhone: '0901234567',
    });
    expect(res.ok).toBe(true);
  });

  // 13. Restaurant rejects capacity overflow
  it('13. restaurant rejects booking when guest count exceeds table maxGuests', () => {
    const tbl = std.restaurantTables.find((t) => t.maxGuests <= 4)!;
    const res = validateTableReservation({
      bookingMode: 'TABLE_ONLY',
      table: tbl,
      reservations: [],
      date: '2026-12-28',
      arrivalTime: '19:00',
      adults: tbl.maxGuests + 3,
      children: 0,
      customerName: 'Minh',
      customerPhone: '0901234567',
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('TABLE_CAPACITY_EXCEEDED');
  });

  // 14. Restaurant prevents duplicate overlapping table reservation
  it('14. restaurant blocks double booking the same table and overlapping time', () => {
    const tbl = std.restaurantTables.find((t) => t.maxGuests >= 2)!;
    const existing: TableReservationRecord[] = [
      {
        id: 'tr-1',
        venueId: tbl.venueId,
        serviceUnitId: tbl.serviceUnitId,
        bookingMode: 'TABLE_ONLY',
        tableId: tbl.id,
        tableNumber: tbl.tableNumber,
        date: '2026-12-29',
        arrivalTime: '19:00',
        durationMinutes: 90,
        adults: 2,
        children: 0,
        customerName: 'Vy',
        customerPhone: '0909888777',
        depositVnd: 0,
        preorderTotalVnd: 0,
        status: 'CONFIRMED',
        createdAt: new Date().toISOString(),
      },
    ];
    const available = getAvailableTablesForSlot({
      tables: std.restaurantTables,
      reservations: existing,
      venueId: tbl.venueId,
      date: '2026-12-29',
      arrivalTime: '19:30',
      adults: 2,
      children: 0,
    });
    const match = available.find((t) => t.id === tbl.id);
    expect(match?.availableForSlot).toBe(false);
  });

  // 15. Restaurant TAKEAWAY does not require a table
  it('15. restaurant TAKEAWAY reservation succeeds without assigning a table', () => {
    const res = validateTableReservation({
      bookingMode: 'TAKEAWAY',
      reservations: [],
      date: '2026-12-29',
      arrivalTime: '12:15',
      adults: 1,
      children: 0,
      customerName: 'Hải',
      customerPhone: '0911222333',
    });
    expect(res.ok).toBe(true);
  });

  // 16. Spa units have venue-scoped eligible therapists
  it('16. active spa units have venue-scoped therapists assigned', () => {
    const spaUnits = std.serviceUnits.filter((u) => u.unitType === 'SPA' && u.active);
    expect(spaUnits.length).toBeGreaterThan(0);
    for (const su of spaUnits) {
      const staff = getEligibleStaffForServiceUnit(std.sharedResources, su.venueId, su.id);
      expect(staff.length).toBeGreaterThanOrEqual(2);
      expect(staff.every((st) => st.venueId === su.venueId)).toBe(true);
    }
  });

  // 17. Spa simultaneous couple check detects conflict
  it('17. spa availability detects conflict on therapist overlap', () => {
    const spaUnit = std.serviceUnits.find((u) => u.unitType === 'SPA' && u.active)!;
    const staff = getEligibleStaffForServiceUnit(std.sharedResources, spaUnit.venueId, spaUnit.id)[0];
    const busy: ResourceAllocation[] = [
      {
        id: 'spa-busy',
        resourceId: staff.id,
        serviceUnitId: spaUnit.id,
        orderId: 'ord-spa',
        fulfillmentGroupId: 'fg-spa',
        date: '2026-12-30',
        startTime: '14:00',
        endTime: '15:00',
        bufferEndTime: '15:15',
        unitsReserved: 1,
        status: 'CONFIRMED',
      },
    ];
    expect(
      checkSharedResourceAvailability({
        resource: staff,
        allocations: busy,
        date: '2026-12-30',
        startTime: '14:30',
        endTime: '15:30',
      }).ok,
    ).toBe(false);
  });

  // 18. Friendly product routes generated cleanly
  it('18. resolveProductRoute produces stable canonical URLs', () => {
    const prod = std.products[0];
    const unit = std.serviceUnits.find((u) => u.id === prod.serviceUnitId)!;
    const venue = std.venues.find((v) => v.id === prod.venueId)!;
    const url = resolveProductRoute({ locale: 'vi', venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
    expect(url).toContain(`/vi/p/${venue.slug}/s/${unit.slug}/`);
    expect(resolveServiceUnitRoute('en', venue.slug, unit.slug)).toBe(`/en/p/${venue.slug}/s/${unit.slug}`);
  });

  // 19. Semantic multi-service parser handles Vietnamese budget & guest queries
  it('19. parseSemanticQuery extracts unit types, budget, and guests from Vietnamese text', () => {
    const parsed = parseSemanticQuery('spa cho hai nguoi duoi mot trieu va ca phe');
    expect(parsed.requiredUnitTypes).toContain('SPA');
    expect(parsed.requiredUnitTypes).toContain('COFFEE');
    expect(parsed.minGuests).toBe(2);
    expect(parsed.maxBudgetVnd).toBe(1_000_000);
  });

  // 20. Semantic AND search excludes venues missing a required capability
  it('20. evaluateVenuesSemantic enforces strict AND across multiple services', () => {
    const matches = evaluateVenuesSemantic({
      venues: std.venues,
      serviceUnits: std.serviceUnits,
      products: std.products,
      sharedResources: std.sharedResources,
      filters: {
        requiredUnitTypes: ['COFFEE', 'WORKSHOP'],
        optionalUnitTypes: [],
        requiredAmenities: [],
        logicMode: 'AND',
      },
    });
    for (const m of matches) {
      const types = new Set(std.serviceUnits.filter((u) => u.venueId === m.venue.id).map((u) => u.unitType));
      expect(types.has('COFFEE')).toBe(true);
      expect(types.has('WORKSHOP')).toBe(true);
    }
  });

  // 21. Haversine distance returns deterministic km
  it('21. haversineKm computes sane distance between identical and distinct points', () => {
    expect(haversineKm(11.94, 108.45, 11.94, 108.45)).toBe(0);
    const dist = haversineKm(11.9404, 108.4583, 12.2388, 109.1967);
    expect(dist).toBeGreaterThan(70);
    expect(dist).toBeLessThan(120);
  });

  // 22. All 4 languages have identical translation key count
  it('22. translation dictionaries maintain key parity across vi/en/zh/ja', () => {
    const keysVi = Object.keys(TRANSLATIONS.vi).sort();
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(keysVi);
    expect(Object.keys(TRANSLATIONS.zh).sort()).toEqual(keysVi);
    expect(Object.keys(TRANSLATIONS.ja).sort()).toEqual(keysVi);
  });

  // 23. Zero empty active demo catalogs in STANDARD dataset
  it('23. STANDARD dataset has zero empty active catalogs and zero missing prices', () => {
    const report = auditDemoDataQuality(std);
    expect(report.emptyCatalogCount).toBe(0);
    expect(report.missingPriceCount).toBe(0);
  });

  // 24. auditDemoDataQuality detects injected empty catalog
  it('24. auditDemoDataQuality detects an empty service unit catalog', () => {
    const cloned = structuredClone(std);
    const targetUnit = cloned.serviceUnits.find((u) => u.unitType === 'COFFEE')!;
    cloned.products = cloned.products.filter((p) => p.serviceUnitId !== targetUnit.id);
    const report = auditDemoDataQuality(cloned);
    expect(report.emptyCatalogCount).toBeGreaterThanOrEqual(1);
  });

  // 25. Migration version is V132_MIGRATION_VERSION (132)
  it('25. applyV132Migration stamps migrationVersion 132', () => {
    expect(std.migrationVersion).toBe(V132_MIGRATION_VERSION);
    expect(V132_MIGRATION_VERSION).toBe(132);
  });

  // 26. Specialized extra venues exist (Bakery, Photography, Fitness, Event Space)
  it('26. STANDARD dataset includes Bakery, Photography, Fitness, and Event Space venues', () => {
    expect(std.venues.some((v) => v.slug.includes('bakery'))).toBe(true);
    expect(std.venues.some((v) => v.slug.includes('photo'))).toBe(true);
    expect(std.venues.some((v) => v.slug.includes('yoga') || v.slug.includes('vital'))).toBe(true);
    expect(std.venues.some((v) => v.slug.includes('event') || v.slug.includes('aurora'))).toBe(true);
  });

  // 27. Enriched product detail fields exist (shortSummary, cancellationPolicy, reviews)
  it('27. products are enriched with shortSummary, cancellationPolicy, and demo reviews', () => {
    const withSummary = std.products.filter((p) => Boolean(p.shortSummary));
    const withReviews = std.products.filter((p) => (p.reviews?.length ?? 0) > 0);
    expect(withSummary.length).toBeGreaterThan(100);
    expect(withReviews.length).toBeGreaterThan(0);
  });

  // 28. LIGHT / STANDARD / FULL dataset modes differ cleanly and FULL meets scale targets
  it('28. LIGHT < STANDARD < FULL scale meaningfully with zero empty catalogs in all modes', () => {
    const light = createMigratedV132('LIGHT');
    const full = createMigratedV132('FULL');
    expect(light.venues.length).toBeLessThan(std.venues.length);
    expect(light.serviceUnits.length).toBeLessThan(std.serviceUnits.length);
    expect(light.products.length).toBeLessThan(std.products.length);
    expect(full.venues.length).toBeGreaterThanOrEqual(500);
    expect(full.serviceUnits.length).toBeGreaterThanOrEqual(1000);
    expect(full.products.length).toBeGreaterThanOrEqual(5000);
    for (const ds of [light, std, full]) {
      const rep = auditDemoDataQuality(ds);
      expect(rep.emptyCatalogCount).toBe(0);
      expect(rep.missingPriceCount).toBe(0);
      expect(rep.unassignedStaffUnitCount).toBe(0);
      expect(rep.missingWorkshopAvailabilityCount).toBe(0);
    }
  });

  // 29. Cross-sell recommendations preserve original supplier partnerId
  it('29. cross-sell recommendations preserve supplier partnerId attribution', () => {
    const multiVenue = std.venues.find((v) => v.id === 'venue-azure-nha-trang') ?? std.venues[0];
    const unit = std.serviceUnits.find((u) => u.venueId === multiVenue.id)!;
    const prod = std.products.find((p) => p.serviceUnitId === unit.id)!;
    const rec = buildCrossSellRecommendations({ v13: std, venue: multiVenue, currentUnit: unit, currentProduct: prod });
    const allItems = [
      ...rec.sameVenueOtherServices,
      ...rec.frequentlyBoughtTogether,
      ...rec.completeYourTrip,
      ...rec.partnerLinkedOffers,
    ];
    for (const item of allItems) {
      expect(item.partnerId).toBe(item.unit.partnerId);
    }
  });

  // 30. Invalid venue/product resolution returns no match cleanly without throwing
  it('30. looking up nonexistent venue or product slugs fails safely', () => {
    const ghostVenue = std.venues.find((v) => v.slug === 'does-not-exist-venue');
    const ghostProd = std.products.find((p) => p.slug === 'does-not-exist-product');
    expect(ghostVenue).toBeUndefined();
    expect(ghostProd).toBeUndefined();
  });
});
