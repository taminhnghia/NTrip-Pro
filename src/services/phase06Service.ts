import type {
  InventoryMovement,
  InventorySku,
  KdsStatus,
  MinibarConsumption,
  PosOrder,
  PosOrderLine,
  ProcurementOrder,
  RecipeBom,
} from '../types/mega';

// ==================================================
// POS BILLING, SPLITS & KDS ROUTING
// ==================================================

export function computePosTotals(
  lines: PosOrderLine[],
  discountVnd = 0,
  serviceChargePercent = 5,
  taxPercent = 8
): {
  subtotalVnd: number;
  discountVnd: number;
  serviceChargeVnd: number;
  taxVnd: number;
  totalVnd: number;
} {
  const subtotalVnd = lines.reduce((s, l) => s + Math.round(l.lineTotalVnd), 0);
  const safeDiscount = Math.min(subtotalVnd, Math.max(0, Math.round(discountVnd)));
  const taxableBase = Math.max(0, subtotalVnd - safeDiscount);
  const serviceChargeVnd = Math.round((taxableBase * serviceChargePercent) / 100);
  const taxVnd = Math.round(((taxableBase + serviceChargeVnd) * taxPercent) / 100);
  return {
    subtotalVnd,
    discountVnd: safeDiscount,
    serviceChargeVnd,
    taxVnd,
    totalVnd: taxableBase + serviceChargeVnd + taxVnd,
  };
}

export function splitPosOrderEqual(totalVnd: number, parts: number): number[] {
  const n = Math.max(1, Math.round(parts));
  const total = Math.max(0, Math.round(totalVnd));
  const base = Math.floor(total / n);
  const remainder = total - base * n;
  return Array.from({ length: n }, (_, idx) => (idx === 0 ? base + remainder : base));
}

export function advanceKdsLineStatus(
  order: PosOrder,
  lineId: string,
  nextStatus: KdsStatus
): PosOrder {
  const nextLines = order.lines.map((l) => (l.id === lineId ? { ...l, kdsStatus: nextStatus } : l));
  const allServed = nextLines.every((l) => l.kdsStatus === 'SERVED' || l.kdsStatus === 'CANCELLED');
  const anyPreparing = nextLines.some((l) => l.kdsStatus === 'PREPARING' || l.kdsStatus === 'ACKNOWLEDGED');
  return {
    ...order,
    lines: nextLines,
    status:
      order.status === 'PAID' || order.status === 'CANCELLED'
        ? order.status
        : allServed
        ? 'SERVED'
        : anyPreparing
        ? 'PREPARING'
        : order.status,
  };
}

// ==================================================
// MINIBAR IDEMPOTENCY GUARD
// ==================================================

export function appendMinibarConsumption(
  existing: MinibarConsumption[],
  entry: MinibarConsumption
): { ok: boolean; entries?: MinibarConsumption[]; error?: string } {
  if (existing.some((e) => e.idempotencyKey === entry.idempotencyKey)) {
    return {
      ok: false,
      error: `Duplicate minibar inspection charge blocked (key: ${entry.idempotencyKey}).`,
    };
  }
  return { ok: true, entries: [entry, ...existing] };
}

// ==================================================
// RECIPE / BOM COSTING
// ==================================================

export function computeRecipeStandardCost(recipe: RecipeBom): {
  standardCostVnd: number;
  grossMarginVnd: number;
  foodCostPercent: number;
} {
  let totalCost = 0;
  for (const ing of recipe.ingredients) {
    const wasteFactor = 1 + Math.max(0, ing.wastePercent) / 100;
    totalCost += ing.quantity * ing.unitCostVnd * wasteFactor;
  }
  const unitCost = Math.round(totalCost / Math.max(1, recipe.yieldQty));
  const grossMarginVnd = Math.round(recipe.sellingPriceVnd) - unitCost;
  const foodCostPercent =
    recipe.sellingPriceVnd > 0 ? Number(((unitCost / recipe.sellingPriceVnd) * 100).toFixed(1)) : 0;
  return { standardCostVnd: unitCost, grossMarginVnd, foodCostPercent };
}

// ==================================================
// INVENTORY: WEIGHTED AVG COST, FEFO & IDEMPOTENT MOVEMENTS
// ==================================================

export function applyFefoIssue(
  sku: InventorySku,
  qtyToIssue: number
): { ok: boolean; updatedSku?: InventorySku; consumedCostVnd?: number; consumedLotCode?: string; error?: string } {
  const qty = Math.max(0, qtyToIssue);
  if (qty <= 0) return { ok: false, error: 'Issue quantity must be > 0.' };
  if (sku.quantityOnHand < qty) {
    return { ok: false, error: `Insufficient stock for ${sku.name}: need ${qty} ${sku.unit}, have ${sku.quantityOnHand}.` };
  }

  // Sort lots earliest-expiry first (FEFO)
  const sortedLots = [...sku.lots].sort(
    (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
  );

  let remaining = qty;
  let consumedLotCode: string | undefined;
  const updatedLots = sortedLots
    .map((lot) => {
      if (remaining <= 0) return lot;
      const take = Math.min(lot.quantity, remaining);
      if (take > 0 && !consumedLotCode) consumedLotCode = lot.lotCode;
      remaining -= take;
      return { ...lot, quantity: lot.quantity - take };
    })
    .filter((l) => l.quantity > 0);

  const consumedCostVnd = Math.round(qty * sku.weightedAvgCostVnd);
  return {
    ok: true,
    updatedSku: {
      ...sku,
      quantityOnHand: Number((sku.quantityOnHand - qty).toFixed(4)),
      lots: updatedLots,
    },
    consumedCostVnd,
    consumedLotCode,
  };
}

export function applyWeightedAvgReceipt(
  sku: InventorySku,
  receivedQty: number,
  unitCostVnd: number,
  lotCode: string,
  expiryDate: string
): InventorySku {
  const oldQty = Math.max(0, sku.quantityOnHand);
  const oldVal = oldQty * sku.weightedAvgCostVnd;
  const addQty = Math.max(0, receivedQty);
  const addVal = addQty * Math.max(0, unitCostVnd);
  const totalQty = oldQty + addQty;
  const nextWeightedCost = totalQty > 0 ? Math.round((oldVal + addVal) / totalQty) : Math.round(unitCostVnd);
  return {
    ...sku,
    quantityOnHand: Number(totalQty.toFixed(4)),
    weightedAvgCostVnd: nextWeightedCost,
    lots: [...sku.lots, { lotCode, expiryDate, quantity: addQty, unitCostVnd: Math.round(unitCostVnd) }],
  };
}

export function deductPosOrderInventoryIdempotent(params: {
  order: PosOrder;
  recipes: RecipeBom[];
  skus: InventorySku[];
  existingMovements: InventoryMovement[];
}): {
  ok: boolean;
  order?: PosOrder;
  skus?: InventorySku[];
  newMovements?: InventoryMovement[];
  error?: string;
} {
  if (params.order.inventoryDeducted) {
    return { ok: false, error: `Inventory already deducted for order ${params.order.orderNumber}.` };
  }
  const nextSkus = [...params.skus];
  const newMovements: InventoryMovement[] = [];

  for (const line of params.order.lines) {
    const recipe = params.recipes.find((r) => r.productId === line.productId);
    if (!recipe) continue;
    for (const ing of recipe.ingredients) {
      const idempKey = `mov_pos_${params.order.id}_${line.id}_${ing.skuId}`;
      if (params.existingMovements.some((m) => m.idempotencyKey === idempKey)) continue;
      const idx = nextSkus.findIndex((s) => s.id === ing.skuId);
      if (idx === -1) continue;
      const totalNeed = Number((ing.quantity * line.quantity).toFixed(4));
      const issue = applyFefoIssue(nextSkus[idx], totalNeed);
      if (!issue.ok || !issue.updatedSku) {
        return { ok: false, error: issue.error };
      }
      nextSkus[idx] = issue.updatedSku;
      newMovements.push({
        id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        idempotencyKey: idempKey,
        warehouseId: nextSkus[idx].warehouseId,
        skuId: ing.skuId,
        movementType: 'ISSUE_POS',
        quantityDelta: -totalNeed,
        unitCostVnd: nextSkus[idx].weightedAvgCostVnd,
        totalCostVnd: issue.consumedCostVnd ?? 0,
        sourceRef: params.order.orderNumber,
        lotCode: issue.consumedLotCode,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return {
    ok: true,
    order: { ...params.order, inventoryDeducted: true },
    skus: nextSkus,
    newMovements,
  };
}

export function resolveCancelledOrderStockPolicy(
  policy: 'NOT_PREPARED' | 'ALREADY_PREPARED' | 'RETURN_REUSABLE' | 'WASTE'
): { reverseStock: boolean; movementType: InventoryMovement['movementType'] | null } {
  switch (policy) {
    case 'NOT_PREPARED':
      return { reverseStock: false, movementType: null }; // nothing consumed yet
    case 'RETURN_REUSABLE':
      return { reverseStock: true, movementType: 'RETURN' };
    case 'ALREADY_PREPARED':
    case 'WASTE':
      return { reverseStock: false, movementType: 'WASTE' };
  }
}

// ==================================================
// PROCUREMENT PO PARTIAL RECEIPT & VARIANCE
// ==================================================

export function receivePurchaseOrderLines(
  po: ProcurementOrder,
  receipts: Array<{ skuId: string; qtyReceivedNow: number; actualUnitCostVnd: number; lotCode: string; expiryDate: string }>,
  skus: InventorySku[]
): {
  ok: boolean;
  po?: ProcurementOrder;
  skus?: InventorySku[];
  priceVarianceVnd?: number;
  error?: string;
} {
  if (po.status === 'CLOSED' || po.status === 'CANCELLED') {
    return { ok: false, error: `Cannot receive goods on ${po.status} PO.` };
  }
  let priceVarianceVnd = 0;
  const nextSkus = [...skus];
  const nextLines = po.lines.map((line) => {
    const rec = receipts.find((r) => r.skuId === line.skuId);
    if (!rec || rec.qtyReceivedNow <= 0) return line;
    priceVarianceVnd += Math.round((rec.actualUnitCostVnd - line.unitCostVnd) * rec.qtyReceivedNow);
    const skuIdx = nextSkus.findIndex((s) => s.id === line.skuId);
    if (skuIdx >= 0) {
      nextSkus[skuIdx] = applyWeightedAvgReceipt(
        nextSkus[skuIdx],
        rec.qtyReceivedNow,
        rec.actualUnitCostVnd,
        rec.lotCode,
        rec.expiryDate
      );
    }
    return {
      ...line,
      qtyReceived: line.qtyReceived + rec.qtyReceivedNow,
    };
  });

  const allReceived = nextLines.every((l) => l.qtyReceived >= l.qtyOrdered);
  return {
    ok: true,
    po: {
      ...po,
      lines: nextLines,
      status: allReceived ? 'RECEIVED' : 'PARTIAL_RECEIVED',
    },
    skus: nextSkus,
    priceVarianceVnd,
  };
}
