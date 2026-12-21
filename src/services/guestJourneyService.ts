import type { Reservation } from '../types/domain';
import type { CustomerOrder, MarketplaceCategory, MarketplaceListing } from '../types/marketplace';
import type {
  GuestJourneyRule,
  GuestJourneyStage,
  MarketingConsent,
  ServiceRecommendation,
} from '../types/v12';
import { daysBetween, todayIso } from '../utils/date';

export const DEFAULT_JOURNEY_RULES: GuestJourneyRule[] = [
  { id: 'gj-1', stage: 'BOOKING_CONFIRMED', title: 'Sau khi đặt phòng: Đưa đón & Thuê xe', categories: ['TRANSFER', 'MOTORBIKE', 'CAR'], channel: 'EMAIL_SIMULATED', enabled: true },
  { id: 'gj-2', stage: 'PRE_ARRIVAL_7_DAYS', title: '7 ngày trước nhận phòng: Tour & Vé tham quan', categories: ['TOUR', 'TICKET'], channel: 'EMAIL_SIMULATED', enabled: true },
  { id: 'gj-3', stage: 'PRE_ARRIVAL_3_DAYS', title: '3 ngày trước nhận phòng: Combo trải nghiệm', categories: ['PACKAGE', 'EXPERIENCE'], channel: 'IN_APP_SIMULATED', enabled: true },
  { id: 'gj-4', stage: 'CHECKED_IN', title: 'Khi đang lưu trú: Cà phê, Ẩm thực & Spa', categories: ['COFFEE', 'RESTAURANT', 'SPA'], channel: 'GUEST_PORTAL', enabled: true },
  { id: 'gj-5', stage: 'PRE_CHECKOUT', title: 'Trước trả phòng: Xe ra sân bay', categories: ['TRANSFER'], channel: 'GUEST_PORTAL', enabled: true },
  { id: 'gj-6', stage: 'POST_STAY', title: 'Sau trả phòng: Đánh giá & ưu đãi quay lại', categories: ['PACKAGE'], channel: 'EMAIL_SIMULATED', enabled: true },
];

export function resolveGuestJourneyStage(reservation: Reservation, refDate = todayIso()): GuestJourneyStage {
  if (reservation.status === 'CHECKED_OUT' || reservation.status === 'COMPLETED') {
    return 'POST_STAY';
  }
  if (reservation.status === 'CHECKED_IN') {
    const daysLeft = daysBetween(refDate, reservation.departureDate);
    if (daysLeft <= 1) return 'PRE_CHECKOUT';
    return 'CHECKED_IN';
  }
  const daysUntil = daysBetween(refDate, reservation.arrivalDate);
  if (daysUntil <= 1) return 'PRE_ARRIVAL_1_DAY';
  if (daysUntil <= 3) return 'PRE_ARRIVAL_3_DAYS';
  if (daysUntil <= 7) return 'PRE_ARRIVAL_7_DAYS';
  return 'BOOKING_CONFIRMED';
}

export function generateEligibleRecommendations(params: {
  reservations: Reservation[];
  listings: MarketplaceListing[];
  existingOrders: CustomerOrder[];
  rules: GuestJourneyRule[];
  consents: MarketingConsent[];
  existingRecommendations: ServiceRecommendation[];
  refDate?: string;
}): ServiceRecommendation[] {
  const { reservations, listings, existingOrders, rules, consents, existingRecommendations, refDate = todayIso() } = params;
  const dedupeSet = new Set(existingRecommendations.map((r) => r.dedupeKey));
  const results: ServiceRecommendation[] = [];

  for (const res of reservations.slice(0, 60)) {
    if (res.status === 'CANCELLED' || res.status === 'NO_SHOW') continue;
    const stage = resolveGuestJourneyStage(res, refDate);
    const rule = rules.find((r) => r.enabled && r.stage === stage);
    if (!rule) continue;

    // Respect marketing consent for outbound email/sms stages
    const consent = consents.find((c) => c.customerId === res.guestId);
    if (rule.channel === 'EMAIL_SIMULATED' && consent && !consent.emailOptIn) continue;

    const alreadyBookedCats = new Set<MarketplaceCategory>();
    existingOrders
      .filter((o) => o.customerEmail === res.guestEmail && o.status !== 'CANCELLED')
      .forEach((o) => o.subOrders.forEach((s) => alreadyBookedCats.add(s.category)));

    const eligibleCat = rule.categories.find((cat) => !alreadyBookedCats.has(cat));
    if (!eligibleCat) continue;

    const listing = listings.find((l) => l.status === 'PUBLISHED' && l.category === eligibleCat);
    if (!listing) continue;

    const dedupeKey = `${res.id}:${stage}:${listing.id}`;
    if (dedupeSet.has(dedupeKey)) continue;
    dedupeSet.add(dedupeKey);

    results.push({
      id: `rec-${res.id}-${stage}`,
      dedupeKey,
      reservationId: res.id,
      guestName: res.guestName,
      stage,
      listingId: listing.id,
      title: listing.title,
      category: listing.category,
      estimatedPriceVnd: listing.priceVnd,
      potentialCommissionVnd: Math.round(listing.priceVnd * 0.1),
      reason: rule.title,
      status: 'SUGGESTED',
      createdAt: new Date().toISOString(),
    });
  }

  return results;
}

export interface RevenueOpportunitySummary {
  arrivalsWithoutTransfer: number;
  guestsWithoutTour: number;
  guestsWithoutVehicle: number;
  extendedStayGuests: number;
  availableVehiclesCount: number;
  unsoldTourSeats: number;
  potentialGrossValueVnd: number;
  potentialCommissionVnd: number;
}

/** Calculates real revenue opportunities from actual demo data — NEVER counts unaccepted items as completed revenue. */
export function computeRevenueOpportunities(params: {
  reservations: Reservation[];
  orders: CustomerOrder[];
  availableVehiclesCount: number;
  unsoldTourSeats: number;
}): RevenueOpportunitySummary {
  const activeRes = params.reservations.filter((r) => r.status === 'CONFIRMED' || r.status === 'CHECKED_IN');
  const bookedByEmail = new Map<string, Set<MarketplaceCategory>>();
  params.orders
    .filter((o) => o.status !== 'CANCELLED')
    .forEach((o) => {
      const set = bookedByEmail.get(o.customerEmail) ?? new Set<MarketplaceCategory>();
      o.subOrders.forEach((s) => set.add(s.category));
      bookedByEmail.set(o.customerEmail, set);
    });

  let arrivalsWithoutTransfer = 0;
  let guestsWithoutTour = 0;
  let guestsWithoutVehicle = 0;
  let extendedStayGuests = 0;

  for (const r of activeRes) {
    const cats = bookedByEmail.get(r.guestEmail) ?? new Set<MarketplaceCategory>();
    if (!cats.has('TRANSFER')) arrivalsWithoutTransfer += 1;
    if (!cats.has('TOUR')) guestsWithoutTour += 1;
    if (!cats.has('MOTORBIKE') && !cats.has('CAR')) guestsWithoutVehicle += 1;
    if (r.nights >= 4) extendedStayGuests += 1;
  }

  const potentialGrossValueVnd =
    arrivalsWithoutTransfer * 320000 +
    guestsWithoutTour * 850000 +
    guestsWithoutVehicle * 300000;
  const potentialCommissionVnd = Math.round(potentialGrossValueVnd * 0.1);

  return {
    arrivalsWithoutTransfer,
    guestsWithoutTour,
    guestsWithoutVehicle,
    extendedStayGuests,
    availableVehiclesCount: params.availableVehiclesCount,
    unsoldTourSeats: params.unsoldTourSeats,
    potentialGrossValueVnd,
    potentialCommissionVnd,
  };
}
