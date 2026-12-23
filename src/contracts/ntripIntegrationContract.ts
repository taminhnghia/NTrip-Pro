// ============================================================================
// NTRIP PRO — MEGA RELEASE 08 · SECTION 08
// Versioned NTrip <-> NTrip Pro Integration Contract (v1.0.0)
// Zod validation schemas + compatibility-preserving DEMO mock adapter.
// Does NOT modify the separate NTrip repository or activate real payments.
// ============================================================================

import { z } from 'zod';
import type { DemoDatabase } from '../types/domain';
import { simulateInboundNTripBooking } from '../services/ntripAdapter';

export const NTRIP_CONTRACT_VERSION = '1.0.0' as const;

export const NTripCurrencySchema = z.enum(['VND', 'USD', 'CNY', 'JPY']);
export const NTripLocaleSchema = z.enum(['vi', 'en', 'zh', 'ja']);

export const NTripCustomerIdentitySchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  externalCustomerId: z.string().min(1),
  fullName: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().min(6).optional(),
  preferredLocale: NTripLocaleSchema.default('vi'),
  preferredCurrency: NTripCurrencySchema.default('VND'),
  isSyntheticDemo: z.boolean().default(true),
});

export const NTripPartnerIdentitySchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  partnerId: z.string().min(1),
  tenantId: z.string().min(1),
  legalName: z.string().min(1),
  displayName: z.string().min(1),
  categoryCodes: z.array(z.string().min(1)).min(1),
  verificationStatus: z.enum(['DEMO_VERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'SUSPENDED']),
});

export const NTripServiceListingSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  listingId: z.string().min(1),
  partnerId: z.string().min(1),
  venueId: z.string().min(1),
  category: z.string().min(1),
  title: z.string().min(1),
  city: z.string().min(1),
  coordinates: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  basePriceVnd: z.number().int().nonnegative(),
  currency: NTripCurrencySchema.default('VND'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'PAUSED', 'ARCHIVED']),
  isFictionalDemo: z.boolean().default(true),
});

export const NTripAvailabilitySchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  listingId: z.string().min(1),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  requestedQuantity: z.number().int().positive(),
  available: z.boolean(),
  remainingCapacity: z.number().int().nonnegative(),
  holdExpiresAt: z.string().optional(),
});

export const NTripPricingSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  listingId: z.string().min(1),
  currency: NTripCurrencySchema.default('VND'),
  subtotalVnd: z.number().int().nonnegative(),
  discountVnd: z.number().int().nonnegative().default(0),
  taxVnd: z.number().int().nonnegative().default(0),
  serviceFeeVnd: z.number().int().nonnegative().default(0),
  securityDepositVnd: z.number().int().nonnegative().default(0),
  netTotalVnd: z.number().int().nonnegative(),
  requiredDepositVnd: z.number().int().nonnegative().default(0),
  quoteExpiresAt: z.string().min(1),
});

export const NTripBookingSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  externalRef: z.string().min(1),
  idempotencyKey: z.string().min(1),
  customer: NTripCustomerIdentitySchema,
  partnerId: z.string().min(1),
  listingId: z.string().min(1),
  arrivalDate: z.string().min(8),
  departureDate: z.string().min(8),
  guests: z.number().int().positive(),
  pricing: NTripPricingSchema,
  mode: z.enum(['DEMO_SIMULATED', 'PRODUCTION_LIVE']),
  status: z.enum(['HELD', 'CONFIRMED', 'REJECTED', 'DUPLICATE', 'CANCELLED', 'FULFILLED']),
});

export const NTripPaymentStatusSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  bookingExternalRef: z.string().min(1),
  idempotencyKey: z.string().min(1),
  status: z.enum(['UNPAID', 'DEPOSIT_PAID', 'PAID_IN_FULL', 'PARTIALLY_REFUNDED', 'REFUNDED', 'SIMULATED']),
  amountVnd: z.number().int().nonnegative(),
  currency: NTripCurrencySchema.default('VND'),
  realMoneyMoved: z.boolean(),
  recordedAt: z.string().min(1),
});

export const NTripFulfillmentSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  bookingExternalRef: z.string().min(1),
  lineId: z.string().min(1),
  station: z.enum(['FRONT_DESK', 'KITCHEN', 'COFFEE_BAR', 'TREATMENT_ROOM', 'VEHICLE_HANDOVER', 'EQUIPMENT_HANDOVER', 'TOUR_DEPARTURE']),
  status: z.enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED']),
  updatedAt: z.string().min(1),
});

export const NTripCancellationSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  bookingExternalRef: z.string().min(1),
  idempotencyKey: z.string().min(1),
  reason: z.string().min(1),
  cancelledBy: z.enum(['CUSTOMER', 'PARTNER', 'PLATFORM_ADMIN', 'SYSTEM_HOLD_EXPIRY']),
  refundEligibleVnd: z.number().int().nonnegative(),
  cancelledAt: z.string().min(1),
});

export const NTripRefundSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  bookingExternalRef: z.string().min(1),
  idempotencyKey: z.string().min(1),
  amountVnd: z.number().int().nonnegative(),
  securityDepositRefundVnd: z.number().int().nonnegative().default(0),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PROCESSED_DEMO', 'PROCESSED_LIVE']),
  realMoneyMoved: z.boolean(),
  updatedAt: z.string().min(1),
});

export const NTripReviewSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  reviewId: z.string().min(1),
  bookingExternalRef: z.string().min(1),
  listingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(1),
  verifiedBooking: z.boolean(),
  isSyntheticDemo: z.boolean().default(true),
  createdAt: z.string().min(1),
});

export const NTripAffiliateAttributionSchema = z.object({
  contractVersion: z.literal(NTRIP_CONTRACT_VERSION),
  attributionId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  affiliatePartnerId: z.string().min(1),
  bookingExternalRef: z.string().min(1),
  commissionVnd: z.number().int().nonnegative(),
  status: z.enum(['PENDING', 'APPROVED', 'REVERSED', 'PAID_DEMO']),
  attributedAt: z.string().min(1),
});

export const NTRIP_CONTRACT_SCHEMAS = {
  customerIdentity: NTripCustomerIdentitySchema,
  partnerIdentity: NTripPartnerIdentitySchema,
  serviceListing: NTripServiceListingSchema,
  availability: NTripAvailabilitySchema,
  pricing: NTripPricingSchema,
  booking: NTripBookingSchema,
  paymentStatus: NTripPaymentStatusSchema,
  fulfillment: NTripFulfillmentSchema,
  cancellation: NTripCancellationSchema,
  refund: NTripRefundSchema,
  review: NTripReviewSchema,
  affiliateAttribution: NTripAffiliateAttributionSchema,
} as const;

export type NTripContractDomain = keyof typeof NTRIP_CONTRACT_SCHEMAS;

export function validateNTripContractPayload<K extends NTripContractDomain>(
  domain: K,
  payload: unknown
): { ok: true; data: z.infer<(typeof NTRIP_CONTRACT_SCHEMAS)[K]> } | { ok: false; errors: string[] } {
  const schema = NTRIP_CONTRACT_SCHEMAS[domain];
  const parsed = schema.safeParse(payload);
  if (parsed.success) {
    return { ok: true, data: parsed.data as z.infer<(typeof NTRIP_CONTRACT_SCHEMAS)[K]> };
  }
  return {
    ok: false,
    errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
  };
}

export interface NTripContractAdapter {
  readonly version: typeof NTRIP_CONTRACT_VERSION;
  readonly mode: 'DEMO_LOCAL' | 'PRODUCTION_REMOTE';
  listPublishedListings(): Array<z.infer<typeof NTripServiceListingSchema>>;
  submitInboundBooking(input: {
    propertyId: string;
    roomTypeId?: string;
    arrivalDate?: string;
    departureDate?: string;
    externalRef?: string;
    guestName?: string;
  }): ReturnType<typeof simulateInboundNTripBooking>;
}

/**
 * Compatibility-preserving DEMO adapter implementing the v1.0.0 contract on top
 * of existing local DemoDatabase and ntripAdapter.simulateInboundNTripBooking.
 */
export function createDemoNTripContractAdapter(db: DemoDatabase): NTripContractAdapter {
  return {
    version: NTRIP_CONTRACT_VERSION,
    mode: 'DEMO_LOCAL',
    listPublishedListings() {
      const mktListings = db.marketplace?.listings ?? [];
      return mktListings
        .filter((l) => l.status === 'PUBLISHED')
        .map((l) => ({
          contractVersion: NTRIP_CONTRACT_VERSION,
          listingId: l.id,
          partnerId: l.partnerId ?? 'demo-partner',
          venueId: l.venueId ?? l.propertyId ?? l.id,
          category: l.category,
          title: l.title,
          city: l.city,
          coordinates: { lat: l.latitude, lng: l.longitude },
          basePriceVnd: Math.max(0, Math.round(l.priceVnd)),
          currency: 'VND' as const,
          status: 'PUBLISHED' as const,
          isFictionalDemo: true,
        }));
    },
    submitInboundBooking(input) {
      return simulateInboundNTripBooking({ db, ...input });
    },
  };
}

// ============================================================================
// NTRIP INTEGRATION API v1.1.0 EXTENSIONS (Backward-compatible with v1.0.0)
// Adds correlation IDs, standardized errors, outbox/inbox event envelopes,
// retry backoff calculation, and idempotent duplicate detection.
// ============================================================================

export const NTRIP_API_VERSION = '1.1.0' as const;

export const NTripCorrelationHeadersSchema = z.object({
  'x-correlation-id': z.string().min(8),
  'x-request-id': z.string().min(6),
  'x-idempotency-key': z.string().min(8),
  'x-api-version': z.enum([NTRIP_CONTRACT_VERSION, NTRIP_API_VERSION]).default(NTRIP_API_VERSION),
  'x-source-system': z.enum(['NTRIP', 'NTRIP_PRO']),
});

export const NTripApiErrorSchema = z.object({
  apiVersion: z.literal(NTRIP_API_VERSION),
  code: z.enum([
    'VALIDATION_ERROR',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'NOT_FOUND',
    'DUPLICATE_EVENT',
    'CONFLICT',
    'RATE_LIMITED',
    'UPSTREAM_UNAVAILABLE',
    'INTERNAL_ERROR',
  ]),
  message: z.string().min(1),
  correlationId: z.string().min(1),
  requestId: z.string().min(1),
  retryable: z.boolean(),
  retryAfterMs: z.number().int().nonnegative().optional(),
  occurredAt: z.string().min(1),
});

export const NTripEventTypeSchema = z.enum([
  'listing.published',
  'listing.paused',
  'availability.updated',
  'booking.created',
  'booking.confirmed',
  'booking.cancelled',
  'payment.simulated',
  'refund.processed_demo',
  'fulfillment.updated',
  'review.submitted',
]);

export const NTripOutboxEventSchema = z.object({
  apiVersion: z.literal(NTRIP_API_VERSION),
  eventId: z.string().min(1),
  eventType: NTripEventTypeSchema,
  tenantId: z.string().min(1),
  correlationId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  status: z.enum(['PENDING', 'DISPATCHING', 'DELIVERED', 'FAILED', 'DEAD_LETTER']),
  attemptCount: z.number().int().nonnegative().default(0),
  maxAttempts: z.number().int().positive().default(6),
  nextRetryAt: z.string().optional(),
  lastErrorCode: z.string().optional(),
  createdAt: z.string().min(1),
});

export const NTripInboxEventSchema = z.object({
  apiVersion: z.literal(NTRIP_API_VERSION),
  eventId: z.string().min(1),
  sourceSystem: z.enum(['NTRIP', 'NTRIP_PRO']),
  eventType: NTripEventTypeSchema,
  correlationId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  signatureVerified: z.boolean(),
  receivedAt: z.string().min(1),
  processedAt: z.string().optional(),
  status: z.enum(['RECEIVED', 'PROCESSED', 'DUPLICATE', 'REJECTED']),
});

export type NTripOutboxEvent = z.infer<typeof NTripOutboxEventSchema>;
export type NTripInboxEvent = z.infer<typeof NTripInboxEventSchema>;
export type NTripApiError = z.infer<typeof NTripApiErrorSchema>;

/**
 * Deterministic bounded exponential backoff with optional jitter factor
 * (`jitterFactor` in [0, 1]) for retrying transient outbox delivery failures.
 */
export function computeRetryDelayMs(
  attempt: number,
  options?: { baseDelayMs?: number; maxDelayMs?: number; jitterFactor?: number }
): number {
  const base = Math.max(100, options?.baseDelayMs ?? 1000);
  const max = Math.max(base, options?.maxDelayMs ?? 60_000);
  const clampedAttempt = Math.max(0, Math.min(attempt, 12));
  const raw = Math.min(max, base * 2 ** clampedAttempt);
  const jitter = Math.max(0, Math.min(options?.jitterFactor ?? 0, 1));
  return Math.round(raw * (0.85 + 0.3 * jitter));
}

export interface InboxProcessingResult {
  status: 'PROCESSED' | 'DUPLICATE' | 'REJECTED';
  eventId: string;
  idempotencyKey: string;
  error?: NTripApiError;
}

/**
 * Idempotent inbox processor enforcing schema validation, signature verification
 * in live scenarios, and duplicate event suppression by idempotency key.
 */
export function processIntegrationInboxEvent(
  rawEvent: unknown,
  seenIdempotencyKeys: Set<string>,
  options?: { requireSignature?: boolean }
): InboxProcessingResult {
  const parsed = NTripInboxEventSchema.safeParse(rawEvent);
  if (!parsed.success) {
    return {
      status: 'REJECTED',
      eventId: 'unknown',
      idempotencyKey: 'unknown',
      error: {
        apiVersion: NTRIP_API_VERSION,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; '),
        correlationId: 'unknown',
        requestId: `in-${Date.now().toString(36)}`,
        retryable: false,
        occurredAt: new Date().toISOString(),
      },
    };
  }

  const event = parsed.data;
  if (options?.requireSignature && !event.signatureVerified) {
    return {
      status: 'REJECTED',
      eventId: event.eventId,
      idempotencyKey: event.idempotencyKey,
      error: {
        apiVersion: NTRIP_API_VERSION,
        code: 'UNAUTHORIZED',
        message: 'Webhook signature could not be verified.',
        correlationId: event.correlationId,
        requestId: `in-${Date.now().toString(36)}`,
        retryable: false,
        occurredAt: new Date().toISOString(),
      },
    };
  }

  if (seenIdempotencyKeys.has(event.idempotencyKey)) {
    return {
      status: 'DUPLICATE',
      eventId: event.eventId,
      idempotencyKey: event.idempotencyKey,
    };
  }

  seenIdempotencyKeys.add(event.idempotencyKey);
  return {
    status: 'PROCESSED',
    eventId: event.eventId,
    idempotencyKey: event.idempotencyKey,
  };
}

// ============================================================================
// NTRIP INTEGRATION API v1.2.0 EXTENSIONS (Backward-compatible with v1.0/v1.1)
// Adds 12-endpoint registry, webhook signature + timestamp + replay guard,
// and outbox retry / dead-letter state machine.
// ============================================================================

export const NTRIP_API_V1_2_VERSION = '1.2.0' as const;

export const NTRIP_V1_2_ENDPOINTS = [
  'GET /catalog/services',
  'GET /catalog/services/:serviceId',
  'POST /availability',
  'POST /quotes',
  'POST /bookings/holds',
  'POST /bookings/:bookingId/confirm',
  'GET /bookings/:bookingId',
  'POST /bookings/:bookingId/cancel',
  'POST /partners/notifications',
  'GET /customers/:customerId/itinerary',
  'GET /payments/:bookingId/status',
  'POST /reviews',
] as const;

/** Constant-time string comparison to reduce timing side-channel differences. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export interface WebhookVerificationInput {
  signature: string;
  expectedSignature: string;
  timestampEpochSec: number;
  nonceKey: string;
  seenNonces: Set<string>;
  nowEpochSec?: number;
  maxSkewSeconds?: number;
}

export interface WebhookVerificationResult {
  ok: boolean;
  code: 'OK' | 'INVALID_SIGNATURE' | 'TIMESTAMP_EXPIRED' | 'REPLAY_DETECTED';
  message: string;
}

/**
 * Verifies signed webhook metadata: constant-time signature match,
 * timestamp freshness window (+/- 300s default), and nonce replay guard.
 */
export function verifyWebhookEnvelope(input: WebhookVerificationInput): WebhookVerificationResult {
  const nowSec = input.nowEpochSec ?? Math.floor(Date.now() / 1000);
  const maxSkew = input.maxSkewSeconds ?? 300;

  if (!Number.isFinite(input.timestampEpochSec) || Math.abs(nowSec - input.timestampEpochSec) > maxSkew) {
    return {
      ok: false,
      code: 'TIMESTAMP_EXPIRED',
      message: `Webhook timestamp outside allowed +/- ${maxSkew}s window.`,
    };
  }
  if (!input.signature || !input.expectedSignature || !constantTimeEqual(input.signature, input.expectedSignature)) {
    return {
      ok: false,
      code: 'INVALID_SIGNATURE',
      message: 'Webhook signature mismatch.',
    };
  }
  if (input.seenNonces.has(input.nonceKey)) {
    return {
      ok: false,
      code: 'REPLAY_DETECTED',
      message: 'Webhook nonce has already been processed.',
    };
  }

  input.seenNonces.add(input.nonceKey);
  return { ok: true, code: 'OK', message: 'Webhook envelope verified.' };
}

export function advanceOutboxRetry(
  event: NTripOutboxEvent,
  outcome: 'SUCCESS' | 'TRANSIENT_FAILURE',
  nowMs: number = Date.now(),
  errorCode = 'UPSTREAM_UNAVAILABLE'
): NTripOutboxEvent {
  if (outcome === 'SUCCESS') {
    return { ...event, status: 'DELIVERED', nextRetryAt: undefined, lastErrorCode: undefined };
  }
  const nextAttempts = (event.attemptCount ?? 0) + 1;
  const maxAttempts = event.maxAttempts ?? 6;
  if (nextAttempts >= maxAttempts) {
    return {
      ...event,
      status: 'DEAD_LETTER',
      attemptCount: nextAttempts,
      nextRetryAt: undefined,
      lastErrorCode: errorCode,
    };
  }
  const delayMs = computeRetryDelayMs(nextAttempts - 1);
  return {
    ...event,
    status: 'FAILED',
    attemptCount: nextAttempts,
    nextRetryAt: new Date(nowMs + delayMs).toISOString(),
    lastErrorCode: errorCode,
  };
}


