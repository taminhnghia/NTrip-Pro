import type {
  CartItem,
  CustomerOrder,
  DistributionRequest,
  MarketplaceDatabase,
  PartnerSubOrder,
} from '../types/marketplace';
import type { ActorContext, FulfillmentGroup } from '../types/v12';
import type { VehicleAllocationRecord, VehicleRequestMode } from '../types/v13';
import { isAuthorizedForPartner, isPlatformAdminActor } from './authorizationService';
import { allocateVoucherDiscount, calculateMultiPartyAllocation, recalculateAllocationOnRefund } from './financialAllocationService';
import { checkTourSeatAvailability } from './marketplaceInventoryService';
import { createDistributionRequest } from './distributionService';

export interface StructuredTransactionError {
  ok: false;
  code:
    | 'UNAUTHORIZED'
    | 'WRONG_PARTNER'
    | 'ORDER_NOT_FOUND'
    | 'SUBORDER_NOT_FOUND'
    | 'GROUP_NOT_FOUND'
    | 'ASSIGNMENT_NOT_FOUND'
    | 'INVALID_STATUS'
    | 'ASSIGNMENT_EXPIRED'
    | 'VERSION_CONFLICT'
    | 'CAPACITY_EXCEEDED'
    | 'VEHICLE_CONFLICT'
    | 'VEHICLE_QUANTITY_INVALID'
    | 'PARTNERSHIP_SUSPENDED';
  message: string;
}

export interface AtomicAcceptResult {
  ok: true;
  idempotent?: boolean;
  updatedOrders: CustomerOrder[];
  updatedDistributions: DistributionRequest[];
  message: string;
}

export interface ValidatedCartPlan {
  ok: true;
  vehicleAllocations: VehicleAllocationRecord[];
}

function toMs(isoOrDate: string, fallbackTime: string): number {
  const full = isoOrDate.includes('T') ? isoOrDate : `${isoOrDate.slice(0, 10)}T${fallbackTime}`;
  return new Date(full).getTime();
}

function msIntervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * PHASE A CRITICAL FIX (v1.3.0):
 * Atomic cart inventory validator with an in-memory provisional vehicle allocation ledger.
 * - SPECIFIC_VEHICLE: requires quantity === 1, checks existing rentals, maintenance, turnaround time,
 *   AND other cart items reserving the same physical vehicle during overlapping intervals.
 * - VEHICLE_CATEGORY / FLEET_ALLOCATION: allocates distinct available vehicles for quantity > 1.
 * - TOUR: aggregates seats across ALL cart items sharing the same departureId.
 */
export function validateCartInventoryAtomic(
  cartItems: CartItem[],
  mkt: MarketplaceDatabase,
): ValidatedCartPlan | StructuredTransactionError {
  const seatsByDeparture = new Map<string, number>();
  const provisionalVehicleLedger: VehicleAllocationRecord[] = [];
  const defaultTurnaroundMin = 60;

  for (const item of cartItems) {
    if (item.category === 'TOUR' && item.departureId) {
      const requested = item.adults + item.children;
      seatsByDeparture.set(item.departureId, (seatsByDeparture.get(item.departureId) ?? 0) + requested);
    }

    if (item.category === 'MOTORBIKE' || item.category === 'CAR') {
      const reqStartMs = toMs(item.startDate, '09:00:00');
      const reqEndMs = toMs(item.endDate, '18:00:00');
      const turnaroundMin = item.turnaroundMinutes ?? defaultTurnaroundMin;
      const reqEndWithBufferMs = reqEndMs + turnaroundMin * 60000;
      const mode: VehicleRequestMode =
        item.vehicleRequestMode ?? (item.vehicleId ? 'SPECIFIC_VEHICLE' : 'VEHICLE_CATEGORY');

      if (mode === 'SPECIFIC_VEHICLE' && item.vehicleId) {
        if (item.quantity > 1) {
          return {
            ok: false,
            code: 'VEHICLE_QUANTITY_INVALID',
            message: `Không thể đặt số lượng ${item.quantity} cho cùng một xe vật lý (${item.vehicleId}). Vui lòng chọn chế độ thuê theo hạng xe.`,
          };
        }

        const vehicle = mkt.vehicles.find((v) => v.id === item.vehicleId);
        if (!vehicle || vehicle.status === 'MAINTENANCE' || !vehicle.active) {
          return {
            ok: false,
            code: 'VEHICLE_CONFLICT',
            message: `Xe ${vehicle?.plateNumber ?? item.vehicleId} đang bảo trì hoặc không khả dụng.`,
          };
        }

        // Check existing persisted bookings (+ turnaround buffer)
        const existingConflict = mkt.vehicleRentals.some((r) => {
          if (r.vehicleId !== vehicle.id || r.status === 'CANCELLED' || r.status === 'RETURNED') return false;
          const rStart = toMs(r.pickupAt, '09:00:00');
          const rEnd = toMs(r.returnAt, '18:00:00') + turnaroundMin * 60000;
          return msIntervalsOverlap(reqStartMs, reqEndWithBufferMs, rStart, rEnd);
        });
        if (existingConflict) {
          return {
            ok: false,
            code: 'VEHICLE_CONFLICT',
            message: `Xe ${vehicle.plateNumber} đã có lịch đặt trùng (kể cả thời gian bảo dưỡng/giao nhận).`,
          };
        }

        // Check provisional ledger from earlier items in the SAME cart
        const cartConflict = provisionalVehicleLedger.some((alloc) => {
          if (alloc.vehicleId !== vehicle.id) return false;
          const aStart = toMs(alloc.pickupAt, '09:00:00');
          const aEnd = toMs(alloc.returnAt, '18:00:00') + alloc.turnaroundMinutes * 60000;
          return msIntervalsOverlap(reqStartMs, reqEndWithBufferMs, aStart, aEnd);
        });
        if (cartConflict) {
          return {
            ok: false,
            code: 'VEHICLE_CONFLICT',
            message: `Giỏ hàng có hai mục cùng chọn xe ${vehicle.plateNumber} trong khung giờ chồng lấn.`,
          };
        }

        provisionalVehicleLedger.push({
          vehicleId: vehicle.id,
          plateNumber: vehicle.plateNumber,
          pickupAt: item.startDate.includes('T') ? item.startDate : `${item.startDate}T09:00:00`,
          returnAt: item.endDate.includes('T') ? item.endDate : `${item.endDate}T18:00:00`,
          cartItemId: item.id,
          turnaroundMinutes: turnaroundMin,
        });
      } else {
        // VEHICLE_CATEGORY or FLEET_ALLOCATION: allocate `item.quantity` DISTINCT available vehicles
        const needed = Math.max(1, Math.floor(item.quantity));
        const candidates = mkt.vehicles.filter(
          (v) =>
            v.active &&
            v.status === 'AVAILABLE' &&
            v.category === item.category &&
            (!item.partnerId || v.partnerId === item.partnerId),
        );
        const picked: VehicleAllocationRecord[] = [];
        for (const v of candidates) {
          if (picked.length >= needed) break;
          const existingConflict = mkt.vehicleRentals.some((r) => {
            if (r.vehicleId !== v.id || r.status === 'CANCELLED' || r.status === 'RETURNED') return false;
            return msIntervalsOverlap(
              reqStartMs,
              reqEndWithBufferMs,
              toMs(r.pickupAt, '09:00:00'),
              toMs(r.returnAt, '18:00:00') + turnaroundMin * 60000,
            );
          });
          if (existingConflict) continue;

          const cartConflict = provisionalVehicleLedger.some((alloc) => {
            if (alloc.vehicleId !== v.id) return false;
            return msIntervalsOverlap(
              reqStartMs,
              reqEndWithBufferMs,
              toMs(alloc.pickupAt, '09:00:00'),
              toMs(alloc.returnAt, '18:00:00') + alloc.turnaroundMinutes * 60000,
            );
          });
          if (cartConflict) continue;

          const rec: VehicleAllocationRecord = {
            vehicleId: v.id,
            plateNumber: v.plateNumber,
            pickupAt: item.startDate.includes('T') ? item.startDate : `${item.startDate}T09:00:00`,
            returnAt: item.endDate.includes('T') ? item.endDate : `${item.endDate}T18:00:00`,
            cartItemId: item.id,
            turnaroundMinutes: turnaroundMin,
          };
          picked.push(rec);
          provisionalVehicleLedger.push(rec);
        }

        if (picked.length < needed) {
          return {
            ok: false,
            code: 'VEHICLE_CONFLICT',
            message: `Không đủ xe khả dụng: yêu cầu ${needed} xe ${item.category}, chỉ còn ${picked.length} xe trống không trùng lịch.`,
          };
        }
      }
    }
  }

  for (const [depId, totalSeats] of seatsByDeparture.entries()) {
    const tour = mkt.tours.find((t) => t.departures.some((d) => d.id === depId));
    const dep = tour?.departures.find((d) => d.id === depId);
    if (!dep) {
      return { ok: false, code: 'CAPACITY_EXCEEDED', message: `Không tìm thấy lịch khởi hành ${depId}.` };
    }
    const check = checkTourSeatAvailability(dep, totalSeats);
    if (!check.available) {
      return {
        ok: false,
        code: 'CAPACITY_EXCEEDED',
        message: `Chuyến khởi hành ${dep.departureDate} chỉ còn ${check.remainingSeats} chỗ (giỏ hàng đang yêu cầu ${totalSeats} chỗ).`,
      };
    }
  }

  return { ok: true, vehicleAllocations: provisionalVehicleLedger };
}

/**
 * Separates cart items into independent FulfillmentGroups preserving venue, serviceUnitId,
 * explicit vehicle allocations, selected product options, and financial snapshots.
 */
export function buildFulfillmentGroups(params: {
  orderId: string;
  subOrderId: string;
  partnerId: string;
  partnerName: string;
  items: CartItem[];
  totalDiscountVnd: number;
  platformRatePercent: number;
  reservationIdsByItemId?: Record<string, string>;
  vehicleAllocations?: VehicleAllocationRecord[];
  nowIso?: string;
}): FulfillmentGroup[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const allocatedDiscounts = allocateVoucherDiscount(
    params.items.map((i) => i.subtotalVnd),
    params.totalDiscountVnd,
  );

  return params.items.map((item, idx) => {
    const groupId = `fg-${params.subOrderId}-${idx + 1}`;
    const inventorySource: FulfillmentGroup['inventorySource'] =
      item.category === 'STAY' ? 'PMS'
      : item.category === 'TOUR' ? 'TOUR'
      : item.category === 'MOTORBIKE' || item.category === 'CAR' ? 'VEHICLE'
      : item.category === 'TRANSFER' ? 'TRANSFER'
      : item.category === 'TICKET' ? 'TICKET'
      : item.category === 'PACKAGE' ? 'PACKAGE'
      : 'LOCAL_SERVICE';

    const linkedResId = params.reservationIdsByItemId?.[item.id];
    const isInstantStay = item.category === 'STAY' && Boolean(linkedResId);
    const groupVehicleAllocs = (params.vehicleAllocations ?? []).filter((va) => va.cartItemId === item.id);

    const financialAllocation = calculateMultiPartyAllocation({
      fulfillmentGroupId: groupId,
      grossSubtotalVnd: item.subtotalVnd,
      voucherDiscountVnd: allocatedDiscounts[idx] ?? 0,
      refundableDepositVnd: item.depositVnd,
      platformRatePercent: params.platformRatePercent,
    });

    return {
      id: groupId,
      groupNumber: `FG-${String(idx + 1).padStart(2, '0')}`,
      orderId: params.orderId,
      subOrderId: params.subOrderId,
      partnerId: params.partnerId,
      partnerName: params.partnerName,
      venueId: item.venueId,
      serviceUnitId: item.serviceUnitId,
      category: item.category,
      inventorySource,
      serviceDateStart: item.startDate,
      serviceDateEnd: item.endDate,
      confirmationMethod: isInstantStay ? 'INSTANT' : item.category === 'TRANSFER' ? 'DRIVER_ACCEPT' : 'SUPPLIER_ACCEPT',
      bookingStatus: isInstantStay ? 'CONFIRMED' : 'PENDING',
      fulfillmentStatus: isInstantStay ? 'CONFIRMED' : 'WAITING_PARTNER',
      itemIds: [item.id],
      allocations: [
        {
          id: `alloc-${groupId}`,
          category: item.category,
          sourceEntityId: linkedResId ?? item.departureId ?? item.vehicleId ?? item.resourceId ?? item.listingId,
          quantity: item.category === 'TOUR' ? item.adults + item.children : item.quantity,
          startDate: item.startDate,
          endDate: item.endDate,
          status: isInstantStay ? 'ALLOCATED' : 'HELD',
          createdAt: nowIso,
        },
      ],
      vehicleAllocations: groupVehicleAllocs.length > 0 ? groupVehicleAllocs : undefined,
      selectedOptions: item.selectedOptions,
      reservationRefs: linkedResId
        ? [{ id: `ref-${groupId}`, system: 'PMS_ROOM', externalRefId: linkedResId, createdAt: nowIso }]
        : [],
      priceSnapshotVnd: item.subtotalVnd,
      discountSnapshotVnd: allocatedDiscounts[idx] ?? 0,
      depositSnapshotVnd: item.depositVnd,
      cancellationPolicy: 'Theo chính sách từng hạng mục dịch vụ.',
      refundAmountVnd: 0,
      financialAllocation,
      version: 1,
      updatedAt: nowIso,
    };
  });
}

/**
 * PHASE A CRITICAL FIX (v1.3.0):
 * Creates an independent DistributionRequest for EACH FulfillmentGroup (never from primaryItem = items[0]).
 */
export function createDistributionsForFulfillmentGroups(params: {
  orderId: string;
  subOrderId: string;
  customerId: string;
  customerName: string;
  items: CartItem[];
  groups: FulfillmentGroup[];
  mkt: MarketplaceDatabase;
  nowIso?: string;
}): DistributionRequest[] {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const requests: DistributionRequest[] = [];

  for (let i = 0; i < params.groups.length; i++) {
    const fg = params.groups[i];
    const item = params.items.find((ci) => fg.itemIds.includes(ci.id));
    if (!item) continue;
    const partner = params.mkt.partners.find((p) => p.id === fg.partnerId);

    const dist = createDistributionRequest({
      id: `dist-${fg.id}`,
      requestNumber: `DR-${String(Date.now()).slice(-5)}${i + 1}`,
      orderId: params.orderId,
      subOrderId: params.subOrderId,
      customerId: params.customerId,
      customerName: params.customerName,
      category: item.category,
      destinationId: partner?.destinationId ?? params.mkt.destinations[0]?.id ?? 'dest-1',
      title: item.title,
      startDate: item.startDate.slice(0, 10),
      endDate: item.endDate.slice(0, 10),
      quantity: item.category === 'TOUR' ? item.adults + item.children : item.quantity,
      budgetVnd: item.subtotalVnd,
      requestedMode: item.distributionMode,
      preferredPartnerId: fg.partnerId,
      autoAssignConsent: Boolean(item.autoAssignConsent),
      partners: params.mkt.partners,
      nowIso,
    });
    fg.distributionRequestId = dist.id;
    fg.responseDeadlineAt = dist.currentDeadlineAt;
    requests.push(dist);
  }

  return requests;
}

export function deriveParentOrderStatus(subOrders: PartnerSubOrder[]): CustomerOrder['status'] {
  const allStatuses = subOrders.flatMap((s) =>
    s.fulfillmentGroups && s.fulfillmentGroups.length > 0
      ? s.fulfillmentGroups.map((fg) => fg.fulfillmentStatus)
      : [s.fulfillmentStatus],
  );
  if (allStatuses.length === 0) return 'PENDING';
  if (allStatuses.every((st) => st === 'COMPLETED')) return 'COMPLETED';
  if (allStatuses.every((st) => st === 'CANCELLED')) return 'CANCELLED';
  if (allStatuses.every((st) => st === 'CONFIRMED' || st === 'COMPLETED' || st === 'ACCEPTED')) return 'CONFIRMED';
  if (allStatuses.some((st) => st === 'CONFIRMED' || st === 'ACCEPTED' || st === 'COMPLETED')) {
    return 'PARTIALLY_CONFIRMED';
  }
  return 'PENDING';
}

function deriveSubOrderStatusFromGroups(groups: FulfillmentGroup[]): PartnerSubOrder['fulfillmentStatus'] {
  if (groups.every((g) => g.fulfillmentStatus === 'COMPLETED')) return 'COMPLETED';
  if (groups.every((g) => g.fulfillmentStatus === 'CANCELLED')) return 'CANCELLED';
  if (groups.every((g) => g.fulfillmentStatus === 'REJECTED')) return 'REJECTED';
  if (groups.every((g) => g.fulfillmentStatus === 'CONFIRMED' || g.fulfillmentStatus === 'COMPLETED')) return 'CONFIRMED';
  if (groups.some((g) => g.fulfillmentStatus === 'CONFIRMED' || g.fulfillmentStatus === 'ACCEPTED' || g.fulfillmentStatus === 'COMPLETED')) {
    return 'ACCEPTED';
  }
  return 'WAITING_PARTNER';
}

/**
 * PHASE A CRITICAL FIX (v1.3.0):
 * Independent FulfillmentGroup transition engine!
 * Confirming a hotel stay NEVER auto-confirms a tour or motorbike.
 * Completing a coffee order NEVER auto-completes a spa appointment.
 */
function mutateSingleFulfillmentGroup(params: {
  actor: ActorContext;
  orderId: string;
  subOrderId: string;
  fulfillmentGroupId: string;
  partnerId: string;
  serviceUnitId?: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  orders: CustomerOrder[];
  distributions: DistributionRequest[];
  action: 'ACCEPT' | 'REJECT' | 'ASSIGN' | 'COMPLETE' | 'CANCEL' | 'REFUND';
  newPartnerId?: string;
  refundAmountVnd?: number;
  nowMs?: number;
}): AtomicAcceptResult | StructuredTransactionError {
  const {
    actor,
    orderId,
    subOrderId,
    fulfillmentGroupId,
    partnerId,
    serviceUnitId,
    expectedVersion,
    idempotencyKey,
    orders,
    distributions,
    action,
    newPartnerId,
    refundAmountVnd,
    nowMs = Date.now(),
  } = params;
  const nowIso = new Date(nowMs).toISOString();

  if (action === 'ASSIGN' ? !isPlatformAdminActor(actor) : !isAuthorizedForPartner(actor, partnerId)) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Bạn không có quyền thao tác nhóm dịch vụ này.' };
  }

  const order = orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, code: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng.' };

  const sub = order.subOrders.find((s) => s.id === subOrderId);
  if (!sub) return { ok: false, code: 'SUBORDER_NOT_FOUND', message: 'Không tìm thấy đơn con.' };

  const fg = sub.fulfillmentGroups?.find((g) => g.id === fulfillmentGroupId);
  if (!fg) return { ok: false, code: 'GROUP_NOT_FOUND', message: 'Không tìm thấy nhóm thực hiện (FulfillmentGroup).' };

  if (fg.partnerId !== partnerId && !isPlatformAdminActor(actor)) {
    return { ok: false, code: 'WRONG_PARTNER', message: 'Nhóm dịch vụ này thuộc về đối tác khác.' };
  }
  if (serviceUnitId && fg.serviceUnitId && fg.serviceUnitId !== serviceUnitId && !isPlatformAdminActor(actor)) {
    return { ok: false, code: 'WRONG_PARTNER', message: 'Nhóm dịch vụ không thuộc bộ phận dịch vụ hiện tại.' };
  }

  // Idempotency guard
  if (idempotencyKey && fg.idempotencyKey === idempotencyKey) {
    return {
      ok: true,
      idempotent: true,
      updatedOrders: orders,
      updatedDistributions: distributions,
      message: 'Thao tác đã được thực hiện trước đó (idempotent).',
    };
  }

  if (typeof expectedVersion === 'number' && fg.version !== expectedVersion) {
    return { ok: false, code: 'VERSION_CONFLICT', message: 'Phiên bản nhóm dịch vụ đã thay đổi.' };
  }

  if (action === 'ACCEPT') {
    if (fg.fulfillmentStatus === 'CANCELLED' || fg.fulfillmentStatus === 'REJECTED' || fg.fulfillmentStatus === 'COMPLETED') {
      return { ok: false, code: 'INVALID_STATUS', message: `Không thể nhận nhóm ở trạng thái ${fg.fulfillmentStatus}.` };
    }
    if (fg.responseDeadlineAt && new Date(fg.responseDeadlineAt).getTime() < nowMs) {
      return { ok: false, code: 'ASSIGNMENT_EXPIRED', message: 'Đã quá hạn phản hồi cho nhóm dịch vụ này.' };
    }
  }
  if (action === 'COMPLETE' && (fg.fulfillmentStatus === 'CANCELLED' || fg.fulfillmentStatus === 'REJECTED')) {
    return { ok: false, code: 'INVALID_STATUS', message: `Không thể hoàn tất nhóm ở trạng thái ${fg.fulfillmentStatus}.` };
  }
  if (action === 'ASSIGN' && !newPartnerId) {
    return { ok: false, code: 'WRONG_PARTNER', message: 'Thiếu đối tác đích khi điều phối.' };
  }

  const updatedOrders = orders.map((o) => {
    if (o.id !== orderId) return o;
    const subOrders = o.subOrders.map((s) => {
      if (s.id !== subOrderId || !s.fulfillmentGroups) return s;
      const nextGroups = s.fulfillmentGroups.map((g) => {
        if (g.id !== fulfillmentGroupId) return g;
        if (action === 'ACCEPT') {
          return { ...g, bookingStatus: 'CONFIRMED' as const, fulfillmentStatus: 'CONFIRMED' as const, acceptedAt: nowIso, acceptedBy: actor.userName, idempotencyKey, version: g.version + 1, updatedAt: nowIso };
        }
        if (action === 'REJECT') {
          return { ...g, bookingStatus: 'CANCELLED' as const, fulfillmentStatus: 'REJECTED' as const, idempotencyKey, version: g.version + 1, updatedAt: nowIso };
        }
        if (action === 'ASSIGN') {
          return { ...g, partnerId: newPartnerId!, fulfillmentStatus: 'WAITING_PARTNER' as const, idempotencyKey, version: g.version + 1, updatedAt: nowIso };
        }
        if (action === 'COMPLETE') {
          return { ...g, bookingStatus: 'COMPLETED' as const, fulfillmentStatus: 'COMPLETED' as const, idempotencyKey, version: g.version + 1, updatedAt: nowIso };
        }
        if (action === 'CANCEL') {
          return {
            ...g,
            bookingStatus: 'CANCELLED' as const,
            fulfillmentStatus: 'CANCELLED' as const,
            financialAllocation: g.financialAllocation
              ? recalculateAllocationOnRefund(g.financialAllocation, g.financialAllocation.commissionableBaseVnd)
              : undefined,
            idempotencyKey,
            version: g.version + 1,
            updatedAt: nowIso,
          };
        }
        // REFUND
        const amt = refundAmountVnd ?? g.financialAllocation?.commissionableBaseVnd ?? 0;
        return {
          ...g,
          refundAmountVnd: amt,
          financialAllocation: g.financialAllocation
            ? recalculateAllocationOnRefund(g.financialAllocation, amt)
            : undefined,
          idempotencyKey,
          version: g.version + 1,
          updatedAt: nowIso,
        };
      });
      return {
        ...s,
        fulfillmentGroups: nextGroups,
        fulfillmentStatus: deriveSubOrderStatusFromGroups(nextGroups),
        version: (s.version ?? 1) + 1,
        updatedAt: nowIso,
      };
    });
    return {
      ...o,
      status: deriveParentOrderStatus(subOrders),
      subOrders,
      updatedAt: nowIso,
    };
  });

  const updatedDistributions = distributions.map((d) => {
    if (d.id !== fg.distributionRequestId) return d;
    if (action === 'ACCEPT') return { ...d, status: 'ACCEPTED' as const, updatedAt: nowIso };
    if (action === 'REJECT') return { ...d, status: 'REJECTED' as const, updatedAt: nowIso };
    if (action === 'CANCEL') return { ...d, status: 'CANCELLED' as const, updatedAt: nowIso };
    if (action === 'ASSIGN') return { ...d, status: 'REASSIGNED' as const, assignedPartnerId: newPartnerId, updatedAt: nowIso };
    return d;
  });

  return {
    ok: true,
    updatedOrders,
    updatedDistributions,
    message: `Đã thực hiện ${action} thành công cho nhóm ${fg.groupNumber}.`,
  };
}

export const acceptFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'ACCEPT' });
export const rejectFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'REJECT' });
export const assignFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'ASSIGN' });
export const completeFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'COMPLETE' });
export const cancelFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'CANCEL' });
export const refundFulfillmentGroup = (p: Omit<Parameters<typeof mutateSingleFulfillmentGroup>[0], 'action'>) =>
  mutateSingleFulfillmentGroup({ ...p, action: 'REFUND' });

/**
 * Backward-compatible atomic acceptance for subOrder-level calls (v1.2.0 callers & tests).
 * Only transitions waiting groups explicitly owned by the target partner.
 */
export function atomicAcceptPartnerSubOrder(params: {
  actor: ActorContext;
  partnerId: string;
  subOrderId: string;
  orders: CustomerOrder[];
  distributions: DistributionRequest[];
  expectedVersion?: number;
  nowMs?: number;
}): AtomicAcceptResult | StructuredTransactionError {
  const { actor, partnerId, subOrderId, orders, distributions, expectedVersion, nowMs = Date.now() } = params;
  const nowIso = new Date(nowMs).toISOString();

  if (!isAuthorizedForPartner(actor, partnerId)) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Bạn không có quyền thao tác cho đối tác này.' };
  }

  const order = orders.find((o) => o.subOrders.some((s) => s.id === subOrderId));
  if (!order) {
    return { ok: false, code: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng tương ứng.' };
  }

  const sub = order.subOrders.find((s) => s.id === subOrderId)!;
  const dist = distributions.find((d) => d.subOrderId === subOrderId);

  const assignedToPartner = dist?.assignedPartnerId ?? sub.partnerId;
  if (assignedToPartner !== partnerId) {
    return { ok: false, code: 'WRONG_PARTNER', message: 'Đơn hàng đang được phân bổ cho một đối tác khác.' };
  }

  if ((sub.fulfillmentStatus === 'CONFIRMED' || sub.fulfillmentStatus === 'ACCEPTED') && dist?.status === 'ACCEPTED') {
    return {
      ok: true,
      idempotent: true,
      updatedOrders: orders,
      updatedDistributions: distributions,
      message: 'Đơn hàng đã được xác nhận trước đó (idempotent).',
    };
  }

  if (typeof expectedVersion === 'number' && (sub.version ?? 1) !== expectedVersion) {
    return { ok: false, code: 'VERSION_CONFLICT', message: 'Phiên bản đơn hàng đã thay đổi. Vui lòng tải lại.' };
  }

  if (sub.fulfillmentStatus === 'CANCELLED' || sub.fulfillmentStatus === 'REJECTED' || sub.fulfillmentStatus === 'COMPLETED') {
    return { ok: false, code: 'INVALID_STATUS', message: `Không thể xác nhận đơn ở trạng thái ${sub.fulfillmentStatus}.` };
  }

  const deadlineIso = dist?.currentDeadlineAt ?? sub.responseDeadlineAt;
  if (deadlineIso && new Date(deadlineIso).getTime() < nowMs) {
    return { ok: false, code: 'ASSIGNMENT_EXPIRED', message: 'Yêu cầu đã hết hạn phản hồi và không thể nhận đơn.' };
  }

  const updatedDistributions = distributions.map((d) =>
    d.subOrderId === subOrderId
      ? {
          ...d,
          status: 'ACCEPTED' as const,
          assignedPartnerId: partnerId,
          attempts: d.attempts.map((a) =>
            a.partnerId === partnerId && a.status === 'WAITING_PARTNER'
              ? { ...a, status: 'ACCEPTED' as const, respondedAt: nowIso }
              : a,
          ),
          auditTrail: [
            ...d.auditTrail,
            { id: `au-acc-${nowMs}`, timestamp: nowIso, actor: actor.userName, message: 'Đối tác xác nhận nhận đơn hợp lệ (atomic commit).' },
          ],
          updatedAt: nowIso,
        }
      : d,
  );

  const updatedOrders = orders.map((o) => {
    if (o.id !== order.id) return o;
    const subOrders = o.subOrders.map((s) => {
      if (s.id !== subOrderId) return s;
      // Preserve independent groups: only accept if single-group suborder; multi-group must use acceptFulfillmentGroup
      const nextGroups = s.fulfillmentGroups?.length === 1
        ? s.fulfillmentGroups.map((fg) =>
            fg.fulfillmentStatus === 'WAITING_PARTNER'
              ? { ...fg, bookingStatus: 'CONFIRMED' as const, fulfillmentStatus: 'CONFIRMED' as const, acceptedAt: nowIso, acceptedBy: actor.userName, version: fg.version + 1, updatedAt: nowIso }
              : fg,
          )
        : s.fulfillmentGroups;
      return {
        ...s,
        fulfillmentStatus: s.fulfillmentGroups && s.fulfillmentGroups.length > 1
          ? deriveSubOrderStatusFromGroups(s.fulfillmentGroups)
          : ('CONFIRMED' as const),
        fulfillmentGroups: nextGroups,
        version: (s.version ?? 1) + 1,
        updatedAt: nowIso,
      };
    });
    return {
      ...o,
      status: deriveParentOrderStatus(subOrders),
      subOrders,
      updatedAt: nowIso,
    };
  });

  return {
    ok: true,
    updatedOrders,
    updatedDistributions,
    message: 'Đã xác nhận nhận đơn thành công (giao dịch nguyên tử).',
  };
}
