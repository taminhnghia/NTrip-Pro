import type {
  AffiliateAttribution,
  AffiliateReferralLink,
  CommercialPlanCode,
  CommercialPlanSpec,
  SimulatedSubscriptionState,
} from '../types/release03';
import { createStableId } from '../utils/timezone';

export const COMMERCIAL_PLANS_V3: CommercialPlanSpec[] = [
  {
    code: 'FREE',
    name: 'Free (Demo Starter)',
    monthlyFeeVnd: 0,
    maxVenues: 1,
    maxBusinessUnits: 2,
    maxStaff: 5,
    marketplaceCommissionPercent: 12,
    bookingFeeVnd: 5000,
    whiteLabelIncluded: false,
    affiliateModuleIncluded: false,
    featuredListingQuota: 0,
    optionalModules: ['Extra Unit Pack', 'SMS Alerts'],
    highlights: ['1 venue & 2 business units', 'Storefront 360 public page', 'Manual & walk-in queue'],
  },
  {
    code: 'STARTER',
    name: 'Starter',
    monthlyFeeVnd: 299000,
    maxVenues: 2,
    maxBusinessUnits: 6,
    maxStaff: 20,
    marketplaceCommissionPercent: 9,
    bookingFeeVnd: 3000,
    whiteLabelIncluded: false,
    affiliateModuleIncluded: false,
    featuredListingQuota: 1,
    optionalModules: ['CSV Catalog Importer', 'KDS Display'],
    highlights: ['Up to 2 venues & 6 units', 'Universal Cart V3 integration', 'Deposit & policy controls'],
  },
  {
    code: 'BUSINESS',
    name: 'Business',
    monthlyFeeVnd: 799000,
    maxVenues: 5,
    maxBusinessUnits: 20,
    maxStaff: 60,
    marketplaceCommissionPercent: 7,
    bookingFeeVnd: 0,
    whiteLabelIncluded: true,
    affiliateModuleIncluded: true,
    featuredListingQuota: 3,
    optionalModules: ['Advanced BI Export', 'Priority Onboarding'],
    highlights: ['Multi-service orchestration & parallel scheduling', 'Business Studio branding', 'Affiliate & referral tracking'],
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    monthlyFeeVnd: 1699000,
    maxVenues: 15,
    maxBusinessUnits: 60,
    maxStaff: 200,
    marketplaceCommissionPercent: 5,
    bookingFeeVnd: 0,
    whiteLabelIncluded: true,
    affiliateModuleIncluded: true,
    featuredListingQuota: 10,
    optionalModules: ['Custom Domain Provisioning', 'Dedicated SLA'],
    highlights: ['Multi-branch group governance', '15-bucket Financial Integrity V3 ledger', 'API & Webhook readiness'],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    monthlyFeeVnd: null,
    maxVenues: null,
    maxBusinessUnits: null,
    maxStaff: null,
    marketplaceCommissionPercent: 3,
    bookingFeeVnd: 0,
    whiteLabelIncluded: true,
    affiliateModuleIncluded: true,
    featuredListingQuota: 50,
    optionalModules: ['Private PostgreSQL Deployment', 'ERP / Accounting Sync', 'Custom Auth SSO'],
    highlights: ['Unlimited venues, units & staff', 'Custom contract commission tiers', 'Commercial activation roadmap'],
  },
];

export function getCommercialPlan(code: CommercialPlanCode): CommercialPlanSpec {
  return COMMERCIAL_PLANS_V3.find((p) => p.code === code) ?? COMMERCIAL_PLANS_V3[0];
}

export function checkPlanEntitlement(
  planCode: CommercialPlanCode,
  metric: 'venues' | 'businessUnits' | 'staff',
  currentCount: number
): { allowed: boolean; limit: number | null; reason?: string } {
  const plan = getCommercialPlan(planCode);
  const limit =
    metric === 'venues' ? plan.maxVenues : metric === 'businessUnits' ? plan.maxBusinessUnits : plan.maxStaff;
  if (limit === null) return { allowed: true, limit: null };
  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      reason: `Simulated plan ${plan.name} limit reached (${currentCount}/${limit} ${metric}).`,
    };
  }
  return { allowed: true, limit };
}

export function transitionSimulatedSubscription(
  current: SimulatedSubscriptionState,
  nextPlanCode: CommercialPlanCode,
  billingCycle: 'MONTHLY' | 'ANNUAL' = current.billingCycle
): SimulatedSubscriptionState {
  const now = new Date();
  const renewal = new Date(now.getTime() + (billingCycle === 'ANNUAL' ? 365 : 30) * 24 * 3600 * 1000);
  return {
    ...current,
    planCode: nextPlanCode,
    billingCycle,
    status: 'ACTIVE_DEMO',
    startedAt: now.toISOString(),
    renewalAt: renewal.toISOString(),
  };
}

/**
 * Attributes an order to an active affiliate/referral link idempotently.
 * Blocks attribution on cancelled/rejected orders and prevents duplicate attribution keys.
 */
export function attributeAffiliateOrder(params: {
  referralCode?: string;
  orderId: string;
  orderStatus: string;
  venueId: string;
  grossOrderVnd: number;
  links: AffiliateReferralLink[];
  existingAttributions: AffiliateAttribution[];
}): { ok: boolean; attribution?: AffiliateAttribution; updatedLinks: AffiliateReferralLink[]; reason?: string } {
  const code = params.referralCode?.trim().toUpperCase();
  if (!code) return { ok: false, updatedLinks: params.links, reason: 'No referral code supplied.' };
  if (params.orderStatus === 'CANCELLED' || params.orderStatus === 'REJECTED' || params.orderStatus === 'EXPIRED') {
    return { ok: false, updatedLinks: params.links, reason: `Commission blocked for order status ${params.orderStatus}.` };
  }
  const link = params.links.find((l) => l.code.toUpperCase() === code && l.active);
  if (!link) return { ok: false, updatedLinks: params.links, reason: `Referral code ${code} not found or inactive.` };

  const idempotencyKey = `aff:${code}:${params.orderId}:${params.venueId}`;
  const existing = params.existingAttributions.find((a) => a.idempotencyKey === idempotencyKey);
  if (existing) {
    return { ok: true, attribution: existing, updatedLinks: params.links, reason: 'Already attributed (idempotent).' };
  }

  const commissionVnd = Math.round((Math.max(0, params.grossOrderVnd) * link.commissionPercent) / 100);
  const now = new Date().toISOString();
  const attribution: AffiliateAttribution = {
    id: createStableId('aff'),
    idempotencyKey,
    referralCode: code,
    orderId: params.orderId,
    venueId: params.venueId,
    grossOrderVnd: Math.round(params.grossOrderVnd),
    commissionVnd,
    status: 'APPROVED',
    createdAt: now,
    updatedAt: now,
  };
  const updatedLinks = params.links.map((l) =>
    l.id === link.id ? { ...l, conversions: l.conversions + 1 } : l
  );
  return { ok: true, attribution, updatedLinks };
}

/**
 * Reverses approved/pending affiliate attributions when an order is cancelled or refunded.
 */
export function reverseAffiliateAttributionForOrder(
  orderId: string,
  attributions: AffiliateAttribution[]
): { nextAttributions: AffiliateAttribution[]; reversedCount: number; reversedAmountVnd: number } {
  let reversedCount = 0;
  let reversedAmountVnd = 0;
  const now = new Date().toISOString();
  const nextAttributions = attributions.map((a) => {
    if (a.orderId === orderId && (a.status === 'PENDING' || a.status === 'APPROVED')) {
      reversedCount += 1;
      reversedAmountVnd += a.commissionVnd;
      return { ...a, status: 'REVERSED' as const, updatedAt: now };
    }
    return a;
  });
  return { nextAttributions, reversedCount, reversedAmountVnd };
}
