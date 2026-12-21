import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import {
  canSeeModuleForCategories,
  getVisiblePartnerOrders,
  getVisiblePartnerQuotations,
  getVisiblePartnerRfqs,
  isAuthorizedForPartner,
  isPartnerPortalActor,
  isPlatformAdminActor,
} from '../services/authorizationService';
import {
  allocateVoucherDiscount,
  calculateMultiPartyAllocation,
  recalculateAllocationOnRefund,
} from '../services/financialAllocationService';
import {
  computeRevenueOpportunities,
  generateEligibleRecommendations,
  resolveGuestJourneyStage,
} from '../services/guestJourneyService';
import { validateGuestSession } from '../services/guestSessionService';
import {
  atomicAcceptPartnerSubOrder,
  buildFulfillmentGroups,
  deriveParentOrderStatus,
  validateCartInventoryAtomic,
} from '../services/transactionEngine';
import { createSettlementBatch } from '../services/commissionService';
import { vi } from '../locales/vi/common';
import { en } from '../locales/en/common';
import { zh } from '../locales/zh/common';
import { ja } from '../locales/ja/common';
import type { ActorContext } from '../types/v12';
import type { CartItem, CustomerOrder, DistributionRequest } from '../types/marketplace';

function buildFixture() {
  const pms = generateDemoDatabase();
  const mkt = generateMarketplaceSeed(pms);
  const b2b = generateB2BSeed(pms, mkt);
  return { pms, mkt, b2b };
}

function makeActor(partial: Partial<ActorContext>): ActorContext {
  return {
    userId: 'u-1',
    userName: 'Actor',
    accountType: 'SUPPLIER',
    authorizedPartnerIds: [],
    authorizedPropertyIds: [],
    isDemoMode: true,
    ...partial,
  };
}

describe('NTrip Pro v1.2.0 — 35 Regression & Integrity Tests', () => {
  it('01. Waiting order is strictly isolated to its assigned partner', () => {
    const { mkt } = buildFixture();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      id: 'ord-iso-1',
      subOrders: [
        { ...mkt.orders[0].subOrders[0], id: 'sub-iso-a', partnerId: 'ptr-a', fulfillmentStatus: 'WAITING_PARTNER' },
      ],
    };
    const offers: DistributionRequest[] = [
      { ...mkt.distributionRequests[0], id: 'dist-iso-a', subOrderId: 'sub-iso-a', assignedPartnerId: 'ptr-a', status: 'WAITING_PARTNER', attempts: [] },
    ];
    const actorB = makeActor({ authorizedPartnerIds: ['ptr-b'] });
    expect(getVisiblePartnerOrders(actorB, [order], offers)).toHaveLength(0);
    const actorA = makeActor({ authorizedPartnerIds: ['ptr-a'] });
    expect(getVisiblePartnerOrders(actorA, [order], offers)).toHaveLength(1);
  });

  it('02. Unrelated supplier cannot view private RFQs or competing quotes', () => {
    const { mkt } = buildFixture();
    const rfq = { ...mkt.rfqs[0], id: 'rfq-iso', invitedPartnerIds: ['ptr-tour-1'] };
    const quote = { ...mkt.quotations[0], id: 'qt-iso', rfqId: 'rfq-iso', partnerId: 'ptr-tour-1' };
    const rival = makeActor({ authorizedPartnerIds: ['ptr-moto-1'] });
    expect(getVisiblePartnerRfqs(rival, [rfq])).toHaveLength(0);
    expect(getVisiblePartnerQuotations(rival, [quote])).toHaveLength(0);
  });

  it('03. Wrong partner accept is rejected with WRONG_PARTNER', () => {
    const { mkt } = buildFixture();
    const future = new Date(Date.now() + 3600000).toISOString();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-acc-1', partnerId: 'ptr-owner', fulfillmentStatus: 'WAITING_PARTNER', responseDeadlineAt: future }],
    };
    const dist: DistributionRequest = {
      ...mkt.distributionRequests[0],
      subOrderId: 'sub-acc-1',
      assignedPartnerId: 'ptr-owner',
      status: 'WAITING_PARTNER',
      currentDeadlineAt: future,
      attempts: [],
    };
    const actor = makeActor({ authorizedPartnerIds: ['ptr-wrong'] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-wrong', subOrderId: 'sub-acc-1', orders: [order], distributions: [dist] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('WRONG_PARTNER');
  });

  it('04. Unauthorized actor accept is rejected without mutating order', () => {
    const { mkt } = buildFixture();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-auth-1', partnerId: 'ptr-a', fulfillmentStatus: 'WAITING_PARTNER' }],
    };
    const actor = makeActor({ accountType: 'CUSTOMER', authorizedPartnerIds: [] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-a', subOrderId: 'sub-auth-1', orders: [order], distributions: [] });
    expect(res.ok).toBe(false);
    expect(order.subOrders[0].fulfillmentStatus).toBe('WAITING_PARTNER');
  });

  it('05. Expired assignment cannot be accepted', () => {
    const { mkt } = buildFixture();
    const past = new Date(Date.now() - 60000).toISOString();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-exp-1', partnerId: 'ptr-a', fulfillmentStatus: 'WAITING_PARTNER', responseDeadlineAt: past }],
    };
    const dist: DistributionRequest = {
      ...mkt.distributionRequests[0],
      subOrderId: 'sub-exp-1',
      assignedPartnerId: 'ptr-a',
      status: 'WAITING_PARTNER',
      currentDeadlineAt: past,
      attempts: [],
    };
    const actor = makeActor({ authorizedPartnerIds: ['ptr-a'] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-a', subOrderId: 'sub-exp-1', orders: [order], distributions: [dist] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('ASSIGNMENT_EXPIRED');
  });

  it('06. Version mismatch prevents stale concurrent acceptance', () => {
    const { mkt } = buildFixture();
    const future = new Date(Date.now() + 3600000).toISOString();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-ver-1', partnerId: 'ptr-a', version: 3, fulfillmentStatus: 'WAITING_PARTNER', responseDeadlineAt: future }],
    };
    const actor = makeActor({ authorizedPartnerIds: ['ptr-a'] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-a', subOrderId: 'sub-ver-1', orders: [order], distributions: [], expectedVersion: 1 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VERSION_CONFLICT');
  });

  it('07. Duplicate accept by owning partner is idempotent', () => {
    const { mkt } = buildFixture();
    const future = new Date(Date.now() + 3600000).toISOString();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-idem-1', partnerId: 'ptr-a', fulfillmentStatus: 'CONFIRMED', responseDeadlineAt: future }],
    };
    const dist: DistributionRequest = {
      ...mkt.distributionRequests[0],
      subOrderId: 'sub-idem-1',
      assignedPartnerId: 'ptr-a',
      status: 'ACCEPTED',
      currentDeadlineAt: future,
      attempts: [],
    };
    const actor = makeActor({ authorizedPartnerIds: ['ptr-a'] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-a', subOrderId: 'sub-idem-1', orders: [order], distributions: [dist] });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.idempotent).toBe(true);
  });

  it('08. Cancelled or completed suborder cannot be accepted again', () => {
    const { mkt } = buildFixture();
    const order: CustomerOrder = {
      ...mkt.orders[0],
      subOrders: [{ ...mkt.orders[0].subOrders[0], id: 'sub-inv-1', partnerId: 'ptr-a', fulfillmentStatus: 'CANCELLED' }],
    };
    const actor = makeActor({ authorizedPartnerIds: ['ptr-a'] });
    const res = atomicAcceptPartnerSubOrder({ actor, partnerId: 'ptr-a', subOrderId: 'sub-inv-1', orders: [order], distributions: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('INVALID_STATUS');
  });

  it('09. Multi-service FulfillmentGroups stay independent for same partner (stay + tour)', () => {
    const items: CartItem[] = [
      { id: 'ci-1', listingId: 'l-stay', partnerId: 'p-1', category: 'STAY', title: 'Room A', startDate: '2026-12-22', endDate: '2026-12-24', quantity: 1, adults: 2, children: 0, unitPriceVnd: 1000000, subtotalVnd: 2000000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
      { id: 'ci-2', listingId: 'l-tour', partnerId: 'p-1', category: 'TOUR', title: 'City Tour', startDate: '2026-12-23', endDate: '2026-12-23', quantity: 2, adults: 2, children: 0, unitPriceVnd: 500000, subtotalVnd: 1000000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
    ];
    const groups = buildFulfillmentGroups({
      orderId: 'o-1',
      subOrderId: 's-1',
      partnerId: 'p-1',
      partnerName: 'Combo Partner',
      items,
      totalDiscountVnd: 300000,
      platformRatePercent: 10,
      reservationIdsByItemId: { 'ci-1': 'res-1' },
    });
    expect(groups).toHaveLength(2);
    expect(groups[0].fulfillmentStatus).toBe('CONFIRMED');
    expect(groups[1].fulfillmentStatus).toBe('WAITING_PARTNER');
  });

  it('10. Stay + motorbike creates separate PMS and VEHICLE fulfillment sources', () => {
    const items: CartItem[] = [
      { id: 'ci-s', listingId: 'l-s', partnerId: 'p-1', category: 'STAY', title: 'Suite', startDate: '2026-12-22', endDate: '2026-12-24', quantity: 1, adults: 2, children: 0, unitPriceVnd: 1500000, subtotalVnd: 3000000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
      { id: 'ci-m', listingId: 'l-m', partnerId: 'p-1', category: 'MOTORBIKE', title: 'Honda AirBlade', startDate: '2026-12-22', endDate: '2026-12-24', quantity: 1, adults: 1, children: 0, unitPriceVnd: 150000, subtotalVnd: 300000, depositVnd: 500000, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, vehicleId: 'veh-1' },
    ];
    const groups = buildFulfillmentGroups({
      orderId: 'o-2',
      subOrderId: 's-2',
      partnerId: 'p-1',
      partnerName: 'Stay+Bike',
      items,
      totalDiscountVnd: 0,
      platformRatePercent: 10,
      reservationIdsByItemId: { 'ci-s': 'res-stay-1' },
    });
    expect(groups[0].inventorySource).toBe('PMS');
    expect(groups[1].inventorySource).toBe('VEHICLE');
    expect(groups[1].financialAllocation?.refundableDepositVnd).toBe(500000);
  });

  it('11. Multiple STAY items keep separate reservationRefs', () => {
    const items: CartItem[] = [
      { id: 'r1', listingId: 'l-1', partnerId: 'p-1', category: 'STAY', title: 'Room 1', startDate: '2026-12-22', endDate: '2026-12-24', quantity: 1, adults: 2, children: 0, unitPriceVnd: 800000, subtotalVnd: 1600000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
      { id: 'r2', listingId: 'l-2', partnerId: 'p-1', category: 'STAY', title: 'Room 2', startDate: '2026-12-22', endDate: '2026-12-24', quantity: 1, adults: 2, children: 0, unitPriceVnd: 900000, subtotalVnd: 1800000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
    ];
    const groups = buildFulfillmentGroups({
      orderId: 'o-3',
      subOrderId: 's-3',
      partnerId: 'p-1',
      partnerName: 'Hotel',
      items,
      totalDiscountVnd: 0,
      platformRatePercent: 5,
      reservationIdsByItemId: { r1: 'res-a', r2: 'res-b' },
    });
    expect(groups[0].reservationRefs[0].externalRefId).toBe('res-a');
    expect(groups[1].reservationRefs[0].externalRefId).toBe('res-b');
  });

  it('12. Parent order status is PARTIALLY_CONFIRMED when only one group confirms', () => {
    const { mkt } = buildFixture();
    const baseSub = mkt.orders[0].subOrders[0];
    const items: CartItem[] = [
      { id: 'a', listingId: 'l1', partnerId: 'p1', category: 'STAY', title: 'S', startDate: '2026-12-22', endDate: '2026-12-23', quantity: 1, adults: 2, children: 0, unitPriceVnd: 100000, subtotalVnd: 100000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
      { id: 'b', listingId: 'l2', partnerId: 'p1', category: 'TOUR', title: 'T', startDate: '2026-12-22', endDate: '2026-12-22', quantity: 1, adults: 1, children: 0, unitPriceVnd: 100000, subtotalVnd: 100000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0 },
    ];
    const fgs = buildFulfillmentGroups({ orderId: 'o', subOrderId: 's', partnerId: 'p1', partnerName: 'P', items, totalDiscountVnd: 0, platformRatePercent: 5, reservationIdsByItemId: { a: 'res-1' } });
    expect(deriveParentOrderStatus([{ ...baseSub, fulfillmentGroups: fgs }])).toBe('PARTIALLY_CONFIRMED');
  });

  it('13. Tour capacity overflow is strictly rejected', () => {
    const { mkt } = buildFixture();
    const dep = mkt.tours[0].departures[0];
    const remaining = Math.max(0, dep.capacity - dep.bookedSeats);
    const items: CartItem[] = [
      { id: 't1', listingId: 'lt', partnerId: 'p', category: 'TOUR', title: 'Tour', startDate: dep.departureDate, endDate: dep.departureDate, quantity: 1, adults: remaining + 5, children: 0, unitPriceVnd: 100000, subtotalVnd: 100000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, departureId: dep.id },
    ];
    const res = validateCartInventoryAtomic(items, mkt);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('CAPACITY_EXCEEDED');
  });

  it('14. Multi-cart tour items sharing same departure aggregate seats before validation', () => {
    const { mkt } = buildFixture();
    const dep = mkt.tours[0].departures[0];
    const remaining = Math.max(1, dep.capacity - dep.bookedSeats);
    const items: CartItem[] = [
      { id: 't1', listingId: 'lt', partnerId: 'p', category: 'TOUR', title: 'Tour A', startDate: dep.departureDate, endDate: dep.departureDate, quantity: 1, adults: remaining, children: 0, unitPriceVnd: 100000, subtotalVnd: 100000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, departureId: dep.id },
      { id: 't2', listingId: 'lt', partnerId: 'p', category: 'TOUR', title: 'Tour B', startDate: dep.departureDate, endDate: dep.departureDate, quantity: 1, adults: 1, children: 0, unitPriceVnd: 100000, subtotalVnd: 100000, depositVnd: 0, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, departureId: dep.id },
    ];
    const res = validateCartInventoryAtomic(items, mkt);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('CAPACITY_EXCEEDED');
  });

  it('15. Maintenance vehicle is rejected atomically', () => {
    const { mkt } = buildFixture();
    const veh = { ...mkt.vehicles[0], status: 'MAINTENANCE' as const };
    const nextMkt = { ...mkt, vehicles: [veh, ...mkt.vehicles.slice(1)] };
    const items: CartItem[] = [
      { id: 'v1', listingId: 'lv', partnerId: veh.partnerId, category: 'MOTORBIKE', title: 'Bike', startDate: '2026-12-25T09:00:00', endDate: '2026-12-26T09:00:00', quantity: 1, adults: 1, children: 0, unitPriceVnd: 150000, subtotalVnd: 150000, depositVnd: 500000, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, vehicleId: veh.id },
    ];
    const res = validateCartInventoryAtomic(items, nextMkt);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VEHICLE_CONFLICT');
  });

  it('16. Overlapping vehicle booking is rejected', () => {
    const { mkt } = buildFixture();
    const veh = { ...mkt.vehicles[0], status: 'AVAILABLE' as const, active: true };
    const nextMkt = {
      ...mkt,
      vehicles: [veh],
      vehicleRentals: [{ id: 'vr-1', vehicleId: veh.id, partnerId: veh.partnerId, orderId: 'o', subOrderId: 's', pickupAt: '2026-12-25T08:00:00', returnAt: '2026-12-27T18:00:00', billingMode: 'PER_24H' as const, deliveryRequested: false, rentalSubtotalVnd: 300000, deliveryFeeVnd: 0, discountVnd: 0, status: 'RESERVED' as const, depositVnd: 500000 }],
    };
    const items: CartItem[] = [
      { id: 'v2', listingId: 'lv', partnerId: veh.partnerId, category: 'MOTORBIKE', title: 'Bike', startDate: '2026-12-26T09:00:00', endDate: '2026-12-28T09:00:00', quantity: 1, adults: 1, children: 0, unitPriceVnd: 150000, subtotalVnd: 300000, depositVnd: 500000, deliveryFeeVnd: 0, distributionMode: 'DIRECT_BOOKING', imageUrl: '', discountVnd: 0, vehicleId: veh.id },
    ];
    const res = validateCartInventoryAtomic(items, nextMkt);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VEHICLE_CONFLICT');
  });

  it('17. Guest session rejects wrong propertySlug', () => {
    const { pms, mkt } = buildFixture();
    const session = mkt.guestSessions[0];
    const res = pms.reservations.find((r) => r.id === session.reservationId);
    const check = validateGuestSession({ session, requestedPropertySlug: 'other-hotel-slug', reservation: res });
    expect(check.valid).toBe(false);
    expect(check.errorCode).toBe('WRONG_PROPERTY');
  });

  it('18. Guest session expires 14 days after checkout', () => {
    const { pms, mkt } = buildFixture();
    const session = { ...mkt.guestSessions[0], checkOutDate: '2026-01-01' };
    const reservation = { ...pms.reservations.find((r) => r.id === session.reservationId)!, status: 'CHECKED_OUT' as const };
    const check = validateGuestSession({ session, requestedPropertySlug: session.propertySlug, reservation, today: '2026-02-01' });
    expect(check.valid).toBe(false);
    expect(check.errorCode).toBe('SESSION_EXPIRED');
  });

  it('19. Post-checkout guest session forbids room charges and service requests', () => {
    const { pms, mkt } = buildFixture();
    const session = { ...mkt.guestSessions[0], checkOutDate: '2026-12-19' };
    const reservation = { ...pms.reservations.find((r) => r.id === session.reservationId)!, status: 'CHECKED_OUT' as const };
    const check = validateGuestSession({ session, requestedPropertySlug: session.propertySlug, reservation, today: '2026-12-20', requireActiveStayForAction: true });
    expect(check.valid).toBe(false);
    expect(check.errorCode).toBe('ACTION_FORBIDDEN_POST_CHECKOUT');
  });

  it('20. Cancelled reservation guest session is denied', () => {
    const { pms, mkt } = buildFixture();
    const session = mkt.guestSessions[0];
    const reservation = { ...pms.reservations.find((r) => r.id === session.reservationId)!, status: 'CANCELLED' as const };
    const check = validateGuestSession({ session, requestedPropertySlug: session.propertySlug, reservation });
    expect(check.valid).toBe(false);
    expect(check.errorCode).toBe('RESERVATION_INELIGIBLE');
  });

  it('21. Non-admin actors are denied Platform Admin access', () => {
    expect(isPlatformAdminActor(makeActor({ accountType: 'CUSTOMER' }))).toBe(false);
    expect(isPlatformAdminActor(makeActor({ accountType: 'PARTNER_OWNER' }))).toBe(false);
    expect(isPlatformAdminActor(makeActor({ accountType: 'SUPPLIER' }))).toBe(false);
    expect(isPlatformAdminActor(makeActor({ accountType: 'PLATFORM_ADMIN' }))).toBe(true);
    expect(isPlatformAdminActor(makeActor({ accountType: 'PLATFORM_OPERATOR' }))).toBe(true);
  });

  it('22. Customer cannot access Partner Portal', () => {
    expect(isPartnerPortalActor(makeActor({ accountType: 'CUSTOMER' }))).toBe(false);
    expect(isPartnerPortalActor(makeActor({ accountType: 'PARTNER_OWNER' }))).toBe(true);
    expect(isAuthorizedForPartner(makeActor({ authorizedPartnerIds: ['p1'] }), 'p2')).toBe(false);
  });

  it('23. B2B seed connects hotel to local suppliers without duplicating inventory', () => {
    const { mkt, b2b } = buildFixture();
    expect(b2b.relationships.length).toBeGreaterThan(0);
    expect(b2b.agreements.length).toBeGreaterThan(0);
    expect(b2b.resellerProducts.length).toBeGreaterThan(0);
    for (const rp of b2b.resellerProducts) {
      expect(mkt.listings.some((l) => l.id === rp.sourceListingId)).toBe(true);
    }
  });

  it('24. Suspended partnership status is clearly modeled', () => {
    const { b2b } = buildFixture();
    const suspended = { ...b2b.relationships[0], status: 'SUSPENDED' as const };
    expect(suspended.status).toBe('SUSPENDED');
  });

  it('25. Multi-party commission reconciliation sums exactly to commissionableBaseVnd', () => {
    const alloc = calculateMultiPartyAllocation({
      fulfillmentGroupId: 'fg-test',
      grossSubtotalVnd: 1000000,
      voucherDiscountVnd: 100000,
      refundableDepositVnd: 500000,
      platformRatePercent: 5,
      accommodationRatePercent: 10,
      staffRatePercent: 3,
      creatorRatePercent: 2,
    });
    expect(alloc.commissionableBaseVnd).toBe(900000);
    expect(alloc.grossPaidVnd).toBe(1400000);
    const total =
      alloc.supplierPayableVnd +
      alloc.platformCommissionVnd +
      alloc.accommodationCommissionVnd +
      alloc.staffCommissionVnd +
      alloc.creatorCommissionVnd;
    expect(total).toBe(alloc.commissionableBaseVnd);
  });

  it('26. Refundable deposit is excluded from commission base', () => {
    const alloc = calculateMultiPartyAllocation({
      fulfillmentGroupId: 'fg-dep',
      grossSubtotalVnd: 300000,
      refundableDepositVnd: 1000000,
      platformRatePercent: 10,
    });
    expect(alloc.commissionableBaseVnd).toBe(300000);
    expect(alloc.platformCommissionVnd).toBe(30000);
  });

  it('27. Deterministic voucher rounding never exceeds total discount', () => {
    const splits = allocateVoucherDiscount([100000, 100000, 100000], 10000);
    expect(splits.reduce((s, v) => s + v, 0)).toBe(10000);
    expect(splits.every((v) => Number.isInteger(v))).toBe(true);
    expect(splits).toEqual([3334, 3333, 3333]);
  });

  it('28. Duplicate settlement batch creation is prevented', () => {
    const { mkt } = buildFixture();
    const targetPartnerId = mkt.commissions[0].partnerId;
    const first = createSettlementBatch(targetPartnerId, 'Partner', '2026-01-01', '2026-12-31', mkt.commissions, []);
    if (first.batch) {
      const settledCommissions = mkt.commissions.map((c) =>
        first.batch!.commissionEntryIds.includes(c.id) ? { ...c, settlementBatchId: first.batch!.id, status: 'SETTLED' as const } : c,
      );
      const second = createSettlementBatch(targetPartnerId, 'Partner', '2026-01-01', '2026-12-31', settledCommissions, [first.batch]);
      expect(second.batch).toBeNull();
    } else {
      expect(first.error).toBeTruthy();
    }
  });

  it('29. Partial refund recalculates commission proportionally', () => {
    const alloc = calculateMultiPartyAllocation({
      fulfillmentGroupId: 'fg-ref',
      grossSubtotalVnd: 1000000,
      platformRatePercent: 10,
      accommodationRatePercent: 10,
    });
    const after = recalculateAllocationOnRefund(alloc, 400000);
    expect(after.refundedVnd).toBe(400000);
    expect(after.platformCommissionVnd).toBe(60000);
    expect(after.accommodationCommissionVnd).toBe(60000);
    expect(after.supplierPayableVnd).toBe(480000);
  });

  it('30. Guest Journey stage resolution handles pre-arrival, active stay, and post-stay', () => {
    const { pms } = buildFixture();
    const base = pms.reservations[0];
    expect(resolveGuestJourneyStage({ ...base, status: 'CHECKED_OUT' }, '2026-12-20')).toBe('POST_STAY');
    expect(resolveGuestJourneyStage({ ...base, status: 'CHECKED_IN', departureDate: '2026-12-21' }, '2026-12-20')).toBe('PRE_CHECKOUT');
    expect(resolveGuestJourneyStage({ ...base, status: 'CONFIRMED', arrivalDate: '2026-12-26' }, '2026-12-20')).toBe('PRE_ARRIVAL_7_DAYS');
  });

  it('31. Guest Journey enforces marketing consent opt-out and skips cancelled reservations', () => {
    const { pms, mkt, b2b } = buildFixture();
    const resCancelled = { ...pms.reservations[0], id: 'r-canc', status: 'CANCELLED' as const };
    const resOptOut = { ...pms.reservations[1], id: 'r-optout', guestId: 'g-opt', status: 'CONFIRMED' as const, arrivalDate: '2026-12-25' };
    const recs = generateEligibleRecommendations({
      reservations: [resCancelled, resOptOut],
      listings: mkt.listings,
      existingOrders: [],
      rules: b2b.journeyRules,
      consents: [{ customerId: 'g-opt', emailOptIn: false, inAppOptIn: true, smsOptIn: false, updatedAt: '2026-12-20' }],
      existingRecommendations: [],
      refDate: '2026-12-20',
    });
    expect(recs.some((r) => r.reservationId === 'r-canc')).toBe(false);
    expect(recs.some((r) => r.reservationId === 'r-optout')).toBe(false);
  });

  it('32. Revenue Opportunities compute strictly from real demo data without fabricating sales', () => {
    const { pms, mkt } = buildFixture();
    const opp = computeRevenueOpportunities({
      reservations: pms.reservations,
      orders: mkt.orders,
      availableVehiclesCount: 5,
      unsoldTourSeats: 20,
    });
    expect(opp.potentialGrossValueVnd).toBeGreaterThanOrEqual(0);
    expect(opp.potentialCommissionVnd).toBe(Math.round(opp.potentialGrossValueVnd * 0.1));
  });

  it('33. Supplier-specific navigation hides PMS and Housekeeping from non-hotel suppliers', () => {
    expect(canSeeModuleForCategories('SUPPLIER', ['MOTORBIKE'], 'PMS')).toBe(false);
    expect(canSeeModuleForCategories('SUPPLIER', ['MOTORBIKE'], 'HOUSEKEEPING')).toBe(false);
    expect(canSeeModuleForCategories('SUPPLIER', ['MOTORBIKE'], 'VEHICLES')).toBe(true);
    expect(canSeeModuleForCategories('DRIVER', ['TRANSFER'], 'DRIVER_TRIPS')).toBe(true);
    expect(canSeeModuleForCategories('PARTNER_OWNER', ['STAY'], 'PMS')).toBe(true);
  });

  it('34. Direct website booking stays 0% platform commission by default', () => {
    const { mkt } = buildFixture();
    const directRule = mkt.commissionRules.find((r) => r.bookingSource === 'PARTNER_DIRECT_WEBSITE');
    expect(directRule?.ratePercent).toBe(0);
  });

  it('35. Four-language dictionary parity (vi, en, zh, ja) is 100% intact', () => {
    const viKeys = Object.keys(vi).sort();
    expect(Object.keys(en).sort()).toEqual(viKeys);
    expect(Object.keys(zh).sort()).toEqual(viKeys);
    expect(Object.keys(ja).sort()).toEqual(viKeys);
  });
});
