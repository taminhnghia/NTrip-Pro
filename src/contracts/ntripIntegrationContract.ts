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
