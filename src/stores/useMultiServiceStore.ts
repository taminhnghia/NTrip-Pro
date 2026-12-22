import { create } from 'zustand';
import {
  getCurrentDbRevision,
  loadDemoDatabase,
  runSerializedDbTransaction,
} from '../repositories/demoDb';
import {
  buildMultiVenueCheckoutOrder,
  calculateCancellationRefund,
  calculateCanonicalItemPrice,
  calculateRequiredDeposit,
  createJournalEntry,
  hasResourceOverlapConflict,
  reverseServiceItemCommissionsIdempotent,
} from '../services/bookingIntegrityService';
import {
  cancelSingleServiceItem,
  computeServiceItemCommissions,
  deductServiceConsumablesIdempotent,
  generatePrepTasksForBooking,
  redeemPackageCreditIdempotent,
  reversePackageCreditIdempotent,
} from '../services/multiServiceOrchestrationService';
import { createStateAuditEntry, validateServiceItemTransition } from '../services/serviceStateMachine';
import { previewDelayPropagation } from '../services/smartSchedulingEngine';
import type {
  BookingChannelSource,
  IndustryTemplateCode32,
  UniversalCartItem,
  UniversalCheckoutOrder,
  WalkInQueueEntry,
} from '../types/release02';
import type {
  BillingSplitMode,
  ExecutionMode,
  IndustryTemplateCode,
  MultiServiceBooking,
  MultiServiceDatabase,
  MultiServiceVenue,
  OptimizationMode,
  RetailOrderAddon,
  ServiceBookingItem,
  ServiceItemStatus,
} from '../types/multiService';
import { createStableId, generateDynamicBookingNumber } from '../utils/timezone';

interface CreateBookingInput {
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
  idempotencyKey?: string;
  channel?: BookingChannelSource;
  expectedRevision?: number;
}

interface MultiServiceStoreState {
  ms: MultiServiceDatabase | null;
  loading: boolean;
  hydrated: boolean;
  lastRevision: number;
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;

  createBooking: (input: CreateBookingInput) => Promise<MultiServiceBooking>;
  confirmHoldBooking: (bookingId: string, actorName?: string, actorRole?: string) => Promise<{ ok: boolean; error?: string }>;
  releaseExpiredHolds: () => Promise<{ releasedCount: number }>;

  updateItemStatus: (
    bookingId: string,
    itemId: string,
    nextStatus: ServiceItemStatus,
    actorName?: string,
    actorRole?: string,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;

  cancelItemOnly: (
    bookingId: string,
    itemId: string,
    reason: string,
    actorName?: string,
    actorRole?: string
  ) => Promise<{ ok: boolean; refundAmountVnd: number; commissionReversed: number; error?: string }>;

  simulateDelay: (
    bookingId: string,
    itemId: string,
    delayMinutes: number,
    authorizedBy?: string
  ) => Promise<{ ok: boolean; impactedCount: number; externalConflicts: number; error?: string }>;

  addRetailToBooking: (
    bookingId: string,
    productName: string,
    businessUnitId: string,
    quantity: number,
    unitPriceVnd: number
  ) => Promise<void>;

  acknowledgePrepTask: (taskId: string, staffName: string) => Promise<void>;
  completePrepTask: (taskId: string) => Promise<void>;
  redeemWalletSession: (walletId: string, bookingItemId: string) => Promise<{ ok: boolean; error?: string }>;
  restoreWalletSession: (walletId: string, bookingItemId: string) => Promise<{ ok: boolean; error?: string }>;
  completeItemWithCommissionAndStock: (
    bookingId: string,
    itemId: string,
    actorName?: string,
    actorRole?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  purchasePackageWallet: (packageId: string, customerName: string) => Promise<{ ok: boolean; error?: string }>;

  // Release 02: Walk-in Queue, Notifications, Universal Cart, Onboarding
  addWalkInGuest: (input: {
    venueId: string;
    customerName: string;
    customerPhone: string;
    requestedServiceIds: string[];
    channel: BookingChannelSource;
    partySize: number;
    notes?: string;
  }) => Promise<WalkInQueueEntry | null>;
  updateWalkInStatus: (entryId: string, status: WalkInQueueEntry['status']) => Promise<void>;

  addToUniversalCart: (item: Omit<UniversalCartItem, 'id'>) => Promise<void>;
  removeFromUniversalCart: (cartItemId: string) => Promise<void>;
  checkoutUniversalCart: (customerName: string, customerPhone: string, idempotencyKey?: string) => Promise<{ ok: boolean; order?: UniversalCheckoutOrder; error?: string }>;

  createCustomVenue: (input: {
    name: string;
    city: string;
    address: string;
    openTime: string;
    closeTime: string;
    timeZone: string;
    templates: IndustryTemplateCode[];
    customUnitNames: string[];
    publishNow: boolean;
  }) => Promise<MultiServiceVenue | null>;

  toggleStorefrontPublished: (venueId: string, published: boolean) => Promise<void>;
  toggleTemplateOnVenue: (venueId: string, code: IndustryTemplateCode32 | IndustryTemplateCode) => Promise<void>;
}

export const useMultiServiceStore = create<MultiServiceStoreState>((set, get) => {
  const commitMs = async <T>(
    mutator: (ms: MultiServiceDatabase, rev: number) => { nextMs: MultiServiceDatabase; result: T },
    expectedRevision?: number
  ): Promise<{ ok: boolean; result?: T; error?: string }> => {
    const tx = await runSerializedDbTransaction((root, rev) => {
      const currentMs = root.multiService;
      if (!currentMs) {
        throw new Error('Multi-service database slice is not initialized.');
      }
      const { nextMs, result } = mutator(currentMs, rev);
      return { nextDb: { ...root, multiService: nextMs }, result };
    }, expectedRevision);

    if (tx.ok) {
      const refreshed = await loadDemoDatabase();
      set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
    }
    return { ok: tx.ok, result: tx.result, error: tx.error };
  };

  return {
    ms: null,
    loading: false,
    hydrated: false,
    lastRevision: getCurrentDbRevision(),

    hydrate: async () => {
      if (get().hydrated || get().loading) return;
      set({ loading: true });
      const root = await loadDemoDatabase();
      set({ ms: root.multiService ?? null, loading: false, hydrated: true, lastRevision: getCurrentDbRevision() });
    },

    refresh: async () => {
      set({ loading: true });
      const root = await loadDemoDatabase();
      set({ ms: root.multiService ?? null, loading: false, hydrated: true, lastRevision: getCurrentDbRevision() });
    },

    createBooking: async (input) => {
      const idempotencyKey = input.idempotencyKey || createStableId('idem-bk');
      const tx = await commitMs((ms, rev) => {
        if (!input.ownerName.trim()) throw new Error('Customer name is required.');
        if (!Array.isArray(input.items) || input.items.length === 0) {
          throw new Error('Cannot create empty booking request.');
        }
        const venue = ms.venues.find((v) => v.id === input.venueId);
        if (!venue || !venue.active) {
          throw new Error(`Venue ${input.venueId} does not exist or is inactive.`);
        }
        const duplicate = ms.bookings.find((b) => b.idempotencyKey && b.idempotencyKey === idempotencyKey);
        if (duplicate) {
          throw new Error(`Duplicate booking submission blocked (${idempotencyKey}).`);
        }

        // Revalidate every item's canonical price & availability right before commit
        const now = new Date().toISOString();
        const bookingId = createStableId('msb');
        const participantsMap = new Map<string, { id: string; name: string }>();

        const canonicalItems: ServiceBookingItem[] = input.items.map((item) => {
          const service = ms.services.find((s) => s.id === item.serviceId && s.venueId === venue.id);
          if (!service) {
            throw new Error(`Service ${item.serviceId} is unavailable at venue ${venue.name}.`);
          }
          const priceCheck = calculateCanonicalItemPrice(service, item.variantId, item.addonIds);
          if (!priceCheck.ok) {
            throw new Error(priceCheck.error ?? `Invalid pricing configuration for ${service.name}.`);
          }
          participantsMap.set(item.participantId, { id: item.participantId, name: item.participantName });
          return {
            ...item,
            id: createStableId('sbi'),
            parentBookingId: bookingId,
            durationMinutes: priceCheck.durationMinutes,
            priceSnapshotVnd: priceCheck.priceVnd,
            netPriceVnd: Math.max(0, priceCheck.priceVnd - (item.discountAllocatedVnd || 0)),
            fulfillmentStatus: input.asHold ? 'HELD' : 'CONFIRMED',
          };
        });

        // Revalidate resource conflicts immediately before commit (rejects stale alternatives!)
        const conflict = hasResourceOverlapConflict(canonicalItems, ms.bookings, undefined, now);
        if (conflict.hasConflict) {
          throw new Error(`Stale schedule rejected: ${conflict.reason}`);
        }

        const retailAddons = input.retailAddons ?? [];
        const servicesSubtotal = canonicalItems.reduce((s, i) => s + i.netPriceVnd, 0);
        const retailSubtotal = retailAddons.reduce((s, r) => s + Math.round(r.quantity * r.unitPriceVnd), 0);
        const total = servicesSubtotal + retailSubtotal;
        const primaryService = ms.services.find((s) => s.id === canonicalItems[0]?.serviceId);
        const depositRequiredVnd = calculateRequiredDeposit(total, primaryService?.depositPolicy);

        const booking: MultiServiceBooking = {
          id: bookingId,
          bookingNumber: generateDynamicBookingNumber(ms.bookings.length + 1, canonicalItems[0]?.startAt),
          idempotencyKey,
          venueId: input.venueId,
          channel: input.channel ?? 'STOREFRONT',
          ownerName: input.ownerName.trim(),
          ownerPhone: input.ownerPhone.trim(),
          hotelReservationId: input.hotelReservationId,
          executionMode: input.executionMode,
          optimizationMode: input.optimizationMode,
          participants: Array.from(participantsMap.values()),
          items: canonicalItems,
          retailAddons,
          subtotalVnd: total,
          packageDiscountVnd: 0,
          voucherDiscountVnd: 0,
          netTotalVnd: total,
          depositRequiredVnd,
          depositCollectedVnd: input.asHold ? 0 : Math.min(total, Math.max(0, Math.round(input.depositCollectedVnd))),
          paidAmountVnd: 0,
          refundedAmountVnd: 0,
          billingSplitMode: input.billingSplitMode,
          status: input.asHold ? 'HELD' : 'CONFIRMED',
          holdExpiresAt: input.asHold ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : undefined,
          revision: 1,
          visitSession: {
            id: createStableId('vs'),
            bookingId,
            status: 'EXPECTED',
            events: [
              {
                id: createStableId('ev'),
                at: now,
                kind: 'INFO',
                message: `Created ${input.asHold ? 'HOLD' : 'CONFIRMED'} booking via ${input.channel ?? 'STOREFRONT'} (${canonicalItems.length} item(s)).`,
              },
            ],
          },
          createdAt: now,
          updatedAt: now,
        };

        const newTasks = generatePrepTasksForBooking(booking);
        const journalEntry = createJournalEntry({
          idempotencyKey,
          operation: input.asHold ? 'CREATE_HOLD' : 'CREATE_BOOKING',
          entityType: 'BOOKING',
          entityId: bookingId,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName: booking.ownerName,
          status: 'COMMITTED',
          summary: `${booking.bookingNumber} (${canonicalItems.length} item(s), ${total.toLocaleString('en-US')} VND).`,
        });

        const notification = {
          id: createStableId('ntf'),
          venueId: venue.id,
          recipient: booking.ownerPhone,
          channel: 'SIMULATED_SMS' as const,
          title: input.asHold ? 'Hold Created (DEMO)' : 'Booking Confirmed (DEMO)',
          body: `${booking.bookingNumber} at ${venue.name}. Simulated local notification only.`,
          status: 'DEMO_SENT' as const,
          createdAt: now,
        };

        return {
          nextMs: {
            ...ms,
            bookings: [booking, ...ms.bookings],
            prepTasks: [...newTasks, ...ms.prepTasks],
            journal: [journalEntry, ...(ms.journal ?? [])],
            notifications: [notification, ...(ms.notifications ?? [])],
          },
          result: booking,
        };
      }, input.expectedRevision);

      if (!tx.ok || !tx.result) {
        throw new Error(tx.error ?? 'Booking commit rejected.');
      }
      return tx.result;
    },

    confirmHoldBooking: async (bookingId, actorName = 'Front Desk', actorRole = 'RECEPTIONIST') => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms, rev) => {
        const bk = ms.bookings.find((b) => b.id === bookingId);
        if (!bk) return { nextMs: ms, result: { ok: false, error: 'Booking not found.' } };
        if (bk.status !== 'HOLD' && bk.status !== 'HELD') {
          return { nextMs: ms, result: { ok: false, error: `Booking is not in HELD state (current: ${bk.status}).` } };
        }
        const now = new Date().toISOString();
        if (bk.holdExpiresAt && new Date(bk.holdExpiresAt).getTime() <= Date.now()) {
          return { nextMs: ms, result: { ok: false, error: 'Hold has expired and cannot be confirmed without re-scheduling.' } };
        }
        const conflict = hasResourceOverlapConflict(bk.items, ms.bookings, bk.id, now);
        if (conflict.hasConflict) {
          return { nextMs: ms, result: { ok: false, error: conflict.reason } };
        }
        const updatedBk: MultiServiceBooking = {
          ...bk,
          status: 'CONFIRMED',
          holdExpiresAt: undefined,
          depositCollectedVnd: bk.depositRequiredVnd,
          revision: (bk.revision ?? 1) + 1,
          items: bk.items.map((i) => ({ ...i, fulfillmentStatus: 'CONFIRMED' as const })),
          updatedAt: now,
        };
        const audit = createStateAuditEntry({
          entityType: 'BOOKING',
          entityId: bookingId,
          previousStatus: bk.status,
          nextStatus: 'CONFIRMED',
          actorName,
          actorRole,
          reason: 'Explicit hold confirmation',
        });
        const jrn = createJournalEntry({
          operation: 'CONFIRM_HOLD',
          entityType: 'BOOKING',
          entityId: bookingId,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName,
          status: 'COMMITTED',
          summary: `Confirmed hold ${bk.bookingNumber}.`,
        });
        return {
          nextMs: {
            ...ms,
            bookings: ms.bookings.map((b) => (b.id === bookingId ? updatedBk : b)),
            stateAuditLog: [audit, ...(ms.stateAuditLog ?? [])],
            journal: [jrn, ...(ms.journal ?? [])],
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    releaseExpiredHolds: async () => {
      const tx = await commitMs((ms) => {
        const nowMs = Date.now();
        let releasedCount = 0;
        const bookings = ms.bookings.map((b) => {
          if ((b.status === 'HOLD' || b.status === 'HELD') && b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() <= nowMs) {
            releasedCount += 1;
            return {
              ...b,
              status: 'CANCELLED' as const,
              items: b.items.map((i) => ({ ...i, fulfillmentStatus: 'CANCELLED' as const })),
              updatedAt: new Date().toISOString(),
            };
          }
          return b;
        });
        return { nextMs: { ...ms, bookings }, result: { releasedCount } };
      });
      return tx.result ?? { releasedCount: 0 };
    },

    updateItemStatus: async (
      bookingId,
      itemId,
      nextStatus,
      actorName = 'Operations Staff',
      actorRole = 'BRANCH_MANAGER',
      reason = 'Status progression'
    ) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const bk = ms.bookings.find((b) => b.id === bookingId);
        const target = bk?.items.find((i) => i.id === itemId);
        if (!bk || !target) return { nextMs: ms, result: { ok: false, error: 'Booking or service item not found.' } };

        const check = validateServiceItemTransition(target.fulfillmentStatus, nextStatus, actorRole);
        if (!check.allowed) {
          return { nextMs: ms, result: { ok: false, error: check.reason } };
        }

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
          const allDone = items.every(
            (i) => i.fulfillmentStatus === 'COMPLETED' || i.fulfillmentStatus === 'CANCELLED' || i.fulfillmentStatus === 'CLOSED'
          );
          return {
            ...b,
            items,
            status: allDone ? ('COMPLETED' as const) : nextStatus === 'IN_PROGRESS' ? ('IN_VISIT' as const) : b.status,
            revision: (b.revision ?? 1) + 1,
            updatedAt: now,
          };
        });
        const audit = createStateAuditEntry({
          entityType: 'SERVICE_ITEM',
          entityId: itemId,
          previousStatus: target.fulfillmentStatus,
          nextStatus,
          actorName,
          actorRole,
          reason,
        });
        return {
          nextMs: { ...ms, bookings, stateAuditLog: [audit, ...(ms.stateAuditLog ?? [])] },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    cancelItemOnly: async (bookingId, itemId, reason, actorName = 'Operations Staff', actorRole = 'BRANCH_MANAGER') => {
      const tx = await commitMs<{ ok: boolean; refundAmountVnd: number; commissionReversed: number; error?: string }>((ms, rev) => {
        const bk = ms.bookings.find((b) => b.id === bookingId);
        const item = bk?.items.find((i) => i.id === itemId);
        if (!bk || !item) return { nextMs: ms, result: { ok: false, refundAmountVnd: 0, commissionReversed: 0, error: 'Booking or item not found' } };
        const service = ms.services.find((s) => s.id === item.serviceId);
        const res = cancelSingleServiceItem(bk, itemId, reason);
        if (!res.ok || !res.booking) {
          return { nextMs: ms, result: { ok: false, refundAmountVnd: 0, commissionReversed: 0, error: res.error } };
        }
        const refundCalc = calculateCancellationRefund(item, service?.depositPolicy);
        const commRev = reverseServiceItemCommissionsIdempotent(bookingId, itemId, ms.commissionLedger, reason);
        const commissionReversed = commRev.entries.reduce((s, e) => s + Math.abs(e.amountVnd), 0);

        const nextBooking: MultiServiceBooking = {
          ...res.booking,
          refundedAmountVnd: (bk.refundedAmountVnd ?? 0) + refundCalc.refundVnd,
          revision: (bk.revision ?? 1) + 1,
        };
        const audit = createStateAuditEntry({
          entityType: 'SERVICE_ITEM',
          entityId: itemId,
          previousStatus: item.fulfillmentStatus,
          nextStatus: 'CANCELLED',
          actorName,
          actorRole,
          reason,
        });
        const jrn = createJournalEntry({
          operation: 'CANCEL_ITEM_PARTIAL',
          entityType: 'SERVICE_ITEM',
          entityId: itemId,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName,
          status: 'COMMITTED',
          summary: `Cancelled ${item.serviceName}; refund ${refundCalc.refundVnd.toLocaleString('en-US')} VND; commission reversed ${commissionReversed.toLocaleString('en-US')} VND.`,
        });
        return {
          nextMs: {
            ...ms,
            bookings: ms.bookings.map((b) => (b.id === bookingId ? nextBooking : b)),
            commissionLedger: [...commRev.entries, ...ms.commissionLedger],
            stateAuditLog: [audit, ...(ms.stateAuditLog ?? [])],
            journal: [jrn, ...(ms.journal ?? [])],
          },
          result: { ok: true, refundAmountVnd: refundCalc.refundVnd, commissionReversed },
        };
      });
      return tx.result ?? { ok: false, refundAmountVnd: 0, commissionReversed: 0, error: tx.error };
    },

    simulateDelay: async (bookingId, itemId, delayMinutes, authorizedBy = 'Branch Manager') => {
      const tx = await commitMs<{ ok: boolean; impactedCount: number; externalConflicts: number; error?: string }>((ms, rev) => {
        const bk = ms.bookings.find((b) => b.id === bookingId);
        if (!bk) return { nextMs: ms, result: { ok: false, impactedCount: 0, externalConflicts: 0, error: 'Booking not found.' } };
        const preview = previewDelayPropagation(bk, itemId, delayMinutes, ms.bookings);
        const jrn = createJournalEntry({
          operation: 'APPLY_DELAY_ADJUSTMENT',
          entityType: 'BOOKING',
          entityId: bookingId,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName: authorizedBy,
          status: 'COMMITTED',
          summary: `Applied +${delayMinutes}m delay on item ${itemId}. Impacted ${preview.impactedItemIds.length} downstream; ${preview.externalBookingConflicts.length} external conflict warning(s).`,
        });
        return {
          nextMs: {
            ...ms,
            bookings: ms.bookings.map((b) => (b.id === bookingId ? preview.proposedBooking : b)),
            journal: [jrn, ...(ms.journal ?? [])],
          },
          result: {
            ok: true,
            impactedCount: preview.impactedItemIds.length,
            externalConflicts: preview.externalBookingConflicts.length,
          },
        };
      });
      return tx.result ?? { ok: false, impactedCount: 0, externalConflicts: 0, error: tx.error };
    },

    addRetailToBooking: async (bookingId, productName, businessUnitId, quantity, unitPriceVnd) => {
      await commitMs((ms) => {
        const totalVnd = Math.round(quantity * unitPriceVnd);
        const addon: RetailOrderAddon = {
          id: createStableId('ra'),
          productName,
          businessUnitId,
          quantity,
          unitPriceVnd,
          totalVnd,
        };
        return {
          nextMs: {
            ...ms,
            bookings: ms.bookings.map((b) =>
              b.id === bookingId
                ? {
                    ...b,
                    retailAddons: [...b.retailAddons, addon],
                    subtotalVnd: b.subtotalVnd + totalVnd,
                    netTotalVnd: b.netTotalVnd + totalVnd,
                    updatedAt: new Date().toISOString(),
                  }
                : b
            ),
          },
          result: undefined,
        };
      });
    },

    acknowledgePrepTask: async (taskId, staffName) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          prepTasks: ms.prepTasks.map((t) =>
            t.id === taskId ? { ...t, status: 'ACKNOWLEDGED' as const, acknowledgedBy: staffName } : t
          ),
        },
        result: undefined,
      }));
    },

    completePrepTask: async (taskId) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          prepTasks: ms.prepTasks.map((t) =>
            t.id === taskId ? { ...t, status: 'COMPLETED' as const, completedAt: new Date().toISOString() } : t
          ),
        },
        result: undefined,
      }));
    },

    redeemWalletSession: async (walletId, bookingItemId) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const wallet = ms.packageWallets.find((w) => w.id === walletId);
        if (!wallet) return { nextMs: ms, result: { ok: false, error: 'Wallet not found' } };
        const res = redeemPackageCreditIdempotent({
          wallet,
          txns: ms.packageTxns,
          bookingItemId,
          idempotencyKey: `idem-pkg-red-${walletId}-${bookingItemId}`,
        });
        if (!res.ok || !res.wallet || !res.txn) {
          return { nextMs: ms, result: { ok: false, error: res.error } };
        }
        return {
          nextMs: {
            ...ms,
            packageWallets: ms.packageWallets.map((w) => (w.id === walletId ? res.wallet! : w)),
            packageTxns: [res.txn, ...ms.packageTxns],
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    restoreWalletSession: async (walletId, bookingItemId) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const wallet = ms.packageWallets.find((w) => w.id === walletId);
        if (!wallet) return { nextMs: ms, result: { ok: false, error: 'Wallet not found' } };
        const res = reversePackageCreditIdempotent({
          wallet,
          txns: ms.packageTxns,
          bookingItemId,
          idempotencyKey: `idem-pkg-rev-${walletId}-${bookingItemId}`,
        });
        if (!res.ok || !res.wallet || !res.txn) {
          return { nextMs: ms, result: { ok: false, error: res.error } };
        }
        return {
          nextMs: {
            ...ms,
            packageWallets: ms.packageWallets.map((w) => (w.id === walletId ? res.wallet! : w)),
            packageTxns: [res.txn, ...ms.packageTxns],
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    completeItemWithCommissionAndStock: async (bookingId, itemId, actorName = 'Branch Manager', actorRole = 'BRANCH_MANAGER') => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const bk = ms.bookings.find((b) => b.id === bookingId);
        const item = bk?.items.find((i) => i.id === itemId);
        const service = ms.services.find((s) => s.id === item?.serviceId);
        if (!bk || !item || !service) return { nextMs: ms, result: { ok: false, error: 'Item or service not found' } };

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
                  i.id === itemId ? { ...i, fulfillmentStatus: 'COMPLETED' as const, actualEndAt: now, consumablesDeducted: true } : i
                ),
                revision: (b.revision ?? 1) + 1,
                updatedAt: now,
              }
        );
        const audit = createStateAuditEntry({
          entityType: 'SERVICE_ITEM',
          entityId: itemId,
          previousStatus: item.fulfillmentStatus,
          nextStatus: 'COMPLETED',
          actorName,
          actorRole,
          reason: 'Completed with idempotent commission & consumables deduction',
        });
        return {
          nextMs: {
            ...ms,
            bookings,
            commissionLedger: [...comm.entries, ...ms.commissionLedger],
            consumableLogs: [...cons.logs, ...ms.consumableLogs],
            stateAuditLog: [audit, ...(ms.stateAuditLog ?? [])],
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    purchasePackageWallet: async (packageId, customerName) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const pkg = ms.packages.find((p) => p.id === packageId);
        if (!pkg) return { nextMs: ms, result: { ok: false, error: 'Package not found' } };
        const id = createStableId('wal');
        const expiresAt = new Date(Date.now() + pkg.validityDays * 24 * 3600 * 1000).toISOString();
        const wallet = {
          id,
          packageId: pkg.id,
          packageName: pkg.name,
          customerId: createStableId('cus'),
          customerName,
          totalSessions: pkg.totalSessions,
          remainingSessions: pkg.totalSessions,
          expiresAt,
          status: 'ACTIVE' as const,
          createdAt: new Date().toISOString(),
        };
        const txn = {
          id: createStableId('ptxn'),
          idempotencyKey: `idem-buy-${id}`,
          walletId: id,
          kind: 'PURCHASE' as const,
          sessionsDelta: pkg.totalSessions,
          note: `Purchased ${pkg.name} (${pkg.priceVnd.toLocaleString('en-US')} VND)`,
          createdAt: new Date().toISOString(),
        };
        return {
          nextMs: {
            ...ms,
            packageWallets: [wallet, ...ms.packageWallets],
            packageTxns: [txn, ...ms.packageTxns],
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    addWalkInGuest: async (input) => {
      const tx = await commitMs((ms) => {
        const now = new Date().toISOString();
        const activeWaiting = (ms.walkInQueue ?? []).filter((w) => w.venueId === input.venueId && w.status === 'WAITING').length;
        const entry: WalkInQueueEntry = {
          id: createStableId('wi'),
          venueId: input.venueId,
          customerName: input.customerName.trim(),
          customerPhone: input.customerPhone.trim(),
          requestedServiceIds: input.requestedServiceIds,
          channel: input.channel,
          partySize: Math.max(1, input.partySize),
          estimatedWaitMinutes: activeWaiting * 15 + 10,
          status: 'WAITING',
          notes: input.notes,
          joinedAt: now,
          updatedAt: now,
        };
        return {
          nextMs: { ...ms, walkInQueue: [entry, ...(ms.walkInQueue ?? [])] },
          result: entry,
        };
      });
      return tx.result ?? null;
    },

    updateWalkInStatus: async (entryId, status) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          walkInQueue: (ms.walkInQueue ?? []).map((w) =>
            w.id === entryId ? { ...w, status, updatedAt: new Date().toISOString() } : w
          ),
        },
        result: undefined,
      }));
    },

    addToUniversalCart: async (item) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          cartItems: [...(ms.cartItems ?? []), { ...item, id: createStableId('ci') }],
        },
        result: undefined,
      }));
    },

    removeFromUniversalCart: async (cartItemId) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          cartItems: (ms.cartItems ?? []).filter((i) => i.id !== cartItemId),
        },
        result: undefined,
      }));
    },

    checkoutUniversalCart: async (customerName, customerPhone, idempotencyKey) => {
      const tx = await commitMs<{ ok: boolean; order?: UniversalCheckoutOrder; error?: string }>((ms, rev) => {
        const key = idempotencyKey || createStableId('idem-uco');
        const res = buildMultiVenueCheckoutOrder({
          items: ms.cartItems ?? [],
          customerName,
          customerPhone,
          idempotencyKey: key,
          existingOrders: ms.checkoutOrders ?? [],
        });
        if (!res.ok || !res.order) {
          return { nextMs: ms, result: { ok: false, error: res.error } };
        }
        const jrn = createJournalEntry({
          idempotencyKey: key,
          operation: 'MULTI_VENUE_CHECKOUT',
          entityType: 'CHECKOUT_ORDER',
          entityId: res.order.id,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName: customerName,
          status: 'COMMITTED',
          summary: `${res.order.childOrders.length} independent venue child order(s), total ${res.order.grandTotalVnd.toLocaleString('en-US')} VND.`,
        });
        return {
          nextMs: {
            ...ms,
            cartItems: [],
            checkoutOrders: [res.order, ...(ms.checkoutOrders ?? [])],
            journal: [jrn, ...(ms.journal ?? [])],
          },
          result: { ok: true, order: res.order },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    createCustomVenue: async (input) => {
      const tx = await commitMs((ms) => {
        const venueId = createStableId('msv');
        const unitIds: string[] = [];
        const newUnits = input.customUnitNames
          .map((n) => n.trim())
          .filter(Boolean)
          .map((unitName) => {
            const uid = createStableId('bu');
            unitIds.push(uid);
            return {
              id: uid,
              venueId,
              code: unitName.slice(0, 6).toUpperCase().replace(/\s+/g, ''),
              name: unitName,
              templateCode: input.templates[0] ?? 'SPA_WELLNESS',
              openTime: input.openTime,
              closeTime: input.closeTime,
              capacity: 4,
              defaultPrepMinutes: 10,
              defaultCleanMinutes: 10,
              commissionPercent: 10,
              active: true,
            };
          });
        const venue: MultiServiceVenue = {
          id: venueId,
          organizationId: 'grp-01',
          companyId: 'comp-01',
          branchId: createStableId('br'),
          name: input.name.trim(),
          city: input.city.trim(),
          address: input.address.trim(),
          openTime: input.openTime,
          closeTime: input.closeTime,
          timeZone: input.timeZone || 'Asia/Ho_Chi_Minh',
          taxPercent: 8,
          published: input.publishNow,
          activeTemplates: input.templates,
          businessUnitIds: unitIds,
          active: true,
        };
        const publishedIds = input.publishNow
          ? Array.from(new Set([...(ms.storefrontPublishedIds ?? []), venueId]))
          : ms.storefrontPublishedIds ?? [];
        return {
          nextMs: {
            ...ms,
            venues: [venue, ...ms.venues],
            businessUnits: [...newUnits, ...ms.businessUnits],
            storefrontPublishedIds: publishedIds,
          },
          result: venue,
        };
      });
      return tx.result ?? null;
    },

    toggleStorefrontPublished: async (venueId, published) => {
      await commitMs((ms) => {
        const setIds = new Set(ms.storefrontPublishedIds ?? []);
        if (published) setIds.add(venueId);
        else setIds.delete(venueId);
        return {
          nextMs: {
            ...ms,
            venues: ms.venues.map((v) => (v.id === venueId ? { ...v, published } : v)),
            storefrontPublishedIds: Array.from(setIds),
          },
          result: undefined,
        };
      });
    },

    toggleTemplateOnVenue: async (venueId, code) => {
      await commitMs((ms) => ({
        nextMs: {
          ...ms,
          venues: ms.venues.map((v) => {
            if (v.id !== venueId) return v;
            const c = code as IndustryTemplateCode;
            const has = v.activeTemplates.includes(c);
            return {
              ...v,
              activeTemplates: has ? v.activeTemplates.filter((t) => t !== c) : [...v.activeTemplates, c],
            };
          }),
        },
        result: undefined,
      }));
    },
  };
});
