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
  createJournalEntry,
  hasResourceOverlapConflict,
  reverseServiceItemCommissionsIdempotent,
} from '../services/bookingIntegrityService';
import {
  attributeAffiliateOrder,
  reverseAffiliateAttributionForOrder,
  transitionSimulatedSubscription,
} from '../services/affiliateAndCommercialService';
import {
  commitCatalogImportBatch,
  rollbackCatalogImportBatch,
} from '../services/catalogImportService';
import {
  resolveHierarchicalDepositPolicy,
  validateMultiServiceBookingItemsV3,
} from '../services/pricingValidationV3';
import {
  cancelV3OrderLine,
  confirmHeldV3Order,
  expireOverdueV3Holds,
  fulfillV3OrderLine,
  mapCartKindToCanonicalType,
  orchestrateV3Order,
  recordSimulatedPaymentV4,
  refundV3OrderLine,
} from '../services/universalTransactionEngineV3';
import {
  executeAdaptersForOrderV4,
  transitionAdapterRecordsForLineV4,
} from '../services/domainAdaptersV4';
import { assertPermissionV4 } from '../services/permissionsV4';
import { buildDefaultRelease03Slice } from '../data/seeds/release03Seed';
import { buildDefaultRelease04Slice, DEMO_CUSTOMER_ACCOUNTS } from '../data/seeds/release04Seed';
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
  CatalogImportRow,
  CommercialPlanCode,
  CustomerSupportRequest,
  Release03DatabaseSlice,
  Release03FeatureFlags,
  StorefrontCustomization,
  V3TransactionOrder,
} from '../types/release03';
import type {
  PartnerLeadV4,
  PermissionActorRole,
  RefundRequestV4,
} from '../types/release04';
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

  // Release 03: Transaction Engine V3, Studio, Import V2, Super App, Plans & Admin
  checkoutUniversalCartV3: (input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    customerGroup?: V3TransactionOrder['customerGroup'];
    voucherCode?: string;
    referralCode?: string;
    isGuestCheckout?: boolean;
    mode: 'QUOTE' | 'HOLD' | 'CONFIRM';
    idempotencyKey?: string;
    simulateSupplierRejectVenueIds?: string[];
    collectAdvanceNow?: boolean;
    collectSecurityDepositNow?: boolean;
  }) => Promise<{ ok: boolean; order?: V3TransactionOrder; idempotentReplay?: boolean; error?: string }>;
  confirmHeldOrderV3: (orderId: string, actorName?: string) => Promise<{ ok: boolean; error?: string }>;
  expireHoldsV3: () => Promise<{ expiredCount: number }>;
  fulfillOrderLineV3: (orderId: string, lineId: string, actorName?: string, actorRole?: PermissionActorRole) => Promise<{ ok: boolean; error?: string }>;
  refundOrderLineV3: (input: {
    orderId: string;
    lineId: string;
    amountVnd: number;
    securityDepositRefundVnd?: number;
    reason: string;
    actorName?: string;
    actorRole?: PermissionActorRole;
    idempotencyKey?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  recordPaymentV4: (input: {
    orderId: string;
    lineId: string;
    amountVnd: number;
    securityDepositVnd?: number;
    actorName?: string;
    actorRole?: PermissionActorRole;
    idempotencyKey?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  cancelOrderLineV4: (orderId: string, lineId: string, reason: string, actorName?: string) => Promise<{ ok: boolean; error?: string }>;
  submitRefundRequestV4: (input: Omit<RefundRequestV4, 'id' | 'status' | 'createdAt'>) => Promise<{ ok: boolean; request?: RefundRequestV4; error?: string }>;
  decideRefundRequestV4: (input: { requestId: string; decision: 'APPROVED' | 'REJECTED'; actorName: string; actorRole: PermissionActorRole; note?: string }) => Promise<{ ok: boolean; error?: string }>;
  markCustomerNotificationReadV4: (notifId: string) => Promise<void>;
  switchDemoAccountV4: (accountId: string) => Promise<void>;
  trackRecentlyViewedV4: (venueId: string) => Promise<void>;
  submitReviewV4: (input: { venueId: string; customerName: string; rating: number; comment: string }) => Promise<{ ok: boolean; error?: string }>;
  submitPartnerLeadV4: (input: Omit<PartnerLeadV4, 'id' | 'status' | 'createdAt'>) => Promise<PartnerLeadV4 | null>;
  saveStudioSnapshotV4: (venueId: string, label: string) => Promise<{ ok: boolean; error?: string }>;
  restoreStudioSnapshotV4: (snapshotId: string) => Promise<{ ok: boolean; error?: string }>;
  saveStudioLogoV4: (venueId: string, dataUrl: string) => Promise<{ ok: boolean; error?: string }>;
  saveStorefrontConfigV3: (config: StorefrontCustomization) => Promise<{ ok: boolean; error?: string }>;
  importCatalogBatchV3: (venueId: string, format: 'CSV' | 'JSON', rows: CatalogImportRow[]) => Promise<{ ok: boolean; importedCount: number; batchId?: string }>;
  rollbackImportBatchV3: (batchId: string) => Promise<{ ok: boolean; removedCount: number }>;
  toggleSavedVenueV3: (venueId: string) => Promise<void>;
  toggleFavoriteServiceV3: (serviceId: string) => Promise<void>;
  submitSupportRequestV3: (input: Omit<CustomerSupportRequest, 'id' | 'status' | 'createdAt'>) => Promise<CustomerSupportRequest | null>;
  updateSupportRequestStatusV3: (id: string, status: CustomerSupportRequest['status']) => Promise<void>;
  changeSubscriptionPlanV3: (planCode: CommercialPlanCode, billingCycle?: 'MONTHLY' | 'ANNUAL') => Promise<void>;
  toggleFeatureFlagV3: (flag: keyof Omit<Release03FeatureFlags, 'realPaymentsLockedFalse' | 'realNotificationsLockedFalse'>) => Promise<void>;
  moderateStorefrontV3: (venueId: string, status: StorefrontCustomization['moderationStatus']) => Promise<void>;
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
          // Release 03: legitimate retry returns existing committed booking result idempotently
          return { nextMs: ms, result: duplicate };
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
          const rawDiscount = item.discountAllocatedVnd ?? 0;
          if (!Number.isFinite(rawDiscount) || rawDiscount < 0 || rawDiscount > priceCheck.priceVnd) {
            throw new Error(`Invalid discountAllocatedVnd (${String(rawDiscount)}) for ${service.name}.`);
          }
          participantsMap.set(item.participantId, { id: item.participantId, name: item.participantName });
          return {
            ...item,
            id: createStableId('sbi'),
            parentBookingId: bookingId,
            durationMinutes: priceCheck.durationMinutes,
            priceSnapshotVnd: priceCheck.priceVnd,
            discountAllocatedVnd: Math.round(rawDiscount),
            netPriceVnd: Math.max(0, priceCheck.priceVnd - Math.round(rawDiscount)),
            fulfillmentStatus: input.asHold ? 'HELD' : 'CONFIRMED',
          };
        });

        // Release 03 full validation (forged resources, duration mismatch, internal conflicts)
        const v3Check = validateMultiServiceBookingItemsV3(venue.id, canonicalItems, ms);
        if (!v3Check.ok) {
          throw new Error(v3Check.issues.map((x) => x.message).join(' '));
        }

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
        const depResolved = resolveHierarchicalDepositPolicy({
          service: primaryService,
          businessUnitId: primaryService?.businessUnitId,
          venueId: venue.id,
          itemType: 'SCHEDULED_SERVICE',
          rules: ms.release03?.depositRules,
        });
        const depositRequiredVnd =
          depResolved.policy.mode === 'NONE' || total <= 0
            ? 0
            : depResolved.policy.mode === 'FIXED'
              ? Math.min(total, Math.max(0, Math.round(depResolved.policy.fixedVnd ?? 0)))
              : Math.round((total * Math.max(0, Math.min(100, depResolved.policy.percent ?? 20))) / 100);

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

    checkoutUniversalCartV3: async (input) => {
      const key = input.idempotencyKey || createStableId('idem-v3');
      const tx = await runSerializedDbTransaction<{ ok: boolean; order?: V3TransactionOrder; idempotentReplay?: boolean; error?: string }>((root, rev) => {
        const ms = root.multiService;
        if (!ms) {
          throw new Error('Multi-service database slice is not initialized.');
        }
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const cartItems = ms.cartItems ?? [];
        const existingReplay = r3.v3Orders.find((o) => o.idempotencyKey === key);
        if (existingReplay && cartItems.length === 0) {
          return { nextDb: root, result: { ok: true, order: existingReplay, idempotentReplay: true } };
        }
        const quoteInputs = cartItems.map((ci) => ({
          id: ci.id,
          itemType: mapCartKindToCanonicalType(ci.kind),
          venueId: ci.venueId,
          businessUnitId: ci.businessUnitId,
          refId: ci.refId,
          title: ci.title,
          quantity: ci.quantity,
          clientUnitPriceVnd: ci.unitPriceVnd,
          scheduledStartAt: ci.scheduledStartAt,
          participantName: ci.participantName,
        }));

        const orch = orchestrateV3Order(
          {
            items: quoteInputs,
            customerName: input.customerName,
            customerPhone: input.customerPhone,
            customerEmail: input.customerEmail,
            customerGroup: input.customerGroup,
            voucherCode: input.voucherCode,
            referralCode: input.referralCode,
            isGuestCheckout: input.isGuestCheckout,
            idempotencyKey: key,
            mode: input.mode,
            simulateSupplierRejectVenueIds: input.simulateSupplierRejectVenueIds,
            collectAdvanceNow: input.collectAdvanceNow,
            collectSecurityDepositNow: input.collectSecurityDepositNow,
          },
          { ...ms, release03: r3 }
        );

        if (!orch.ok || !orch.order) {
          return {
            nextDb: root,
            result: { ok: false, error: orch.issues.map((i) => i.message).join(' ') || 'Checkout rejected.' },
          };
        }

        if (orch.idempotentReplay) {
          return { nextDb: root, result: { ok: true, order: orch.order, idempotentReplay: true } };
        }

        // Affiliate attribution on confirmed supplier orders
        let nextLinks = r3.affiliateLinks;
        const nextAttrs = [...r3.affiliateAttributions];
        if (input.referralCode && input.mode === 'CONFIRM') {
          for (const so of orch.order.supplierOrders) {
            const attrRes = attributeAffiliateOrder({
              referralCode: input.referralCode,
              orderId: orch.order.id,
              orderStatus: so.status,
              venueId: so.venueId,
              grossOrderVnd: so.netTotalVnd,
              links: nextLinks,
              existingAttributions: nextAttrs,
            });
            nextLinks = attrRes.updatedLinks;
            if (attrRes.attribution && !nextAttrs.some((a) => a.idempotencyKey === attrRes.attribution!.idempotencyKey)) {
              nextAttrs.unshift(attrRes.attribution);
            }
          }
        }

        const jrn = createJournalEntry({
          idempotencyKey: key,
          operation: `V3_CHECKOUT_${input.mode}`,
          entityType: 'V3_ORDER',
          entityId: orch.order.id,
          revisionBefore: rev,
          revisionAfter: rev + 1,
          actorName: input.customerName,
          status: 'COMMITTED',
          summary: `${orch.order.orderNumber} (${orch.order.status}) — ${orch.order.supplierOrders.length} venue(s), ${orch.order.grandNetTotalVnd.toLocaleString('en-US')} VND.`,
        });

        const baseRoot = {
          ...root,
          multiService: {
            ...ms,
            cartItems: input.mode === 'QUOTE' ? ms.cartItems : [],
            bookings: [...orch.createdBookings, ...ms.bookings],
            journal: [jrn, ...(ms.journal ?? [])],
            release03: {
              ...r3,
              v3Orders: [orch.order, ...r3.v3Orders],
              canonicalLedger: [...orch.ledgerEntries, ...r3.canonicalLedger],
              affiliateLinks: nextLinks,
              affiliateAttributions: nextAttrs,
            },
            release04: {
              ...r4,
              customerNotifications: [
                {
                  id: createStableId('cn'),
                  customerName: input.customerName,
                  title: `${input.mode}: ${orch.order.orderNumber}`,
                  message: `Order status: ${orch.order.status}. ${orch.order.supplierOrders.length} venue(s).`,
                  kind: 'BOOKING' as const,
                  read: false,
                  createdAt: new Date().toISOString(),
                },
                ...r4.customerNotifications,
              ],
            },
          },
        };

        // Release 04 Phase 01: Execute real domain adapters for CONFIRM / HOLD
        const adaptedRoot =
          input.mode === 'CONFIRM' || input.mode === 'HOLD'
            ? executeAdaptersForOrderV4(baseRoot, orch.order, input.mode).db
            : baseRoot;

        return { nextDb: adaptedRoot, result: { ok: true, order: orch.order, idempotentReplay: orch.idempotentReplay } };
      });
      if (tx.ok) {
        const refreshed = await loadDemoDatabase();
        set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
      }
      return tx.result ?? { ok: false, error: tx.error };
    },

    confirmHeldOrderV3: async (orderId, actorName = 'Customer / Desk') => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const order = r3.v3Orders.find((o) => o.id === orderId);
        if (!order) return { nextMs: ms, result: { ok: false, error: 'Order not found.' } };
        const res = confirmHeldV3Order(order, r3.canonicalLedger, actorName);
        if (!res.ok || !res.order) {
          return { nextMs: ms, result: { ok: false, error: res.issue?.message ?? 'Cannot confirm hold.' } };
        }
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === orderId ? res.order! : o)),
              canonicalLedger: [...res.ledgerEntries, ...r3.canonicalLedger],
            },
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    expireHoldsV3: async () => {
      const tx = await commitMs<{ expiredCount: number }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const res = expireOverdueV3Holds(r3.v3Orders);
        return {
          nextMs: { ...ms, release03: { ...r3, v3Orders: res.orders } },
          result: { expiredCount: res.expiredCount },
        };
      });
      return tx.result ?? { expiredCount: 0 };
    },

    fulfillOrderLineV3: async (orderId, lineId, actorName = 'Operations Staff', actorRole = 'EMPLOYEE') => {
      const perm = assertPermissionV4(actorRole, 'COMPLETE_SERVICE');
      if (!perm.ok) return { ok: false, error: perm.error };
      const tx = await runSerializedDbTransaction<{ ok: boolean; error?: string }>((root) => {
        const ms = root.multiService;
        if (!ms) return { nextDb: root, result: { ok: false, error: 'Database not ready.' } };
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const order = r3.v3Orders.find((o) => o.id === orderId);
        if (!order) return { nextDb: root, result: { ok: false, error: 'Order not found.' } };
        const res = fulfillV3OrderLine(order, lineId, r3.canonicalLedger, actorName);
        if (!res.ok || !res.order) return { nextDb: root, result: { ok: false, error: res.error } };
        const updatedRoot = {
          ...root,
          multiService: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === orderId ? res.order! : o)),
              canonicalLedger: [...res.ledgerEntries, ...r3.canonicalLedger],
            },
          },
        };
        return {
          nextDb: transitionAdapterRecordsForLineV4(updatedRoot, orderId, lineId, 'FULFILL', undefined, {
            role: 'EMPLOYEE',
            id: actorName,
          }),
          result: { ok: true },
        };
      });
      if (tx.ok) {
        const refreshed = await loadDemoDatabase();
        set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
      }
      return tx.result ?? { ok: false, error: tx.error };
    },

    refundOrderLineV3: async (input) => {
      const perm = assertPermissionV4(input.actorRole ?? 'FINANCE', 'APPROVE_REFUND');
      if (!perm.ok) return { ok: false, error: perm.error };
      const key = input.idempotencyKey || createStableId('idem-ref');
      const tx = await runSerializedDbTransaction<{ ok: boolean; error?: string }>((root) => {
        const ms = root.multiService;
        if (!ms) return { nextDb: root, result: { ok: false, error: 'Database not ready.' } };
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const order = r3.v3Orders.find((o) => o.id === input.orderId);
        if (!order) return { nextDb: root, result: { ok: false, error: 'Order not found.' } };
        const res = refundV3OrderLine({
          order,
          lineId: input.lineId,
          amountVnd: input.amountVnd,
          securityDepositRefundVnd: input.securityDepositRefundVnd,
          reason: input.reason,
          actorName: input.actorName ?? 'Finance Officer',
          idempotencyKey: key,
          existingLedger: r3.canonicalLedger,
        });
        if (!res.ok || !res.order) return { nextDb: root, result: { ok: false, error: res.error } };
        const affRev =
          res.order.status === 'REFUNDED' || res.order.status === 'CANCELLED'
            ? reverseAffiliateAttributionForOrder(order.id, r3.affiliateAttributions)
            : { nextAttributions: r3.affiliateAttributions };
        const updatedRoot = {
          ...root,
          multiService: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === input.orderId ? res.order! : o)),
              canonicalLedger: [...res.ledgerEntries, ...r3.canonicalLedger],
              affiliateAttributions: affRev.nextAttributions,
            },
          },
        };
        return {
          nextDb: transitionAdapterRecordsForLineV4(updatedRoot, input.orderId, input.lineId, 'REFUND', undefined, {
            role: 'FINANCE',
            id: input.actorName ?? 'finance-ops',
          }),
          result: { ok: true },
        };
      });
      if (tx.ok) {
        const refreshed = await loadDemoDatabase();
        set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
      }
      return tx.result ?? { ok: false, error: tx.error };
    },

    recordPaymentV4: async (input) => {
      const perm = assertPermissionV4(input.actorRole ?? 'CUSTOMER', 'SIMULATE_CUSTOMER_PAYMENT');
      if (!perm.ok) return { ok: false, error: perm.error };
      const key = input.idempotencyKey || createStableId('idem-pay');
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const order = r3.v3Orders.find((o) => o.id === input.orderId);
        if (!order) return { nextMs: ms, result: { ok: false, error: 'Order not found.' } };
        const res = recordSimulatedPaymentV4({
          order,
          lineId: input.lineId,
          amountVnd: input.amountVnd,
          securityDepositVnd: input.securityDepositVnd,
          actorName: input.actorName ?? 'Customer (DEMO)',
          idempotencyKey: key,
          existingLedger: r3.canonicalLedger,
        });
        if (!res.ok || !res.order) return { nextMs: ms, result: { ok: false, error: res.error } };
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === input.orderId ? res.order! : o)),
              canonicalLedger: [...res.ledgerEntries, ...r3.canonicalLedger],
            },
            release04: {
              ...r4,
              customerNotifications: [
                {
                  id: createStableId('cn'),
                  customerName: order.customerName,
                  title: `Simulated payment: ${order.orderNumber}`,
                  message: `Recorded ${Math.round(input.amountVnd).toLocaleString('en-US')} VND (DEMO only, no real charge).`,
                  kind: 'PAYMENT',
                  read: false,
                  createdAt: new Date().toISOString(),
                },
                ...r4.customerNotifications,
              ],
            },
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    cancelOrderLineV4: async (orderId, lineId, reason, actorName = 'Customer / Desk') => {
      const tx = await runSerializedDbTransaction<{ ok: boolean; error?: string }>((root) => {
        const ms = root.multiService;
        if (!ms) return { nextDb: root, result: { ok: false, error: 'Database not ready.' } };
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const order = r3.v3Orders.find((o) => o.id === orderId);
        if (!order) return { nextDb: root, result: { ok: false, error: 'Order not found.' } };
        const res = cancelV3OrderLine({ order, lineId, reason, actorName, existingLedger: r3.canonicalLedger });
        if (!res.ok || !res.order) return { nextDb: root, result: { ok: false, error: res.error } };
        const updatedRoot = {
          ...root,
          multiService: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === orderId ? res.order! : o)),
              canonicalLedger: [...res.ledgerEntries, ...r3.canonicalLedger],
            },
          },
        };
        return {
          nextDb: transitionAdapterRecordsForLineV4(updatedRoot, orderId, lineId, 'CANCEL', undefined, {
            role: 'MANAGER',
            id: actorName,
          }),
          result: { ok: true },
        };
      });
      if (tx.ok) {
        const refreshed = await loadDemoDatabase();
        set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
      }
      return tx.result ?? { ok: false, error: tx.error };
    },

    submitRefundRequestV4: async (input) => {
      const tx = await commitMs<{ ok: boolean; request?: RefundRequestV4; error?: string }>((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const req: RefundRequestV4 = {
          ...input,
          id: createStableId('rfr'),
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        };
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              refundRequests: [req, ...r4.refundRequests],
              customerNotifications: [
                {
                  id: createStableId('cn'),
                  customerName: input.customerName,
                  title: 'Refund request submitted',
                  message: `Request for ${input.requestedAmountVnd.toLocaleString('en-US')} VND is awaiting Manager/Finance review.`,
                  kind: 'REFUND',
                  read: false,
                  createdAt: req.createdAt,
                },
                ...r4.customerNotifications,
              ],
            },
          },
          result: { ok: true, request: req },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    decideRefundRequestV4: async ({ requestId, decision, actorName, actorRole, note }) => {
      const perm = assertPermissionV4(actorRole, 'APPROVE_REFUND');
      if (!perm.ok) return { ok: false, error: perm.error };
      const tx = await runSerializedDbTransaction<{ ok: boolean; error?: string }>((root) => {
        const ms = root.multiService;
        if (!ms) return { nextDb: root, result: { ok: false, error: 'Database not ready.' } };
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const req = r4.refundRequests.find((r) => r.id === requestId);
        if (!req || req.status !== 'PENDING') return { nextDb: root, result: { ok: false, error: 'Pending refund request not found.' } };
        const now = new Date().toISOString();
        if (decision === 'REJECTED') {
          return {
            nextDb: {
              ...root,
              multiService: {
                ...ms,
                release04: {
                  ...r4,
                  refundRequests: r4.refundRequests.map((r) =>
                    r.id === requestId ? { ...r, status: 'REJECTED', decidedBy: actorName, decidedAt: now, decisionNote: note } : r
                  ),
                },
              },
            },
            result: { ok: true },
          };
        }
        const order = r3.v3Orders.find((o) => o.id === req.orderId);
        if (!order) return { nextDb: root, result: { ok: false, error: 'Linked order not found.' } };
        const refRes = refundV3OrderLine({
          order,
          lineId: req.lineId,
          amountVnd: req.requestedAmountVnd,
          securityDepositRefundVnd: req.requestedSecurityDepositVnd,
          reason: req.reason,
          actorName,
          idempotencyKey: `rfr-${requestId}`,
          existingLedger: r3.canonicalLedger,
          nowIso: now,
        });
        if (!refRes.ok || !refRes.order) return { nextDb: root, result: { ok: false, error: refRes.error } };
        const updatedRoot = {
          ...root,
          multiService: {
            ...ms,
            release03: {
              ...r3,
              v3Orders: r3.v3Orders.map((o) => (o.id === req.orderId ? refRes.order! : o)),
              canonicalLedger: [...refRes.ledgerEntries, ...r3.canonicalLedger],
            },
            release04: {
              ...r4,
              refundRequests: r4.refundRequests.map((r) =>
                r.id === requestId ? { ...r, status: 'APPROVED' as const, decidedBy: actorName, decidedAt: now, decisionNote: note } : r
              ),
              customerNotifications: [
                {
                  id: createStableId('cn'),
                  customerName: req.customerName,
                  title: 'Refund approved (DEMO)',
                  message: `${req.requestedAmountVnd.toLocaleString('en-US')} VND approved by ${actorName}.`,
                  kind: 'REFUND' as const,
                  read: false,
                  createdAt: now,
                },
                ...r4.customerNotifications,
              ],
            },
          },
        };
        return {
          nextDb: transitionAdapterRecordsForLineV4(updatedRoot, req.orderId, req.lineId, 'REFUND', now, {
            role: 'FINANCE',
            id: actorName,
          }),
          result: { ok: true },
        };
      });
      if (tx.ok) {
        const refreshed = await loadDemoDatabase();
        set({ ms: refreshed.multiService ?? null, lastRevision: tx.revision });
      }
      return tx.result ?? { ok: false, error: tx.error };
    },

    markCustomerNotificationReadV4: async (notifId) => {
      await commitMs((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              customerNotifications: r4.customerNotifications.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
            },
          },
          result: undefined,
        };
      });
    },

    switchDemoAccountV4: async (accountId) => {
      const acct = DEMO_CUSTOMER_ACCOUNTS.find((a) => a.id === accountId);
      if (!acct) return;
      await commitMs((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        return {
          nextMs: {
            ...ms,
            release04: { ...r4, activeDemoAccountId: acct.id, demoCustomerEmail: acct.email },
          },
          result: undefined,
        };
      });
    },

    trackRecentlyViewedV4: async (venueId) => {
      await commitMs((ms) => {
        const venue = ms.venues.find((v) => v.id === venueId);
        if (!venue) return { nextMs: ms, result: undefined };
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const filtered = r4.recentlyViewed.filter((x) => x.venueId !== venueId);
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              recentlyViewed: [{ venueId: venue.id, venueName: venue.name, city: venue.city, viewedAt: new Date().toISOString() }, ...filtered].slice(0, 8),
            },
          },
          result: undefined,
        };
      });
    },

    submitReviewV4: async (input) => {
      if (!input.comment.trim() || input.rating < 1 || input.rating > 5) {
        return { ok: false, error: 'Please provide a rating (1–5) and comment.' };
      }
      await commitMs((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              reviews: [{ ...input, id: createStableId('rev'), createdAt: new Date().toISOString() }, ...r4.reviews],
            },
          },
          result: undefined,
        };
      });
      return { ok: true };
    },

    submitPartnerLeadV4: async (input) => {
      const tx = await commitMs<PartnerLeadV4>((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const lead: PartnerLeadV4 = {
          ...input,
          id: createStableId('pld'),
          status: 'NEW',
          createdAt: new Date().toISOString(),
        };
        return {
          nextMs: { ...ms, release04: { ...r4, partnerLeads: [lead, ...r4.partnerLeads] } },
          result: lead,
        };
      });
      return tx.result ?? null;
    },

    saveStudioSnapshotV4: async (venueId, label) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const cfg = r3.storefrontConfigs.find((c) => c.venueId === venueId);
        if (!cfg) return { nextMs: ms, result: { ok: false, error: 'Storefront config not found.' } };
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              studioSnapshots: [
                { id: createStableId('snp'), venueId, label: label || 'Manual snapshot', savedAt: new Date().toISOString(), snapshot: JSON.parse(JSON.stringify(cfg)) },
                ...r4.studioSnapshots,
              ].slice(0, 15),
            },
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    restoreStudioSnapshotV4: async (snapshotId) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        const snap = r4.studioSnapshots.find((s) => s.id === snapshotId);
        if (!snap) return { nextMs: ms, result: { ok: false, error: 'Snapshot not found.' } };
        const others = r3.storefrontConfigs.filter((c) => c.venueId !== snap.venueId);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              storefrontConfigs: [{ ...snap.snapshot, updatedAt: new Date().toISOString() }, ...others],
            },
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    saveStudioLogoV4: async (venueId, dataUrl) => {
      if (dataUrl.length > 350000) {
        return { ok: false, error: 'Image too large for local DEMO persistence (max ~250KB).' };
      }
      await commitMs((ms) => {
        const r4 = ms.release04 ?? buildDefaultRelease04Slice();
        return {
          nextMs: {
            ...ms,
            release04: {
              ...r4,
              studioMediaDataUrls: { ...r4.studioMediaDataUrls, [venueId]: dataUrl },
            },
          },
          result: undefined,
        };
      });
      return { ok: true };
    },

    saveStorefrontConfigV3: async (config) => {
      const tx = await commitMs<{ ok: boolean; error?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const normSlug = config.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        if (!normSlug) return { nextMs: ms, result: { ok: false, error: 'Storefront slug cannot be empty.' } };
        const slugCollision = r3.storefrontConfigs.find((c) => c.slug === normSlug && c.venueId !== config.venueId);
        if (slugCollision) {
          return { nextMs: ms, result: { ok: false, error: `Slug "${normSlug}" is already assigned to another venue.` } };
        }
        const saved: StorefrontCustomization = { ...config, slug: normSlug, updatedAt: new Date().toISOString() };
        const others = r3.storefrontConfigs.filter((c) => c.venueId !== config.venueId);
        return {
          nextMs: {
            ...ms,
            venues: ms.venues.map((v) => (v.id === config.venueId ? { ...v, published: config.published && !config.draft } : v)),
            release03: { ...r3, storefrontConfigs: [saved, ...others] },
          },
          result: { ok: true },
        };
      });
      return tx.result ?? { ok: false, error: tx.error };
    },

    importCatalogBatchV3: async (venueId, format, rows) => {
      const tx = await commitMs<{ ok: boolean; importedCount: number; batchId?: string }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const res = commitCatalogImportBatch({ ms, venueId, format, rows, skipDuplicates: true });
        return {
          nextMs: {
            ...ms,
            services: res.nextServices,
            businessUnits: res.nextUnits,
            release03: { ...r3, importBatches: [res.batch, ...r3.importBatches] },
          },
          result: { ok: true, importedCount: res.importedCount, batchId: res.batch.id },
        };
      });
      return tx.result ?? { ok: false, importedCount: 0 };
    },

    rollbackImportBatchV3: async (batchId) => {
      const tx = await commitMs<{ ok: boolean; removedCount: number }>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const batch = r3.importBatches.find((b) => b.id === batchId);
        if (!batch) return { nextMs: ms, result: { ok: false, removedCount: 0 } };
        const res = rollbackCatalogImportBatch(ms.services, batch);
        return {
          nextMs: {
            ...ms,
            services: res.nextServices,
            release03: {
              ...r3,
              importBatches: r3.importBatches.map((b) => (b.id === batchId ? res.nextBatch : b)),
            },
          },
          result: { ok: true, removedCount: res.removedCount },
        };
      });
      return tx.result ?? { ok: false, removedCount: 0 };
    },

    toggleSavedVenueV3: async (venueId) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const has = r3.savedVenueIds.includes(venueId);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              savedVenueIds: has ? r3.savedVenueIds.filter((id) => id !== venueId) : [...r3.savedVenueIds, venueId],
            },
          },
          result: undefined,
        };
      });
    },

    toggleFavoriteServiceV3: async (serviceId) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const has = r3.favoriteServiceIds.includes(serviceId);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              favoriteServiceIds: has ? r3.favoriteServiceIds.filter((id) => id !== serviceId) : [...r3.favoriteServiceIds, serviceId],
            },
          },
          result: undefined,
        };
      });
    },

    submitSupportRequestV3: async (input) => {
      const tx = await commitMs<CustomerSupportRequest>((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const req: CustomerSupportRequest = {
          ...input,
          id: createStableId('sup'),
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        };
        return {
          nextMs: { ...ms, release03: { ...r3, supportRequests: [req, ...r3.supportRequests] } },
          result: req,
        };
      });
      return tx.result ?? null;
    },

    updateSupportRequestStatusV3: async (id, status) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              supportRequests: r3.supportRequests.map((s) => (s.id === id ? { ...s, status } : s)),
            },
          },
          result: undefined,
        };
      });
    },

    changeSubscriptionPlanV3: async (planCode, billingCycle) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        const nextSub = transitionSimulatedSubscription(r3.subscription, planCode, billingCycle);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              subscription: nextSub,
              adminAuditLogs: [
                {
                  id: createStableId('adm'),
                  at: new Date().toISOString(),
                  actor: 'Owner (DEMO)',
                  role: 'OWNER',
                  action: 'CHANGE_PLAN_SIMULATED',
                  target: planCode,
                  summary: `Simulated subscription changed to ${planCode} (${nextSub.billingCycle}).`,
                },
                ...r3.adminAuditLogs,
              ],
            },
          },
          result: undefined,
        };
      });
    },

    toggleFeatureFlagV3: async (flag) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        return {
          nextMs: {
            ...ms,
            release03: {
              ...r3,
              featureFlags: {
                ...r3.featureFlags,
                [flag]: !r3.featureFlags[flag],
                realPaymentsLockedFalse: false,
                realNotificationsLockedFalse: false,
              },
            },
          },
          result: undefined,
        };
      });
    },

    moderateStorefrontV3: async (venueId, status) => {
      await commitMs((ms) => {
        const r3 = ms.release03 ?? buildDefaultRelease03Slice(ms);
        return {
          nextMs: {
            ...ms,
            venues: ms.venues.map((v) =>
              v.id === venueId ? { ...v, published: status === 'APPROVED' ? v.published : false } : v
            ),
            release03: {
              ...r3,
              storefrontConfigs: r3.storefrontConfigs.map((c) =>
                c.venueId === venueId ? { ...c, moderationStatus: status, published: status === 'APPROVED' ? c.published : false } : c
              ),
              adminAuditLogs: [
                {
                  id: createStableId('adm'),
                  at: new Date().toISOString(),
                  actor: 'Platform Super Admin (DEMO)',
                  role: 'PLATFORM_ADMIN',
                  action: 'MODERATE_STOREFRONT',
                  target: venueId,
                  summary: `Storefront moderation status set to ${status}.`,
                },
                ...r3.adminAuditLogs,
              ],
            },
          },
          result: undefined,
        };
      });
    },
  };
});
