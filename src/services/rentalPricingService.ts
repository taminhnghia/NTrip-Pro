import type { SupportedCurrency } from '../config/app';
import type {
  FleetVehicleRecord,
  RentalAddonCharge,
  RentalAddonCode,
  RentalBillingMode,
  RentalPricingRule,
  RentalPricingSnapshot,
} from '../types/v14';

const HOUR_MS = 3_600_000;

export const RENTAL_ADDON_CATALOG: Record<
  RentalAddonCode,
  { labelVi: string; labelEn: string; defaultUnitPriceVnd: number }
> = {
  DELIVERY_FEE: { labelVi: 'Phí giao xe tận nơi', labelEn: 'Delivery fee', defaultUnitPriceVnd: 30_000 },
  PICKUP_FEE: { labelVi: 'Phí thu xe tận nơi', labelEn: 'Pickup fee', defaultUnitPriceVnd: 30_000 },
  LATE_RETURN_FEE: { labelVi: 'Phí trả xe trễ', labelEn: 'Late return fee', defaultUnitPriceVnd: 40_000 },
  EXTRA_MILEAGE: { labelVi: 'Phụ thu vượt km', labelEn: 'Extra mileage', defaultUnitPriceVnd: 5_000 },
  FUEL_SHORTAGE: { labelVi: 'Phụ thu thiếu xăng', labelEn: 'Fuel shortage', defaultUnitPriceVnd: 50_000 },
  BATTERY_CHARGING: { labelVi: 'Phí sạc pin EV', labelEn: 'Battery charging fee', defaultUnitPriceVnd: 25_000 },
  EXTRA_HELMET: { labelVi: 'Nón bảo hiểm thêm', labelEn: 'Extra helmet', defaultUnitPriceVnd: 15_000 },
  CHILD_SEAT: { labelVi: 'Ghế trẻ em', labelEn: 'Child seat', defaultUnitPriceVnd: 80_000 },
  CLEANING_FEE: { labelVi: 'Phí vệ sinh đặc biệt', labelEn: 'Cleaning fee', defaultUnitPriceVnd: 100_000 },
  DAMAGE_COMPENSATION: { labelVi: 'Bồi thường hư hỏng', labelEn: 'Damage compensation', defaultUnitPriceVnd: 0 },
  ADDITIONAL_DRIVER: { labelVi: 'Phụ thu tài xế phụ', labelEn: 'Additional driver', defaultUnitPriceVnd: 150_000 },
};

export interface RentalPriceCalculationInput {
  vehicle: FleetVehicleRecord;
  pickupAt: string;
  returnAt: string;
  billingMode: RentalBillingMode;
  customerType: 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER';
  quantity?: number;
  customUnitRateVnd?: number;
  pricingRule?: RentalPricingRule;
  selectedAddons?: Array<{ code: RentalAddonCode; quantity: number; unitPriceVnd?: number; label?: string; evidenceNote?: string }>;
  deliveryRequested?: boolean;
  pickupReturnRequested?: boolean;
  isHoliday?: boolean;
  isPeakSeason?: boolean;
  currency?: SupportedCurrency;
  capturedAt?: string;
}

function isWeekendSpan(startMs: number, endMs: number): boolean {
  const cursor = new Date(startMs);
  const limit = Math.min(endMs, startMs + 14 * 24 * HOUR_MS);
  while (cursor.getTime() <= limit) {
    const d = cursor.getDay();
    if (d === 0 || d === 6) return true;
    cursor.setDate(cursor.getDate() + 1);
  }
  return false;
}

function countCalendarDays(startMs: number, endMs: number): number {
  const s = new Date(startMs);
  const e = new Date(endMs);
  const startDay = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const endDay = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  const diff = Math.floor((endDay - startDay) / (24 * HOUR_MS));
  return Math.max(1, diff + (e.getHours() > 12 && diff > 0 ? 1 : 0));
}

export function calculateFlexibleRentalPricing(input: RentalPriceCalculationInput): RentalPricingSnapshot {
  const {
    vehicle,
    pickupAt,
    returnAt,
    billingMode,
    customerType,
    quantity = 1,
    customUnitRateVnd,
    pricingRule,
    selectedAddons = [],
    deliveryRequested = false,
    pickupReturnRequested = false,
    isHoliday = false,
    isPeakSeason = false,
    currency = 'VND',
    capturedAt = new Date().toISOString(),
  } = input;

  const startMs = new Date(pickupAt).getTime();
  const rawEndMs = new Date(returnAt).getTime();
  const endMs = Number.isFinite(rawEndMs) && rawEndMs > startMs ? rawEndMs : startMs + HOUR_MS;
  const diffHours = Math.max(1, Math.ceil((endMs - startMs) / HOUR_MS));
  const qty = Math.max(1, Math.floor(quantity));

  let durationUnits = 1;
  let unitLabel = 'day';
  let unitRateVnd = vehicle.dailyRateVnd;
  let explanation = '';

  switch (billingMode) {
    case 'HOURLY':
      durationUnits = diffHours;
      unitLabel = 'hour';
      unitRateVnd = vehicle.hourlyRateVnd;
      explanation = `Billed per started hour (${diffHours}h × ${unitRateVnd.toLocaleString('vi-VN')} VND).`;
      break;
    case 'HALF_DAY':
      durationUnits = Math.max(1, Math.ceil(diffHours / 6));
      unitLabel = 'half-day (6h)';
      unitRateVnd = vehicle.halfDayRateVnd;
      explanation = `Billed per 6-hour block (${durationUnits} block(s)).`;
      break;
    case 'CALENDAR_DAY':
      durationUnits = countCalendarDays(startMs, endMs);
      unitLabel = 'calendar day';
      unitRateVnd = vehicle.dailyRateVnd;
      explanation = `Calendar-day billing counts each calendar date touched (${durationUnits} day(s), distinct from 24h cycles).`;
      break;
    case 'PER_24H':
      durationUnits = Math.max(1, Math.ceil(diffHours / 24));
      unitLabel = '24h cycle';
      unitRateVnd = vehicle.per24hRateVnd;
      explanation = `24-hour rolling cycle billing (${diffHours}h → ${durationUnits} cycle(s) of 24h).`;
      break;
    case 'OVERNIGHT':
      durationUnits = Math.max(1, Math.ceil(diffHours / 14));
      unitLabel = 'overnight';
      unitRateVnd = vehicle.overnightRateVnd;
      explanation = `Overnight package billing (18:00–08:00 equivalent, ${durationUnits} night(s)).`;
      break;
    case 'WEEKLY':
      durationUnits = Math.max(1, Math.ceil(diffHours / (24 * 7)));
      unitLabel = 'week';
      unitRateVnd = vehicle.weeklyRateVnd;
      explanation = `Weekly rate package (${durationUnits} week(s)).`;
      break;
    case 'MONTHLY':
      durationUnits = Math.max(1, Math.ceil(diffHours / (24 * 30)));
      unitLabel = 'month';
      unitRateVnd = vehicle.monthlyRateVnd;
      explanation = `Monthly rate package (${durationUnits} month(s)).`;
      break;
    case 'CUSTOM':
      durationUnits = Math.max(1, Math.ceil(diffHours / 24));
      unitLabel = 'custom unit';
      unitRateVnd = customUnitRateVnd ?? vehicle.dailyRateVnd;
      explanation = `Custom negotiated rate (${unitRateVnd.toLocaleString('vi-VN')} VND × ${durationUnits}).`;
      break;
  }

  const rawBase = durationUnits * unitRateVnd * qty;
  let multiplierApplied = 1;
  let multiplierReason: string | undefined;

  if (pricingRule?.active) {
    if (isHoliday && pricingRule.holidayMultiplier > multiplierApplied) {
      multiplierApplied = pricingRule.holidayMultiplier;
      multiplierReason = `Holiday multiplier (${multiplierApplied}x)`;
    } else if (isPeakSeason && pricingRule.seasonalMultiplier > multiplierApplied) {
      multiplierApplied = pricingRule.seasonalMultiplier;
      multiplierReason = `Peak season multiplier (${multiplierApplied}x)`;
    } else if (isWeekendSpan(startMs, endMs) && pricingRule.weekendMultiplier > multiplierApplied) {
      multiplierApplied = pricingRule.weekendMultiplier;
      multiplierReason = `Weekend multiplier (${multiplierApplied}x)`;
    }
    if (customerType === 'WALK_IN_CUSTOMER' && pricingRule.walkInSurchargePercent > 0) {
      const factor = 1 + pricingRule.walkInSurchargePercent / 100;
      multiplierApplied = Math.round(multiplierApplied * factor * 100) / 100;
      multiplierReason = multiplierReason
        ? `${multiplierReason} + walk-in ${pricingRule.walkInSurchargePercent}%`
        : `Walk-in surcharge (+${pricingRule.walkInSurchargePercent}%)`;
    }
  }

  const baseSubtotalVnd = Math.round(rawBase * multiplierApplied);
  const equivalentDays = Math.max(1, Math.ceil(diffHours / 24));

  const longTermDiscountVnd =
    pricingRule?.active && equivalentDays >= pricingRule.longTermThresholdDays && pricingRule.longTermDiscountPercent > 0
      ? Math.floor((baseSubtotalVnd * pricingRule.longTermDiscountPercent) / 100)
      : 0;

  const afterLongTerm = Math.max(0, baseSubtotalVnd - longTermDiscountVnd);
  const guestDiscountVnd =
    customerType === 'IN_HOUSE_GUEST' && pricingRule?.active && pricingRule.inHouseGuestDiscountPercent > 0
      ? Math.floor((afterLongTerm * pricingRule.inHouseGuestDiscountPercent) / 100)
      : 0;

  const addons: RentalAddonCharge[] = [];
  if (deliveryRequested) {
    addons.push({
      code: 'DELIVERY_FEE',
      label: RENTAL_ADDON_CATALOG.DELIVERY_FEE.labelEn,
      quantity: qty,
      unitPriceVnd: vehicle.deliveryFeeVnd,
      totalVnd: vehicle.deliveryFeeVnd * qty,
    });
  }
  if (pickupReturnRequested) {
    addons.push({
      code: 'PICKUP_FEE',
      label: RENTAL_ADDON_CATALOG.PICKUP_FEE.labelEn,
      quantity: qty,
      unitPriceVnd: vehicle.pickupFeeVnd,
      totalVnd: vehicle.pickupFeeVnd * qty,
    });
  }

  for (const addon of selectedAddons) {
    const meta = RENTAL_ADDON_CATALOG[addon.code];
    const unitPrice = addon.unitPriceVnd ?? meta.defaultUnitPriceVnd;
    const count = Math.max(0, addon.quantity);
    if (count === 0 && unitPrice === 0) continue;
    addons.push({
      code: addon.code,
      label: addon.label ?? meta.labelEn,
      quantity: count,
      unitPriceVnd: unitPrice,
      totalVnd: Math.round(count * unitPrice),
      evidenceNote: addon.evidenceNote,
    });
  }

  const addonsTotalVnd = addons.reduce((sum, a) => sum + a.totalVnd, 0);
  const rentalRevenueSubtotalVnd = Math.max(0, baseSubtotalVnd - longTermDiscountVnd - guestDiscountVnd) + addonsTotalVnd;
  const refundableDepositVnd = Math.max(0, vehicle.depositAmountVnd * qty);
  const totalPayableVnd = rentalRevenueSubtotalVnd + refundableDepositVnd;

  return {
    billingMode,
    billingModeExplanation: explanation,
    durationUnits,
    unitLabel,
    unitRateVnd,
    baseSubtotalVnd,
    multiplierApplied,
    multiplierReason,
    longTermDiscountVnd,
    guestDiscountVnd,
    addonsTotalVnd,
    addons,
    rentalRevenueSubtotalVnd,
    refundableDepositVnd,
    totalPayableVnd,
    currency,
    capturedAt,
  };
}

export function calculateLateReturnFee(vehicle: FleetVehicleRecord, plannedReturnAt: string, actualReturnAt: string): {
  lateHours: number;
  lateFeeVnd: number;
} {
  const plannedMs = new Date(plannedReturnAt).getTime();
  const actualMs = new Date(actualReturnAt).getTime();
  if (!Number.isFinite(plannedMs) || !Number.isFinite(actualMs) || actualMs <= plannedMs) {
    return { lateHours: 0, lateFeeVnd: 0 };
  }
  const lateHours = Math.ceil((actualMs - plannedMs) / HOUR_MS);
  return {
    lateHours,
    lateFeeVnd: lateHours * Math.max(0, vehicle.lateHourlyFeeVnd),
  };
}

export function calculateExtraMileageFee(
  vehicle: FleetVehicleRecord,
  startOdometerKm: number,
  endOdometerKm: number,
  durationDays: number,
): { drivenKm: number; includedKm: number; extraKm: number; extraFeeVnd: number } {
  const drivenKm = Math.max(0, endOdometerKm - startOdometerKm);
  const includedKm = Math.max(0, vehicle.includedKmPerDay * Math.max(1, durationDays));
  const extraKm = Math.max(0, drivenKm - includedKm);
  return {
    drivenKm,
    includedKm,
    extraKm,
    extraFeeVnd: Math.round(extraKm * Math.max(0, vehicle.extraKmRateVnd)),
  };
}
