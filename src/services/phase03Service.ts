import type {
  AssetMaintenanceLog,
  EquipmentAsset,
  EquipmentCondition,
  EquipmentPackage,
  EquipmentRentalRecord,
} from '../types/mega';

export function checkAssetAvailability(
  assets: EquipmentAsset[],
  assetId: string,
  requiredQty: number
): { available: boolean; asset?: EquipmentAsset; reason?: string } {
  const asset = assets.find((a) => a.id === assetId);
  if (!asset) return { available: false, reason: `Asset ${assetId} not found.` };
  if (!asset.active || asset.condition === 'RETIRED' || asset.condition === 'LOST' || asset.condition === 'DAMAGED') {
    return { available: false, asset, reason: `Asset ${asset.name} is ${asset.condition}.` };
  }
  if (asset.trackingMode === 'SERIALIZED_ASSET') {
    if (requiredQty !== 1) return { available: false, asset, reason: 'Serialized asset can only issue quantity = 1.' };
    if (asset.availableQuantity < 1) return { available: false, asset, reason: `Serialized asset ${asset.serialNumber ?? asset.assetCode} is already issued.` };
    return { available: true, asset };
  }
  if (asset.availableQuantity < requiredQty) {
    return { available: false, asset, reason: `Insufficient stock for ${asset.name}: need ${requiredQty}, have ${asset.availableQuantity}.` };
  }
  return { available: true, asset };
}

export function validateAtomicEquipmentPackage(
  assets: EquipmentAsset[],
  pkg: EquipmentPackage
): { ok: boolean; missingComponents: string[] } {
  if (!pkg.active) return { ok: false, missingComponents: [`Package ${pkg.name} is inactive`] };
  const missing: string[] = [];
  for (const comp of pkg.components) {
    const check = checkAssetAvailability(assets, comp.assetId, comp.quantity);
    if (!check.available) {
      missing.push(check.reason ?? comp.assetId);
    }
  }
  return { ok: missing.length === 0, missingComponents: missing };
}

export function issueEquipmentRental(
  assets: EquipmentAsset[],
  rental: EquipmentRentalRecord
): { ok: boolean; nextAssets?: EquipmentAsset[]; nextRental?: EquipmentRentalRecord; error?: string } {
  if (rental.status === 'ISSUED' || rental.status === 'COMPLETED' || rental.status === 'CANCELLED') {
    return { ok: false, error: `Cannot issue equipment rental in status ${rental.status}.` };
  }
  // Validate all items atomically BEFORE mutating any asset
  for (const item of rental.items) {
    const check = checkAssetAvailability(assets, item.assetId, item.quantityIssued);
    if (!check.available) {
      return { ok: false, error: check.reason };
    }
  }
  const deductMap = new Map(rental.items.map((i) => [i.assetId, i.quantityIssued]));
  const nextAssets = assets.map((a) => {
    const qty = deductMap.get(a.id);
    if (!qty) return a;
    return {
      ...a,
      availableQuantity: Math.max(0, a.availableQuantity - qty),
      revenueTotalVnd: a.revenueTotalVnd + Math.round(rental.rentalSubtotalVnd / Math.max(1, rental.items.length)),
    };
  });
  return {
    ok: true,
    nextAssets,
    nextRental: {
      ...rental,
      status: 'ISSUED',
    },
  };
}

export function returnEquipmentItems(
  assets: EquipmentAsset[],
  rental: EquipmentRentalRecord,
  returns: Array<{ assetId: string; returnQty: number; damagedQty?: number; missingQty?: number; damageChargeVnd?: number }>
): { ok: boolean; nextAssets?: EquipmentAsset[]; nextRental?: EquipmentRentalRecord; error?: string } {
  if (rental.status !== 'ISSUED' && rental.status !== 'PARTIAL_RETURN') {
    return { ok: false, error: `Cannot return items for rental in status ${rental.status}.` };
  }

  const nextItems = rental.items.map((item) => {
    const ret = returns.find((r) => r.assetId === item.assetId);
    if (!ret) return item;
    const totalProcessed = item.quantityReturned + item.damagedQuantity + item.missingQuantity + ret.returnQty + (ret.damagedQty ?? 0) + (ret.missingQty ?? 0);
    if (totalProcessed > item.quantityIssued) {
      throw new Error(`Return quantity exceeds issued quantity for asset ${item.assetId}.`);
    }
    return {
      ...item,
      quantityReturned: item.quantityReturned + ret.returnQty,
      damagedQuantity: item.damagedQuantity + (ret.damagedQty ?? 0),
      missingQuantity: item.missingQuantity + (ret.missingQty ?? 0),
      damageChargeVnd: item.damageChargeVnd + Math.round(ret.damageChargeVnd ?? 0),
    };
  });

  const nextAssets = assets.map((a) => {
    const ret = returns.find((r) => r.assetId === a.id);
    if (!ret) return a;
    const goodReturned = Math.max(0, ret.returnQty);
    const cond: EquipmentCondition = (ret.damagedQty ?? 0) > 0 ? 'NEEDS_REPAIR' : (ret.missingQty ?? 0) > 0 && a.trackingMode === 'SERIALIZED_ASSET' ? 'LOST' : a.condition;
    return {
      ...a,
      availableQuantity: Math.min(a.totalQuantity, a.availableQuantity + goodReturned),
      condition: cond,
    };
  });

  const allDone = nextItems.every(
    (i) => i.quantityReturned + i.damagedQuantity + i.missingQuantity >= i.quantityIssued
  );
  const totalDamage = nextItems.reduce((s, i) => s + i.damageChargeVnd, 0);

  return {
    ok: true,
    nextAssets,
    nextRental: {
      ...rental,
      items: nextItems,
      damageChargesVnd: totalDamage,
      status: allDone ? 'RETURNED' : 'PARTIAL_RETURN',
    },
  };
}

export function recordAssetMaintenance(
  asset: EquipmentAsset,
  description: string,
  costVnd: number,
  conditionAfter: EquipmentCondition
): { nextAsset: EquipmentAsset; log: AssetMaintenanceLog } {
  const cost = Math.max(0, Math.round(costVnd));
  return {
    nextAsset: {
      ...asset,
      maintenanceCostTotalVnd: asset.maintenanceCostTotalVnd + cost,
      condition: conditionAfter,
    },
    log: {
      id: `amnt_${asset.id}_${Date.now()}`,
      assetId: asset.id,
      propertyId: asset.propertyId,
      description,
      costVnd: cost,
      conditionAfter,
      recordedAt: new Date().toISOString(),
    },
  };
}

export function calculateAssetProfitability(asset: EquipmentAsset): {
  revenueVnd: number;
  maintenanceCostVnd: number;
  netOperatingVnd: number;
  roiPercent: number;
  utilizationPercent: number;
} {
  const netOperatingVnd = Math.round(asset.revenueTotalVnd) - Math.round(asset.maintenanceCostTotalVnd);
  const roiPercent = asset.purchaseCostVnd > 0 ? Number(((netOperatingVnd / asset.purchaseCostVnd) * 100).toFixed(1)) : 0;
  const utilizationPercent =
    asset.totalQuantity > 0
      ? Number((((asset.totalQuantity - asset.availableQuantity) / asset.totalQuantity) * 100).toFixed(1))
      : 0;
  return {
    revenueVnd: Math.round(asset.revenueTotalVnd),
    maintenanceCostVnd: Math.round(asset.maintenanceCostTotalVnd),
    netOperatingVnd,
    roiPercent,
    utilizationPercent,
  };
}
