import type {
  AttractionTicketProduct,
  DispatchStatus,
  DriverDispatchRecord,
  IssuedAttractionTicket,
  TourDepartureOps,
  TourExpenseRecord,
  TourGuideRecord,
  TourProductV15,
  TravelAgencyAgreement,
} from '../types/mega';

// ==================================================
// PHASE 04: TOUR PRICING, ATTRACTION TICKETS & AGENCIES
// ==================================================

export function calculateTourQuote(params: {
  tour: TourProductV15;
  adults: number;
  children: number;
  seniors?: number;
  isHotelGuest?: boolean;
  isAgentBooking?: boolean;
}): {
  grossRetailVnd: number;
  discountVnd: number;
  netPriceVnd: number;
  supplierCostVnd: number;
  hotelCommissionVnd: number;
  salesCommissionVnd: number;
  grossMarginVnd: number;
} {
  const adults = Math.max(0, Math.round(params.adults));
  const children = Math.max(0, Math.round(params.children));
  const seniors = Math.max(0, Math.round(params.seniors ?? 0));

  const baseAdult = params.isAgentBooking ? params.tour.agentPriceAdultVnd : params.tour.retailPriceAdultVnd;
  const grossRetailVnd =
    adults * Math.round(baseAdult) +
    children * Math.round(params.tour.retailPriceChildVnd) +
    seniors * Math.round(params.tour.retailPriceSeniorVnd);

  const discountVnd = params.isHotelGuest && !params.isAgentBooking
    ? Math.round((grossRetailVnd * params.tour.guestDiscountPercent) / 100)
    : 0;
  const netPriceVnd = Math.max(0, grossRetailVnd - discountVnd);

  const paxCostCount = adults + Math.ceil(children * 0.6) + seniors;
  const supplierCostVnd = Math.round(paxCostCount * params.tour.supplierCostAdultVnd);
  const hotelCommissionVnd = Math.round((netPriceVnd * params.tour.hotelCommissionPercent) / 100);
  const salesCommissionVnd = Math.round((netPriceVnd * params.tour.salesCommissionPercent) / 100);
  const grossMarginVnd = netPriceVnd - supplierCostVnd;

  return {
    grossRetailVnd,
    discountVnd,
    netPriceVnd,
    supplierCostVnd,
    hotelCommissionVnd,
    salesCommissionVnd,
    grossMarginVnd,
  };
}

export function validateAgencyAgreementForBooking(agreement?: TravelAgencyAgreement): { allowed: boolean; reason?: string } {
  if (!agreement) return { allowed: false, reason: 'Travel agency agreement not found.' };
  if (agreement.status === 'SUSPENDED') return { allowed: false, reason: `Agency ${agreement.agencyName} is SUSPENDED. New bookings blocked.` };
  if (agreement.status === 'TERMINATED') return { allowed: false, reason: `Agency ${agreement.agencyName} is TERMINATED.` };
  if (new Date(agreement.validUntil).getTime() < Date.now()) {
    return { allowed: false, reason: `Agreement for ${agreement.agencyName} has expired.` };
  }
  return { allowed: true };
}

export function issueAttractionTicket(params: {
  product: AttractionTicketProduct;
  guestName: string;
  validDate: string;
  timeSlot?: string;
  reservationId?: string;
  alreadyIssuedForDate?: number;
}): { ok: boolean; ticket?: IssuedAttractionTicket; error?: string } {
  if (!params.product.active) {
    return { ok: false, error: `Ticket product ${params.product.name} is inactive.` };
  }
  if ((params.alreadyIssuedForDate ?? 0) >= params.product.capacityPerDay) {
    return { ok: false, error: `Daily capacity reached for ${params.product.name}.` };
  }
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  const ticketNumber = `TKT-${params.product.code}-${suffix}`;
  const isDemo = params.product.isDemoTicket;
  return {
    ok: true,
    ticket: {
      id: `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ticketNumber,
      productId: params.product.id,
      qrPayload: `${isDemo ? 'DEMO_TICKET|' : 'NTRIP_TKT|'}${ticketNumber}|${params.validDate}`,
      guestName: params.guestName,
      reservationId: params.reservationId,
      validDate: params.validDate,
      timeSlot: params.timeSlot,
      usesUsed: 0,
      maxUses: Math.max(1, params.product.maxUses),
      unitPriceVnd: Math.round(params.product.retailPriceVnd),
      status: 'ISSUED',
      isDemoTicket: isDemo,
      redemptionHistory: [],
      createdAt: new Date().toISOString(),
    },
  };
}

export function redeemAttractionTicket(
  ticket: IssuedAttractionTicket,
  staffName: string,
  checkDate?: string
): { ok: boolean; ticket?: IssuedAttractionTicket; error?: string } {
  if (ticket.status === 'CANCELLED' || ticket.status === 'REFUNDED' || ticket.status === 'EXPIRED') {
    return { ok: false, error: `Cannot redeem ticket in ${ticket.status} state.` };
  }
  if (ticket.usesUsed >= ticket.maxUses || ticket.status === 'REDEEMED') {
    return { ok: false, error: `Ticket ${ticket.ticketNumber} has already been fully redeemed (single-use / max uses reached).` };
  }
  if (checkDate && ticket.validDate !== checkDate && !ticket.qrPayload.includes('OPEN_DATE')) {
    return { ok: false, error: `Ticket ${ticket.ticketNumber} is valid for ${ticket.validDate}, not ${checkDate}.` };
  }
  const nextUses = ticket.usesUsed + 1;
  return {
    ok: true,
    ticket: {
      ...ticket,
      usesUsed: nextUses,
      status: nextUses >= ticket.maxUses ? 'REDEEMED' : 'ISSUED',
      redemptionHistory: [
        ...ticket.redemptionHistory,
        { redeemedAt: new Date().toISOString(), staffName },
      ],
    },
  };
}

// ==================================================
// PHASE 05: DEPARTURES, GUIDES, DISPATCH & TOUR P&L
// ==================================================

export function reserveSeatsOnDeparture(
  departure: TourDepartureOps,
  requestedSeats: number
): { ok: boolean; departure?: TourDepartureOps; waitlisted?: boolean; error?: string } {
  const qty = Math.max(1, Math.round(requestedSeats));
  if (departure.status === 'CANCELLED' || departure.status === 'COMPLETED') {
    return { ok: false, error: `Cannot book seats on ${departure.status} departure.` };
  }
  const remaining = departure.capacity - departure.confirmedParticipants;
  if (qty > remaining) {
    return {
      ok: false,
      waitlisted: true,
      error: `Departure ${departure.departureCode} only has ${remaining} seat(s) left (requested ${qty}). Overselling blocked.`,
    };
  }
  const nextConfirmed = departure.confirmedParticipants + qty;
  const nextStatus =
    nextConfirmed >= departure.minCapacity && departure.status === 'OPEN_FOR_BOOKING'
      ? 'MINIMUM_REACHED'
      : departure.status;
  return {
    ok: true,
    departure: {
      ...departure,
      confirmedParticipants: nextConfirmed,
      status: nextStatus,
    },
  };
}

export function checkGuideScheduleConflict(
  departures: TourDepartureOps[],
  guideId: string,
  targetDepartureDate: string,
  targetEndDate: string,
  excludeDepartureId?: string
): { conflict: boolean; conflictingCode?: string } {
  const sA = new Date(targetDepartureDate).getTime();
  const eA = new Date(targetEndDate).getTime();
  for (const d of departures) {
    if (d.id === excludeDepartureId || d.assignedGuideId !== guideId) continue;
    if (d.status === 'CANCELLED' || d.status === 'COMPLETED') continue;
    const sB = new Date(d.departureDate).getTime();
    const eB = new Date(d.endDate).getTime();
    if (sA <= eB && sB <= eA) {
      return { conflict: true, conflictingCode: d.departureCode };
    }
  }
  return { conflict: false };
}

export function checkDriverDispatchConflict(
  dispatches: DriverDispatchRecord[],
  driverId: string,
  pickupAt: string,
  excludeDispatchId?: string
): { conflict: boolean; conflictingNumber?: string } {
  const targetMs = new Date(pickupAt).getTime();
  const windowMs = 2 * 60 * 60 * 1000; // 2-hour transfer buffer
  for (const dp of dispatches) {
    if (dp.id === excludeDispatchId || dp.driverId !== driverId) continue;
    if (dp.status === 'CANCELLED' || dp.status === 'COMPLETED' || dp.status === 'NO_SHOW') continue;
    const otherMs = new Date(dp.pickupAt).getTime();
    if (Math.abs(targetMs - otherMs) < windowMs) {
      return { conflict: true, conflictingNumber: dp.dispatchNumber };
    }
  }
  return { conflict: false };
}

export const DISPATCH_TRANSITIONS: Record<DispatchStatus, DispatchStatus[]> = {
  REQUESTED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['DRIVER_CONFIRMED', 'CANCELLED', 'NO_SHOW'],
  DRIVER_CONFIRMED: ['EN_ROUTE', 'CANCELLED', 'NO_SHOW'],
  EN_ROUTE: ['ARRIVED', 'CANCELLED', 'NO_SHOW'],
  ARRIVED: ['PASSENGER_ON_BOARD', 'NO_SHOW', 'CANCELLED'],
  PASSENGER_ON_BOARD: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function transitionDispatchStatus(
  dispatch: DriverDispatchRecord,
  toStatus: DispatchStatus
): { ok: boolean; updated?: DriverDispatchRecord; error?: string } {
  if (!DISPATCH_TRANSITIONS[dispatch.status].includes(toStatus)) {
    return { ok: false, error: `Invalid dispatch transition: ${dispatch.status} → ${toStatus}` };
  }
  return { ok: true, updated: { ...dispatch, status: toStatus } };
}

export function computeTourProfitability(params: {
  tour: TourProductV15;
  departure: TourDepartureOps;
  expenses: TourExpenseRecord[];
  guide?: TourGuideRecord;
  fixedBreakEvenOverrideVnd?: number;
}): {
  revenueVnd: number;
  actualExpenseVnd: number;
  estimatedProfitVnd: number;
  actualProfitVnd: number;
  marginPercent: number;
  breakEvenParticipants: number;
} {
  const revenueVnd = Math.round(params.departure.confirmedParticipants * params.tour.retailPriceAdultVnd);
  const depExpenses = params.expenses
    .filter((e) => e.departureId === params.departure.id)
    .reduce((s, e) => s + Math.round(e.amountVnd), 0);
  const guideCost = params.guide ? Math.round(params.guide.perTourRateVnd) : 0;
  const actualExpenseVnd = Math.max(params.departure.actualCostVnd, depExpenses + guideCost);
  const estimatedProfitVnd = revenueVnd - Math.round(params.departure.estimatedCostVnd);
  const actualProfitVnd = revenueVnd - actualExpenseVnd;
  const marginPercent = revenueVnd > 0 ? Number(((actualProfitVnd / revenueVnd) * 100).toFixed(1)) : 0;
  const fixedCost = params.fixedBreakEvenOverrideVnd ?? Math.max(guideCost, params.departure.estimatedCostVnd);
  const contributionPerPax = Math.max(1, params.tour.retailPriceAdultVnd - params.tour.supplierCostAdultVnd);
  const breakEvenParticipants = Math.ceil(fixedCost / contributionPerPax);

  return {
    revenueVnd,
    actualExpenseVnd,
    estimatedProfitVnd,
    actualProfitVnd,
    marginPercent,
    breakEvenParticipants,
  };
}
