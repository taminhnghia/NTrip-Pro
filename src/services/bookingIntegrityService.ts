import type {
  CheckoutChildOrder,
  DepositPolicyConfig,
  TransactionJournalEntry,
  UniversalCartItem,
  UniversalCheckoutOrder,
} from '../types/release02';
import type {
  MultiServiceBooking,
  MultiServiceDatabase,
  ServiceBookingItem,
  StaffCommissionEntry,
  UniversalService,
} from '../types/multiService';
import { createStableId, generateDynamicBookingNumber } from '../utils/timezone';

export const DEFAULT_DEPOSIT_POLICY: DepositPolicyConfig = {
  mode: 'PERCENT',
  percent: 20,
  refundable: true,
  freeCancelHoursBefore: 4,
  refundPercentWithinWindow: 50,
};

/**
 * Recalculates canonical item price directly from the catalog service + variant + add-ons.
 * Rejects tampered client-submitted totals.
 */
export function calculateCanonicalItemPrice(
  service: UniversalService,
  variantId?: string,
  addonIds: string[] = []
): { ok: boolean; priceVnd: number; durationMinutes: number; error?: string } {
  if (!service.active) {
    return { ok: false, priceVnd: 0, durationMinutes: 0, error: `Service ${service.name} is inactive.` };
  }

  let basePrice = service.basePriceVnd;
  let duration = service.standardDurationMinutes;

  if (variantId) {
    const variant = service.variants.find((v) => v.id === variantId);
    if (!variant) {
      return { ok: false, priceVnd: 0, durationMinutes: 0, error: `Unknown variant ${variantId} for ${service.name}.` };
    }
    basePrice = variant.priceVnd;
    duration = variant.durationMinutes;
  }

  for (const aid of addonIds) {
    const addon = service.addons.find((a) => a.id === aid);
    if (!addon) {
      return { ok: false, priceVnd: 0, durationMinutes: 0, error: `Unknown addon ${aid} for ${service.name}.` };
    }
    basePrice += addon.priceVnd;
    duration += addon.extraMinutes;
  }

  return { ok: true, priceVnd: Math.round(basePrice), durationMinutes: duration };
}

/**
 * Computes required deposit using configurable policy (PERCENT, FIXED, or NONE).
 */
export function calculateRequiredDeposit(totalVnd: number, policy?: DepositPolicyConfig): number {
  const effective = policy ?? DEFAULT_DEPOSIT_POLICY;
  if (effective.mode === 'NONE' || totalVnd <= 0) return 0;
  if (effective.mode === 'FIXED') {
    return Math.min(Math.round(totalVnd), Math.max(0, Math.round(effective.fixedVnd ?? 0)));
  }
  const pct = Math.max(0, Math.min(100, effective.percent ?? 20));
  return Math.round((totalVnd * pct) / 100);
}

/**
 * Computes eligible refund amount for a cancelled item based on cancellation lead time.
 */
export function calculateCancellationRefund(
  item: ServiceBookingItem,
  policy?: DepositPolicyConfig,
  nowIso?: string
): { refundVnd: number; fullRefund: boolean; hoursBefore: number } {
  const effective = policy ?? DEFAULT_DEPOSIT_POLICY;
  const nowMs = new Date(nowIso ?? new Date().toISOString()).getTime();
  const startMs = new Date(item.startAt).getTime();
  const hoursBefore = (startMs - nowMs) / (3600 * 1000);
  if (hoursBefore >= effective.freeCancelHoursBefore) {
    return { refundVnd: Math.round(item.netPriceVnd), fullRefund: true, hoursBefore };
  }
  const pct = Math.max(0, Math.min(100, effective.refundPercentWithinWindow));
  return {
    refundVnd: Math.round((item.netPriceVnd * pct) / 100),
    fullRefund: false,
    hoursBefore,
  };
}

/**
 * Reverses posted staff commissions idempotently when an eligible service item is refunded/cancelled.
 */
export function reverseServiceItemCommissionsIdempotent(
  bookingId: string,
  bookingItemId: string,
  existingLedger: StaffCommissionEntry[],
  reason: string
): { entries: StaffCommissionEntry[]; skippedDuplicate: boolean } {
  const originals = existingLedger.filter(
    (e) => e.bookingItemId === bookingItemId && e.kind !== 'REVERSAL'
  );
  const reversals: StaffCommissionEntry[] = [];
  let skippedDuplicate = false;

  for (const orig of originals) {
    const revKey = `rev-${orig.idempotencyKey}`;
    if (existingLedger.some((e) => e.idempotencyKey === revKey)) {
      skippedDuplicate = true;
      continue;
    }
    reversals.push({
      id: createStableId('screv'),
      idempotencyKey: revKey,
      bookingId,
      bookingItemId,
      staffId: orig.staffId,
      staffName: orig.staffName,
      businessUnitId: orig.businessUnitId,
      kind: 'REVERSAL',
      amountVnd: -Math.abs(orig.amountVnd),
      note: `Commission reversal (${reason}): ${orig.note}`,
      createdAt: new Date().toISOString(),
    });
  }

  return { entries: reversals, skippedDuplicate };
}

/**
 * Creates a recoverable transaction journal entry for every committed/rejected local mutation.
 */
export function createJournalEntry(params: {
  idempotencyKey?: string;
  operation: string;
  entityType: string;
  entityId: string;
  revisionBefore: number;
  revisionAfter: number;
  actorName: string;
  status: TransactionJournalEntry['status'];
  summary: string;
}): TransactionJournalEntry {
  return {
    id: createStableId('jrn'),
    ...params,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Financial reconciliation check across Multi-Service bookings, deposits, refunds, and commissions.
 */
export function runMultiServiceReconciliation(ms: MultiServiceDatabase): {
  totalBookings: number;
  earnedServiceRevenueVnd: number;
  retailRevenueVnd: number;
  refundableDepositsHeldVnd: number;
  totalRefundsIssuedVnd: number;
  netCommissionPostedVnd: number;
  duplicateIdempotencyKeys: string[];
  balanced: boolean;
} {
  let earnedServiceRevenueVnd = 0;
  let retailRevenueVnd = 0;
  let refundableDepositsHeldVnd = 0;
  let totalRefundsIssuedVnd = 0;

  const seenKeys = new Set<string>();
  const duplicateIdempotencyKeys: string[] = [];

  for (const bk of ms.bookings) {
    if (bk.idempotencyKey) {
      if (seenKeys.has(bk.idempotencyKey)) duplicateIdempotencyKeys.push(bk.idempotencyKey);
      seenKeys.add(bk.idempotencyKey);
    }
    if (bk.status !== 'CANCELLED') {
      refundableDepositsHeldVnd += Math.round(bk.depositCollectedVnd);
    }
    totalRefundsIssuedVnd += Math.round(bk.refundedAmountVnd ?? 0);
    for (const item of bk.items) {
      if (item.fulfillmentStatus !== 'CANCELLED' && item.fulfillmentStatus !== 'NO_SHOW') {
        earnedServiceRevenueVnd += Math.round(item.netPriceVnd);
      }
    }
    for (const addon of bk.retailAddons) {
      retailRevenueVnd += Math.round(addon.totalVnd);
    }
  }

  const commSeen = new Set<string>();
  let netCommissionPostedVnd = 0;
  for (const c of ms.commissionLedger) {
    if (commSeen.has(c.idempotencyKey)) duplicateIdempotencyKeys.push(c.idempotencyKey);
    commSeen.add(c.idempotencyKey);
    netCommissionPostedVnd += Math.round(c.amountVnd);
  }

  return {
    totalBookings: ms.bookings.length,
    earnedServiceRevenueVnd,
    retailRevenueVnd,
    refundableDepositsHeldVnd,
    totalRefundsIssuedVnd,
    netCommissionPostedVnd,
    duplicateIdempotencyKeys,
    balanced: duplicateIdempotencyKeys.length === 0,
  };
}

/**
 * Multi-venue universal checkout:
 * Splits items honestly by venue into independent child orders (never claims atomic cross-venue commit).
 */
export function buildMultiVenueCheckoutOrder(params: {
  items: UniversalCartItem[];
  customerName: string;
  customerPhone: string;
  idempotencyKey: string;
  existingOrders: UniversalCheckoutOrder[];
  sequenceBase?: number;
}): { ok: boolean; order?: UniversalCheckoutOrder; error?: string; duplicate?: boolean } {
  if (!params.customerName.trim()) {
    return { ok: false, error: 'Customer name is required.' };
  }
  if (params.items.length === 0) {
    return { ok: false, error: 'Cart is empty.' };
  }
  if (params.existingOrders.some((o) => o.idempotencyKey === params.idempotencyKey)) {
    return { ok: false, duplicate: true, error: `Duplicate checkout blocked (${params.idempotencyKey}).` };
  }

  const byVenue = new Map<string, UniversalCartItem[]>();
  for (const item of params.items) {
    if (item.quantity <= 0 || item.unitPriceVnd < 0) {
      return { ok: false, error: `Invalid quantity or price for item ${item.title}.` };
    }
    const list = byVenue.get(item.venueId) ?? [];
    list.push(item);
    byVenue.set(item.venueId, list);
  }

  const now = new Date().toISOString();
  const childOrders: CheckoutChildOrder[] = [];
  let seq = (params.sequenceBase ?? params.existingOrders.length) + 1;

  for (const [venueId, groupItems] of byVenue.entries()) {
    const subtotalVnd = groupItems.reduce((s, i) => s + Math.round(i.unitPriceVnd * i.quantity), 0);
    const depositRequiredVnd = groupItems.reduce(
      (s, i) => s + Math.round(i.refundableDepositVnd ?? i.unitPriceVnd * i.quantity * 0.2),
      0
    );
    childOrders.push({
      id: createStableId('co'),
      venueId,
      venueName: groupItems[0].venueName,
      orderNumber: generateDynamicBookingNumber(seq++, now),
      items: groupItems,
      subtotalVnd,
      depositRequiredVnd,
      status: 'CONFIRMED_DEMO',
      note: 'Independent venue fulfillment group (simulated DEMO confirmation).',
      createdAt: now,
    });
  }

  const grandTotalVnd = childOrders.reduce((s, c) => s + c.subtotalVnd, 0);
  const totalDepositVnd = childOrders.reduce((s, c) => s + c.depositRequiredVnd, 0);

  return {
    ok: true,
    order: {
      id: createStableId('uco'),
      idempotencyKey: params.idempotencyKey,
      customerName: params.customerName.trim(),
      customerPhone: params.customerPhone.trim(),
      childOrders,
      grandTotalVnd,
      totalDepositVnd,
      atomicAcrossVenues: false,
      createdAt: now,
    },
  };
}

/**
 * Validates that a candidate booking allocation has no conflicts with existing confirmed bookings or active holds.
 */
export function hasResourceOverlapConflict(
  candidateItems: ServiceBookingItem[],
  existingBookings: MultiServiceBooking[],
  ignoreBookingId?: string,
  nowIso?: string
): { hasConflict: boolean; reason?: string } {
  const nowMs = new Date(nowIso ?? new Date().toISOString()).getTime();
  const overlaps = (aS: string, aE: string, bS: string, bE: string) =>
    new Date(aS).getTime() < new Date(bE).getTime() && new Date(bS).getTime() < new Date(aE).getTime();

  for (const bk of existingBookings) {
    if (bk.id === ignoreBookingId) continue;
    if (bk.status === 'CANCELLED' || bk.status === 'NO_SHOW') continue;
    if ((bk.status === 'HOLD' || bk.status === 'HELD') && bk.holdExpiresAt && new Date(bk.holdExpiresAt).getTime() <= nowMs) {
      continue;
    }
    for (const ex of bk.items) {
      if (ex.fulfillmentStatus === 'CANCELLED' || ex.fulfillmentStatus === 'NO_SHOW') continue;
      const exS = ex.prepStartAt || ex.startAt;
      const exE = ex.cleanEndAt || ex.endAt;
      for (const cand of candidateItems) {
        const cS = cand.prepStartAt || cand.startAt;
        const cE = cand.cleanEndAt || cand.endAt;
        if (!overlaps(cS, cE, exS, exE)) continue;

        const staffHit = cand.assignedStaffIds.find((id) => ex.assignedStaffIds.includes(id));
        if (staffHit) return { hasConflict: true, reason: `Staff ${staffHit} already booked by ${bk.bookingNumber}.` };
        if (cand.assignedRoomId && ex.assignedRoomId && cand.assignedRoomId === ex.assignedRoomId) {
          return { hasConflict: true, reason: `Room ${cand.assignedRoomId} already occupied by ${bk.bookingNumber}.` };
        }
        const bedHit = cand.assignedBedIds.find((id) => ex.assignedBedIds.includes(id));
        if (bedHit) return { hasConflict: true, reason: `Bed ${bedHit} already occupied by ${bk.bookingNumber}.` };
        const eqHit = cand.assignedEquipmentIds.find((id) => ex.assignedEquipmentIds.includes(id));
        if (eqHit) return { hasConflict: true, reason: `Equipment ${eqHit} already reserved by ${bk.bookingNumber}.` };
      }
    }
  }
  return { hasConflict: false };
}
