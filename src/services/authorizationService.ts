import type {
  CustomerOrder,
  DistributionRequest,
  PartnerQuotation,
  PartnerSubOrder,
  RfqRequest,
} from '../types/marketplace';
import type { ActorContext, UserAccountType } from '../types/v12';

const ADMIN_ROLES = new Set<UserAccountType>([
  'PLATFORM_ADMIN',
  'PLATFORM_OPERATOR',
  'PLATFORM_SUPPORT',
]);

const PARTNER_ROLES = new Set<UserAccountType>([
  'PARTNER_OWNER',
  'PARTNER_MANAGER',
  'PARTNER_EMPLOYEE',
  'SUPPLIER',
  'DRIVER',
  'PLATFORM_ADMIN',
  'PLATFORM_OPERATOR',
]);

export function isPlatformAdminActor(actor: ActorContext): boolean {
  return ADMIN_ROLES.has(actor.accountType);
}

export function isPartnerPortalActor(actor: ActorContext): boolean {
  return PARTNER_ROLES.has(actor.accountType);
}

export function isAuthorizedForPartner(actor: ActorContext, partnerId: string): boolean {
  if (!partnerId) return false;
  if (actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR') {
    return true;
  }
  return actor.authorizedPartnerIds.includes(partnerId);
}

export function isAuthorizedForProperty(actor: ActorContext, propertyId: string): boolean {
  if (!propertyId) return false;
  if (actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR') {
    return true;
  }
  return actor.authorizedPropertyIds.includes(propertyId);
}

/**
 * Centralized partner order visibility rule.
 * Strictly prevents unrelated partners from viewing waiting orders or competing partner records.
 */
export function getVisiblePartnerOrders(
  actor: ActorContext,
  orders: CustomerOrder[],
  distributionOffers: DistributionRequest[],
): { order: CustomerOrder; subOrder: PartnerSubOrder; visibilityReason: 'ASSIGNED' | 'ACTIVE_OFFER' | 'HISTORICAL' | 'ADMIN' }[] {
  const results: { order: CustomerOrder; subOrder: PartnerSubOrder; visibilityReason: 'ASSIGNED' | 'ACTIVE_OFFER' | 'HISTORICAL' | 'ADMIN' }[] = [];

  if (actor.accountType === 'CUSTOMER' || actor.accountType === 'CREATOR' || actor.accountType === 'AFFILIATE') {
    return results;
  }

  const isAdmin = actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR';
  const activeOfferSubOrderIds = new Set<string>();
  const historicalOfferSubOrderIds = new Set<string>();

  for (const offer of distributionOffers) {
    if (!offer.subOrderId) continue;
    const isAddressedToActor = offer.assignedPartnerId && actor.authorizedPartnerIds.includes(offer.assignedPartnerId);
    const hasAttemptByActor = offer.attempts.some((a) => actor.authorizedPartnerIds.includes(a.partnerId));
    if (isAddressedToActor && (offer.status === 'WAITING_PARTNER' || offer.status === 'NEW' || offer.status === 'REASSIGNED')) {
      activeOfferSubOrderIds.add(offer.subOrderId);
    } else if (hasAttemptByActor) {
      historicalOfferSubOrderIds.add(offer.subOrderId);
    }
  }

  for (const order of orders) {
    for (const sub of order.subOrders) {
      if (isAdmin) {
        results.push({ order, subOrder: sub, visibilityReason: 'ADMIN' });
        continue;
      }
      if (actor.authorizedPartnerIds.includes(sub.partnerId)) {
        results.push({ order, subOrder: sub, visibilityReason: 'ASSIGNED' });
      } else if (activeOfferSubOrderIds.has(sub.id)) {
        results.push({ order, subOrder: sub, visibilityReason: 'ACTIVE_OFFER' });
      } else if (historicalOfferSubOrderIds.has(sub.id)) {
        results.push({ order, subOrder: sub, visibilityReason: 'HISTORICAL' });
      }
    }
  }

  return results;
}

/**
 * Authorized RFQ visibility: partner sees ONLY RFQs where they are explicitly invited.
 */
export function getVisiblePartnerRfqs(actor: ActorContext, rfqs: RfqRequest[]): RfqRequest[] {
  if (actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR') {
    return rfqs;
  }
  return rfqs.filter((r) => r.invitedPartnerIds.some((pid) => actor.authorizedPartnerIds.includes(pid)));
}

/**
 * Partner quotation visibility: NEVER expose competing suppliers' private quotes.
 */
export function getVisiblePartnerQuotations(actor: ActorContext, quotes: PartnerQuotation[]): PartnerQuotation[] {
  if (actor.accountType === 'PLATFORM_ADMIN' || actor.accountType === 'PLATFORM_OPERATOR') {
    return quotes;
  }
  return quotes.filter((q) => actor.authorizedPartnerIds.includes(q.partnerId));
}

export function canSeeModuleForCategories(
  accountType: UserAccountType,
  categories: string[],
  moduleKey: 'PMS' | 'HOUSEKEEPING' | 'VEHICLES' | 'TOURS' | 'DRIVER_TRIPS' | 'RESTAURANT' | 'NETWORK' | 'REVENUE_OPPS',
): boolean {
  if (accountType === 'PLATFORM_ADMIN' || accountType === 'PLATFORM_OPERATOR') return true;
  if (moduleKey === 'PMS' || moduleKey === 'HOUSEKEEPING') {
    return categories.includes('STAY');
  }
  if (moduleKey === 'VEHICLES') {
    return categories.includes('MOTORBIKE') || categories.includes('CAR');
  }
  if (moduleKey === 'TOURS') {
    return categories.includes('TOUR') || categories.includes('PACKAGE');
  }
  if (moduleKey === 'DRIVER_TRIPS') {
    return accountType === 'DRIVER' || categories.includes('TRANSFER');
  }
  if (moduleKey === 'RESTAURANT') {
    return categories.includes('RESTAURANT') || categories.includes('COFFEE');
  }
  if (moduleKey === 'NETWORK' || moduleKey === 'REVENUE_OPPS') {
    return categories.includes('STAY');
  }
  return false;
}
