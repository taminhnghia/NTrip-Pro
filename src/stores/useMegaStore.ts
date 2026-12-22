import { create } from 'zustand';
import { megaRepository } from '../repositories/megaRepository';
import {
  addEntryToCashierShift,
  appendDepositEntry,
  applySupplierInboxAction,
  buildIndependentGuestAccount,
  closeCashierShift,
  createJournalEntry,
} from '../services/phase01Service';
import {
  buildSafeQrEntry,
  collectLuggageWithClaimCode,
  revokeAndRotateQr,
  transitionServiceRequest,
} from '../services/phase02Service';
import {
  issueEquipmentRental,
  recordAssetMaintenance,
  returnEquipmentItems,
} from '../services/phase03Service';
import {
  issueAttractionTicket,
  redeemAttractionTicket,
  reserveSeatsOnDeparture,
  transitionDispatchStatus,
} from '../services/phase04_05Service';
import {
  advanceKdsLineStatus,
  appendMinibarConsumption,
  computePosTotals,
  deductPosOrderInventoryIdempotent,
  receivePurchaseOrderLines,
} from '../services/phase06Service';
import { resolveApprovalRequest } from '../services/phase07Service';
import {
  advanceSalesOpportunity,
  earnLoyaltyPointsIdempotent,
  mergeCustomerProfiles,
  simulateCampaignSend,
} from '../services/phase08Service';
import type {
  AuditEvent,
  DepositTxnKind,
  DispatchStatus,
  EquipmentCondition,
  KdsStatus,
  LuggageFeeMode,
  MegaReleaseDatabase,
  PosOrder,
  PosOrderType,
  QrLocationKind,
  SalesStage,
  ServiceRequestStatus,
  SupplierInboxRequest,
} from '../types/mega';

interface MegaStoreState {
  mega: MegaReleaseDatabase | null;
  loading: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;

  // Phase 01
  supplierAction: (
    requestId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTEROFFER' | 'TIMEOUT' | 'REASSIGN' | 'CANCEL' | 'CONFIRM_DELIVERY' | 'CONFIRM_PICKUP',
    payload?: { offeredPriceVnd?: number; alternativeVehicleLabel?: string; note?: string; newPartnerId?: string; newPartnerName?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  recordDepositTxn: (input: {
    rentalId: string;
    propertyId: string;
    kind: DepositTxnKind;
    amountVnd: number;
    method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'WAIVER';
    authorizedBy: string;
    actorRole: string;
    note: string;
    idempotencyKey?: string;
    requiredDepositVnd?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  transferToIndependentAccount: (params: {
    sourceReservationId: string;
    guestName: string;
    guestPhone: string;
    propertyId: string;
    companyId: string;
    transferredServiceIds: string[];
    balanceDueVnd: number;
    depositHeldVnd: number;
  }) => Promise<void>;
  openShift: (propertyId: string, companyId: string, cashierId: string, cashierName: string, openingCashVnd: number) => Promise<void>;
  addShiftEntry: (shiftId: string, kind: 'CASH_SALE' | 'CASH_DEPOSIT_IN' | 'CASH_REFUND_OUT' | 'CASH_PAYOUT' | 'ADJUSTMENT', amountVnd: number, isCash: boolean, referenceId: string, note: string) => Promise<{ ok: boolean; error?: string }>;
  closeShift: (shiftId: string, actualCashVnd: number, approvedBy: string, note?: string) => Promise<{ ok: boolean; error?: string }>;

  // Phase 02
  createQrLocation: (propertyId: string, kind: QrLocationKind, label: string, locationCode: string) => Promise<void>;
  rotateQrLocation: (qrId: string) => Promise<void>;
  createServiceRequest: (input: {
    propertyId: string;
    companyId: string;
    guestName: string;
    roomNumber?: string;
    department: MegaReleaseDatabase['serviceRequests'][number]['department'];
    title: string;
    priority: MegaReleaseDatabase['serviceRequests'][number]['priority'];
    priceVnd?: number;
  }) => Promise<void>;
  updateServiceRequestStatus: (id: string, toStatus: ServiceRequestStatus, assignedTo?: string) => Promise<{ ok: boolean; error?: string }>;
  createLuggageTag: (input: {
    propertyId: string;
    companyId: string;
    guestName: string;
    guestPhone: string;
    pieces: number;
    itemType: string;
    color: string;
    shelfOrLocker: string;
    feeMode: LuggageFeeMode;
    unitRateVnd: number;
  }) => Promise<{ claimCode: string; tagNumber: string }>;
  collectLuggage: (id: string, claimCode: string, releasedBy: string) => Promise<{ ok: boolean; error?: string }>;

  // Phase 03
  issueEquipment: (rentalId: string) => Promise<{ ok: boolean; error?: string }>;
  returnEquipment: (rentalId: string, assetId: string, returnQty: number, damagedQty?: number) => Promise<{ ok: boolean; error?: string }>;
  logAssetMaintenance: (assetId: string, description: string, costVnd: number, conditionAfter: EquipmentCondition) => Promise<void>;

  // Phase 04 & 05
  issueTicket: (productId: string, guestName: string, validDate: string) => Promise<{ ok: boolean; ticketNumber?: string; error?: string }>;
  redeemTicket: (ticketId: string, staffName: string) => Promise<{ ok: boolean; error?: string }>;
  bookDepartureSeats: (departureId: string, seats: number) => Promise<{ ok: boolean; error?: string }>;
  updateDispatchStatus: (dispatchId: string, toStatus: DispatchStatus) => Promise<{ ok: boolean; error?: string }>;

  // Phase 06
  createPosOrder: (input: {
    propertyId: string;
    companyId: string;
    outletId: string;
    orderType: PosOrderType;
    tableId?: string;
    roomNumber?: string;
    guestName?: string;
    productId: string;
    quantity: number;
    paymentMethod?: PosOrder['paymentMethod'];
  }) => Promise<{ ok: boolean; order?: PosOrder; error?: string }>;
  advanceKdsLine: (orderId: string, lineId: string, nextStatus: KdsStatus) => Promise<void>;
  recordMinibar: (propertyId: string, roomNumber: string, productId: string, productName: string, quantity: number, unitPriceVnd: number, recordedBy: string, idempotencyKey: string) => Promise<{ ok: boolean; error?: string }>;
  deductOrderInventory: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  receivePoLine: (poId: string, skuId: string, qtyNow: number, actualUnitCostVnd: number) => Promise<{ ok: boolean; error?: string }>;

  // Phase 07
  decideApproval: (approvalId: string, decision: 'APPROVED' | 'REJECTED', approverName: string) => Promise<{ ok: boolean; error?: string }>;
  matchIntercompanyTxn: (txnId: string) => Promise<void>;

  // Phase 08
  mergeCustomers: (primaryId: string, duplicateId: string) => Promise<{ ok: boolean; error?: string }>;
  earnLoyalty: (customerId: string, eligibleAmountVnd: number, depositExcludedVnd: number, sourceRef: string) => Promise<{ ok: boolean; error?: string }>;
  triggerCampaignOutbox: (campaignId: string, customerId: string, sendHourLocal: number) => Promise<{ ok: boolean; status?: string }>;
  updateOpportunityStage: (oppId: string, stage: SalesStage) => Promise<void>;
}

function appendAudit(mega: MegaReleaseDatabase, event: Omit<AuditEvent, 'id' | 'timestamp'>): AuditEvent[] {
  return [
    { ...event, id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString() },
    ...mega.auditEvents,
  ].slice(0, 200);
}

export const useMegaStore = create<MegaStoreState>((set, get) => {
  const persist = async (next: MegaReleaseDatabase) => {
    set({ mega: next });
    await megaRepository.saveMega(next);
  };

  return {
    mega: null,
    loading: false,
    hydrated: false,

    hydrate: async () => {
      if (get().hydrated || get().loading) return;
      set({ loading: true });
      const loaded = await megaRepository.loadMega();
      set({ mega: loaded ?? null, loading: false, hydrated: true });
    },

    refresh: async () => {
      set({ loading: true });
      const loaded = await megaRepository.loadMega();
      set({ mega: loaded ?? null, loading: false, hydrated: true });
    },

    // Phase 01
    supplierAction: async (requestId, action, payload) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.supplierRequests.find((r) => r.id === requestId);
      if (!target) return { ok: false, error: 'Request not found.' };
      const res = applySupplierInboxAction(target, action, payload);
      if (!res.ok || !res.updated) return { ok: false, error: res.error };
      const supplierRequests = mega.supplierRequests.map((r) => (r.id === requestId ? (res.updated as SupplierInboxRequest) : r));
      await persist({
        ...mega,
        supplierRequests,
        auditEvents: appendAudit(mega, {
          actorId: 'staff',
          actorName: 'Partner Desk',
          actorRole: 'OPERATIONS',
          module: 'PHASE_01',
          entityType: 'SUPPLIER_REQUEST',
          entityId: requestId,
          action,
          summary: `Supplier request ${target.rentalNumber} -> ${res.updated.status}`,
        }),
      });
      return { ok: true };
    },

    recordDepositTxn: async (input) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const idempKey = input.idempotencyKey ?? `idem-dep-${input.rentalId}-${input.kind}-${Date.now()}`;
      const res = appendDepositEntry(mega.depositLedger, {
        ...input,
        idempotencyKey: idempKey,
        requiredDepositVnd: input.requiredDepositVnd ?? input.amountVnd,
      });
      if (!res.ok || !res.entry) return { ok: false, error: res.error };
      await persist({
        ...mega,
        depositLedger: [res.entry, ...mega.depositLedger],
        journal: [createJournalEntry(idempKey, `DEPOSIT_${input.kind}`, input.rentalId, `${input.amountVnd} VND`), ...mega.journal].slice(0, 200),
        auditEvents: appendAudit(mega, {
          actorId: 'staff',
          actorName: input.authorizedBy,
          actorRole: input.actorRole,
          module: 'PHASE_01',
          entityType: 'DEPOSIT_LEDGER',
          entityId: input.rentalId,
          action: input.kind,
          summary: `${input.kind} ${input.amountVnd.toLocaleString('en-US')} VND (${input.method})`,
        }),
      });
      return { ok: true };
    },

    transferToIndependentAccount: async (params) => {
      const mega = get().mega;
      if (!mega) return;
      const acct = buildIndependentGuestAccount(params);
      await persist({
        ...mega,
        independentAccounts: [acct, ...mega.independentAccounts],
        auditEvents: appendAudit(mega, {
          actorId: 'staff',
          actorName: 'Front Desk',
          actorRole: 'RECEPTION',
          module: 'PHASE_01',
          entityType: 'INDEPENDENT_ACCOUNT',
          entityId: acct.id,
          action: 'CHECKOUT_MODE_C',
          summary: `Transferred ${params.transferredServiceIds.length} active service(s) for ${params.guestName}`,
        }),
      });
    },

    openShift: async (propertyId, companyId, cashierId, cashierName, openingCashVnd) => {
      const mega = get().mega;
      if (!mega) return;
      const shift = {
        id: `shift-${Date.now()}`,
        shiftNumber: `SH-2026-${String(mega.cashierShifts.length + 1).padStart(3, '0')}`,
        companyId,
        propertyId,
        cashierId,
        cashierName,
        openingCashVnd: Math.round(openingCashVnd),
        expectedClosingCashVnd: Math.round(openingCashVnd),
        nonCashTotalVnd: 0,
        status: 'OPEN' as const,
        entries: [],
        openedAt: new Date().toISOString(),
      };
      await persist({ ...mega, cashierShifts: [shift, ...mega.cashierShifts] });
    },

    addShiftEntry: async (shiftId, kind, amountVnd, isCash, referenceId, note) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.cashierShifts.find((s) => s.id === shiftId);
      if (!target) return { ok: false, error: 'Shift not found.' };
      const res = addEntryToCashierShift(target, {
        idempotencyKey: `idem-sh-${shiftId}-${Date.now()}`,
        kind,
        amountVnd,
        referenceId,
        note,
        isCash,
      });
      if (!res.ok || !res.shift) return { ok: false, error: res.error };
      await persist({
        ...mega,
        cashierShifts: mega.cashierShifts.map((s) => (s.id === shiftId ? res.shift! : s)),
      });
      return { ok: true };
    },

    closeShift: async (shiftId, actualCashVnd, approvedBy, note) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.cashierShifts.find((s) => s.id === shiftId);
      if (!target) return { ok: false, error: 'Shift not found.' };
      const res = closeCashierShift(target, actualCashVnd, approvedBy, note);
      if (!res.ok || !res.shift) return { ok: false, error: res.error };
      await persist({
        ...mega,
        cashierShifts: mega.cashierShifts.map((s) => (s.id === shiftId ? res.shift! : s)),
      });
      return { ok: true };
    },

    // Phase 02
    createQrLocation: async (propertyId, kind, label, locationCode) => {
      const mega = get().mega;
      if (!mega) return;
      const entry = buildSafeQrEntry({ propertyId, kind, label, locationCode });
      await persist({ ...mega, qrLocations: [entry, ...mega.qrLocations] });
    },

    rotateQrLocation: async (qrId) => {
      const mega = get().mega;
      if (!mega) return;
      const qrLocations = mega.qrLocations.map((q) => (q.id === qrId ? revokeAndRotateQr(q) : q));
      await persist({ ...mega, qrLocations });
    },

    createServiceRequest: async (input) => {
      const mega = get().mega;
      if (!mega) return;
      const rec = {
        id: `sr-${Date.now()}`,
        requestNumber: `SR-${String(2026001 + mega.serviceRequests.length)}`,
        propertyId: input.propertyId,
        companyId: input.companyId,
        roomNumber: input.roomNumber,
        guestName: input.guestName,
        department: input.department,
        serviceType: input.department,
        title: input.title,
        priority: input.priority,
        status: 'NEW' as const,
        estimatedMinutes: 20,
        priceVnd: Math.round(input.priceVnd ?? 0),
        createdAt: new Date().toISOString(),
      };
      await persist({ ...mega, serviceRequests: [rec, ...mega.serviceRequests] });
    },

    updateServiceRequestStatus: async (id, toStatus, assignedTo) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.serviceRequests.find((s) => s.id === id);
      if (!target) return { ok: false, error: 'Request not found.' };
      const res = transitionServiceRequest(target, toStatus, assignedTo);
      if (!res.ok || !res.updated) return { ok: false, error: res.error };
      await persist({
        ...mega,
        serviceRequests: mega.serviceRequests.map((s) => (s.id === id ? res.updated! : s)),
      });
      return { ok: true };
    },

    createLuggageTag: async (input) => {
      const mega = get().mega;
      const tagNumber = `TAG-${String(1001 + (mega?.luggageRecords.length ?? 0))}`;
      const claimCode = `C${String(Math.floor(1000 + Math.random() * 8999))}`;
      if (!mega) return { claimCode, tagNumber };
      const rec = {
        id: `lug-${Date.now()}`,
        tagNumber,
        claimCode,
        propertyId: input.propertyId,
        companyId: input.companyId,
        customerKind: 'CHECKED_OUT_GUEST' as const,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        pieces: input.pieces,
        itemType: input.itemType,
        description: 'Ghi nhận tại quầy lễ tân',
        color: input.color,
        storageLocation: 'Phòng Hành Lý A',
        shelfOrLocker: input.shelfOrLocker,
        receivedAt: new Date().toISOString(),
        expectedCollectionAt: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
        receivedBy: 'Front Desk',
        feeMode: input.feeMode,
        unitRateVnd: Math.round(input.unitRateVnd),
        totalFeeVnd: Math.round(input.unitRateVnd) * input.pieces,
        status: 'STORED' as const,
        postedToFolio: false,
      };
      await persist({ ...mega, luggageRecords: [rec, ...mega.luggageRecords] });
      return { claimCode, tagNumber };
    },

    collectLuggage: async (id, claimCode, releasedBy) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.luggageRecords.find((l) => l.id === id);
      if (!target) return { ok: false, error: 'Luggage record not found.' };
      const res = collectLuggageWithClaimCode(target, claimCode, releasedBy);
      if (!res.ok || !res.updated) return { ok: false, error: res.error };
      await persist({
        ...mega,
        luggageRecords: mega.luggageRecords.map((l) => (l.id === id ? res.updated! : l)),
      });
      return { ok: true };
    },

    // Phase 03
    issueEquipment: async (rentalId) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.equipmentRentals.find((r) => r.id === rentalId);
      if (!target) return { ok: false, error: 'Equipment rental not found.' };
      const res = issueEquipmentRental(mega.equipmentAssets, target);
      if (!res.ok || !res.nextAssets || !res.nextRental) return { ok: false, error: res.error };
      await persist({
        ...mega,
        equipmentAssets: res.nextAssets,
        equipmentRentals: mega.equipmentRentals.map((r) => (r.id === rentalId ? res.nextRental! : r)),
      });
      return { ok: true };
    },

    returnEquipment: async (rentalId, assetId, returnQty, damagedQty = 0) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.equipmentRentals.find((r) => r.id === rentalId);
      if (!target) return { ok: false, error: 'Equipment rental not found.' };
      try {
        const res = returnEquipmentItems(mega.equipmentAssets, target, [{ assetId, returnQty, damagedQty }]);
        if (!res.ok || !res.nextAssets || !res.nextRental) return { ok: false, error: res.error };
        await persist({
          ...mega,
          equipmentAssets: res.nextAssets,
          equipmentRentals: mega.equipmentRentals.map((r) => (r.id === rentalId ? res.nextRental! : r)),
        });
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'Return failed.' };
      }
    },

    logAssetMaintenance: async (assetId, description, costVnd, conditionAfter) => {
      const mega = get().mega;
      if (!mega) return;
      const asset = mega.equipmentAssets.find((a) => a.id === assetId);
      if (!asset) return;
      const { nextAsset, log } = recordAssetMaintenance(asset, description, costVnd, conditionAfter);
      await persist({
        ...mega,
        equipmentAssets: mega.equipmentAssets.map((a) => (a.id === assetId ? nextAsset : a)),
        assetMaintenanceLogs: [log, ...mega.assetMaintenanceLogs],
      });
    },

    // Phase 04 & 05
    issueTicket: async (productId, guestName, validDate) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const prod = mega.attractionProducts.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Ticket product not found.' };
      const count = mega.issuedTickets.filter((t) => t.productId === productId && t.validDate === validDate).length;
      const res = issueAttractionTicket({ product: prod, guestName, validDate, alreadyIssuedForDate: count });
      if (!res.ok || !res.ticket) return { ok: false, error: res.error };
      await persist({ ...mega, issuedTickets: [res.ticket, ...mega.issuedTickets] });
      return { ok: true, ticketNumber: res.ticket.ticketNumber };
    },

    redeemTicket: async (ticketId, staffName) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.issuedTickets.find((t) => t.id === ticketId);
      if (!target) return { ok: false, error: 'Ticket not found.' };
      const res = redeemAttractionTicket(target, staffName);
      if (!res.ok || !res.ticket) return { ok: false, error: res.error };
      await persist({
        ...mega,
        issuedTickets: mega.issuedTickets.map((t) => (t.id === ticketId ? res.ticket! : t)),
      });
      return { ok: true };
    },

    bookDepartureSeats: async (departureId, seats) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.departures.find((d) => d.id === departureId);
      if (!target) return { ok: false, error: 'Departure not found.' };
      const res = reserveSeatsOnDeparture(target, seats);
      if (!res.ok || !res.departure) return { ok: false, error: res.error };
      await persist({
        ...mega,
        departures: mega.departures.map((d) => (d.id === departureId ? res.departure! : d)),
      });
      return { ok: true };
    },

    updateDispatchStatus: async (dispatchId, toStatus) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const target = mega.dispatches.find((d) => d.id === dispatchId);
      if (!target) return { ok: false, error: 'Dispatch not found.' };
      const res = transitionDispatchStatus(target, toStatus);
      if (!res.ok || !res.updated) return { ok: false, error: res.error };
      await persist({
        ...mega,
        dispatches: mega.dispatches.map((d) => (d.id === dispatchId ? res.updated! : d)),
      });
      return { ok: true };
    },

    // Phase 06
    createPosOrder: async (input) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const product = mega.posProducts.find((p) => p.id === input.productId);
      if (!product) return { ok: false, error: 'Product not found.' };
      const qty = Math.max(1, Math.round(input.quantity));
      const lineTotal = product.sellingPriceVnd * qty;
      const lines = [
        {
          id: `pl-${Date.now()}`,
          productId: product.id,
          name: product.name,
          quantity: qty,
          unitPriceVnd: product.sellingPriceVnd,
          modifierTotalVnd: 0,
          lineTotalVnd: lineTotal,
          kdsStation: product.kdsStation,
          kdsStatus: 'NEW' as const,
        },
      ];
      const totals = computePosTotals(lines);
      const order: PosOrder = {
        id: `pord-${Date.now()}`,
        orderNumber: `POS-${String(20260001 + mega.posOrders.length)}`,
        idempotencyKey: `idem-pos-${Date.now()}`,
        propertyId: input.propertyId,
        companyId: input.companyId,
        outletId: input.outletId,
        orderType: input.orderType,
        tableId: input.tableId,
        roomNumber: input.roomNumber,
        guestName: input.guestName,
        lines,
        ...totals,
        paidVnd: input.paymentMethod ? totals.totalVnd : 0,
        paymentMethod: input.paymentMethod,
        status: input.paymentMethod ? 'PAID' : 'OPEN',
        inventoryDeducted: false,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...mega, posOrders: [order, ...mega.posOrders] });
      return { ok: true, order };
    },

    advanceKdsLine: async (orderId, lineId, nextStatus) => {
      const mega = get().mega;
      if (!mega) return;
      const posOrders = mega.posOrders.map((o) => (o.id === orderId ? advanceKdsLineStatus(o, lineId, nextStatus) : o));
      await persist({ ...mega, posOrders });
    },

    recordMinibar: async (propertyId, roomNumber, productId, productName, quantity, unitPriceVnd, recordedBy, idempotencyKey) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const res = appendMinibarConsumption(mega.minibarEntries, {
        id: `mb-${Date.now()}`,
        idempotencyKey,
        propertyId,
        roomNumber,
        productId,
        productName,
        quantity,
        unitPriceVnd,
        totalVnd: Math.round(quantity * unitPriceVnd),
        recordedBy,
        postedToFolio: true,
        createdAt: new Date().toISOString(),
      });
      if (!res.ok || !res.entries) return { ok: false, error: res.error };
      await persist({ ...mega, minibarEntries: res.entries });
      return { ok: true };
    },

    deductOrderInventory: async (orderId) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const order = mega.posOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'POS order not found.' };
      const res = deductPosOrderInventoryIdempotent({
        order,
        recipes: mega.recipes,
        skus: mega.inventorySkus,
        existingMovements: mega.inventoryMovements,
      });
      if (!res.ok || !res.order || !res.skus) return { ok: false, error: res.error };
      await persist({
        ...mega,
        posOrders: mega.posOrders.map((o) => (o.id === orderId ? res.order! : o)),
        inventorySkus: res.skus,
        inventoryMovements: [...(res.newMovements ?? []), ...mega.inventoryMovements],
      });
      return { ok: true };
    },

    receivePoLine: async (poId, skuId, qtyNow, actualUnitCostVnd) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const po = mega.purchaseOrders.find((p) => p.id === poId);
      if (!po) return { ok: false, error: 'PO not found.' };
      const res = receivePurchaseOrderLines(
        po,
        [{ skuId, qtyReceivedNow: qtyNow, actualUnitCostVnd, lotCode: `LOT-${Date.now().toString().slice(-4)}`, expiryDate: '2027-06-30' }],
        mega.inventorySkus,
      );
      if (!res.ok || !res.po || !res.skus) return { ok: false, error: res.error };
      await persist({
        ...mega,
        purchaseOrders: mega.purchaseOrders.map((p) => (p.id === poId ? res.po! : p)),
        inventorySkus: res.skus,
      });
      return { ok: true };
    },

    // Phase 07
    decideApproval: async (approvalId, decision, approverName) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const req = mega.approvals.find((a) => a.id === approvalId);
      if (!req) return { ok: false, error: 'Approval request not found.' };
      const res = resolveApprovalRequest(req, decision, approverName);
      if (!res.ok || !res.updated) return { ok: false, error: res.error };
      await persist({
        ...mega,
        approvals: mega.approvals.map((a) => (a.id === approvalId ? res.updated! : a)),
      });
      return { ok: true };
    },

    matchIntercompanyTxn: async (txnId) => {
      const mega = get().mega;
      if (!mega) return;
      await persist({
        ...mega,
        intercompanyTxns: mega.intercompanyTxns.map((t) =>
          t.id === txnId ? { ...t, matchedSeller: true, matchedBuyer: true, status: 'MATCHED' as const } : t,
        ),
      });
    },

    // Phase 08
    mergeCustomers: async (primaryId, duplicateId) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const p = mega.customers360.find((c) => c.id === primaryId);
      const d = mega.customers360.find((c) => c.id === duplicateId);
      if (!p || !d) return { ok: false, error: 'Customer profile not found.' };
      const merged = mergeCustomerProfiles(p, d);
      await persist({
        ...mega,
        customers360: mega.customers360
          .filter((c) => c.id !== duplicateId)
          .map((c) => (c.id === primaryId ? merged : c)),
      });
      return { ok: true };
    },

    earnLoyalty: async (customerId, eligibleAmountVnd, depositExcludedVnd, sourceRef) => {
      const mega = get().mega;
      if (!mega) return { ok: false, error: 'Database not ready.' };
      const cus = mega.customers360.find((c) => c.id === customerId);
      if (!cus) return { ok: false, error: 'Customer not found.' };
      const res = earnLoyaltyPointsIdempotent({
        ledger: mega.loyaltyLedger,
        customer: cus,
        eligibleAmountVnd,
        depositExcludedVnd,
        sourceRef,
        idempotencyKey: `idem-loy-${customerId}-${sourceRef}`,
      });
      if (!res.ok || !res.entry || !res.customer) return { ok: false, error: res.error };
      await persist({
        ...mega,
        loyaltyLedger: [res.entry, ...mega.loyaltyLedger],
        customers360: mega.customers360.map((c) => (c.id === customerId ? res.customer! : c)),
      });
      return { ok: true };
    },

    triggerCampaignOutbox: async (campaignId, customerId, sendHourLocal) => {
      const mega = get().mega;
      if (!mega) return { ok: false };
      const cmp = mega.campaigns.find((c) => c.id === campaignId);
      const cus = mega.customers360.find((c) => c.id === customerId);
      if (!cmp || !cus) return { ok: false };
      const sendsThisWeek = mega.outbox.filter((o) => o.customerId === customerId && o.status === 'SIMULATED_SENT').length;
      const msg = simulateCampaignSend({ campaign: cmp, customer: cus, sendHourLocal, sendsThisWeek });
      await persist({
        ...mega,
        outbox: [msg, ...mega.outbox],
        campaigns: mega.campaigns.map((c) => (c.id === campaignId && msg.status === 'SIMULATED_SENT' ? { ...c, sentCount: c.sentCount + 1 } : c)),
      });
      return { ok: true, status: msg.status };
    },

    updateOpportunityStage: async (oppId, stage) => {
      const mega = get().mega;
      if (!mega) return;
      await persist({
        ...mega,
        opportunities: mega.opportunities.map((o) => (o.id === oppId ? advanceSalesOpportunity(o, stage) : o)),
      });
    },
  };
});
