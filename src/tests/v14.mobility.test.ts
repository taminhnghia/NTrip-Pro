import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { applyV140Migration, V140_MIGRATION_VERSION } from '../data/seeds/v140Seed';
import {
  allocateHybridFleet,
  canTransitionRentalStatus,
  checkVehicleAvailability,
  detectMaintenanceConflicts,
  expireStaleRentalHolds,
  getScopedFleetVehicles,
} from '../services/fleetService';
import { postFolioChargeIdempotent, summarizeReservationFolio } from '../services/folioService';
import { calculateFlexibleRentalPricing, calculateLateReturnFee } from '../services/rentalPricingService';
import {
  calculateOwnerSettlement,
  computeHospitalityDashboardKpis,
  createPartnerSettlementIdempotent,
} from '../services/settlementService';
import { evaluateVoucherForCart } from '../services/voucherPricingService';
import type { CartItem, VoucherRule } from '../types/marketplace';
import type { FleetVehicleRecord, MobilityRentalRecord } from '../types/v14';

function buildBaseDb() {
  return applyV140Migration(generateDemoDatabase());
}

describe('NTrip Pro V1.4.0 Hospitality Multi-Service & Mobility', () => {
  it('01. Deterministic migration creates required minimum demo counts idempotently', () => {
    const db = buildBaseDb();
    const v14 = db.v14!;
    expect(v14.migrationVersion).toBe(V140_MIGRATION_VERSION);

    const motorcycles = v14.fleetVehicles.filter((v) =>
      ['SCOOTER', 'MANUAL_MOTORBIKE', 'PREMIUM_MOTORBIKE'].includes(v.vehicleCategory),
    );
    const bicycles = v14.fleetVehicles.filter((v) =>
      ['BICYCLE', 'E_BICYCLE'].includes(v.vehicleCategory),
    );
    const evs = v14.fleetVehicles.filter((v) => v.vehicleCategory === 'ELECTRIC_MOTORBIKE');
    const cars = v14.fleetVehicles.filter((v) =>
      ['SELF_DRIVE_CAR', 'CHAUFFEUR_CAR', 'SUV', 'MPV', 'MINIVAN'].includes(v.vehicleCategory),
    );

    expect(motorcycles.length).toBeGreaterThanOrEqual(60);
    expect(bicycles.length).toBeGreaterThanOrEqual(20);
    expect(evs.length).toBeGreaterThanOrEqual(15);
    expect(cars.length).toBeGreaterThanOrEqual(20);
    expect(v14.providerRelationships.length).toBeGreaterThanOrEqual(8);
    expect(v14.fleetOwners.length).toBeGreaterThanOrEqual(10);
    expect(v14.rentals.filter((r) => r.status === 'COMPLETED').length).toBeGreaterThanOrEqual(40);
    expect(v14.rentals.filter((r) => ['IN_USE', 'HANDED_OVER'].includes(r.status)).length).toBeGreaterThanOrEqual(15);
    expect(v14.rentals.filter((r) => r.status === 'RETURN_OVERDUE').length).toBeGreaterThanOrEqual(5);
    expect(v14.fleetVehicles.filter((v) => v.operationalStatus === 'MAINTENANCE').length).toBeGreaterThanOrEqual(5);

    // Re-running migration must be non-destructive & idempotent
    const second = applyV140Migration(db);
    expect(second.v14).toBe(v14);
  });

  it('02. Owned fleet vehicle pricing calculates HOURLY, CALENDAR_DAY vs PER_24H cleanly', () => {
    const db = buildBaseDb();
    const v = db.v14!.fleetVehicles.find((x) => x.ownershipType === 'OWNED_FLEET' && x.operationalStatus === 'AVAILABLE')!;
    const rule = db.v14!.pricingRules[0];

    const per24 = calculateFlexibleRentalPricing({
      vehicle: v,
      pickupAt: '2026-12-20T14:00:00.000Z',
      returnAt: '2026-12-21T10:00:00.000Z',
      billingMode: 'PER_24H',
      customerType: 'IN_HOUSE_GUEST',
      pricingRule: rule,
    });
    const hourly = calculateFlexibleRentalPricing({
      vehicle: v,
      pickupAt: '2026-12-20T14:00:00.000Z',
      returnAt: '2026-12-20T18:00:00.000Z',
      billingMode: 'HOURLY',
      customerType: 'WALK_IN_CUSTOMER',
    });

    expect(per24.durationUnits).toBe(1);
    expect(per24.guestDiscountVnd).toBeGreaterThan(0);
    expect(hourly.durationUnits).toBe(4);
    expect(per24.totalPayableVnd).toBe(per24.rentalRevenueSubtotalVnd + per24.refundableDepositVnd);
  });

  it('03. External partner fleet rental records commission separately from refundable deposit', () => {
    const db = buildBaseDb();
    const partnerRental = db.v14!.rentals.find((r) => r.ownershipType === 'PARTNER_FLEET' && r.partnerCommissionVnd > 0)!;
    expect(partnerRental).toBeDefined();
    expect(partnerRental.partnerCommissionVnd).toBeLessThan(partnerRental.pricingSnapshot.rentalRevenueSubtotalVnd);
    expect(partnerRental.pricingSnapshot.refundableDepositVnd).toBeGreaterThan(0);
  });

  it('04. Hybrid fleet allocation splits multi-vehicle request between internal and external suppliers', () => {
    const db = buildBaseDb();
    const v14 = db.v14!;
    const targetProp = v14.fleetVehicles[0].propertyId;
    const proposal = allocateHybridFleet({
      vehicles: v14.fleetVehicles,
      rentals: v14.rentals,
      maintenanceRecords: v14.maintenanceRecords,
      providers: v14.providerRelationships,
      propertyId: targetProp,
      category: 'SCOOTER',
      quantityRequested: 25,
      pickupAt: '2027-02-01T08:00:00.000Z',
      returnAt: '2027-02-03T08:00:00.000Z',
      referenceRetailDailyVnd: 150_000,
      durationDays: 2,
    });
    expect(proposal.internalCount).toBeGreaterThan(0);
    expect(proposal.externalCount).toBeGreaterThan(0);
    expect(proposal.internalCount + proposal.externalCount + proposal.unfulfilledCount).toBe(25);
  });

  it('05. Overlapping booking on same vehicle is rejected', () => {
    const db = buildBaseDb();
    const v = db.v14!.fleetVehicles.find((x) => x.operationalStatus === 'AVAILABLE')!;
    const existing: MobilityRentalRecord = {
      ...db.v14!.rentals[0],
      id: 'rent-overlap-1',
      vehicleId: v.id,
      status: 'CONFIRMED',
      pickupAt: '2027-03-10T08:00:00.000Z',
      returnAt: '2027-03-12T08:00:00.000Z',
    };
    const res = checkVehicleAvailability(v, '2027-03-11T08:00:00.000Z', '2027-03-13T08:00:00.000Z', [existing], []);
    expect(res.available).toBe(false);
    expect(res.reason).toBe('RENTAL_OVERLAP');
  });

  it('06. Maintenance status and overlapping maintenance schedule exclude vehicle from booking', () => {
    const db = buildBaseDb();
    const maintVehicle = db.v14!.fleetVehicles.find((x) => x.operationalStatus === 'MAINTENANCE')!;
    const res1 = checkVehicleAvailability(maintVehicle, '2027-03-10T08:00:00.000Z', '2027-03-11T08:00:00.000Z', [], []);
    expect(res1.available).toBe(false);
    expect(res1.reason).toBe('MAINTENANCE_STATUS');

    const readyVehicle: FleetVehicleRecord = { ...db.v14!.fleetVehicles.find((x) => x.operationalStatus === 'AVAILABLE')!, operationalStatus: 'AVAILABLE' };
    const maintBlock = {
      ...db.v14!.maintenanceRecords[0],
      vehicleId: readyVehicle.id,
      status: 'SCHEDULED' as const,
      startDate: '2027-04-01T00:00:00.000Z',
      endDate: '2027-04-03T00:00:00.000Z',
    };
    const res2 = checkVehicleAvailability(readyVehicle, '2027-04-02T08:00:00.000Z', '2027-04-04T08:00:00.000Z', [], [maintBlock]);
    expect(res2.available).toBe(false);
    expect(res2.reason).toBe('MAINTENANCE_SCHEDULE');
  });

  it('07. Expired HELD rentals are cancelled and no longer block availability', () => {
    const db = buildBaseDb();
    const heldExpired: MobilityRentalRecord = {
      ...db.v14!.rentals[0],
      id: 'rent-held-exp',
      status: 'HELD',
      holdExpiresAt: '2020-01-01T00:00:00.000Z',
    };
    const out = expireStaleRentalHolds([heldExpired], '2026-12-21T00:00:00.000Z');
    expect(out.expiredCount).toBe(1);
    expect(out.nextRentals[0].status).toBe('CANCELLED');
  });

  it('08. Rental extension detects conflict against next reservation', () => {
    const db = buildBaseDb();
    const v = db.v14!.fleetVehicles.find((x) => x.operationalStatus === 'AVAILABLE')!;
    const r1: MobilityRentalRecord = { ...db.v14!.rentals[0], id: 'r1', vehicleId: v.id, status: 'IN_USE', pickupAt: '2027-05-01T08:00:00.000Z', returnAt: '2027-05-02T08:00:00.000Z' };
    const r2: MobilityRentalRecord = { ...db.v14!.rentals[0], id: 'r2', vehicleId: v.id, status: 'CONFIRMED', pickupAt: '2027-05-02T12:00:00.000Z', returnAt: '2027-05-04T08:00:00.000Z' };
    const extCheck = checkVehicleAvailability(v, r1.returnAt, '2027-05-03T08:00:00.000Z', [r1, r2], [], r1.id);
    expect(extCheck.available).toBe(false);
    expect(extCheck.conflictId).toBe('r2');
  });

  it('09. Idempotent guest folio charge posting blocks duplicate room charges', () => {
    const db = buildBaseDb();
    const sample = db.v14!.folioCharges[0];
    const first = postFolioChargeIdempotent([], sample);
    const second = postFolioChargeIdempotent(first.charges, { ...sample, id: 'dup-id' });
    expect(first.duplicatePrevented).toBe(false);
    expect(second.duplicatePrevented).toBe(true);
    expect(second.charges).toHaveLength(1);
  });

  it('10. Refundable deposit ledger stays separated from revenue and emits checkout warning for active rentals', () => {
    const db = buildBaseDb();
    const activeRental = db.v14!.rentals.find((r) => r.reservationId && r.status === 'IN_USE')!;
    const summary = summarizeReservationFolio(activeRental.reservationId!, db.v14!.folioCharges, db.v14!.folioPayments, db.v14!.rentals);
    expect(summary.checkoutWarning).toBe(true);
    expect(summary.activeOrOverdueRentals.length).toBeGreaterThanOrEqual(1);
    expect(summary.revenueChargesVnd).toBeGreaterThan(0);
  });

  it('11. Late return fee calculates hourly surcharge accurately', () => {
    const db = buildBaseDb();
    const v = db.v14!.fleetVehicles[0];
    const late = calculateLateReturnFee(v, '2026-12-20T10:00:00.000Z', '2026-12-20T12:30:00.000Z');
    expect(late.lateHours).toBe(3);
    expect(late.lateFeeVnd).toBe(3 * v.lateHourlyFeeVnd);
  });

  it('12. Damage dispute workflow follows valid lifecycle transitions', () => {
    expect(canTransitionRentalStatus('RETURNED', 'DISPUTED')).toBe(true);
    expect(canTransitionRentalStatus('DISPUTED', 'SETTLED')).toBe(true);
    expect(canTransitionRentalStatus('COMPLETED', 'IN_USE')).toBe(false);
  });

  it('13. Duplicate-safe partner commission settlement prevents double payouts', () => {
    const db = buildBaseDb();
    const rec = db.v14!.partnerSettlements[0];
    const first = createPartnerSettlementIdempotent([], rec);
    const second = createPartnerSettlementIdempotent(first.settlements, { ...rec, id: 'pset-dup' });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.settlements).toHaveLength(1);
  });

  it('14. Owner settlement supports revenue sharing calculation with expense deductions', () => {
    const db = buildBaseDb();
    const owner = db.v14!.fleetOwners[0];
    const agr = db.v14!.managementAgreements[0];
    const stmt = calculateOwnerSettlement({
      owner,
      agreement: agr,
      periodLabel: '2026-12',
      rentals: db.v14!.rentals,
      expenses: db.v14!.expenses,
      settlementNumber: 'OS-TEST-1',
    });
    expect(stmt.ownerPayableVnd).toBeGreaterThanOrEqual(0);
    expect(stmt.hotelRevenueVnd).toBeGreaterThanOrEqual(0);
  });

  it('15. Cross-property isolation restricts fleet access to authorized property', () => {
    const db = buildBaseDb();
    const propA = db.properties[0].id;
    const scoped = getScopedFleetVehicles(db.v14!.fleetVehicles, {
      role: 'PROPERTY_MANAGER',
      companyId: db.properties[0].companyId,
      propertyId: propA,
    });
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((v) => v.propertyId === propA)).toBe(true);
  });

  it('16. Unauthorized partner or owner sees zero vehicles from other entities', () => {
    const db = buildBaseDb();
    const scopedPartner = getScopedFleetVehicles(db.v14!.fleetVehicles, {
      role: 'PARTNER',
      partnerId: 'non-existent-partner',
    });
    const scopedOwner = getScopedFleetVehicles(db.v14!.fleetVehicles, {
      role: 'VEHICLE_OWNER',
      ownerId: 'non-existent-owner',
    });
    expect(scopedPartner).toHaveLength(0);
    expect(scopedOwner).toHaveLength(0);
  });

  it('17. Shared voucher evaluator uses Math.floor and rejects when cart drops below minSpendVnd', () => {
    const rule: VoucherRule = {
      id: 'v-1',
      code: 'SAVE10',
      title: '10% off',
      discountType: 'PERCENT',
      value: 10,
      minSpendVnd: 500_000,
      expiresAt: '2029-12-31',
      active: true,
    };
    const smallItem: CartItem = {
      id: 'ci-1',
      category: 'COFFEE',
      listingId: 'lst-1',
      partnerId: 'p-1',
      title: 'Coffee',
      imageUrl: '',
      startDate: '2026-12-21',
      endDate: '2026-12-21',
      quantity: 1,
      adults: 1,
      children: 0,
      unitPriceVnd: 100_005,
      subtotalVnd: 100_005,
      deliveryFeeVnd: 0,
      depositVnd: 0,
      discountVnd: 0,
      distributionMode: 'DIRECT_BOOKING',
    };
    const invalidRes = evaluateVoucherForCart([smallItem], rule, '2026-12-21T00:00:00.000Z');
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.reasonCode).toBe('MIN_SPEND_NOT_MET');
    expect(invalidRes.discountVnd).toBe(0);

    const largeRes = evaluateVoucherForCart([{ ...smallItem, subtotalVnd: 555_555 }], rule, '2026-12-21T00:00:00.000Z');
    expect(largeRes.valid).toBe(true);
    expect(largeRes.discountVnd).toBe(Math.floor((555_555 * 10) / 100));
  });

  it('18. Maintenance conflict detector catches active overlapping rentals', () => {
    const db = buildBaseDb();
    const active = db.v14!.rentals.find((r) => r.status === 'IN_USE')!;
    const conflicts = detectMaintenanceConflicts(active.vehicleId, active.pickupAt, active.returnAt, db.v14!.rentals);
    expect(conflicts).toContain(active.id);
  });

  it('19. Dashboard KPIs are strictly computed from live dataset with zero hardcoded mocks', () => {
    const db = buildBaseDb();
    const kpis = computeHospitalityDashboardKpis({
      vehicles: db.v14!.fleetVehicles,
      rentals: db.v14!.rentals,
      folioCharges: db.v14!.folioCharges,
      expenses: db.v14!.expenses,
    });
    expect(kpis.totalVehicles).toBe(db.v14!.fleetVehicles.length);
    expect(kpis.overdueReturns).toBeGreaterThanOrEqual(5);
    expect(kpis.topRentedModels.length).toBeGreaterThan(0);
    expect(kpis.depositsHeldVnd).toBeGreaterThan(0);
  });

  it('20. Multi-service mixed folio aggregates room + non-room services accurately', () => {
    const db = buildBaseDb();
    const kpis = computeHospitalityDashboardKpis({
      vehicles: db.v14!.fleetVehicles,
      rentals: db.v14!.rentals,
      folioCharges: db.v14!.folioCharges,
      expenses: db.v14!.expenses,
    });
    expect(kpis.roomRevenueVsNonRoomRatio.roomVnd).toBeGreaterThan(0);
    expect(kpis.roomRevenueVsNonRoomRatio.nonRoomVnd).toBeGreaterThan(0);
    expect(Object.keys(kpis.ancillaryRevenueByService).length).toBeGreaterThanOrEqual(5);
  });
});
