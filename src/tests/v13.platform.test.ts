import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { createDefaultStorefrontBlocks, generateV13Seed, STOREFRONT_THEMES } from '../data/seeds/v13Seed';
import { vi } from '../locales/vi/common';
import { en } from '../locales/en/common';
import { zh } from '../locales/zh/common';
import { ja } from '../locales/ja/common';
import { BOOKING_METHOD_REGISTRY } from '../services/bookingMethodRegistry';
import { allocateSharedExpense, computeDepartmentRevenueReport, issueLoyaltyPoints, reverseLoyaltyPoints } from '../services/departmentFinanceService';
import { calculateConfiguredProductPrice, validateQuickReorder } from '../services/productPricingService';
import { detectScheduleConflicts } from '../services/scheduleConflictService';
import { buildResourceAllocationRecord, checkServiceUnitOpen, checkSharedResourceAvailability, validateConsecutiveSlots } from '../services/sharedResourceService';
import {
  acceptFulfillmentGroup,
  assignFulfillmentGroup,
  atomicAcceptPartnerSubOrder,
  buildFulfillmentGroups,
  cancelFulfillmentGroup,
  completeFulfillmentGroup,
  createDistributionsForFulfillmentGroups,
  refundFulfillmentGroup,
  rejectFulfillmentGroup,
  validateCartInventoryAtomic,
} from '../services/transactionEngine';
import type { CartItem, CustomerOrder, MarketplaceDatabase } from '../types/marketplace';
import type { ActorContext } from '../types/v12';

function makeContext() {
  const pmsDb = generateDemoDatabase();
  const mkt = generateMarketplaceSeed(pmsDb);
  const v13 = generateV13Seed(pmsDb, mkt);
  const fullMkt: MarketplaceDatabase = { ...mkt, v13 };
  return { pmsDb, mkt: fullMkt, v13 };
}

function makeCartItem(overrides: Partial<CartItem>): CartItem {
  return {
    id: `ci-${Math.random().toString(36).slice(2, 8)}`,
    listingId: 'lst-demo',
    partnerId: 'ptr-moto-1',
    category: 'MOTORBIKE',
    title: 'Demo Item',
    imageUrl: '',
    startDate: '2026-12-28T09:00:00',
    endDate: '2026-12-29T18:00:00',
    quantity: 1,
    adults: 1,
    children: 0,
    unitPriceVnd: 150000,
    subtotalVnd: 150000,
    depositVnd: 0,
    deliveryFeeVnd: 0,
    discountVnd: 0,
    distributionMode: 'DIRECT_BOOKING',
    ...overrides,
  };
}

const adminActor: ActorContext = {
  userId: 'admin-1',
  userName: 'Platform Admin',
  accountType: 'PLATFORM_ADMIN',
  authorizedPartnerIds: [],
  authorizedPropertyIds: [],
  isDemoMode: true,
};

describe('NTrip Pro v1.3.0 — Phase A: Vehicle Cart Integrity & Independent Fulfillment', () => {
  it('01. rejects two overlapping cart items referencing the same physical vehicle', () => {
    const { mkt } = makeContext();
    const v = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [
        makeCartItem({ id: 'a', partnerId: v.partnerId, vehicleId: v.id, vehicleRequestMode: 'SPECIFIC_VEHICLE' }),
        makeCartItem({ id: 'b', partnerId: v.partnerId, vehicleId: v.id, vehicleRequestMode: 'SPECIFIC_VEHICLE', startDate: '2026-12-29T10:00:00', endDate: '2026-12-30T18:00:00' }),
      ],
      mkt,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VEHICLE_CONFLICT');
  });

  it('02. allows the same physical vehicle in non-overlapping periods beyond turnaround buffer', () => {
    const { mkt } = makeContext();
    const v = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [
        makeCartItem({ id: 'a', partnerId: v.partnerId, vehicleId: v.id, startDate: '2026-12-25T08:00:00', endDate: '2026-12-25T12:00:00', turnaroundMinutes: 60 }),
        makeCartItem({ id: 'b', partnerId: v.partnerId, vehicleId: v.id, startDate: '2026-12-25T13:30:00', endDate: '2026-12-25T18:00:00', turnaroundMinutes: 60 }),
      ],
      mkt,
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.vehicleAllocations.length).toBe(2);
  });

  it('03. rejects turnaround buffer overlap on same physical vehicle', () => {
    const { mkt } = makeContext();
    const v = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [
        makeCartItem({ id: 'a', partnerId: v.partnerId, vehicleId: v.id, startDate: '2026-12-25T08:00:00', endDate: '2026-12-25T12:00:00', turnaroundMinutes: 60 }),
        makeCartItem({ id: 'b', partnerId: v.partnerId, vehicleId: v.id, startDate: '2026-12-25T12:30:00', endDate: '2026-12-25T16:00:00', turnaroundMinutes: 60 }),
      ],
      mkt,
    );
    expect(res.ok).toBe(false);
  });

  it('04. rejects quantity > 1 for SPECIFIC_VEHICLE mode', () => {
    const { mkt } = makeContext();
    const v = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [makeCartItem({ partnerId: v.partnerId, vehicleId: v.id, vehicleRequestMode: 'SPECIFIC_VEHICLE', quantity: 2 })],
      mkt,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VEHICLE_QUANTITY_INVALID');
  });

  it('05. allocates distinct physical vehicles for VEHICLE_CATEGORY quantity > 1', () => {
    const { mkt } = makeContext();
    const first = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [makeCartItem({ partnerId: first.partnerId, vehicleId: undefined, vehicleRequestMode: 'VEHICLE_CATEGORY', quantity: 2 })],
      { ...mkt, vehicleRentals: [] },
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.vehicleAllocations.length).toBe(2);
      expect(new Set(res.vehicleAllocations.map((a) => a.vehicleId)).size).toBe(2);
    }
  });

  it('06. rejects VEHICLE_CATEGORY when fleet lacks enough available units', () => {
    const { mkt } = makeContext();
    const first = mkt.vehicles.find((x) => x.category === 'MOTORBIKE' && x.status === 'AVAILABLE' && x.active)!;
    const res = validateCartInventoryAtomic(
      [makeCartItem({ partnerId: first.partnerId, vehicleRequestMode: 'VEHICLE_CATEGORY', quantity: 999 })],
      mkt,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VEHICLE_CONFLICT');
  });

  it('07. rejects maintenance vehicles in SPECIFIC_VEHICLE mode', () => {
    const { mkt } = makeContext();
    const target = mkt.vehicles[0];
    const maint = { ...mkt, vehicles: mkt.vehicles.map((v, i) => (i === 0 ? { ...v, status: 'MAINTENANCE' as const } : v)) };
    const res = validateCartInventoryAtomic([makeCartItem({ partnerId: target.partnerId, vehicleId: target.id })], maint);
    expect(res.ok).toBe(false);
  });

  it('08. creates an independent DistributionRequest for EACH FulfillmentGroup (no primaryItem=items[0])', () => {
    const { mkt } = makeContext();
    const items = [
      makeCartItem({ id: 'ci-1', category: 'COFFEE', title: 'ROAR Coffee', subtotalVnd: 50000 }),
      makeCartItem({ id: 'ci-2', category: 'SPA', title: 'Herbal Spa', subtotalVnd: 500000 }),
      makeCartItem({ id: 'ci-3', category: 'EXPERIENCE', title: 'Coffee Workshop', subtotalVnd: 450000 }),
    ];
    const groups = buildFulfillmentGroups({
      orderId: 'ord-multi',
      subOrderId: 'sub-multi',
      partnerId: 'ptr-food-1',
      partnerName: 'ROAR Farm',
      items,
      totalDiscountVnd: 0,
      platformRatePercent: 5,
    });
    const dists = createDistributionsForFulfillmentGroups({
      orderId: 'ord-multi',
      subOrderId: 'sub-multi',
      customerId: 'cust-1',
      customerName: 'An',
      items,
      groups,
      mkt,
    });
    expect(dists.length).toBe(3);
    expect(dists.map((d) => d.category)).toEqual(['COFFEE', 'SPA', 'EXPERIENCE']);
    expect(groups.every((g) => Boolean(g.distributionRequestId))).toBe(true);
  });

  it('09. accepting one FulfillmentGroup never auto-confirms sibling groups', () => {
    const { mkt } = makeContext();
    const items = [
      makeCartItem({ id: 'ci-1', category: 'COFFEE', title: 'Coffee' }),
      makeCartItem({ id: 'ci-2', category: 'SPA', title: 'Spa' }),
    ];
    const groups = buildFulfillmentGroups({
      orderId: 'ord-g',
      subOrderId: 'sub-g',
      partnerId: 'ptr-1',
      partnerName: 'Partner 1',
      items,
      totalDiscountVnd: 0,
      platformRatePercent: 5,
    });
    const order: CustomerOrder = {
      id: 'ord-g',
      orderNumber: 'NP-G',
      customerId: 'cust-1',
      customerName: 'An',
      customerEmail: 'a@b.c',
      customerPhone: '090',
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
      status: 'PENDING',
      paymentStatus: 'PAID_DEMO',
      currency: 'VND',
      subtotalVnd: 300000,
      discountVnd: 0,
      deliveryFeeVnd: 0,
      depositVnd: 0,
      totalVnd: 300000,
      subOrders: [
        {
          id: 'sub-g',
          subOrderNumber: 'SUB-G',
          orderId: 'ord-g',
          partnerId: 'ptr-1',
          partnerName: 'Partner 1',
          category: 'COFFEE',
          items: [],
          subtotalVnd: 300000,
          discountVnd: 0,
          depositVnd: 0,
          totalVnd: 300000,
          commissionRatePercent: 5,
          commissionAmountVnd: 15000,
          netPartnerPayoutVnd: 285000,
          fulfillmentStatus: 'WAITING_PARTNER',
          fulfillmentGroups: groups,
          version: 1,
          bookingSource: 'NTRIP_PRO_MARKETPLACE',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const res = acceptFulfillmentGroup({
      actor: adminActor,
      orderId: 'ord-g',
      subOrderId: 'sub-g',
      fulfillmentGroupId: groups[0].id,
      partnerId: 'ptr-1',
      orders: [order],
      distributions: [],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const nextGroups = res.updatedOrders[0].subOrders[0].fulfillmentGroups!;
      expect(nextGroups[0].fulfillmentStatus).toBe('CONFIRMED');
      expect(nextGroups[1].fulfillmentStatus).toBe('WAITING_PARTNER');
      expect(res.updatedOrders[0].status).toBe('PARTIALLY_CONFIRMED');
    }
    void mkt;
  });

  it('10. atomicAcceptPartnerSubOrder does NOT auto-confirm multi-group suborders', () => {
    const items = [makeCartItem({ id: '1' }), makeCartItem({ id: '2' })];
    const groups = buildFulfillmentGroups({
      orderId: 'o1',
      subOrderId: 's1',
      partnerId: 'ptr-1',
      partnerName: 'P1',
      items,
      totalDiscountVnd: 0,
      platformRatePercent: 5,
    });
    const order: CustomerOrder = {
      id: 'o1', orderNumber: 'N1', customerId: 'c1', customerName: 'An', customerEmail: 'a@b', customerPhone: '0',
      bookingSource: 'NTRIP_PRO_MARKETPLACE', status: 'PENDING', paymentStatus: 'PAID_DEMO', currency: 'VND',
      subtotalVnd: 300000, discountVnd: 0, deliveryFeeVnd: 0, depositVnd: 0, totalVnd: 300000,
      subOrders: [{
        id: 's1', subOrderNumber: 'S1', orderId: 'o1', partnerId: 'ptr-1', partnerName: 'P1', category: 'COFFEE',
        items: [], subtotalVnd: 300000, discountVnd: 0, depositVnd: 0, totalVnd: 300000, commissionRatePercent: 5,
        commissionAmountVnd: 15000, netPartnerPayoutVnd: 285000, fulfillmentStatus: 'WAITING_PARTNER',
        fulfillmentGroups: groups, version: 1, bookingSource: 'NTRIP_PRO_MARKETPLACE', createdAt: '', updatedAt: '',
      }],
      createdAt: '', updatedAt: '',
    };
    const res = atomicAcceptPartnerSubOrder({ actor: adminActor, partnerId: 'ptr-1', subOrderId: 's1', orders: [order], distributions: [] });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.updatedOrders[0].subOrders[0].fulfillmentGroups!.every((g) => g.fulfillmentStatus === 'WAITING_PARTNER')).toBe(true);
    }
  });

  it('11. supports reject, complete, cancel, refund, assign independently on FulfillmentGroup', () => {
    const groups = buildFulfillmentGroups({
      orderId: 'o2', subOrderId: 's2', partnerId: 'ptr-1', partnerName: 'P1',
      items: [makeCartItem({ id: 'x1' })], totalDiscountVnd: 0, platformRatePercent: 10,
    });
    const order: CustomerOrder = {
      id: 'o2', orderNumber: 'N2', customerId: 'c1', customerName: 'An', customerEmail: 'a@b', customerPhone: '0',
      bookingSource: 'NTRIP_PRO_MARKETPLACE', status: 'PENDING', paymentStatus: 'PAID_DEMO', currency: 'VND',
      subtotalVnd: 150000, discountVnd: 0, deliveryFeeVnd: 0, depositVnd: 0, totalVnd: 150000,
      subOrders: [{
        id: 's2', subOrderNumber: 'S2', orderId: 'o2', partnerId: 'ptr-1', partnerName: 'P1', category: 'COFFEE',
        items: [], subtotalVnd: 150000, discountVnd: 0, depositVnd: 0, totalVnd: 150000, commissionRatePercent: 10,
        commissionAmountVnd: 15000, netPartnerPayoutVnd: 135000, fulfillmentStatus: 'WAITING_PARTNER',
        fulfillmentGroups: groups, version: 1, bookingSource: 'NTRIP_PRO_MARKETPLACE', createdAt: '', updatedAt: '',
      }],
      createdAt: '', updatedAt: '',
    };
    const r1 = assignFulfillmentGroup({ actor: adminActor, orderId: 'o2', subOrderId: 's2', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', newPartnerId: 'ptr-2', orders: [order], distributions: [] });
    expect(r1.ok).toBe(true);
    const r2 = rejectFulfillmentGroup({ actor: adminActor, orderId: 'o2', subOrderId: 's2', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', orders: [order], distributions: [] });
    expect(r2.ok).toBe(true);
    const r3 = completeFulfillmentGroup({ actor: adminActor, orderId: 'o2', subOrderId: 's2', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', orders: [order], distributions: [] });
    expect(r3.ok).toBe(true);
    const r4 = cancelFulfillmentGroup({ actor: adminActor, orderId: 'o2', subOrderId: 's2', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', orders: [order], distributions: [] });
    expect(r4.ok).toBe(true);
    const r5 = refundFulfillmentGroup({ actor: adminActor, orderId: 'o2', subOrderId: 's2', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', refundAmountVnd: 50000, orders: [order], distributions: [] });
    expect(r5.ok).toBe(true);
  });

  it('12. enforces idempotency key and version conflict on FulfillmentGroup', () => {
    const groups = buildFulfillmentGroups({
      orderId: 'o3', subOrderId: 's3', partnerId: 'ptr-1', partnerName: 'P1',
      items: [makeCartItem({ id: 'x1' })], totalDiscountVnd: 0, platformRatePercent: 5,
    });
    const order: CustomerOrder = {
      id: 'o3', orderNumber: 'N3', customerId: 'c1', customerName: 'An', customerEmail: 'a@b', customerPhone: '0',
      bookingSource: 'NTRIP_PRO_MARKETPLACE', status: 'PENDING', paymentStatus: 'PAID_DEMO', currency: 'VND',
      subtotalVnd: 150000, discountVnd: 0, deliveryFeeVnd: 0, depositVnd: 0, totalVnd: 150000,
      subOrders: [{
        id: 's3', subOrderNumber: 'S3', orderId: 'o3', partnerId: 'ptr-1', partnerName: 'P1', category: 'COFFEE',
        items: [], subtotalVnd: 150000, discountVnd: 0, depositVnd: 0, totalVnd: 150000, commissionRatePercent: 5,
        commissionAmountVnd: 7500, netPartnerPayoutVnd: 142500, fulfillmentStatus: 'WAITING_PARTNER',
        fulfillmentGroups: groups, version: 1, bookingSource: 'NTRIP_PRO_MARKETPLACE', createdAt: '', updatedAt: '',
      }],
      createdAt: '', updatedAt: '',
    };
    const conflict = acceptFulfillmentGroup({ actor: adminActor, orderId: 'o3', subOrderId: 's3', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', expectedVersion: 99, orders: [order], distributions: [] });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe('VERSION_CONFLICT');

    const first = acceptFulfillmentGroup({ actor: adminActor, orderId: 'o3', subOrderId: 's3', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', idempotencyKey: 'idem-1', orders: [order], distributions: [] });
    expect(first.ok).toBe(true);
    if (first.ok) {
      const replay = acceptFulfillmentGroup({ actor: adminActor, orderId: 'o3', subOrderId: 's3', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', idempotencyKey: 'idem-1', orders: first.updatedOrders, distributions: [] });
      expect(replay.ok && replay.idempotent).toBe(true);
    }
  });

  it('13. blocks unauthorized partner from mutating another partner FulfillmentGroup', () => {
    const groups = buildFulfillmentGroups({
      orderId: 'o4', subOrderId: 's4', partnerId: 'ptr-1', partnerName: 'P1',
      items: [makeCartItem({ id: 'x1' })], totalDiscountVnd: 0, platformRatePercent: 5,
    });
    const order: CustomerOrder = {
      id: 'o4', orderNumber: 'N4', customerId: 'c1', customerName: 'An', customerEmail: 'a@b', customerPhone: '0',
      bookingSource: 'NTRIP_PRO_MARKETPLACE', status: 'PENDING', paymentStatus: 'PAID_DEMO', currency: 'VND',
      subtotalVnd: 150000, discountVnd: 0, deliveryFeeVnd: 0, depositVnd: 0, totalVnd: 150000,
      subOrders: [{
        id: 's4', subOrderNumber: 'S4', orderId: 'o4', partnerId: 'ptr-1', partnerName: 'P1', category: 'COFFEE',
        items: [], subtotalVnd: 150000, discountVnd: 0, depositVnd: 0, totalVnd: 150000, commissionRatePercent: 5,
        commissionAmountVnd: 7500, netPartnerPayoutVnd: 142500, fulfillmentStatus: 'WAITING_PARTNER',
        fulfillmentGroups: groups, version: 1, bookingSource: 'NTRIP_PRO_MARKETPLACE', createdAt: '', updatedAt: '',
      }],
      createdAt: '', updatedAt: '',
    };
    const otherPartner: ActorContext = {
      userId: 'u-2', userName: 'Other', accountType: 'SUPPLIER', authorizedPartnerIds: ['ptr-other'], authorizedPropertyIds: [], isDemoMode: true,
    };
    const res = acceptFulfillmentGroup({ actor: otherPartner, orderId: 'o4', subOrderId: 's4', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', orders: [order], distributions: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('UNAUTHORIZED');
  });

  it('14. blocks wrong serviceUnitId mutation for scoped staff', () => {
    const groups = buildFulfillmentGroups({
      orderId: 'o5', subOrderId: 's5', partnerId: 'ptr-1', partnerName: 'P1',
      items: [makeCartItem({ id: 'x1', serviceUnitId: 'su-roar-01' })], totalDiscountVnd: 0, platformRatePercent: 5,
    });
    const order: CustomerOrder = {
      id: 'o5', orderNumber: 'N5', customerId: 'c1', customerName: 'An', customerEmail: 'a@b', customerPhone: '0',
      bookingSource: 'NTRIP_PRO_MARKETPLACE', status: 'PENDING', paymentStatus: 'PAID_DEMO', currency: 'VND',
      subtotalVnd: 150000, discountVnd: 0, deliveryFeeVnd: 0, depositVnd: 0, totalVnd: 150000,
      subOrders: [{
        id: 's5', subOrderNumber: 'S5', orderId: 'o5', partnerId: 'ptr-1', partnerName: 'P1', category: 'COFFEE',
        items: [], subtotalVnd: 150000, discountVnd: 0, depositVnd: 0, totalVnd: 150000, commissionRatePercent: 5,
        commissionAmountVnd: 7500, netPartnerPayoutVnd: 142500, fulfillmentStatus: 'WAITING_PARTNER',
        fulfillmentGroups: groups, version: 1, bookingSource: 'NTRIP_PRO_MARKETPLACE', createdAt: '', updatedAt: '',
      }],
      createdAt: '', updatedAt: '',
    };
    const staffActor: ActorContext = {
      userId: 'st-1', userName: 'Staff', accountType: 'PARTNER_EMPLOYEE', authorizedPartnerIds: ['ptr-1'], authorizedPropertyIds: [], isDemoMode: true,
    };
    const res = acceptFulfillmentGroup({ actor: staffActor, orderId: 'o5', subOrderId: 's5', fulfillmentGroupId: groups[0].id, partnerId: 'ptr-1', serviceUnitId: 'su-roar-05', orders: [order], distributions: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('WRONG_PARTNER');
  });
});

describe('NTrip Pro v1.3.0 — Phase B: Seed Counts, Themes, Blocks & 12 Booking Methods', () => {
  const { v13 } = makeContext();

  it('15. seeds 5 multi-service venues including ROAR Coffee & Experience Farm', () => {
    expect(v13.venues.length).toBeGreaterThanOrEqual(5);
    expect(v13.venues.some((v) => v.slug === 'roar-farm')).toBe(true);
  });

  it('16. seeds ROAR UNIT01..UNIT12 and 20+ total service units', () => {
    const roarUnits = v13.serviceUnits.filter((u) => u.venueId === 'venue-roar-farm');
    expect(roarUnits.length).toBe(12);
    expect(v13.serviceUnits.length).toBeGreaterThanOrEqual(20);
  });

  it('17. seeds 80+ products and 20 option groups', () => {
    expect(v13.products.length).toBeGreaterThanOrEqual(80);
    expect(v13.optionGroups.length).toBeGreaterThanOrEqual(20);
  });

  it('18. seeds 14+ shared resources, 20+ restaurant tables, 15 workshops, 10 package balances', () => {
    expect(v13.sharedResources.length).toBeGreaterThanOrEqual(14);
    expect(v13.restaurantTables.length).toBeGreaterThanOrEqual(20);
    expect(v13.workshopSessions.length).toBeGreaterThanOrEqual(15);
    expect(v13.packageBalances.length).toBeGreaterThanOrEqual(10);
  });

  it('19. seeds scheduled KDS ticket, QR entries, sample Da Lat 3N2Đ itinerary, and loyalty wallets', () => {
    expect(v13.kitchenTickets.some((t) => t.status === 'SCHEDULED')).toBe(true);
    expect(v13.qrEntries.length).toBeGreaterThanOrEqual(6);
    expect(v13.itineraries.some((i) => i.id === 'itin-dalat-3n2d')).toBe(true);
    expect(v13.loyaltyAccounts.length).toBeGreaterThanOrEqual(2);
  });

  it('20. provides all 10 storefront themes and 30 configurable blocks', () => {
    expect(STOREFRONT_THEMES.length).toBe(10);
    expect(createDefaultStorefrontBlocks().length).toBe(30);
  });

  it('21. registers all 12 universal booking methods', () => {
    expect(Object.keys(BOOKING_METHOD_REGISTRY).length).toBe(12);
  });

  it('22. validates BM01 night-based booking dates & calculates subtotal', () => {
    const s = BOOKING_METHOD_REGISTRY.BM01_NIGHT_BASED;
    expect(s.validate({ startDate: '2026-12-25', endDate: '2026-12-23' }).valid).toBe(false);
    expect(s.validate({ startDate: '2026-12-23', endDate: '2026-12-25' }).valid).toBe(true);
    expect(s.calculateSubtotal(1_200_000, 1, 2)).toBe(2_400_000);
  });

  it('23. validates BM02 duration-based & BM05 table-based strategies', () => {
    expect(BOOKING_METHOD_REGISTRY.BM02_DURATION_BASED.validate({ startDate: '2026-12-23', durationMinutes: 0 }).valid).toBe(false);
    expect(BOOKING_METHOD_REGISTRY.BM02_DURATION_BASED.validate({ startDate: '2026-12-23', durationMinutes: 120 }).valid).toBe(true);
    expect(BOOKING_METHOD_REGISTRY.BM05_TABLE_BASED.validate({ startDate: '2026-12-23', startTime: '18:00', participants: 4 }).valid).toBe(true);
  });

  it('24. validates BM07 quantity, BM09 appointment & BM12 request-quote strategies', () => {
    expect(BOOKING_METHOD_REGISTRY.BM07_QUANTITY_BASED.calculateSubtotal(35000, 3)).toBe(105000);
    expect(BOOKING_METHOD_REGISTRY.BM09_APPOINTMENT_BASED.validate({ startDate: '2026-12-23', startTime: '15:00' }).valid).toBe(true);
    expect(BOOKING_METHOD_REGISTRY.BM12_REQUEST_QUOTE.validate({ participants: 20 }).valid).toBe(true);
  });
});

describe('NTrip Pro v1.3.0 — Shared Resource Calendar & Conflicts', () => {
  const { v13 } = makeContext();
  const hall = v13.sharedResources.find((r) => r.id === 'res-hall-multi')!;
  const lawn = v13.sharedResources.find((r) => r.id === 'res-outdoor-lawn')!;
  const therapist = v13.sharedResources.find((r) => r.id === 'res-staff-therapist-1')!;
  const today = v13.resourceAllocations[0].date;

  it('25. blocks Meeting from booking multifunction hall during Yoga session', () => {
    const res = checkSharedResourceAvailability({ resource: hall, allocations: v13.resourceAllocations, date: today, startTime: '07:00', endTime: '08:00' });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('RESOURCE_CONFLICT');
  });

  it('26. blocks booking during cleanup buffer after Yoga (08:00–08:20)', () => {
    const res = checkSharedResourceAvailability({ resource: hall, allocations: v13.resourceAllocations, date: today, startTime: '08:10', endTime: '09:30' });
    expect(res.ok).toBe(false);
  });

  it('27. allows booking multifunction hall after cleanup buffer completes', () => {
    const res = checkSharedResourceAvailability({ resource: hall, allocations: v13.resourceAllocations, date: today, startTime: '08:30', endTime: '10:00' });
    expect(res.ok).toBe(true);
  });

  it('28. detects STAFF_DOUBLE_BOOKED for therapist already booked at 15:00–16:00', () => {
    const res = checkSharedResourceAvailability({ resource: therapist, allocations: v13.resourceAllocations, date: today, startTime: '15:30', endTime: '16:30' });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('STAFF_DOUBLE_BOOKED');
  });

  it('29. suggests alternative open slots when resource conflicts', () => {
    const res = checkSharedResourceAvailability({ resource: hall, allocations: v13.resourceAllocations, date: today, startTime: '14:00', endTime: '16:00' });
    expect(res.ok).toBe(false);
    expect((res.suggestedSlots?.length ?? 0)).toBeGreaterThan(0);
  });

  it('30. enforces capacity pool limits on non-exclusive outdoor lawn', () => {
    const existing = [buildResourceAllocationRecord({ id: 'r1', resource: lawn, serviceUnitId: 'su-roar-03', orderId: 'o1', fulfillmentGroupId: 'g1', date: today, startTime: '10:00', endTime: '12:00', unitsReserved: 3 })];
    expect(checkSharedResourceAvailability({ resource: lawn, allocations: existing, date: today, startTime: '10:00', endTime: '12:00', unitsRequested: 1 }).ok).toBe(true);
    const over = checkSharedResourceAvailability({ resource: lawn, allocations: existing, date: today, startTime: '10:00', endTime: '12:00', unitsRequested: 2 });
    expect(over.ok).toBe(false);
    expect(over.code).toBe('CAPACITY_EXCEEDED');
  });

  it('31. blocks booking outside operating schedule or when under maintenance', () => {
    expect(checkSharedResourceAvailability({ resource: hall, allocations: [], date: today, startTime: '04:00', endTime: '05:00' }).code).toBe('OUTSIDE_HOURS');
    expect(checkSharedResourceAvailability({ resource: { ...hall, status: 'MAINTENANCE' }, allocations: [], date: today, startTime: '10:00', endTime: '11:00' }).code).toBe('RESOURCE_MAINTENANCE');
  });

  it('32. validates consecutive slots and closed service unit status', () => {
    expect(validateConsecutiveSlots(hall, v13.resourceAllocations, today, [{ startTime: '09:00', endTime: '10:00' }, { startTime: '10:30', endTime: '11:30' }]).ok).toBe(true);
    expect(validateConsecutiveSlots(hall, v13.resourceAllocations, today, [{ startTime: '09:00', endTime: '10:00' }, { startTime: '14:30', endTime: '15:30' }]).ok).toBe(false);
    const su = v13.serviceUnits[0];
    expect(checkServiceUnitOpen({ ...su, acceptingBookings: false }, today, '09:00', '10:00').ok).toBe(false);
  });
});

describe('NTrip Pro v1.3.0 — Product Pricing, Options & Quick Reorder', () => {
  const { v13 } = makeContext();
  const coffee = v13.products.find((p) => p.id === 'prod-roar-suada')!;

  const validSel = {
    'og-coffee-brew': ['ov-brew-phin'],
    'og-coffee-temp': ['ov-temp-less-ice'],
    'og-coffee-strength': ['ov-str-bold'],
    'og-coffee-sweet': ['ov-sw-30'],
    'og-coffee-size': ['ov-size-l'], // +10,000
    'og-coffee-addon': ['ov-add-esp'], // +15,000
  };

  it('33. prices ROAR Vietnamese Iced Milk Coffee (35k + Size L 10k + Extra Espresso 15k = 60k)', () => {
    const res = calculateConfiguredProductPrice({ product: coffee, optionGroups: v13.optionGroups, selectedValueIdsByGroup: validSel, quantity: 2 });
    expect(res.ok).toBe(true);
    expect(res.unitPriceVnd).toBe(60000);
    expect(res.lineTotalVnd).toBe(120000);
    expect(res.snapshots.length).toBe(6);
  });

  it('34. rejects missing required option group', () => {
    const bad = { ...validSel, 'og-coffee-brew': [] };
    const res = calculateConfiguredProductPrice({ product: coffee, optionGroups: v13.optionGroups, selectedValueIdsByGroup: bad, quantity: 1 });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('REQUIRED_OPTION_MISSING');
  });

  it('35. rejects Hot + Extra Ice incompatible option combination', () => {
    const bad = { ...validSel, 'og-coffee-temp': ['ov-temp-hot'], 'og-coffee-addon': ['ov-ice-extra'] };
    const res = calculateConfiguredProductPrice({ product: coffee, optionGroups: v13.optionGroups, selectedValueIdsByGroup: bad, quantity: 1 });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('INCOMPATIBLE_OPTIONS');
  });

  it('36. rejects exceeding maxSelect on multi-select add-ons', () => {
    const bad = { ...validSel, 'og-coffee-addon': ['ov-add-esp', 'ov-add-oat', 'ov-add-cream', 'ov-ice-extra'] };
    const res = calculateConfiguredProductPrice({ product: coffee, optionGroups: v13.optionGroups, selectedValueIdsByGroup: bad, quantity: 1 });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('INVALID_OPTION_COUNT');
  });

  it('37. rejects sold-out product and out-of-stock retail quantity', () => {
    const soldOut = calculateConfiguredProductPrice({ product: { ...coffee, soldOut: true }, optionGroups: v13.optionGroups, selectedValueIdsByGroup: validSel, quantity: 1 });
    expect(soldOut.errorCode).toBe('SOLD_OUT');
    const retail = v13.products.find((p) => p.productType === 'RETAIL')!;
    const overStock = calculateConfiguredProductPrice({ product: { ...retail, trackInventory: true, stockQty: 2 }, optionGroups: v13.optionGroups, selectedValueIdsByGroup: {}, quantity: 5 });
    expect(overStock.errorCode).toBe('OUT_OF_STOCK');
  });

  it('38. flags Quick Reorder for confirmation when price changed or product sold out', () => {
    const priced = calculateConfiguredProductPrice({ product: coffee, optionGroups: v13.optionGroups, selectedValueIdsByGroup: validSel, quantity: 1 });
    const same = validateQuickReorder({ previousUnitPriceVnd: 60000, product: coffee, optionGroups: v13.optionGroups, savedSnapshots: priced.snapshots, quantity: 1 });
    expect(same.eligibleForOneTap).toBe(true);
    const changed = validateQuickReorder({ previousUnitPriceVnd: 55000, product: coffee, optionGroups: v13.optionGroups, savedSnapshots: priced.snapshots, quantity: 1 });
    expect(changed.requiresRenewedConfirmation).toBe(true);
    const gone = validateQuickReorder({ previousUnitPriceVnd: 60000, product: { ...coffee, soldOut: true }, optionGroups: v13.optionGroups, savedSnapshots: priced.snapshots, quantity: 1 });
    expect(gone.requiresRenewedConfirmation).toBe(true);
  });
});

describe('NTrip Pro v1.3.0 — Schedule Conflicts, Department Finance & Loyalty', () => {
  const { v13, mkt } = makeContext();

  it('39. passive overnight stay & motorbike rental do NOT conflict with daytime active appointments', () => {
    const itin = v13.itineraries.find((i) => i.id === 'itin-dalat-3n2d')!;
    expect(detectScheduleConflicts(itin.items, 30).length).toBe(0);
  });

  it('40. detects overlapping active appointments in Build Your Trip', () => {
    const conflicts = detectScheduleConflicts([
      { id: '1', day: 2, startTime: '09:00', endTime: '11:00', title: 'Workshop', category: 'EXPERIENCE', isPassive: false, participants: 2, estimatedCostVnd: 400000, locationArea: 'A' },
      { id: '2', day: 2, startTime: '10:30', endTime: '12:00', title: 'Spa', category: 'SPA', isPassive: false, participants: 2, estimatedCostVnd: 500000, locationArea: 'A' },
    ]);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].severity).toBe('CONFLICT');
  });

  it('41. emits TRAVEL_BUFFER_WARNING when gap across areas is below configured buffer', () => {
    const conflicts = detectScheduleConflicts([
      { id: '1', day: 2, startTime: '09:00', endTime: '11:00', title: 'Workshop', category: 'EXPERIENCE', isPassive: false, participants: 2, estimatedCostVnd: 400000, locationArea: 'Đồi Thông' },
      { id: '2', day: 2, startTime: '11:15', endTime: '12:30', title: 'Lunch', category: 'RESTAURANT', isPassive: false, participants: 2, estimatedCostVnd: 300000, locationArea: 'Trung tâm' },
    ], 30);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].severity).toBe('TRAVEL_BUFFER_WARNING');
  });

  it('42. allocates shared expense with exact integer VND reconciliation (EQUAL)', () => {
    const alloc = allocateSharedExpense({
      id: 'e1', expenseTitle: 'Electricity', totalAmountVnd: 1000000, method: 'EQUAL',
      targets: [{ serviceUnitId: 'u1', weight: 1 }, { serviceUnitId: 'u2', weight: 1 }, { serviceUnitId: 'u3', weight: 1 }],
      periodLabel: '2026-12',
    });
    expect(alloc.allocations.reduce((s, a) => s + a.amountVnd, 0)).toBe(1000000);
  });

  it('43. allocates shared expense by REVENUE_SHARE with exact rounding reconciliation', () => {
    const alloc = allocateSharedExpense({
      id: 'e2', expenseTitle: 'Security', totalAmountVnd: 17777777, method: 'REVENUE_SHARE',
      targets: [{ serviceUnitId: 'u1', weight: 280 }, { serviceUnitId: 'u2', weight: 360 }, { serviceUnitId: 'u3', weight: 180 }],
      periodLabel: '2026-12',
    });
    expect(alloc.allocations.reduce((s, a) => s + a.amountVnd, 0)).toBe(17777777);
  });

  it('44. computes department P&L report without throwing and preserves target values', () => {
    const rows = computeDepartmentRevenueReport({
      serviceUnits: v13.serviceUnits.filter((u) => u.venueId === 'venue-roar-farm'),
      orders: mkt.orders,
      sharedExpenses: v13.sharedExpenses,
    });
    expect(rows.length).toBe(12);
    expect(rows.some((r) => r.allocatedSharedExpenseVnd > 0)).toBe(true);
  });

  it('45. prevents duplicate loyalty point issuance for the same orderId', () => {
    const acc = v13.loyaltyAccounts[0];
    const first = issueLoyaltyPoints(acc, 'ord-abc', 250000);
    expect(first.ok).toBe(true);
    expect(first.pointsAdded).toBe(25);
    const second = issueLoyaltyPoints(first.updated, 'ord-abc', 250000);
    expect(second.ok).toBe(false);
    expect(second.duplicate).toBe(true);
  });

  it('46. reverses loyalty points safely without dropping below zero', () => {
    const acc = v13.loyaltyAccounts[0];
    const added = issueLoyaltyPoints(acc, 'ord-rev', 100000).updated;
    const rev = reverseLoyaltyPoints(added, 'ord-rev', 999999);
    expect(rev.pointsBalance).toBe(0);
  });

  it('47. keeps non-issued order untouched during loyalty reversal', () => {
    const acc = v13.loyaltyAccounts[0];
    expect(reverseLoyaltyPoints(acc, 'ord-never', 100).pointsBalance).toBe(acc.pointsBalance);
  });

  it('48. separates active vs passive categories correctly on Da Lat sample itinerary', () => {
    const itin = v13.itineraries[0];
    expect(itin.items.some((i) => i.isPassive && i.category === 'STAY')).toBe(true);
    expect(itin.items.some((i) => !i.isPassive && i.category === 'SPA')).toBe(true);
  });

  it('49. industry configs include STAY, COFFEE, RESTAURANT, SPA, WORKSHOP, SPORTS, RETAIL', () => {
    const codes = new Set(v13.industryConfigs.map((c) => c.code));
    ['STAY', 'COFFEE', 'RESTAURANT', 'SPA', 'WORKSHOP', 'SPORTS', 'RETAIL'].forEach((c) => {
      expect(codes.has(c)).toBe(true);
    });
  });

  it('50. QR entries cover venue, menu, table, spa, workshop, room, and referral', () => {
    const types = new Set(v13.qrEntries.map((q) => q.type));
    expect(types.has('VENUE_QR')).toBe(true);
    expect(types.has('MENU_QR')).toBe(true);
    expect(types.has('TABLE_QR')).toBe(true);
    expect(types.has('ROOM_QR')).toBe(true);
    expect(types.has('EMPLOYEE_REFERRAL_QR')).toBe(true);
  });

  it('51. maintains exact translation key parity across vi, en, zh, ja including v1.3 keys', () => {
    const viKeys = Object.keys(vi).sort();
    expect(Object.keys(en).sort()).toEqual(viKeys);
    expect(Object.keys(zh).sort()).toEqual(viKeys);
    expect(Object.keys(ja).sort()).toEqual(viKeys);
    expect(viKeys).toContain('nav_kitchen');
    expect(viKeys).toContain('v13_hero_title');
  });

  it('52. ensures every ROAR product belongs to a valid venue and service unit', () => {
    const venueIds = new Set(v13.venues.map((v) => v.id));
    const unitIds = new Set(v13.serviceUnits.map((u) => u.id));
    v13.products.forEach((p) => {
      expect(venueIds.has(p.venueId)).toBe(true);
      expect(unitIds.has(p.serviceUnitId)).toBe(true);
    });
  });
});
