import type {
  CartItem,
  TourDeparture,
  TravelPackage,
  VehicleRentalBooking,
  VehicleUnit,
} from '../types/marketplace';
import { dateRangesOverlap } from '../utils/date';

export function checkTourSeatAvailability(departure: TourDeparture, seatsRequested: number): { available: boolean; remainingSeats: number } {
  if (departure.status !== 'OPEN') return { available: false, remainingSeats: 0 };
  const remainingSeats = Math.max(0, departure.capacity - departure.bookedSeats);
  return {
    available: seatsRequested > 0 && remainingSeats >= seatsRequested,
    remainingSeats,
  };
}

export function getAvailableVehicles(
  vehicles: VehicleUnit[],
  existingRentals: VehicleRentalBooking[],
  partnerId: string | undefined,
  category: 'MOTORBIKE' | 'CAR',
  pickupIso: string,
  returnIso: string,
): VehicleUnit[] {
  const startDate = pickupIso.slice(0, 10);
  const endDate = returnIso.slice(0, 10);
  return vehicles.filter((v) => {
    if (!v.active || v.status !== 'AVAILABLE' || v.category !== category) return false;
    if (partnerId && v.partnerId !== partnerId) return false;
    const conflict = existingRentals.some(
      (r) =>
        r.vehicleId === v.id &&
        r.status !== 'CANCELLED' &&
        r.status !== 'RETURNED' &&
        dateRangesOverlap(r.pickupAt.slice(0, 10), r.returnAt.slice(0, 10), startDate, endDate),
    );
    return !conflict;
  });
}

export interface VehiclePricingBreakdown {
  durationUnits: number;
  unitLabel: string;
  baseSubtotalVnd: number;
  discountVnd: number;
  deliveryFeeVnd: number;
  depositVnd: number;
  totalDueNowVnd: number; // Rental + delivery + deposit (deposit tracked separately for commissions!)
}

export function calculateVehicleRentalPricing(
  vehicle: VehicleUnit,
  pickupIso: string,
  returnIso: string,
  billingMode: 'HOURLY' | 'CALENDAR_DAY' | 'PER_24H',
  deliveryRequested: boolean,
  quantity = 1,
): VehiclePricingBreakdown {
  const startMs = new Date(pickupIso).getTime();
  const endMs = Math.max(startMs + 3600000, new Date(returnIso).getTime());
  const diffHours = Math.max(1, Math.ceil((endMs - startMs) / 3600000));

  let durationUnits = 1;
  let unitLabel = 'ngày';
  let baseSubtotalVnd = 0;

  if (billingMode === 'HOURLY') {
    durationUnits = diffHours;
    unitLabel = 'giờ';
    baseSubtotalVnd = diffHours * vehicle.hourlyRateVnd * quantity;
  } else if (billingMode === 'PER_24H') {
    durationUnits = Math.max(1, Math.ceil(diffHours / 24));
    unitLabel = 'chu kỳ 24h';
    baseSubtotalVnd = durationUnits * vehicle.dailyRateVnd * quantity;
  } else {
    durationUnits = Math.max(1, Math.ceil(diffHours / 24));
    unitLabel = 'ngày';
    baseSubtotalVnd = durationUnits * vehicle.dailyRateVnd * quantity;
  }

  const discountVnd =
    durationUnits >= 3 && vehicle.multiDayDiscountPercent > 0
      ? Math.round((baseSubtotalVnd * vehicle.multiDayDiscountPercent) / 100)
      : 0;
  const deliveryFeeVnd = deliveryRequested ? vehicle.deliveryFeeVnd * quantity : 0;
  const depositVnd = vehicle.depositVnd * quantity;
  const totalDueNowVnd = baseSubtotalVnd - discountVnd + deliveryFeeVnd + depositVnd;

  return {
    durationUnits,
    unitLabel,
    baseSubtotalVnd,
    discountVnd,
    deliveryFeeVnd,
    depositVnd,
    totalDueNowVnd,
  };
}

export function validatePackageComponents(
  pkg: TravelPackage,
  selectedComponentIds?: string[],
): { valid: boolean; missingMandatory: string[] } {
  if (!selectedComponentIds || selectedComponentIds.length === 0) {
    return { valid: true, missingMandatory: [] };
  }
  const missingMandatory = pkg.components
    .filter((c) => c.mandatory && !selectedComponentIds.includes(c.id))
    .map((c) => c.label);
  return {
    valid: missingMandatory.length === 0,
    missingMandatory,
  };
}

export function calculateCartTotals(items: CartItem[], voucherDiscountVnd = 0) {
  const subtotalVnd = items.reduce((s, i) => s + i.subtotalVnd, 0);
  const deliveryFeeVnd = items.reduce((s, i) => s + i.deliveryFeeVnd, 0);
  const depositVnd = items.reduce((s, i) => s + i.depositVnd, 0);
  const discountVnd = Math.min(subtotalVnd, Math.max(0, voucherDiscountVnd));
  const totalVnd = subtotalVnd - discountVnd + deliveryFeeVnd + depositVnd;
  return {
    subtotalVnd,
    deliveryFeeVnd,
    depositVnd,
    discountVnd,
    totalVnd,
    commissionableEstimateVnd: Math.max(0, subtotalVnd - discountVnd),
  };
}
