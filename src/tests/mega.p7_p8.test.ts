import { describe, expect, it } from 'vitest';
import {
  computeMatchedIntercompanyEliminations,
  computeWeightedGroupKpis,
  getAccessiblePropertyIds,
  resolveApprovalRequest,
  validateCrossPropertyTransfer,
  type PropertyMetricSnapshot,
} from '../services/phase07Service';
import {
  advanceSalesOpportunity,
  answerNaviProQuery,
  computeRfmScore,
  detectDuplicateCustomers,
  earnLoyaltyPointsIdempotent,
  evaluatePromotion,
  mergeCustomerProfiles,
  resolveLoyaltyTier,
  reverseLoyaltyPointsForRefund,
  simulateCampaignSend,
} from '../services/phase08Service';
import { generateV180MegaSeed } from '../data/seeds/v180Seed';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import type { ApprovalRequest, Customer360Profile, IntercompanyTransaction, MarketingCampaign, PromotionRule } from '../types/mega';

describe('Mega Release 01 — Phase 07: Multi-Company, Consolidation & Approvals (20 tests)', () => {
  const snaps: PropertyMetricSnapshot[] = [
    { propertyId: 'p1', companyId: 'c1', propertyName: 'Small Boutique', roomsAvailable: 10, roomsSold: 10, roomRevenueVnd: 10000000, ancillaryRevenueVnd: 2000000, fleetVehicleDaysAvailable: 20, fleetVehicleDaysRented: 10, fleetRevenueVnd: 4000000, operatingExpensesVnd: 5000000 },
    { propertyId: 'p2', companyId: 'c2', propertyName: 'Big Resort', roomsAvailable: 90, roomsSold: 40, roomRevenueVnd: 90000000, ancillaryRevenueVnd: 18000000, fleetVehicleDaysAvailable: 80, fleetVehicleDaysRented: 50, fleetRevenueVnd: 16000000, operatingExpensesVnd: 45000000 },
  ];

  const txns: IntercompanyTransaction[] = [
    { id: 'ic1', commonRef: 'IC-1', sellerCompanyId: 'c2', buyerCompanyId: 'c1', serviceDescription: 'Fleet', amountVnd: 5000000, matchedSeller: true, matchedBuyer: true, status: 'MATCHED', createdAt: '' },
    { id: 'ic2', commonRef: 'IC-2', sellerCompanyId: 'c2', buyerCompanyId: 'c1', serviceDescription: 'Tours', amountVnd: 3000000, matchedSeller: true, matchedBuyer: false, status: 'OPEN', createdAt: '' },
  ];

  it('P7-01 computes weighted occupancy (50% NOT unweighted 72.2%)', () => {
    const kpi = computeWeightedGroupKpis(snaps, []);
    expect(kpi.weightedOccupancyPercent).toBe(50);
  });
  it('P7-02 computes group ADR accurately', () => {
    expect(computeWeightedGroupKpis(snaps, []).adrVnd).toBe(2000000);
  });
  it('P7-03 computes group RevPAR accurately', () => {
    expect(computeWeightedGroupKpis(snaps, []).revParVnd).toBe(1000000);
  });
  it('P7-04 computes group TRevPAR using consolidated revenue', () => {
    expect(computeWeightedGroupKpis(snaps, txns).tRevParVnd).toBe(1350000);
  });
  it('P7-05 computes fleet utilization weighted across properties', () => {
    expect(computeWeightedGroupKpis(snaps, []).fleetUtilizationPercent).toBe(60);
  });
  it('P7-06 computes fleet RevPAV accurately', () => {
    expect(computeWeightedGroupKpis(snaps, []).fleetRevPavVnd).toBe(200000);
  });
  it('P7-07 eliminates ONLY matched intercompany transactions', () => {
    const e = computeMatchedIntercompanyEliminations(txns);
    expect(e.eliminatedVnd).toBe(5000000);
    expect(e.matchedCount).toBe(1);
    expect(e.unmatchedCount).toBe(1);
  });
  it('P7-08 subtracts matched elimination from gross revenue', () => {
    const kpi = computeWeightedGroupKpis(snaps, txns);
    expect(kpi.grossRevenueVnd).toBe(140000000);
    expect(kpi.consolidatedRevenueVnd).toBe(135000000);
  });
  it('P7-09 calculates consolidated NOI correctly', () => {
    expect(computeWeightedGroupKpis(snaps, txns).consolidatedNoiVnd).toBe(85000000);
  });
  it('P7-10 handles zero rooms without NaN', () => {
    expect(computeWeightedGroupKpis([], []).weightedOccupancyPercent).toBe(0);
  });
  it('P7-11 scopes properties to single company', () => {
    const ids = getAccessiblePropertyIds({
      companyId: 'c1',
      companies: [
        { id: 'c1', groupId: 'g1', name: 'A', taxCode: '1', currency: 'VND', propertyIds: ['p1', 'p2'] },
        { id: 'c2', groupId: 'g1', name: 'B', taxCode: '2', currency: 'VND', propertyIds: ['p3'] },
      ],
    });
    expect(ids).toEqual(['p1', 'p2']);
  });
  it('P7-12 scopes properties across group companies', () => {
    const ids = getAccessiblePropertyIds({
      group: { id: 'g1', name: 'G', code: 'G1', companyIds: ['c1'] },
      companies: [
        { id: 'c1', groupId: 'g1', name: 'A', taxCode: '1', currency: 'VND', propertyIds: ['p1'] },
        { id: 'c2', groupId: 'g2', name: 'B', taxCode: '2', currency: 'VND', propertyIds: ['p9'] },
      ],
    });
    expect(ids).toEqual(['p1']);
  });
  it('P7-13 allows CRO cross-property transfer with availability', () => {
    expect(validateCrossPropertyTransfer({ sourcePropertyId: 'p1', targetPropertyId: 'p2', targetAvailableRooms: 3, requiredRooms: 2 }).ok).toBe(true);
  });
  it('P7-14 blocks CRO transfer to same property', () => {
    expect(validateCrossPropertyTransfer({ sourcePropertyId: 'p1', targetPropertyId: 'p1', targetAvailableRooms: 5, requiredRooms: 1 }).ok).toBe(false);
  });
  it('P7-15 blocks CRO transfer when target lacks rooms', () => {
    expect(validateCrossPropertyTransfer({ sourcePropertyId: 'p1', targetPropertyId: 'p2', targetAvailableRooms: 1, requiredRooms: 3 }).ok).toBe(false);
  });
  const baseReq: ApprovalRequest = { id: 'ap1', companyId: 'c1', propertyId: 'p1', kind: 'REFUND', amountVnd: 500000, requestedBy: 'Alice', reason: 'Weather', status: 'PENDING', createdAt: '' };
  it('P7-16 enforces maker-checker rule blocking self-approval', () => {
    expect(resolveApprovalRequest(baseReq, 'APPROVED', 'Alice').ok).toBe(false);
  });
  it('P7-17 approves pending request by different manager', () => {
    const r = resolveApprovalRequest(baseReq, 'APPROVED', 'Director Bob');
    expect(r.ok).toBe(true);
    expect(r.updated?.status).toBe('APPROVED');
  });
  it('P7-18 rejects pending request properly', () => {
    expect(resolveApprovalRequest(baseReq, 'REJECTED', 'Director Bob').updated?.status).toBe('REJECTED');
  });
  it('P7-19 blocks re-deciding already approved request', () => {
    expect(resolveApprovalRequest({ ...baseReq, status: 'APPROVED' }, 'REJECTED', 'Bob').ok).toBe(false);
  });
  it('P7-20 excludes disputed IC transactions from unmatched count', () => {
    const e = computeMatchedIntercompanyEliminations([{ ...txns[1], status: 'DISPUTED' }]);
    expect(e.unmatchedCount).toBe(0);
  });
});

describe('Mega Release 01 — Phase 08: CRM, Loyalty, Promotions, Marketing & Navi AI (16 tests)', () => {
  const mkCus = (over: Partial<Customer360Profile>): Customer360Profile => ({
    id: 'c1', fullName: 'Nguyen A', email: 'a@demo.vn', phone: '0901234567', companyId: 'co1', loyaltyTier: 'MEMBER',
    pointsBalance: 100, totalEligibleSpendVnd: 2000000, visitCount: 2, lastVisitDate: '2026-12-01', preferredServices: ['STAY'],
    segments: ['REPEAT_GUEST'], rfmScore: { r: 4, f: 2, m: 2, total: 8 },
    marketingConsent: { email: true, sms: false, zalo: true, push: true, whatsapp: false }, unsubscribed: false, createdAt: '', ...over,
  });

  it('P8-01 detects duplicate customer by email', () => {
    const dups = detectDuplicateCustomers([mkCus({ id: '1' }), mkCus({ id: '2', phone: '0999999999' })]);
    expect(dups[0].reason).toBe('MATCHING_EMAIL');
  });
  it('P8-02 detects duplicate customer by phone', () => {
    const dups = detectDuplicateCustomers([mkCus({ id: '1' }), mkCus({ id: '2', email: 'other@demo.vn' })]);
    expect(dups[0].reason).toBe('MATCHING_PHONE');
  });
  it('P8-03 merges customer profiles combining spend, points & tier', () => {
    const merged = mergeCustomerProfiles(mkCus({ id: '1', totalEligibleSpendVnd: 6000000, pointsBalance: 600 }), mkCus({ id: '2', totalEligibleSpendVnd: 5000000, pointsBalance: 500 }));
    expect(merged.totalEligibleSpendVnd).toBe(11000000);
    expect(merged.loyaltyTier).toBe('GOLD');
    expect(merged.mergedFromIds).toContain('2');
  });
  it('P8-04 scores RFM VIP_CHAMPION correctly', () => {
    expect(computeRfmScore(5, 12, 30000000).segment).toBe('VIP_CHAMPION');
  });
  it('P8-05 resolves all 5 loyalty tiers', () => {
    expect(resolveLoyaltyTier(1000000)).toBe('MEMBER');
    expect(resolveLoyaltyTier(4000000)).toBe('SILVER');
    expect(resolveLoyaltyTier(12000000)).toBe('GOLD');
    expect(resolveLoyaltyTier(30000000)).toBe('PLATINUM');
    expect(resolveLoyaltyTier(60000000)).toBe('DIAMOND');
  });
  it('P8-06 excludes refundable deposits from loyalty point earning', () => {
    const r = earnLoyaltyPointsIdempotent({ ledger: [], customer: mkCus({}), eligibleAmountVnd: 3000000, depositExcludedVnd: 1500000, sourceRef: 'S1', idempotencyKey: 'ik1' });
    expect(r.ok).toBe(true);
    expect(r.entry?.pointsDelta).toBe(150);
    expect(r.entry?.isDepositExcluded).toBe(true);
  });
  it('P8-07 prevents duplicate loyalty point earning', () => {
    const r1 = earnLoyaltyPointsIdempotent({ ledger: [], customer: mkCus({}), eligibleAmountVnd: 1000000, sourceRef: 'S1', idempotencyKey: 'dup' });
    expect(earnLoyaltyPointsIdempotent({ ledger: [r1.entry!], customer: r1.customer!, eligibleAmountVnd: 1000000, sourceRef: 'S1', idempotencyKey: 'dup' }).ok).toBe(false);
  });
  it('P8-08 reverses loyalty points on refund', () => {
    const rev = reverseLoyaltyPointsForRefund({ ledger: [], customer: mkCus({ pointsBalance: 300 }), pointsToReverse: 100, sourceRef: 'REF-1', idempotencyKey: 'rk1' });
    expect(rev.customer?.pointsBalance).toBe(200);
    expect(rev.entry?.pointsDelta).toBe(-100);
  });

  const promo: PromotionRule = {
    id: 'pr1', code: 'VIP10', name: 'VIP 10%', promoType: 'PERCENT', value: 10, minSpendVnd: 500000, maxDiscountVnd: 200000,
    usageLimit: 10, usedCount: 1, perCustomerLimit: 1, stackable: false, memberOnly: true, eligiblePropertyIds: ['p1'],
    validFrom: '2026-01-01T00:00:00Z', validUntil: '2027-12-31T00:00:00Z', active: true,
  };
  it('P8-09 evaluates eligible member promotion with max cap', () => {
    const e = evaluatePromotion({ promo, orderSubtotalVnd: 3000000, propertyId: 'p1', isMember: true, nowIso: '2026-12-21T00:00:00Z' });
    expect(e.eligible).toBe(true);
    expect(e.discountVnd).toBe(200000);
  });
  it('P8-10 blocks member-only promotion for non-member', () => {
    expect(evaluatePromotion({ promo, orderSubtotalVnd: 1000000, propertyId: 'p1', isMember: false, nowIso: '2026-12-21T00:00:00Z' }).eligible).toBe(false);
  });

  const cmp: MarketingCampaign = {
    id: 'cm1', name: 'Welcome', trigger: 'NEW_RESERVATION', channel: 'EMAIL', segment: 'ALL',
    messageTemplate: 'Hi {{name}}', frequencyCapPerWeek: 2, quietHoursStart: '22:00', quietHoursEnd: '07:00', active: true, sentCount: 0, createdAt: '',
  };
  it('P8-11 blocks marketing send for unsubscribed customer', () => {
    expect(simulateCampaignSend({ campaign: cmp, customer: mkCus({ unsubscribed: true }), sendHourLocal: 12, sendsThisWeek: 0 }).status).toBe('BLOCKED_UNSUBSCRIBED');
  });
  it('P8-12 blocks marketing send when channel consent missing', () => {
    expect(simulateCampaignSend({ campaign: { ...cmp, channel: 'SMS' }, customer: mkCus({}), sendHourLocal: 12, sendsThisWeek: 0 }).status).toBe('BLOCKED_NO_CONSENT');
  });
  it('P8-13 blocks marketing send during quiet hours', () => {
    expect(simulateCampaignSend({ campaign: cmp, customer: mkCus({}), sendHourLocal: 23, sendsThisWeek: 0 }).status).toBe('BLOCKED_QUIET_HOURS');
  });
  it('P8-14 blocks marketing send when weekly cap exceeded', () => {
    expect(simulateCampaignSend({ campaign: cmp, customer: mkCus({}), sendHourLocal: 14, sendsThisWeek: 2 }).status).toBe('BLOCKED_CAP');
  });
  it('P8-15 converts sales opportunity to corporate reservation on WON', () => {
    const opp = advanceSalesOpportunity({ id: 'opp-abc123', corporateAccountId: 'corp-1', corporateName: 'FPT', title: 'Retreat', stage: 'NEGOTIATION', estimatedValueVnd: 100000000, ownerName: 'Trang', updatedAt: '' }, 'WON');
    expect(opp.stage).toBe('WON');
    expect(opp.convertedReservationId).toBeDefined();
  });
  it('P8-16 Navi Pro local copilot answers Vietnamese deposit query deterministically', () => {
    const mega = generateV180MegaSeed(generateDemoDatabase());
    const ans = answerNaviProQuery('Tổng tiền cọc xe đang giữ là bao nhiêu?', mega);
    expect(ans.engineLabel).toBe('RULE_BASED_LOCAL');
    expect(ans.links.length).toBeGreaterThan(0);
  });
});
