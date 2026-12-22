import type { MultiServiceDatabase, MultiServiceBooking, ServiceBookingItem } from '../types/multiService';
import type {
  BookingValidationIssue,
  CanonicalItemType15,
  CanonicalLedgerEntry,
  V3OrderLifecycleStatus,
  V3RefundRecord,
  V3SupplierOrder,
  V3TransactionLineItem,
  V3TransactionOrder,
} from '../types/release03';
import type { UniversalCartItem } from '../types/release02';
import { createStableId, generateDynamicBookingNumber } from '../utils/timezone';
import { hasResourceOverlapConflict } from './bookingIntegrityService';
import { postLineFulfilledLedger, postOrderCreatedLedger, postRefundLedger } from './financialIntegrityV3';
import { calculateCanonicalQuoteV3, type QuoteInputItem, validateRefundCap } from './pricingValidationV3';

export interface CanonicalItemAdapter {
  itemType: CanonicalItemType15;
  adapterKey: string;
  requiresSchedule: boolean;
  requiresDepositCheck: boolean;
  defaultHoldMinutes: number;
  label: string;
}

export const CANONICAL_ITEM_ADAPTERS_15: Record<CanonicalItemType15, CanonicalItemAdapter> = {
  PHYSICAL_PRODUCT: { itemType: 'PHYSICAL_PRODUCT', adapterKey: 'ADAPTER_RETAIL_PRODUCT', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 30, label: 'Physical Product' },
  FOOD_BEVERAGE: { itemType: 'FOOD_BEVERAGE', adapterKey: 'ADAPTER_FNB_ORDER', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 15, label: 'Food & Beverage' },
  SCHEDULED_SERVICE: { itemType: 'SCHEDULED_SERVICE', adapterKey: 'ADAPTER_SCHEDULED_SERVICE', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 15, label: 'Scheduled Service' },
  RESTAURANT_TABLE: { itemType: 'RESTAURANT_TABLE', adapterKey: 'ADAPTER_TABLE_RESERVATION', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 15, label: 'Restaurant Table' },
  ACCOMMODATION: { itemType: 'ACCOMMODATION', adapterKey: 'ADAPTER_PMS_ACCOMMODATION', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 30, label: 'Accommodation' },
  VEHICLE_RENTAL: { itemType: 'VEHICLE_RENTAL', adapterKey: 'ADAPTER_MOBILITY_VEHICLE', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 20, label: 'Vehicle Rental' },
  EQUIPMENT_RENTAL: { itemType: 'EQUIPMENT_RENTAL', adapterKey: 'ADAPTER_EQUIPMENT_RENTAL', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 20, label: 'Equipment Rental' },
  TOUR: { itemType: 'TOUR', adapterKey: 'ADAPTER_TOUR_DEPARTURE', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 20, label: 'Tour' },
  TICKET: { itemType: 'TICKET', adapterKey: 'ADAPTER_ATTRACTION_TICKET', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 15, label: 'Ticket' },
  WORKSHOP: { itemType: 'WORKSHOP', adapterKey: 'ADAPTER_WORKSHOP_SESSION', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 15, label: 'Workshop' },
  SPORTS_COURT: { itemType: 'SPORTS_COURT', adapterKey: 'ADAPTER_SPORTS_COURT', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 15, label: 'Sports Court' },
  EVENT_BOOKING: { itemType: 'EVENT_BOOKING', adapterKey: 'ADAPTER_EVENT_HALL', requiresSchedule: true, requiresDepositCheck: true, defaultHoldMinutes: 60, label: 'Event Booking' },
  MEMBERSHIP: { itemType: 'MEMBERSHIP', adapterKey: 'ADAPTER_MEMBERSHIP_PLAN', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 30, label: 'Membership' },
  SERVICE_PACKAGE: { itemType: 'SERVICE_PACKAGE', adapterKey: 'ADAPTER_SERVICE_PACKAGE', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 30, label: 'Service Package' },
  GIFT_VOUCHER: { itemType: 'GIFT_VOUCHER', adapterKey: 'ADAPTER_GIFT_VOUCHER', requiresSchedule: false, requiresDepositCheck: false, defaultHoldMinutes: 30, label: 'Gift Voucher' },
};

export function mapCartKindToCanonicalType(kind: UniversalCartItem['kind'] | string): CanonicalItemType15 {
  switch (kind) {
    case 'PHYSICAL_PRODUCT': return 'PHYSICAL_PRODUCT';
    case 'FOOD_BEVERAGE': return 'FOOD_BEVERAGE';
    case 'SCHEDULED_SERVICE': return 'SCHEDULED_SERVICE';
    case 'RESTAURANT_TABLE': return 'RESTAURANT_TABLE';
    case 'ACCOMMODATION': return 'ACCOMMODATION';
    case 'VEHICLE_RENTAL': return 'VEHICLE_RENTAL';
    case 'EQUIPMENT_RENTAL': return 'EQUIPMENT_RENTAL';
    case 'TOUR': return 'TOUR';
    case 'TICKET': return 'TICKET';
    case 'WORKSHOP': return 'WORKSHOP';
    case 'SPORTS_COURT': return 'SPORTS_COURT';
    case 'EVENT_BOOKING': return 'EVENT_BOOKING';
    case 'MEMBERSHIP':
    case 'MEMBERSHIP_CREDIT': return 'MEMBERSHIP';
    case 'SERVICE_PACKAGE': return 'SERVICE_PACKAGE';
    case 'GIFT_VOUCHER': return 'GIFT_VOUCHER';
    default: return 'SCHEDULED_SERVICE';
  }
}

export function computeOrderPayloadFingerprint(input: {
  mode: string;
  customerPhone: string;
  voucherCode?: string;
  items: Array<{ venueId: string; refId: string; quantity: number; itemType: string; variantId?: string }>;
}): string {
  const normItems = input.items
    .map((i) => `${i.venueId}|${i.refId}|${i.itemType}|${i.variantId ?? ''}|${i.quantity}`)
    .sort()
    .join(';');
  return `${input.mode}::${input.customerPhone.trim()}::${(input.voucherCode ?? '').trim().toUpperCase()}::${normItems}`;
}

const TERMINAL_UNFULFILLED = new Set<V3OrderLifecycleStatus>(['CANCELLED', 'REFUNDED', 'REJECTED', 'EXPIRED']);

export function deriveOrderStatusFromSuppliers(supplierOrders: V3SupplierOrder[]): V3OrderLifecycleStatus {
  if (supplierOrders.length === 0) return 'DRAFT';
  const statuses = supplierOrders.map((s) => s.status);
  if (statuses.every((s) => s === 'REFUNDED')) return 'REFUNDED';
  if (statuses.every((s) => s === 'CANCELLED')) return 'CANCELLED';
  if (statuses.every((s) => s === 'REJECTED')) return 'REJECTED';
  if (statuses.every((s) => s === 'EXPIRED')) return 'EXPIRED';
  if (statuses.every((s) => s === 'FULFILLED')) return 'FULFILLED';
  if (statuses.every((s) => s === 'CONFIRMED' || s === 'FULFILLED')) return 'CONFIRMED';
  if (statuses.every((s) => s === 'HELD')) return 'HELD';
  if (statuses.every((s) => s === 'QUOTED')) return 'QUOTED';
  if (statuses.some((s) => s === 'CONFIRMED' || s === 'FULFILLED')) return 'PARTIALLY_CONFIRMED';
  if (statuses.some((s) => s === 'PENDING_CONFIRMATION')) return 'PENDING_CONFIRMATION';
  if (statuses.some((s) => s === 'HELD')) return 'HELD';
  // Mixed terminal states (never mistakenly return QUOTED!)
  if (statuses.every((s) => TERMINAL_UNFULFILLED.has(s))) {
    if (statuses.some((s) => s === 'REFUNDED')) return 'REFUNDED';
    if (statuses.some((s) => s === 'CANCELLED')) return 'CANCELLED';
    if (statuses.some((s) => s === 'EXPIRED')) return 'EXPIRED';
    return 'REJECTED';
  }
  return 'QUOTED';
}

export function deriveSupplierOrderStatus(lines: V3TransactionLineItem[]): V3OrderLifecycleStatus {
  if (lines.length === 0) return 'DRAFT';
  const statuses = lines.map((l) => l.status);
  if (statuses.every((s) => s === 'REFUNDED')) return 'REFUNDED';
  if (statuses.every((s) => s === 'CANCELLED')) return 'CANCELLED';
  if (statuses.every((s) => s === 'REJECTED')) return 'REJECTED';
  if (statuses.every((s) => s === 'EXPIRED')) return 'EXPIRED';
  if (statuses.every((s) => s === 'FULFILLED')) return 'FULFILLED';
  if (statuses.every((s) => s === 'CONFIRMED' || s === 'FULFILLED')) return 'CONFIRMED';
  if (statuses.every((s) => s === 'HELD')) return 'HELD';
  if (statuses.every((s) => s === 'QUOTED')) return 'QUOTED';
  if (statuses.some((s) => s === 'CONFIRMED' || s === 'FULFILLED')) return 'PARTIALLY_CONFIRMED';
  if (statuses.some((s) => s === 'PENDING_CONFIRMATION')) return 'PENDING_CONFIRMATION';
  if (statuses.some((s) => s === 'HELD')) return 'HELD';
  if (statuses.every((s) => TERMINAL_UNFULFILLED.has(s))) {
    if (statuses.some((s) => s === 'REFUNDED')) return 'REFUNDED';
    if (statuses.some((s) => s === 'CANCELLED')) return 'CANCELLED';
    if (statuses.some((s) => s === 'EXPIRED')) return 'EXPIRED';
    return 'REJECTED';
  }
  return 'REJECTED';
}

export interface OrchestrateV3OrderInput {
  items: QuoteInputItem[];
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerGroup?: V3TransactionOrder['customerGroup'];
  voucherCode?: string;
  referralCode?: string;
  isGuestCheckout?: boolean;
  idempotencyKey: string;
  mode: 'QUOTE' | 'HOLD' | 'CONFIRM';
  simulateSupplierRejectVenueIds?: string[];
  collectAdvanceNow?: boolean;
  collectSecurityDepositNow?: boolean;
  nowIso?: string;
  platformFeeRatePercent?: number;
}

export interface OrchestrateV3OrderResult {
  ok: boolean;
  idempotentReplay?: boolean;
  order?: V3TransactionOrder;
  ledgerEntries: CanonicalLedgerEntry[];
  createdBookings: MultiServiceBooking[];
  issues: BookingValidationIssue[];
}

/**
 * UNIVERSAL TRANSACTION ENGINE V3
 * - Recalculates EVERY financial value via PricingValidationV3 (zero client trust).
 * - Returns existing successful order on legitimate retry with identical idempotencyKey.
 * - Orchestrates independent per-venue supplier orders honestly (atomicAcrossSuppliers: false).
 * - Supports partial supplier confirmation & rejection without claiming distributed atomicity.
 * - Creates real MultiServiceBooking records for confirmed SCHEDULED_SERVICE catalog items.
 * - Posts immutable canonical ledger entries separating earned, deferred, advance & security deposits.
 */
export function orchestrateV3Order(
  input: OrchestrateV3OrderInput,
  ms: MultiServiceDatabase
): OrchestrateV3OrderResult {
  const existingOrders = ms.release03?.v3Orders ?? [];
  const payloadFingerprint = computeOrderPayloadFingerprint({
    mode: input.mode,
    customerPhone: input.customerPhone ?? '',
    voucherCode: input.voucherCode,
    items: input.items ?? [],
  });
  const existingByKey = existingOrders.find((o) => o.idempotencyKey === input.idempotencyKey);
  if (existingByKey) {
    if (existingByKey.payloadFingerprint && existingByKey.payloadFingerprint !== payloadFingerprint) {
      return {
        ok: false,
        ledgerEntries: [],
        createdBookings: [],
        issues: [{
          code: 'IDEMPOTENCY_CONFLICT',
          field: 'idempotencyKey',
          message: `Idempotency key "${input.idempotencyKey}" was already used with a different request payload.`,
        }],
      };
    }
    return {
      ok: true,
      idempotentReplay: true,
      order: existingByKey,
      ledgerEntries: [],
      createdBookings: [],
      issues: [],
    };
  }

  const issues: BookingValidationIssue[] = [];
  if (!input.customerName || !input.customerName.trim()) {
    issues.push({ code: 'MISSING_FIELD', field: 'customerName', message: 'Customer name is required.' });
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    issues.push({ code: 'MISSING_FIELD', field: 'items', message: 'At least one item is required.' });
  }
  if (issues.length > 0) {
    return { ok: false, ledgerEntries: [], createdBookings: [], issues };
  }

  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const rejectSet = new Set(input.simulateSupplierRejectVenueIds ?? []);
  const orderId = createStableId('v3o');
  const orderNumber = `V3-${generateDynamicBookingNumber(existingOrders.length + 1, nowIso)}`;

  // 1) Recalculate canonical quotes for every item (zero client trust)
  const quotedByVenue = new Map<string, { venueName: string; lines: V3TransactionLineItem[] }>();
  let minHoldMin = 30;

  for (let i = 0; i < input.items.length; i++) {
    const rawItem = {
      ...input.items[i],
      customerGroup: input.items[i].customerGroup ?? input.customerGroup,
      voucherCode: input.items[i].voucherCode ?? input.voucherCode,
    };
    const quoteRes = calculateCanonicalQuoteV3(rawItem, ms);
    if (!quoteRes.ok || !quoteRes.quote) {
      return { ok: false, ledgerEntries: [], createdBookings: [], issues: quoteRes.issues };
    }
    const adapter = CANONICAL_ITEM_ADAPTERS_15[rawItem.itemType];
    minHoldMin = Math.min(minHoldMin, adapter.defaultHoldMinutes);
    const venue = ms.venues.find((v) => v.id === rawItem.venueId)!;

    let lineStatus: V3OrderLifecycleStatus =
      input.mode === 'QUOTE' ? 'QUOTED' : input.mode === 'HOLD' ? 'HELD' : 'CONFIRMED';
    let statusReason: string | undefined;

    if (input.mode === 'CONFIRM' && rejectSet.has(rawItem.venueId)) {
      lineStatus = 'REJECTED';
      statusReason = `Supplier ${venue.name} rejected fulfillment in multi-venue orchestration.`;
    }

    const collectAdv = input.mode === 'CONFIRM' && lineStatus === 'CONFIRMED' && (input.collectAdvanceNow ?? true);
    const collectSec = input.mode === 'CONFIRM' && lineStatus === 'CONFIRMED' && (input.collectSecurityDepositNow ?? true);

    const line: V3TransactionLineItem = {
      id: quoteRes.quote.lineId || createStableId('v3l'),
      itemType: rawItem.itemType,
      adapterKey: adapter.adapterKey,
      venueId: venue.id,
      venueName: venue.name,
      businessUnitId: rawItem.businessUnitId,
      refId: rawItem.refId,
      variantId: rawItem.variantId,
      addonIds: rawItem.addonIds,
      title: quoteRes.quote.title,
      participantName: rawItem.participantName,
      quantity: rawItem.quantity,
      scheduledStartAt: rawItem.scheduledStartAt,
      scheduledEndAt: rawItem.scheduledEndAt,
      durationMinutes: quoteRes.quote.durationMinutes,
      metadata: rawItem.metadata,
      quote: quoteRes.quote,
      status: lineStatus,
      statusReason,
      paidAmountVnd: collectAdv ? quoteRes.quote.advanceDepositRequiredVnd : 0,
      refundedAmountVnd: 0,
      securityDepositHeldVnd: collectSec ? quoteRes.quote.securityDepositRequiredVnd : 0,
      securityDepositRefundedVnd: 0,
      updatedAt: nowIso,
    };

    const group = quotedByVenue.get(venue.id) ?? { venueName: venue.name, lines: [] };
    group.lines.push(line);
    quotedByVenue.set(venue.id, group);
  }

  // 2) Create independent supplier orders & real MultiServiceBooking records for scheduled services
  const createdBookings: MultiServiceBooking[] = [];
  const supplierOrders: V3SupplierOrder[] = [];
  const holdExpiresAt =
    input.mode === 'HOLD' ? new Date(nowMs + minHoldMin * 60 * 1000).toISOString() : undefined;

  let seq = existingOrders.length + ms.bookings.length + 1;

  for (const [venueId, group] of quotedByVenue.entries()) {
    const soId = createStableId('v3so');
    const soNumber = generateDynamicBookingNumber(seq++, nowIso);

    // Bridge confirmed scheduled service lines into real persisted MultiServiceBooking records
    const confirmedServiceLines = group.lines.filter(
      (l) =>
        l.status === 'CONFIRMED' &&
        l.itemType === 'SCHEDULED_SERVICE' &&
        ms.services.some((s) => s.id === l.refId && s.venueId === venueId)
    );

    if (confirmedServiceLines.length > 0) {
      const bookingId = createStableId('msb');
      const bkItems: ServiceBookingItem[] = confirmedServiceLines.map((l, idx) => {
        const srv = ms.services.find((s) => s.id === l.refId)!;
        const startAt = l.scheduledStartAt ?? new Date(nowMs + (idx + 2) * 3600 * 1000).toISOString();
        const dur = l.quote.durationMinutes || srv.standardDurationMinutes;
        const endAt = l.scheduledEndAt ?? new Date(Date.parse(startAt) + dur * 60 * 1000).toISOString();
        const prepStartAt = new Date(Date.parse(startAt) - srv.prepMinutes * 60 * 1000).toISOString();
        const cleanEndAt = new Date(Date.parse(endAt) + srv.cleanMinutes * 60 * 1000).toISOString();
        l.linkedEntityId = bookingId;
        return {
          id: createStableId('sbi'),
          parentBookingId: bookingId,
          serviceId: srv.id,
          serviceName: srv.name,
          businessUnitId: srv.businessUnitId,
          participantId: `pt-${idx + 1}`,
          participantName: l.participantName ?? input.customerName.trim(),
          variantId: l.variantId,
          addonIds: l.addonIds ?? [],
          startAt,
          endAt,
          prepStartAt,
          cleanEndAt,
          durationMinutes: dur,
          waitBeforeMinutes: 0,
          assignedStaffIds: [],
          assignedBedIds: [],
          assignedEquipmentIds: [],
          priceSnapshotVnd: l.quote.grossSubtotalVnd,
          discountAllocatedVnd: l.quote.discountVnd + l.quote.voucherDiscountVnd + l.quote.membershipDiscountVnd,
          netPriceVnd: l.quote.taxableBaseVnd,
          preparationStatus: 'PENDING',
          fulfillmentStatus: 'CONFIRMED',
          cancellationPolicy: srv.cancellationPolicy,
          consumablesDeducted: false,
        };
      });

      const conflict = hasResourceOverlapConflict(bkItems, [...createdBookings, ...ms.bookings], undefined, nowIso);
      if (conflict.hasConflict) {
        // Compensate honestly: mark lines rejected without silently double-booking
        confirmedServiceLines.forEach((l) => {
          l.status = 'REJECTED';
          l.statusReason = conflict.reason;
          l.paidAmountVnd = 0;
          l.securityDepositHeldVnd = 0;
          l.linkedEntityId = undefined;
        });
      } else {
        const netTotal = confirmedServiceLines.reduce((s, l) => s + l.quote.netTotalVnd, 0);
        const advReq = confirmedServiceLines.reduce((s, l) => s + l.quote.advanceDepositRequiredVnd, 0);
        const advPaid = confirmedServiceLines.reduce((s, l) => s + l.paidAmountVnd, 0);
        createdBookings.push({
          id: bookingId,
          bookingNumber: soNumber,
          idempotencyKey: `${input.idempotencyKey}:${venueId}`,
          venueId,
          channel: 'STOREFRONT',
          ownerName: input.customerName.trim(),
          ownerPhone: input.customerPhone.trim(),
          executionMode: 'FLEXIBLE',
          optimizationMode: 'EARLIEST_AVAILABLE',
          participants: [{ id: 'pt-1', name: input.customerName.trim() }],
          items: bkItems,
          retailAddons: [],
          subtotalVnd: confirmedServiceLines.reduce((s, l) => s + l.quote.grossSubtotalVnd, 0),
          packageDiscountVnd: confirmedServiceLines.reduce((s, l) => s + l.quote.packageCreditAppliedVnd, 0),
          voucherDiscountVnd: confirmedServiceLines.reduce((s, l) => s + l.quote.voucherDiscountVnd, 0),
          netTotalVnd: netTotal,
          depositRequiredVnd: advReq,
          depositCollectedVnd: advPaid,
          paidAmountVnd: advPaid,
          refundedAmountVnd: 0,
          billingSplitMode: 'UNIFIED',
          status: 'CONFIRMED',
          revision: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    const activeLines = group.lines.filter((l) => l.status !== 'REJECTED' && l.status !== 'CANCELLED' && l.status !== 'EXPIRED');
    const soStatus = deriveSupplierOrderStatus(group.lines);

    supplierOrders.push({
      id: soId,
      orderNumber: soNumber,
      venueId,
      venueName: group.venueName,
      lines: group.lines,
      status: soStatus,
      grossTotalVnd: group.lines.reduce((s, l) => s + l.quote.grossSubtotalVnd, 0),
      discountTotalVnd: group.lines.reduce((s, l) => s + l.quote.discountVnd + l.quote.voucherDiscountVnd + l.quote.membershipDiscountVnd, 0),
      taxTotalVnd: activeLines.reduce((s, l) => s + l.quote.taxAmountVnd, 0),
      serviceFeeTotalVnd: activeLines.reduce((s, l) => s + l.quote.serviceFeeVnd, 0),
      netTotalVnd: activeLines.reduce((s, l) => s + l.quote.netTotalVnd, 0),
      advanceRequiredVnd: activeLines.reduce((s, l) => s + l.quote.advanceDepositRequiredVnd, 0),
      securityDepositRequiredVnd: activeLines.reduce((s, l) => s + l.quote.securityDepositRequiredVnd, 0),
      cashCollectedVnd: group.lines.reduce((s, l) => s + l.paidAmountVnd, 0),
      refundedVnd: 0,
      holdExpiresAt,
      note:
        soStatus === 'REJECTED'
          ? 'Independent supplier rejected this group. Other venues are unaffected (non-atomic cross-supplier).'
          : soStatus === 'HELD'
            ? `Held until ${holdExpiresAt} (DEMO). Explicit confirmation required.`
            : 'Independent supplier order orchestrated via Universal Transaction Engine V3 (DEMO).',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const orderStatus = deriveOrderStatusFromSuppliers(supplierOrders);
  const order: V3TransactionOrder = {
    id: orderId,
    orderNumber,
    idempotencyKey: input.idempotencyKey,
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    customerEmail: input.customerEmail?.trim(),
    customerGroup: input.customerGroup ?? 'STANDARD',
    voucherCode: input.voucherCode?.trim().toUpperCase(),
    referralCode: input.referralCode?.trim().toUpperCase(),
    isGuestCheckout: Boolean(input.isGuestCheckout),
    status: orderStatus,
    supplierOrders,
    grandGrossVnd: supplierOrders.reduce((s, so) => s + so.grossTotalVnd, 0),
    grandDiscountVnd: supplierOrders.reduce((s, so) => s + so.discountTotalVnd, 0),
    grandTaxVnd: supplierOrders.reduce((s, so) => s + so.taxTotalVnd, 0),
    grandServiceFeeVnd: supplierOrders.reduce((s, so) => s + so.serviceFeeTotalVnd, 0),
    grandNetTotalVnd: supplierOrders.reduce((s, so) => s + so.netTotalVnd, 0),
    grandAdvanceRequiredVnd: supplierOrders.reduce((s, so) => s + so.advanceRequiredVnd, 0),
    grandSecurityDepositRequiredVnd: supplierOrders.reduce((s, so) => s + so.securityDepositRequiredVnd, 0),
    grandCashCollectedVnd: supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0),
    grandRefundedVnd: 0,
    atomicAcrossSuppliers: false,
    holdExpiresAt,
    quoteExpiresAt: input.mode === 'QUOTE' ? new Date(nowMs + 30 * 60 * 1000).toISOString() : undefined,
    payloadFingerprint,
    paymentStatus: (() => {
      const cash = supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0);
      const net = supplierOrders.reduce((s, so) => s + so.netTotalVnd, 0);
      if (cash <= 0) return 'UNPAID' as const;
      return cash >= net ? ('PAID_SIMULATED' as const) : ('PARTIAL_SIMULATED' as const);
    })(),
    paymentConfirmedAt: supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0) > 0 ? nowIso : undefined,
    paymentConfirmedBy: supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0) > 0 ? input.customerName.trim() : undefined,
    refunds: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const ledgerEntries = postOrderCreatedLedger(
    order,
    ms.release03?.canonicalLedger ?? [],
    input.customerName.trim(),
    input.platformFeeRatePercent ?? 8
  );

  return {
    ok: true,
    order,
    ledgerEntries,
    createdBookings,
    issues: [],
  };
}

/**
 * Transitions a HELD V3 order to CONFIRMED (blocks if expired).
 */
export function confirmHeldV3Order(
  order: V3TransactionOrder,
  existingLedger: CanonicalLedgerEntry[],
  actorName: string,
  nowIso = new Date().toISOString()
): { ok: boolean; order?: V3TransactionOrder; ledgerEntries: CanonicalLedgerEntry[]; issue?: BookingValidationIssue } {
  if (order.status !== 'HELD') {
    return {
      ok: false,
      ledgerEntries: [],
      issue: { code: 'INVALID_TIMESTAMP', message: `Order is in ${order.status}, not HELD.` },
    };
  }
  if (order.holdExpiresAt && Date.parse(order.holdExpiresAt) <= Date.parse(nowIso)) {
    return {
      ok: false,
      ledgerEntries: [],
      issue: { code: 'HOLD_EXPIRED', message: `Hold expired at ${order.holdExpiresAt}.` },
    };
  }
  const supplierOrders = order.supplierOrders.map((so) => {
    const lines = so.lines.map((l) => ({
      ...l,
      status: 'CONFIRMED' as const,
      paidAmountVnd: l.quote.advanceDepositRequiredVnd,
      securityDepositHeldVnd: l.quote.securityDepositRequiredVnd,
      updatedAt: nowIso,
    }));
    return {
      ...so,
      status: deriveSupplierOrderStatus(lines),
      holdExpiresAt: undefined,
      cashCollectedVnd: lines.reduce((s, l) => s + l.paidAmountVnd, 0),
      lines,
      updatedAt: nowIso,
    };
  });
  const nextOrder: V3TransactionOrder = {
    ...order,
    status: deriveOrderStatusFromSuppliers(supplierOrders),
    holdExpiresAt: undefined,
    supplierOrders,
    grandCashCollectedVnd: supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0),
    updatedAt: nowIso,
  };
  const ledgerEntries = postOrderCreatedLedger(nextOrder, existingLedger, actorName);
  return { ok: true, order: nextOrder, ledgerEntries };
}

/**
 * Expires overdue HELD V3 orders honestly.
 */
export function expireOverdueV3Holds(
  orders: V3TransactionOrder[],
  nowIso = new Date().toISOString()
): { orders: V3TransactionOrder[]; expiredCount: number } {
  const nowMs = Date.parse(nowIso);
  let expiredCount = 0;
  const next = orders.map((order) => {
    if (order.status === 'HELD' && order.holdExpiresAt && Date.parse(order.holdExpiresAt) <= nowMs) {
      expiredCount += 1;
      const supplierOrders = order.supplierOrders.map((so) => ({
        ...so,
        status: 'EXPIRED' as const,
        lines: so.lines.map((l) => ({ ...l, status: 'EXPIRED' as const, updatedAt: nowIso })),
        updatedAt: nowIso,
      }));
      return { ...order, status: 'EXPIRED' as const, supplierOrders, updatedAt: nowIso };
    }
    return order;
  });
  return { orders: next, expiredCount };
}

/**
 * Marks a single V3 order line as FULFILLED and posts EARNED_REVENUE ledger entry.
 */
export function fulfillV3OrderLine(
  order: V3TransactionOrder,
  lineId: string,
  existingLedger: CanonicalLedgerEntry[],
  actorName: string,
  nowIso = new Date().toISOString()
): { ok: boolean; order?: V3TransactionOrder; ledgerEntries: CanonicalLedgerEntry[]; error?: string } {
  let targetVenueId = '';
  let targetLine: V3TransactionLineItem | undefined;
  const supplierOrders = order.supplierOrders.map((so) => {
    const lines = so.lines.map((l) => {
      if (l.id !== lineId) return l;
      if (l.status !== 'CONFIRMED') return l;
      const updated = { ...l, status: 'FULFILLED' as const, updatedAt: nowIso };
      targetVenueId = so.venueId;
      targetLine = updated;
      return updated;
    });
    return { ...so, status: deriveSupplierOrderStatus(lines), lines, updatedAt: nowIso };
  });

  if (!targetLine) {
    return { ok: false, ledgerEntries: [], error: `Line ${lineId} not found or not in CONFIRMED state.` };
  }

  const nextOrder: V3TransactionOrder = {
    ...order,
    status: deriveOrderStatusFromSuppliers(supplierOrders),
    supplierOrders,
    updatedAt: nowIso,
  };
  const ledgerEntries = postLineFulfilledLedger(nextOrder, targetVenueId, targetLine, existingLedger, actorName);
  return { ok: true, order: nextOrder, ledgerEntries };
}

/**
 * Issues a strictly capped refund on a V3 line item (never exceeds eligible paid amount).
 */
export function refundV3OrderLine(params: {
  order: V3TransactionOrder;
  lineId: string;
  amountVnd: number;
  securityDepositRefundVnd?: number;
  reason: string;
  actorName: string;
  idempotencyKey: string;
  existingLedger: CanonicalLedgerEntry[];
  nowIso?: string;
}): { ok: boolean; order?: V3TransactionOrder; refund?: V3RefundRecord; ledgerEntries: CanonicalLedgerEntry[]; error?: string; idempotentReplay?: boolean } {
  const existingRefund = params.order.refunds.find((r) => r.idempotencyKey === params.idempotencyKey);
  if (existingRefund) {
    return { ok: true, order: params.order, refund: existingRefund, ledgerEntries: [], idempotentReplay: true };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  let matchedSoId = '';
  let matchedVenueId = '';
  let matchedLine: V3TransactionLineItem | undefined;

  for (const so of params.order.supplierOrders) {
    const found = so.lines.find((l) => l.id === params.lineId);
    if (found) {
      matchedSoId = so.id;
      matchedVenueId = so.venueId;
      matchedLine = found;
      break;
    }
  }
  if (!matchedLine) {
    return { ok: false, ledgerEntries: [], error: `Line ${params.lineId} not found.` };
  }

  const secRefund = Math.round(params.securityDepositRefundVnd ?? 0);
  const cap = validateRefundCap(matchedLine, params.amountVnd, secRefund);
  if (!cap.ok) {
    return { ok: false, ledgerEntries: [], error: cap.issue?.message ?? 'Refund cap exceeded.' };
  }

  const amt = Math.round(params.amountVnd);
  const refundRecord: V3RefundRecord = {
    id: createStableId('v3r'),
    idempotencyKey: params.idempotencyKey,
    orderId: params.order.id,
    supplierOrderId: matchedSoId,
    lineId: params.lineId,
    amountVnd: amt,
    securityDepositRefundVnd: secRefund,
    reason: params.reason,
    actorName: params.actorName,
    status: 'REFUNDED',
    createdAt: nowIso,
  };

  const supplierOrders = params.order.supplierOrders.map((so) => {
    if (so.id !== matchedSoId) return so;
    const lines = so.lines.map((l) => {
      if (l.id !== params.lineId) return l;
      const nextRefunded = l.refundedAmountVnd + amt;
      const nextSecRef = l.securityDepositRefundedVnd + secRefund;
      const fullyRefunded = l.paidAmountVnd > 0 && nextRefunded >= l.paidAmountVnd;
      return {
        ...l,
        refundedAmountVnd: nextRefunded,
        securityDepositRefundedVnd: nextSecRef,
        status: fullyRefunded ? ('REFUNDED' as const) : l.status,
        updatedAt: nowIso,
      };
    });
    return {
      ...so,
      status: deriveSupplierOrderStatus(lines),
      refundedVnd: so.refundedVnd + amt,
      cashCollectedVnd: lines.reduce((s, l) => s + l.paidAmountVnd - l.refundedAmountVnd, 0),
      lines,
      updatedAt: nowIso,
    };
  });

  const nextOrder: V3TransactionOrder = {
    ...params.order,
    status: deriveOrderStatusFromSuppliers(supplierOrders),
    supplierOrders,
    grandRefundedVnd: params.order.grandRefundedVnd + amt,
    grandCashCollectedVnd: supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0),
    refunds: [refundRecord, ...params.order.refunds],
    updatedAt: nowIso,
  };

  const becameFullyRefunded = matchedLine.paidAmountVnd > 0 && matchedLine.refundedAmountVnd + amt >= matchedLine.paidAmountVnd;
  const exTaxNet = Math.max(0, matchedLine.quote.netTotalVnd - matchedLine.quote.taxAmountVnd);

  const ledgerEntries = postRefundLedger({
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    venueId: matchedVenueId,
    lineId: params.lineId,
    refundId: refundRecord.id,
    refundAmountVnd: amt,
    securityDepositRefundVnd: secRefund,
    releaseDeferredAmountVnd: becameFullyRefunded && matchedLine.status === 'CONFIRMED' ? exTaxNet : 0,
    actorName: params.actorName,
    existingLedger: params.existingLedger,
    reason: params.reason,
  });

  return { ok: true, order: nextOrder, refund: refundRecord, ledgerEntries };
}

/**
 * Release 04: Explicit simulated payment confirmation on an unpaid or partially paid order line.
 * Never claims real payment gateway settlement.
 */
export function recordSimulatedPaymentV4(params: {
  order: V3TransactionOrder;
  lineId: string;
  amountVnd: number;
  securityDepositVnd?: number;
  actorName: string;
  idempotencyKey: string;
  existingLedger: CanonicalLedgerEntry[];
  nowIso?: string;
}): { ok: boolean; order?: V3TransactionOrder; ledgerEntries: CanonicalLedgerEntry[]; error?: string } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const payAmt = Math.round(params.amountVnd);
  const depAmt = Math.round(params.securityDepositVnd ?? 0);
  if (!Number.isFinite(payAmt) || payAmt < 0 || !Number.isFinite(depAmt) || depAmt < 0 || (payAmt === 0 && depAmt === 0)) {
    return { ok: false, ledgerEntries: [], error: 'Payment amount must be positive.' };
  }
  if (params.existingLedger.some((e) => e.idempotencyKey === `pay:${params.idempotencyKey}`)) {
    return { ok: true, order: params.order, ledgerEntries: [] };
  }

  let matchedVenueId = '';
  let matchedLine: V3TransactionLineItem | undefined;
  const supplierOrders = params.order.supplierOrders.map((so) => {
    const lines = so.lines.map((l) => {
      if (l.id !== params.lineId) return l;
      if (l.status === 'CANCELLED' || l.status === 'REJECTED' || l.status === 'EXPIRED' || l.status === 'REFUNDED') {
        return l;
      }
      const remainingDue = Math.max(0, l.quote.netTotalVnd - l.paidAmountVnd);
      if (payAmt > remainingDue) {
        return l;
      }
      matchedVenueId = so.venueId;
      matchedLine = {
        ...l,
        paidAmountVnd: l.paidAmountVnd + payAmt,
        securityDepositHeldVnd: l.securityDepositHeldVnd + depAmt,
        updatedAt: nowIso,
      };
      return matchedLine;
    });
    return {
      ...so,
      cashCollectedVnd: lines.reduce((s, l) => s + l.paidAmountVnd - l.refundedAmountVnd, 0),
      lines,
      updatedAt: nowIso,
    };
  });

  if (!matchedLine) {
    return { ok: false, ledgerEntries: [], error: 'Order line ineligible for payment or amount exceeds balance due.' };
  }

  const grandCash = supplierOrders.reduce((s, so) => s + so.cashCollectedVnd, 0);
  const grandNet = supplierOrders.reduce((s, so) => s + so.netTotalVnd, 0);
  const nextOrder: V3TransactionOrder = {
    ...params.order,
    supplierOrders,
    grandCashCollectedVnd: grandCash,
    paymentStatus: grandCash >= grandNet ? 'PAID_SIMULATED' : grandCash > 0 ? 'PARTIAL_SIMULATED' : 'UNPAID',
    paymentConfirmedAt: nowIso,
    paymentConfirmedBy: params.actorName,
    updatedAt: nowIso,
  };

  const ledgerEntries: CanonicalLedgerEntry[] = [];
  const txnId = `TXN-${params.order.orderNumber}-PAY-${params.idempotencyKey.slice(-4)}`;
  if (payAmt > 0) {
    ledgerEntries.push({
      id: createStableId('cle'),
      idempotencyKey: `pay:${params.idempotencyKey}`,
      canonicalTxnId: txnId,
      account: 'CASH_COLLECTED',
      direction: 'DEBIT',
      signedAmountVnd: payAmt,
      orderId: params.order.id,
      lineId: params.lineId,
      venueId: matchedVenueId,
      actorName: params.actorName,
      note: `Simulated payment confirmed (DEMO): ${matchedLine.title}`,
      createdAt: nowIso,
    });
    ledgerEntries.push({
      id: createStableId('cle'),
      idempotencyKey: `payadv:${params.idempotencyKey}`,
      canonicalTxnId: txnId,
      account: 'ADVANCE_PAYMENT',
      direction: 'CREDIT',
      signedAmountVnd: payAmt,
      orderId: params.order.id,
      lineId: params.lineId,
      venueId: matchedVenueId,
      actorName: params.actorName,
      note: `Advance payment applied (DEMO): ${matchedLine.title}`,
      createdAt: nowIso,
    });
    ledgerEntries.push({
      id: createStableId('cle'),
      idempotencyKey: `payar:${params.idempotencyKey}`,
      canonicalTxnId: txnId,
      account: 'ACCOUNTS_RECEIVABLE',
      direction: 'CREDIT',
      signedAmountVnd: -payAmt,
      orderId: params.order.id,
      lineId: params.lineId,
      venueId: matchedVenueId,
      actorName: params.actorName,
      note: `Receivable settled (DEMO): ${matchedLine.title}`,
      createdAt: nowIso,
    });
  }
  if (depAmt > 0) {
    ledgerEntries.push({
      id: createStableId('cle'),
      idempotencyKey: `paydep:${params.idempotencyKey}`,
      canonicalTxnId: txnId,
      account: 'REFUNDABLE_DEPOSIT_LIABILITY',
      direction: 'CREDIT',
      signedAmountVnd: depAmt,
      orderId: params.order.id,
      lineId: params.lineId,
      venueId: matchedVenueId,
      actorName: params.actorName,
      note: `Security deposit held (DEMO): ${matchedLine.title}`,
      createdAt: nowIso,
    });
  }

  return { ok: true, order: nextOrder, ledgerEntries };
}

/**
 * Release 04: Cancels a HELD or CONFIRMED line cleanly, releasing deferred revenue if unpaid.
 */
export function cancelV3OrderLine(params: {
  order: V3TransactionOrder;
  lineId: string;
  reason: string;
  actorName: string;
  existingLedger: CanonicalLedgerEntry[];
  nowIso?: string;
}): { ok: boolean; order?: V3TransactionOrder; ledgerEntries: CanonicalLedgerEntry[]; error?: string } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  let matchedVenueId = '';
  let prevLine: V3TransactionLineItem | undefined;

  const supplierOrders = params.order.supplierOrders.map((so) => {
    const lines = so.lines.map((l) => {
      if (l.id !== params.lineId) return l;
      if (l.status !== 'CONFIRMED' && l.status !== 'HELD' && l.status !== 'QUOTED') return l;
      if (l.paidAmountVnd - l.refundedAmountVnd > 0) return l; // Paid lines must go through refund workflow
      matchedVenueId = so.venueId;
      prevLine = l;
      return {
        ...l,
        status: 'CANCELLED' as const,
        statusReason: params.reason,
        updatedAt: nowIso,
      };
    });
    const activeLines = lines.filter((l) => !TERMINAL_UNFULFILLED.has(l.status));
    return {
      ...so,
      status: deriveSupplierOrderStatus(lines),
      netTotalVnd: activeLines.reduce((s, l) => s + l.quote.netTotalVnd, 0),
      taxTotalVnd: activeLines.reduce((s, l) => s + l.quote.taxAmountVnd, 0),
      serviceFeeTotalVnd: activeLines.reduce((s, l) => s + l.quote.serviceFeeVnd, 0),
      lines,
      updatedAt: nowIso,
    };
  });

  if (!prevLine) {
    return { ok: false, ledgerEntries: [], error: 'Line cannot be cancelled (must be QUOTED/HELD/CONFIRMED with 0 net paid balance; use refund workflow if paid).' };
  }

  const nextOrder: V3TransactionOrder = {
    ...params.order,
    status: deriveOrderStatusFromSuppliers(supplierOrders),
    supplierOrders,
    grandNetTotalVnd: supplierOrders.reduce((s, so) => s + so.netTotalVnd, 0),
    grandTaxVnd: supplierOrders.reduce((s, so) => s + so.taxTotalVnd, 0),
    grandServiceFeeVnd: supplierOrders.reduce((s, so) => s + so.serviceFeeTotalVnd, 0),
    updatedAt: nowIso,
  };

  const ledgerEntries: CanonicalLedgerEntry[] = [];
  const exTax = Math.max(0, prevLine.quote.netTotalVnd - prevLine.quote.taxAmountVnd);
  if (
    prevLine.status === 'CONFIRMED' &&
    params.existingLedger.some((e) => e.idempotencyKey === `def:${params.order.id}:${prevLine!.id}`) &&
    !params.existingLedger.some((e) => e.idempotencyKey === `defrel:${params.order.id}:${prevLine!.id}`)
  ) {
    ledgerEntries.push({
      id: createStableId('cle'),
      idempotencyKey: `defrel:${params.order.id}:${prevLine.id}`,
      canonicalTxnId: `TXN-${params.order.orderNumber}-CAN`,
      account: 'DEFERRED_REVENUE',
      direction: 'DEBIT',
      signedAmountVnd: -exTax,
      orderId: params.order.id,
      lineId: prevLine.id,
      venueId: matchedVenueId,
      actorName: params.actorName,
      note: `Release deferred revenue on cancellation: ${params.reason}`,
      createdAt: nowIso,
    });
  }

  return { ok: true, order: nextOrder, ledgerEntries };
}
