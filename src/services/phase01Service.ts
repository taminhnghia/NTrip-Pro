import type {
  CashierShift,
  CashierShiftEntry,
  DepositBalanceSummary,
  DepositLedgerEntry,
  DepositTxnKind,
  ExtendedRentalStatus,
  IndependentGuestAccount,
  OperationJournalEntry,
  ReconciliationFinding,
  RentalStatusHistoryEntry,
  SupplierInboxRequest,
} from '../types/mega';

export interface ReconcilableRental {
  id: string;
  rentalNumber: string;
  propertyId: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  assignedVehicleId?: string;
  pricingSnapshot?: {
    totalVnd?: number;
    refundableDepositVnd?: number;
    commissionAmountVnd?: number;
  };
}

export interface ReconcilableFolioCharge {
  id: string;
  rentalId?: string;
  propertyId: string;
  category?: string;
  status?: string;
  amountVnd: number;
}

export interface ReconcilableSettlement {
  id?: string;
  rentalId: string;
  propertyId: string;
  balanceDueVnd?: number;
  netBalanceVnd?: number;
  refundMethod?: string;
}

// ==================================================
// EXTENDED RENTAL LIFECYCLE & TRANSITION GUARDS
// ==================================================

export const EXTENDED_RENTAL_TRANSITIONS: Record<ExtendedRentalStatus, ExtendedRentalStatus[]> = {
  DRAFT: ['QUOTED', 'HELD', 'PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
  QUOTED: ['HELD', 'PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
  HELD: ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED', 'NO_SHOW'],
  PENDING_CONFIRMATION: ['CONFIRMED', 'REJECTED', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['READY_FOR_HANDOVER', 'CANCELLED', 'NO_SHOW', 'DISPUTED'],
  READY_FOR_HANDOVER: ['HANDED_OVER', 'CANCELLED', 'NO_SHOW'],
  HANDED_OVER: ['IN_USE', 'RETURN_OVERDUE', 'RETURNED', 'DISPUTED'],
  IN_USE: ['RETURN_OVERDUE', 'RETURNED', 'DISPUTED'],
  RETURN_OVERDUE: ['RETURNED', 'DISPUTED', 'SETTLEMENT_PENDING'],
  RETURNED: ['INSPECTED', 'DISPUTED'],
  INSPECTED: ['SETTLEMENT_PENDING', 'SETTLED', 'DISPUTED'],
  SETTLEMENT_PENDING: ['SETTLED', 'DISPUTED'],
  SETTLED: ['COMPLETED', 'DISPUTED'],
  COMPLETED: ['DISPUTED'],
  DISPUTED: ['INSPECTED', 'SETTLEMENT_PENDING', 'SETTLED', 'COMPLETED', 'CANCELLED'],
  CANCELLED: [],
  REJECTED: [],
  NO_SHOW: [],
};

export function normalizeToExtendedStatus(status: string): ExtendedRentalStatus {
  if (status === 'ACTIVE') return 'IN_USE';
  if (status === 'OVERDUE') return 'RETURN_OVERDUE';
  if (status === 'WAITING_PARTNER') return 'PENDING_CONFIRMATION';
  if (status === 'AWAITING_PAYMENT') return 'SETTLEMENT_PENDING';
  if (status in EXTENDED_RENTAL_TRANSITIONS) return status as ExtendedRentalStatus;
  return 'DRAFT';
}

export function canTransitionExtendedRental(from: string, to: ExtendedRentalStatus): boolean {
  const normalizedFrom = normalizeToExtendedStatus(from);
  return EXTENDED_RENTAL_TRANSITIONS[normalizedFrom].includes(to);
}

export function assertCanHandoverRental(status: string): { allowed: boolean; reason?: string } {
  const norm = normalizeToExtendedStatus(status);
  if (norm === 'CONFIRMED' || norm === 'READY_FOR_HANDOVER') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Cannot hand over rental while status is ${norm}. Must be CONFIRMED or READY_FOR_HANDOVER.`,
  };
}

export function createRentalStatusHistory(
  rentalId: string,
  fromStatus: string | null,
  toStatus: ExtendedRentalStatus,
  actorName: string,
  reason?: string
): RentalStatusHistoryEntry {
  return {
    id: `rsh_${rentalId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    rentalId,
    fromStatus: fromStatus ? normalizeToExtendedStatus(fromStatus) : null,
    toStatus,
    actorName,
    reason,
    timestamp: new Date().toISOString(),
  };
}

// ==================================================
// PARTNER RENTAL INBOX ACTIONS
// ==================================================

export function applySupplierInboxAction(
  req: SupplierInboxRequest,
  action: 'ACCEPT' | 'REJECT' | 'COUNTEROFFER' | 'TIMEOUT' | 'REASSIGN' | 'CANCEL' | 'CONFIRM_DELIVERY' | 'CONFIRM_PICKUP',
  payload?: { offeredPriceVnd?: number; alternativeVehicleLabel?: string; note?: string; newPartnerId?: string; newPartnerName?: string }
): { ok: boolean; updated?: SupplierInboxRequest; error?: string } {
  const now = new Date().toISOString();
  if (req.status === 'CANCELLED' && action !== 'REASSIGN') {
    return { ok: false, error: 'Cancelled partner request cannot be updated.' };
  }
  switch (action) {
    case 'ACCEPT':
      if (req.status === 'REJECTED' || req.status === 'TIMEOUT') {
        return { ok: false, error: `Cannot accept request in ${req.status} state.` };
      }
      return { ok: true, updated: { ...req, status: 'ACCEPTED', note: payload?.note ?? req.note, updatedAt: now } };
    case 'REJECT':
      return { ok: true, updated: { ...req, status: 'REJECTED', note: payload?.note ?? 'Rejected by supplier', updatedAt: now } };
    case 'COUNTEROFFER':
      if (!payload?.offeredPriceVnd || payload.offeredPriceVnd <= 0) {
        return { ok: false, error: 'Counteroffer price must be positive integer VND.' };
      }
      return {
        ok: true,
        updated: {
          ...req,
          status: 'COUNTEROFFERED',
          offeredPriceVnd: Math.round(payload.offeredPriceVnd),
          alternativeVehicleLabel: payload.alternativeVehicleLabel ?? req.alternativeVehicleLabel,
          note: payload.note ?? req.note,
          updatedAt: now,
        },
      };
    case 'TIMEOUT':
      return { ok: true, updated: { ...req, status: 'TIMEOUT', updatedAt: now } };
    case 'REASSIGN':
      if (!payload?.newPartnerId || !payload?.newPartnerName) {
        return { ok: false, error: 'New supplier partner is required for reassignment.' };
      }
      return {
        ok: true,
        updated: {
          ...req,
          supplierPartnerId: payload.newPartnerId,
          supplierPartnerName: payload.newPartnerName,
          status: 'REASSIGNED',
          note: payload.note ?? `Reassigned to ${payload.newPartnerName}`,
          updatedAt: now,
        },
      };
    case 'CANCEL':
      return { ok: true, updated: { ...req, status: 'CANCELLED', note: payload?.note ?? req.note, updatedAt: now } };
    case 'CONFIRM_DELIVERY':
      return { ok: true, updated: { ...req, deliveryConfirmed: true, updatedAt: now } };
    case 'CONFIRM_PICKUP':
      return { ok: true, updated: { ...req, pickupConfirmed: true, updatedAt: now } };
  }
}

// ==================================================
// CANONICAL DEPOSIT LEDGER & INVARIANT ENGINE
// ==================================================

const WAIVER_ALLOWED_ROLES = new Set(['OWNER', 'SUPER_ADMIN', 'ADMIN', 'GENERAL_MANAGER', 'FINANCE_MANAGER', 'ACCOUNTANT', 'MANAGER']);

export function computeDepositBalance(
  rentalId: string,
  requiredDepositVnd: number,
  ledger: DepositLedgerEntry[]
): DepositBalanceSummary {
  const entries = ledger.filter((e) => e.rentalId === rentalId);
  let collectedVnd = 0;
  let refundedVnd = 0;
  let deductedVnd = 0;
  let waivedVnd = 0;
  let overageReceivableVnd = 0;

  for (const e of entries) {
    const amt = Math.round(e.amountVnd);
    if (e.kind === 'COLLECTION') collectedVnd += amt;
    else if (e.kind === 'REFUND') refundedVnd += amt;
    else if (e.kind === 'DEDUCTION') deductedVnd += amt;
    else if (e.kind === 'WAIVER') waivedVnd += amt;
    else if (e.kind === 'RECEIVABLE_OVERAGE') overageReceivableVnd += amt;
  }

  const remainingHeldVnd = collectedVnd - refundedVnd - deductedVnd;
  const effectiveRequired = Math.max(0, Math.round(requiredDepositVnd) - waivedVnd);
  const outstandingToCollectVnd = Math.max(0, effectiveRequired - collectedVnd);
  const invariantValid =
    remainingHeldVnd >= 0 &&
    collectedVnd >= 0 &&
    refundedVnd >= 0 &&
    deductedVnd >= 0 &&
    remainingHeldVnd === collectedVnd - refundedVnd - deductedVnd;

  return {
    rentalId,
    requiredDepositVnd: Math.round(requiredDepositVnd),
    collectedVnd,
    refundedVnd,
    deductedVnd,
    waivedVnd,
    overageReceivableVnd,
    remainingHeldVnd,
    outstandingToCollectVnd,
    invariantValid,
  };
}

export function appendDepositEntry(
  existing: DepositLedgerEntry[],
  input: {
    rentalId: string;
    reservationId?: string;
    propertyId: string;
    kind: DepositTxnKind;
    amountVnd: number;
    method: DepositLedgerEntry['method'];
    authorizedBy: string;
    actorRole: string;
    note: string;
    idempotencyKey: string;
    requiredDepositVnd: number;
  }
): { ok: boolean; entry?: DepositLedgerEntry; summary?: DepositBalanceSummary; error?: string } {
  const amount = Math.round(input.amountVnd);
  if (amount <= 0) return { ok: false, error: 'Deposit transaction amount must be > 0 VND.' };

  if (existing.some((e) => e.idempotencyKey === input.idempotencyKey)) {
    return { ok: false, error: `Duplicate deposit operation rejected (idempotencyKey: ${input.idempotencyKey}).` };
  }

  const current = computeDepositBalance(input.rentalId, input.requiredDepositVnd, existing);

  if (input.kind === 'REFUND') {
    if (current.collectedVnd === 0) {
      return { ok: false, error: 'Cannot refund deposit when no deposit has been collected.' };
    }
    if (amount > current.remainingHeldVnd) {
      return { ok: false, error: `Refund ${amount} exceeds remaining held deposit ${current.remainingHeldVnd}.` };
    }
  }

  if (input.kind === 'DEDUCTION') {
    if (amount > current.remainingHeldVnd) {
      return { ok: false, error: `Deduction ${amount} exceeds remaining held deposit ${current.remainingHeldVnd}. Record overage as RECEIVABLE_OVERAGE.` };
    }
  }

  if (input.kind === 'WAIVER') {
    if (!WAIVER_ALLOWED_ROLES.has(input.actorRole.toUpperCase())) {
      return { ok: false, error: `Role ${input.actorRole} is not authorized to waive deposits.` };
    }
  }

  const entry: DepositLedgerEntry = {
    id: `dep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    idempotencyKey: input.idempotencyKey,
    rentalId: input.rentalId,
    reservationId: input.reservationId,
    propertyId: input.propertyId,
    kind: input.kind,
    amountVnd: amount,
    method: input.kind === 'WAIVER' ? 'WAIVER' : input.method,
    authorizedBy: input.authorizedBy,
    note: input.note,
    createdAt: new Date().toISOString(),
  };

  const next = [...existing, entry];
  return {
    ok: true,
    entry,
    summary: computeDepositBalance(input.rentalId, input.requiredDepositVnd, next),
  };
}

// ==================================================
// DAMAGE DISPUTE & OVERAGE SETTLEMENT
// ==================================================

export function computeDamageSettlementSplit(
  remainingHeldDepositVnd: number,
  damageChargeVnd: number
): { deductedFromDepositVnd: number; overageReceivableVnd: number; refundToGuestVnd: number } {
  const held = Math.max(0, Math.round(remainingHeldDepositVnd));
  const damage = Math.max(0, Math.round(damageChargeVnd));
  const deductedFromDepositVnd = Math.min(held, damage);
  const overageReceivableVnd = Math.max(0, damage - held);
  const refundToGuestVnd = Math.max(0, held - deductedFromDepositVnd);
  return { deductedFromDepositVnd, overageReceivableVnd, refundToGuestVnd };
}

// ==================================================
// EXTENSION REPRICING (PRESERVING ORIGINAL SNAPSHOT)
// ==================================================

export interface ExtensionRepriceResult {
  extraDays: number;
  incrementalChargeVnd: number;
  incrementalCommissionVnd: number;
  incrementalSupplierCostVnd: number;
  newTotalVnd: number;
  originalSnapshotPreserved: boolean;
}

export function calculateRentalExtensionReprice(params: {
  currentReturnAt: string;
  newReturnAt: string;
  dailyRateVnd: number;
  currentTotalVnd: number;
  commissionRatePercent: number;
  supplierRatePercent: number;
  alreadyAppliedExtraHours?: number;
}): { ok: boolean; result?: ExtensionRepriceResult; error?: string } {
  const oldMs = new Date(params.currentReturnAt).getTime();
  const newMs = new Date(params.newReturnAt).getTime();
  if (!Number.isFinite(oldMs) || !Number.isFinite(newMs) || newMs <= oldMs) {
    return { ok: false, error: 'New return time must be strictly after current return time.' };
  }
  const extraHours = Math.ceil((newMs - oldMs) / (1000 * 60 * 60));
  if (params.alreadyAppliedExtraHours && extraHours <= params.alreadyAppliedExtraHours) {
    return { ok: false, error: 'Duplicate extension duration already repriced.' };
  }
  const extraDays = Math.max(1, Math.ceil(extraHours / 24));
  const incrementalChargeVnd = Math.round(extraDays * Math.max(0, params.dailyRateVnd));
  const incrementalCommissionVnd = Math.round((incrementalChargeVnd * params.commissionRatePercent) / 100);
  const incrementalSupplierCostVnd = Math.round((incrementalChargeVnd * params.supplierRatePercent) / 100);
  return {
    ok: true,
    result: {
      extraDays,
      incrementalChargeVnd,
      incrementalCommissionVnd,
      incrementalSupplierCostVnd,
      newTotalVnd: Math.round(params.currentTotalVnd) + incrementalChargeVnd,
      originalSnapshotPreserved: true,
    },
  };
}

// ==================================================
// CANCELLATION REVERSAL CALCULATOR
// ==================================================

export type CancellationTier = 'FREE' | 'PARTIAL' | 'FULL' | 'NO_SHOW';

export function calculateCancellationReversal(params: {
  tier: CancellationTier;
  rentalSubtotalVnd: number;
  depositHeldVnd: number;
  partialFeePercent?: number;
}): {
  cancellationFeeVnd: number;
  chargeReversalVnd: number;
  depositDeductedVnd: number;
  depositRefundableVnd: number;
  releaseVehicle: boolean;
} {
  const subtotal = Math.max(0, Math.round(params.rentalSubtotalVnd));
  const held = Math.max(0, Math.round(params.depositHeldVnd));
  let cancellationFeeVnd = 0;

  if (params.tier === 'FREE') cancellationFeeVnd = 0;
  else if (params.tier === 'PARTIAL') cancellationFeeVnd = Math.round((subtotal * (params.partialFeePercent ?? 30)) / 100);
  else if (params.tier === 'FULL') cancellationFeeVnd = subtotal;
  else if (params.tier === 'NO_SHOW') cancellationFeeVnd = Math.round(subtotal * 0.5);

  const chargeReversalVnd = Math.max(0, subtotal - cancellationFeeVnd);
  const depositDeductedVnd = Math.min(held, cancellationFeeVnd);
  const depositRefundableVnd = Math.max(0, held - depositDeductedVnd);
  return {
    cancellationFeeVnd,
    chargeReversalVnd,
    depositDeductedVnd,
    depositRefundableVnd,
    releaseVehicle: true,
  };
}

// ==================================================
// CHECKOUT MODES A / B / C (SHARED FRONTDESK)
// ==================================================

export type CheckoutCoordinationMode = 'A_COMPLETE_ALL' | 'B_KEEP_RENTAL_ACTIVE' | 'C_TRANSFER_INDEPENDENT_ACCOUNT';

export function buildIndependentGuestAccount(params: {
  sourceReservationId: string;
  guestId?: string;
  guestName: string;
  guestPhone: string;
  propertyId: string;
  companyId: string;
  transferredServiceIds: string[];
  balanceDueVnd: number;
  depositHeldVnd: number;
}): IndependentGuestAccount {
  return {
    id: `iga_${params.sourceReservationId}_${Date.now()}`,
    sourceReservationId: params.sourceReservationId,
    guestId: params.guestId,
    guestName: params.guestName,
    guestPhone: params.guestPhone,
    propertyId: params.propertyId,
    companyId: params.companyId,
    transferredServiceIds: params.transferredServiceIds,
    balanceDueVnd: Math.max(0, Math.round(params.balanceDueVnd)),
    depositHeldVnd: Math.max(0, Math.round(params.depositHeldVnd)),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
}

// ==================================================
// CASHIER SHIFT MANAGEMENT
// ==================================================

export function computeShiftExpectedCash(shift: CashierShift): number {
  let cash = Math.round(shift.openingCashVnd);
  for (const e of shift.entries) {
    const amt = Math.round(e.amountVnd);
    if (e.kind === 'CASH_SALE' || e.kind === 'CASH_DEPOSIT_IN' || e.kind === 'ADJUSTMENT') cash += amt;
    else if (e.kind === 'CASH_REFUND_OUT' || e.kind === 'CASH_PAYOUT') cash -= amt;
  }
  return cash;
}

export function addEntryToCashierShift(
  shift: CashierShift,
  input: {
    idempotencyKey: string;
    kind: CashierShiftEntry['kind'];
    amountVnd: number;
    referenceId: string;
    note: string;
    isCash: boolean;
  }
): { ok: boolean; shift?: CashierShift; error?: string } {
  if (shift.status === 'CLOSED') {
    return { ok: false, error: 'Cannot modify a CLOSED cashier shift.' };
  }
  if (shift.entries.some((e) => e.idempotencyKey === input.idempotencyKey)) {
    return { ok: false, error: 'Duplicate cashier shift entry rejected.' };
  }
  const amount = Math.round(input.amountVnd);
  if (!input.isCash) {
    // Non-cash payments NEVER alter expected physical closing cash
    return {
      ok: true,
      shift: {
        ...shift,
        nonCashTotalVnd: Math.round(shift.nonCashTotalVnd) + amount,
      },
    };
  }
  const entry: CashierShiftEntry = {
    id: `cse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    idempotencyKey: input.idempotencyKey,
    shiftId: shift.id,
    kind: input.kind,
    amountVnd: amount,
    referenceId: input.referenceId,
    note: input.note,
    createdAt: new Date().toISOString(),
  };
  const nextEntries = [...shift.entries, entry];
  const updated: CashierShift = {
    ...shift,
    entries: nextEntries,
    expectedClosingCashVnd: computeShiftExpectedCash({ ...shift, entries: nextEntries }),
  };
  return { ok: true, shift: updated };
}

export function closeCashierShift(
  shift: CashierShift,
  actualClosingCashVnd: number,
  approvedBy: string,
  handoverNote?: string
): { ok: boolean; shift?: CashierShift; error?: string } {
  if (shift.status === 'CLOSED') {
    return { ok: false, error: 'Shift is already CLOSED.' };
  }
  const expected = computeShiftExpectedCash(shift);
  const actual = Math.round(actualClosingCashVnd);
  const discrepancy = actual - expected;
  return {
    ok: true,
    shift: {
      ...shift,
      expectedClosingCashVnd: expected,
      actualClosingCashVnd: actual,
      discrepancyVnd: discrepancy,
      status: discrepancy === 0 ? 'CLOSED' : 'PENDING_APPROVAL',
      approvedBy: discrepancy === 0 ? approvedBy : undefined,
      handoverNote,
      closedAt: new Date().toISOString(),
    },
  };
}

// ==================================================
// RECONCILIATION CENTER (10 ANOMALY CHECKS)
// ==================================================

export function runReconciliationScan(input: {
  rentals: ReconcilableRental[];
  folioCharges: ReconcilableFolioCharge[];
  settlements: ReconcilableSettlement[];
  depositLedger: DepositLedgerEntry[];
  shifts: CashierShift[];
  nowIso?: string;
}): ReconciliationFinding[] {
  const findings: ReconciliationFinding[] = [];
  const nowMs = new Date(input.nowIso ?? new Date().toISOString()).getTime();

  // 1. DUPLICATE_CHARGE
  const chargeKeyCount = new Map<string, number>();
  for (const c of input.folioCharges) {
    if (c.status === 'VOIDED') continue;
    const key = `${c.rentalId}|${c.category}|${c.amountVnd}`;
    const count = (chargeKeyCount.get(key) ?? 0) + 1;
    chargeKeyCount.set(key, count);
    if (count === 2) {
      findings.push({
        id: `rec_dup_${c.id}`,
        code: 'DUPLICATE_CHARGE',
        severity: 'HIGH',
        entityId: c.rentalId ?? c.id,
        propertyId: c.propertyId,
        financialImpactVnd: Math.round(c.amountVnd),
        description: `Potential duplicate folio charge (${c.category}: ${c.amountVnd} VND).`,
        suggestedAction: 'Review and void duplicate folio line item.',
        resolved: false,
      });
    }
  }

  // 2. MISSING_CHARGE & 6. CANCELLED_ACTIVE_CHARGE & 7. SETTLED_WITH_BALANCE & 9. EXPIRED_HOLD
  for (const r of input.rentals) {
    const rCharges = input.folioCharges.filter((c) => c.rentalId === r.id && c.status !== 'VOIDED');
    if ((r.status === 'HANDED_OVER' || r.status === 'ACTIVE' || r.status === 'RETURNED' || r.status === 'COMPLETED') && rCharges.length === 0) {
      findings.push({
        id: `rec_miss_${r.id}`,
        code: 'MISSING_CHARGE',
        severity: 'MEDIUM',
        entityId: r.id,
        propertyId: r.propertyId,
        financialImpactVnd: Math.round(r.pricingSnapshot?.totalVnd ?? 0),
        description: `Rental ${r.rentalNumber} is ${r.status} with zero folio charges posted.`,
        suggestedAction: 'Post rental revenue charge to guest folio.',
        resolved: false,
      });
    }
    if (r.status === 'CANCELLED' && rCharges.some((c) => c.status === 'POSTED')) {
      findings.push({
        id: `rec_canc_${r.id}`,
        code: 'CANCELLED_ACTIVE_CHARGE',
        severity: 'HIGH',
        entityId: r.id,
        propertyId: r.propertyId,
        financialImpactVnd: rCharges.filter((c) => c.status === 'POSTED').reduce((s, c) => s + Math.round(c.amountVnd), 0),
        description: `Cancelled rental ${r.rentalNumber} still has active POSTED folio charges.`,
        suggestedAction: 'Issue cancellation reversal or void folio lines.',
        resolved: false,
      });
    }
    if (r.status === 'SETTLED') {
      const bal = r.pricingSnapshot?.totalVnd ?? 0;
      const settlement = input.settlements.find((s) => s.rentalId === r.id);
      if (settlement && (settlement.balanceDueVnd ?? 0) > 0 && bal >= 0) {
        findings.push({
          id: `rec_setbal_${r.id}`,
          code: 'SETTLED_WITH_BALANCE',
          severity: 'CRITICAL',
          entityId: r.id,
          propertyId: r.propertyId,
          financialImpactVnd: Math.round(settlement.balanceDueVnd ?? 0),
          description: `Rental ${r.rentalNumber} marked SETTLED with balance due ${settlement.balanceDueVnd ?? 0} VND.`,
          suggestedAction: 'Collect outstanding balance or re-open settlement.',
          resolved: false,
        });
      }
    }
    if (r.status === 'HELD' && new Date(r.pickupAt).getTime() < nowMs) {
      findings.push({
        id: `rec_hold_${r.id}`,
        code: 'EXPIRED_HOLD',
        severity: 'LOW',
        entityId: r.id,
        propertyId: r.propertyId,
        financialImpactVnd: Math.round(r.pricingSnapshot?.totalVnd ?? 0),
        description: `Expired rental hold ${r.rentalNumber} past pickup time.`,
        suggestedAction: 'Release held vehicle back to available pool.',
        resolved: false,
      });
    }

    // 4. INVALID_DEPOSIT_BALANCE
    const dep = computeDepositBalance(r.id, r.pricingSnapshot?.refundableDepositVnd ?? 0, input.depositLedger);
    if (!dep.invariantValid) {
      findings.push({
        id: `rec_dep_${r.id}`,
        code: 'INVALID_DEPOSIT_BALANCE',
        severity: 'CRITICAL',
        entityId: r.id,
        propertyId: r.propertyId,
        financialImpactVnd: Math.abs(dep.remainingHeldVnd),
        description: `Invalid deposit ledger balance (${dep.remainingHeldVnd} VND) on rental ${r.rentalNumber}.`,
        suggestedAction: 'Audit deposit collection/refund/deduction entries immediately.',
        resolved: false,
      });
    }
  }

  // 3. MISSING_PAYMENT_REF
  for (const s of input.settlements) {
    if ((s.netBalanceVnd ?? 0) < 0 && s.refundMethod !== 'CASH' && !s.id) {
      findings.push({
        id: `rec_payref_${s.rentalId}`,
        code: 'MISSING_PAYMENT_REF',
        severity: 'MEDIUM',
        entityId: s.rentalId,
        propertyId: s.propertyId,
        financialImpactVnd: Math.abs(Math.round(s.netBalanceVnd ?? 0)),
        description: `Non-cash settlement missing payment reference.`,
        suggestedAction: 'Attach bank transfer or card authorization reference.',
        resolved: false,
      });
    }
  }

  // 5. DUPLICATE_COMMISSION
  const commSeen = new Set<string>();
  for (const r of input.rentals) {
    const commAmt = r.pricingSnapshot?.commissionAmountVnd ?? 0;
    if (commAmt > 0) {
      const k = `${r.id}|COMM`;
      if (commSeen.has(k)) {
        findings.push({
          id: `rec_dcomm_${r.id}`,
          code: 'DUPLICATE_COMMISSION',
          severity: 'HIGH',
          entityId: r.id,
          propertyId: r.propertyId,
          financialImpactVnd: Math.round(commAmt),
          description: `Duplicate commission detected on ${r.rentalNumber}.`,
          suggestedAction: 'Consolidate commission obligation entry.',
          resolved: false,
        });
      }
      commSeen.add(k);
    }
  }

  // 8. OVERLAPPING_RENTAL
  const activeByVehicle = new Map<string, ReconcilableRental[]>();
  for (const r of input.rentals) {
    if (['CANCELLED', 'REJECTED', 'COMPLETED', 'SETTLED', 'NO_SHOW'].includes(r.status) || !r.assignedVehicleId) continue;
    const list = activeByVehicle.get(r.assignedVehicleId) ?? [];
    list.push(r);
    activeByVehicle.set(r.assignedVehicleId, list);
  }
  for (const [vehicleId, list] of activeByVehicle.entries()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlap = new Date(a.pickupAt).getTime() < new Date(b.returnAt).getTime() && new Date(b.pickupAt).getTime() < new Date(a.returnAt).getTime();
        if (overlap) {
          findings.push({
            id: `rec_ovl_${a.id}_${b.id}`,
            code: 'OVERLAPPING_RENTAL',
            severity: 'CRITICAL',
            entityId: vehicleId,
            propertyId: a.propertyId,
            financialImpactVnd: Math.round(b.pricingSnapshot?.totalVnd ?? 0),
            description: `Vehicle ${vehicleId} double-booked by ${a.rentalNumber} and ${b.rentalNumber}.`,
            suggestedAction: 'Reassign one booking to another vehicle immediately.',
            resolved: false,
          });
        }
      }
    }
  }

  // 10. SHIFT_DISCREPANCY
  for (const sh of input.shifts) {
    if (typeof sh.discrepancyVnd === 'number' && sh.discrepancyVnd !== 0) {
      findings.push({
        id: `rec_shift_${sh.id}`,
        code: 'SHIFT_DISCREPANCY',
        severity: Math.abs(sh.discrepancyVnd) >= 200000 ? 'HIGH' : 'MEDIUM',
        entityId: sh.id,
        propertyId: sh.propertyId,
        responsibleEmployee: sh.cashierName,
        financialImpactVnd: Math.abs(Math.round(sh.discrepancyVnd)),
        description: `Cashier shift ${sh.shiftNumber} cash discrepancy of ${sh.discrepancyVnd} VND.`,
        suggestedAction: 'Manager must review and sign off discrepancy note.',
        resolved: sh.status === 'CLOSED',
      });
    }
  }

  return findings;
}

// ==================================================
// OPERATION JOURNAL HELPER
// ==================================================

export function createJournalEntry(
  idempotencyKey: string,
  operationType: string,
  entityId: string,
  payloadSummary: string,
  status: OperationJournalEntry['status'] = 'COMMITTED',
  error?: string
): OperationJournalEntry {
  const now = new Date().toISOString();
  return {
    id: `jrn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    idempotencyKey,
    operationType,
    entityId,
    status,
    payloadSummary,
    createdAt: now,
    completedAt: status === 'COMMITTED' || status === 'ROLLED_BACK' || status === 'FAILED' ? now : undefined,
    error,
  };
}
