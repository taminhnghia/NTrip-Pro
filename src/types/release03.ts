// ============================================================================
// NTRIP PRO — MEGA IMPLEMENTATION RELEASE 03
// Canonical Domain Types: Transaction Engine V3, Financial Integrity V3,
// Storefront Studio, Catalog Import V2, Partner/Affiliate, Commercial Plans,
// Super App, Super Admin & Production Readiness
// ============================================================================

import type { DepositPolicyConfig } from './release02';

export type CanonicalItemType15 =
  | 'PHYSICAL_PRODUCT'
  | 'FOOD_BEVERAGE'
  | 'SCHEDULED_SERVICE'
  | 'RESTAURANT_TABLE'
  | 'ACCOMMODATION'
  | 'VEHICLE_RENTAL'
  | 'EQUIPMENT_RENTAL'
  | 'TOUR'
  | 'TICKET'
  | 'WORKSHOP'
  | 'SPORTS_COURT'
  | 'EVENT_BOOKING'
  | 'MEMBERSHIP'
  | 'SERVICE_PACKAGE'
  | 'GIFT_VOUCHER';

export type V3OrderLifecycleStatus =
  | 'DRAFT'
  | 'QUOTED'
  | 'HELD'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PARTIALLY_CONFIRMED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'FULFILLED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type DepositPolicyLevel =
  | 'SERVICE'
  | 'BUSINESS_UNIT'
  | 'VENUE'
  | 'BOOKING_TYPE'
  | 'PLATFORM_DEFAULT';

export interface HierarchicalDepositRule {
  id: string;
  level: DepositPolicyLevel;
  scopeId: string; // serviceId, businessUnitId, venueId, CanonicalItemType15, or 'GLOBAL'
  policy: DepositPolicyConfig;
  securityDepositVnd?: number; // Refundable collateral (separate from advance payment)
  active: boolean;
}

export interface PricingRuleAdjustment {
  code: string;
  label: string;
  amountVnd: number; // positive = surcharge/tax/fee, negative = discount
}

export interface CanonicalQuoteBreakdown {
  lineId: string;
  itemType: CanonicalItemType15;
  venueId: string;
  businessUnitId: string;
  refId: string;
  title: string;
  quantity: number;
  unitBasePriceVnd: number;
  variantDeltaVnd: number;
  addonsTotalVnd: number;
  grossSubtotalVnd: number;
  adjustments: PricingRuleAdjustment[];
  discountVnd: number;
  voucherDiscountVnd: number;
  membershipDiscountVnd: number;
  packageCreditAppliedVnd: number;
  taxableBaseVnd: number;
  taxPercent: number;
  taxAmountVnd: number;
  serviceFeeVnd: number;
  netTotalVnd: number;
  advanceDepositRequiredVnd: number;
  securityDepositRequiredVnd: number;
  depositPolicyLevel: DepositPolicyLevel;
  cancellationFeeEstimateVnd: number;
  durationMinutes: number;
}

export interface BookingValidationIssue {
  code:
    | 'INVALID_NUMBER'
    | 'NEGATIVE_VALUE'
    | 'INVALID_TIMESTAMP'
    | 'DURATION_MISMATCH'
    | 'FORGED_RESOURCE'
    | 'UNAUTHORIZED_DISCOUNT'
    | 'INACTIVE_VENUE'
    | 'UNPUBLISHED_VENUE'
    | 'INACTIVE_SERVICE'
    | 'CAPACITY_EXCEEDED'
    | 'INTERNAL_CONFLICT'
    | 'EXTERNAL_CONFLICT'
    | 'MISSING_FIELD'
    | 'INVALID_VARIANT'
    | 'INVALID_ADDON'
    | 'OVER_REFUND'
    | 'HOLD_EXPIRED'
    | 'IDEMPOTENCY_CONFLICT'
    | 'QUOTE_EXPIRED'
    | 'PERMISSION_DENIED'
    | 'PAYMENT_REQUIRED'
    | 'ADAPTER_ERROR';
  field?: string;
  message: string;
}

export interface V3TransactionLineItem {
  id: string;
  itemType: CanonicalItemType15;
  adapterKey: string;
  venueId: string;
  venueName: string;
  businessUnitId: string;
  refId: string;
  variantId?: string;
  addonIds?: string[];
  title: string;
  participantName?: string;
  quantity: number;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  durationMinutes?: number;
  metadata?: Record<string, string | number | boolean | string[]>;
  quote: CanonicalQuoteBreakdown;
  status: V3OrderLifecycleStatus;
  statusReason?: string;
  paidAmountVnd: number;
  refundedAmountVnd: number;
  securityDepositHeldVnd: number;
  securityDepositRefundedVnd: number;
  linkedEntityId?: string; // e.g., created bookingId, rentalId, ticketId
  compensated?: boolean;
  updatedAt: string;
}

export interface V3SupplierOrder {
  id: string;
  orderNumber: string;
  venueId: string;
  venueName: string;
  lines: V3TransactionLineItem[];
  status: V3OrderLifecycleStatus;
  grossTotalVnd: number;
  discountTotalVnd: number;
  taxTotalVnd: number;
  serviceFeeTotalVnd: number;
  netTotalVnd: number;
  advanceRequiredVnd: number;
  securityDepositRequiredVnd: number;
  cashCollectedVnd: number;
  refundedVnd: number;
  holdExpiresAt?: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface V3RefundRecord {
  id: string;
  idempotencyKey: string;
  orderId: string;
  supplierOrderId: string;
  lineId: string;
  amountVnd: number;
  securityDepositRefundVnd: number;
  reason: string;
  actorName: string;
  status: 'REFUNDED' | 'REFUND_PENDING' | 'REJECTED';
  createdAt: string;
}

export interface V3TransactionOrder {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerGroup?: 'STANDARD' | 'MEMBER_SILVER' | 'MEMBER_GOLD' | 'CORPORATE' | 'VIP';
  voucherCode?: string;
  referralCode?: string;
  isGuestCheckout: boolean;
  status: V3OrderLifecycleStatus;
  supplierOrders: V3SupplierOrder[];
  grandGrossVnd: number;
  grandDiscountVnd: number;
  grandTaxVnd: number;
  grandServiceFeeVnd: number;
  grandNetTotalVnd: number;
  grandAdvanceRequiredVnd: number;
  grandSecurityDepositRequiredVnd: number;
  grandCashCollectedVnd: number;
  grandRefundedVnd: number;
  atomicAcrossSuppliers: false;
  holdExpiresAt?: string;
  quoteExpiresAt?: string;
  payloadFingerprint?: string;
  paymentStatus?: 'UNPAID' | 'PARTIAL_SIMULATED' | 'PAID_SIMULATED' | 'REFUNDED';
  paymentConfirmedAt?: string;
  paymentConfirmedBy?: string;
  refunds: V3RefundRecord[];
  createdAt: string;
  updatedAt: string;
}

// ==================================================
// FINANCIAL INTEGRITY V3: 15-BUCKET CANONICAL LEDGER
// ==================================================

export type FinancialAccountCode =
  | 'GROSS_BOOKING_VALUE'
  | 'CONFIRMED_ORDER_VALUE'
  | 'CASH_COLLECTED'
  | 'ADVANCE_PAYMENT'
  | 'REFUNDABLE_DEPOSIT_LIABILITY'
  | 'EARNED_REVENUE'
  | 'DEFERRED_REVENUE'
  | 'ACCOUNTS_RECEIVABLE'
  | 'REFUNDS_ISSUED'
  | 'DISCOUNTS_GIVEN'
  | 'TAX_COLLECTED'
  | 'PLATFORM_FEE'
  | 'PARTNER_COMMISSION'
  | 'STAFF_COMMISSION'
  | 'NET_REVENUE';

export interface CanonicalLedgerEntry {
  id: string;
  idempotencyKey: string;
  canonicalTxnId: string;
  account: FinancialAccountCode;
  direction: 'DEBIT' | 'CREDIT';
  signedAmountVnd: number;
  orderId?: string;
  supplierOrderId?: string;
  lineId?: string;
  bookingId?: string;
  venueId?: string;
  actorName: string;
  note: string;
  createdAt: string;
}

export interface FinancialReconciliationV3Report {
  checkedAt: string;
  buckets: Record<FinancialAccountCode, number>;
  expectedEarnedRevenueVnd: number;
  actualEarnedRevenueVnd: number;
  earnedVarianceVnd: number;
  expectedDeferredRevenueVnd: number;
  actualDeferredRevenueVnd: number;
  deferredVarianceVnd: number;
  expectedDepositLiabilityVnd: number;
  actualDepositLiabilityVnd: number;
  depositVarianceVnd: number;
  expectedCashCollectedVnd: number;
  actualCashCollectedVnd: number;
  cashVarianceVnd: number;
  expectedRefundsVnd: number;
  actualRefundsVnd: number;
  refundVarianceVnd: number;
  duplicateIdempotencyKeys: string[];
  overRefundViolations: string[];
  unfulfilledEarnedViolations: string[];
  balanced: boolean;
}

// ==================================================
// STOREFRONT STUDIO & CUSTOMIZATION (PHASE 04 & 12)
// ==================================================

export interface StorefrontSectionConfig {
  id: 'HERO' | 'MENU' | 'SERVICES' | 'ROOMS' | 'RENTALS' | 'PACKAGES' | 'EVENTS' | 'STAFF' | 'REVIEWS' | 'GALLERY' | 'WAITLIST' | 'POLICIES';
  visible: boolean;
  order: number;
}

export interface StorefrontCustomization {
  venueId: string;
  slug: string;
  brandTagline: string;
  primaryColor: string;
  accentColor: string;
  logoText: string;
  coverBannerText: string;
  promoBanner?: string;
  contactPhone: string;
  contactEmail: string;
  socialLinks: { facebook?: string; instagram?: string; zalo?: string };
  policiesSummary: string;
  customDomainPlaceholder?: string;
  embedWidgetCode?: string;
  draft: boolean;
  published: boolean;
  moderationStatus: 'APPROVED' | 'PENDING_REVIEW' | 'FLAGGED' | 'SUSPENDED';
  sections: StorefrontSectionConfig[];
  updatedAt: string;
}

// ==================================================
// PARTNER ONBOARDING V2 & CATALOG IMPORT (PHASE 13)
// ==================================================

export type PartnerType11 =
  | 'HOTEL_RESORT'
  | 'HOMESTAY_VILLA'
  | 'RESTAURANT_CAFE'
  | 'SPA_BEAUTY'
  | 'VEHICLE_RENTAL'
  | 'EQUIPMENT_RENTAL'
  | 'TOUR_OPERATOR'
  | 'WORKSHOP_STUDIO'
  | 'SPORTS_FITNESS'
  | 'EVENT_ENTERTAINMENT'
  | 'LOCAL_RETAIL';

export interface CatalogImportRow {
  rowIndex: number;
  name: string;
  category: string;
  businessUnitCode: string;
  durationMinutes: number;
  priceVnd: number;
  description?: string;
  duplicateOfId?: string;
  errors: string[];
}

export interface CatalogImportBatch {
  id: string;
  venueId: string;
  sourceFormat: 'CSV' | 'JSON';
  importedServiceIds: string[];
  rowCount: number;
  errorCount: number;
  duplicateCount: number;
  rolledBack: boolean;
  createdAt: string;
}

// ==================================================
// AFFILIATE & REFERRAL NETWORK (PHASE 14)
// ==================================================

export interface AffiliateReferralLink {
  id: string;
  code: string;
  partnerName: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'STRATEGIC';
  commissionPercent: number;
  clicks: number;
  conversions: number;
  active: boolean;
  createdAt: string;
}

export interface AffiliateAttribution {
  id: string;
  idempotencyKey: string;
  referralCode: string;
  orderId: string;
  venueId: string;
  grossOrderVnd: number;
  commissionVnd: number;
  status: 'PENDING' | 'APPROVED' | 'REVERSED' | 'PAID_SIMULATED';
  createdAt: string;
  updatedAt: string;
}

// ==================================================
// COMMERCIAL PLANS PREP (PHASE 16)
// ==================================================

export type CommercialPlanCode = 'FREE' | 'STARTER' | 'BUSINESS' | 'PROFESSIONAL' | 'ENTERPRISE';

export interface CommercialPlanSpec {
  code: CommercialPlanCode;
  name: string;
  monthlyFeeVnd: number | null; // null = custom quote
  maxVenues: number | null;
  maxBusinessUnits: number | null;
  maxStaff: number | null;
  marketplaceCommissionPercent: number;
  bookingFeeVnd: number;
  whiteLabelIncluded: boolean;
  affiliateModuleIncluded: boolean;
  featuredListingQuota: number;
  optionalModules: string[];
  highlights: string[];
}

export interface SimulatedSubscriptionState {
  planCode: CommercialPlanCode;
  status: 'ACTIVE_DEMO' | 'TRIAL_DEMO' | 'PAST_DUE_SIMULATED' | 'CANCELLED_SIMULATED';
  billingCycle: 'MONTHLY' | 'ANNUAL';
  startedAt: string;
  renewalAt: string;
  enabledAddons: string[];
}

// ==================================================
// SUPER APP SUPPORT & SAVED ITEMS (PHASE 09)
// ==================================================

export interface CustomerSupportRequest {
  id: string;
  orderId?: string;
  kind: 'REFUND_REQUEST' | 'SUPPORT_TICKET' | 'DISPUTE';
  customerName: string;
  subject: string;
  message: string;
  requestedRefundVnd?: number;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';
  createdAt: string;
}

export type OperationalRole9 =
  | 'OWNER'
  | 'BRANCH_MANAGER'
  | 'RECEPTIONIST'
  | 'CASHIER'
  | 'SERVICE_STAFF'
  | 'WAREHOUSE'
  | 'FINANCE'
  | 'PARTNER'
  | 'GROUP_ADMIN';

export interface Release03FeatureFlags {
  universalTransactionV3: boolean;
  storefrontStudio: boolean;
  affiliateNetwork: boolean;
  simulatedCommercialPlans: boolean;
  naviProRuleEngineV3: boolean;
  catalogImporterV2: boolean;
  realPaymentsLockedFalse: false;
  realNotificationsLockedFalse: false;
}

export interface Release03DatabaseSlice {
  migrationVersion: number;
  depositRules: HierarchicalDepositRule[];
  v3Orders: V3TransactionOrder[];
  canonicalLedger: CanonicalLedgerEntry[];
  storefrontConfigs: StorefrontCustomization[];
  importBatches: CatalogImportBatch[];
  affiliateLinks: AffiliateReferralLink[];
  affiliateAttributions: AffiliateAttribution[];
  savedVenueIds: string[];
  favoriteServiceIds: string[];
  supportRequests: CustomerSupportRequest[];
  subscription: SimulatedSubscriptionState;
  featureFlags: Release03FeatureFlags;
  adminAuditLogs: Array<{
    id: string;
    at: string;
    actor: string;
    role: string;
    action: string;
    target: string;
    summary: string;
  }>;
}
