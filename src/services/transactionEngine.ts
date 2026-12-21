import type { DemoDatabase } from '../types/domain';
import type {
  CartItem,
  CustomerOrder,
  DistributionRequest,
  MarketplaceDatabase,
  PartnerSubOrder,
} from '../types/marketplace';
import type { ActorContext, FulfillmentGroup } from '../types/v12';
import { isAuthorizedForPartner } from './authorizationService';
import { allocateVoucherDiscount, calculateMultiPartyAllocation } from './financialAllocationService';
import { checkTourSeatAvailability, getAvailableVehicles } from './marketplaceInventoryService';

export interface StructuredTransactionError {
  ok: false;
  code:
    | 'UNAUTHORIZED'
    | 'WRONG_PARTNER'
    | 'ORDER_NOT_FOUND'
    | 'SUBORDER_NOT_FOUND'
    | 'ASSIGNMENT_NOT_FOUND'
    | 'INVALID_STATUS'
    | 'ASSIGNMENT_EXPIRED'
    | 'VERSION_CONFLICT'
    | 'CAPACITY_EXCEEDED'
    | 'VEHICLE_CONFLICT'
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

/**
 * Validates ALL cart items atomically before checkout mutates any inventory.
 * Aggregates tour seat requests across multiple cart items sharing the same departure!
 * Rejects overflow instead of truncating with Math.min.
 */
export function validateCartInventoryAtomic(
  cartItems: CartItem[],
  mkt: MarketplaceDatabase,
): { ok: true } | StructuredTransactionError {
  const seatsByDeparture = new Map<string, number>();

  for (const item of cartItems) {
    if (item.category === 'TOUR' && item.departureId) {
      const requested = item.adults + item.children;
      seatsByDeparture.set(item.departureId, (seatsByDeparture.get(item.departureId) ?? 0) + requested);
    }

    if ((item.category === 'MOTORBIKE' || item.category === 'CAR') && item.vehicleId) {
      const vehicle = mkt.vehicles.find((v) => v.id === item.vehicleId);
      if (!vehicle || vehicle.status === 'MAINTENANCE' || !vehicle.active) {
        return {
          ok: false,
          code: 'VEHICLE_CONFLICT',
          message: `Xe ${vehicle?.plateNumber ?? item.vehicleId} đang bảo trì hoặc không khả dụng.`,
        };
      }
      const available = getAvailableVehicles(
        [vehicle],
        mkt.vehicleRentals,
        vehicle.partnerId,
        vehicle.category,
        item.startDate.includes('T') ? item.startDate : `${item.startDate}T09:00:00`,
        item.endDate.includes('T') ? item.endDate : `${item.endDate}T09:00:00`,
      );
      if (available.length === 0) {
        return {
          ok: false,
          code: 'VEHICLE_CONFLICT',
          message: `Xe ${vehicle.plateNumber} đã có lịch đặt trùng trong khung giờ đã chọn.`,
        };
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

  return { ok: true };
}

/**
 * Separates cart items into independent FulfillmentGroups by:
 *   partner + category + inventory source + date range.
 * Prevents a confirmed hotel stay from auto-confirming an unrelated tour or motorbike!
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
          sourceEntityId: linkedResId ?? item.departureId ?? item.vehicleId ?? item.listingId,
          quantity: item.category === 'TOUR' ? item.adults + item.children : item.quantity,
          startDate: item.startDate,
          endDate: item.endDate,
          status: isInstantStay ? 'ALLOCATED' : 'HELD',
          createdAt: nowIso,
        },
      ],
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

/**
 * Atomic, strictly validated partner acceptance workflow.
 * Returns a structured error WITHOUT mutating orders, distributions, or inventory if ANY check fails.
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

  // Partner ownership verification
  const assignedToPartner = dist?.assignedPartnerId ?? sub.partnerId;
  if (assignedToPartner !== partnerId) {
    return { ok: false, code: 'WRONG_PARTNER', message: 'Đơn hàng đang được phân bổ cho một đối tác khác.' };
  }

  // Idempotent duplicate acceptance guard
  if ((sub.fulfillmentStatus === 'CONFIRMED' || sub.fulfillmentStatus === 'ACCEPTED') && dist?.status === 'ACCEPTED') {
    return {
      ok: true,
      idempotent: true,
      updatedOrders: orders,
      updatedDistributions: distributions,
      message: 'Đơn hàng đã được xác nhận trước đó (idempotent).',
    };
  }

  // Version conflict guard
  if (typeof expectedVersion === 'number' && (sub.version ?? 1) !== expectedVersion) {
    return { ok: false, code: 'VERSION_CONFLICT', message: 'Phiên bản đơn hàng đã thay đổi. Vui lòng tải lại.' };
  }

  // Status validation
  if (sub.fulfillmentStatus === 'CANCELLED' || sub.fulfillmentStatus === 'REJECTED' || sub.fulfillmentStatus === 'COMPLETED') {
    return { ok: false, code: 'INVALID_STATUS', message: `Không thể xác nhận đơn ở trạng thái ${sub.fulfillmentStatus}.` };
  }

  // Deadline validation
  const deadlineIso = dist?.currentDeadlineAt ?? sub.responseDeadlineAt;
  if (deadlineIso && new Date(deadlineIso).getTime() < nowMs) {
    return { ok: false, code: 'ASSIGNMENT_EXPIRED', message: 'Yêu cầu đã hết hạn phản hồi và không thể nhận đơn.' };
  }

  // Atomic commit (all checks passed!)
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
            {
              id: `au-acc-${nowMs}`,
              timestamp: nowIso,
              actor: actor.userName,
              message: `Đối tác xác nhận nhận đơn hợp lệ (atomic commit).`,
            },
          ],
          updatedAt: nowIso,
        }
      : d,
  );

  const updatedOrders = orders.map((o) => {
    if (o.id !== order.id) return o;
    const subOrders = o.subOrders.map((s) => {
      if (s.id !== subOrderId) return s;
      const nextGroups = s.fulfillmentGroups?.map((fg) =>
        fg.fulfillmentStatus === 'WAITING_PARTNER'
          ? {
              ...fg,
              bookingStatus: 'CONFIRMED' as const,
              fulfillmentStatus: 'CONFIRMED' as const,
              acceptedAt: nowIso,
              acceptedBy: actor.userName,
              version: fg.version + 1,
              updatedAt: nowIso,
            }
          : fg,
      );
      return {
        ...s,
        fulfillmentStatus: 'CONFIRMED' as const,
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
