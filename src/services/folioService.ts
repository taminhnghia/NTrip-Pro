import type {
  FolioPaymentEntry,
  GuestFolioCharge,
  MobilityRentalRecord,
} from '../types/v14';

export interface PostFolioChargeResult {
  charges: GuestFolioCharge[];
  charge: GuestFolioCharge;
  duplicatePrevented: boolean;
}

/**
 * Posts a guest folio charge idempotently so double clicks or checkout retries
 * never duplicate charges on a guest's room bill.
 */
export function postFolioChargeIdempotent(
  existingCharges: GuestFolioCharge[],
  newCharge: GuestFolioCharge,
): PostFolioChargeResult {
  const existing = existingCharges.find((c) => c.idempotencyKey === newCharge.idempotencyKey);
  if (existing) {
    return { charges: existingCharges, charge: existing, duplicatePrevented: true };
  }
  return {
    charges: [newCharge, ...existingCharges],
    charge: newCharge,
    duplicatePrevented: false,
  };
}

export interface ReservationFolioSummary {
  reservationId: string;
  revenueChargesVnd: number;
  depositHeldVnd: number;
  depositRefundedVnd: number;
  paidRevenueVnd: number;
  outstandingRevenueVnd: number;
  netDepositBalanceVnd: number;
  itemsCount: number;
  activeOrOverdueRentals: MobilityRentalRecord[];
  checkoutWarning: boolean;
}

/**
 * Computes itemized revenue vs. refundable deposits separately so deposits
 * are never conflated with hotel revenue or commissions.
 */
export function summarizeReservationFolio(
  reservationId: string,
  charges: GuestFolioCharge[],
  payments: FolioPaymentEntry[],
  rentals: MobilityRentalRecord[],
): ReservationFolioSummary {
  const resCharges = charges.filter((c) => c.reservationId === reservationId && !c.isReversed);
  const resPayments = payments.filter((p) => p.reservationId === reservationId);

  const revenueCharges = resCharges.filter((c) => !c.isDeposit);
  const depositCharges = resCharges.filter((c) => c.isDeposit);

  const revenueChargesVnd = revenueCharges.reduce((s, c) => s + c.amountVnd, 0);
  const paidRevenueVnd = revenueCharges.reduce((s, c) => s + c.paidAmountVnd, 0);
  const depositHeldVnd = depositCharges.reduce((s, c) => s + c.paidAmountVnd, 0);
  const depositRefundedVnd = resPayments
    .filter((p) => p.kind === 'DEPOSIT_REFUND')
    .reduce((s, p) => s + p.amountVnd, 0);

  const activeOrOverdueRentals = rentals.filter(
    (r) =>
      r.reservationId === reservationId &&
      ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE', 'DISPUTED'].includes(r.status),
  );

  return {
    reservationId,
    revenueChargesVnd,
    depositHeldVnd,
    depositRefundedVnd,
    paidRevenueVnd,
    outstandingRevenueVnd: Math.max(0, revenueChargesVnd - paidRevenueVnd),
    netDepositBalanceVnd: Math.max(0, depositHeldVnd - depositRefundedVnd),
    itemsCount: resCharges.length,
    activeOrOverdueRentals,
    checkoutWarning: activeOrOverdueRentals.length > 0,
  };
}

export function applyPaymentToFolioCharge(
  charge: GuestFolioCharge,
  amountVnd: number,
): GuestFolioCharge {
  const nextPaid = Math.min(charge.amountVnd, Math.max(0, charge.paidAmountVnd + amountVnd));
  const paymentStatus =
    nextPaid >= charge.amountVnd ? 'PAID' : nextPaid > 0 ? 'PARTIAL' : 'UNPAID';
  return {
    ...charge,
    paidAmountVnd: nextPaid,
    paymentStatus,
  };
}
