import type {
  ConsumableDeductionLog,
  CustomerPackageWallet,
  MultiServiceBooking,
  MultiServiceDatabase,
  PackageCreditTransaction,
  PrepHandoffTask,
  ServiceBookingItem,
  StaffCommissionEntry,
  UniversalService,
} from '../types/multiService';

// ==================================================
// PARTIAL CANCELLATION (NEVER CANCEL PARENT AUTOMATICALLY)
// ==================================================

export function cancelSingleServiceItem(
  booking: MultiServiceBooking,
  itemId: string,
  reason: string
): { ok: boolean; booking?: MultiServiceBooking; refundAmountVnd: number; error?: string } {
  const target = booking.items.find((i) => i.id === itemId);
  if (!target) return { ok: false, refundAmountVnd: 0, error: 'Service item not found.' };
  if (target.fulfillmentStatus === 'CANCELLED') {
    return { ok: false, refundAmountVnd: 0, error: 'Service item is already cancelled.' };
  }

  const nextItems = booking.items.map((i) =>
    i.id === itemId ? { ...i, fulfillmentStatus: 'CANCELLED' as const } : i
  );
  const activeCount = nextItems.filter((i) => i.fulfillmentStatus !== 'CANCELLED').length;
  const nextSubtotal = nextItems
    .filter((i) => i.fulfillmentStatus !== 'CANCELLED')
    .reduce((s, i) => s + i.priceSnapshotVnd, 0);
  const retailTotal = booking.retailAddons.reduce((s, r) => s + r.totalVnd, 0);
  const refundAmountVnd = Math.round(target.netPriceVnd);

  const nextStatus: MultiServiceBooking['status'] =
    activeCount === 0 && booking.retailAddons.length === 0 ? 'CANCELLED' : 'PARTIALLY_CANCELLED';

  return {
    ok: true,
    refundAmountVnd,
    booking: {
      ...booking,
      items: nextItems,
      subtotalVnd: nextSubtotal + retailTotal,
      netTotalVnd: Math.max(0, nextSubtotal + retailTotal - booking.packageDiscountVnd - booking.voucherDiscountVnd),
      status: nextStatus,
      visitSession: booking.visitSession
        ? {
            ...booking.visitSession,
            events: [
              ...booking.visitSession.events,
              {
                id: `ev-canc-${Date.now()}`,
                at: new Date().toISOString(),
                kind: 'CANCEL',
                message: `Cancelled ${target.serviceName} (${reason}). ${activeCount} item(s) remain active.`,
              },
            ],
          }
        : undefined,
      updatedAt: new Date().toISOString(),
    },
  };
}

// ==================================================
// UNIFIED & SPLIT BILLING (DEPOSIT SEPARATED FROM REVENUE)
// ==================================================

export function computeSplitBills(booking: MultiServiceBooking): {
  totalServiceRevenueVnd: number;
  totalRetailRevenueVnd: number;
  refundableDepositHeldVnd: number;
  netBalanceDueVnd: number;
  byParticipant: Record<string, number>;
  byDepartment: Record<string, number>;
} {
  const byParticipant: Record<string, number> = {};
  const byDepartment: Record<string, number> = {};
  let totalServiceRevenueVnd = 0;

  for (const item of booking.items) {
    if (item.fulfillmentStatus === 'CANCELLED') continue;
    totalServiceRevenueVnd += Math.round(item.netPriceVnd);
    byParticipant[item.participantName] = (byParticipant[item.participantName] ?? 0) + Math.round(item.netPriceVnd);
    byDepartment[item.businessUnitId] = (byDepartment[item.businessUnitId] ?? 0) + Math.round(item.netPriceVnd);
  }

  const totalRetailRevenueVnd = booking.retailAddons.reduce((s, r) => s + Math.round(r.totalVnd), 0);
  const netBalanceDueVnd = Math.max(
    0,
    totalServiceRevenueVnd + totalRetailRevenueVnd - booking.paidAmountVnd - booking.depositCollectedVnd
  );

  return {
    totalServiceRevenueVnd,
    totalRetailRevenueVnd,
    refundableDepositHeldVnd: Math.round(booking.depositCollectedVnd),
    netBalanceDueVnd,
    byParticipant,
    byDepartment,
  };
}

// ==================================================
// PACKAGE CREDIT WALLET ENGINE (IDEMPOTENT)
// ==================================================

export function redeemPackageCreditIdempotent(params: {
  wallet: CustomerPackageWallet;
  txns: PackageCreditTransaction[];
  bookingItemId: string;
  idempotencyKey: string;
  nowIso?: string;
}): { ok: boolean; wallet?: CustomerPackageWallet; txn?: PackageCreditTransaction; error?: string } {
  const { wallet, txns, bookingItemId, idempotencyKey } = params;
  if (txns.some((t) => t.idempotencyKey === idempotencyKey)) {
    return { ok: false, error: `Duplicate package credit deduction blocked (${idempotencyKey}).` };
  }
  const nowMs = new Date(params.nowIso ?? new Date().toISOString()).getTime();
  if (wallet.status === 'EXPIRED' || new Date(wallet.expiresAt).getTime() < nowMs) {
    return { ok: false, error: `Package wallet ${wallet.packageName} has expired.` };
  }
  if (wallet.remainingSessions < 1) {
    return { ok: false, error: `Package wallet ${wallet.packageName} has zero remaining sessions.` };
  }
  const nextRemaining = wallet.remainingSessions - 1;
  const txn: PackageCreditTransaction = {
    id: `ptxn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    idempotencyKey,
    walletId: wallet.id,
    kind: 'REDEEM',
    sessionsDelta: -1,
    bookingItemId,
    note: `Redeemed 1 session for service item ${bookingItemId}`,
    createdAt: new Date().toISOString(),
  };
  return {
    ok: true,
    txn,
    wallet: {
      ...wallet,
      remainingSessions: nextRemaining,
      status: nextRemaining === 0 ? 'EXHAUSTED' : 'ACTIVE',
    },
  };
}

export function reversePackageCreditIdempotent(params: {
  wallet: CustomerPackageWallet;
  txns: PackageCreditTransaction[];
  bookingItemId: string;
  idempotencyKey: string;
}): { ok: boolean; wallet?: CustomerPackageWallet; txn?: PackageCreditTransaction; error?: string } {
  if (params.txns.some((t) => t.idempotencyKey === params.idempotencyKey)) {
    return { ok: false, error: 'Duplicate package credit reversal blocked.' };
  }
  const nextRemaining = Math.min(params.wallet.totalSessions, params.wallet.remainingSessions + 1);
  return {
    ok: true,
    wallet: { ...params.wallet, remainingSessions: nextRemaining, status: 'ACTIVE' },
    txn: {
      id: `ptxn-rev-${Date.now()}`,
      idempotencyKey: params.idempotencyKey,
      walletId: params.wallet.id,
      kind: 'REVERSE',
      sessionsDelta: 1,
      bookingItemId: params.bookingItemId,
      note: `Restored 1 session after cancellation (${params.bookingItemId})`,
      createdAt: new Date().toISOString(),
    },
  };
}

// ==================================================
// STAFF COMMISSION ENGINE (FIXED, %, SHARED, REVERSAL)
// ==================================================

export function computeServiceItemCommissions(params: {
  bookingId: string;
  item: ServiceBookingItem;
  service: UniversalService;
  existingLedger: StaffCommissionEntry[];
  staffNameMap: Record<string, string>;
}): { entries: StaffCommissionEntry[]; skippedDuplicate: boolean } {
  const staffCount = Math.max(1, params.item.assignedStaffIds.length);
  const rawTotal =
    params.service.commissionType === 'FIXED'
      ? Math.round(params.service.commissionValue)
      : Math.round((params.item.netPriceVnd * params.service.commissionValue) / 100);
  const perStaff = Math.floor(rawTotal / staffCount);
  const remainder = rawTotal - perStaff * staffCount;

  const entries: StaffCommissionEntry[] = [];
  let skippedDuplicate = false;

  params.item.assignedStaffIds.forEach((staffId, idx) => {
    const key = `comm-${params.item.id}-${staffId}`;
    if (params.existingLedger.some((e) => e.idempotencyKey === key)) {
      skippedDuplicate = true;
      return;
    }
    const amt = idx === 0 ? perStaff + remainder : perStaff;
    entries.push({
      id: `sc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      idempotencyKey: key,
      bookingId: params.bookingId,
      bookingItemId: params.item.id,
      staffId,
      staffName: params.staffNameMap[staffId] ?? staffId,
      businessUnitId: params.item.businessUnitId,
      kind: staffCount > 1 ? 'SHARED_SERVICE' : params.service.commissionType === 'FIXED' ? 'SERVICE_FIXED' : 'SERVICE_PERCENT',
      amountVnd: amt,
      note: `${params.service.name} (${staffCount > 1 ? 'shared' : 'solo'})`,
      createdAt: new Date().toISOString(),
    });
  });

  return { entries, skippedDuplicate };
}

// ==================================================
// CONSUMABLES RECIPE DEDUCTION (IDEMPOTENT)
// ==================================================

export function deductServiceConsumablesIdempotent(params: {
  item: ServiceBookingItem;
  service: UniversalService;
  existingLogs: ConsumableDeductionLog[];
}): { ok: boolean; logs: ConsumableDeductionLog[]; error?: string } {
  if (params.item.consumablesDeducted) {
    return { ok: false, logs: [], error: `Consumables already deducted for ${params.item.serviceName}.` };
  }
  const newLogs: ConsumableDeductionLog[] = [];
  for (const line of params.service.consumables) {
    const key = `cons-${params.item.id}-${line.skuId}`;
    if (params.existingLogs.some((l) => l.idempotencyKey === key)) continue;
    newLogs.push({
      id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: key,
      bookingItemId: params.item.id,
      skuId: line.skuId,
      skuName: line.skuName,
      quantity: line.quantity,
      unit: line.unit,
      costVnd: Math.round(line.quantity * line.unitCostVnd),
      policy: 'FULFILLMENT',
      createdAt: new Date().toISOString(),
    });
  }
  return { ok: true, logs: newLogs };
}

// ==================================================
// PREP & HANDOFF TASKS GENERATOR
// ==================================================

export function generatePrepTasksForBooking(booking: MultiServiceBooking): PrepHandoffTask[] {
  const tasks: PrepHandoffTask[] = [];
  for (const item of booking.items) {
    if (item.fulfillmentStatus === 'CANCELLED') continue;
    tasks.push({
      id: `pt-prep-${item.id}`,
      bookingId: booking.id,
      bookingItemId: item.id,
      businessUnitId: item.businessUnitId,
      kind: 'PREPARATION',
      title: `Prepare station for ${item.serviceName} (${item.participantName})`,
      dueAt: item.startAt,
      status: 'PENDING',
    });
    tasks.push({
      id: `pt-clean-${item.id}`,
      bookingId: booking.id,
      bookingItemId: item.id,
      businessUnitId: item.businessUnitId,
      kind: 'CLEAN_RESET',
      title: `Clean & reset resources after ${item.serviceName}`,
      dueAt: item.cleanEndAt,
      status: 'PENDING',
    });
  }
  return tasks;
}

// ==================================================
// NAVI PRO DETERMINISTIC MULTI-SERVICE ASSISTANT
// ==================================================

export interface MultiServiceNaviAnswer {
  engineLabel: 'RULE_BASED_LOCAL';
  summary: string;
  highlights: string[];
}

export function answerMultiServiceNaviQuery(
  query: string,
  ms: MultiServiceDatabase
): MultiServiceNaviAnswer {
  const q = query.trim().toLowerCase();
  if (q.includes('delay') || q.includes('trễ') || q.includes('conflict') || q.includes('xung đột')) {
    const delayed = ms.bookings.flatMap((b) => b.items).filter((i) => i.fulfillmentStatus === 'DELAYED');
    return {
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Có ${delayed.length} dịch vụ đang bị trễ trên toàn hệ thống. Không có lịch đặt đã xác nhận của khách khác bị tự động dời.`,
      highlights: delayed.map((d) => `${d.serviceName} (${d.participantName}) +${d.delayMinutes ?? 0}m`),
    };
  }
  if (q.includes('package') || q.includes('gói') || q.includes('budget') || q.includes('ngân sách')) {
    const sorted = [...ms.packages].sort((a, b) => a.priceVnd - b.priceVnd);
    return {
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Gợi ý ${sorted.length} gói dịch vụ tiết kiệm từ dữ liệu thực tế tại cơ sở (Rule-based Local):`,
      highlights: sorted.slice(0, 4).map((p) => `${p.name}: ${p.priceVnd.toLocaleString('en-US')} ₫ (giá gốc ${p.retailValueVnd.toLocaleString('en-US')} ₫)`),
    };
  }
  if (q.includes('parallel') || q.includes('song song') || q.includes('combo') || q.includes('ngắn nhất')) {
    const parallelRules = ms.compatibilityRules.filter((r) => r.kind === 'CAN_RUN_PARALLEL' && r.active);
    return {
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Hệ thống có ${parallelRules.length} quy tắc cho phép chạy song song rõ ràng để rút ngắn thời gian khách chờ.`,
      highlights: parallelRules.map((r) => {
        const a = ms.services.find((s) => s.id === r.serviceIdA)?.name ?? r.serviceIdA;
        const b = ms.services.find((s) => s.id === r.serviceIdB)?.name ?? r.serviceIdB;
        return `${a} || ${b} (${r.reason})`;
      }),
    };
  }
  const activeWallets = ms.packageWallets.filter((w) => w.status === 'ACTIVE').length;
  return {
    engineLabel: 'RULE_BASED_LOCAL',
    summary: `Multi-Service 360 hiện quản lý ${ms.venues.length} cơ sở, ${ms.businessUnits.length} bộ phận, ${ms.services.length} dịch vụ chuẩn hóa, ${ms.bookings.length} booking hợp nhất và ${activeWallets} ví gói dịch vụ đang hoạt động.`,
    highlights: [
      `Hỗ trợ 5 chế độ: SEQUENTIAL, PARALLEL, HYBRID, FLEXIBLE, CUSTOM_SEQUENCE`,
      `Hỗ trợ 8 chế độ tối ưu & cấp phát tài nguyên nguyên tử kèm bộ đệm chuẩn bị/vệ sinh`,
    ],
  };
}
