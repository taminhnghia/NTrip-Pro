import type { ProductMaster, ResourceAllocation, SharedResource } from '../types/v13';
import { buildTemporaryHoldRecord, checkSharedResourceAvailability } from './sharedResourceService';

export interface SportsSlotSelection {
  courtId: string;
  startTime: string;
  endTime: string;
}

export interface SportsAllocationPlanResult {
  ok: boolean;
  code?: string;
  message?: string;
  holds: ResourceAllocation[];
  slotBreakdown: { courtId: string; courtName: string; startTime: string; endTime: string; rateVnd: number }[];
  courtTotalVnd: number;
  equipmentTotalVnd: number;
  coachTotalVnd: number;
  addonTotalVnd: number;
  totalVnd: number;
  perPlayerVnd: number;
}

/**
 * Validates ALL selected courts, slots, equipment rentals, and optional coach atomically.
 * If ANY single mandatory slot or resource is unavailable, rejects the ENTIRE plan
 * with zero partial allocations.
 */
export function buildSportsAllocationPlan(params: {
  venueId: string;
  serviceUnitId: string;
  courts: SharedResource[];
  equipmentProducts: ProductMaster[];
  coach?: SharedResource;
  addonProducts?: ProductMaster[];
  slots: SportsSlotSelection[];
  selectedEquipmentQtyById?: Record<string, number>;
  selectedAddonQtyById?: Record<string, number>;
  date: string;
  players: number;
  existingAllocations: ResourceAllocation[];
  cartItemId: string;
  holdMinutes?: number;
}): SportsAllocationPlanResult {
  const {
    venueId,
    serviceUnitId,
    courts,
    equipmentProducts,
    coach,
    addonProducts = [],
    slots,
    selectedEquipmentQtyById = {},
    selectedAddonQtyById = {},
    date,
    players,
    existingAllocations,
    cartItemId,
    holdMinutes = 10,
  } = params;

  const fail = (code: string, message: string): SportsAllocationPlanResult => ({
    ok: false,
    code,
    message,
    holds: [],
    slotBreakdown: [],
    courtTotalVnd: 0,
    equipmentTotalVnd: 0,
    coachTotalVnd: 0,
    addonTotalVnd: 0,
    totalVnd: 0,
    perPlayerVnd: 0,
  });

  if (slots.length === 0) {
    return fail('NO_SLOTS_SELECTED', 'Vui lòng chọn ít nhất 1 khung giờ sân.');
  }

  // Deduplicate check inside the request itself
  const seenKeys = new Set<string>();
  const provisionalAllocs: ResourceAllocation[] = [...existingAllocations];
  const createdHolds: ResourceAllocation[] = [];
  const slotBreakdown: SportsAllocationPlanResult['slotBreakdown'] = [];
  let courtTotalVnd = 0;

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const key = `${slot.courtId}|${slot.startTime}|${slot.endTime}`;
    if (seenKeys.has(key)) {
      return fail('DUPLICATE_SLOT', `Khung giờ ${slot.startTime}–${slot.endTime} bị chọn trùng.`);
    }
    seenKeys.add(key);

    const court = courts.find((c) => c.id === slot.courtId && c.venueId === venueId);
    if (!court) {
      return fail('COURT_NOT_FOUND', `Sân đã chọn không thuộc cơ sở này.`);
    }

    const check = checkSharedResourceAvailability({
      resource: court,
      allocations: provisionalAllocs,
      date,
      startTime: slot.startTime,
      endTime: slot.endTime,
    });
    if (!check.ok) {
      return fail(
        check.code ?? 'SLOT_UNAVAILABLE',
        `Không thể đặt trọn gói: "${court.name}" khung ${slot.startTime}–${slot.endTime} không khả dụng (${check.message}). Không có khung giờ nào bị giữ một phần.`,
      );
    }

    const isPeak = Number(slot.startTime.slice(0, 2)) >= 17;
    const rateVnd = isPeak
      ? (court.peakHourlyRateVnd ?? court.hourlyRateVnd ?? 180000)
      : (court.hourlyRateVnd ?? 150000);
    courtTotalVnd += rateVnd;
    slotBreakdown.push({ courtId: court.id, courtName: court.name, startTime: slot.startTime, endTime: slot.endTime, rateVnd });

    const hold = buildTemporaryHoldRecord({
      id: `ra-sport-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`,
      resource: court,
      serviceUnitId,
      cartItemId,
      date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      holdMinutes,
      note: `Sports HOLD (${players} người chơi) — ${court.name}`,
    });
    createdHolds.push(hold);
    provisionalAllocs.push(hold);
  }

  // Validate optional coach across ALL selected slot times
  let coachTotalVnd = 0;
  if (coach) {
    if (coach.venueId !== venueId) {
      return fail('INVALID_COACH', 'Huấn luyện viên không thuộc cơ sở sân này.');
    }
    const uniqueWindows = Array.from(new Set(slots.map((s) => `${s.startTime}|${s.endTime}`)));
    for (let i = 0; i < uniqueWindows.length; i++) {
      const [st, en] = uniqueWindows[i].split('|');
      const cCheck = checkSharedResourceAvailability({
        resource: coach,
        allocations: provisionalAllocs,
        date,
        startTime: st,
        endTime: en,
      });
      if (!cCheck.ok) {
        return fail(
          cCheck.code ?? 'COACH_UNAVAILABLE',
          `Huấn luyện viên "${coach.name}" không trống khung ${st}–${en}. Toàn bộ yêu cầu đã được hủy giữ.`,
        );
      }
      const coachHold = buildTemporaryHoldRecord({
        id: `ra-coach-${Date.now()}-${i}`,
        resource: coach,
        serviceUnitId,
        cartItemId,
        date,
        startTime: st,
        endTime: en,
        holdMinutes,
        note: `Coach HOLD — ${coach.name}`,
      });
      createdHolds.push(coachHold);
      provisionalAllocs.push(coachHold);
      coachTotalVnd += coach.hourlyRateVnd ?? 250000;
    }
  }

  let equipmentTotalVnd = 0;
  for (const [prodId, qty] of Object.entries(selectedEquipmentQtyById)) {
    if (!qty || qty <= 0) continue;
    const prod = equipmentProducts.find((p) => p.id === prodId && p.active && !p.soldOut);
    if (!prod) {
      return fail('EQUIPMENT_UNAVAILABLE', 'Thiết bị thuê đã chọn hiện không khả dụng.');
    }
    if (prod.trackInventory && typeof prod.stockQty === 'number' && qty > prod.stockQty) {
      return fail('EQUIPMENT_OUT_OF_STOCK', `Thiết bị "${prod.name}" chỉ còn ${prod.stockQty} ${prod.unit}.`);
    }
    equipmentTotalVnd += (prod.promoPriceVnd ?? prod.retailPriceVnd) * qty;
  }

  let addonTotalVnd = 0;
  for (const [prodId, qty] of Object.entries(selectedAddonQtyById)) {
    if (!qty || qty <= 0) continue;
    const prod = addonProducts.find((p) => p.id === prodId && p.active && !p.soldOut);
    if (!prod) continue;
    addonTotalVnd += (prod.promoPriceVnd ?? prod.retailPriceVnd) * qty;
  }

  const totalVnd = courtTotalVnd + equipmentTotalVnd + coachTotalVnd + addonTotalVnd;
  const safePlayers = Math.max(1, players);

  return {
    ok: true,
    holds: createdHolds,
    slotBreakdown,
    courtTotalVnd,
    equipmentTotalVnd,
    coachTotalVnd,
    addonTotalVnd,
    totalVnd,
    perPlayerVnd: Math.round(totalVnd / safePlayers),
  };
}
