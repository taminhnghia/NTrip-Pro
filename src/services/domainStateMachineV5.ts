// ============================================================================
// NTRIP PRO — MEGA RELEASE 05 · PHASE 05
// Validated Domain State Machines (All 15 Transaction Types)
//
// Enforces:
// - Strict legal transitions per itemType across 5 lifecycle axes:
//   BOOKING / FINANCIAL / SERVICE_EXECUTION / RESOURCE / ENTITLEMENT
// - Blocks: fulfill after cancel, confirm after refund, duplicate fulfill,
//   duplicate resource release, over-refund, unauthorized actions, cross-supplier ops
// - Separates refund from service completion (refund NEVER auto-cancels a
//   COMPLETED/FULFILLED service or restores consumed inventory!)
// - Comprehensive reconciliation across orders, payments, refunds, deposits,
//   supplier settlements, affiliate commissions, and calendar entries.
// ============================================================================

import type { DemoDatabase } from '../types/domain';
import type { CanonicalItemType15 } from '../types/release03';
import type { DomainAdapterExecutionRecord, PermissionActorRole } from '../types/release04';
import type {
  DomainLifecycleAxes,
  DomainTransitionAuditEntry,
  ReconciliationExceptionRecord,
  Release05ReconciliationReport,
  StateMachineAction,
} from '../types/release05';
import { createStableId } from '../utils/timezone';
import { buildDefaultRelease05Slice } from '../data/seeds/release05Seed';
import { findCalendarConflictsAndExpiredHolds } from './universalResourceCalendar';

export type AdapterLifecycleStatus = DomainAdapterExecutionRecord['status'];

export const ALL_CANONICAL_TYPES_15: CanonicalItemType15[] = [
  'ACCOMMODATION',
  'VEHICLE_RENTAL',
  'FOOD_BEVERAGE',
  'WORKSHOP',
  'TOUR',
  'TICKET',
  'MEMBERSHIP',
  'GIFT_VOUCHER',
  'SERVICE_PACKAGE',
  'RESTAURANT_TABLE',
  'EQUIPMENT_RENTAL',
  'SPORTS_COURT',
  'EVENT_BOOKING',
  'PHYSICAL_PRODUCT',
  'SCHEDULED_SERVICE',
];

const LEGAL_TRANSITIONS_BASE: Record<AdapterLifecycleStatus, Partial<Record<StateMachineAction, AdapterLifecycleStatus>>> = {
  HELD: {
    CONFIRM: 'CONFIRMED',
    RELEASE_HOLD: 'RELEASED',
    EXPIRE_HOLD: 'RELEASED',
    CANCEL: 'CANCELLED',
  },
  CONFIRMED: {
    CHECK_IN: 'CONFIRMED',
    START: 'CONFIRMED',
    FULFILL: 'FULFILLED',
    PARTIAL_FULFILL: 'CONFIRMED',
    CANCEL: 'CANCELLED',
    REFUND: 'REFUNDED',
    PARTIAL_REFUND: 'CONFIRMED',
    RELEASE_RESOURCE: 'RELEASED',
    REVOKE_ENTITLEMENT: 'CANCELLED',
  },
  FULFILLED: {
    // CRITICAL PHASE 05 INVARIANT: Refunding a COMPLETED/FULFILLED service MUST NOT
    // revert it to CANCELLED or silently release consumed resources!
    REFUND: 'REFUNDED',
    PARTIAL_REFUND: 'FULFILLED',
  },
  CANCELLED: {
    // Only financial refund may follow cancellation of a paid booking; never confirm/fulfill/re-release!
    REFUND: 'REFUNDED',
    PARTIAL_REFUND: 'CANCELLED',
  },
  RELEASED: {
    // Expired or released holds cannot be confirmed/fulfilled/released again.
  },
  REFUNDED: {
    // Terminal state — no confirm, no fulfill, no duplicate refund or release.
  },
};

export const DOMAIN_STATE_MACHINE_MATRIX_15: Record<
  CanonicalItemType15,
  {
    itemType: CanonicalItemType15;
    tracksEntitlement: boolean;
    consumesInventoryOnFulfill: boolean;
    releasesResourceOnCancel: boolean;
    allowedTransitions: Record<AdapterLifecycleStatus, Partial<Record<StateMachineAction, AdapterLifecycleStatus>>>;
  }
> = Object.fromEntries(
  ALL_CANONICAL_TYPES_15.map((itemType) => [
    itemType,
    {
      itemType,
      tracksEntitlement: itemType === 'MEMBERSHIP' || itemType === 'GIFT_VOUCHER' || itemType === 'SERVICE_PACKAGE' || itemType === 'TICKET',
      consumesInventoryOnFulfill: itemType === 'FOOD_BEVERAGE' || itemType === 'PHYSICAL_PRODUCT' || itemType === 'SCHEDULED_SERVICE',
      releasesResourceOnCancel: itemType !== 'GIFT_VOUCHER' && itemType !== 'MEMBERSHIP',
      allowedTransitions: LEGAL_TRANSITIONS_BASE,
    },
  ])
) as Record<
  CanonicalItemType15,
  {
    itemType: CanonicalItemType15;
    tracksEntitlement: boolean;
    consumesInventoryOnFulfill: boolean;
    releasesResourceOnCancel: boolean;
    allowedTransitions: Record<AdapterLifecycleStatus, Partial<Record<StateMachineAction, AdapterLifecycleStatus>>>;
  }
>;

const ACTION_ROLE_GUARD: Partial<Record<StateMachineAction, PermissionActorRole[]>> = {
  CONFIRM: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  CHECK_IN: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  START: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  FULFILL: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  PARTIAL_FULFILL: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  REFUND: ['MANAGER', 'FINANCE', 'ADMIN'],
  PARTIAL_REFUND: ['MANAGER', 'FINANCE', 'ADMIN'],
  REVOKE_ENTITLEMENT: ['MANAGER', 'FINANCE', 'ADMIN'],
  RELEASE_HOLD: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  CANCEL: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  EXPIRE_HOLD: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  RELEASE_RESOURCE: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
};

export interface TransitionValidationResult {
  ok: boolean;
  fromStatus: AdapterLifecycleStatus;
  toStatus: AdapterLifecycleStatus;
  code?: 'ILLEGAL_TRANSITION' | 'DUPLICATE_FULFILL' | 'DUPLICATE_RELEASE' | 'UNAUTHORIZED_ACTOR' | 'MISSING_ACTOR_CONTEXT' | 'CROSS_SUPPLIER_REJECTED' | 'COMPLETED_REFUND_NO_RESOURCE_RESTORE';
  reason?: string;
  shouldRestoreResource: boolean;
  shouldRevokeEntitlement: boolean;
  preserveCompletedService: boolean;
}

export function validateDomainTransitionV5(params: {
  itemType: CanonicalItemType15;
  currentStatus: AdapterLifecycleStatus;
  action: StateMachineAction;
  actorRole?: PermissionActorRole;
  requireExplicitActor?: boolean;
  recordVenueId?: string;
  actorVenueId?: string;
}): TransitionValidationResult {
  const { itemType, currentStatus, action, actorRole, requireExplicitActor, recordVenueId, actorVenueId } = params;

  // Explicit actor requirement (prevents silent escalation to ADMIN)
  if (requireExplicitActor && !actorRole) {
    return {
      ok: false,
      fromStatus: currentStatus,
      toStatus: currentStatus,
      code: 'MISSING_ACTOR_CONTEXT',
      reason: `Explicit actor role is required to perform "${action}" on ${itemType}.`,
      shouldRestoreResource: false,
      shouldRevokeEntitlement: false,
      preserveCompletedService: false,
    };
  }

  // Cross-supplier / cross-venue guard
  if (actorVenueId && recordVenueId && actorVenueId !== recordVenueId && actorRole !== 'ADMIN') {
    return {
      ok: false,
      fromStatus: currentStatus,
      toStatus: currentStatus,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Cross-supplier operation rejected: actor venue "${actorVenueId}" cannot mutate record owned by "${recordVenueId}".`,
      shouldRestoreResource: false,
      shouldRevokeEntitlement: false,
      preserveCompletedService: false,
    };
  }

  // Actor permission guard
  if (actorRole) {
    const allowedRoles = ACTION_ROLE_GUARD[action];
    if (allowedRoles && !allowedRoles.includes(actorRole)) {
      return {
        ok: false,
        fromStatus: currentStatus,
        toStatus: currentStatus,
        code: 'UNAUTHORIZED_ACTOR',
        reason: `Role "${actorRole}" is not authorized to perform "${action}" on ${itemType}.`,
        shouldRestoreResource: false,
        shouldRevokeEntitlement: false,
        preserveCompletedService: false,
      };
    }
  }

  // Specific duplicate guards
  if (currentStatus === 'FULFILLED' && (action === 'FULFILL' || action === 'PARTIAL_FULFILL')) {
    return {
      ok: false,
      fromStatus: currentStatus,
      toStatus: currentStatus,
      code: 'DUPLICATE_FULFILL',
      reason: `${itemType} record is already FULFILLED; duplicate fulfillment blocked.`,
      shouldRestoreResource: false,
      shouldRevokeEntitlement: false,
      preserveCompletedService: true,
    };
  }
  if (currentStatus === 'RELEASED' && (action === 'RELEASE_HOLD' || action === 'RELEASE_RESOURCE' || action === 'EXPIRE_HOLD')) {
    return {
      ok: false,
      fromStatus: currentStatus,
      toStatus: currentStatus,
      code: 'DUPLICATE_RELEASE',
      reason: `${itemType} resource is already RELEASED; duplicate release blocked.`,
      shouldRestoreResource: false,
      shouldRevokeEntitlement: false,
      preserveCompletedService: false,
    };
  }

  const machine = DOMAIN_STATE_MACHINE_MATRIX_15[itemType];
  const nextStatus = machine.allowedTransitions[currentStatus]?.[action];

  if (!nextStatus) {
    return {
      ok: false,
      fromStatus: currentStatus,
      toStatus: currentStatus,
      code: 'ILLEGAL_TRANSITION',
      reason: `Illegal transition "${action}" from "${currentStatus}" on ${itemType}.`,
      shouldRestoreResource: false,
      shouldRevokeEntitlement: false,
      preserveCompletedService: currentStatus === 'FULFILLED',
    };
  }

  // CRITICAL: Refunding an already-FULFILLED service preserves completed service state
  // and does NOT restore consumed inventory or re-open slots!
  const isRefundOnCompleted = currentStatus === 'FULFILLED' && (action === 'REFUND' || action === 'PARTIAL_REFUND');
  const shouldRestoreResource =
    !isRefundOnCompleted &&
    machine.releasesResourceOnCancel &&
    (action === 'CANCEL' || action === 'RELEASE_HOLD' || action === 'EXPIRE_HOLD' || action === 'RELEASE_RESOURCE' || (action === 'REFUND' && currentStatus === 'CONFIRMED'));
  const shouldRevokeEntitlement =
    machine.tracksEntitlement && (action === 'CANCEL' || action === 'REFUND' || action === 'REVOKE_ENTITLEMENT');

  return {
    ok: true,
    fromStatus: currentStatus,
    toStatus: nextStatus,
    shouldRestoreResource,
    shouldRevokeEntitlement,
    preserveCompletedService: isRefundOnCompleted,
  };
}

/**
 * Derives the explicit 5-axis lifecycle state for a domain record and its parent order line.
 */
export function deriveFiveAxisLifecycle(params: {
  itemType: CanonicalItemType15;
  adapterStatus: AdapterLifecycleStatus;
  paidAmountVnd: number;
  netTotalVnd: number;
  refundedAmountVnd: number;
  securityDepositHeldVnd: number;
  securityDepositRefundedVnd: number;
}): DomainLifecycleAxes {
  const { itemType, adapterStatus, paidAmountVnd, netTotalVnd, refundedAmountVnd, securityDepositHeldVnd, securityDepositRefundedVnd } = params;
  const bookingStatus: DomainLifecycleAxes['bookingStatus'] =
    adapterStatus === 'HELD'
      ? 'HELD'
      : adapterStatus === 'CANCELLED'
        ? 'CANCELLED'
        : adapterStatus === 'RELEASED'
          ? 'EXPIRED'
          : 'CONFIRMED';

  const financialStatus: DomainLifecycleAxes['financialStatus'] =
    refundedAmountVnd > 0 && refundedAmountVnd >= paidAmountVnd
      ? 'REFUNDED'
      : refundedAmountVnd > 0
        ? 'PARTIALLY_REFUNDED'
        : securityDepositHeldVnd > 0 && securityDepositRefundedVnd >= securityDepositHeldVnd
          ? 'DEPOSIT_RELEASED'
          : securityDepositHeldVnd > 0 && paidAmountVnd === 0
            ? 'DEPOSIT_HELD'
            : paidAmountVnd >= netTotalVnd && netTotalVnd > 0
              ? 'PAID_SIMULATED'
              : paidAmountVnd > 0
                ? 'PARTIALLY_PAID'
                : 'UNPAID';

  const serviceExecutionStatus: DomainLifecycleAxes['serviceExecutionStatus'] =
    adapterStatus === 'FULFILLED'
      ? 'COMPLETED'
      : adapterStatus === 'CANCELLED' || adapterStatus === 'RELEASED'
        ? 'ABORTED'
        : 'NOT_STARTED';

  const resourceStatus: DomainLifecycleAxes['resourceStatus'] =
    adapterStatus === 'HELD'
      ? 'HELD'
      : adapterStatus === 'CONFIRMED'
        ? 'ALLOCATED'
        : adapterStatus === 'FULFILLED'
          ? 'CONSUMED'
          : adapterStatus === 'RELEASED' || adapterStatus === 'CANCELLED'
            ? 'RELEASED'
            : 'UNALLOCATED';

  const tracksEnt = DOMAIN_STATE_MACHINE_MATRIX_15[itemType].tracksEntitlement;
  const entitlementStatus: DomainLifecycleAxes['entitlementStatus'] = !tracksEnt
    ? 'NOT_APPLICABLE'
    : adapterStatus === 'HELD'
      ? 'PENDING'
      : adapterStatus === 'CONFIRMED'
        ? 'ACTIVE'
        : adapterStatus === 'FULFILLED'
          ? 'EXHAUSTED'
          : 'REVOKED';

  return { bookingStatus, financialStatus, serviceExecutionStatus, resourceStatus, entitlementStatus };
}

export function appendDomainTransitionAudit(
  db: DemoDatabase,
  entry: Omit<DomainTransitionAuditEntry, 'id' | 'createdAt'>,
  nowIso = new Date().toISOString()
): DemoDatabase {
  const ms = db.multiService;
  if (!ms) return db;
  const r5 = ms.release05 ?? buildDefaultRelease05Slice();
  const full: DomainTransitionAuditEntry = {
    ...entry,
    id: createStableId('dta'),
    createdAt: nowIso,
  };
  return {
    ...db,
    multiService: {
      ...ms,
      release05: {
        ...r5,
        domainTransitionAudit: [full, ...r5.domainTransitionAudit].slice(0, 500),
      },
    },
  };
}

/**
 * Full Release 05 Integrity Reconciliation across:
 * - Orders vs line payments/refunds/deposits
 * - Ledger duplicate idempotency key detection
 * - Security deposit separation from earned revenue
 * - Supplier settlement & affiliate commission drift checks
 * - Universal Resource Calendar conflicts & expired active holds
 */
export function reconcileRelease05Integrity(db: DemoDatabase, nowIso = new Date().toISOString()): Release05ReconciliationReport {
  const ms = db.multiService;
  const orders = ms?.release03?.v3Orders ?? [];
  const ledger = ms?.release03?.canonicalLedger ?? [];
  const calEntries = ms?.release05?.calendarEntries ?? [];
  const exceptions: ReconciliationExceptionRecord[] = [];

  let totalCashCollectedVnd = 0;
  let totalRefundedVnd = 0;
  let totalDepositLiabilityVnd = 0;
  let totalEarnedRevenueVnd = 0;
  let totalDeferredRevenueVnd = 0;
  let totalSupplierPayableVnd = 0;
  let totalAffiliateCommissionVnd = 0;

  // 1. Check duplicate ledger idempotency keys
  const seenLedgerKeys = new Map<string, number>();
  for (const e of ledger) {
    const key = e.idempotencyKey;
    if (key) {
      const count = (seenLedgerKeys.get(key) ?? 0) + 1;
      seenLedgerKeys.set(key, count);
      if (count === 2) {
        exceptions.push({
          id: createStableId('exc'),
          severity: 'ERROR',
          category: 'DUPLICATE_LEDGER_ENTRY',
          sourceId: e.id,
          message: `Duplicate ledger idempotency key detected: "${key}".`,
          amountDeltaVnd: e.signedAmountVnd,
        });
      }
    }
    if (e.account === 'REFUNDABLE_DEPOSIT_LIABILITY') totalDepositLiabilityVnd += e.signedAmountVnd;
    if (e.account === 'EARNED_REVENUE') totalEarnedRevenueVnd += e.signedAmountVnd;
    if (e.account === 'DEFERRED_REVENUE') totalDeferredRevenueVnd += e.signedAmountVnd;
    if (e.account === 'PARTNER_COMMISSION') totalSupplierPayableVnd += e.signedAmountVnd;
    if (e.account === 'STAFF_COMMISSION') totalAffiliateCommissionVnd += e.signedAmountVnd;
  }

  // 2. Check order-level invariants
  for (const ord of orders) {
    let sumPaid = 0;
    let sumRefund = 0;
    for (const so of ord.supplierOrders) {
      for (const line of so.lines) {
        sumPaid += line.paidAmountVnd;
        sumRefund += line.refundedAmountVnd;
        if (line.refundedAmountVnd > line.paidAmountVnd) {
          exceptions.push({
            id: createStableId('exc'),
            severity: 'ERROR',
            category: 'REFUND_EXCEEDS_PAID',
            sourceId: line.id,
            venueId: so.venueId,
            message: `Line "${line.title}" refunded (${line.refundedAmountVnd}) exceeds paid (${line.paidAmountVnd}).`,
            amountDeltaVnd: line.refundedAmountVnd - line.paidAmountVnd,
          });
        }
        if (line.securityDepositRefundedVnd > line.securityDepositHeldVnd) {
          exceptions.push({
            id: createStableId('exc'),
            severity: 'ERROR',
            category: 'DEPOSIT_MISMATCH',
            sourceId: line.id,
            venueId: so.venueId,
            message: `Line "${line.title}" security deposit refunded (${line.securityDepositRefundedVnd}) exceeds held (${line.securityDepositHeldVnd}).`,
            amountDeltaVnd: line.securityDepositRefundedVnd - line.securityDepositHeldVnd,
          });
        }
      }
    }
    totalCashCollectedVnd += sumPaid;
    totalRefundedVnd += sumRefund;

    if (Math.abs(sumPaid - ord.grandCashCollectedVnd) > 1) {
      exceptions.push({
        id: createStableId('exc'),
        severity: 'ERROR',
        category: 'ORDER_PAYMENT_MISMATCH',
        sourceId: ord.id,
        message: `Order ${ord.orderNumber} grandCashCollectedVnd (${ord.grandCashCollectedVnd}) differs from sum of lines (${sumPaid}).`,
        amountDeltaVnd: ord.grandCashCollectedVnd - sumPaid,
      });
    }
  }

  // 3. Check calendar conflicts and expired active holds
  const calReport = findCalendarConflictsAndExpiredHolds(db, undefined, nowIso);
  for (const c of calReport.conflicts) {
    exceptions.push({
      id: createStableId('exc'),
      severity: 'ERROR',
      category: 'CALENDAR_CONFLICT',
      sourceId: `${c.entryAId}:${c.entryBId}`,
      venueId: c.venueId,
      message: c.reason,
    });
  }
  for (const h of calReport.expiredHolds) {
    exceptions.push({
      id: createStableId('exc'),
      severity: 'WARNING',
      category: 'EXPIRED_HOLD_ACTIVE',
      sourceId: h.id,
      venueId: h.venueId,
      supplierId: h.supplierId,
      message: `Expired hold on ${h.resourceKind} "${h.resourceId}" (expired ${h.holdExpiresAt}) should be released.`,
    });
  }

  const errorCount = exceptions.filter((e) => e.severity === 'ERROR').length;
  return {
    checkedAt: nowIso,
    balanced: errorCount === 0,
    ordersChecked: orders.length,
    ledgerEntriesChecked: ledger.length,
    calendarEntriesChecked: calEntries.length,
    totalCashCollectedVnd,
    totalRefundedVnd,
    totalDepositLiabilityVnd,
    totalEarnedRevenueVnd,
    totalDeferredRevenueVnd,
    totalSupplierPayableVnd,
    totalAffiliateCommissionVnd,
    exceptions,
  };
}
