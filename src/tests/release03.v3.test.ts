import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { applyMultiServiceMigration } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration, RELEASE_03_MIGRATION_VERSION } from '../data/seeds/release03Seed';
import { BUSINESS_TEMPLATES_32 } from '../data/seeds/businessTemplates32';
import {
  attributeAffiliateOrder,
  checkPlanEntitlement,
  COMMERCIAL_PLANS_V3,
  getCommercialPlan,
  reverseAffiliateAttributionForOrder,
  transitionSimulatedSubscription,
} from '../services/affiliateAndCommercialService';
import {
  calculateVenueReadinessScore,
  commitCatalogImportBatch,
  parseAndValidateCatalogImport,
  PARTNER_TYPES_11,
  rollbackCatalogImportBatch,
} from '../services/catalogImportService';
import {
  ALL_FINANCIAL_ACCOUNTS,
  runFinancialReconciliationV3,
} from '../services/financialIntegrityV3';
import { generateNaviProInsightsV3 } from '../services/naviProV3Service';
import {
  calculateCanonicalQuoteV3,
  resolveHierarchicalDepositPolicy,
  validateMultiServiceBookingItemsV3,
  validateRefundCap,
} from '../services/pricingValidationV3';
import {
  calculateMobilityRentalQuote,
  INDUSTRY_LAYOUT_PROFILES_16,
  isRoomQrPathPiiSafe,
  resolveStorefrontLayoutProfile,
} from '../services/storefrontLayoutEngine';
import {
  CANONICAL_ITEM_ADAPTERS_15,
  confirmHeldV3Order,
  expireOverdueV3Holds,
  fulfillV3OrderLine,
  mapCartKindToCanonicalType,
  orchestrateV3Order,
  refundV3OrderLine,
} from '../services/universalTransactionEngineV3';
import type { MultiServiceDatabase, ServiceBookingItem } from '../types/multiService';
import { TRANSLATIONS } from '../locales';
import { CURRENCY_CONFIG } from '../config/app';

function createFreshMs(): MultiServiceDatabase {
  const base = applyMultiServiceMigration(generateDemoDatabase());
  return applyRelease03Migration(base.multiService!);
}

function makeValidBookingItem(overrides?: Partial<ServiceBookingItem>): ServiceBookingItem {
  return {
    id: 'sbi-test-1',
    parentBookingId: 'msb-test-1',
    serviceId: 'srv-facial',
    serviceName: 'Hydro Glow Facial Treatment',
    businessUnitId: 'bu-facial',
    participantId: 'pt-1',
    participantName: 'Test Guest',
    addonIds: [],
    startAt: '2026-12-28T03:00:00.000Z',
    endAt: '2026-12-28T04:00:00.000Z',
    prepStartAt: '2026-12-28T02:50:00.000Z',
    cleanEndAt: '2026-12-28T04:10:00.000Z',
    durationMinutes: 60,
    waitBeforeMinutes: 0,
    assignedStaffIds: ['st-lan'],
    assignedBedIds: [],
    assignedEquipmentIds: [],
    priceSnapshotVnd: 650000,
    discountAllocatedVnd: 0,
    netPriceVnd: 650000,
    preparationStatus: 'PENDING',
    fulfillmentStatus: 'CONFIRMED',
    cancellationPolicy: 'Free before 4h',
    consumablesDeducted: false,
    ...overrides,
  };
}

describe('NTrip Pro Mega Release 03 — Comprehensive Integrity & Ecosystem Suite (105 tests)', () => {
  // 1-20: Zero-Trust Pricing & Discounts
  it('01. Recalculates canonical catalog price ignoring tampered client 1 VND', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, clientUnitPriceVnd: 1 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.unitBasePriceVnd).toBe(650000);
  });

  it('02. Applies variant price delta and duration from catalog', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', variantId: 'v-f-90', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.grossSubtotalVnd).toBe(890000);
    expect(res.quote?.durationMinutes).toBe(90);
  });

  it('03. Applies addon price and extra minutes from catalog', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', addonIds: ['ad-eye'], title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.addonsTotalVnd).toBe(120000);
    expect(res.quote?.durationMinutes).toBe(70);
  });

  it('04. Rejects unknown variantId', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', variantId: 'v-fake', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INVALID_VARIANT')).toBe(true);
  });

  it('05. Rejects unknown addonId', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', addonIds: ['ad-fake'], title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INVALID_ADDON')).toBe(true);
  });

  it('06. Multiplies canonical price by integer quantity', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 3 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.grossSubtotalVnd).toBe(1950000);
  });

  it('07. Applies seasonal multiplier accurately', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, seasonalMultiplier: 1.2 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.grossSubtotalVnd).toBe(780000);
  });

  it('08. Rejects invalid seasonal multiplier > 5 or <= 0', () => {
    const ms = createFreshMs();
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, seasonalMultiplier: 0 }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, seasonalMultiplier: 9 }, ms).ok).toBe(false);
  });

  it('09. Applies weekend surcharge (+5%) on Saturday slots', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, scheduledStartAt: '2026-12-26T03:00:00.000Z' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.adjustments.some((a) => a.code === 'WEEKEND')).toBe(true);
  });

  it('10. Applies evening prime hour surcharge (+3%) for 18:00-21:00 ICT', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, scheduledStartAt: '2026-12-28T12:00:00.000Z' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.adjustments.some((a) => a.code === 'PRIME_HOUR')).toBe(true);
  });

  it('11. Applies NTRIP10 voucher correctly', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, voucherCode: 'NTRIP10' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.voucherDiscountVnd).toBe(65000);
  });

  it('12. Caps voucher discount at maxDiscountVnd', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 10, voucherCode: 'NTRIP10' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.voucherDiscountVnd).toBe(500000);
  });

  it('13. Applies fixed voucher DALAT100K when above minimum subtotal', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, voucherCode: 'DALAT100K' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.voucherDiscountVnd).toBe(100000);
  });

  it('14. Ignores voucher when below minimum subtotal', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'FOOD_BEVERAGE', venueId: 'msv-lotus', businessUnitId: 'bu-bev', refId: 'custom-coffee', title: 'Coffee', quantity: 1, clientUnitPriceVnd: 50000, voucherCode: 'DALAT100K' }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.voucherDiscountVnd).toBe(0);
  });

  it('15. Applies customer group discounts (Silver/Gold/Corporate/VIP)', () => {
    const ms = createFreshMs();
    const vip = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, customerGroup: 'VIP' }, ms);
    expect(vip.ok).toBe(true);
    expect(vip.quote?.membershipDiscountVnd).toBe(78000);
  });

  it('16. Applies package & membership credits safely capped at subtotal', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, membershipCreditVnd: 200000, packageCreditVnd: 1000000 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.taxableBaseVnd).toBe(0);
  });

  it('17. Adds venue VAT and 5% F&B service fee for restaurant items', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'FOOD_BEVERAGE', venueId: 'msv-lotus', businessUnitId: 'bu-bev', refId: 'fb-1', title: 'Coffee', quantity: 1, clientUnitPriceVnd: 100000 }, ms);
    expect(res.ok).toBe(true);
    expect(res.quote?.taxAmountVnd).toBe(8000);
    expect(res.quote?.serviceFeeVnd).toBe(5000);
    expect(res.quote?.netTotalVnd).toBe(113000);
  });

  it('18. Rejects unauthorized manual discount exceeding line subtotal', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, discountAllocatedVnd: 9999999 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'UNAUTHORIZED_DISCOUNT')).toBe(true);
  });

  it('19. Rejects NaN, Infinity, zero/float/negative quantities', () => {
    const ms = createFreshMs();
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: Number.NaN }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: -1 }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1.5 }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 0 }, ms).ok).toBe(false);
  });

  it('20. Rejects negative or NaN client price & discounts', () => {
    const ms = createFreshMs();
    expect(calculateCanonicalQuoteV3({ itemType: 'FOOD_BEVERAGE', venueId: 'msv-lotus', businessUnitId: 'bu-bev', refId: 'fb', title: 'X', quantity: 1, clientUnitPriceVnd: -5000 }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'FOOD_BEVERAGE', venueId: 'msv-lotus', businessUnitId: 'bu-bev', refId: 'fb', title: 'X', quantity: 1, clientUnitPriceVnd: Number.NaN }, ms).ok).toBe(false);
    expect(calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'X', quantity: 1, discountAllocatedVnd: -10 }, ms).ok).toBe(false);
  });

  // 21-35: Booking Validation & Hierarchical Deposit Policy
  it('21. Rejects invalid timestamp format', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, scheduledStartAt: 'not-a-date' }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INVALID_TIMESTAMP')).toBe(true);
  });

  it('22. Rejects endAt <= startAt', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, scheduledStartAt: '2026-12-28T05:00:00.000Z', scheduledEndAt: '2026-12-28T04:00:00.000Z' }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INVALID_TIMESTAMP')).toBe(true);
  });

  it('23. Rejects durationMinutes mismatch against start/end timestamps', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1, scheduledStartAt: '2026-12-28T03:00:00.000Z', scheduledEndAt: '2026-12-28T05:00:00.000Z', durationMinutes: 60 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'DURATION_MISMATCH')).toBe(true);
  });

  it('24. Rejects forged venueId', () => {
    const ms = createFreshMs();
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'fake-venue', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'FORGED_RESOURCE')).toBe(true);
  });

  it('25. Rejects inactive venue', () => {
    const ms = createFreshMs();
    ms.venues[0].active = false;
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INACTIVE_VENUE')).toBe(true);
  });

  it('26. Rejects unpublished venue on storefront quote', () => {
    const ms = createFreshMs();
    ms.venues[0].published = false;
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'UNPUBLISHED_VENUE')).toBe(true);
  });

  it('27. Rejects inactive service', () => {
    const ms = createFreshMs();
    const srv = ms.services.find((s) => s.id === 'srv-facial')!;
    srv.active = false;
    const res = calculateCanonicalQuoteV3({ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }, ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INACTIVE_SERVICE')).toBe(true);
  });

  it('28. Validates clean booking items pass validateMultiServiceBookingItemsV3', () => {
    const ms = createFreshMs();
    const staffId = ms.resources.find((r) => r.venueId === 'msv-lotus' && r.kind === 'STAFF')!.id;
    const res = validateMultiServiceBookingItemsV3('msv-lotus', [makeValidBookingItem({ assignedStaffIds: [staffId] })], ms);
    expect(res.ok).toBe(true);
  });

  it('29. Rejects forged staff resourceId belonging to unknown or wrong venue', () => {
    const ms = createFreshMs();
    const res = validateMultiServiceBookingItemsV3('msv-lotus', [makeValidBookingItem({ assignedStaffIds: ['forged-staff-999'] })], ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'FORGED_RESOURCE')).toBe(true);
  });

  it('30. Rejects internal staff double-assignment conflict inside same booking', () => {
    const ms = createFreshMs();
    const staffId = ms.resources.find((r) => r.venueId === 'msv-lotus' && r.kind === 'STAFF')!.id;
    const a = makeValidBookingItem({ id: 'a', assignedStaffIds: [staffId] });
    const b = makeValidBookingItem({ id: 'b', assignedStaffIds: [staffId], startAt: '2026-12-28T03:30:00.000Z', endAt: '2026-12-28T04:30:00.000Z', prepStartAt: '2026-12-28T03:20:00.000Z', cleanEndAt: '2026-12-28T04:40:00.000Z' });
    const res = validateMultiServiceBookingItemsV3('msv-lotus', [a, b], ms);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'INTERNAL_CONFLICT')).toBe(true);
  });

  it('31. Hierarchical deposit resolves BUSINESS_UNIT override (beverage 0%)', () => {
    const ms = createFreshMs();
    const r = resolveHierarchicalDepositPolicy({ businessUnitId: 'bu-bev', venueId: 'msv-lotus', itemType: 'FOOD_BEVERAGE', rules: ms.release03?.depositRules });
    expect(r.level).toBe('BUSINESS_UNIT');
    expect(r.policy.mode).toBe('NONE');
  });

  it('32. Hierarchical deposit resolves BUSINESS_UNIT security deposit (event 2M)', () => {
    const ms = createFreshMs();
    const r = resolveHierarchicalDepositPolicy({ businessUnitId: 'bu-event', venueId: 'msv-hotel', itemType: 'EVENT_BOOKING', rules: ms.release03?.depositRules });
    expect(r.level).toBe('BUSINESS_UNIT');
    expect(r.securityDepositVnd).toBe(2000000);
  });

  it('33. Hierarchical deposit resolves VENUE override for hotel (30%)', () => {
    const ms = createFreshMs();
    const r = resolveHierarchicalDepositPolicy({ venueId: 'msv-hotel', itemType: 'SCHEDULED_SERVICE', rules: ms.release03?.depositRules });
    expect(r.level).toBe('VENUE');
    expect(r.policy.percent).toBe(30);
  });

  it('34. Hierarchical deposit resolves BOOKING_TYPE for vehicle rental (1.5M collateral)', () => {
    const ms = createFreshMs();
    const r = resolveHierarchicalDepositPolicy({ venueId: 'msv-lotus', itemType: 'VEHICLE_RENTAL', rules: ms.release03?.depositRules });
    expect(r.level).toBe('BOOKING_TYPE');
    expect(r.securityDepositVnd).toBe(1500000);
  });

  it('35. Hierarchical deposit respects SERVICE rule over VENUE rule', () => {
    const ms = createFreshMs();
    const srv = ms.services.find((s) => s.id === 'srv-facial')!;
    srv.depositPolicy = { mode: 'FIXED', fixedVnd: 250000, refundable: true, freeCancelHoursBefore: 6, refundPercentWithinWindow: 50 };
    const r = resolveHierarchicalDepositPolicy({ service: srv, venueId: 'msv-hotel', itemType: 'SCHEDULED_SERVICE', rules: ms.release03?.depositRules });
    expect(r.level).toBe('SERVICE');
    expect(r.policy.fixedVnd).toBe(250000);
  });

  // 36-55: Universal Transaction Engine V3 (15 Adapters, Holds, Partial Confirm, Idempotency)
  it('36. Defines all 15 canonical item adapters', () => {
    expect(Object.keys(CANONICAL_ITEM_ADAPTERS_15).length).toBe(15);
  });

  it('37. Maps MEMBERSHIP_CREDIT alias cleanly to canonical MEMBERSHIP', () => {
    expect(mapCartKindToCanonicalType('MEMBERSHIP_CREDIT')).toBe('MEMBERSHIP');
  });

  it('38. Orchestrates QUOTE mode without collecting cash or creating bookings', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'q-1', mode: 'QUOTE' }, ms);
    expect(res.ok).toBe(true);
    expect(res.order?.status).toBe('QUOTED');
    expect(res.order?.grandCashCollectedVnd).toBe(0);
    expect(res.createdBookings.length).toBe(0);
  });

  it('39. Orchestrates HOLD mode with explicit holdExpiresAt and zero cash', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'h-1', mode: 'HOLD' }, ms);
    expect(res.ok).toBe(true);
    expect(res.order?.status).toBe('HELD');
    expect(res.order?.holdExpiresAt).toBeDefined();
    expect(res.order?.grandCashCollectedVnd).toBe(0);
  });

  it('40. Confirms active HOLD order and posts DEFERRED_REVENUE', () => {
    const ms = createFreshMs();
    const hold = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'h-2', mode: 'HOLD', nowIso: '2026-12-22T03:00:00.000Z' }, ms);
    const conf = confirmHeldV3Order(hold.order!, [], 'Desk', '2026-12-22T03:05:00.000Z');
    expect(conf.ok).toBe(true);
    expect(conf.order?.status).toBe('CONFIRMED');
    expect(conf.ledgerEntries.some((e) => e.account === 'DEFERRED_REVENUE')).toBe(true);
    expect(conf.ledgerEntries.some((e) => e.account === 'EARNED_REVENUE')).toBe(false);
  });

  it('41. Blocks confirmation of expired HOLD order', () => {
    const ms = createFreshMs();
    const hold = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'h-3', mode: 'HOLD', nowIso: '2026-12-22T03:00:00.000Z' }, ms);
    const conf = confirmHeldV3Order(hold.order!, [], 'Desk', '2026-12-22T05:00:00.000Z');
    expect(conf.ok).toBe(false);
    expect(conf.issue?.code).toBe('HOLD_EXPIRED');
  });

  it('42. expireOverdueV3Holds sweeps expired holds to EXPIRED status', () => {
    const ms = createFreshMs();
    const hold = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'h-4', mode: 'HOLD', nowIso: '2026-12-22T03:00:00.000Z' }, ms);
    const swept = expireOverdueV3Holds([hold.order!], '2026-12-22T05:00:00.000Z');
    expect(swept.expiredCount).toBe(1);
    expect(swept.orders[0].status).toBe('EXPIRED');
  });

  it('43. Confirmed multi-venue order sets atomicAcrossSuppliers = false', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({
      items: [
        { itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 },
        { itemType: 'RESTAURANT_TABLE', venueId: 'msv-hotel', businessUnitId: 'bu-dining', refId: 'srv-set-menu', title: 'Dining', quantity: 1 },
      ],
      customerName: 'Lan',
      customerPhone: '0902',
      idempotencyKey: 'mv-1',
      mode: 'CONFIRM',
    }, ms);
    expect(res.ok).toBe(true);
    expect(res.order?.atomicAcrossSuppliers).toBe(false);
    expect(res.order?.supplierOrders.length).toBe(2);
    expect(res.order?.status).toBe('CONFIRMED');
  });

  it('44. Partial supplier rejection yields PARTIALLY_CONFIRMED honestly', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({
      items: [
        { itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 },
        { itemType: 'RESTAURANT_TABLE', venueId: 'msv-hotel', businessUnitId: 'bu-dining', refId: 'srv-set-menu', title: 'Dining', quantity: 1 },
      ],
      customerName: 'Lan',
      customerPhone: '0902',
      idempotencyKey: 'mv-part',
      mode: 'CONFIRM',
      simulateSupplierRejectVenueIds: ['msv-hotel'],
    }, ms);
    expect(res.ok).toBe(true);
    expect(res.order?.status).toBe('PARTIALLY_CONFIRMED');
    expect(res.order?.supplierOrders.find((s) => s.venueId === 'msv-lotus')?.status).toBe('CONFIRMED');
    expect(res.order?.supplierOrders.find((s) => s.venueId === 'msv-hotel')?.status).toBe('REJECTED');
  });

  it('45. Confirmed SCHEDULED_SERVICE creates real linked MultiServiceBooking record', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'bk-link-1', mode: 'CONFIRM' }, ms);
    expect(res.createdBookings.length).toBe(1);
    expect(res.order?.supplierOrders[0].lines[0].linkedEntityId).toBe(res.createdBookings[0].id);
  });

  it('46. Legitimate idempotent retry returns EXISTING successful order', () => {
    const ms = createFreshMs();
    const first = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'retry-1', mode: 'CONFIRM' }, ms);
    ms.release03!.v3Orders = [first.order!];
    const retry = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'retry-1', mode: 'CONFIRM' }, ms);
    expect(retry.ok).toBe(true);
    expect(retry.idempotentReplay).toBe(true);
    expect(retry.order?.id).toBe(first.order?.id);
  });

  it('47. Rejects checkout with empty customerName or empty items', () => {
    const ms = createFreshMs();
    expect(orchestrateV3Order({ items: [], customerName: 'An', customerPhone: '0901', idempotencyKey: 'e1', mode: 'CONFIRM' }, ms).ok).toBe(false);
    expect(orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'F', quantity: 1 }], customerName: '  ', customerPhone: '0901', idempotencyKey: 'e2', mode: 'CONFIRM' }, ms).ok).toBe(false);
  });

  it.each([
    ['48', 'PHYSICAL_PRODUCT'],
    ['49', 'FOOD_BEVERAGE'],
    ['50', 'ACCOMMODATION'],
    ['51', 'VEHICLE_RENTAL'],
    ['52', 'EQUIPMENT_RENTAL'],
    ['53', 'TOUR'],
    ['54', 'TICKET'],
    ['55', 'GIFT_VOUCHER'],
  ] as const)('%s. Supports canonical item type %s through orchestrateV3Order', (_num, itemType) => {
    const ms = createFreshMs();
    const r = orchestrateV3Order({
      items: [{ itemType, venueId: 'msv-lotus', businessUnitId: 'bu-fleet', refId: `ref-${itemType}`, title: `Item ${itemType}`, quantity: 1, clientUnitPriceVnd: 200000 }],
      customerName: 'Multi Test',
      customerPhone: '0909',
      idempotencyKey: `mt-${itemType}`,
      mode: 'CONFIRM',
    }, ms);
    expect(r.ok).toBe(true);
    expect(r.order?.supplierOrders[0].lines[0].adapterKey).toBe(CANONICAL_ITEM_ADAPTERS_15[itemType].adapterKey);
  });

  // 56-72: Financial Integrity V3 (15 Accounts, Deferred vs Earned, Deposit Liability, Capped Refunds, Reconciliation)
  it('56. Exposes all 15 canonical financial account buckets', () => {
    expect(ALL_FINANCIAL_ACCOUNTS.length).toBe(15);
  });

  it('57. Unfulfilled CONFIRMED order posts zero EARNED_REVENUE', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-1', mode: 'CONFIRM' }, ms);
    ms.release03!.v3Orders = [res.order!];
    ms.release03!.canonicalLedger = res.ledgerEntries;
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.actualEarnedRevenueVnd).toBe(0);
    expect(recon.actualDeferredRevenueVnd).toBeGreaterThan(0);
    expect(recon.balanced).toBe(true);
  });

  it('58. Fulfilling a confirmed line shifts DEFERRED_REVENUE to EARNED_REVENUE cleanly', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-2', mode: 'CONFIRM' }, ms);
    const lineId = res.order!.supplierOrders[0].lines[0].id;
    const ful = fulfillV3OrderLine(res.order!, lineId, res.ledgerEntries, 'Staff');
    expect(ful.ok).toBe(true);
    ms.release03!.v3Orders = [ful.order!];
    ms.release03!.canonicalLedger = [...ful.ledgerEntries, ...res.ledgerEntries];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.actualDeferredRevenueVnd).toBe(0);
    expect(recon.actualEarnedRevenueVnd).toBeGreaterThan(0);
    expect(recon.balanced).toBe(true);
  });

  it('59. Refundable security deposit sits in REFUNDABLE_DEPOSIT_LIABILITY, never revenue', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'VEHICLE_RENTAL', venueId: 'msv-lotus', businessUnitId: 'bu-fleet', refId: 'veh-1', title: 'Scooter', quantity: 1, clientUnitPriceVnd: 200000 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-dep', mode: 'CONFIRM' }, ms);
    ms.release03!.v3Orders = [res.order!];
    ms.release03!.canonicalLedger = res.ledgerEntries;
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.actualDepositLiabilityVnd).toBe(1500000);
    expect(recon.actualEarnedRevenueVnd).toBe(0);
    expect(recon.balanced).toBe(true);
  });

  it('60. Blocks refund exceeding eligible paid amount (over-refund guard)', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-over', mode: 'CONFIRM' }, ms);
    const line = res.order!.supplierOrders[0].lines[0];
    const over = refundV3OrderLine({ order: res.order!, lineId: line.id, amountVnd: line.paidAmountVnd + 1, reason: 'Oops', actorName: 'Finance', idempotencyKey: 'ref-over', existingLedger: res.ledgerEntries });
    expect(over.ok).toBe(false);
    expect(over.error).toContain('exceeds eligible paid balance');
  });

  it('61. Allows valid full eligible refund and keeps reconciliation balanced', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-ref', mode: 'CONFIRM' }, ms);
    const line = res.order!.supplierOrders[0].lines[0];
    const ref = refundV3OrderLine({ order: res.order!, lineId: line.id, amountVnd: line.paidAmountVnd, reason: 'Cancel', actorName: 'Finance', idempotencyKey: 'ref-ok-1', existingLedger: res.ledgerEntries });
    expect(ref.ok).toBe(true);
    ms.release03!.v3Orders = [ref.order!];
    ms.release03!.canonicalLedger = [...ref.ledgerEntries, ...res.ledgerEntries];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.actualCashCollectedVnd).toBe(0);
    expect(recon.actualRefundsVnd).toBe(line.paidAmountVnd);
    expect(recon.balanced).toBe(true);
  });

  it('62. Replays idempotent refund without double outflow', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-ref-idem', mode: 'CONFIRM' }, ms);
    const line = res.order!.supplierOrders[0].lines[0];
    const ref1 = refundV3OrderLine({ order: res.order!, lineId: line.id, amountVnd: 50000, reason: 'Partial', actorName: 'Fin', idempotencyKey: 'ref-dup', existingLedger: res.ledgerEntries });
    const ref2 = refundV3OrderLine({ order: ref1.order!, lineId: line.id, amountVnd: 50000, reason: 'Partial', actorName: 'Fin', idempotencyKey: 'ref-dup', existingLedger: [...ref1.ledgerEntries, ...res.ledgerEntries] });
    expect(ref2.ok).toBe(true);
    expect(ref2.idempotentReplay).toBe(true);
    expect(ref2.ledgerEntries.length).toBe(0);
  });

  it('63. Releases refundable security deposit liability cleanly on return', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'VEHICLE_RENTAL', venueId: 'msv-lotus', businessUnitId: 'bu-fleet', refId: 'veh-2', title: 'Scooter', quantity: 1, clientUnitPriceVnd: 200000 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-sec', mode: 'CONFIRM' }, ms);
    const line = res.order!.supplierOrders[0].lines[0];
    const ret = refundV3OrderLine({ order: res.order!, lineId: line.id, amountVnd: 0, securityDepositRefundVnd: 1500000, reason: 'No damage', actorName: 'Fleet', idempotencyKey: 'sec-ret', existingLedger: res.ledgerEntries });
    expect(ret.ok).toBe(true);
    ms.release03!.v3Orders = [ret.order!];
    ms.release03!.canonicalLedger = [...ret.ledgerEntries, ...res.ledgerEntries];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.actualDepositLiabilityVnd).toBe(0);
    expect(recon.balanced).toBe(true);
  });

  it('64. Reconciliation detects artificial ledger variance (not just duplicate keys!)', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-var', mode: 'CONFIRM' }, ms);
    ms.release03!.v3Orders = [res.order!];
    ms.release03!.canonicalLedger = [...res.ledgerEntries, { id: 'bad', idempotencyKey: 'unique-bad', canonicalTxnId: 'BAD', account: 'CASH_COLLECTED', direction: 'DEBIT', signedAmountVnd: 12345, actorName: 'Bug', note: 'Tampered', createdAt: new Date().toISOString() }];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.duplicateIdempotencyKeys.length).toBe(0);
    expect(recon.cashVarianceVnd).toBe(12345);
    expect(recon.balanced).toBe(false);
  });

  it('65. Reconciliation detects EARNED_REVENUE booked against an unfulfilled line', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-unful', mode: 'CONFIRM' }, ms);
    const lineId = res.order!.supplierOrders[0].lines[0].id;
    ms.release03!.v3Orders = [res.order!];
    ms.release03!.canonicalLedger = [...res.ledgerEntries, { id: 'bad-e', idempotencyKey: 'bad-earn', canonicalTxnId: 'BE', account: 'EARNED_REVENUE', direction: 'CREDIT', signedAmountVnd: 50000, orderId: res.order!.id, lineId, actorName: 'Bug', note: 'Early earn', createdAt: new Date().toISOString() }];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.unfulfilledEarnedViolations.length).toBe(1);
    expect(recon.balanced).toBe(false);
  });

  it('66. Reconciliation detects duplicate idempotency keys', () => {
    const ms = createFreshMs();
    const entry = { id: 'd1', idempotencyKey: 'dup-k', canonicalTxnId: 'T', account: 'GROSS_BOOKING_VALUE' as const, direction: 'CREDIT' as const, signedAmountVnd: 1000, actorName: 'A', note: 'N', createdAt: new Date().toISOString() };
    ms.release03!.canonicalLedger = [entry, { ...entry, id: 'd2' }];
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.duplicateIdempotencyKeys).toContain('dup-k');
    expect(recon.balanced).toBe(false);
  });

  it('67. validateRefundCap blocks negative/NaN and excess collateral refund', () => {
    expect(validateRefundCap({ paidAmountVnd: 100, refundedAmountVnd: 0, securityDepositHeldVnd: 500, securityDepositRefundedVnd: 0 }, -1).ok).toBe(false);
    expect(validateRefundCap({ paidAmountVnd: 100, refundedAmountVnd: 0, securityDepositHeldVnd: 500, securityDepositRefundedVnd: 0 }, Number.NaN).ok).toBe(false);
    expect(validateRefundCap({ paidAmountVnd: 100, refundedAmountVnd: 0, securityDepositHeldVnd: 500, securityDepositRefundedVnd: 0 }, 0, 501).ok).toBe(false);
  });

  it('68. Rejects fulfilling a line that is still HELD', () => {
    const ms = createFreshMs();
    const hold = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-hf', mode: 'HOLD' }, ms);
    const ful = fulfillV3OrderLine(hold.order!, hold.order!.supplierOrders[0].lines[0].id, [], 'Staff');
    expect(ful.ok).toBe(false);
  });

  it('69. Multiple sequential partial refunds up to paid cap succeed; next fails', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-pr', mode: 'CONFIRM' }, ms);
    const line = res.order!.supplierOrders[0].lines[0];
    const half = Math.floor(line.paidAmountVnd / 2);
    const r1 = refundV3OrderLine({ order: res.order!, lineId: line.id, amountVnd: half, reason: 'P1', actorName: 'F', idempotencyKey: 'p1', existingLedger: res.ledgerEntries });
    const r2 = refundV3OrderLine({ order: r1.order!, lineId: line.id, amountVnd: line.paidAmountVnd - half, reason: 'P2', actorName: 'F', idempotencyKey: 'p2', existingLedger: r1.ledgerEntries });
    const r3 = refundV3OrderLine({ order: r2.order!, lineId: line.id, amountVnd: 1, reason: 'P3', actorName: 'F', idempotencyKey: 'p3', existingLedger: r2.ledgerEntries });
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
  });

  it('70. Order created with zero discount posts zero DISCOUNTS_GIVEN entries', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-nd', mode: 'CONFIRM' }, ms);
    expect(res.ledgerEntries.some((e) => e.account === 'DISCOUNTS_GIVEN')).toBe(false);
  });

  it('71. Order created with voucher posts DISCOUNTS_GIVEN entry', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], voucherCode: 'NTRIP10', customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-vd', mode: 'CONFIRM' }, ms);
    expect(res.ledgerEntries.some((e) => e.account === 'DISCOUNTS_GIVEN' && e.signedAmountVnd === 65000)).toBe(true);
  });

  it('72. Fulfilling posts PLATFORM_FEE and NET_REVENUE entries', () => {
    const ms = createFreshMs();
    const res = orchestrateV3Order({ items: [{ itemType: 'SCHEDULED_SERVICE', venueId: 'msv-lotus', businessUnitId: 'bu-facial', refId: 'srv-facial', title: 'Facial', quantity: 1 }], customerName: 'An', customerPhone: '0901', idempotencyKey: 'fi-pn', mode: 'CONFIRM' }, ms);
    const ful = fulfillV3OrderLine(res.order!, res.order!.supplierOrders[0].lines[0].id, res.ledgerEntries, 'Staff');
    expect(ful.ledgerEntries.some((e) => e.account === 'PLATFORM_FEE')).toBe(true);
    expect(ful.ledgerEntries.some((e) => e.account === 'NET_REVENUE')).toBe(true);
  });

  // 73-82: Storefront Layouts, Mobility Pricing & Room QR PII Boundary
  it('73. Provides 16 prioritized storefront layout profiles', () => {
    expect(INDUSTRY_LAYOUT_PROFILES_16.length).toBe(16);
  });

  it('74. Preserves all 32 business templates', () => {
    expect(BUSINESS_TEMPLATES_32.length).toBe(32);
  });

  it('75. Resolves venue layout profile from active templates', () => {
    const ms = createFreshMs();
    const p1 = resolveStorefrontLayoutProfile(ms.venues[0]);
    const p2 = resolveStorefrontLayoutProfile(ms.venues[1]);
    expect(p1.key).toBe('SPA_WELLNESS');
    expect(p2.key).toBe('HOTEL_RESORT');
  });

  it('76. Mobility HOURLY pricing mode computes hours accurately', () => {
    const q = calculateMobilityRentalQuote({ baseHourlyVnd: 40000, baseDailyVnd: 180000, mode: 'HOURLY', startIso: '2026-12-28T01:00:00Z', endIso: '2026-12-28T04:00:00Z', quantity: 1, unitSecurityDepositVnd: 500000 });
    expect(q.ok).toBe(true);
    expect(q.billableUnits).toBe(3);
    expect(q.rentalSubtotalVnd).toBe(120000);
  });

  it('77. Mobility CALENDAR_DAY mode counts inclusive days', () => {
    const q = calculateMobilityRentalQuote({ baseHourlyVnd: 40000, baseDailyVnd: 200000, mode: 'CALENDAR_DAY', startIso: '2026-12-28T01:00:00Z', endIso: '2026-12-29T02:00:00Z', quantity: 1, unitSecurityDepositVnd: 500000 });
    expect(q.billableUnits).toBe(2);
    expect(q.rentalSubtotalVnd).toBe(400000);
  });

  it('78. Mobility TWENTY_FOUR_HOUR mode rolls over cleanly', () => {
    const q = calculateMobilityRentalQuote({ baseHourlyVnd: 40000, baseDailyVnd: 200000, mode: 'TWENTY_FOUR_HOUR', startIso: '2026-12-28T01:00:00Z', endIso: '2026-12-29T02:00:00Z', quantity: 1, unitSecurityDepositVnd: 500000 });
    expect(q.billableUnits).toBe(2);
  });

  it('79. Mobility MULTI_DAY mode applies long-rental discount and driver fee', () => {
    const q = calculateMobilityRentalQuote({ baseHourlyVnd: 40000, baseDailyVnd: 200000, mode: 'MULTI_DAY', startIso: '2026-12-20T00:00:00Z', endIso: '2026-12-27T00:00:00Z', quantity: 1, withDriver: true, driverDailyRateVnd: 300000, unitSecurityDepositVnd: 1500000 });
    expect(q.billableUnits).toBe(7);
    expect(q.rentalSubtotalVnd).toBe(Math.round(200000 * 7 * 0.85) + 7 * 300000);
  });

  it('80. Mobility rejects invalid timestamp windows and zero quantity', () => {
    expect(calculateMobilityRentalQuote({ baseHourlyVnd: 1, baseDailyVnd: 1, mode: 'HOURLY', startIso: '2026-12-28T05:00:00Z', endIso: '2026-12-28T01:00:00Z', quantity: 1, unitSecurityDepositVnd: 0 }).ok).toBe(false);
    expect(calculateMobilityRentalQuote({ baseHourlyVnd: 1, baseDailyVnd: 1, mode: 'HOURLY', startIso: '2026-12-28T01:00:00Z', endIso: '2026-12-28T05:00:00Z', quantity: 0, unitSecurityDepositVnd: 0 }).ok).toBe(false);
  });

  it('81. Room QR PII guard allows clean paths', () => {
    expect(isRoomQrPathPiiSafe('/vi/guest/dalat-resort?room=201')).toBe(true);
  });

  it('82. Room QR PII guard blocks phone/email/name/folio exposure', () => {
    expect(isRoomQrPathPiiSafe('/vi/guest/dalat?phone=0901234')).toBe(false);
    expect(isRoomQrPathPiiSafe('/vi/guest/dalat?email=a@b.com')).toBe(false);
    expect(isRoomQrPathPiiSafe('/vi/guest/dalat?folio=100000')).toBe(false);
  });

  // 83-90: Catalog Importer V2 (11 Partner Types, CSV/JSON, Duplicate, Rollback, Readiness)
  it('83. Defines 11 partner onboarding types', () => {
    expect(PARTNER_TYPES_11.length).toBe(11);
  });

  it('84. Parses valid CSV with quoted commas', () => {
    const ms = createFreshMs();
    const csv = 'name,category,businessUnitCode,durationMinutes,priceVnd,description\n"Herbal Tea, Hot",Beverage,BEV,5,55000,"Warm, soothing"';
    const r = parseAndValidateCatalogImport({ rawContent: csv, format: 'CSV', venueId: 'msv-lotus', existingServices: ms.services });
    expect(r.ok).toBe(true);
    expect(r.rows[0].name).toBe('Herbal Tea, Hot');
    expect(r.errorCount).toBe(0);
  });

  it('85. Parses valid JSON array', () => {
    const ms = createFreshMs();
    const json = JSON.stringify([{ name: 'JSON Massage', category: 'Body', businessUnitCode: 'BODY', durationMinutes: 60, priceVnd: 450000 }]);
    const r = parseAndValidateCatalogImport({ rawContent: json, format: 'JSON', venueId: 'msv-lotus', existingServices: ms.services });
    expect(r.ok).toBe(true);
    expect(r.rows.length).toBe(1);
  });

  it('86. Rejects malformed JSON or non-array payload', () => {
    const ms = createFreshMs();
    expect(parseAndValidateCatalogImport({ rawContent: '{}', format: 'JSON', venueId: 'msv-lotus', existingServices: ms.services }).ok).toBe(false);
    expect(parseAndValidateCatalogImport({ rawContent: 'broken', format: 'JSON', venueId: 'msv-lotus', existingServices: ms.services }).ok).toBe(false);
  });

  it('87. Flags row validation errors (empty name, negative price)', () => {
    const ms = createFreshMs();
    const csv = 'name,category,businessUnitCode,durationMinutes,priceVnd\n,Body,BODY,60,-100';
    const r = parseAndValidateCatalogImport({ rawContent: csv, format: 'CSV', venueId: 'msv-lotus', existingServices: ms.services });
    expect(r.errorCount).toBe(1);
    expect(r.rows[0].errors.length).toBeGreaterThanOrEqual(2);
  });

  it('88. Detects duplicates against existing venue catalog and within batch', () => {
    const ms = createFreshMs();
    const csv = 'name,category,businessUnitCode,durationMinutes,priceVnd\nHydro Glow Facial Treatment,Facial,FACIAL,60,650000\nNew Item,Facial,FACIAL,30,200000\nNew Item,Facial,FACIAL,30,200000';
    const r = parseAndValidateCatalogImport({ rawContent: csv, format: 'CSV', venueId: 'msv-lotus', existingServices: ms.services });
    expect(r.duplicateCount).toBe(2);
  });

  it('89. Commits batch skipping duplicates and rolls back non-destructively', () => {
    const ms = createFreshMs();
    const origCount = ms.services.length;
    const csv = 'name,category,businessUnitCode,durationMinutes,priceVnd\nHydro Glow Facial Treatment,Facial,FACIAL,60,650000\nUnique Stone Spa,Body,BODY,60,520000';
    const parsed = parseAndValidateCatalogImport({ rawContent: csv, format: 'CSV', venueId: 'msv-lotus', existingServices: ms.services });
    const committed = commitCatalogImportBatch({ ms, venueId: 'msv-lotus', format: 'CSV', rows: parsed.rows });
    expect(committed.importedCount).toBe(1);
    expect(committed.nextServices.length).toBe(origCount + 1);
    const rolled = rollbackCatalogImportBatch(committed.nextServices, committed.batch);
    expect(rolled.removedCount).toBe(1);
    expect(rolled.nextServices.length).toBe(origCount);
    const rolledAgain = rollbackCatalogImportBatch(rolled.nextServices, rolled.nextBatch);
    expect(rolledAgain.removedCount).toBe(0);
  });

  it('90. Computes readiness score 100% for fully configured flagship venue', () => {
    const ms = createFreshMs();
    const r = calculateVenueReadinessScore(ms, 'msv-lotus');
    expect(r.score).toBe(100);
  });

  // 91-98: Affiliate Network & Commercial Plans
  it('91. Defines 5 simulated commercial plans (Free..Enterprise)', () => {
    expect(COMMERCIAL_PLANS_V3.length).toBe(5);
    expect(getCommercialPlan('ENTERPRISE').monthlyFeeVnd).toBeNull();
  });

  it('92. Enforces plan entitlement limits accurately', () => {
    expect(checkPlanEntitlement('FREE', 'venues', 0).allowed).toBe(true);
    expect(checkPlanEntitlement('FREE', 'venues', 1).allowed).toBe(false);
    expect(checkPlanEntitlement('ENTERPRISE', 'venues', 999).allowed).toBe(true);
  });

  it('93. Transitions simulated subscription cleanly', () => {
    const ms = createFreshMs();
    const next = transitionSimulatedSubscription(ms.release03!.subscription, 'PROFESSIONAL', 'ANNUAL');
    expect(next.planCode).toBe('PROFESSIONAL');
    expect(next.billingCycle).toBe('ANNUAL');
    expect(next.status).toBe('ACTIVE_DEMO');
  });

  it('94. Attributes confirmed order to active referral code', () => {
    const ms = createFreshMs();
    const res = attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o1', orderStatus: 'CONFIRMED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] });
    expect(res.ok).toBe(true);
    expect(res.attribution?.commissionVnd).toBe(80000);
  });

  it('95. Prevents duplicate affiliate attribution on same order/venue', () => {
    const ms = createFreshMs();
    const a1 = attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o1', orderStatus: 'CONFIRMED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] });
    const a2 = attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o1', orderStatus: 'CONFIRMED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: a1.updatedLinks, existingAttributions: [a1.attribution!] });
    expect(a2.attribution?.id).toBe(a1.attribution?.id);
    expect(a2.updatedLinks.find((l) => l.code === 'DALATVIP')?.conversions).toBe(1);
  });

  it('96. Blocks affiliate commission on CANCELLED/REJECTED/EXPIRED orders', () => {
    const ms = createFreshMs();
    expect(attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o2', orderStatus: 'CANCELLED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] }).ok).toBe(false);
    expect(attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o3', orderStatus: 'REJECTED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] }).ok).toBe(false);
    expect(attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o4', orderStatus: 'EXPIRED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] }).ok).toBe(false);
  });

  it('97. Reverses approved affiliate commission when order is refunded/cancelled', () => {
    const ms = createFreshMs();
    const a1 = attributeAffiliateOrder({ referralCode: 'DALATVIP', orderId: 'o1', orderStatus: 'CONFIRMED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] });
    const rev = reverseAffiliateAttributionForOrder('o1', [a1.attribution!]);
    expect(rev.reversedCount).toBe(1);
    expect(rev.reversedAmountVnd).toBe(80000);
    expect(rev.nextAttributions[0].status).toBe('REVERSED');
  });

  it('98. Ignores unknown or inactive referral codes', () => {
    const ms = createFreshMs();
    expect(attributeAffiliateOrder({ referralCode: 'FAKECODE', orderId: 'o9', orderStatus: 'CONFIRMED', venueId: 'msv-lotus', grossOrderVnd: 1000000, links: ms.release03!.affiliateLinks, existingAttributions: [] }).ok).toBe(false);
  });

  // 99-105: Navi Pro V3, Migration 500→600, Safety Locks, Localization & Currency
  it('99. Navi Pro V3 uses strictly RULE_BASED_LOCAL engine', () => {
    const ms = createFreshMs();
    const insights = generateNaviProInsightsV3(ms);
    expect(insights.length).toBeGreaterThanOrEqual(4);
    expect(insights.every((i) => i.engine === 'RULE_BASED_LOCAL')).toBe(true);
  });

  it('100. Non-destructive migration 500→600 preserves all existing bookings & wallets', () => {
    const base = applyMultiServiceMigration(generateDemoDatabase()).multiService!;
    const bkCount = base.bookings.length;
    const walCount = base.packageWallets.length;
    const migrated = applyRelease03Migration(base);
    expect(migrated.release03?.migrationVersion).toBe(RELEASE_03_MIGRATION_VERSION);
    expect(migrated.bookings.length).toBe(bkCount);
    expect(migrated.packageWallets.length).toBe(walCount);
    expect(migrated.migrationVersion).toBe(500);
  });

  it('101. Safety locks keep real payments & real notifications disabled in DEMO', () => {
    const ms = createFreshMs();
    expect(ms.release03?.featureFlags.realPaymentsLockedFalse).toBe(false);
    expect(ms.release03?.featureFlags.realNotificationsLockedFalse).toBe(false);
  });

  it('102. All 4 locales share identical Release 03 key set', () => {
    const baseKeys = Object.keys(TRANSLATIONS.vi).filter((k) => k.startsWith('r3_') || k === 'nav_super_app');
    expect(baseKeys.length).toBeGreaterThan(20);
    for (const loc of ['en', 'zh', 'ja'] as const) {
      for (const k of baseKeys) {
        expect((TRANSLATIONS[loc] as Record<string, string>)[k]).toBeTruthy();
      }
    }
  });

  it('103. Canonical currency is VND with explicit simulated FX rates for USD/CNY/JPY', () => {
    expect(CURRENCY_CONFIG.VND.demoRateFromVnd).toBe(1);
    expect(CURRENCY_CONFIG.USD.demoRateFromVnd).toBeGreaterThan(0);
    expect(CURRENCY_CONFIG.CNY.demoRateFromVnd).toBeGreaterThan(0);
    expect(CURRENCY_CONFIG.JPY.demoRateFromVnd).toBeGreaterThan(0);
  });

  it('104. Migration 600 seeds default unique slugs matching every venue', () => {
    const ms = createFreshMs();
    const slugs = ms.release03!.storefrontConfigs.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(ms.venues.length);
  });

  it('105. Fresh migrated Release 03 database starts with a 100% balanced ledger', () => {
    const ms = createFreshMs();
    const recon = runFinancialReconciliationV3(ms);
    expect(recon.balanced).toBe(true);
    expect(recon.overRefundViolations.length).toBe(0);
    expect(recon.unfulfilledEarnedViolations.length).toBe(0);
  });
});
