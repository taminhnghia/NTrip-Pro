import type { LifecycleStatus, StateTransitionAuditEntry } from '../types/release02';
import type { MultiServiceBooking, ServiceItemStatus } from '../types/multiService';
import { createStableId } from '../utils/timezone';

/**
 * Normalizes legacy V1.8.0 status labels into canonical Phase 03 lifecycle statuses.
 */
export function normalizeLifecycleStatus(status: string): LifecycleStatus {
  if (status === 'HOLD') return 'HELD';
  if (status === 'SCHEDULED') return 'CONFIRMED';
  if (status === 'IN_VISIT') return 'IN_PROGRESS';
  if (status === 'PARTIALLY_CANCELLED') return 'CONFIRMED';
  return status as LifecycleStatus;
}

const ALLOWED_SERVICE_ITEM_TRANSITIONS: Record<LifecycleStatus, LifecycleStatus[]> = {
  DRAFT: ['HELD', 'CONFIRMED', 'CANCELLED'],
  HELD: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ARRIVED', 'WAITING', 'PREPARING', 'CANCELLED', 'NO_SHOW'],
  ARRIVED: ['WAITING', 'PREPARING', 'READY', 'IN_PROGRESS', 'CANCELLED'],
  WAITING: ['PREPARING', 'READY', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  PREPARING: ['READY', 'IN_PROGRESS', 'CANCELLED'],
  READY: ['IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  IN_PROGRESS: ['PAUSED', 'COMPLETED', 'CANCELLED'],
  PAUSED: ['IN_PROGRESS', 'CANCELLED'],
  COMPLETED: ['SETTLEMENT_PENDING', 'CLOSED'],
  SETTLEMENT_PENDING: ['CLOSED'],
  CANCELLED: [],
  NO_SHOW: [],
  CLOSED: [],
};

const ALLOWED_BOOKING_TRANSITIONS: Record<LifecycleStatus, LifecycleStatus[]> = {
  DRAFT: ['HELD', 'CONFIRMED', 'CANCELLED'],
  HELD: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ARRIVED', 'WAITING', 'PREPARING', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  ARRIVED: ['WAITING', 'PREPARING', 'READY', 'IN_PROGRESS', 'CANCELLED'],
  WAITING: ['PREPARING', 'READY', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  PREPARING: ['READY', 'IN_PROGRESS', 'CANCELLED'],
  READY: ['IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
  IN_PROGRESS: ['PAUSED', 'COMPLETED', 'SETTLEMENT_PENDING', 'CANCELLED'],
  PAUSED: ['IN_PROGRESS', 'CANCELLED'],
  COMPLETED: ['SETTLEMENT_PENDING', 'CLOSED'],
  SETTLEMENT_PENDING: ['CLOSED'],
  CANCELLED: [],
  NO_SHOW: [],
  CLOSED: [],
};

export interface TransitionValidationResult {
  allowed: boolean;
  from: LifecycleStatus;
  to: LifecycleStatus;
  reason?: string;
}

export function validateServiceItemTransition(
  currentStatus: ServiceItemStatus | string,
  nextStatus: ServiceItemStatus | string,
  actorRole: string
): TransitionValidationResult {
  const from = normalizeLifecycleStatus(currentStatus);
  const to = normalizeLifecycleStatus(nextStatus);

  if (from === to) {
    return { allowed: true, from, to };
  }

  // Prevent unauthorized direct completion by guest/customer/anonymous roles
  if ((to === 'COMPLETED' || to === 'CLOSED') && ['CUSTOMER', 'GUEST', 'ANONYMOUS'].includes(actorRole.toUpperCase())) {
    return {
      allowed: false,
      from,
      to,
      reason: `Role ${actorRole} is not authorized to mark service item as ${to}.`,
    };
  }

  // Special guard for legacy DELAYED status allowing operational recovery
  if (currentStatus === 'DELAYED' && (to === 'IN_PROGRESS' || to === 'PREPARING' || to === 'READY' || to === 'CANCELLED')) {
    return { allowed: true, from: 'CONFIRMED', to };
  }

  const validTargets = ALLOWED_SERVICE_ITEM_TRANSITIONS[from] ?? [];
  if (!validTargets.includes(to)) {
    return {
      allowed: false,
      from,
      to,
      reason: `Invalid transition for service item: ${from} → ${to}. Allowed next: ${validTargets.join(', ') || 'none'}.`,
    };
  }

  return { allowed: true, from, to };
}

export function validateBookingTransition(
  currentStatus: MultiServiceBooking['status'] | string,
  nextStatus: MultiServiceBooking['status'] | string,
  actorRole: string
): TransitionValidationResult {
  const from = normalizeLifecycleStatus(currentStatus);
  const to = normalizeLifecycleStatus(nextStatus);

  if (from === to) return { allowed: true, from, to };

  if ((to === 'COMPLETED' || to === 'CLOSED') && ['CUSTOMER', 'GUEST', 'ANONYMOUS'].includes(actorRole.toUpperCase())) {
    return {
      allowed: false,
      from,
      to,
      reason: `Role ${actorRole} is not authorized to close or complete bookings.`,
    };
  }

  const validTargets = ALLOWED_BOOKING_TRANSITIONS[from] ?? [];
  if (!validTargets.includes(to)) {
    return {
      allowed: false,
      from,
      to,
      reason: `Invalid booking transition: ${from} → ${to}. Allowed next: ${validTargets.join(', ') || 'none'}.`,
    };
  }

  return { allowed: true, from, to };
}

export function createStateAuditEntry(params: {
  entityType: 'BOOKING' | 'SERVICE_ITEM';
  entityId: string;
  previousStatus: string;
  nextStatus: string;
  actorName: string;
  actorRole: string;
  reason: string;
}): StateTransitionAuditEntry {
  return {
    id: createStableId('aud'),
    entityType: params.entityType,
    entityId: params.entityId,
    previousStatus: params.previousStatus,
    nextStatus: params.nextStatus,
    actorName: params.actorName,
    actorRole: params.actorRole,
    reason: params.reason,
    timestamp: new Date().toISOString(),
  };
}
