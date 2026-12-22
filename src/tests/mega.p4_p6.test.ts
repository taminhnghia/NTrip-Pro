import { describe, expect, it } from 'vitest';
import {
  calculateTourQuote,
  checkDriverDispatchConflict,
  checkGuideScheduleConflict,
  computeTourProfitability,
  issueAttractionTicket,
  redeemAttractionTicket,
  reserveSeatsOnDeparture,
  transitionDispatchStatus,
  validateAgencyAgreementForBooking,
} from '../services/phase04_05Service';
import {
  advanceKdsLineStatus,
  appendMinibarConsumption,
  applyFefoIssue,
  applyWeightedAvgReceipt,
  computePosTotals,
  computeRecipeStandardCost,
  deductPosOrderInventoryIdempotent,
  receivePurchaseOrderLines,
  resolveCancelledOrderStockPolicy,
  splitPosOrderEqual,
} from '../services/phase06Service';
import type { AttractionTicketProduct, DriverDispatchRecord, InventorySku, PosOrder, ProcurementOrder, RecipeBom, TourDepartureOps, TourProductV15 } from '../types/mega';

const baseTour: TourProductV15 = {
  id: 't1', tourCode: 'TR-1', companyId: 'c1', propertyId: 'p1', name: 'Dalat Cloud Hunt', destination: 'Dalat', departurePoint: 'Lobby',
  pickupLocations: ['Lobby'], kind: 'HALF_DAY', durationLabel: '4h', itinerary: '', inclusions: [], exclusions: [], minParticipants: 2, maxParticipants: 12,
  languages: ['vi', 'en'], supplierId: 's1', supplierCostAdultVnd: 300000, retailPriceAdultVnd: 500000, retailPriceChildVnd: 350000, retailPriceSeniorVnd: 450000,
  agentPriceAdultVnd: 420000, guestDiscountPercent: 10, hotelCommissionPercent: 12, salesCommissionPercent: 5, cutoffHours: 6, cancellationPolicy: '', active: true,
};

const baseTicketProd: AttractionTicketProduct = {
  id: 'ap1', code: 'CABLE', propertyId: 'p1', supplierId: 's1', name: 'Cable Car', destination: 'Dalat', category: 'Ride',
  ticketType: 'SINGLE_USE', maxUses: 1, capacityPerDay: 5, supplierCostVnd: 90000, retailPriceVnd: 120000, isDemoTicket: true, active: true,
};

describe('Mega Release 01 — Phase 04: Tours, Attraction Tickets & Agencies (15 tests)', () => {
  it('P4-01 calculates adult/child/senior tour quote correctly', () => {
    const q = calculateTourQuote({ tour: baseTour, adults: 2, children: 1, seniors: 1 });
    expect(q.grossRetailVnd).toBe(1800000);
  });
  it('P4-02 applies hotel guest discount', () => {
    const q = calculateTourQuote({ tour: baseTour, adults: 2, children: 0, isHotelGuest: true });
    expect(q.discountVnd).toBe(100000);
    expect(q.netPriceVnd).toBe(900000);
  });
  it('P4-03 uses agent wholesale rate for agency bookings', () => {
    const q = calculateTourQuote({ tour: baseTour, adults: 2, children: 0, isAgentBooking: true });
    expect(q.grossRetailVnd).toBe(840000);
  });
  it('P4-04 computes hotel & sales commissions', () => {
    const q = calculateTourQuote({ tour: baseTour, adults: 2, children: 0 });
    expect(q.hotelCommissionVnd).toBe(120000);
    expect(q.salesCommissionVnd).toBe(50000);
  });
  it('P4-05 blocks booking under SUSPENDED agency agreement', () => {
    const res = validateAgencyAgreementForBooking({ id: 'a1', agencyPartnerId: 'p', agencyName: 'Old Agency', agencyType: 'RETAIL_AGENCY', commissionPercent: 10, fixedCommissionVnd: 0, creditLimitVnd: 0, settlementDays: 15, status: 'SUSPENDED', validUntil: '2028-01-01' });
    expect(res.allowed).toBe(false);
  });
  it('P4-06 blocks booking under TERMINATED agency agreement', () => {
    const res = validateAgencyAgreementForBooking({ id: 'a2', agencyPartnerId: 'p', agencyName: 'Dead', agencyType: 'RETAIL_AGENCY', commissionPercent: 10, fixedCommissionVnd: 0, creditLimitVnd: 0, settlementDays: 15, status: 'TERMINATED', validUntil: '2028-01-01' });
    expect(res.allowed).toBe(false);
  });
  it('P4-07 blocks expired agency agreement', () => {
    const res = validateAgencyAgreementForBooking({ id: 'a3', agencyPartnerId: 'p', agencyName: 'Exp', agencyType: 'RETAIL_AGENCY', commissionPercent: 10, fixedCommissionVnd: 0, creditLimitVnd: 0, settlementDays: 15, status: 'ACTIVE', validUntil: '2020-01-01' });
    expect(res.allowed).toBe(false);
  });
  it('P4-08 allows valid ACTIVE agency agreement', () => {
    const res = validateAgencyAgreementForBooking({ id: 'a4', agencyPartnerId: 'p', agencyName: 'Good', agencyType: 'WHOLESALE_AGENCY', commissionPercent: 15, fixedCommissionVnd: 0, creditLimitVnd: 50000000, settlementDays: 15, status: 'ACTIVE', validUntil: '2028-01-01' });
    expect(res.allowed).toBe(true);
  });
  it('P4-09 issues DEMO-labeled attraction QR ticket', () => {
    const r = issueAttractionTicket({ product: baseTicketProd, guestName: 'Alice', validDate: '2026-12-21' });
    expect(r.ok).toBe(true);
    expect(r.ticket?.isDemoTicket).toBe(true);
    expect(r.ticket?.qrPayload.startsWith('DEMO_TICKET|')).toBe(true);
  });
  it('P4-10 blocks issuing ticket past daily capacity', () => {
    expect(issueAttractionTicket({ product: baseTicketProd, guestName: 'Bob', validDate: '2026-12-21', alreadyIssuedForDate: 5 }).ok).toBe(false);
  });
  it('P4-11 blocks inactive ticket product', () => {
    expect(issueAttractionTicket({ product: { ...baseTicketProd, active: false }, guestName: 'Bob', validDate: '2026-12-21' }).ok).toBe(false);
  });
  it('P4-12 redeems single-use ticket once', () => {
    const issued = issueAttractionTicket({ product: baseTicketProd, guestName: 'Alice', validDate: '2026-12-21' }).ticket!;
    const red = redeemAttractionTicket(issued, 'Staff');
    expect(red.ok).toBe(true);
    expect(red.ticket?.status).toBe('REDEEMED');
  });
  it('P4-13 prevents double redemption of single-use ticket', () => {
    const issued = issueAttractionTicket({ product: baseTicketProd, guestName: 'Alice', validDate: '2026-12-21' }).ticket!;
    const first = redeemAttractionTicket(issued, 'Staff').ticket!;
    expect(redeemAttractionTicket(first, 'Staff').ok).toBe(false);
  });
  it('P4-14 allows multiple scans on MULTI_ENTRY ticket up to maxUses', () => {
    const multi = issueAttractionTicket({ product: { ...baseTicketProd, ticketType: 'MULTI_ENTRY', maxUses: 2 }, guestName: 'A', validDate: '2026-12-21' }).ticket!;
    const s1 = redeemAttractionTicket(multi, 'G1');
    expect(s1.ticket?.status).toBe('ISSUED');
    const s2 = redeemAttractionTicket(s1.ticket!, 'G2');
    expect(s2.ticket?.status).toBe('REDEEMED');
    expect(redeemAttractionTicket(s2.ticket!, 'G3').ok).toBe(false);
  });
  it('P4-15 rejects redemption on wrong date', () => {
    const issued = issueAttractionTicket({ product: baseTicketProd, guestName: 'Alice', validDate: '2026-12-21' }).ticket!;
    expect(redeemAttractionTicket(issued, 'Staff', '2026-12-25').ok).toBe(false);
  });
});

describe('Mega Release 01 — Phase 05: Departures, Guides, Dispatch & P&L (12 tests)', () => {
  const baseDep: TourDepartureOps = {
    id: 'd1', departureCode: 'DEP-1', tourProductId: 't1', propertyId: 'p1', departureDate: '2026-12-22', departureTime: '08:00',
    endDate: '2026-12-22', capacity: 10, minCapacity: 4, confirmedParticipants: 3, waitlistCount: 0, assignedGuideId: 'g1',
    estimatedCostVnd: 1200000, actualCostVnd: 1000000, status: 'OPEN_FOR_BOOKING',
  };

  it('P5-01 reserves departure seats & promotes to MINIMUM_REACHED', () => {
    const r = reserveSeatsOnDeparture(baseDep, 2);
    expect(r.ok).toBe(true);
    expect(r.departure?.confirmedParticipants).toBe(5);
    expect(r.departure?.status).toBe('MINIMUM_REACHED');
  });
  it('P5-02 prevents overselling tour departure capacity', () => {
    const r = reserveSeatsOnDeparture(baseDep, 8);
    expect(r.ok).toBe(false);
    expect(r.waitlisted).toBe(true);
  });
  it('P5-03 blocks booking on CANCELLED departure', () => {
    expect(reserveSeatsOnDeparture({ ...baseDep, status: 'CANCELLED' }, 1).ok).toBe(false);
  });
  it('P5-04 detects guide double-scheduling conflict', () => {
    expect(checkGuideScheduleConflict([baseDep], 'g1', '2026-12-22', '2026-12-22').conflict).toBe(true);
  });
  it('P5-05 permits guide on non-overlapping date', () => {
    expect(checkGuideScheduleConflict([baseDep], 'g1', '2026-12-25', '2026-12-25').conflict).toBe(false);
  });
  const baseDisp: DriverDispatchRecord = {
    id: 'dp1', dispatchNumber: 'DSP-1', propertyId: 'p1', kind: 'AIRPORT_PICKUP', driverId: 'drv1', guestName: 'G', passengerCount: 2,
    pickupLocation: 'DLI', dropoffLocation: 'Hotel', pickupAt: '2026-12-22T09:00:00Z', customerPriceVnd: 350000, driverCostVnd: 180000, supplierCostVnd: 0, status: 'REQUESTED', createdAt: '',
  };
  it('P5-06 detects driver conflict within 2-hour buffer', () => {
    expect(checkDriverDispatchConflict([baseDisp], 'drv1', '2026-12-22T10:00:00Z').conflict).toBe(true);
  });
  it('P5-07 allows driver booking outside 2-hour buffer', () => {
    expect(checkDriverDispatchConflict([baseDisp], 'drv1', '2026-12-22T13:00:00Z').conflict).toBe(false);
  });
  it('P5-08 enforces valid dispatch status transition REQUESTED -> ASSIGNED', () => {
    expect(transitionDispatchStatus(baseDisp, 'ASSIGNED').ok).toBe(true);
  });
  it('P5-09 blocks skipping dispatch directly REQUESTED -> COMPLETED', () => {
    expect(transitionDispatchStatus(baseDisp, 'COMPLETED').ok).toBe(false);
  });
  it('P5-10 computes tour departure profit accurately', () => {
    const pnl = computeTourProfitability({ tour: baseTour, departure: { ...baseDep, confirmedParticipants: 6 }, expenses: [] });
    expect(pnl.revenueVnd).toBe(3000000);
    expect(pnl.actualProfitVnd).toBe(2000000);
  });
  it('P5-11 computes tour break-even participant count', () => {
    const pnl = computeTourProfitability({ tour: baseTour, departure: baseDep, expenses: [], fixedBreakEvenOverrideVnd: 1000000 });
    expect(pnl.breakEvenParticipants).toBe(5);
  });
  it('P5-12 includes tour expenses in actual cost', () => {
    const pnl = computeTourProfitability({
      tour: baseTour, departure: baseDep,
      expenses: [{ id: 'e1', departureId: 'd1', category: 'FUEL', amountVnd: 1500000, note: '', createdAt: '' }],
    });
    expect(pnl.actualExpenseVnd).toBe(1500000);
  });
});

describe('Mega Release 01 — Phase 06: POS, KDS, Minibar, Recipes, FEFO & POs (25 tests)', () => {
  const sampleOrder: PosOrder = {
    id: 'o1', orderNumber: 'POS-1', idempotencyKey: 'ik1', propertyId: 'p1', companyId: 'c1', outletId: 'out1', orderType: 'DINE_IN',
    lines: [{ id: 'l1', productId: 'prod-coffee', name: 'Latte', quantity: 2, unitPriceVnd: 50000, modifierTotalVnd: 0, lineTotalVnd: 100000, kdsStation: 'COFFEE_BAR', kdsStatus: 'NEW' }],
    subtotalVnd: 100000, discountVnd: 0, serviceChargeVnd: 5000, taxVnd: 8400, totalVnd: 113400, paidVnd: 0, status: 'OPEN', inventoryDeducted: false, createdAt: '',
  };

  const coffeeRecipe: RecipeBom = {
    id: 'r1', productId: 'prod-coffee', productName: 'Latte', yieldQty: 1, sellingPriceVnd: 50000, standardCostVnd: 15000,
    ingredients: [
      { skuId: 'sku-bean', name: 'Arabica', quantity: 20, unit: 'g', unitCostVnd: 400, wastePercent: 5 },
      { skuId: 'sku-milk', name: 'Milk', quantity: 100, unit: 'ml', unitCostVnd: 50, wastePercent: 0 },
    ],
  };

  const beanSku: InventorySku = {
    id: 'sku-bean', skuCode: 'BEAN', name: 'Arabica', category: 'Coffee', unit: 'g', warehouseId: 'w1',
    quantityOnHand: 100, minStock: 10, reorderPoint: 20, weightedAvgCostVnd: 400, active: true,
    lots: [
      { lotCode: 'LOT-OLD', expiryDate: '2027-01-01', quantity: 30, unitCostVnd: 380 },
      { lotCode: 'LOT-NEW', expiryDate: '2027-06-01', quantity: 70, unitCostVnd: 410 },
    ],
  };

  it('P6-01 computes POS totals with service charge & VAT', () => {
    const t = computePosTotals(sampleOrder.lines, 0, 5, 8);
    expect(t.subtotalVnd).toBe(100000);
    expect(t.serviceChargeVnd).toBe(5000);
    expect(t.taxVnd).toBe(8400);
    expect(t.totalVnd).toBe(113400);
  });
  it('P6-02 caps POS discount at subtotal', () => {
    expect(computePosTotals(sampleOrder.lines, 500000).totalVnd).toBe(0);
  });
  it('P6-03 splits POS bill evenly with remainder on first share', () => {
    expect(splitPosOrderEqual(100000, 3)).toEqual([33334, 33333, 33333]);
  });
  it('P6-04 advances KDS line to PREPARING and updates order status', () => {
    const next = advanceKdsLineStatus(sampleOrder, 'l1', 'PREPARING');
    expect(next.lines[0].kdsStatus).toBe('PREPARING');
    expect(next.status).toBe('PREPARING');
  });
  it('P6-05 marks order SERVED when all KDS lines served', () => {
    expect(advanceKdsLineStatus(sampleOrder, 'l1', 'SERVED').status).toBe('SERVED');
  });
  it('P6-06 blocks duplicate minibar charge with same idempotencyKey', () => {
    const entry = { id: 'm1', idempotencyKey: 'mb-101-1', propertyId: 'p1', roomNumber: '101', productId: 'p1', productName: 'Water', quantity: 1, unitPriceVnd: 25000, totalVnd: 25000, recordedBy: 'HK', postedToFolio: true, createdAt: '' };
    const r1 = appendMinibarConsumption([], entry);
    expect(r1.ok).toBe(true);
    expect(appendMinibarConsumption(r1.entries!, entry).ok).toBe(false);
  });
  it('P6-07 computes recipe standard cost including waste %', () => {
    const c = computeRecipeStandardCost(coffeeRecipe);
    expect(c.standardCostVnd).toBe(13400); // 20*400*1.05 + 100*50 = 8400 + 5000
    expect(c.grossMarginVnd).toBe(36600);
  });
  it('P6-08 computes food cost percent accurately', () => {
    expect(computeRecipeStandardCost(coffeeRecipe).foodCostPercent).toBe(26.8);
  });
  it('P6-09 FEFO issues earliest-expiring lot first', () => {
    const r = applyFefoIssue(beanSku, 25);
    expect(r.ok).toBe(true);
    expect(r.consumedLotCode).toBe('LOT-OLD');
    expect(r.updatedSku?.quantityOnHand).toBe(75);
    expect(r.updatedSku?.lots[0].quantity).toBe(5);
  });
  it('P6-10 FEFO spans across two lots cleanly', () => {
    const r = applyFefoIssue(beanSku, 50);
    expect(r.updatedSku?.lots.length).toBe(1);
    expect(r.updatedSku?.lots[0].lotCode).toBe('LOT-NEW');
    expect(r.updatedSku?.lots[0].quantity).toBe(50);
  });
  it('P6-11 FEFO rejects insufficient stock', () => {
    expect(applyFefoIssue(beanSku, 500).ok).toBe(false);
  });
  it('P6-12 FEFO rejects zero quantity issue', () => {
    expect(applyFefoIssue(beanSku, 0).ok).toBe(false);
  });
  it('P6-13 weighted average cost updates on goods receipt', () => {
    const updated = applyWeightedAvgReceipt(beanSku, 100, 600, 'LOT-3', '2027-09-01');
    expect(updated.quantityOnHand).toBe(200);
    expect(updated.weightedAvgCostVnd).toBe(500); // (100*400 + 100*600) / 200
  });
  it('P6-14 deducts POS order inventory idempotently', () => {
    const r = deductPosOrderInventoryIdempotent({ order: sampleOrder, recipes: [coffeeRecipe], skus: [beanSku], existingMovements: [] });
    expect(r.ok).toBe(true);
    expect(r.order?.inventoryDeducted).toBe(true);
    expect(r.skus?.[0].quantityOnHand).toBe(60); // 100 - (20*2)
  });
  it('P6-15 prevents duplicate inventory deduction on already-deducted order', () => {
    const r = deductPosOrderInventoryIdempotent({ order: { ...sampleOrder, inventoryDeducted: true }, recipes: [coffeeRecipe], skus: [beanSku], existingMovements: [] });
    expect(r.ok).toBe(false);
  });
  it('P6-16 cancelled order NOT_PREPARED does not create waste', () => {
    expect(resolveCancelledOrderStockPolicy('NOT_PREPARED').movementType).toBeNull();
  });
  it('P6-17 cancelled order ALREADY_PREPARED records WASTE', () => {
    expect(resolveCancelledOrderStockPolicy('ALREADY_PREPARED').movementType).toBe('WASTE');
  });
  it('P6-18 cancelled order RETURN_REUSABLE reverses stock', () => {
    expect(resolveCancelledOrderStockPolicy('RETURN_REUSABLE').reverseStock).toBe(true);
  });
  it('P6-19 cancelled order WASTE does not reverse stock', () => {
    expect(resolveCancelledOrderStockPolicy('WASTE').reverseStock).toBe(false);
  });
  const basePo: ProcurementOrder = {
    id: 'po1', poNumber: 'PO-1', propertyId: 'p1', supplierId: 's1', supplierName: 'Roaster', warehouseId: 'w1',
    lines: [{ skuId: 'sku-bean', name: 'Arabica', qtyOrdered: 100, qtyReceived: 0, unitCostVnd: 400 }],
    totalVnd: 40000, paidVnd: 0, status: 'ORDERED', createdAt: '',
  };
  it('P6-20 partial PO receipt transitions status to PARTIAL_RECEIVED', () => {
    const r = receivePurchaseOrderLines(basePo, [{ skuId: 'sku-bean', qtyReceivedNow: 40, actualUnitCostVnd: 420, lotCode: 'L1', expiryDate: '2027-08-01' }], [beanSku]);
    expect(r.ok).toBe(true);
    expect(r.po?.status).toBe('PARTIAL_RECEIVED');
  });
  it('P6-21 partial PO receipt computes price variance accurately', () => {
    const r = receivePurchaseOrderLines(basePo, [{ skuId: 'sku-bean', qtyReceivedNow: 40, actualUnitCostVnd: 420, lotCode: 'L1', expiryDate: '2027-08-01' }], [beanSku]);
    expect(r.priceVarianceVnd).toBe(800); // (420 - 400) * 40
  });
  it('P6-22 full PO receipt transitions status to RECEIVED', () => {
    const r = receivePurchaseOrderLines(basePo, [{ skuId: 'sku-bean', qtyReceivedNow: 100, actualUnitCostVnd: 400, lotCode: 'L1', expiryDate: '2027-08-01' }], [beanSku]);
    expect(r.po?.status).toBe('RECEIVED');
  });
  it('P6-23 blocks receiving goods on CLOSED PO', () => {
    expect(receivePurchaseOrderLines({ ...basePo, status: 'CLOSED' }, [], [beanSku]).ok).toBe(false);
  });
  it('P6-24 blocks receiving goods on CANCELLED PO', () => {
    expect(receivePurchaseOrderLines({ ...basePo, status: 'CANCELLED' }, [], [beanSku]).ok).toBe(false);
  });
  it('P6-25 PO receipt appends new lot to inventory SKU', () => {
    const r = receivePurchaseOrderLines(basePo, [{ skuId: 'sku-bean', qtyReceivedNow: 50, actualUnitCostVnd: 450, lotCode: 'LOT-PO1', expiryDate: '2027-10-01' }], [beanSku]);
    expect(r.skus?.[0].lots.some((l) => l.lotCode === 'LOT-PO1')).toBe(true);
  });
});
