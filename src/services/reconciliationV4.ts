import type { MultiServiceDatabase } from '../types/multiService';
import type { MultiDimensionalReconciliationReport } from '../types/release04';

/**
 * Multi-dimensional reconciliation report grouped by:
 * - Order
 * - Customer
 * - Venue
 * - Business Unit
 */
export function runMultiDimensionalReconciliationV4(ms: MultiServiceDatabase): MultiDimensionalReconciliationReport {
  const orders = ms.release03?.v3Orders ?? [];

  const byOrder: MultiDimensionalReconciliationReport['byOrder'] = [];
  const custMap = new Map<string, { customerName: string; ordersCount: number; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number }>();
  const venueMap = new Map<string, { venueName: string; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number; depositHeldVnd: number }>();
  const unitMap = new Map<string, { businessUnitId: string; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number }>();

  for (const ord of orders) {
    let oEarned = 0;
    let oDeferred = 0;
    let oCash = 0;
    let oRefund = 0;
    let oDeposit = 0;

    for (const so of ord.supplierOrders) {
      const vEntry = venueMap.get(so.venueId) ?? {
        venueName: so.venueName,
        earnedVnd: 0,
        deferredVnd: 0,
        cashVnd: 0,
        refundedVnd: 0,
        depositHeldVnd: 0,
      };

      for (const line of so.lines) {
        const exTax = Math.max(0, line.quote.netTotalVnd - line.quote.taxAmountVnd);
        const earned = line.status === 'FULFILLED' ? exTax : 0;
        const deferred = line.status === 'CONFIRMED' ? exTax : 0;
        const cash = Math.round(line.paidAmountVnd - line.refundedAmountVnd);
        const refund = Math.round(line.refundedAmountVnd);
        const dep = Math.max(0, Math.round(line.securityDepositHeldVnd - line.securityDepositRefundedVnd));

        oEarned += earned;
        oDeferred += deferred;
        oCash += cash;
        oRefund += refund;
        oDeposit += dep;

        vEntry.earnedVnd += earned;
        vEntry.deferredVnd += deferred;
        vEntry.cashVnd += cash;
        vEntry.refundedVnd += refund;
        vEntry.depositHeldVnd += dep;

        const uEntry = unitMap.get(line.businessUnitId) ?? {
          businessUnitId: line.businessUnitId,
          earnedVnd: 0,
          deferredVnd: 0,
          cashVnd: 0,
          refundedVnd: 0,
        };
        uEntry.earnedVnd += earned;
        uEntry.deferredVnd += deferred;
        uEntry.cashVnd += cash;
        uEntry.refundedVnd += refund;
        unitMap.set(line.businessUnitId, uEntry);
      }

      venueMap.set(so.venueId, vEntry);
    }

    byOrder.push({
      key: ord.id,
      orderNumber: ord.orderNumber,
      earnedVnd: oEarned,
      deferredVnd: oDeferred,
      cashVnd: oCash,
      refundedVnd: oRefund,
      depositHeldVnd: oDeposit,
    });

    const cKey = ord.customerPhone || ord.customerName;
    const cEntry = custMap.get(cKey) ?? {
      customerName: ord.customerName,
      ordersCount: 0,
      earnedVnd: 0,
      deferredVnd: 0,
      cashVnd: 0,
      refundedVnd: 0,
    };
    cEntry.ordersCount += 1;
    cEntry.earnedVnd += oEarned;
    cEntry.deferredVnd += oDeferred;
    cEntry.cashVnd += oCash;
    cEntry.refundedVnd += oRefund;
    custMap.set(cKey, cEntry);
  }

  return {
    checkedAt: new Date().toISOString(),
    byOrder,
    byCustomer: Array.from(custMap.entries()).map(([key, v]) => ({ key, ...v })),
    byVenue: Array.from(venueMap.entries()).map(([key, v]) => ({ key, ...v })),
    byUnit: Array.from(unitMap.entries()).map(([key, v]) => ({ key, ...v })),
  };
}
