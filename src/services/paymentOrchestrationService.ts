// ============================================================================
// NTRIP PRO — MEGA RELEASE 10 · SECTION 06
// Provider-Independent Payment Orchestration (STRICTLY SIMULATED)
//
// Invariant: realMoneyMoved is ALWAYS false. Live payment collection is
// disabled until explicit commercial activation and server-side gateways.
// ============================================================================

export type PaymentChannelCode =
  | 'CASH_RECORD'
  | 'BANK_TRANSFER_RECORD'
  | 'QR_SIMULATION'
  | 'PAYMENT_LINK_SIMULATION'
  | 'VNPAY_FUTURE_ADAPTER'
  | 'MOMO_FUTURE_ADAPTER'
  | 'STRIPE_FUTURE_ADAPTER';

export type PaymentIntentKind = 'DEPOSIT' | 'PARTIAL_PAYMENT' | 'FULL_PAYMENT' | 'REFUND';

export type PaymentSimulationStatus = 'PENDING_SIMULATION' | 'SIMULATED_PAID' | 'SIMULATED_REFUNDED' | 'FAILED_SIMULATION';

export interface PaymentIntentRecord {
  intentId: string;
  tenantId: string;
  orderId: string;
  idempotencyKey: string;
  channel: PaymentChannelCode;
  kind: PaymentIntentKind;
  amountMinor: number;
  currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  status: PaymentSimulationStatus;
  realMoneyMoved: false;
  label: string;
  referenceCode: string;
  createdAt: string;
}

export interface PaymentProviderAdapter {
  readonly code: PaymentChannelCode;
  readonly displayName: string;
  readonly isSimulatedOnly: true;
  readonly futureProductionGateway: boolean;
  initiatePayment(input: {
    tenantId: string;
    orderId: string;
    idempotencyKey: string;
    kind: PaymentIntentKind;
    amountMinor: number;
    currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  }): PaymentIntentRecord;
}

function makeSimulatedAdapter(
  code: PaymentChannelCode,
  displayName: string,
  futureProductionGateway: boolean
): PaymentProviderAdapter {
  return {
    code,
    displayName,
    isSimulatedOnly: true,
    futureProductionGateway,
    initiatePayment(input) {
      if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
        throw new Error('Payment amountMinor must be a positive integer in minor currency units.');
      }
      return {
        intentId: `pay-${code.toLowerCase()}-${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        orderId: input.orderId,
        idempotencyKey: input.idempotencyKey,
        channel: code,
        kind: input.kind,
        amountMinor: input.amountMinor,
        currency: input.currency,
        status: input.kind === 'REFUND' ? 'SIMULATED_REFUNDED' : 'SIMULATED_PAID',
        realMoneyMoved: false,
        label: `SIMULATED (${displayName}) — No Real Money Moved`,
        referenceCode: `SIM-${code.slice(0, 4)}-${input.idempotencyKey.slice(-6).toUpperCase()}`,
        createdAt: new Date().toISOString(),
      };
    },
  };
}

export const PAYMENT_PROVIDER_ADAPTERS: Record<PaymentChannelCode, PaymentProviderAdapter> = {
  CASH_RECORD: makeSimulatedAdapter('CASH_RECORD', 'Cash Record', false),
  BANK_TRANSFER_RECORD: makeSimulatedAdapter('BANK_TRANSFER_RECORD', 'Bank Transfer Record', false),
  QR_SIMULATION: makeSimulatedAdapter('QR_SIMULATION', 'QR Code Simulation', false),
  PAYMENT_LINK_SIMULATION: makeSimulatedAdapter('PAYMENT_LINK_SIMULATION', 'Payment Link Simulation', false),
  VNPAY_FUTURE_ADAPTER: makeSimulatedAdapter('VNPAY_FUTURE_ADAPTER', 'VNPay Adapter (Future)', true),
  MOMO_FUTURE_ADAPTER: makeSimulatedAdapter('MOMO_FUTURE_ADAPTER', 'MoMo Adapter (Future)', true),
  STRIPE_FUTURE_ADAPTER: makeSimulatedAdapter('STRIPE_FUTURE_ADAPTER', 'Stripe Adapter (Future)', true),
};

export interface RefundCalculationResult {
  allowed: boolean;
  refundableMinor: number;
  retainedFeeMinor: number;
  reason: string;
}

export function calculateSafeRefundMinor(params: {
  paidMinor: number;
  alreadyRefundedMinor: number;
  requestedMinor: number;
  cancellationFeeBps?: number;
}): RefundCalculationResult {
  const paid = Math.max(0, Math.floor(params.paidMinor));
  const priorRefunds = Math.max(0, Math.floor(params.alreadyRefundedMinor));
  const requested = Math.max(0, Math.floor(params.requestedMinor));
  const remaining = Math.max(0, paid - priorRefunds);
  const feeBps = Math.max(0, Math.min(params.cancellationFeeBps ?? 0, 10_000));

  if (requested <= 0) {
    return { allowed: false, refundableMinor: 0, retainedFeeMinor: 0, reason: 'Refund amount must be positive.' };
  }
  if (requested > remaining) {
    return {
      allowed: false,
      refundableMinor: 0,
      retainedFeeMinor: 0,
      reason: `Requested refund (${requested}) exceeds remaining refundable balance (${remaining}).`,
    };
  }
  const retainedFeeMinor = Math.floor((requested * feeBps) / 10_000);
  const refundableMinor = requested - retainedFeeMinor;
  return {
    allowed: true,
    refundableMinor,
    retainedFeeMinor,
    reason: feeBps > 0 ? `Applied ${feeBps / 100}% cancellation fee.` : 'Full requested refund approved.',
  };
}

export interface PaymentReconciliationSummary {
  orderId: string;
  expectedNetMinor: number;
  totalCollectedMinor: number;
  totalRefundedMinor: number;
  netSettledMinor: number;
  varianceMinor: number;
  balanced: boolean;
  realMoneyMoved: false;
}

export function reconcileOrderPayments(
  orderId: string,
  expectedNetMinor: number,
  intents: PaymentIntentRecord[]
): PaymentReconciliationSummary {
  const relevant = intents.filter((i) => i.orderId === orderId);
  const totalCollectedMinor = relevant
    .filter((i) => i.kind !== 'REFUND' && i.status === 'SIMULATED_PAID')
    .reduce((s, i) => s + i.amountMinor, 0);
  const totalRefundedMinor = relevant
    .filter((i) => i.kind === 'REFUND' && i.status === 'SIMULATED_REFUNDED')
    .reduce((s, i) => s + i.amountMinor, 0);
  const netSettledMinor = totalCollectedMinor - totalRefundedMinor;
  const varianceMinor = expectedNetMinor - netSettledMinor;
  return {
    orderId,
    expectedNetMinor,
    totalCollectedMinor,
    totalRefundedMinor,
    netSettledMinor,
    varianceMinor,
    balanced: varianceMinor === 0,
    realMoneyMoved: false,
  };
}
