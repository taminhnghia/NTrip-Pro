import { create } from 'zustand';
import { mobilityRepository } from '../repositories/mobilityRepository';
import {
  canTransitionRentalStatus,
  checkVehicleAvailability,
  detectMaintenanceConflicts,
  expireStaleRentalHolds,
} from '../services/fleetService';
import { applyPaymentToFolioCharge, postFolioChargeIdempotent } from '../services/folioService';
import { calculateFlexibleRentalPricing, calculateLateReturnFee } from '../services/rentalPricingService';
import { calculateOwnerSettlement, createPartnerSettlementIdempotent } from '../services/settlementService';
import { assertCanHandoverRental, calculateRentalExtensionReprice } from '../services/phase01Service';
import type {
  DamageDisputeRecord,
  FleetVehicleRecord,
  FolioPaymentEntry,
  FolioPaymentOption,
  GuestFolioCharge,
  HandoverChecklist,
  HospitalityServiceCode,
  HospitalityV14Database,
  MobilityRentalRecord,
  RentalAddonCode,
  RentalBillingMode,
  RentalLifecycleStatus,
  ReturnChecklist,
  ServiceOwnershipModel,
  VehicleExpense,
  VehicleMaintenanceRecord,
} from '../types/v14';

interface MobilityStoreState {
  v14: HospitalityV14Database | null;
  loading: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;

  // Property Service Config
  togglePropertyService: (propertyId: string, serviceCode: HospitalityServiceCode, enabled: boolean, ownershipModel?: ServiceOwnershipModel) => Promise<void>;

  // Fleet CRUD
  addVehicle: (vehicle: FleetVehicleRecord) => Promise<{ ok: boolean; error?: string }>;
  updateVehicle: (id: string, patch: Partial<FleetVehicleRecord>) => Promise<void>;
  archiveVehicle: (id: string) => Promise<void>;

  // Rental Workflow
  createRental: (input: {
    propertyId: string;
    companyId: string;
    vehicleId: string;
    customerType: 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER';
    guestId?: string;
    guestName: string;
    guestPhone: string;
    reservationId?: string;
    roomNumber?: string;
    pickupAt: string;
    returnAt: string;
    pickupLocation: string;
    returnLocation: string;
    billingMode: RentalBillingMode;
    paymentOption: FolioPaymentOption;
    deliveryRequested?: boolean;
    pickupReturnRequested?: boolean;
    selectedAddons?: Array<{ code: RentalAddonCode; quantity: number; unitPriceVnd?: number }>;
    separateSettlementConfirmed?: boolean;
    expectedCheckoutTime?: string;
    createdBy: string;
    notes?: string;
  }) => Promise<{ ok: boolean; rental?: MobilityRentalRecord; error?: string }>;

  transitionRentalStatus: (rentalId: string, nextStatus: RentalLifecycleStatus, note?: string) => Promise<{ ok: boolean; error?: string }>;
  submitHandover: (rentalId: string, checklist: HandoverChecklist) => Promise<{ ok: boolean; error?: string }>;
  submitReturn: (rentalId: string, checklist: Omit<ReturnChecklist, 'lateHours' | 'depositRefundDueVnd' | 'depositDeductedVnd'>, deductAmountVnd?: number, disputeDescription?: string) => Promise<{ ok: boolean; error?: string }>;
  requestExtension: (rentalId: string, newReturnAt: string) => Promise<{ ok: boolean; error?: string }>;
  resolveDispute: (disputeId: string, approvedAmountVnd: number, waive: boolean, note: string) => Promise<void>;

  // Maintenance & Expenses
  scheduleMaintenance: (record: Omit<VehicleMaintenanceRecord, 'id' | 'hasRentalConflict' | 'conflictRentalIds' | 'createdAt'>) => Promise<{ ok: boolean; conflicts: string[] }>;
  completeMaintenance: (id: string) => Promise<void>;
  addExpense: (expense: Omit<VehicleExpense, 'id'>) => Promise<void>;

  // Guest Folio & Deposits
  postFolioCharge: (charge: Omit<GuestFolioCharge, 'id' | 'createdAt'>) => Promise<{ ok: boolean; duplicatePrevented: boolean; charge?: GuestFolioCharge }>;
  recordFolioPayment: (chargeId: string, amountVnd: number, method: FolioPaymentEntry['method'], employeeName: string, note: string) => Promise<void>;
  refundDeposit: (reservationId: string, propertyId: string, chargeId: string, amountVnd: number, employeeName: string, note: string) => Promise<void>;
  reverseFolioCharge: (chargeId: string, reason: string) => Promise<void>;

  // Settlements
  generateOwnerSettlement: (ownerId: string, periodLabel: string) => Promise<{ ok: boolean; error?: string }>;
  updateOwnerSettlementStatus: (id: string, status: 'APPROVED' | 'PAID') => Promise<void>;
  settlePartnerRental: (rentalId: string) => Promise<{ ok: boolean; created: boolean }>;
  updatePartnerSettlementStatus: (id: string, status: 'APPROVED' | 'PAID') => Promise<void>;
}

export const useMobilityStore = create<MobilityStoreState>((set, get) => {
  const persist = async (next: HospitalityV14Database) => {
    set({ v14: next });
    await mobilityRepository.save(next);
  };

  return {
    v14: null,
    loading: false,
    hydrated: false,

    hydrate: async () => {
      if (get().hydrated || get().loading) return;
      set({ loading: true });
      const loaded = await mobilityRepository.load();
      set({ v14: loaded ?? null, loading: false, hydrated: true });
    },

    refresh: async () => {
      set({ loading: true });
      const loaded = await mobilityRepository.load();
      set({ v14: loaded ?? null, loading: false, hydrated: true });
    },

    togglePropertyService: async (propertyId, serviceCode, enabled, ownershipModel) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const propertyServices = v14.propertyServices.map((ps) =>
        ps.propertyId === propertyId && ps.serviceCode === serviceCode
          ? { ...ps, enabled, ownershipModel: ownershipModel ?? ps.ownershipModel, updatedAt: now }
          : ps,
      );
      await persist({ ...v14, propertyServices });
    },

    addVehicle: async (vehicle) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      if (!vehicle.registrationPlate.trim()) return { ok: false, error: 'Registration plate is required.' };
      const duplicate = v14.fleetVehicles.some(
        (v) => v.active && v.registrationPlate.trim().toLowerCase() === vehicle.registrationPlate.trim().toLowerCase(),
      );
      if (duplicate) return { ok: false, error: 'A vehicle with this registration plate already exists.' };
      await persist({ ...v14, fleetVehicles: [vehicle, ...v14.fleetVehicles] });
      return { ok: true };
    },

    updateVehicle: async (id, patch) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const fleetVehicles = v14.fleetVehicles.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: now } : v));
      await persist({ ...v14, fleetVehicles });
    },

    archiveVehicle: async (id) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === id ? { ...v, active: false, operationalStatus: 'INACTIVE' as const, updatedAt: now } : v,
      );
      await persist({ ...v14, fleetVehicles });
    },

    createRental: async (input) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const { nextRentals } = expireStaleRentalHolds(v14.rentals);
      const vehicle = v14.fleetVehicles.find((v) => v.id === input.vehicleId);
      if (!vehicle) return { ok: false, error: 'Vehicle not found.' };

      const avail = checkVehicleAvailability(vehicle, input.pickupAt, input.returnAt, nextRentals, v14.maintenanceRecords);
      if (!avail.available) {
        return { ok: false, error: `Vehicle unavailable (${avail.reason}).` };
      }

      const rule = v14.pricingRules.find((r) => r.propertyId === input.propertyId);
      const snapshot = calculateFlexibleRentalPricing({
        vehicle,
        pickupAt: input.pickupAt,
        returnAt: input.returnAt,
        billingMode: input.billingMode,
        customerType: input.customerType,
        pricingRule: rule,
        deliveryRequested: input.deliveryRequested,
        pickupReturnRequested: input.pickupReturnRequested,
        selectedAddons: input.selectedAddons,
      });

      const extendsBeyondCheckout = Boolean(
        input.expectedCheckoutTime && new Date(input.returnAt).getTime() > new Date(input.expectedCheckoutTime).getTime(),
      );
      if (extendsBeyondCheckout && !input.separateSettlementConfirmed) {
        return { ok: false, error: 'Rental extends past guest checkout. Please confirm separate settlement.' };
      }

      const now = new Date().toISOString();
      const isPartner = vehicle.ownershipType === 'PARTNER_FLEET' || vehicle.ownershipType === 'HYBRID_FLEET';
      const isManaged = vehicle.ownershipType === 'MANAGED_FLEET';
      const rentalId = `rent-${Date.now()}`;
      const rentalNumber = `MOB-${String(Math.floor(300000 + Math.random() * 699999))}`;
      const partnerCommissionVnd = isPartner ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.15) : 0;
      const ownerRevenueShareVnd = isManaged ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.72) : 0;

      const rental: MobilityRentalRecord = {
        id: rentalId,
        rentalNumber,
        companyId: input.companyId,
        propertyId: input.propertyId,
        vehicleId: vehicle.id,
        customerType: input.customerType,
        guestId: input.guestId,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        reservationId: input.reservationId,
        roomNumber: input.roomNumber,
        expectedCheckoutTime: input.expectedCheckoutTime,
        extendsBeyondCheckout,
        separateSettlementConfirmed: Boolean(input.separateSettlementConfirmed),
        ownershipType: vehicle.ownershipType,
        supplierPartnerId: vehicle.operatingPartnerId,
        pickupAt: input.pickupAt,
        returnAt: input.returnAt,
        pickupLocation: input.pickupLocation,
        returnLocation: input.returnLocation,
        status: isPartner ? 'PENDING_CONFIRMATION' : 'CONFIRMED',
        pricingSnapshot: snapshot,
        paymentOption: input.paymentOption,
        depositCollectedVnd: input.paymentOption === 'PAY_NOW' ? snapshot.refundableDepositVnd : 0,
        depositRefundedVnd: 0,
        depositStatus: input.paymentOption === 'PAY_NOW' ? 'COLLECTED' : 'UNPAID',
        fulfillmentLegs: [
          {
            id: `leg-${rentalId}`,
            sourceType: isPartner ? 'EXTERNAL_PARTNER' : 'INTERNAL',
            vehicleId: vehicle.id,
            partnerId: vehicle.operatingPartnerId,
            quantity: 1,
            supplierUnitCostVnd: isPartner ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.75) : 0,
            retailUnitPriceVnd: snapshot.rentalRevenueSubtotalVnd,
            commissionVnd: partnerCommissionVnd,
            status: isPartner ? 'WAITING_SUPPLIER' : 'ACCEPTED',
          },
        ],
        partnerCommissionVnd,
        commissionKey: isPartner ? `comm-${rentalId}` : undefined,
        ownerRevenueShareVnd,
        createdBy: input.createdBy,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };

      let folioCharges = v14.folioCharges;
      if (input.reservationId && input.paymentOption === 'CHARGE_TO_ROOM') {
        const res = postFolioChargeIdempotent(folioCharges, {
          id: `folio-${rentalId}`,
          idempotencyKey: `idem-folio-${rentalId}`,
          companyId: input.companyId,
          propertyId: input.propertyId,
          guestId: input.guestId,
          guestName: input.guestName,
          reservationId: input.reservationId,
          serviceOrderId: rentalId,
          serviceCode: vehicle.fuelType === 'ELECTRIC' ? 'ELECTRIC_VEHICLE_RENTAL' : vehicle.fuelType === 'HUMAN' ? 'BICYCLE_RENTAL' : vehicle.passengerCapacity >= 5 ? 'SELF_DRIVE_CAR' : 'MOTORBIKE_RENTAL',
          description: `${vehicle.brand} ${vehicle.model} (${rentalNumber})`,
          fulfillmentProvider: isPartner ? 'External Mobility Partner' : 'In-house Fleet',
          chargeSource: 'MOBILITY',
          employeeId: 'emp-current',
          employeeName: input.createdBy,
          currency: 'VND',
          amountVnd: snapshot.rentalRevenueSubtotalVnd,
          paidAmountVnd: 0,
          isDeposit: false,
          isReversed: false,
          paymentOption: input.paymentOption,
          paymentStatus: 'UNPAID',
          createdAt: now,
        });
        folioCharges = res.charges;
        rental.linkedFolioChargeId = res.charge.id;
      }

      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === vehicle.id ? { ...v, operationalStatus: 'RESERVED' as const, updatedAt: now } : v,
      );

      await persist({
        ...v14,
        fleetVehicles,
        rentals: [rental, ...nextRentals],
        folioCharges,
      });

      return { ok: true, rental };
    },

    transitionRentalStatus: async (rentalId, nextStatus, note) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const rental = v14.rentals.find((r) => r.id === rentalId);
      if (!rental) return { ok: false, error: 'Rental not found.' };
      if (!canTransitionRentalStatus(rental.status, nextStatus)) {
        return { ok: false, error: `Cannot transition from ${rental.status} to ${nextStatus}.` };
      }
      const now = new Date().toISOString();
      const rentals = v14.rentals.map((r) =>
        r.id === rentalId ? { ...r, status: nextStatus, notes: note ? `${r.notes ?? ''} ${note}`.trim() : r.notes, updatedAt: now } : r,
      );
      const fleetVehicles = v14.fleetVehicles.map((v) => {
        if (v.id !== rental.vehicleId) return v;
        if (nextStatus === 'CANCELLED' || nextStatus === 'REJECTED' || nextStatus === 'COMPLETED' || nextStatus === 'NO_SHOW') {
          return { ...v, operationalStatus: 'AVAILABLE' as const, updatedAt: now };
        }
        if (nextStatus === 'HANDED_OVER' || nextStatus === 'IN_USE') {
          return { ...v, operationalStatus: 'RENTED' as const, updatedAt: now };
        }
        if (nextStatus === 'RETURN_OVERDUE') {
          return { ...v, operationalStatus: 'RETURN_OVERDUE' as const, updatedAt: now };
        }
        return v;
      });
      await persist({ ...v14, rentals, fleetVehicles });
      return { ok: true };
    },

    submitHandover: async (rentalId, checklist) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const rental = v14.rentals.find((r) => r.id === rentalId);
      if (!rental) return { ok: false, error: 'Rental not found.' };
      const guard = assertCanHandoverRental(rental.status);
      if (!guard.allowed) {
        return { ok: false, error: guard.reason ?? 'Rental cannot be handed over in its current status.' };
      }
      const now = new Date().toISOString();
      const rentals = v14.rentals.map((r) =>
        r.id === rentalId
          ? {
              ...r,
              handoverChecklist: checklist,
              status: 'HANDED_OVER' as const,
              // Do NOT fabricate deposit collection; keep actual collected deposit state intact
              updatedAt: now,
            }
          : r,
      );
      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === rental.vehicleId
          ? { ...v, operationalStatus: 'RENTED' as const, odometerKm: Math.max(v.odometerKm, checklist.odometerKm), updatedAt: now }
          : v,
      );
      await persist({ ...v14, rentals, fleetVehicles });
      return { ok: true };
    },

    submitReturn: async (rentalId, checklistInput, deductAmountVnd = 0, disputeDescription) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const rental = v14.rentals.find((r) => r.id === rentalId);
      const vehicle = v14.fleetVehicles.find((v) => v.id === rental?.vehicleId);
      if (!rental || !vehicle) return { ok: false, error: 'Rental or vehicle not found.' };

      const { lateHours, lateFeeVnd } = calculateLateReturnFee(vehicle, rental.returnAt, checklistInput.actualReturnAt);
      const depositHeld = rental.depositCollectedVnd || rental.pricingSnapshot.refundableDepositVnd;
      const totalDeduct = Math.min(depositHeld, Math.max(0, deductAmountVnd + lateFeeVnd));
      const refundDue = Math.max(0, depositHeld - totalDeduct);
      const now = new Date().toISOString();

      const additionalCharges = [...checklistInput.additionalCharges];
      if (lateFeeVnd > 0) {
        additionalCharges.push({
          code: 'LATE_RETURN_FEE',
          label: `Late return fee (${lateHours}h)`,
          quantity: lateHours,
          unitPriceVnd: vehicle.lateHourlyFeeVnd,
          totalVnd: lateFeeVnd,
        });
      }

      const fullChecklist: ReturnChecklist = {
        ...checklistInput,
        additionalCharges,
        lateHours,
        depositDeductedVnd: totalDeduct,
        depositRefundDueVnd: refundDue,
      };

      const hasDispute = Boolean(disputeDescription && disputeDescription.trim().length > 0);
      let disputes = v14.disputes;
      let disputeId = rental.disputeId;
      if (hasDispute) {
        disputeId = `disp-${Date.now()}`;
        const dispute: DamageDisputeRecord = {
          id: disputeId,
          rentalId,
          vehicleId: vehicle.id,
          description: disputeDescription!.trim(),
          claimedAmountVnd: Math.max(0, deductAmountVnd),
          status: 'OPEN',
          evidenceSummary: checklistInput.evidenceNote ?? 'Submitted at return inspection.',
          createdAt: now,
        };
        disputes = [dispute, ...disputes];
      }

      const rentals = v14.rentals.map((r) =>
        r.id === rentalId
          ? {
              ...r,
              returnChecklist: fullChecklist,
              disputeId,
              status: hasDispute ? ('DISPUTED' as const) : ('COMPLETED' as const),
              depositRefundedVnd: hasDispute ? 0 : refundDue,
              depositStatus: hasDispute ? r.depositStatus : refundDue < depositHeld ? ('PARTIALLY_REFUNDED' as const) : ('REFUNDED' as const),
              updatedAt: now,
            }
          : r,
      );

      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === vehicle.id
          ? {
              ...v,
              operationalStatus: hasDispute ? ('DAMAGED' as const) : ('AVAILABLE' as const),
              odometerKm: Math.max(v.odometerKm, checklistInput.odometerKm),
              updatedAt: now,
            }
          : v,
      );

      await persist({ ...v14, rentals, fleetVehicles, disputes });
      return { ok: true };
    },

    requestExtension: async (rentalId, newReturnAt) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const rental = v14.rentals.find((r) => r.id === rentalId);
      const vehicle = v14.fleetVehicles.find((v) => v.id === rental?.vehicleId);
      if (!rental || !vehicle) return { ok: false, error: 'Rental not found.' };
      const avail = checkVehicleAvailability(vehicle, rental.returnAt, newReturnAt, v14.rentals, v14.maintenanceRecords, rental.id);
      if (!avail.available) {
        return { ok: false, error: `Cannot extend: conflict detected (${avail.reason}).` };
      }
      const isPartner = rental.ownershipType === 'PARTNER_FLEET' || rental.ownershipType === 'HYBRID_FLEET';
      const reprice = calculateRentalExtensionReprice({
        currentReturnAt: rental.returnAt,
        newReturnAt,
        dailyRateVnd: vehicle.dailyRateVnd,
        currentTotalVnd: rental.pricingSnapshot.totalPayableVnd,
        commissionRatePercent: isPartner ? 15 : 0,
        supplierRatePercent: isPartner ? 75 : 0,
      });
      if (!reprice.ok || !reprice.result) {
        return { ok: false, error: reprice.error ?? 'Invalid extension duration.' };
      }
      const now = new Date().toISOString();
      const extra = reprice.result;
      let folioCharges = v14.folioCharges;
      if (rental.reservationId && rental.paymentOption === 'CHARGE_TO_ROOM') {
        const res = postFolioChargeIdempotent(folioCharges, {
          id: `folio-ext-${rentalId}-${extra.extraDays}d`,
          idempotencyKey: `idem-folio-ext-${rentalId}-${newReturnAt}`,
          companyId: rental.companyId,
          propertyId: rental.propertyId,
          guestId: rental.guestId,
          guestName: rental.guestName,
          reservationId: rental.reservationId,
          serviceOrderId: rentalId,
          serviceCode: 'MOTORBIKE_RENTAL',
          description: `Extension (+${extra.extraDays} day(s)) for ${rental.rentalNumber}`,
          fulfillmentProvider: isPartner ? 'External Mobility Partner' : 'In-house Fleet',
          chargeSource: 'MOBILITY',
          employeeId: 'emp-current',
          employeeName: rental.createdBy,
          currency: 'VND',
          amountVnd: extra.incrementalChargeVnd,
          paidAmountVnd: 0,
          isDeposit: false,
          isReversed: false,
          paymentOption: rental.paymentOption,
          paymentStatus: 'UNPAID',
          createdAt: now,
        });
        folioCharges = res.charges;
      }
      const rentals = v14.rentals.map((r) =>
        r.id === rentalId
          ? {
              ...r,
              returnAt: newReturnAt,
              extensionRequestedUntil: newReturnAt,
              extensionApproved: true,
              partnerCommissionVnd: r.partnerCommissionVnd + extra.incrementalCommissionVnd,
              notes: `${r.notes ?? ''} [EXT +${extra.extraDays}d: +${extra.incrementalChargeVnd} VND; original snapshot preserved]`.trim(),
              updatedAt: now,
            }
          : r,
      );
      await persist({ ...v14, rentals, folioCharges });
      return { ok: true };
    },

    resolveDispute: async (disputeId, approvedAmountVnd, waive, note) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const dispute = v14.disputes.find((d) => d.id === disputeId);
      if (!dispute) return;
      const disputes = v14.disputes.map((d) =>
        d.id === disputeId
          ? {
              ...d,
              approvedAmountVnd: waive ? 0 : approvedAmountVnd,
              status: waive ? ('RESOLVED_WAIVED' as const) : ('RESOLVED_APPROVED' as const),
              resolvedAt: now,
              resolutionNote: note,
            }
          : d,
      );
      const rentals = v14.rentals.map((r) =>
        r.id === dispute.rentalId ? { ...r, status: 'SETTLED' as const, updatedAt: now } : r,
      );
      await persist({ ...v14, disputes, rentals });
    },

    scheduleMaintenance: async (record) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, conflicts: [] };
      const conflicts = detectMaintenanceConflicts(record.vehicleId, record.startDate, record.endDate, v14.rentals);
      const newRecord: VehicleMaintenanceRecord = {
        ...record,
        id: `maint-${Date.now()}`,
        hasRentalConflict: conflicts.length > 0,
        conflictRentalIds: conflicts,
        createdAt: new Date().toISOString(),
      };
      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === record.vehicleId && record.status === 'IN_PROGRESS'
          ? { ...v, operationalStatus: 'MAINTENANCE' as const, updatedAt: new Date().toISOString() }
          : v,
      );
      await persist({
        ...v14,
        maintenanceRecords: [newRecord, ...v14.maintenanceRecords],
        fleetVehicles,
      });
      return { ok: true, conflicts };
    },

    completeMaintenance: async (id) => {
      const v14 = get().v14;
      if (!v14) return;
      const rec = v14.maintenanceRecords.find((m) => m.id === id);
      if (!rec) return;
      const maintenanceRecords = v14.maintenanceRecords.map((m) => (m.id === id ? { ...m, status: 'COMPLETED' as const } : m));
      const fleetVehicles = v14.fleetVehicles.map((v) =>
        v.id === rec.vehicleId ? { ...v, operationalStatus: 'AVAILABLE' as const, updatedAt: new Date().toISOString() } : v,
      );
      await persist({ ...v14, maintenanceRecords, fleetVehicles });
    },

    addExpense: async (expense) => {
      const v14 = get().v14;
      if (!v14) return;
      await persist({
        ...v14,
        expenses: [{ ...expense, id: `exp-${Date.now()}` }, ...v14.expenses],
      });
    },

    postFolioCharge: async (input) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, duplicatePrevented: false };
      const res = postFolioChargeIdempotent(v14.folioCharges, {
        ...input,
        id: `folio-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        createdAt: new Date().toISOString(),
      });
      if (!res.duplicatePrevented) {
        await persist({ ...v14, folioCharges: res.charges });
      }
      return { ok: true, duplicatePrevented: res.duplicatePrevented, charge: res.charge };
    },

    recordFolioPayment: async (chargeId, amountVnd, method, employeeName, note) => {
      const v14 = get().v14;
      if (!v14) return;
      const charge = v14.folioCharges.find((c) => c.id === chargeId);
      if (!charge) return;
      const folioCharges = v14.folioCharges.map((c) => (c.id === chargeId ? applyPaymentToFolioCharge(c, amountVnd) : c));
      const entry: FolioPaymentEntry = {
        id: `fpay-${Date.now()}`,
        folioChargeId: chargeId,
        reservationId: charge.reservationId,
        propertyId: charge.propertyId,
        amountVnd,
        method,
        kind: charge.isDeposit ? 'DEPOSIT_COLLECTION' : 'PAYMENT',
        note,
        employeeName,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...v14, folioCharges, folioPayments: [entry, ...v14.folioPayments] });
    },

    refundDeposit: async (reservationId, propertyId, chargeId, amountVnd, employeeName, note) => {
      const v14 = get().v14;
      if (!v14) return;
      const folioCharges = v14.folioCharges.map((c) =>
        c.id === chargeId ? { ...c, paymentStatus: 'REFUNDED' as const } : c,
      );
      const entry: FolioPaymentEntry = {
        id: `fpay-ref-${Date.now()}`,
        folioChargeId: chargeId,
        reservationId,
        propertyId,
        amountVnd,
        method: 'CASH',
        kind: 'DEPOSIT_REFUND',
        note,
        employeeName,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...v14, folioCharges, folioPayments: [entry, ...v14.folioPayments] });
    },

    reverseFolioCharge: async (chargeId, reason) => {
      const v14 = get().v14;
      if (!v14) return;
      const folioCharges = v14.folioCharges.map((c) =>
        c.id === chargeId ? { ...c, isReversed: true, reversalReason: reason, paymentStatus: 'REVERSED' as const } : c,
      );
      await persist({ ...v14, folioCharges });
    },

    generateOwnerSettlement: async (ownerId, periodLabel) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, error: 'Database not ready.' };
      const owner = v14.fleetOwners.find((o) => o.id === ownerId);
      const agreement = v14.managementAgreements.find((a) => a.ownerId === ownerId);
      if (!owner || !agreement) return { ok: false, error: 'Owner agreement not found.' };
      const settlement = calculateOwnerSettlement({
        owner,
        agreement,
        periodLabel,
        rentals: v14.rentals,
        expenses: v14.expenses,
        settlementNumber: `OS-${Date.now().toString().slice(-6)}`,
      });
      await persist({ ...v14, ownerSettlements: [settlement, ...v14.ownerSettlements] });
      return { ok: true };
    },

    updateOwnerSettlementStatus: async (id, status) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const ownerSettlements = v14.ownerSettlements.map((s) =>
        s.id === id ? { ...s, status, paidAt: status === 'PAID' ? now : s.paidAt } : s,
      );
      await persist({ ...v14, ownerSettlements });
    },

    settlePartnerRental: async (rentalId) => {
      const v14 = get().v14;
      if (!v14) return { ok: false, created: false };
      const rental = v14.rentals.find((r) => r.id === rentalId);
      if (!rental || !rental.supplierPartnerId) return { ok: false, created: false };
      const partnerName = v14.providerRelationships.find((p) => p.partnerId === rental.supplierPartnerId)?.partnerName ?? 'External Supplier';
      const gross = rental.pricingSnapshot.rentalRevenueSubtotalVnd;
      const res = createPartnerSettlementIdempotent(v14.partnerSettlements, {
        id: `pset-${Date.now()}`,
        settlementNumber: `PS-${Date.now().toString().slice(-5)}`,
        companyId: rental.companyId,
        propertyId: rental.propertyId,
        partnerId: rental.supplierPartnerId,
        partnerName,
        rentalId: rental.id,
        rentalNumber: rental.rentalNumber,
        grossAmountVnd: gross,
        supplierPayableVnd: Math.max(0, gross - rental.partnerCommissionVnd),
        hotelCommissionVnd: rental.partnerCommissionVnd,
        status: 'PENDING',
        idempotencyKey: `idem-pset-${rental.id}`,
        createdAt: new Date().toISOString(),
      });
      if (res.created) {
        await persist({ ...v14, partnerSettlements: res.settlements });
      }
      return { ok: true, created: res.created };
    },

    updatePartnerSettlementStatus: async (id, status) => {
      const v14 = get().v14;
      if (!v14) return;
      const now = new Date().toISOString();
      const partnerSettlements = v14.partnerSettlements.map((s) =>
        s.id === id ? { ...s, status, paidAt: status === 'PAID' ? now : s.paidAt } : s,
      );
      await persist({ ...v14, partnerSettlements });
    },
  };
});
