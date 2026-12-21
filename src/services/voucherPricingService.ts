import type { CartItem, VoucherRule } from '../types/marketplace';

export interface VoucherEvaluationResult {
  valid: boolean;
  discountVnd: number;
  subtotalVnd: number;
  minSpendVnd: number;
  reasonCode?: 'NO_VOUCHER' | 'INACTIVE' | 'EXPIRED' | 'USAGE_LIMIT' | 'MIN_SPEND_NOT_MET' | 'EMPTY_CART';
}

/**
 * Single source of truth for voucher validation and rounding across
 * CartCheckoutPage preview and useMarketplaceStore.checkoutCart commit.
 * Uses Math.floor to match integer VND accounting and prevent over-discounting.
 */
export function evaluateVoucherForCart(
  items: CartItem[],
  voucher: VoucherRule | undefined,
  nowIso: string = new Date().toISOString(),
): VoucherEvaluationResult {
  const subtotalVnd = items.reduce((sum, item) => sum + item.subtotalVnd, 0);
  if (!voucher) {
    return { valid: true, discountVnd: 0, subtotalVnd, minSpendVnd: 0, reasonCode: 'NO_VOUCHER' };
  }
  if (items.length === 0 || subtotalVnd <= 0) {
    return { valid: false, discountVnd: 0, subtotalVnd, minSpendVnd: voucher.minSpendVnd, reasonCode: 'EMPTY_CART' };
  }
  if (!voucher.active) {
    return { valid: false, discountVnd: 0, subtotalVnd, minSpendVnd: voucher.minSpendVnd, reasonCode: 'INACTIVE' };
  }
  const today = nowIso.slice(0, 10);
  if (voucher.expiresAt && voucher.expiresAt.slice(0, 10) < today) {
    return { valid: false, discountVnd: 0, subtotalVnd, minSpendVnd: voucher.minSpendVnd, reasonCode: 'EXPIRED' };
  }
  if (subtotalVnd < voucher.minSpendVnd) {
    return {
      valid: false,
      discountVnd: 0,
      subtotalVnd,
      minSpendVnd: voucher.minSpendVnd,
      reasonCode: 'MIN_SPEND_NOT_MET',
    };
  }

  const rawDiscount =
    voucher.discountType === 'PERCENT'
      ? Math.min(voucher.maxDiscountVnd ?? Infinity, Math.floor((subtotalVnd * voucher.value) / 100))
      : Math.floor(voucher.value);

  const discountVnd = Math.min(subtotalVnd, Math.max(0, rawDiscount));
  return {
    valid: true,
    discountVnd,
    subtotalVnd,
    minSpendVnd: voucher.minSpendVnd,
  };
}
