import type { FinancialAllocation } from '../types/v12';

/**
 * Deterministically allocates an integer VND voucher discount across multiple groups
 * ensuring the sum of allocated discounts NEVER exceeds totalVoucherDiscountVnd.
 */
export function allocateVoucherDiscount(
  subtotalsVnd: number[],
  totalVoucherDiscountVnd: number,
): number[] {
  const safeTotal = Math.max(0, Math.floor(totalVoucherDiscountVnd));
  const grandTotal = subtotalsVnd.reduce((s, v) => s + Math.max(0, Math.floor(v)), 0);
  if (safeTotal === 0 || grandTotal === 0 || subtotalsVnd.length === 0) {
    return subtotalsVnd.map(() => 0);
  }
  const capped = Math.min(safeTotal, grandTotal);
  const raw = subtotalsVnd.map((sub) => (Math.max(0, Math.floor(sub)) * capped) / grandTotal);
  const floored = raw.map((x) => Math.floor(x));
  let remainder = capped - floored.reduce((s, v) => s + v, 0);

  // Assign residual VND deterministically to largest fractional parts (tie-break by index)
  const order = raw
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : a.idx - b.idx));

  for (let i = 0; i < order.length && remainder > 0; i++) {
    const idx = order[i].idx;
    if (floored[idx] < subtotalsVnd[idx]) {
      floored[idx] += 1;
      remainder -= 1;
    }
  }
  return floored;
}

export interface MultiPartySplitInput {
  fulfillmentGroupId: string;
  grossSubtotalVnd: number;
  voucherDiscountVnd?: number;
  refundableDepositVnd?: number;
  supplierPayableRatePercent?: number; // e.g. 80
  platformRatePercent: number; // e.g. 5
  accommodationRatePercent?: number; // e.g. 10
  staffRatePercent?: number; // e.g. 3
  creatorRatePercent?: number; // e.g. 2
}

/**
 * Computes an immutable integer-VND multi-party financial allocation.
 * Strictly reconciles:
 *   commissionableBaseVnd === supplierPayable + platform + accommodation + staff + creator + roundingResidual
 * Refundable deposits are ALWAYS excluded from commissionable revenue.
 */
export function calculateMultiPartyAllocation(input: MultiPartySplitInput): FinancialAllocation {
  const gross = Math.max(0, Math.floor(input.grossSubtotalVnd));
  const discount = Math.min(gross, Math.max(0, Math.floor(input.voucherDiscountVnd ?? 0)));
  const deposit = Math.max(0, Math.floor(input.refundableDepositVnd ?? 0));
  const base = Math.max(0, gross - discount);

  const pRate = Math.max(0, input.platformRatePercent);
  const aRate = Math.max(0, input.accommodationRatePercent ?? 0);
  const sRate = Math.max(0, input.staffRatePercent ?? 0);
  const cRate = Math.max(0, input.creatorRatePercent ?? 0);

  const totalCommissionRate = Math.min(100, pRate + aRate + sRate + cRate);
  const platformCommissionVnd = Math.floor((base * pRate) / 100);
  const accommodationCommissionVnd = Math.floor((base * aRate) / 100);
  const staffCommissionVnd = Math.floor((base * sRate) / 100);
  const creatorCommissionVnd = Math.floor((base * cRate) / 100);

  const supplierPayableVnd = Math.floor((base * (100 - totalCommissionRate)) / 100);
  const allocatedSum =
    supplierPayableVnd +
    platformCommissionVnd +
    accommodationCommissionVnd +
    staffCommissionVnd +
    creatorCommissionVnd;
  const roundingResidualVnd = base - allocatedSum;

  return {
    id: `fa-${input.fulfillmentGroupId}`,
    fulfillmentGroupId: input.fulfillmentGroupId,
    grossPaidVnd: base + deposit,
    voucherDiscountVnd: discount,
    refundableDepositVnd: deposit,
    commissionableBaseVnd: base,
    supplierPayableVnd: supplierPayableVnd + roundingResidualVnd, // Deterministic residual goes to supplier
    platformCommissionVnd,
    accommodationCommissionVnd,
    staffCommissionVnd,
    creatorCommissionVnd,
    refundedVnd: 0,
    roundingResidualVnd,
    settlementStatus: 'PENDING',
    snapshotAt: new Date().toISOString(),
    immutable: true,
  };
}

/**
 * Recalculates proportional commission impact on a partial or full refund.
 */
export function recalculateAllocationOnRefund(
  alloc: FinancialAllocation,
  refundAmountVnd: number,
): FinancialAllocation {
  const safeRefund = Math.min(alloc.commissionableBaseVnd, Math.max(0, Math.floor(refundAmountVnd)));
  if (alloc.commissionableBaseVnd === 0) return alloc;
  const keepRatio = (alloc.commissionableBaseVnd - safeRefund) / alloc.commissionableBaseVnd;

  const isFull = safeRefund >= alloc.commissionableBaseVnd;
  const platformCommissionVnd = isFull ? 0 : Math.floor(alloc.platformCommissionVnd * keepRatio);
  const accommodationCommissionVnd = isFull ? 0 : Math.floor(alloc.accommodationCommissionVnd * keepRatio);
  const staffCommissionVnd = isFull ? 0 : Math.floor(alloc.staffCommissionVnd * keepRatio);
  const creatorCommissionVnd = isFull ? 0 : Math.floor(alloc.creatorCommissionVnd * keepRatio);
  const remainingBase = Math.max(0, alloc.commissionableBaseVnd - safeRefund);
  const supplierPayableVnd = Math.max(
    0,
    remainingBase - platformCommissionVnd - accommodationCommissionVnd - staffCommissionVnd - creatorCommissionVnd,
  );

  return {
    ...alloc,
    refundedVnd: safeRefund,
    platformCommissionVnd,
    accommodationCommissionVnd,
    staffCommissionVnd,
    creatorCommissionVnd,
    supplierPayableVnd,
    settlementStatus: isFull ? 'REVERSED' : alloc.settlementStatus,
  };
}
