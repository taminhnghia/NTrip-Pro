import { create } from 'zustand';
import { loadDemoDatabase, saveDemoDatabase } from '../repositories/demoDb';
import {
  cancelSingleServiceItem,
  computeServiceItemCommissions,
  deductServiceConsumablesIdempotent,
  generatePrepTasksForBooking,
  redeemPackageCreditIdempotent,
  reversePackageCreditIdempotent,
} from '../services/multiServiceOrchestrationService';
import { propagateServiceDelay } from '../services/smartSchedulingEngine';
import type {
  BillingSplitMode,
  ExecutionMode,
  MultiServiceBooking,
  MultiServiceDatabase,
  OptimizationMode,
  RetailOrderAddon,
  ServiceBookingItem,
  ServiceItemStatus,
} from '../types/multiService';

interface MultiServiceStoreState {
  ms: MultiServiceDatabase | null;
  loading: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;

  createBooking: (input: {
    venueId: string;
    ownerName: string;
    ownerPhone: string;
    executionMode: ExecutionMode;
    optimizationMode: OptimizationMode;
    items: ServiceBookingItem[];
    billingSplitMode: BillingSplitMode;
    depositCollectedVnd: number;
    retailAddons?: RetailOrderAddon[];
    hotelReservationId?: string;
    asHold?: boolean;
  }) => Promise<MultiServiceBooking>;

  updateItemStatus: (bookingId: string, itemId: string, nextStatus: ServiceItemStatus) => Promise<{ ok: boolean; error?: string }>;
  cancelItemOnly: (bookingId: string, itemId: string, reason: string) => Promise<{ ok: boolean; refundAmountVnd: number; error?: string }>;
  simulateDelay: (bookingId: string, itemId: string, delayMinutes: number) => Promise<{ ok: boolean; impactedCount: number }>;
  addRetailToBooking: (bookingId: string, productName: string, businessUnitId: string, quantity: number, unitPriceVnd: number) => Promise<void>;
  acknowledgePrepTask: (taskId: string, staffName: string) => Promise<void>;
  completePrepTask: (taskId: string) => Promise<void>;
  redeemWalletSession: (walletId: string, bookingItemId: string) => Promise<{ ok: boolean; error?: string }>;
  restoreWalletSession: (walletId: string, bookingItemId: string) => Promise<{ ok: boolean; error?: string }>;
  completeItemWithCommissionAndStock: (bookingId: string, itemId: string) => Promise<{ ok: boolean; error?: string }>;
  purchasePackageWallet: (packageId: string, customerName: string) => Promise<{ ok: boolean; error?: string }>;
}

export const useMultiServiceStore = create<MultiServiceStoreState>((set, get) => {
  const persist = async (next: MultiServiceDatabase) => {
    set({ ms: next });
    const root = await loadDemoDatabase();
    await saveDemoDatabase({ ...root, multiService: next });
  };

  return {
    ms: null,
    loading: false,
    hydrated: false,

    hydrate: async () => {
      if (get().hydrated || get().loading) return;
      set({ loading: true });
      const root = await loadDemoDatabase();
      set({ ms: root.multiService ?? null, loading: false, hydrated: true });
    },

    refresh: async () => {
      set({ loading: true });
      const root = await loadDemoDatabase();
      set({ ms: root.multiService ?? null, loading: false, hydrated: true });
    },

    createBooking: async (input) => {
      const ms = get().ms!;
      const now = new Date().toISOString();
      const id = `msb-${Date.now()}`;
      const bookingNumber = `MSB-2026-${String(ms.bookings.length + 1).padStart(3, '0')}`;
      const participantsMap = new Map<string, { id: string; name: string }>();
      const items = input.items.map((item, idx) => {
        participantsMap.set(item.participantId, { id: item.participantId, name: item.participantName });
        return { ...item, id: `sbi-${Date.now()}-${idx}`, parentBookingId: id };
      });
      const retailAddons = input.retailAddons ?? [];
      const servicesSubtotal = items.reduce((s, i) => s + i.netPriceVnd, 0);
      const retailSubtotal = retailAddons.reduce((s, r) => s + r.totalVnd, 0);
      const total = servicesSubtotal + retailSubtotal;
      const booking: MultiServiceBooking = {
        id,
        bookingNumber,
        venueId: input.venueId,
        ownerName: input.ownerName,
        ownerPhone: input.ownerPhone,
        hotelReservationId: input.hotelReservationId,
        executionMode: input.executionMode,
        optimizationMode: input.optimizationMode,
        participants: Array.from(participantsMap.values()),
        items,
        retailAddons,
        subtotalVnd: total,
        packageDiscountVnd: 0,
        voucherDiscountVnd: 0,
        netTotalVnd: total,
        depositRequiredVnd: Math.round(total * 0.2),
        depositCollectedVnd: Math.round(input.depositCollectedVnd),
        paidAmountVnd: 0,
        billingSplitMode: input.billingSplitMode,
        status: input.asHold ? 'HOLD' : 'CONFIRMED',
        holdExpiresAt: input.asHold ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : undefined,
        visitSession: {
          id: `vs-${id}`,
          bookingId: id,
          status: 'EXPECTED',
          events: [{ id: `ev-${Date.now()}`, at: now, kind: 'INFO', message: `Created unified booking ${bookingNumber} (${items.length} service item(s)).` }],
        },
        createdAt: now,
        updatedAt: now,
      };
      const newTasks = generatePrepTasksForBooking(booking);
      await persist({
        ...ms,
        bookings: [booking, ...ms.bookings],
        prepTasks: [...newTasks, ...ms.prepTasks],
      });
      return booking;
    },

    updateItemStatus: async (bookingId, itemId, nextStatus) => {
      const ms = get().ms;
      if (!ms) return { ok: false, error: 'Not ready' };
      const now = new Date().toISOString();
      const bookings = ms.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        const items = b.items.map((i) =>
          i.id === itemId
            ? {
                ...i,
                fulfillmentStatus: nextStatus,
                actualStartAt: nextStatus === 'IN_PROGRESS' ? now : i.actualStartAt,
                actualEndAt: nextStatus === 'COMPLETED' ? now : i.actualEndAt,
              }
            : i
        );
        const allDone = items.every((i) => i.fulfillmentStatus === 'COMPLETED' || i.fulfillmentStatus === 'CANCELLED');
        return {
          ...b,
          items,
          status: allDone ? ('COMPLETED' as const) : nextStatus === 'IN_PROGRESS' ? ('IN_VISIT' as const) : b.status,
          updatedAt: now,
        };
      });
      await persist({ ...ms, bookings });
      return { ok: true };
    },

    cancelItemOnly: async (bookingId, itemId, reason) => {
      const ms = get().ms;
      if (!ms) return { ok: false, refundAmountVnd: 0, error: 'Not ready' };
      const bk = ms.bookings.find((b) => b.id === bookingId);
      if (!bk) return { ok: false, refundAmountVnd: 0, error: 'Booking not found' };
      const res = cancelSingleServiceItem(bk, itemId, reason);
      if (!res.ok || !res.booking) return { ok: false, refundAmountVnd: 0, error: res.error };
      await persist({
        ...ms,
        bookings: ms.bookings.map((b) => (b.id === bookingId ? res.booking! : b)),
      });
      return { ok: true, refundAmountVnd: res.refundAmountVnd };
    },

    simulateDelay: async (bookingId, itemId, delayMinutes) => {
      const ms = get().ms;
      if (!ms) return { ok: false, impactedCount: 0 };
      const bk = ms.bookings.find((b) => b.id === bookingId);
      if (!bk) return { ok: false, impactedCount: 0 };
      const prop = propagateServiceDelay(bk, itemId, delayMinutes);
      await persist({
        ...ms,
        bookings: ms.bookings.map((b) => (b.id === bookingId ? prop.proposedBooking : b)),
      });
      return { ok: true, impactedCount: prop.impactedItemIds.length };
    },

    addRetailToBooking: async (bookingId, productName, businessUnitId, quantity, unitPriceVnd) => {
      const ms = get().ms;
      if (!ms) return;
      const totalVnd = Math.round(quantity * unitPriceVnd);
      const addon: RetailOrderAddon = {
        id: `ra-${Date.now()}`,
        productName,
        businessUnitId,
        quantity,
        unitPriceVnd,
        totalVnd,
      };
      const bookings = ms.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              retailAddons: [...b.retailAddons, addon],
              subtotalVnd: b.subtotalVnd + totalVnd,
              netTotalVnd: b.netTotalVnd + totalVnd,
              updatedAt: new Date().toISOString(),
            }
          : b
      );
      await persist({ ...ms, bookings });
    },

    acknowledgePrepTask: async (taskId, staffName) => {
      const ms = get().ms;
      if (!ms) return;
      await persist({
        ...ms,
        prepTasks: ms.prepTasks.map((t) =>
          t.id === taskId ? { ...t, status: 'ACKNOWLEDGED' as const, acknowledgedBy: staffName } : t
        ),
      });
    },

    completePrepTask: async (taskId) => {
      const ms = get().ms;
      if (!ms) return;
      await persist({
        ...ms,
        prepTasks: ms.prepTasks.map((t) =>
          t.id === taskId ? { ...t, status: 'COMPLETED' as const, completedAt: new Date().toISOString() } : t
        ),
      });
    },

    redeemWalletSession: async (walletId, bookingItemId) => {
      const ms = get().ms;
      if (!ms) return { ok: false, error: 'Not ready' };
      const wallet = ms.packageWallets.find((w) => w.id === walletId);
      if (!wallet) return { ok: false, error: 'Wallet not found' };
      const res = redeemPackageCreditIdempotent({
        wallet,
        txns: ms.packageTxns,
        bookingItemId,
        idempotencyKey: `idem-pkg-red-${walletId}-${bookingItemId}`,
      });
      if (!res.ok || !res.wallet || !res.txn) return { ok: false, error: res.error };
      await persist({
        ...ms,
        packageWallets: ms.packageWallets.map((w) => (w.id === walletId ? res.wallet! : w)),
        packageTxns: [res.txn, ...ms.packageTxns],
      });
      return { ok: true };
    },

    restoreWalletSession: async (walletId, bookingItemId) => {
      const ms = get().ms;
      if (!ms) return { ok: false, error: 'Not ready' };
      const wallet = ms.packageWallets.find((w) => w.id === walletId);
      if (!wallet) return { ok: false, error: 'Wallet not found' };
      const res = reversePackageCreditIdempotent({
        wallet,
        txns: ms.packageTxns,
        bookingItemId,
        idempotencyKey: `idem-pkg-rev-${walletId}-${bookingItemId}`,
      });
      if (!res.ok || !res.wallet || !res.txn) return { ok: false, error: res.error };
      await persist({
        ...ms,
        packageWallets: ms.packageWallets.map((w) => (w.id === walletId ? res.wallet! : w)),
        packageTxns: [res.txn, ...ms.packageTxns],
      });
      return { ok: true };
    },

    completeItemWithCommissionAndStock: async (bookingId, itemId) => {
      const ms = get().ms;
      if (!ms) return { ok: false, error: 'Not ready' };
      const bk = ms.bookings.find((b) => b.id === bookingId);
      const item = bk?.items.find((i) => i.id === itemId);
      const service = ms.services.find((s) => s.id === item?.serviceId);
      if (!bk || !item || !service) return { ok: false, error: 'Item or service not found' };

      const staffNameMap: Record<string, string> = {};
      ms.resources.filter((r) => r.kind === 'STAFF').forEach((r) => {
        staffNameMap[r.id] = r.name;
      });

      const comm = computeServiceItemCommissions({
        bookingId,
        item,
        service,
        existingLedger: ms.commissionLedger,
        staffNameMap,
      });

      const cons = deductServiceConsumablesIdempotent({
        item,
        service,
        existingLogs: ms.consumableLogs,
      });

      const now = new Date().toISOString();
      const bookings = ms.bookings.map((b) =>
        b.id !== bookingId
          ? b
          : {
              ...b,
              items: b.items.map((i) =>
                i.id === itemId
                  ? { ...i, fulfillmentStatus: 'COMPLETED' as const, actualEndAt: now, consumablesDeducted: true }
                  : i
              ),
              updatedAt: now,
            }
      );

      await persist({
        ...ms,
        bookings,
        commissionLedger: [...comm.entries, ...ms.commissionLedger],
        consumableLogs: [...cons.logs, ...ms.consumableLogs],
      });
      return { ok: true };
    },

    purchasePackageWallet: async (packageId, customerName) => {
      const ms = get().ms;
      if (!ms) return { ok: false, error: 'Not ready' };
      const pkg = ms.packages.find((p) => p.id === packageId);
      if (!pkg) return { ok: false, error: 'Package not found' };
      const id = `wal-${Date.now()}`;
      const expiresAt = new Date(Date.now() + pkg.validityDays * 24 * 3600 * 1000).toISOString();
      const wallet = {
        id,
        packageId: pkg.id,
        packageName: pkg.name,
        customerId: `cus-${Date.now()}`,
        customerName,
        totalSessions: pkg.totalSessions,
        remainingSessions: pkg.totalSessions,
        expiresAt,
        status: 'ACTIVE' as const,
        createdAt: new Date().toISOString(),
      };
      const txn = {
        id: `ptxn-${Date.now()}`,
        idempotencyKey: `idem-buy-${id}`,
        walletId: id,
        kind: 'PURCHASE' as const,
        sessionsDelta: pkg.totalSessions,
        note: `Purchased ${pkg.name} (${pkg.priceVnd.toLocaleString('en-US')} VND)`,
        createdAt: new Date().toISOString(),
      };
      await persist({
        ...ms,
        packageWallets: [wallet, ...ms.packageWallets],
        packageTxns: [txn, ...ms.packageTxns],
      });
      return { ok: true };
    },
  };
});
