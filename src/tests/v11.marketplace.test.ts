import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import {
  buildCommissionEntry,
  createSettlementBatch,
  resolveCommissionRate,
  reverseCommissionForSubOrder,
} from '../services/commissionService';
import {
  acceptDistributionRequest,
  createDistributionRequest,
  expireOverdueDistributions,
  rejectAndRetryDistribution,
} from '../services/distributionService';
import {
  calculateVehicleRentalPricing,
  checkTourSeatAvailability,
  getAvailableVehicles,
  validatePackageComponents,
} from '../services/marketplaceInventoryService';
import {
  evaluatePartnerEligibility,
  SCORING_WEIGHTS,
  scorePartners,
} from '../services/partnerEligibilityService';
import { vi } from '../locales/vi/common';
import { en } from '../locales/en/common';
import { zh } from '../locales/zh/common';
import { ja } from '../locales/ja/common';
import type { PartnerSubOrder } from '../types/marketplace';

describe('NTrip Pro v1.1.0 Marketplace & Distribution Engine', () => {
  const pmsDb = generateDemoDatabase();
  const mkt = generateMarketplaceSeed(pmsDb);

  it('seeds independent marketplace dataset linked to existing PMS properties', () => {
    expect(mkt.destinations.length).toBe(30);
    expect(mkt.listings.filter((l) => l.category === 'STAY').length).toBe(100);
    expect(mkt.tours.length).toBe(60);
    expect(mkt.vehicles.filter((v) => v.category === 'MOTORBIKE').length).toBe(100);
    expect(mkt.vehicles.filter((v) => v.category === 'CAR').length).toBe(50);
    expect(mkt.transfers.length).toBe(30);
    expect(mkt.tickets.length).toBe(50);
    expect(mkt.experiences.length).toBe(30);
    expect(mkt.packages.length).toBe(25);
    expect(mkt.customers.length).toBe(300);
    expect(mkt.orders.length).toBe(500);
    expect(mkt.distributionRequests.length).toBe(100);
    expect(mkt.quotations.length).toBe(50);
    expect(mkt.settlements.length).toBe(30);
    expect(mkt.ntripExternalEnabled).toBe(false);
    // PMS-linked stays preserve live propertyId references
    const linked = mkt.listings.filter((l) => Boolean(l.propertyId));
    expect(linked.length).toBeGreaterThanOrEqual(pmsDb.properties.length);
  });

  it('keeps scoring weights deterministic and summing strictly to 100%', () => {
    const sum = Object.values(SCORING_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });

  it('excludes unapproved or disabled partners during eligibility checks', () => {
    const pendingPartner = mkt.partners.find((p) => p.approvalStatus === 'PENDING_REVIEW');
    expect(pendingPartner).toBeDefined();
    const res = evaluatePartnerEligibility(pendingPartner!, {
      category: pendingPartner!.categories[0],
      destinationId: pendingPartner!.destinationId,
      quantity: 1,
    });
    expect(res.eligible).toBe(false);
    expect(res.reasons.length).toBeGreaterThan(0);
  });

  it('never fabricates ratings for newly registered partners', () => {
    const newPartner = mkt.partners.find((p) => p.rating === null);
    expect(newPartner).toBeDefined();
    expect(newPartner!.reviewCount).toBe(0);
    const ranked = scorePartners([newPartner!], {
      category: newPartner!.categories[0],
      destinationId: newPartner!.destinationId,
      quantity: 1,
    });
    expect(ranked[0].totalScore).toBeGreaterThan(0);
  });

  it('downgrades AUTO_ASSIGNMENT to SMART_MATCHING without explicit customer consent', () => {
    const req = createDistributionRequest({
      id: 'test-dist-1',
      requestNumber: 'DR-T01',
      customerId: 'cust-1',
      customerName: 'Test Guest',
      category: 'MOTORBIKE',
      destinationId: mkt.partners.find((p) => p.categories.includes('MOTORBIKE'))!.destinationId,
      title: 'Test motorbike request',
      startDate: '2026-12-25',
      endDate: '2026-12-27',
      quantity: 1,
      requestedMode: 'AUTO_ASSIGNMENT',
      autoAssignConsent: false,
      partners: mkt.partners,
    });
    expect(req.distributionMode).toBe('SMART_MATCHING');
  });

  it('retries next eligible candidate on rejection and prevents exclusive double-assignment', () => {
    const motoPartner = mkt.partners.find((p) => p.categories.includes('MOTORBIKE') && p.approvalStatus === 'APPROVED')!;
    const req = createDistributionRequest({
      id: 'test-dist-2',
      requestNumber: 'DR-T02',
      customerId: 'cust-1',
      customerName: 'Test Guest',
      category: 'MOTORBIKE',
      destinationId: motoPartner.destinationId,
      title: 'Exclusive motorbike',
      startDate: '2026-12-25',
      endDate: '2026-12-27',
      quantity: 1,
      requestedMode: 'AUTO_ASSIGNMENT',
      autoAssignConsent: true,
      partners: mkt.partners,
    });
    const accepted = acceptDistributionRequest(req, motoPartner.id, motoPartner.name);
    expect(accepted.ok).toBe(true);
    const conflict = acceptDistributionRequest(accepted.updated, 'other-partner-id', 'Other Partner');
    expect(conflict.ok).toBe(false);

    const retried = rejectAndRetryDistribution(req, 'Hết xe', 'Partner', true);
    expect(['REASSIGNED', 'REJECTED']).toContain(retried.status);
    expect(retried.auditTrail.length).toBeGreaterThan(req.auditTrail.length);
  });

  it('expires overdue WAITING_PARTNER requests accurately', () => {
    const overdue = {
      ...mkt.distributionRequests[0],
      status: 'WAITING_PARTNER' as const,
      currentDeadlineAt: new Date(Date.now() - 60000).toISOString(),
    };
    const res = expireOverdueDistributions([overdue]);
    expect(res.expiredCount).toBe(1);
    expect(res.updated[0].status).toBe('EXPIRED');
  });

  it('enforces 0% default commission for direct partner websites and excludes refundable deposits', () => {
    const directRate = resolveCommissionRate(mkt.commissionRules, 'STAY', 'PARTNER_DIRECT_WEBSITE');
    const guestRate = resolveCommissionRate(mkt.commissionRules, 'COFFEE', 'GUEST_PORTAL');
    const mktRate = resolveCommissionRate(mkt.commissionRules, 'MOTORBIKE', 'NTRIP_PRO_MARKETPLACE');
    expect(directRate).toBe(0);
    expect(guestRate).toBe(0);
    expect(mktRate).toBe(10);

    const sub: PartnerSubOrder = {
      id: 'sub-test-comm',
      subOrderNumber: 'SUB-TEST',
      orderId: 'ord-test',
      partnerId: 'ptr-moto-1',
      partnerName: 'RideEasy',
      category: 'MOTORBIKE',
      items: [],
      subtotalVnd: 300000,
      discountVnd: 0,
      depositVnd: 500000, // Refundable deposit MUST be excluded from commission
      totalVnd: 800000,
      commissionRatePercent: 10,
      commissionAmountVnd: 30000,
      netPartnerPayoutVnd: 270000,
      fulfillmentStatus: 'CONFIRMED',
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const entry = buildCommissionEntry(sub, mkt.commissionRules, []);
    expect(entry).not.toBeNull();
    expect(entry!.commissionableBaseVnd).toBe(300000);
    expect(entry!.excludedDepositVnd).toBe(500000);
    expect(entry!.commissionAmountVnd).toBe(30000);

    // Duplicate prevention
    expect(buildCommissionEntry(sub, mkt.commissionRules, [entry!])).toBeNull();

    // Cancellation reversal
    const reversed = reverseCommissionForSubOrder([entry!], sub.id);
    expect(reversed[0].status).toBe('REVERSED');
    expect(reversed[0].commissionAmountVnd).toBe(0);

    // Duplicate settlement prevention
    const batch1 = createSettlementBatch('ptr-moto-1', 'RideEasy', '2026-12-01', '2026-12-31', [entry!], []);
    expect(batch1.batch).not.toBeNull();
    const batch2 = createSettlementBatch('ptr-moto-1', 'RideEasy', '2026-12-01', '2026-12-31', [entry!], [batch1.batch!]);
    expect(batch2.batch).toBeNull();
  });

  it('validates tour capacity, vehicle duration pricing, conflicts, and mandatory package items', () => {
    const dep = mkt.tours[0].departures[0];
    expect(checkTourSeatAvailability(dep, dep.capacity + 5).available).toBe(false);

    const moto = mkt.vehicles.find((v) => v.category === 'MOTORBIKE' && v.status === 'AVAILABLE')!;
    const pricing = calculateVehicleRentalPricing(moto, '2026-12-20T09:00:00', '2026-12-23T09:00:00', 'PER_24H', true, 1);
    expect(pricing.durationUnits).toBe(3);
    expect(pricing.discountVnd).toBeGreaterThan(0);
    expect(pricing.depositVnd).toBe(moto.depositVnd);

    const freeWithConflict = getAvailableVehicles(
      [moto],
      [{
        id: 'vr-1', orderId: 'o1', subOrderId: 's1', vehicleId: moto.id, partnerId: moto.partnerId,
        pickupAt: '2026-12-20T09:00:00', returnAt: '2026-12-22T09:00:00',
        billingMode: 'CALENDAR_DAY', deliveryRequested: false,
        rentalSubtotalVnd: 300000, deliveryFeeVnd: 0, discountVnd: 0, depositVnd: 500000,
        status: 'RESERVED',
      }],
      moto.partnerId,
      'MOTORBIKE',
      '2026-12-21T09:00:00',
      '2026-12-24T09:00:00',
    );
    expect(freeWithConflict.length).toBe(0);

    const pkg = mkt.packages[0];
    const invalidPkg = validatePackageComponents(pkg, ['only-non-mandatory']);
    expect(invalidPkg.valid).toBe(false);
    expect(invalidPkg.missingMandatory.length).toBeGreaterThan(0);
  });

  it('maintains exact i18n key parity across vi, en, zh, and ja', () => {
    const viKeys = Object.keys(vi).sort();
    expect(Object.keys(en).sort()).toEqual(viKeys);
    expect(Object.keys(zh).sort()).toEqual(viKeys);
    expect(Object.keys(ja).sort()).toEqual(viKeys);
  });
});
