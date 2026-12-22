import type { PermissionActorRole, ProtectedActionKey } from '../types/release04';

/**
 * CLIENT-SIDE DEMO PERMISSION MATRIX (Release 04 — Phase 03)
 *
 * IMPORTANT SECURITY DISCLOSURE:
 * These guards enforce UX and local DEMO service separation ONLY.
 * They are NOT production backend authorization or security controls.
 */
export const PERMISSION_MATRIX_V4: Record<ProtectedActionKey, PermissionActorRole[]> = {
  // Customer self-service actions
  CREATE_BOOKING: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  CONFIRM_QUOTE: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  SIMULATE_CUSTOMER_PAYMENT: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'],
  VIEW_OWN_BOOKING: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'],
  REQUEST_RESCHEDULE: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  REQUEST_CANCELLATION: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  REQUEST_REFUND: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  CONTACT_SUPPORT: ['CUSTOMER', 'EMPLOYEE', 'MANAGER', 'ADMIN'],
  SUBMIT_REVIEW: ['CUSTOMER', 'ADMIN'],

  // Employee operational actions
  OPERATOR_CONFIRM_BOOKING: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  CHECK_IN_CUSTOMER: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  START_SERVICE: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  UPDATE_SERVICE_PROGRESS: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  COMPLETE_SERVICE: ['EMPLOYEE', 'MANAGER', 'ADMIN'],
  RECORD_EXCEPTION: ['EMPLOYEE', 'MANAGER', 'ADMIN'],

  // Manager approval actions
  APPROVE_DISCOUNT: ['MANAGER', 'ADMIN'],
  APPROVE_CANCELLATION_EXCEPTION: ['MANAGER', 'ADMIN'],
  APPROVE_REFUND: ['MANAGER', 'FINANCE', 'ADMIN'],
  RESOLVE_DISPUTE: ['MANAGER', 'FINANCE', 'ADMIN'],

  // Finance settlement & ledger actions
  RECORD_COLLECTION: ['FINANCE', 'MANAGER', 'ADMIN'],
  RECONCILE_TRANSACTIONS: ['FINANCE', 'MANAGER', 'ADMIN'],
  APPROVE_SETTLEMENT: ['FINANCE', 'ADMIN'],
  REVIEW_LEDGER_EXCEPTIONS: ['FINANCE', 'ADMIN'],
};

export function isActionAllowedForRole(
  role: PermissionActorRole,
  action: ProtectedActionKey
): boolean {
  const allowed = PERMISSION_MATRIX_V4[action];
  return Array.isArray(allowed) && allowed.includes(role);
}

export function assertPermissionV4(
  role: PermissionActorRole,
  action: ProtectedActionKey
): { ok: boolean; error?: string } {
  if (isActionAllowedForRole(role, action)) {
    return { ok: true };
  }
  return {
    ok: false,
    error: `Permission denied in DEMO guard: role "${role}" cannot perform "${action}". Allowed: ${PERMISSION_MATRIX_V4[action].join(', ')}.`,
  };
}
