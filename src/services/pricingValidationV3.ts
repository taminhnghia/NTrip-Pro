import type { DepositPolicyConfig } from '../types/release02';
import type { MultiServiceDatabase, ServiceBookingItem, UniversalService } from '../types/multiService';
import type {
  BookingValidationIssue,
  CanonicalItemType15,
  CanonicalQuoteBreakdown,
  DepositPolicyLevel,
  HierarchicalDepositRule,
  PricingRuleAdjustment,
  V3TransactionLineItem,
} from '../types/release03';
import { DEFAULT_DEPOSIT_POLICY } from './bookingIntegrityService';

export interface QuoteInputItem {
  id?: string;
  itemType: CanonicalItemType15;
  venueId: string;
  businessUnitId: string;
  refId: string;
  title: string;
  variantId?: string;
  addonIds?: string[];
  quantity: number;
  clientUnitPriceVnd?: number; // UNTRUSTED — ignored for catalog items; validated if custom
  discountAllocatedVnd?: number;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  durationMinutes?: number;
  customerGroup?: 'STANDARD' | 'MEMBER_SILVER' | 'MEMBER_GOLD' | 'CORPORATE' | 'VIP';
  voucherCode?: string;
  membershipCreditVnd?: number;
  packageCreditVnd?: number;
  seasonalMultiplier?: number;
  participantName?: string;
  metadata?: Record<string, string | number | boolean | string[]>;
}

export const DEMO_VOUCHERS: Record<string, { percent?: number; fixedVnd?: number; minSubtotalVnd: number; maxDiscountVnd: number; label: string }> = {
  NTRIP10: { percent: 10, minSubtotalVnd: 200000, maxDiscountVnd: 500000, label: 'NTrip Welcome 10%' },
  WELLNESS15: { percent: 15, minSubtotalVnd: 500000, maxDiscountVnd: 750000, label: 'Wellness Combo 15%' },
  DALAT100K: { fixedVnd: 100000, minSubtotalVnd: 400000, maxDiscountVnd: 100000, label: 'Đà Lạt 100k Off' },
};

export const CUSTOMER_GROUP_DISCOUNT_PERCENT: Record<NonNullable<QuoteInputItem['customerGroup']>, number> = {
  STANDARD: 0,
  MEMBER_SILVER: 3,
  MEMBER_GOLD: 7,
  CORPORATE: 10,
  VIP: 12,
};

export const DEFAULT_BOOKING_TYPE_DEPOSIT_POLICIES: Partial<Record<CanonicalItemType15, { policy: DepositPolicyConfig; securityDepositVnd?: number }>> = {
  FOOD_BEVERAGE: { policy: { mode: 'NONE', refundable: true, freeCancelHoursBefore: 1, refundPercentWithinWindow: 100 } },
  PHYSICAL_PRODUCT: { policy: { mode: 'PERCENT', percent: 100, refundable: true, freeCancelHoursBefore: 24, refundPercentWithinWindow: 100 } },
  RESTAURANT_TABLE: { policy: { mode: 'FIXED', fixedVnd: 100000, refundable: true, freeCancelHoursBefore: 2, refundPercentWithinWindow: 50 } },
  ACCOMMODATION: { policy: { mode: 'PERCENT', percent: 50, refundable: true, freeCancelHoursBefore: 48, refundPercentWithinWindow: 50 } },
  VEHICLE_RENTAL: { policy: { mode: 'PERCENT', percent: 30, refundable: true, freeCancelHoursBefore: 24, refundPercentWithinWindow: 50 }, securityDepositVnd: 1500000 },
  EQUIPMENT_RENTAL: { policy: { mode: 'PERCENT', percent: 25, refundable: true, freeCancelHoursBefore: 12, refundPercentWithinWindow: 50 }, securityDepositVnd: 500000 },
  TOUR: { policy: { mode: 'PERCENT', percent: 35, refundable: true, freeCancelHoursBefore: 24, refundPercentWithinWindow: 50 } },
  WORKSHOP: { policy: { mode: 'PERCENT', percent: 50, refundable: true, freeCancelHoursBefore: 12, refundPercentWithinWindow: 0 } },
  EVENT_BOOKING: { policy: { mode: 'PERCENT', percent: 40, refundable: true, freeCancelHoursBefore: 72, refundPercentWithinWindow: 25 }, securityDepositVnd: 2000000 },
  GIFT_VOUCHER: { policy: { mode: 'PERCENT', percent: 100, refundable: false, freeCancelHoursBefore: 0, refundPercentWithinWindow: 0 } },
  MEMBERSHIP: { policy: { mode: 'PERCENT', percent: 100, refundable: false, freeCancelHoursBefore: 0, refundPercentWithinWindow: 0 } },
  SERVICE_PACKAGE: { policy: { mode: 'PERCENT', percent: 100, refundable: true, freeCancelHoursBefore: 24, refundPercentWithinWindow: 80 } },
};

function isFiniteNonNegative(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

function isValidIso(iso?: string): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return Number.isFinite(ms);
}

/**
 * Multi-level deposit policy resolver:
 * SERVICE -> BUSINESS_UNIT -> VENUE -> BOOKING_TYPE -> PLATFORM_DEFAULT
 */
export function resolveHierarchicalDepositPolicy(params: {
  service?: UniversalService;
  businessUnitId?: string;
  venueId?: string;
  itemType: CanonicalItemType15;
  rules?: HierarchicalDepositRule[];
}): { level: DepositPolicyLevel; policy: DepositPolicyConfig; securityDepositVnd: number } {
  const activeRules = (params.rules ?? []).filter((r) => r.active);

  if (params.service) {
    const rule = activeRules.find((r) => r.level === 'SERVICE' && r.scopeId === params.service!.id);
    if (rule) return { level: 'SERVICE', policy: rule.policy, securityDepositVnd: Math.max(0, rule.securityDepositVnd ?? 0) };
    if (params.service.depositPolicy) {
      return { level: 'SERVICE', policy: params.service.depositPolicy, securityDepositVnd: 0 };
    }
  }
  if (params.businessUnitId) {
    const rule = activeRules.find((r) => r.level === 'BUSINESS_UNIT' && r.scopeId === params.businessUnitId);
    if (rule) return { level: 'BUSINESS_UNIT', policy: rule.policy, securityDepositVnd: Math.max(0, rule.securityDepositVnd ?? 0) };
  }
  if (params.venueId) {
    const rule = activeRules.find((r) => r.level === 'VENUE' && r.scopeId === params.venueId);
    if (rule) return { level: 'VENUE', policy: rule.policy, securityDepositVnd: Math.max(0, rule.securityDepositVnd ?? 0) };
  }
  const typeRule = activeRules.find((r) => r.level === 'BOOKING_TYPE' && r.scopeId === params.itemType);
  if (typeRule) {
    return { level: 'BOOKING_TYPE', policy: typeRule.policy, securityDepositVnd: Math.max(0, typeRule.securityDepositVnd ?? 0) };
  }
  const defaultTypePolicy = DEFAULT_BOOKING_TYPE_DEPOSIT_POLICIES[params.itemType];
  if (defaultTypePolicy) {
    return {
      level: 'BOOKING_TYPE',
      policy: defaultTypePolicy.policy,
      securityDepositVnd: Math.max(0, defaultTypePolicy.securityDepositVnd ?? 0),
    };
  }
  return { level: 'PLATFORM_DEFAULT', policy: DEFAULT_DEPOSIT_POLICY, securityDepositVnd: 0 };
}

function computeAdvanceFromPolicy(netTotalVnd: number, policy: DepositPolicyConfig): number {
  if (netTotalVnd <= 0 || policy.mode === 'NONE') return 0;
  if (policy.mode === 'FIXED') {
    return Math.min(Math.round(netTotalVnd), Math.max(0, Math.round(policy.fixedVnd ?? 0)));
  }
  const pct = Math.max(0, Math.min(100, policy.percent ?? 20));
  return Math.round((netTotalVnd * pct) / 100);
}

/**
 * Zero-trust canonical pricing calculator for a single line item.
 * Always derives base/variant/addon/package prices from server-like catalog records in `ms`.
 */
export function calculateCanonicalQuoteV3(
  input: QuoteInputItem,
  ms: MultiServiceDatabase
): { ok: boolean; quote?: CanonicalQuoteBreakdown; issues: BookingValidationIssue[] } {
  const issues: BookingValidationIssue[] = [];

  if (!input.title || !input.title.trim()) {
    issues.push({ code: 'MISSING_FIELD', field: 'title', message: 'Item title is required.' });
  }
  if (!Number.isFinite(input.quantity) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    issues.push({ code: 'INVALID_NUMBER', field: 'quantity', message: `Quantity must be a positive integer (got ${String(input.quantity)}).` });
  }
  if (input.clientUnitPriceVnd !== undefined && !isFiniteNonNegative(input.clientUnitPriceVnd)) {
    issues.push({ code: 'NEGATIVE_VALUE', field: 'unitPriceVnd', message: 'Client price cannot be NaN or negative.' });
  }
  if (input.discountAllocatedVnd !== undefined && !isFiniteNonNegative(input.discountAllocatedVnd)) {
    issues.push({ code: 'UNAUTHORIZED_DISCOUNT', field: 'discountAllocatedVnd', message: 'Discount must be a finite non-negative number.' });
  }
  if (input.membershipCreditVnd !== undefined && !isFiniteNonNegative(input.membershipCreditVnd)) {
    issues.push({ code: 'NEGATIVE_VALUE', field: 'membershipCreditVnd', message: 'Membership credit cannot be negative or NaN.' });
  }
  if (input.packageCreditVnd !== undefined && !isFiniteNonNegative(input.packageCreditVnd)) {
    issues.push({ code: 'NEGATIVE_VALUE', field: 'packageCreditVnd', message: 'Package credit cannot be negative or NaN.' });
  }
  if (input.seasonalMultiplier !== undefined && (!Number.isFinite(input.seasonalMultiplier) || input.seasonalMultiplier <= 0 || input.seasonalMultiplier > 5)) {
    issues.push({ code: 'INVALID_NUMBER', field: 'seasonalMultiplier', message: 'Seasonal multiplier must be between 0 and 5.' });
  }

  const venue = ms.venues.find((v) => v.id === input.venueId);
  if (!venue) {
    issues.push({ code: 'FORGED_RESOURCE', field: 'venueId', message: `Venue ${input.venueId} does not exist.` });
  } else if (!venue.active) {
    issues.push({ code: 'INACTIVE_VENUE', field: 'venueId', message: `Venue ${venue.name} is inactive.` });
  } else if (venue.published === false) {
    issues.push({ code: 'UNPUBLISHED_VENUE', field: 'venueId', message: `Venue ${venue.name} is not published.` });
  }

  if (input.scheduledStartAt && !isValidIso(input.scheduledStartAt)) {
    issues.push({ code: 'INVALID_TIMESTAMP', field: 'scheduledStartAt', message: 'Invalid scheduled start timestamp.' });
  }
  if (input.scheduledEndAt && !isValidIso(input.scheduledEndAt)) {
    issues.push({ code: 'INVALID_TIMESTAMP', field: 'scheduledEndAt', message: 'Invalid scheduled end timestamp.' });
  }
  if (isValidIso(input.scheduledStartAt) && isValidIso(input.scheduledEndAt)) {
    const startMs = Date.parse(input.scheduledStartAt!);
    const endMs = Date.parse(input.scheduledEndAt!);
    if (endMs <= startMs) {
      issues.push({ code: 'INVALID_TIMESTAMP', field: 'scheduledEndAt', message: 'End timestamp must be after start timestamp.' });
    } else if (input.durationMinutes !== undefined) {
      const actualMin = Math.round((endMs - startMs) / 60000);
      if (Math.abs(actualMin - input.durationMinutes) > 1) {
        issues.push({
          code: 'DURATION_MISMATCH',
          field: 'durationMinutes',
          message: `Duration (${input.durationMinutes}m) does not match start/end window (${actualMin}m).`,
        });
      }
    }
  }

  // Catalog lookup (never trust client price when catalog exists!)
  const catalogService = ms.services.find((s) => s.id === input.refId && s.venueId === input.venueId);
  const catalogPackage = ms.packages.find((p) => p.id === input.refId && p.venueId === input.venueId);

  let unitBasePriceVnd = 0;
  let variantDeltaVnd = 0;
  let addonsTotalVnd = 0;
  let durationMinutes = input.durationMinutes ?? 60;

  if (input.itemType === 'SERVICE_PACKAGE' && catalogPackage) {
    if (!catalogPackage.active) {
      issues.push({ code: 'INACTIVE_SERVICE', field: 'refId', message: `Package ${catalogPackage.name} is inactive.` });
    }
    unitBasePriceVnd = Math.round(catalogPackage.priceVnd);
    durationMinutes = 0;
  } else if (catalogService) {
    if (!catalogService.active) {
      issues.push({ code: 'INACTIVE_SERVICE', field: 'refId', message: `Service ${catalogService.name} is inactive.` });
    }
    unitBasePriceVnd = Math.round(catalogService.basePriceVnd);
    durationMinutes = catalogService.standardDurationMinutes;
    if (input.variantId) {
      const variant = catalogService.variants.find((v) => v.id === input.variantId);
      if (!variant) {
        issues.push({ code: 'INVALID_VARIANT', field: 'variantId', message: `Unknown variant ${input.variantId} for ${catalogService.name}.` });
      } else {
        variantDeltaVnd = Math.round(variant.priceVnd - catalogService.basePriceVnd);
        durationMinutes = variant.durationMinutes;
      }
    }
    for (const aid of input.addonIds ?? []) {
      const addon = catalogService.addons.find((a) => a.id === aid);
      if (!addon) {
        issues.push({ code: 'INVALID_ADDON', field: 'addonIds', message: `Unknown addon ${aid} for ${catalogService.name}.` });
      } else {
        addonsTotalVnd += Math.round(addon.priceVnd);
        durationMinutes += addon.extraMinutes;
      }
    }
  } else {
    // Non-catalog item types (e.g., demo F&B modifier items, accommodation, ticket, gift voucher, equipment)
    // Require valid positive unit price for non-catalog fallback (cannot be NaN or negative or zero unless free gift)
    if (!isFiniteNonNegative(input.clientUnitPriceVnd) || input.clientUnitPriceVnd === 0) {
      issues.push({ code: 'FORGED_RESOURCE', field: 'refId', message: `Catalog item ${input.refId} not found at venue ${input.venueId}.` });
    } else {
      unitBasePriceVnd = Math.round(input.clientUnitPriceVnd);
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const unitEffective = unitBasePriceVnd + variantDeltaVnd + addonsTotalVnd;
  const rawLineSubtotal = Math.round(unitEffective * input.quantity);
  const adjustments: PricingRuleAdjustment[] = [];

  // Seasonal multiplier
  let adjustedSubtotal = rawLineSubtotal;
  if (input.seasonalMultiplier && input.seasonalMultiplier !== 1) {
    const delta = Math.round(rawLineSubtotal * (input.seasonalMultiplier - 1));
    adjustedSubtotal += delta;
    adjustments.push({ code: 'SEASONAL', label: `Seasonal ×${input.seasonalMultiplier}`, amountVnd: delta });
  }

  // Weekend & time-of-day surcharge (based on valid scheduledStartAt)
  if (isValidIso(input.scheduledStartAt)) {
    const dt = new Date(input.scheduledStartAt!);
    const day = dt.getUTCDay();
    if (day === 0 || day === 6) {
      const weekendFee = Math.round(adjustedSubtotal * 0.05);
      adjustedSubtotal += weekendFee;
      adjustments.push({ code: 'WEEKEND', label: 'Weekend peak (+5%)', amountVnd: weekendFee });
    }
    const hourUtc = dt.getUTCHours();
    // ICT is UTC+7; 18:00–21:00 ICT == 11:00–14:00 UTC
    const hourLocal = (hourUtc + 7) % 24;
    if (hourLocal >= 18 && hourLocal <= 21) {
      const primeFee = Math.round(adjustedSubtotal * 0.03);
      adjustedSubtotal += primeFee;
      adjustments.push({ code: 'PRIME_HOUR', label: 'Evening prime slot (+3%)', amountVnd: primeFee });
    }
  }

  // Reject unauthorized manual discounts exceeding subtotal
  const manualDiscount = Math.round(input.discountAllocatedVnd ?? 0);
  if (manualDiscount > adjustedSubtotal) {
    return {
      ok: false,
      issues: [{
        code: 'UNAUTHORIZED_DISCOUNT',
        field: 'discountAllocatedVnd',
        message: `Discount (${manualDiscount}) exceeds line subtotal (${adjustedSubtotal}).`,
      }],
    };
  }

  // Customer group discount
  const grpPct = CUSTOMER_GROUP_DISCOUNT_PERCENT[input.customerGroup ?? 'STANDARD'] ?? 0;
  const membershipDiscountVnd = grpPct > 0 ? Math.round((adjustedSubtotal * grpPct) / 100) : 0;
  const memCredit = Math.min(Math.max(0, adjustedSubtotal - manualDiscount - membershipDiscountVnd), Math.round(input.membershipCreditVnd ?? 0));
  const pkgCredit = Math.min(Math.max(0, adjustedSubtotal - manualDiscount - membershipDiscountVnd - memCredit), Math.round(input.packageCreditVnd ?? 0));

  // Voucher discount
  let voucherDiscountVnd = 0;
  if (input.voucherCode) {
    const v = DEMO_VOUCHERS[input.voucherCode.trim().toUpperCase()];
    if (v && adjustedSubtotal >= v.minSubtotalVnd) {
      const rawV = v.fixedVnd ? v.fixedVnd : Math.round((adjustedSubtotal * (v.percent ?? 0)) / 100);
      voucherDiscountVnd = Math.min(v.maxDiscountVnd, rawV, Math.max(0, adjustedSubtotal - manualDiscount - membershipDiscountVnd - memCredit - pkgCredit));
      if (voucherDiscountVnd > 0) {
        adjustments.push({ code: `VOUCHER_${input.voucherCode.toUpperCase()}`, label: v.label, amountVnd: -voucherDiscountVnd });
      }
    }
  }

  const totalDiscounts = manualDiscount + membershipDiscountVnd + voucherDiscountVnd;
  const taxableBaseVnd = Math.max(0, adjustedSubtotal - totalDiscounts - memCredit - pkgCredit);
  const taxPercent = venue?.taxPercent ?? 8;
  const taxAmountVnd = Math.round((taxableBaseVnd * taxPercent) / 100);
  const serviceFeeVnd = input.itemType === 'FOOD_BEVERAGE' || input.itemType === 'RESTAURANT_TABLE' ? Math.round(taxableBaseVnd * 0.05) : 0;
  const netTotalVnd = taxableBaseVnd + taxAmountVnd + serviceFeeVnd;

  const depositResolved = resolveHierarchicalDepositPolicy({
    service: catalogService,
    businessUnitId: input.businessUnitId,
    venueId: input.venueId,
    itemType: input.itemType,
    rules: ms.release03?.depositRules,
  });

  const advanceDepositRequiredVnd = computeAdvanceFromPolicy(netTotalVnd, depositResolved.policy);
  const securityDepositRequiredVnd = depositResolved.securityDepositVnd * input.quantity;
  const cancellationFeeEstimateVnd = Math.round(
    (advanceDepositRequiredVnd * (100 - Math.max(0, Math.min(100, depositResolved.policy.refundPercentWithinWindow)))) / 100
  );

  return {
    ok: true,
    issues: [],
    quote: {
      lineId: input.id ?? `ln-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemType: input.itemType,
      venueId: input.venueId,
      businessUnitId: input.businessUnitId,
      refId: input.refId,
      title: catalogService?.name ?? catalogPackage?.name ?? input.title.trim(),
      quantity: input.quantity,
      unitBasePriceVnd,
      variantDeltaVnd,
      addonsTotalVnd,
      grossSubtotalVnd: adjustedSubtotal,
      adjustments,
      discountVnd: manualDiscount,
      voucherDiscountVnd,
      membershipDiscountVnd: membershipDiscountVnd + memCredit,
      packageCreditAppliedVnd: pkgCredit,
      taxableBaseVnd,
      taxPercent,
      taxAmountVnd,
      serviceFeeVnd,
      netTotalVnd,
      advanceDepositRequiredVnd,
      securityDepositRequiredVnd,
      depositPolicyLevel: depositResolved.level,
      cancellationFeeEstimateVnd,
      durationMinutes,
    },
  };
}

/**
 * Validates booking items for forged resource IDs, ownership, duration vs timestamps,
 * unauthorized discounts, NaN/negative values, and internal resource overlaps.
 */
export function validateMultiServiceBookingItemsV3(
  venueId: string,
  items: ServiceBookingItem[],
  ms: MultiServiceDatabase
): { ok: boolean; issues: BookingValidationIssue[] } {
  const issues: BookingValidationIssue[] = [];
  const venue = ms.venues.find((v) => v.id === venueId);
  if (!venue) return { ok: false, issues: [{ code: 'FORGED_RESOURCE', field: 'venueId', message: `Venue ${venueId} not found.` }] };
  if (!venue.active) return { ok: false, issues: [{ code: 'INACTIVE_VENUE', field: 'venueId', message: `Venue ${venue.name} is inactive.` }] };

  const resourceMap = new Map(ms.resources.map((r) => [r.id, r]));

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const srv = ms.services.find((s) => s.id === item.serviceId && s.venueId === venueId);
    if (!srv) {
      issues.push({ code: 'FORGED_RESOURCE', field: `items[${i}].serviceId`, message: `Service ${item.serviceId} does not belong to venue ${venue.name}.` });
      continue;
    }
    if (!srv.active) {
      issues.push({ code: 'INACTIVE_SERVICE', field: `items[${i}].serviceId`, message: `Service ${srv.name} is inactive.` });
    }
    if (!isFiniteNonNegative(item.discountAllocatedVnd)) {
      issues.push({ code: 'UNAUTHORIZED_DISCOUNT', field: `items[${i}].discountAllocatedVnd`, message: `Invalid discount value on ${srv.name}.` });
    } else if (item.discountAllocatedVnd > item.priceSnapshotVnd && item.priceSnapshotVnd > 0) {
      issues.push({ code: 'UNAUTHORIZED_DISCOUNT', field: `items[${i}].discountAllocatedVnd`, message: `Discount exceeds price snapshot on ${srv.name}.` });
    }
    if (!isValidIso(item.startAt) || !isValidIso(item.endAt) || Date.parse(item.endAt) <= Date.parse(item.startAt)) {
      issues.push({ code: 'INVALID_TIMESTAMP', field: `items[${i}]`, message: `Invalid start/end timestamps for ${srv.name}.` });
    } else {
      const actualDur = Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
      if (item.durationMinutes > 0 && Math.abs(actualDur - item.durationMinutes) > 1) {
        issues.push({
          code: 'DURATION_MISMATCH',
          field: `items[${i}].durationMinutes`,
          message: `Duration ${item.durationMinutes}m mismatches start-end span ${actualDur}m on ${srv.name}.`,
        });
      }
    }

    // Validate all referenced physical resources belong to this venue & are active
    const allRefIds = [
      ...item.assignedStaffIds,
      ...(item.assignedRoomId ? [item.assignedRoomId] : []),
      ...item.assignedBedIds,
      ...item.assignedEquipmentIds,
    ];
    for (const rid of allRefIds) {
      const res = resourceMap.get(rid);
      if (!res || res.venueId !== venueId || !res.active) {
        issues.push({
          code: 'FORGED_RESOURCE',
          field: `items[${i}].resource`,
          message: `Resource ${rid} is forged, inactive, or belongs to a different venue.`,
        });
      }
    }

    // Validate internal resource overlaps across items inside the SAME booking
    for (let j = i + 1; j < items.length; j++) {
      const other = items[j];
      if (!isValidIso(item.startAt) || !isValidIso(item.endAt) || !isValidIso(other.startAt) || !isValidIso(other.endAt)) continue;
      const aS = Date.parse(item.prepStartAt || item.startAt);
      const aE = Date.parse(item.cleanEndAt || item.endAt);
      const bS = Date.parse(other.prepStartAt || other.startAt);
      const bE = Date.parse(other.cleanEndAt || other.endAt);
      if (aS < bE && bS < aE) {
        const staffHit = item.assignedStaffIds.find((id) => other.assignedStaffIds.includes(id));
        if (staffHit) {
          issues.push({ code: 'INTERNAL_CONFLICT', message: `Internal conflict: staff ${staffHit} double-assigned between ${item.serviceName} and ${other.serviceName}.` });
        }
        if (item.assignedRoomId && other.assignedRoomId && item.assignedRoomId === other.assignedRoomId) {
          const sameParticipant = item.participantId === other.participantId;
          if (!sameParticipant || !srv.allowParallelDefault) {
            issues.push({ code: 'INTERNAL_CONFLICT', message: `Internal conflict: room ${item.assignedRoomId} double-assigned.` });
          }
        }
        const eqHit = item.assignedEquipmentIds.find((id) => other.assignedEquipmentIds.includes(id));
        if (eqHit) {
          issues.push({ code: 'INTERNAL_CONFLICT', message: `Internal conflict: equipment ${eqHit} double-assigned.` });
        }
      }
    }
  }

  return { ok: issues.length === 0, issues };
}

/**
 * Validates refund eligibility: never allow refund exceeding eligible cash collected.
 */
export function validateRefundCap(
  line: Pick<V3TransactionLineItem, 'paidAmountVnd' | 'refundedAmountVnd' | 'securityDepositHeldVnd' | 'securityDepositRefundedVnd'>,
  requestedRefundVnd: number,
  requestedSecurityRefundVnd = 0
): { ok: boolean; maxRefundVnd: number; maxSecurityRefundVnd: number; issue?: BookingValidationIssue } {
  const maxRefundVnd = Math.max(0, Math.round(line.paidAmountVnd - line.refundedAmountVnd));
  const maxSecurityRefundVnd = Math.max(0, Math.round(line.securityDepositHeldVnd - line.securityDepositRefundedVnd));

  if (!isFiniteNonNegative(requestedRefundVnd) || !isFiniteNonNegative(requestedSecurityRefundVnd)) {
    return {
      ok: false,
      maxRefundVnd,
      maxSecurityRefundVnd,
      issue: { code: 'INVALID_NUMBER', message: 'Refund amount must be a finite non-negative number.' },
    };
  }
  if (Math.round(requestedRefundVnd) > maxRefundVnd) {
    return {
      ok: false,
      maxRefundVnd,
      maxSecurityRefundVnd,
      issue: {
        code: 'OVER_REFUND',
        message: `Requested refund (${Math.round(requestedRefundVnd)}) exceeds eligible paid balance (${maxRefundVnd}).`,
      },
    };
  }
  if (Math.round(requestedSecurityRefundVnd) > maxSecurityRefundVnd) {
    return {
      ok: false,
      maxRefundVnd,
      maxSecurityRefundVnd,
      issue: {
        code: 'OVER_REFUND',
        message: `Requested deposit refund (${Math.round(requestedSecurityRefundVnd)}) exceeds held security deposit (${maxSecurityRefundVnd}).`,
      },
    };
  }
  return { ok: true, maxRefundVnd, maxSecurityRefundVnd };
}
