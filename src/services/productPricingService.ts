import type { OptionGroup, OptionSelectionSnapshot, ProductMaster } from '../types/v13';

export interface ProductConfigurationResult {
  ok: boolean;
  errorCode?: 'SOLD_OUT' | 'OUT_OF_STOCK' | 'REQUIRED_OPTION_MISSING' | 'INVALID_OPTION_COUNT' | 'INCOMPATIBLE_OPTIONS' | 'INVALID_QUANTITY';
  message?: string;
  unitPriceVnd: number;
  optionsDeltaVnd: number;
  lineTotalVnd: number;
  snapshots: OptionSelectionSnapshot[];
}

/**
 * Validates required options, min/max selections, incompatible combos, stock,
 * and produces immutable price + option snapshots for order items.
 */
export function calculateConfiguredProductPrice(params: {
  product: ProductMaster;
  optionGroups: OptionGroup[];
  selectedValueIdsByGroup: Record<string, string[]>;
  quantity: number;
}): ProductConfigurationResult {
  const { product, optionGroups, selectedValueIdsByGroup, quantity } = params;
  const safeQty = Math.floor(quantity);

  if (product.soldOut || !product.active) {
    return { ok: false, errorCode: 'SOLD_OUT', message: `"${product.name}" hiện tạm hết hàng.`, unitPriceVnd: 0, optionsDeltaVnd: 0, lineTotalVnd: 0, snapshots: [] };
  }
  if (safeQty < product.minOrder || safeQty > product.maxOrder) {
    return { ok: false, errorCode: 'INVALID_QUANTITY', message: `Số lượng hợp lệ từ ${product.minOrder} đến ${product.maxOrder}.`, unitPriceVnd: 0, optionsDeltaVnd: 0, lineTotalVnd: 0, snapshots: [] };
  }
  if (product.trackInventory && typeof product.stockQty === 'number' && safeQty > product.stockQty) {
    return { ok: false, errorCode: 'OUT_OF_STOCK', message: `Tồn kho chỉ còn ${product.stockQty} sản phẩm.`, unitPriceVnd: 0, optionsDeltaVnd: 0, lineTotalVnd: 0, snapshots: [] };
  }

  const productGroups = optionGroups
    .filter((g) => product.optionGroupIds.includes(g.id))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const snapshots: OptionSelectionSnapshot[] = [];
  let optionsDeltaVnd = 0;
  const allSelectedIds = new Set<string>();

  for (const grp of productGroups) {
    const picked = (selectedValueIdsByGroup[grp.id] ?? []).filter((id) =>
      grp.values.some((v) => v.id === id && v.available),
    );

    if (grp.required && picked.length === 0) {
      return {
        ok: false,
        errorCode: 'REQUIRED_OPTION_MISSING',
        message: `Vui lòng chọn tùy chọn bắt buộc: ${grp.name}.`,
        unitPriceVnd: 0,
        optionsDeltaVnd: 0,
        lineTotalVnd: 0,
        snapshots: [],
      };
    }

    if (picked.length < grp.minSelect || picked.length > grp.maxSelect) {
      return {
        ok: false,
        errorCode: 'INVALID_OPTION_COUNT',
        message: `Nhóm "${grp.name}" yêu cầu chọn từ ${grp.minSelect} đến ${grp.maxSelect} mục.`,
        unitPriceVnd: 0,
        optionsDeltaVnd: 0,
        lineTotalVnd: 0,
        snapshots: [],
      };
    }

    const pickedValues = picked.map((id) => grp.values.find((v) => v.id === id)!);
    picked.forEach((id) => allSelectedIds.add(id));
    const grpDelta = pickedValues.reduce((s, v) => s + v.priceDeltaVnd, 0);
    optionsDeltaVnd += grpDelta;

    if (pickedValues.length > 0) {
      snapshots.push({
        groupId: grp.id,
        groupName: grp.name,
        valueIds: picked,
        labels: pickedValues.map((v) => v.label),
        priceDeltaVnd: grpDelta,
      });
    }
  }

  // Check cross-group incompatibilities (e.g. Hot + Extra Ice)
  for (const grp of productGroups) {
    if (!grp.incompatibleValueIds) continue;
    for (const [valId, blockedIds] of Object.entries(grp.incompatibleValueIds)) {
      if (allSelectedIds.has(valId) && blockedIds.some((bid) => allSelectedIds.has(bid))) {
        return {
          ok: false,
          errorCode: 'INCOMPATIBLE_OPTIONS',
          message: 'Tổ hợp tùy chọn không hợp lệ (ví dụ: đồ uống nóng đi kèm thêm đá).',
          unitPriceVnd: 0,
          optionsDeltaVnd: 0,
          lineTotalVnd: 0,
          snapshots: [],
        };
      }
    }
  }

  const basePrice = product.promoPriceVnd ?? product.retailPriceVnd;
  const unitPriceVnd = basePrice + optionsDeltaVnd;
  const lineTotalVnd = unitPriceVnd * safeQty;

  return {
    ok: true,
    unitPriceVnd,
    optionsDeltaVnd,
    lineTotalVnd,
    snapshots,
  };
}

export interface QuickReorderValidation {
  eligibleForOneTap: boolean;
  requiresRenewedConfirmation: boolean;
  changes: string[];
  oldUnitPriceVnd: number;
  newUnitPriceVnd: number;
}

export function validateQuickReorder(params: {
  previousUnitPriceVnd: number;
  product: ProductMaster | undefined;
  optionGroups: OptionGroup[];
  savedSnapshots: OptionSelectionSnapshot[];
  quantity: number;
}): QuickReorderValidation {
  const { previousUnitPriceVnd, product, optionGroups, savedSnapshots, quantity } = params;
  if (!product || !product.active || product.soldOut) {
    return {
      eligibleForOneTap: false,
      requiresRenewedConfirmation: true,
      changes: ['Sản phẩm cũ hiện ngừng bán hoặc tạm hết hàng.'],
      oldUnitPriceVnd: previousUnitPriceVnd,
      newUnitPriceVnd: 0,
    };
  }

  const selectedMap: Record<string, string[]> = {};
  for (const snap of savedSnapshots) {
    selectedMap[snap.groupId] = snap.valueIds;
  }

  const recheck = calculateConfiguredProductPrice({
    product,
    optionGroups,
    selectedValueIdsByGroup: selectedMap,
    quantity,
  });
  if (!recheck.ok) {
    return {
      eligibleForOneTap: false,
      requiresRenewedConfirmation: true,
      changes: [recheck.message ?? 'Tùy chọn cũ không còn khả dụng.'],
      oldUnitPriceVnd: previousUnitPriceVnd,
      newUnitPriceVnd: product.promoPriceVnd ?? product.retailPriceVnd,
    };
  }

  const changes: string[] = [];
  if (recheck.unitPriceVnd !== previousUnitPriceVnd) {
    changes.push(
      `Giá thay đổi từ ${previousUnitPriceVnd.toLocaleString('vi-VN')}₫ sang ${recheck.unitPriceVnd.toLocaleString('vi-VN')}₫.`,
    );
  }

  return {
    eligibleForOneTap: changes.length === 0,
    requiresRenewedConfirmation: changes.length > 0,
    changes,
    oldUnitPriceVnd: previousUnitPriceVnd,
    newUnitPriceVnd: recheck.unitPriceVnd,
  };
}
