import type { CustomerOrder } from '../types/marketplace';
import type { LoyaltyAccount, ServiceUnit, SharedExpenseAllocation } from '../types/v13';

/**
 * Deterministic shared expense allocator reconciling exact integer VND totals.
 */
export function allocateSharedExpense(params: {
  id: string;
  expenseTitle: string;
  totalAmountVnd: number;
  method: SharedExpenseAllocation['method'];
  targets: { serviceUnitId: string; weight: number }[];
  periodLabel: string;
}): SharedExpenseAllocation {
  const safeTotal = Math.max(0, Math.floor(params.totalAmountVnd));
  const weights = params.targets.map((t) =>
    params.method === 'EQUAL' ? 1 : Math.max(0, t.weight),
  );
  const weightSum = weights.reduce((s, w) => s + w, 0);
  if (weightSum === 0 || params.targets.length === 0) {
    return {
      id: params.id,
      expenseTitle: params.expenseTitle,
      totalAmountVnd: safeTotal,
      method: params.method,
      allocations: [],
      periodLabel: params.periodLabel,
      createdAt: new Date().toISOString(),
    };
  }

  const raw = weights.map((w) => (safeTotal * w) / weightSum);
  const floored = raw.map((x) => Math.floor(x));
  let remainder = safeTotal - floored.reduce((s, v) => s + v, 0);

  const ranked = raw
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : a.idx - b.idx));

  for (let i = 0; i < ranked.length && remainder > 0; i++) {
    floored[ranked[i].idx] += 1;
    remainder -= 1;
  }

  return {
    id: params.id,
    expenseTitle: params.expenseTitle,
    totalAmountVnd: safeTotal,
    method: params.method,
    allocations: params.targets.map((t, idx) => ({
      serviceUnitId: t.serviceUnitId,
      amountVnd: floored[idx],
      weight: weights[idx],
    })),
    periodLabel: params.periodLabel,
    createdAt: new Date().toISOString(),
  };
}

export interface DepartmentPnlRow {
  serviceUnitId: string;
  code: string;
  name: string;
  category: string;
  ordersCount: number;
  grossSalesVnd: number;
  recognizedRevenueVnd: number;
  passThroughSupplierVnd: number;
  allocatedSharedExpenseVnd: number;
  estimatedOperatingProfitVnd: number;
  targetRevenueVnd: number;
  targetAchievementPercent: number;
}

export function computeDepartmentRevenueReport(params: {
  serviceUnits: ServiceUnit[];
  orders: CustomerOrder[];
  sharedExpenses: SharedExpenseAllocation[];
}): DepartmentPnlRow[] {
  const { serviceUnits, orders, sharedExpenses } = params;
  return serviceUnits.map((unit) => {
    let ordersCount = 0;
    let grossSalesVnd = 0;
    let recognizedRevenueVnd = 0;
    let passThroughSupplierVnd = 0;

    for (const order of orders) {
      if (order.status === 'CANCELLED') continue;
      for (const sub of order.subOrders) {
        if (sub.fulfillmentGroups && sub.fulfillmentGroups.length > 0) {
          for (const fg of sub.fulfillmentGroups) {
            if (fg.category !== unit.category && fg.partnerId !== unit.partnerId) continue;
            if (fg.fulfillmentStatus === 'CANCELLED') continue;
            if (fg.category === unit.category) {
              ordersCount += 1;
              grossSalesVnd += fg.priceSnapshotVnd;
              if (unit.operatorType === 'EXTERNAL_SUPPLIER' || unit.operatorType === 'REVENUE_SHARE_PARTNER') {
                const fee = fg.financialAllocation?.platformCommissionVnd ?? 0;
                recognizedRevenueVnd += fee;
                passThroughSupplierVnd += Math.max(0, fg.priceSnapshotVnd - fee);
              } else {
                recognizedRevenueVnd += Math.max(0, fg.priceSnapshotVnd - fg.discountSnapshotVnd);
              }
            }
          }
        }
      }
    }

    const allocatedSharedExpenseVnd = sharedExpenses.reduce(
      (sum, exp) =>
        sum + exp.allocations.filter((a) => a.serviceUnitId === unit.id).reduce((s, a) => s + a.amountVnd, 0),
      0,
    );

    const estimatedOperatingProfitVnd = recognizedRevenueVnd - allocatedSharedExpenseVnd;
    const targetAchievementPercent =
      unit.targetMonthlyRevenueVnd > 0
        ? Math.round((recognizedRevenueVnd / unit.targetMonthlyRevenueVnd) * 100)
        : 0;

    return {
      serviceUnitId: unit.id,
      code: unit.code,
      name: unit.name,
      category: unit.category,
      ordersCount,
      grossSalesVnd,
      recognizedRevenueVnd,
      passThroughSupplierVnd,
      allocatedSharedExpenseVnd,
      estimatedOperatingProfitVnd,
      targetRevenueVnd: unit.targetMonthlyRevenueVnd,
      targetAchievementPercent,
    };
  });
}

/**
 * Duplicate-proof loyalty point issuance.
 */
export function issueLoyaltyPoints(
  account: LoyaltyAccount,
  orderId: string,
  eligibleAmountVnd: number,
  earnRatePer10kVnd = 1,
): { ok: boolean; duplicate?: boolean; pointsAdded: number; updated: LoyaltyAccount } {
  if (account.issuedOrderIds.includes(orderId)) {
    return { ok: false, duplicate: true, pointsAdded: 0, updated: account };
  }
  const pointsAdded = Math.max(0, Math.floor((eligibleAmountVnd / 10000) * earnRatePer10kVnd));
  return {
    ok: true,
    pointsAdded,
    updated: {
      ...account,
      pointsBalance: account.pointsBalance + pointsAdded,
      issuedOrderIds: [...account.issuedOrderIds, orderId],
    },
  };
}

export function reverseLoyaltyPoints(
  account: LoyaltyAccount,
  orderId: string,
  pointsToReverse: number,
): LoyaltyAccount {
  if (!account.issuedOrderIds.includes(orderId)) return account;
  return {
    ...account,
    pointsBalance: Math.max(0, account.pointsBalance - Math.max(0, Math.floor(pointsToReverse))),
  };
}
