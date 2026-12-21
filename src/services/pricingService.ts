import type { RatePlan, RoomType } from '../types/domain';
import { isWeekendDate, listStayNights } from '../utils/date';

export interface PriceQuote {
  nights: number;
  nightlyRates: { date: string; rateVnd: number; isWeekend: boolean }[];
  averageNightlyRateVnd: number;
  roomSubtotalVnd: number;
  extraGuestFeeVnd: number;
  discountVnd: number;
  serviceFeeVnd: number;
  taxVnd: number;
  totalAmountVnd: number;
  requiredDepositVnd: number;
}

export function calculatePriceQuote(params: {
  roomType: RoomType;
  ratePlan?: RatePlan;
  arrivalDate: string;
  departureDate: string;
  adults: number;
  children: number;
  discountPercent?: number;
  discountFixedVnd?: number;
  servicesTotalVnd?: number;
  taxRate?: number; // default 8% VAT
  serviceFeeRate?: number; // default 5%
  depositRate?: number; // default 30%
}): PriceQuote {
  const {
    roomType,
    ratePlan,
    arrivalDate,
    departureDate,
    adults,
    discountPercent = 0,
    discountFixedVnd = 0,
    servicesTotalVnd = 0,
    taxRate = 0.08,
    serviceFeeRate = 0.05,
    depositRate = 0.3,
  } = params;

  const nightsList = listStayNights(arrivalDate, departureDate);
  const nights = nightsList.length;
  const planMultiplier = ratePlan ? 1 + ratePlan.adjustmentPercent / 100 : 1;

  const nightlyRates = nightsList.map((date) => {
    const weekend = isWeekendDate(date);
    const raw = weekend ? roomType.weekendPriceVnd : roomType.basePriceVnd;
    return { date, rateVnd: Math.round(raw * planMultiplier), isWeekend: weekend };
  });

  const roomSubtotalVnd = nightlyRates.reduce((sum, n) => sum + n.rateVnd, 0);
  const extraAdults = Math.max(0, adults - roomType.includedGuests);
  const extraGuestFeeVnd = extraAdults * roomType.extraBedPriceVnd * nights;

  const grossBeforeDiscount = roomSubtotalVnd + extraGuestFeeVnd;
  const pctDiscount = Math.round(grossBeforeDiscount * (Math.max(0, Math.min(100, discountPercent)) / 100));
  const discountVnd = Math.min(grossBeforeDiscount, pctDiscount + Math.max(0, discountFixedVnd));

  const taxable = Math.max(0, grossBeforeDiscount - discountVnd);
  const serviceFeeVnd = Math.round(taxable * serviceFeeRate);
  const taxVnd = Math.round(taxable * taxRate);

  const totalAmountVnd = taxable + serviceFeeVnd + taxVnd + Math.max(0, servicesTotalVnd);
  const requiredDepositVnd = Math.round(totalAmountVnd * depositRate);

  return {
    nights,
    nightlyRates,
    averageNightlyRateVnd: nights > 0 ? Math.round(roomSubtotalVnd / nights) : 0,
    roomSubtotalVnd,
    extraGuestFeeVnd,
    discountVnd,
    serviceFeeVnd,
    taxVnd,
    totalAmountVnd,
    requiredDepositVnd,
  };
}

export function calculateReservationTotals(params: {
  roomSubtotalVnd: number;
  extraGuestFeeVnd: number;
  discountVnd: number;
  taxVnd: number;
  serviceFeeVnd: number;
  servicesTotalVnd: number;
  receivedAmountVnd: number;
}): { totalAmountVnd: number; outstandingBalanceVnd: number } {
  const totalAmountVnd = Math.max(
    0,
    params.roomSubtotalVnd +
      params.extraGuestFeeVnd -
      params.discountVnd +
      params.taxVnd +
      params.serviceFeeVnd +
      params.servicesTotalVnd
  );
  const outstandingBalanceVnd = Math.max(0, totalAmountVnd - params.receivedAmountVnd);
  return { totalAmountVnd, outstandingBalanceVnd };
}
