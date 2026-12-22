import type { MultiServiceDatabase } from '../types/multiService';
import type {
  CanonicalLedgerEntry,
  FinancialAccountCode,
  FinancialReconciliationV3Report,
  V3TransactionLineItem,
  V3TransactionOrder,
} from '../types/release03';
import { createStableId } from '../utils/timezone';

export const ALL_FINANCIAL_ACCOUNTS: FinancialAccountCode[] = [
  'GROSS_BOOKING_VALUE',
  'CONFIRMED_ORDER_VALUE',
  'CASH_COLLECTED',
  'ADVANCE_PAYMENT',
  'REFUNDABLE_DEPOSIT_LIABILITY',
  'EARNED_REVENUE',
  'DEFERRED_REVENUE',
  'ACCOUNTS_RECEIVABLE',
  'REFUNDS_ISSUED',
  'DISCOUNTS_GIVEN',
  'TAX_COLLECTED',
  'PLATFORM_FEE',
  'PARTNER_COMMISSION',
  'STAFF_COMMISSION',
  'NET_REVENUE',
];

function createEmptyBuckets(): Record<FinancialAccountCode, number> {
  return ALL_FINANCIAL_ACCOUNTS.reduce((acc, k) => {
    acc[k] = 0;
    return acc;
  }, {} as Record<FinancialAccountCode, number>);
}

function appendIfUnique(
  ledger: CanonicalLedgerEntry[],
  seen: Set<string>,
  entry: Omit<CanonicalLedgerEntry, 'id' | 'createdAt'>
): void {
  if (seen.has(entry.idempotencyKey)) return;
  seen.add(entry.idempotencyKey);
  ledger.push({
    ...entry,
    id: createStableId('cle'),
    createdAt: new Date().toISOString(),
  });
}

/**
 * Posts immutable ledger entries when a V3 order is created/confirmed.
 * CRITICAL RULES:
 * - Unfulfilled bookings NEVER post EARNED_REVENUE.
 * - Confirmed orders post DEFERRED_REVENUE and ACCOUNTS_RECEIVABLE for unpaid balance.
 * - Refundable security deposits post to REFUNDABLE_DEPOSIT_LIABILITY (never revenue).
 */
export function postOrderCreatedLedger(
  order: V3TransactionOrder,
  existingLedger: CanonicalLedgerEntry[],
  actorName: string,
  platformFeeRatePercent = 8
): CanonicalLedgerEntry[] {
  const created: CanonicalLedgerEntry[] = [];
  const seen = new Set(existingLedger.map((e) => e.idempotencyKey));
  const txnId = `TXN-${order.orderNumber}`;

  for (const so of order.supplierOrders) {
    for (const line of so.lines) {
      appendIfUnique(created, seen, {
        idempotencyKey: `gbv:${order.id}:${line.id}`,
        canonicalTxnId: txnId,
        account: 'GROSS_BOOKING_VALUE',
        direction: 'CREDIT',
        signedAmountVnd: line.quote.grossSubtotalVnd,
        orderId: order.id,
        supplierOrderId: so.id,
        lineId: line.id,
        venueId: so.venueId,
        actorName,
        note: `Gross booking value: ${line.title}`,
      });

      const totalDiscount =
        line.quote.discountVnd + line.quote.voucherDiscountVnd + line.quote.membershipDiscountVnd;
      if (totalDiscount > 0) {
        appendIfUnique(created, seen, {
          idempotencyKey: `disc:${order.id}:${line.id}`,
          canonicalTxnId: txnId,
          account: 'DISCOUNTS_GIVEN',
          direction: 'DEBIT',
          signedAmountVnd: totalDiscount,
          orderId: order.id,
          supplierOrderId: so.id,
          lineId: line.id,
          venueId: so.venueId,
          actorName,
          note: `Discounts applied: ${line.title}`,
        });
      }

      if (line.status === 'CONFIRMED' || line.status === 'FULFILLED') {
        appendIfUnique(created, seen, {
          idempotencyKey: `cov:${order.id}:${line.id}`,
          canonicalTxnId: txnId,
          account: 'CONFIRMED_ORDER_VALUE',
          direction: 'CREDIT',
          signedAmountVnd: line.quote.netTotalVnd,
          orderId: order.id,
          supplierOrderId: so.id,
          lineId: line.id,
          venueId: so.venueId,
          actorName,
          note: `Confirmed order value: ${line.title}`,
        });

        const exTaxNet = Math.max(0, line.quote.netTotalVnd - line.quote.taxAmountVnd);
        if (line.status === 'CONFIRMED') {
          appendIfUnique(created, seen, {
            idempotencyKey: `def:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'DEFERRED_REVENUE',
            direction: 'CREDIT',
            signedAmountVnd: exTaxNet,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Deferred until fulfilled: ${line.title}`,
          });
        }
        if (line.quote.taxAmountVnd > 0) {
          appendIfUnique(created, seen, {
            idempotencyKey: `tax:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'TAX_COLLECTED',
            direction: 'CREDIT',
            signedAmountVnd: line.quote.taxAmountVnd,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `VAT ${line.quote.taxPercent}%: ${line.title}`,
          });
        }

        const receivable = Math.max(0, line.quote.netTotalVnd - line.paidAmountVnd);
        if (receivable > 0) {
          appendIfUnique(created, seen, {
            idempotencyKey: `ar:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'ACCOUNTS_RECEIVABLE',
            direction: 'DEBIT',
            signedAmountVnd: receivable,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Receivable balance: ${line.title}`,
          });
        }

        if (line.paidAmountVnd > 0) {
          appendIfUnique(created, seen, {
            idempotencyKey: `cash:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'CASH_COLLECTED',
            direction: 'DEBIT',
            signedAmountVnd: line.paidAmountVnd,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Cash/advance collected (DEMO): ${line.title}`,
          });
          appendIfUnique(created, seen, {
            idempotencyKey: `adv:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'ADVANCE_PAYMENT',
            direction: 'CREDIT',
            signedAmountVnd: line.paidAmountVnd,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Advance payment: ${line.title}`,
          });
        }

        if (line.securityDepositHeldVnd > 0) {
          appendIfUnique(created, seen, {
            idempotencyKey: `sdep:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'REFUNDABLE_DEPOSIT_LIABILITY',
            direction: 'CREDIT',
            signedAmountVnd: line.securityDepositHeldVnd,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Refundable collateral liability: ${line.title}`,
          });
        }

        const platformFee = Math.round((exTaxNet * platformFeeRatePercent) / 100);
        if (platformFee > 0 && line.status === 'FULFILLED') {
          appendIfUnique(created, seen, {
            idempotencyKey: `pfee:${order.id}:${line.id}`,
            canonicalTxnId: txnId,
            account: 'PLATFORM_FEE',
            direction: 'DEBIT',
            signedAmountVnd: platformFee,
            orderId: order.id,
            supplierOrderId: so.id,
            lineId: line.id,
            venueId: so.venueId,
            actorName,
            note: `Simulated platform fee (${platformFeeRatePercent}%)`,
          });
        }
      }
    }
  }

  return created;
}

/**
 * Transitions a line's revenue recognition from DEFERRED_REVENUE to EARNED_REVENUE
 * strictly when the line reaches FULFILLED status.
 */
export function postLineFulfilledLedger(
  order: V3TransactionOrder,
  venueId: string,
  line: V3TransactionLineItem,
  existingLedger: CanonicalLedgerEntry[],
  actorName: string,
  platformFeeRatePercent = 8
): CanonicalLedgerEntry[] {
  if (line.status !== 'FULFILLED') return [];
  const created: CanonicalLedgerEntry[] = [];
  const seen = new Set(existingLedger.map((e) => e.idempotencyKey));
  const txnId = `TXN-${order.orderNumber}-FUL-${line.id.slice(-4)}`;
  const exTaxNet = Math.max(0, line.quote.netTotalVnd - line.quote.taxAmountVnd);
  const platformFee = Math.round((exTaxNet * platformFeeRatePercent) / 100);

  // Release deferred if previously deferred
  if (existingLedger.some((e) => e.idempotencyKey === `def:${order.id}:${line.id}`)) {
    appendIfUnique(created, seen, {
      idempotencyKey: `defrel:${order.id}:${line.id}`,
      canonicalTxnId: txnId,
      account: 'DEFERRED_REVENUE',
      direction: 'DEBIT',
      signedAmountVnd: -exTaxNet,
      orderId: order.id,
      lineId: line.id,
      venueId,
      actorName,
      note: `Release deferred revenue on fulfillment: ${line.title}`,
    });
  }

  appendIfUnique(created, seen, {
    idempotencyKey: `earn:${order.id}:${line.id}`,
    canonicalTxnId: txnId,
    account: 'EARNED_REVENUE',
    direction: 'CREDIT',
    signedAmountVnd: exTaxNet,
    orderId: order.id,
    lineId: line.id,
    venueId,
    actorName,
    note: `Earned revenue recognized on fulfillment: ${line.title}`,
  });

  if (platformFee > 0) {
    appendIfUnique(created, seen, {
      idempotencyKey: `pfee:${order.id}:${line.id}`,
      canonicalTxnId: txnId,
      account: 'PLATFORM_FEE',
      direction: 'DEBIT',
      signedAmountVnd: platformFee,
      orderId: order.id,
      lineId: line.id,
      venueId,
      actorName,
      note: `Platform fee on fulfillment (${platformFeeRatePercent}%)`,
    });
  }

  appendIfUnique(created, seen, {
    idempotencyKey: `net:${order.id}:${line.id}`,
    canonicalTxnId: txnId,
    account: 'NET_REVENUE',
    direction: 'CREDIT',
    signedAmountVnd: Math.max(0, exTaxNet - platformFee),
    orderId: order.id,
    lineId: line.id,
    venueId,
    actorName,
    note: `Net revenue after platform fee: ${line.title}`,
  });

  return created;
}

/**
 * Posts refund entries to canonical ledger (refunds & security deposit liability release).
 */
export function postRefundLedger(params: {
  orderId: string;
  orderNumber: string;
  venueId: string;
  lineId: string;
  refundId: string;
  refundAmountVnd: number;
  securityDepositRefundVnd: number;
  releaseDeferredAmountVnd?: number;
  actorName: string;
  existingLedger: CanonicalLedgerEntry[];
  reason: string;
}): CanonicalLedgerEntry[] {
  const created: CanonicalLedgerEntry[] = [];
  const seen = new Set(params.existingLedger.map((e) => e.idempotencyKey));
  const txnId = `TXN-${params.orderNumber}-REF-${params.refundId.slice(-4)}`;

  if (params.releaseDeferredAmountVnd && params.releaseDeferredAmountVnd > 0) {
    if (params.existingLedger.some((e) => e.idempotencyKey === `def:${params.orderId}:${params.lineId}`)) {
      appendIfUnique(created, seen, {
        idempotencyKey: `defrel:${params.orderId}:${params.lineId}`,
        canonicalTxnId: txnId,
        account: 'DEFERRED_REVENUE',
        direction: 'DEBIT',
        signedAmountVnd: -Math.round(params.releaseDeferredAmountVnd),
        orderId: params.orderId,
        lineId: params.lineId,
        venueId: params.venueId,
        actorName: params.actorName,
        note: `Release deferred revenue on full refund: ${params.reason}`,
      });
    }
  }

  if (params.refundAmountVnd > 0) {
    appendIfUnique(created, seen, {
      idempotencyKey: `ref:${params.refundId}`,
      canonicalTxnId: txnId,
      account: 'REFUNDS_ISSUED',
      direction: 'DEBIT',
      signedAmountVnd: Math.round(params.refundAmountVnd),
      orderId: params.orderId,
      lineId: params.lineId,
      venueId: params.venueId,
      actorName: params.actorName,
      note: `Refund issued: ${params.reason}`,
    });
    appendIfUnique(created, seen, {
      idempotencyKey: `refcash:${params.refundId}`,
      canonicalTxnId: txnId,
      account: 'CASH_COLLECTED',
      direction: 'CREDIT',
      signedAmountVnd: -Math.round(params.refundAmountVnd),
      orderId: params.orderId,
      lineId: params.lineId,
      venueId: params.venueId,
      actorName: params.actorName,
      note: `Cash outflow from refund: ${params.reason}`,
    });
  }

  if (params.securityDepositRefundVnd > 0) {
    appendIfUnique(created, seen, {
      idempotencyKey: `sdeprel:${params.refundId}`,
      canonicalTxnId: txnId,
      account: 'REFUNDABLE_DEPOSIT_LIABILITY',
      direction: 'DEBIT',
      signedAmountVnd: -Math.round(params.securityDepositRefundVnd),
      orderId: params.orderId,
      lineId: params.lineId,
      venueId: params.venueId,
      actorName: params.actorName,
      note: `Security deposit returned: ${params.reason}`,
    });
  }

  return created;
}

/**
 * Expected-vs-actual financial reconciliation across V3 orders & canonical ledger.
 * Detects:
 * - earned revenue vs fulfilled items variance
 * - deferred revenue vs confirmed-unfulfilled items variance
 * - deposit liability vs held refundable collateral variance
 * - cash collected variance
 * - refunds variance & over-refund violations
 * - unfulfilled items mistakenly booked as earned revenue
 * - duplicate idempotency keys
 */
export function runFinancialReconciliationV3(ms: MultiServiceDatabase): FinancialReconciliationV3Report {
  const buckets = createEmptyBuckets();
  const ledger = ms.release03?.canonicalLedger ?? [];
  const orders = ms.release03?.v3Orders ?? [];

  const seenKeys = new Set<string>();
  const duplicateIdempotencyKeys: string[] = [];

  for (const entry of ledger) {
    if (seenKeys.has(entry.idempotencyKey)) {
      duplicateIdempotencyKeys.push(entry.idempotencyKey);
    }
    seenKeys.add(entry.idempotencyKey);
    buckets[entry.account] = (buckets[entry.account] ?? 0) + Math.round(entry.signedAmountVnd);
  }

  let expectedEarnedRevenueVnd = 0;
  let expectedDeferredRevenueVnd = 0;
  let expectedDepositLiabilityVnd = 0;
  let expectedCashCollectedVnd = 0;
  let expectedRefundsVnd = 0;

  const overRefundViolations: string[] = [];
  const unfulfilledEarnedViolations: string[] = [];
  const lineStatusMap = new Map<string, string>();

  for (const order of orders) {
    for (const so of order.supplierOrders) {
      for (const line of so.lines) {
        lineStatusMap.set(line.id, line.status);
        const exTax = Math.max(0, line.quote.netTotalVnd - line.quote.taxAmountVnd);
        if (line.status === 'FULFILLED') {
          expectedEarnedRevenueVnd += exTax;
        } else if (line.status === 'CONFIRMED') {
          expectedDeferredRevenueVnd += exTax;
        }
        expectedDepositLiabilityVnd += Math.max(0, Math.round(line.securityDepositHeldVnd - line.securityDepositRefundedVnd));
        expectedCashCollectedVnd += Math.round(line.paidAmountVnd - line.refundedAmountVnd);
        expectedRefundsVnd += Math.round(line.refundedAmountVnd);

        if (line.refundedAmountVnd > line.paidAmountVnd) {
          overRefundViolations.push(`${order.orderNumber}/${line.id}`);
        }
      }
    }
  }

  // Verify no EARNED_REVENUE ledger line points to an unfulfilled V3 order line
  for (const entry of ledger) {
    if (entry.account === 'EARNED_REVENUE' && entry.signedAmountVnd > 0 && entry.lineId) {
      const st = lineStatusMap.get(entry.lineId);
      if (st && st !== 'FULFILLED') {
        unfulfilledEarnedViolations.push(`${entry.lineId}:${st}`);
      }
    }
  }

  const earnedVarianceVnd = buckets.EARNED_REVENUE - expectedEarnedRevenueVnd;
  const deferredVarianceVnd = buckets.DEFERRED_REVENUE - expectedDeferredRevenueVnd;
  const depositVarianceVnd = buckets.REFUNDABLE_DEPOSIT_LIABILITY - expectedDepositLiabilityVnd;
  const cashVarianceVnd = buckets.CASH_COLLECTED - expectedCashCollectedVnd;
  const refundVarianceVnd = buckets.REFUNDS_ISSUED - expectedRefundsVnd;

  const balanced =
    duplicateIdempotencyKeys.length === 0 &&
    overRefundViolations.length === 0 &&
    unfulfilledEarnedViolations.length === 0 &&
    earnedVarianceVnd === 0 &&
    deferredVarianceVnd === 0 &&
    depositVarianceVnd === 0 &&
    cashVarianceVnd === 0 &&
    refundVarianceVnd === 0;

  return {
    checkedAt: new Date().toISOString(),
    buckets,
    expectedEarnedRevenueVnd,
    actualEarnedRevenueVnd: buckets.EARNED_REVENUE,
    earnedVarianceVnd,
    expectedDeferredRevenueVnd,
    actualDeferredRevenueVnd: buckets.DEFERRED_REVENUE,
    deferredVarianceVnd,
    expectedDepositLiabilityVnd,
    actualDepositLiabilityVnd: buckets.REFUNDABLE_DEPOSIT_LIABILITY,
    depositVarianceVnd,
    expectedCashCollectedVnd,
    actualCashCollectedVnd: buckets.CASH_COLLECTED,
    cashVarianceVnd,
    expectedRefundsVnd,
    actualRefundsVnd: buckets.REFUNDS_ISSUED,
    refundVarianceVnd,
    duplicateIdempotencyKeys,
    overRefundViolations,
    unfulfilledEarnedViolations,
    balanced,
  };
}
