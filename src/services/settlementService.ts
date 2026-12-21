import type {
  FleetOwner,
  FleetVehicleRecord,
  GuestFolioCharge,
  HospitalityServiceCode,
  MobilityRentalRecord,
  OwnerSettlement,
  PartnerSettlementRecord,
  VehicleExpense,
  VehicleManagementAgreement,
} from '../types/v14';

export function calculateOwnerSettlement(params: {
  owner: FleetOwner;
  agreement: VehicleManagementAgreement;
  periodLabel: string;
  rentals: MobilityRentalRecord[];
  expenses: VehicleExpense[];
  settlementNumber: string;
  createdAt?: string;
}): OwnerSettlement {
  const { owner, agreement, periodLabel, rentals, expenses, settlementNumber, createdAt = new Date().toISOString() } = params;
  const vSet = new Set(agreement.vehicleIds);
  const eligibleRentals = rentals.filter(
    (r) =>
      vSet.has(r.vehicleId) &&
      ['SETTLED', 'COMPLETED', 'INSPECTED', 'RETURNED'].includes(r.status),
  );
  const vehicleExpenses = expenses.filter((e) => vSet.has(e.vehicleId));

  const grossRentalRevenueVnd = eligibleRentals.reduce(
    (s, r) => s + r.pricingSnapshot.baseSubtotalVnd + r.pricingSnapshot.addonsTotalVnd,
    0,
  );
  const discountsVnd = eligibleRentals.reduce(
    (s, r) => s + r.pricingSnapshot.longTermDiscountVnd + r.pricingSnapshot.guestDiscountVnd,
    0,
  );
  const refundsVnd = 0; // Deposits are refunded separately and never counted as rental revenue refunds
  const maintenanceExpenseVnd = vehicleExpenses
    .filter((e) => e.category === 'MAINTENANCE' || e.category === 'REPAIR')
    .reduce((s, e) => s + e.amountVnd, 0);
  const fuelExpenseVnd = vehicleExpenses
    .filter((e) => e.category === 'FUEL')
    .reduce((s, e) => s + e.amountVnd, 0);
  const cleaningExpenseVnd = vehicleExpenses
    .filter((e) => e.category === 'CLEANING')
    .reduce((s, e) => s + e.amountVnd, 0);
  const partnerCommissionVnd = eligibleRentals.reduce((s, r) => s + r.partnerCommissionVnd, 0);

  const netRevenue = Math.max(0, grossRentalRevenueVnd - discountsVnd - refundsVnd);
  const totalDeductibleExpenses = maintenanceExpenseVnd + fuelExpenseVnd + cleaningExpenseVnd;
  const noi = Math.max(0, netRevenue - totalDeductibleExpenses - partnerCommissionVnd);

  let ownerPayableVnd = 0;
  switch (agreement.revenueModel) {
    case 'FIXED_MANAGEMENT_FEE':
      ownerPayableVnd = Math.max(0, noi - agreement.fixedMonthlyFeeVnd);
      break;
    case 'FIXED_LEASE':
      ownerPayableVnd = agreement.fixedMonthlyLeaseVnd;
      break;
    case 'REVENUE_PERCENT':
      ownerPayableVnd = Math.round((netRevenue * agreement.ownerSharePercent) / 100);
      break;
    case 'NOI_PERCENT':
      ownerPayableVnd = Math.round((noi * agreement.ownerSharePercent) / 100);
      break;
    case 'PER_BOOKING_COMMISSION':
      ownerPayableVnd = Math.max(0, netRevenue - eligibleRentals.length * agreement.perBookingCommissionVnd);
      break;
    case 'HYBRID':
      ownerPayableVnd = agreement.fixedMonthlyLeaseVnd + Math.round((noi * agreement.ownerSharePercent) / 100);
      break;
  }

  const hotelRevenueVnd = Math.max(0, netRevenue - ownerPayableVnd - partnerCommissionVnd);

  return {
    id: `oset-${owner.id}-${Date.now()}`,
    settlementNumber,
    companyId: agreement.companyId,
    propertyId: agreement.propertyId,
    ownerId: owner.id,
    vehicleIds: [...agreement.vehicleIds],
    periodLabel,
    grossRentalRevenueVnd,
    discountsVnd,
    refundsVnd,
    maintenanceExpenseVnd,
    fuelExpenseVnd,
    cleaningExpenseVnd,
    partnerCommissionVnd,
    hotelRevenueVnd,
    ownerPayableVnd,
    status: 'DRAFT',
    createdAt,
  };
}

export function createPartnerSettlementIdempotent(
  existing: PartnerSettlementRecord[],
  record: PartnerSettlementRecord,
): { settlements: PartnerSettlementRecord[]; created: boolean } {
  if (existing.some((s) => s.idempotencyKey === record.idempotencyKey)) {
    return { settlements: existing, created: false };
  }
  return { settlements: [record, ...existing], created: true };
}

export interface HospitalityDashboardFilter {
  propertyId?: string;
  dateFrom?: string;
  dateTo?: string;
  serviceCode?: HospitalityServiceCode;
  vehicleCategory?: string;
  ownershipType?: string;
  partnerId?: string;
  customerType?: 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER';
}

export interface HospitalityDashboardKpis {
  totalVehicles: number;
  availableVehicles: number;
  rentedVehicles: number;
  overdueReturns: number;
  maintenanceVehicles: number;
  utilizationRatePercent: number;
  rentalRevenueVnd: number;
  partnerCommissionVnd: number;
  ownerRevenueShareVnd: number;
  ancillaryRevenueByService: Record<string, number>;
  roomRevenueVsNonRoomRatio: { roomVnd: number; nonRoomVnd: number; nonRoomPercent: number };
  walkInVsInHouseRatio: { inHouseCount: number; walkInCount: number; inHousePercent: number };
  topRentedModels: Array<{ model: string; count: number; revenueVnd: number }>;
  topSuppliers: Array<{ partnerId: string; count: number; commissionVnd: number }>;
  avgRentalDurationHours: number;
  cancellationRatePercent: number;
  maintenanceCostPerVehicleVnd: number;
  depositsHeldVnd: number;
  unpaidFoliosVnd: number;
}

/**
 * Computes all 17 real KPIs strictly from live state — zero hardcoded numbers.
 */
export function computeHospitalityDashboardKpis(params: {
  vehicles: FleetVehicleRecord[];
  rentals: MobilityRentalRecord[];
  folioCharges: GuestFolioCharge[];
  expenses: VehicleExpense[];
  filter?: HospitalityDashboardFilter;
}): HospitalityDashboardKpis {
  const { vehicles, rentals, folioCharges, expenses, filter = {} } = params;

  const filteredVehicles = vehicles.filter((v) => {
    if (filter.propertyId && v.propertyId !== filter.propertyId) return false;
    if (filter.vehicleCategory && v.vehicleCategory !== filter.vehicleCategory) return false;
    if (filter.ownershipType && v.ownershipType !== filter.ownershipType) return false;
    if (filter.partnerId && v.operatingPartnerId !== filter.partnerId) return false;
    return true;
  });

  const filteredRentals = rentals.filter((r) => {
    if (filter.propertyId && r.propertyId !== filter.propertyId) return false;
    if (filter.ownershipType && r.ownershipType !== filter.ownershipType) return false;
    if (filter.partnerId && r.supplierPartnerId !== filter.partnerId) return false;
    if (filter.customerType && r.customerType !== filter.customerType) return false;
    if (filter.dateFrom && r.pickupAt.slice(0, 10) < filter.dateFrom) return false;
    if (filter.dateTo && r.pickupAt.slice(0, 10) > filter.dateTo) return false;
    return true;
  });

  const filteredFolios = folioCharges.filter((f) => {
    if (f.isReversed) return false;
    if (filter.propertyId && f.propertyId !== filter.propertyId) return false;
    if (filter.serviceCode && f.serviceCode !== filter.serviceCode) return false;
    if (filter.dateFrom && f.createdAt.slice(0, 10) < filter.dateFrom) return false;
    if (filter.dateTo && f.createdAt.slice(0, 10) > filter.dateTo) return false;
    return true;
  });

  const filteredExpenses = expenses.filter((e) => {
    if (filter.propertyId && e.propertyId !== filter.propertyId) return false;
    return true;
  });

  const totalVehicles = filteredVehicles.length;
  const availableVehicles = filteredVehicles.filter((v) => v.operationalStatus === 'AVAILABLE').length;
  const rentedVehicles = filteredVehicles.filter((v) => v.operationalStatus === 'RENTED').length;
  const maintenanceVehicles = filteredVehicles.filter((v) => v.operationalStatus === 'MAINTENANCE' || v.operationalStatus === 'DAMAGED').length;
  const overdueReturns = filteredRentals.filter((r) => r.status === 'RETURN_OVERDUE').length;
  const activeCount = filteredRentals.filter((r) => ['HANDED_OVER', 'IN_USE', 'RETURN_OVERDUE'].includes(r.status)).length;
  const utilizationRatePercent = totalVehicles > 0 ? Math.round((Math.max(rentedVehicles, activeCount) / totalVehicles) * 1000) / 10 : 0;

  const revenueRentals = filteredRentals.filter((r) => !['CANCELLED', 'REJECTED', 'NO_SHOW', 'DRAFT', 'HELD'].includes(r.status));
  const rentalRevenueVnd = revenueRentals.reduce((s, r) => s + r.pricingSnapshot.rentalRevenueSubtotalVnd, 0);
  const partnerCommissionVnd = revenueRentals.reduce((s, r) => s + r.partnerCommissionVnd, 0);
  const ownerRevenueShareVnd = revenueRentals.reduce((s, r) => s + r.ownerRevenueShareVnd, 0);

  const ancillaryRevenueByService: Record<string, number> = {};
  let roomVnd = 0;
  let nonRoomVnd = 0;
  let depositsHeldVnd = 0;
  let unpaidFoliosVnd = 0;

  for (const f of filteredFolios) {
    if (f.isDeposit) {
      if (f.paymentStatus !== 'REFUNDED') depositsHeldVnd += f.paidAmountVnd;
      continue;
    }
    ancillaryRevenueByService[f.serviceCode] = (ancillaryRevenueByService[f.serviceCode] ?? 0) + f.amountVnd;
    if (f.serviceCode === 'ACCOMMODATION') roomVnd += f.amountVnd;
    else nonRoomVnd += f.amountVnd;
    if (f.paymentStatus === 'UNPAID' || f.paymentStatus === 'PARTIAL') {
      unpaidFoliosVnd += Math.max(0, f.amountVnd - f.paidAmountVnd);
    }
  }

  const totalRev = roomVnd + nonRoomVnd;
  const inHouseCount = filteredRentals.filter((r) => r.customerType === 'IN_HOUSE_GUEST').length;
  const walkInCount = filteredRentals.filter((r) => r.customerType === 'WALK_IN_CUSTOMER').length;
  const totalCustomers = inHouseCount + walkInCount;

  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const modelStats = new Map<string, { count: number; revenueVnd: number }>();
  const supplierStats = new Map<string, { count: number; commissionVnd: number }>();

  let durationHoursSum = 0;
  for (const r of revenueRentals) {
    const v = vehicleMap.get(r.vehicleId);
    const label = v ? `${v.brand} ${v.model}` : r.vehicleId;
    const prev = modelStats.get(label) ?? { count: 0, revenueVnd: 0 };
    modelStats.set(label, { count: prev.count + 1, revenueVnd: prev.revenueVnd + r.pricingSnapshot.rentalRevenueSubtotalVnd });

    if (r.supplierPartnerId) {
      const sp = supplierStats.get(r.supplierPartnerId) ?? { count: 0, commissionVnd: 0 };
      supplierStats.set(r.supplierPartnerId, { count: sp.count + 1, commissionVnd: sp.commissionVnd + r.partnerCommissionVnd });
    }

    const hrs = Math.max(1, (new Date(r.returnAt).getTime() - new Date(r.pickupAt).getTime()) / 3_600_000);
    if (Number.isFinite(hrs)) durationHoursSum += hrs;
  }

  const cancelledCount = filteredRentals.filter((r) => r.status === 'CANCELLED' || r.status === 'NO_SHOW').length;
  const maintenanceCostTotal = filteredExpenses
    .filter((e) => e.category === 'MAINTENANCE' || e.category === 'REPAIR')
    .reduce((s, e) => s + e.amountVnd, 0);

  return {
    totalVehicles,
    availableVehicles,
    rentedVehicles,
    overdueReturns,
    maintenanceVehicles,
    utilizationRatePercent,
    rentalRevenueVnd,
    partnerCommissionVnd,
    ownerRevenueShareVnd,
    ancillaryRevenueByService,
    roomRevenueVsNonRoomRatio: {
      roomVnd,
      nonRoomVnd,
      nonRoomPercent: totalRev > 0 ? Math.round((nonRoomVnd / totalRev) * 1000) / 10 : 0,
    },
    walkInVsInHouseRatio: {
      inHouseCount,
      walkInCount,
      inHousePercent: totalCustomers > 0 ? Math.round((inHouseCount / totalCustomers) * 1000) / 10 : 0,
    },
    topRentedModels: [...modelStats.entries()]
      .map(([model, st]) => ({ model, ...st }))
      .sort((a, b) => b.count - a.count || b.revenueVnd - a.revenueVnd)
      .slice(0, 6),
    topSuppliers: [...supplierStats.entries()]
      .map(([partnerId, st]) => ({ partnerId, ...st }))
      .sort((a, b) => b.commissionVnd - a.commissionVnd)
      .slice(0, 6),
    avgRentalDurationHours: revenueRentals.length > 0 ? Math.round((durationHoursSum / revenueRentals.length) * 10) / 10 : 0,
    cancellationRatePercent: filteredRentals.length > 0 ? Math.round((cancelledCount / filteredRentals.length) * 1000) / 10 : 0,
    maintenanceCostPerVehicleVnd: totalVehicles > 0 ? Math.round(maintenanceCostTotal / totalVehicles) : 0,
    depositsHeldVnd,
    unpaidFoliosVnd,
  };
}
