import type {
  CommissionEntry,
  CommissionRule,
  MarketplaceCategory,
  PartnerSubOrder,
  SettlementBatch,
} from '../types/marketplace';

export function resolveCommissionRate(
  rules: CommissionRule[],
  category: MarketplaceCategory,
  bookingSource: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL',
  partnerOverridePercent?: number,
): number {
  if (bookingSource === 'PARTNER_DIRECT_WEBSITE' || bookingSource === 'GUEST_PORTAL') {
    const srcRule = rules.find((r) => r.active && r.bookingSource === bookingSource);
    return srcRule ? srcRule.ratePercent : 0;
  }
  if (typeof partnerOverridePercent === 'number' && partnerOverridePercent >= 0) {
    return partnerOverridePercent;
  }
  const catRule = rules.find(
    (r) => r.active && r.bookingSource === 'NTRIP_PRO_MARKETPLACE' && r.category === category,
  );
  if (catRule) return catRule.ratePercent;
  const fallback = rules.find((r) => r.active && r.category === 'DEFAULT' && r.bookingSource === 'NTRIP_PRO_MARKETPLACE');
  return fallback ? fallback.ratePercent : 10;
}

/**
 * Generates a commission entry strictly excluding refundable security deposits
 * and preventing duplicate entries for the same sub-order.
 */
export function buildCommissionEntry(
  subOrder: PartnerSubOrder,
  rules: CommissionRule[],
  existingCommissions: CommissionEntry[],
  partnerOverridePercent?: number,
): CommissionEntry | null {
  if (existingCommissions.some((c) => c.subOrderId === subOrder.id)) {
    return null; // Prevent duplicate commission
  }
  const commissionableBaseVnd = Math.max(0, subOrder.subtotalVnd - subOrder.discountVnd);
  const excludedDepositVnd = Math.max(0, subOrder.depositVnd);
  const ratePercent = resolveCommissionRate(rules, subOrder.category, subOrder.bookingSource, partnerOverridePercent);
  const commissionAmountVnd = Math.round((commissionableBaseVnd * ratePercent) / 100);
  const partnerNetVnd = commissionableBaseVnd - commissionAmountVnd;

  return {
    id: `comm-${subOrder.id}`,
    orderId: subOrder.orderId,
    subOrderId: subOrder.id,
    partnerId: subOrder.partnerId,
    partnerName: subOrder.partnerName,
    category: subOrder.category,
    bookingSource: subOrder.bookingSource,
    commissionableBaseVnd,
    excludedDepositVnd,
    ratePercent,
    commissionAmountVnd,
    partnerNetVnd,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };
}

export function reverseCommissionForSubOrder(
  commissions: CommissionEntry[],
  subOrderId: string,
  nowIso = new Date().toISOString(),
): CommissionEntry[] {
  return commissions.map((c) =>
    c.subOrderId === subOrderId && c.status !== 'REVERSED'
      ? {
          ...c,
          status: 'REVERSED',
          commissionAmountVnd: 0,
          partnerNetVnd: 0,
          reversedAt: nowIso,
        }
      : c,
  );
}

/** Creates a settlement batch strictly excluding already-settled or reversed entries. */
export function createSettlementBatch(
  partnerId: string,
  partnerName: string,
  periodStart: string,
  periodEnd: string,
  commissions: CommissionEntry[],
  existingBatches: SettlementBatch[],
): { batch: SettlementBatch | null; error?: string } {
  const alreadySettledIds = new Set(existingBatches.flatMap((b) => b.commissionEntryIds));
  const eligible = commissions.filter(
    (c) =>
      c.partnerId === partnerId &&
      c.status !== 'REVERSED' &&
      c.status !== 'SETTLED' &&
      !c.settlementBatchId &&
      !alreadySettledIds.has(c.id),
  );

  if (eligible.length === 0) {
    return { batch: null, error: 'Không còn khoản hoa hồng nào chờ đối soát cho đối tác này.' };
  }

  const grossAmountVnd = eligible.reduce((s, c) => s + c.commissionableBaseVnd, 0);
  const commissionDeductedVnd = eligible.reduce((s, c) => s + c.commissionAmountVnd, 0);
  const batch: SettlementBatch = {
    id: `stl-mkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    batchNumber: `STL-${new Date().getFullYear()}-${String(existingBatches.length + 1).padStart(3, '0')}`,
    partnerId,
    partnerName,
    periodStart,
    periodEnd,
    commissionEntryIds: eligible.map((c) => c.id),
    grossAmountVnd,
    commissionDeductedVnd,
    adjustmentsVnd: 0,
    netPayoutVnd: grossAmountVnd - commissionDeductedVnd,
    status: 'DRAFT',
    createdAt: new Date().toISOString(),
  };

  return { batch };
}
