import { describe, expect, it } from 'vitest';
import {
  addEntryToCashierShift,
  appendDepositEntry,
  applySupplierInboxAction,
  assertCanHandoverRental,
  buildIndependentGuestAccount,
  calculateCancellationReversal,
  calculateRentalExtensionReprice,
  canTransitionExtendedRental,
  closeCashierShift,
  computeDamageSettlementSplit,
  computeDepositBalance,
  computeShiftExpectedCash,
  createJournalEntry,
  createRentalStatusHistory,
  normalizeToExtendedStatus,
  runReconciliationScan,
} from '../services/phase01Service';
import {
  STAY_STAGE_ACTIONS,
  buildChronologicalGuestJourney,
  buildSafeQrEntry,
  calculateLuggageFeeVnd,
  collectLuggageWithClaimCode,
  isServiceRequestSlaBreached,
  resolveGuestStayStage,
  revokeAndRotateQr,
  transitionServiceRequest,
  validateQrPathHasNoPii,
} from '../services/phase02Service';
import {
  calculateAssetProfitability,
  checkAssetAvailability,
  issueEquipmentRental,
  recordAssetMaintenance,
  returnEquipmentItems,
  validateAtomicEquipmentPackage,
} from '../services/phase03Service';
import type { CashierShift, DepositLedgerEntry, EquipmentAsset, EquipmentPackage, EquipmentRentalRecord, LuggageRecord, ServiceRequestRecord, SupplierInboxRequest } from '../types/mega';

describe('Mega Release 01 — Phase 01: Rental Integrity & Financial Control (45 tests)', () => {
  it('P1-01 blocks handover from PENDING_CONFIRMATION', () => {
    expect(assertCanHandoverRental('PENDING_CONFIRMATION').allowed).toBe(false);
    expect(canTransitionExtendedRental('PENDING_CONFIRMATION', 'HANDED_OVER')).toBe(false);
  });
  it('P1-02 blocks handover from DRAFT', () => {
    expect(assertCanHandoverRental('DRAFT').allowed).toBe(false);
  });
  it('P1-03 blocks handover from QUOTED', () => {
    expect(assertCanHandoverRental('QUOTED').allowed).toBe(false);
  });
  it('P1-04 blocks handover from HELD', () => {
    expect(assertCanHandoverRental('HELD').allowed).toBe(false);
  });
  it('P1-05 blocks handover from CANCELLED', () => {
    expect(assertCanHandoverRental('CANCELLED').allowed).toBe(false);
  });
  it('P1-06 blocks handover from REJECTED', () => {
    expect(assertCanHandoverRental('REJECTED').allowed).toBe(false);
  });
  it('P1-07 allows handover from CONFIRMED', () => {
    expect(assertCanHandoverRental('CONFIRMED').allowed).toBe(true);
  });
  it('P1-08 allows handover from READY_FOR_HANDOVER', () => {
    expect(assertCanHandoverRental('READY_FOR_HANDOVER').allowed).toBe(true);
  });
  it('P1-09 normalizes legacy ACTIVE status to IN_USE', () => {
    expect(normalizeToExtendedStatus('ACTIVE')).toBe('IN_USE');
  });
  it('P1-10 normalizes legacy OVERDUE status to RETURN_OVERDUE', () => {
    expect(normalizeToExtendedStatus('OVERDUE')).toBe('RETURN_OVERDUE');
  });
  it('P1-11 allows IN_USE to RETURNED transition', () => {
    expect(canTransitionExtendedRental('IN_USE', 'RETURNED')).toBe(true);
  });
  it('P1-12 allows RETURNED to INSPECTED transition', () => {
    expect(canTransitionExtendedRental('RETURNED', 'INSPECTED')).toBe(true);
  });
  it('P1-13 allows INSPECTED to SETTLEMENT_PENDING transition', () => {
    expect(canTransitionExtendedRental('INSPECTED', 'SETTLEMENT_PENDING')).toBe(true);
  });
  it('P1-14 blocks terminal CANCELLED from transitioning to CONFIRMED', () => {
    expect(canTransitionExtendedRental('CANCELLED', 'CONFIRMED')).toBe(false);
  });
  it('P1-15 creates immutable status history record', () => {
    const h = createRentalStatusHistory('r1', 'CONFIRMED', 'HANDED_OVER', 'Staff A', 'Checklist signed');
    expect(h.fromStatus).toBe('CONFIRMED');
    expect(h.toStatus).toBe('HANDED_OVER');
  });

  const baseReq: SupplierInboxRequest = {
    id: 'sr-1', rentalId: 'r-1', rentalNumber: 'MOB-001', propertyId: 'p1',
    supplierPartnerId: 'sup-1', supplierPartnerName: 'Dalat Moto', requestedVehicleCategory: 'Scooter',
    pickupAt: '2026-12-21T08:00:00Z', returnAt: '2026-12-23T08:00:00Z',
    originalPriceVnd: 200000, offeredPriceVnd: 200000, deliveryConfirmed: false, pickupConfirmed: false,
    status: 'SENT', responseDeadlineAt: '2026-12-21T10:00:00Z', createdAt: '2026-12-21T07:00:00Z', updatedAt: '2026-12-21T07:00:00Z',
  };

  it('P1-16 supplier inbox accepts SENT request', () => {
    const r = applySupplierInboxAction(baseReq, 'ACCEPT');
    expect(r.ok).toBe(true);
    expect(r.updated?.status).toBe('ACCEPTED');
  });
  it('P1-17 supplier inbox rejects SENT request', () => {
    const r = applySupplierInboxAction(baseReq, 'REJECT');
    expect(r.ok).toBe(true);
    expect(r.updated?.status).toBe('REJECTED');
  });
  it('P1-18 supplier inbox supports counteroffer with positive VND', () => {
    const r = applySupplierInboxAction(baseReq, 'COUNTEROFFER', { offeredPriceVnd: 240000, alternativeVehicleLabel: 'Lead 125' });
    expect(r.ok).toBe(true);
    expect(r.updated?.status).toBe('COUNTEROFFERED');
    expect(r.updated?.offeredPriceVnd).toBe(240000);
  });
  it('P1-19 supplier inbox blocks zero counteroffer price', () => {
    expect(applySupplierInboxAction(baseReq, 'COUNTEROFFER', { offeredPriceVnd: 0 }).ok).toBe(false);
  });
  it('P1-20 supplier inbox handles timeout', () => {
    expect(applySupplierInboxAction(baseReq, 'TIMEOUT').updated?.status).toBe('TIMEOUT');
  });
  it('P1-21 supplier inbox reassigns to new partner', () => {
    const r = applySupplierInboxAction(baseReq, 'REASSIGN', { newPartnerId: 'sup-2', newPartnerName: 'Highland Fleet' });
    expect(r.ok).toBe(true);
    expect(r.updated?.supplierPartnerId).toBe('sup-2');
    expect(r.updated?.status).toBe('REASSIGNED');
  });
  it('P1-22 supplier inbox confirms delivery', () => {
    expect(applySupplierInboxAction(baseReq, 'CONFIRM_DELIVERY').updated?.deliveryConfirmed).toBe(true);
  });
  it('P1-23 supplier inbox blocks accepting REJECTED request', () => {
    expect(applySupplierInboxAction({ ...baseReq, status: 'REJECTED' }, 'ACCEPT').ok).toBe(false);
  });

  it('P1-24 deposit ledger tracks collection invariant', () => {
    const r = appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'COLLECTION', amountVnd: 1500000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'init', idempotencyKey: 'k1', requiredDepositVnd: 1500000 });
    expect(r.ok).toBe(true);
    expect(r.summary?.remainingHeldVnd).toBe(1500000);
    expect(r.summary?.invariantValid).toBe(true);
  });
  it('P1-25 deposit ledger rejects duplicate idempotencyKey', () => {
    const first = appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'COLLECTION', amountVnd: 1000000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'init', idempotencyKey: 'dup-k', requiredDepositVnd: 1000000 });
    const second = appendDepositEntry([first.entry!], { rentalId: 'r1', propertyId: 'p1', kind: 'COLLECTION', amountVnd: 1000000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'dup', idempotencyKey: 'dup-k', requiredDepositVnd: 1000000 });
    expect(second.ok).toBe(false);
  });
  it('P1-26 deposit ledger blocks refund when nothing collected', () => {
    expect(appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'REFUND', amountVnd: 500000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'bad', idempotencyKey: 'k2', requiredDepositVnd: 1000000 }).ok).toBe(false);
  });
  it('P1-27 deposit ledger blocks over-refund beyond remaining held', () => {
    const c = appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'COLLECTION', amountVnd: 1000000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'col', idempotencyKey: 'c1', requiredDepositVnd: 1000000 });
    expect(appendDepositEntry([c.entry!], { rentalId: 'r1', propertyId: 'p1', kind: 'REFUND', amountVnd: 1200000, method: 'CASH', authorizedBy: 'A', actorRole: 'RECEPTION', note: 'over', idempotencyKey: 'r1', requiredDepositVnd: 1000000 }).ok).toBe(false);
  });
  it('P1-28 deposit ledger blocks waiver for non-manager role', () => {
    expect(appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'WAIVER', amountVnd: 500000, method: 'WAIVER', authorizedBy: 'Staff', actorRole: 'RECEPTION', note: 'waive', idempotencyKey: 'w1', requiredDepositVnd: 1000000 }).ok).toBe(false);
  });
  it('P1-29 deposit ledger permits waiver for manager role', () => {
    expect(appendDepositEntry([], { rentalId: 'r1', propertyId: 'p1', kind: 'WAIVER', amountVnd: 500000, method: 'WAIVER', authorizedBy: 'GM', actorRole: 'MANAGER', note: 'vip', idempotencyKey: 'w2', requiredDepositVnd: 1000000 }).ok).toBe(true);
  });
  it('P1-30 deposit balance enforces held = collected - refunded - deducted', () => {
    const ledger: DepositLedgerEntry[] = [
      { id: '1', idempotencyKey: 'a', rentalId: 'r1', propertyId: 'p1', kind: 'COLLECTION', amountVnd: 2000000, method: 'CASH', authorizedBy: 'A', note: '', createdAt: '' },
      { id: '2', idempotencyKey: 'b', rentalId: 'r1', propertyId: 'p1', kind: 'DEDUCTION', amountVnd: 300000, method: 'CASH', authorizedBy: 'A', note: '', createdAt: '' },
      { id: '3', idempotencyKey: 'c', rentalId: 'r1', propertyId: 'p1', kind: 'REFUND', amountVnd: 1200000, method: 'CASH', authorizedBy: 'A', note: '', createdAt: '' },
    ];
    const sum = computeDepositBalance('r1', 2000000, ledger);
    expect(sum.remainingHeldVnd).toBe(500000);
    expect(sum.invariantValid).toBe(true);
  });

  it('P1-31 damage split creates overage receivable when damage exceeds deposit', () => {
    const split = computeDamageSettlementSplit(1000000, 1600000);
    expect(split.deductedFromDepositVnd).toBe(1000000);
    expect(split.overageReceivableVnd).toBe(600000);
    expect(split.refundToGuestVnd).toBe(0);
  });
  it('P1-32 damage split refunds remaining deposit when damage < deposit', () => {
    const split = computeDamageSettlementSplit(1500000, 300000);
    expect(split.refundToGuestVnd).toBe(1200000);
    expect(split.overageReceivableVnd).toBe(0);
  });

  it('P1-33 extension repricing preserves original snapshot & adds incremental days', () => {
    const r = calculateRentalExtensionReprice({
      currentReturnAt: '2026-12-22T10:00:00Z',
      newReturnAt: '2026-12-24T10:00:00Z',
      dailyRateVnd: 200000,
      currentTotalVnd: 400000,
      commissionRatePercent: 15,
      supplierRatePercent: 75,
    });
    expect(r.ok).toBe(true);
    expect(r.result?.extraDays).toBe(2);
    expect(r.result?.incrementalChargeVnd).toBe(400000);
    expect(r.result?.newTotalVnd).toBe(800000);
    expect(r.result?.originalSnapshotPreserved).toBe(true);
  });
  it('P1-34 extension repricing rejects earlier return date', () => {
    expect(calculateRentalExtensionReprice({
      currentReturnAt: '2026-12-22T10:00:00Z',
      newReturnAt: '2026-12-21T10:00:00Z',
      dailyRateVnd: 200000, currentTotalVnd: 400000, commissionRatePercent: 15, supplierRatePercent: 75,
    }).ok).toBe(false);
  });
  it('P1-35 extension repricing blocks duplicate duration', () => {
    expect(calculateRentalExtensionReprice({
      currentReturnAt: '2026-12-22T10:00:00Z',
      newReturnAt: '2026-12-23T10:00:00Z',
      dailyRateVnd: 200000, currentTotalVnd: 400000, commissionRatePercent: 15, supplierRatePercent: 75, alreadyAppliedExtraHours: 24,
    }).ok).toBe(false);
  });

  it('P1-36 cancellation FREE reverses 100% and releases vehicle', () => {
    const c = calculateCancellationReversal({ tier: 'FREE', rentalSubtotalVnd: 600000, depositHeldVnd: 1000000 });
    expect(c.cancellationFeeVnd).toBe(0);
    expect(c.depositRefundableVnd).toBe(1000000);
    expect(c.releaseVehicle).toBe(true);
  });
  it('P1-37 cancellation PARTIAL charges percentage and reverses remainder', () => {
    const c = calculateCancellationReversal({ tier: 'PARTIAL', rentalSubtotalVnd: 1000000, depositHeldVnd: 1000000, partialFeePercent: 30 });
    expect(c.cancellationFeeVnd).toBe(300000);
    expect(c.chargeReversalVnd).toBe(700000);
  });
  it('P1-38 cancellation FULL retains subtotal', () => {
    const c = calculateCancellationReversal({ tier: 'FULL', rentalSubtotalVnd: 800000, depositHeldVnd: 500000 });
    expect(c.depositDeductedVnd).toBe(500000);
  });
  it('P1-39 checkout Mode C builds IndependentGuestAccount', () => {
    const acct = buildIndependentGuestAccount({
      sourceReservationId: 'res-1', guestName: 'Anh', guestPhone: '090', propertyId: 'p1', companyId: 'c1',
      transferredServiceIds: ['r-1'], balanceDueVnd: 250000, depositHeldVnd: 1000000,
    });
    expect(acct.status).toBe('OPEN');
    expect(acct.transferredServiceIds).toContain('r-1');
  });

  const openShift: CashierShift = {
    id: 'sh-1', shiftNumber: 'SH-1', companyId: 'c1', propertyId: 'p1', cashierId: 'u1', cashierName: 'Cashier',
    openingCashVnd: 2000000, expectedClosingCashVnd: 2000000, nonCashTotalVnd: 0, status: 'OPEN', entries: [], openedAt: '2026-12-21T06:00:00Z',
  };

  it('P1-40 cashier shift excludes non-cash payments from physical expected cash', () => {
    const r = addEntryToCashierShift(openShift, { idempotencyKey: 'nc1', kind: 'CASH_SALE', amountVnd: 500000, referenceId: 'f1', note: 'card', isCash: false });
    expect(r.shift?.expectedClosingCashVnd).toBe(2000000);
    expect(r.shift?.nonCashTotalVnd).toBe(500000);
  });
  it('P1-41 cashier shift includes physical cash sale in expected cash', () => {
    const r = addEntryToCashierShift(openShift, { idempotencyKey: 'c1', kind: 'CASH_SALE', amountVnd: 400000, referenceId: 'f2', note: 'cash', isCash: true });
    expect(computeShiftExpectedCash(r.shift!)).toBe(2400000);
  });
  it('P1-42 closed cashier shift rejects further mutations', () => {
    const closed = closeCashierShift(openShift, 2000000, 'GM').shift!;
    expect(closed.status).toBe('CLOSED');
    expect(addEntryToCashierShift(closed, { idempotencyKey: 'x1', kind: 'CASH_SALE', amountVnd: 100000, referenceId: 'f3', note: 'late', isCash: true }).ok).toBe(false);
  });
  it('P1-43 cashier shift discrepancy routes to PENDING_APPROVAL', () => {
    const res = closeCashierShift(openShift, 1950000, 'GM');
    expect(res.shift?.discrepancyVnd).toBe(-50000);
    expect(res.shift?.status).toBe('PENDING_APPROVAL');
  });
  it('P1-44 reconciliation scanner detects SHIFT_DISCREPANCY', () => {
    const findings = runReconciliationScan({
      rentals: [], folioCharges: [], settlements: [], depositLedger: [],
      shifts: [{ ...openShift, discrepancyVnd: -50000, status: 'PENDING_APPROVAL' }],
    });
    expect(findings.some((f) => f.code === 'SHIFT_DISCREPANCY')).toBe(true);
  });
  it('P1-45 operation journal entry records idempotency key & status', () => {
    const j = createJournalEntry('idem-op-1', 'DEPOSIT_COLLECTION', 'r1', '1.5M');
    expect(j.status).toBe('COMMITTED');
    expect(j.idempotencyKey).toBe('idem-op-1');
  });
});

describe('Mega Release 01 — Phase 02: Digital Guest Service Hub, QR & Luggage (15 tests)', () => {
  it('P2-01 resolves PRE_ARRIVAL stage', () => {
    expect(resolveGuestStayStage({ reservationStatus: 'CONFIRMED', hoursToCheckIn: 24 })).toBe('PRE_ARRIVAL');
  });
  it('P2-02 resolves EARLY_ARRIVAL stage when luggage dropped', () => {
    expect(resolveGuestStayStage({ reservationStatus: 'CONFIRMED', luggageDropped: true })).toBe('EARLY_ARRIVAL');
  });
  it('P2-03 resolves CHECKED_IN stage', () => {
    expect(resolveGuestStayStage({ reservationStatus: 'CHECKED_IN', hoursToCheckOut: 36 })).toBe('CHECKED_IN');
  });
  it('P2-04 resolves PRE_DEPARTURE stage within 12h of checkout', () => {
    expect(resolveGuestStayStage({ reservationStatus: 'CHECKED_IN', hoursToCheckOut: 6 })).toBe('PRE_DEPARTURE');
  });
  it('P2-05 resolves POST_CHECKOUT stage', () => {
    expect(resolveGuestStayStage({ reservationStatus: 'CHECKED_OUT' })).toBe('POST_CHECKOUT');
  });
  it('P2-06 exposes stage-specific guest actions', () => {
    expect(STAY_STAGE_ACTIONS.POST_CHECKOUT).toContain('DIGITAL_INVOICE');
  });
  it('P2-07 builds PII-safe Room QR path', () => {
    const qr = buildSafeQrEntry({ propertyId: 'prop1', kind: 'ROOM', label: 'Room 101', locationCode: 'RM-101' });
    expect(validateQrPathHasNoPii(qr.publicCatalogPath)).toBe(true);
  });
  it('P2-08 detects PII leak in QR URL', () => {
    expect(validateQrPathHasNoPii('/guest?email=alice@test.com')).toBe(false);
    expect(validateQrPathHasNoPii('/guest?phone=0901234567')).toBe(false);
  });
  it('P2-09 rotates QR token version', () => {
    const qr = buildSafeQrEntry({ propertyId: 'prop1', kind: 'ROOM', label: 'Room 101', locationCode: 'RM-101' });
    const rot = revokeAndRotateQr(qr);
    expect(rot.tokenVersion).toBe(2);
    expect(rot.publicCatalogPath).toContain('v=2');
  });
  it('P2-10 transitions service request NEW -> ACKNOWLEDGED -> IN_PROGRESS -> COMPLETED', () => {
    const sr: ServiceRequestRecord = {
      id: 'sr1', requestNumber: 'SR-1', propertyId: 'p1', companyId: 'c1', guestName: 'Guest',
      department: 'HOUSEKEEPING', serviceType: 'TOWELS', title: 'Extra towels', priority: 'NORMAL',
      status: 'NEW', estimatedMinutes: 15, priceVnd: 0, createdAt: '2026-12-21T08:00:00Z',
    };
    const a = transitionServiceRequest(sr, 'ACKNOWLEDGED', 'HK Staff');
    expect(a.ok).toBe(true);
    const b = transitionServiceRequest(a.updated!, 'IN_PROGRESS', 'HK Staff');
    expect(b.ok).toBe(true);
    const c = transitionServiceRequest(b.updated!, 'COMPLETED');
    expect(c.ok).toBe(true);
  });
  it('P2-11 detects SLA breach accurately', () => {
    const sr: ServiceRequestRecord = {
      id: 'sr2', requestNumber: 'SR-2', propertyId: 'p1', companyId: 'c1', guestName: 'Guest',
      department: 'FNB', serviceType: 'ROOM_SERVICE', title: 'Coffee', priority: 'HIGH',
      status: 'IN_PROGRESS', estimatedMinutes: 20, priceVnd: 50000, createdAt: '2026-12-21T08:00:00Z',
    };
    expect(isServiceRequestSlaBreached(sr, '2026-12-21T08:45:00Z')).toBe(true);
    expect(isServiceRequestSlaBreached(sr, '2026-12-21T08:10:00Z')).toBe(false);
  });
  it('P2-12 calculates FREE, HOURLY, DAILY and CUSTOM luggage fees', () => {
    expect(calculateLuggageFeeVnd({ feeMode: 'FREE', unitRateVnd: 20000, pieces: 2, receivedAt: '2026-12-21T08:00:00Z', collectedAt: '2026-12-21T11:00:00Z' })).toBe(0);
    expect(calculateLuggageFeeVnd({ feeMode: 'HOURLY', unitRateVnd: 20000, pieces: 2, receivedAt: '2026-12-21T08:00:00Z', collectedAt: '2026-12-21T11:00:00Z' })).toBe(120000);
    expect(calculateLuggageFeeVnd({ feeMode: 'DAILY', unitRateVnd: 50000, pieces: 1, receivedAt: '2026-12-21T08:00:00Z', collectedAt: '2026-12-22T12:00:00Z' })).toBe(100000);
    expect(calculateLuggageFeeVnd({ feeMode: 'CUSTOM', unitRateVnd: 0, customFeeVnd: 75000, pieces: 1, receivedAt: '2026-12-21T08:00:00Z', collectedAt: '2026-12-21T10:00:00Z' })).toBe(75000);
  });
  it('P2-13 blocks luggage release with wrong claim code', () => {
    const lug: LuggageRecord = {
      id: 'l1', tagNumber: 'TAG-1', claimCode: 'CLM99', propertyId: 'p1', companyId: 'c1', customerKind: 'CHECKED_OUT_GUEST',
      guestName: 'A', guestPhone: '090', pieces: 1, itemType: 'Bag', description: '', color: 'Black', storageLocation: 'A', shelfOrLocker: 'K1',
      receivedAt: '2026-12-21T08:00:00Z', expectedCollectionAt: '2026-12-21T18:00:00Z', receivedBy: 'Staff', feeMode: 'FREE', unitRateVnd: 0, totalFeeVnd: 0, status: 'STORED', postedToFolio: false,
    };
    expect(collectLuggageWithClaimCode(lug, 'WRONG', 'Staff').ok).toBe(false);
  });
  it('P2-14 blocks double collection of luggage tag', () => {
    const lug: LuggageRecord = {
      id: 'l2', tagNumber: 'TAG-2', claimCode: 'CLM55', propertyId: 'p1', companyId: 'c1', customerKind: 'CHECKED_OUT_GUEST',
      guestName: 'A', guestPhone: '090', pieces: 1, itemType: 'Bag', description: '', color: 'Black', storageLocation: 'A', shelfOrLocker: 'K1',
      receivedAt: '2026-12-21T08:00:00Z', expectedCollectionAt: '2026-12-21T18:00:00Z', receivedBy: 'Staff', feeMode: 'FREE', unitRateVnd: 0, totalFeeVnd: 0, status: 'STORED', postedToFolio: false,
    };
    const first = collectLuggageWithClaimCode(lug, 'CLM55', 'Staff');
    expect(first.ok).toBe(true);
    expect(collectLuggageWithClaimCode(first.updated!, 'CLM55', 'Staff').ok).toBe(false);
  });
  it('P2-15 sorts guest journey chronologically', () => {
    const sorted = buildChronologicalGuestJourney([
      { id: '2', timestamp: '2026-12-21T12:00:00Z', reservationId: 'r1', guestName: 'A', category: 'ORDER', title: 'Later', refId: 'o1' },
      { id: '1', timestamp: '2026-12-21T09:00:00Z', reservationId: 'r1', guestName: 'A', category: 'ARRIVAL', title: 'Earlier', refId: 'a1' },
    ], 'r1');
    expect(sorted[0].id).toBe('1');
  });
});

describe('Mega Release 01 — Phase 03: Equipment Rental & Asset Management (12 tests)', () => {
  const mkAsset = (over: Partial<EquipmentAsset>): EquipmentAsset => ({
    id: 'eq-1', assetCode: 'AST-1', sku: 'SKU-1', companyId: 'c1', propertyId: 'p1', department: 'EQ', category: 'Camp',
    name: 'Tent', brand: 'Coleman', model: 'V1', trackingMode: 'SERIALIZED_ASSET', serialNumber: 'SN-1', barcode: '123', qrRef: '/q',
    purchaseDate: '2026-01-01', purchaseCostVnd: 4000000, replacementValueVnd: 4500000, hourlyRateVnd: 50000, dailyRateVnd: 200000, depositVnd: 500000,
    totalQuantity: 1, availableQuantity: 1, storageLocation: 'Store', ownerName: 'Owned', condition: 'GOOD', maintenancePolicy: '30d',
    maintenanceCostTotalVnd: 200000, revenueTotalVnd: 1200000, active: true, ...over,
  });

  it('P3-01 allows issuing available SERIALIZED_ASSET qty=1', () => {
    expect(checkAssetAvailability([mkAsset({})], 'eq-1', 1).available).toBe(true);
  });
  it('P3-02 blocks issuing qty>1 for SERIALIZED_ASSET', () => {
    expect(checkAssetAvailability([mkAsset({})], 'eq-1', 2).available).toBe(false);
  });
  it('P3-03 blocks issuing DAMAGED asset', () => {
    expect(checkAssetAvailability([mkAsset({ condition: 'DAMAGED' })], 'eq-1', 1).available).toBe(false);
  });
  it('P3-04 validates QUANTITY_BASED_ASSET stock sufficiency', () => {
    const qtyAsset = mkAsset({ id: 'eq-q', trackingMode: 'QUANTITY_BASED_ASSET', totalQuantity: 10, availableQuantity: 4 });
    expect(checkAssetAvailability([qtyAsset], 'eq-q', 3).available).toBe(true);
    expect(checkAssetAvailability([qtyAsset], 'eq-q', 5).available).toBe(false);
  });
  it('P3-05 validates atomic EquipmentPackage successfully when all present', () => {
    const pkg: EquipmentPackage = { id: 'p1', code: 'PK1', propertyId: 'p1', name: 'Camp Kit', dailyRateVnd: 500000, depositVnd: 1000000, components: [{ assetId: 'eq-1', quantity: 1 }], active: true };
    expect(validateAtomicEquipmentPackage([mkAsset({})], pkg).ok).toBe(true);
  });
  it('P3-06 blocks atomic EquipmentPackage when one component missing', () => {
    const pkg: EquipmentPackage = { id: 'p1', code: 'PK1', propertyId: 'p1', name: 'Camp Kit', dailyRateVnd: 500000, depositVnd: 1000000, components: [{ assetId: 'eq-1', quantity: 1 }, { assetId: 'eq-2', quantity: 1 }], active: true };
    expect(validateAtomicEquipmentPackage([mkAsset({}), mkAsset({ id: 'eq-2', availableQuantity: 0 })], pkg).ok).toBe(false);
  });
  it('P3-07 issues equipment rental atomically and decrements available qty', () => {
    const rental: EquipmentRentalRecord = {
      id: 'er-1', rentalNumber: 'EQ-1', companyId: 'c1', propertyId: 'p1', guestName: 'G', guestPhone: '09', pickupAt: '', returnAt: '',
      items: [{ assetId: 'eq-1', quantityIssued: 1, quantityReturned: 0, damagedQuantity: 0, missingQuantity: 0, damageChargeVnd: 0 }],
      rentalSubtotalVnd: 200000, depositRequiredVnd: 500000, depositCollectedVnd: 500000, depositRefundedVnd: 0, damageChargesVnd: 0, status: 'CONFIRMED', createdAt: '',
    };
    const r = issueEquipmentRental([mkAsset({})], rental);
    expect(r.ok).toBe(true);
    expect(r.nextAssets?.[0].availableQuantity).toBe(0);
    expect(r.nextRental?.status).toBe('ISSUED');
  });
  it('P3-08 supports partial return on quantity asset', () => {
    const assets = [mkAsset({ id: 'eq-q', trackingMode: 'QUANTITY_BASED_ASSET', totalQuantity: 5, availableQuantity: 2 })];
    const rental: EquipmentRentalRecord = {
      id: 'er-2', rentalNumber: 'EQ-2', companyId: 'c1', propertyId: 'p1', guestName: 'G', guestPhone: '09', pickupAt: '', returnAt: '',
      items: [{ assetId: 'eq-q', quantityIssued: 3, quantityReturned: 0, damagedQuantity: 0, missingQuantity: 0, damageChargeVnd: 0 }],
      rentalSubtotalVnd: 200000, depositRequiredVnd: 500000, depositCollectedVnd: 500000, depositRefundedVnd: 0, damageChargesVnd: 0, status: 'ISSUED', createdAt: '',
    };
    const r = returnEquipmentItems(assets, rental, [{ assetId: 'eq-q', returnQty: 1 }]);
    expect(r.nextRental?.status).toBe('PARTIAL_RETURN');
    expect(r.nextAssets?.[0].availableQuantity).toBe(3);
  });
  it('P3-09 completes return & flags damaged asset NEEDS_REPAIR', () => {
    const assets = [mkAsset({ availableQuantity: 0 })];
    const rental: EquipmentRentalRecord = {
      id: 'er-3', rentalNumber: 'EQ-3', companyId: 'c1', propertyId: 'p1', guestName: 'G', guestPhone: '09', pickupAt: '', returnAt: '',
      items: [{ assetId: 'eq-1', quantityIssued: 1, quantityReturned: 0, damagedQuantity: 0, missingQuantity: 0, damageChargeVnd: 0 }],
      rentalSubtotalVnd: 200000, depositRequiredVnd: 500000, depositCollectedVnd: 500000, depositRefundedVnd: 0, damageChargesVnd: 0, status: 'ISSUED', createdAt: '',
    };
    const r = returnEquipmentItems(assets, rental, [{ assetId: 'eq-1', returnQty: 0, damagedQty: 1, damageChargeVnd: 350000 }]);
    expect(r.nextRental?.status).toBe('RETURNED');
    expect(r.nextAssets?.[0].condition).toBe('NEEDS_REPAIR');
    expect(r.nextRental?.damageChargesVnd).toBe(350000);
  });
  it('P3-10 rejects returning more than issued quantity', () => {
    const assets = [mkAsset({ availableQuantity: 0 })];
    const rental: EquipmentRentalRecord = {
      id: 'er-4', rentalNumber: 'EQ-4', companyId: 'c1', propertyId: 'p1', guestName: 'G', guestPhone: '09', pickupAt: '', returnAt: '',
      items: [{ assetId: 'eq-1', quantityIssued: 1, quantityReturned: 0, damagedQuantity: 0, missingQuantity: 0, damageChargeVnd: 0 }],
      rentalSubtotalVnd: 200000, depositRequiredVnd: 500000, depositCollectedVnd: 500000, depositRefundedVnd: 0, damageChargesVnd: 0, status: 'ISSUED', createdAt: '',
    };
    expect(() => returnEquipmentItems(assets, rental, [{ assetId: 'eq-1', returnQty: 2 }])).toThrow();
  });
  it('P3-11 records maintenance log and accumulates cost', () => {
    const r = recordAssetMaintenance(mkAsset({}), 'Zipper repair', 150000, 'GOOD');
    expect(r.nextAsset.maintenanceCostTotalVnd).toBe(350000);
    expect(r.log.costVnd).toBe(150000);
  });
  it('P3-12 calculates asset ROI & utilization accurately', () => {
    const p = calculateAssetProfitability(mkAsset({ availableQuantity: 0 }));
    expect(p.netOperatingVnd).toBe(1000000);
    expect(p.roiPercent).toBe(25);
    expect(p.utilizationPercent).toBe(100);
  });
});
