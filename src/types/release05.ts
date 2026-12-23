// ============================================================================
// NTRIP PRO — MEGA RELEASE 05
// Canonical Identity, Universal Resource Calendar (13 kinds),
// 5-Axis Validated Domain State Machines, & Non-Destructive Migration 800
// ============================================================================

import type { CanonicalItemType15 } from './release03';
import type { PermissionActorRole } from './release04';

export type ResourceKind13 =
  | 'ROOM'
  | 'TABLE'
  | 'EMPLOYEE'
  | 'SPA_BED'
  | 'TREATMENT_ROOM'
  | 'VEHICLE'
  | 'EQUIPMENT'
  | 'SPORTS_COURT'
  | 'EVENT_SPACE'
  | 'WORKSHOP_SEAT'
  | 'TOUR_DEPARTURE'
  | 'INVENTORY'
  | 'PREP_CAPACITY';

export type IdentityErrorCode =
  | 'INVALID_ENTITY'
  | 'INACTIVE_ENTITY'
  | 'UNPUBLISHED_ENTITY'
  | 'CROSS_SUPPLIER_REJECTED'
  | 'INVALID_QUANTITY'
  | 'INVALID_INTERVAL'
  | 'CAPACITY_EXCEEDED'
  | 'SUBSTITUTION_REQUIRED';

export interface CanonicalEntityIdentity {
  organizationId: string;
  companyId: string;
  propertyId?: string;
  venueId: string;
  businessUnitId?: string;
  supplierId: string;
  catalogItemId: string;
  variantId?: string;
  resourceId?: string;
  customerId?: string;
  intervalStartAt?: string;
  intervalEndAt?: string;
  timeZone: string;
}

export interface SubstitutionRecord {
  id: string;
  orderId: string;
  lineId: string;
  itemType: CanonicalItemType15;
  originalRefId: string;
  substitutedRefId: string;
  originalVenueId: string;
  substitutedVenueId: string;
  reason: string;
  requestedBy: string;
  acceptedAt: string;
  createdAt: string;
}

export type ResourceCalendarEntryStatus =
  | 'HELD'
  | 'CONFIRMED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'RELEASED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'BLOCKED';

export interface ResourceCalendarEntry {
  id: string;
  resourceId: string;
  resourceKind: ResourceKind13;
  supplierId: string;
  venueId: string;
  propertyId?: string;
  startAt: string;
  endAt: string;
  prepStartAt?: string;
  cleanEndAt?: string;
  timeZone: string;
  quantity: number;
  capacity: number;
  holdExpiresAt?: string;
  status: ResourceCalendarEntryStatus;
  sourceTxnType: CanonicalItemType15 | 'MAINTENANCE' | 'LEAVE' | 'PMS_RESERVATION' | 'VEHICLE_RENTAL' | 'LEGACY_BOOKING';
  sourceTxnId: string;
  sourceLineId?: string;
  revision: number;
  releasedAt?: string;
  releaseIdempotencyKey?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceConflictResult {
  hasConflict: boolean;
  resourceId: string;
  resourceKind: ResourceKind13;
  requestedQty: number;
  capacity: number;
  usedQty: number;
  availableQty: number;
  conflictingEntryIds: string[];
  reason?: string;
}

// 5-Axis Lifecycle Separation for Phase 05
export type BookingAxisStatus = 'DRAFT' | 'HELD' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED';
export type FinancialAxisStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID_SIMULATED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'DEPOSIT_HELD' | 'DEPOSIT_RELEASED';
export type ServiceExecutionAxisStatus = 'NOT_STARTED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'NO_SHOW' | 'ABORTED';
export type ResourceAxisStatus = 'UNALLOCATED' | 'HELD' | 'ALLOCATED' | 'IN_USE' | 'RELEASED' | 'CONSUMED';
export type EntitlementAxisStatus = 'NOT_APPLICABLE' | 'PENDING' | 'ACTIVE' | 'PARTIALLY_USED' | 'EXHAUSTED' | 'REVOKED' | 'EXPIRED';

export interface DomainLifecycleAxes {
  bookingStatus: BookingAxisStatus;
  financialStatus: FinancialAxisStatus;
  serviceExecutionStatus: ServiceExecutionAxisStatus;
  resourceStatus: ResourceAxisStatus;
  entitlementStatus: EntitlementAxisStatus;
}

export type StateMachineAction =
  | 'CREATE_HOLD'
  | 'CONFIRM'
  | 'CHECK_IN'
  | 'START'
  | 'FULFILL'
  | 'PARTIAL_FULFILL'
  | 'RELEASE_HOLD'
  | 'EXPIRE_HOLD'
  | 'CANCEL'
  | 'REFUND'
  | 'PARTIAL_REFUND'
  | 'RELEASE_RESOURCE'
  | 'REVOKE_ENTITLEMENT';

export interface DomainTransitionAuditEntry {
  id: string;
  orderId?: string;
  lineId?: string;
  itemType: CanonicalItemType15;
  domainEntityId: string;
  action: StateMachineAction;
  fromStatus: string;
  toStatus: string;
  actorRole: PermissionActorRole;
  actorId: string;
  supplierId: string;
  venueId: string;
  allowed: boolean;
  reason?: string;
  createdAt: string;
}

export interface EntitlementRevocationRecord {
  id: string;
  entityType: 'GIFT_VOUCHER' | 'MEMBERSHIP_ENTITLEMENT' | 'SERVICE_PACKAGE_WALLET' | 'ATTRACTION_TICKET';
  entityId: string;
  orderId: string;
  lineId: string;
  reason: string;
  revokedAt: string;
  revokedBy: string;
  idempotencyKey: string;
}

export interface ReconciliationExceptionRecord {
  id: string;
  severity: 'ERROR' | 'WARNING';
  category:
    | 'ORDER_PAYMENT_MISMATCH'
    | 'REFUND_EXCEEDS_PAID'
    | 'DEPOSIT_MISMATCH'
    | 'DUPLICATE_LEDGER_ENTRY'
    | 'CALENDAR_CONFLICT'
    | 'ORPHAN_CALENDAR_HOLD'
    | 'EXPIRED_HOLD_ACTIVE'
    | 'CROSS_SUPPLIER_MISMATCH'
    | 'SUPPLIER_SETTLEMENT_DRIFT'
    | 'AFFILIATE_COMMISSION_DRIFT';
  sourceId: string;
  message: string;
  venueId?: string;
  supplierId?: string;
  amountDeltaVnd?: number;
}

export interface Release05ReconciliationReport {
  checkedAt: string;
  balanced: boolean;
  ordersChecked: number;
  ledgerEntriesChecked: number;
  calendarEntriesChecked: number;
  totalCashCollectedVnd: number;
  totalRefundedVnd: number;
  totalDepositLiabilityVnd: number;
  totalEarnedRevenueVnd: number;
  totalDeferredRevenueVnd: number;
  totalSupplierPayableVnd: number;
  totalAffiliateCommissionVnd: number;
  exceptions: ReconciliationExceptionRecord[];
}

export interface PreparationTaskOverrideRecord {
  status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELLED';
  actorId: string;
  updatedAt: string;
}

export interface Release05DatabaseSlice {
  migrationVersion: number;
  calendarEntries: ResourceCalendarEntry[];
  substitutions: SubstitutionRecord[];
  entitlementRevocations: EntitlementRevocationRecord[];
  domainTransitionAudit: DomainTransitionAuditEntry[];
  preparationTaskOverrides?: Record<string, PreparationTaskOverrideRecord>;
}
