import type {
  FinancialTransaction,
  ManagementAgreement,
  Owner,
  PhysicalRoom,
  Property,
  Reservation,
} from '../types/domain';
import { computeKpis } from './analyticsService';

export interface OwnerStatementLine {
  agreementId: string;
  contractNumber: string;
  ownerId: string;
  ownerName: string;
  propertyId: string;
  propertyName: string;
  model: ManagementAgreement['model'];
  ownershipPercent: number;
  occupancyRate: number;
  grossRoomRevenueVnd: number;
  serviceRevenueVnd: number;
  eligibleExpensesVnd: number;
  managementFeeVnd: number;
  fixedRentVnd: number;
  estimatedDistributionVnd: number;
  status: ManagementAgreement['status'];
}

export function calculateOwnerStatements(params: {
  agreements: ManagementAgreement[];
  owners: Owner[];
  properties: Property[];
  rooms: PhysicalRoom[];
  reservations: Reservation[];
  transactions: FinancialTransaction[];
  startDate: string;
  endDate: string;
}): OwnerStatementLine[] {
  const { agreements, owners, properties, rooms, reservations, transactions, startDate, endDate } = params;
  const ownerMap = new Map(owners.map((o) => [o.id, o]));
  const propMap = new Map(properties.map((p) => [p.id, p]));

  return agreements
    .filter((a) => propMap.has(a.propertyId))
    .map((agr) => {
      const prop = propMap.get(agr.propertyId)!;
      const owner = ownerMap.get(agr.ownerId);
      const pRooms = rooms.filter((r) => r.propertyId === agr.propertyId);
      const pRes = reservations.filter((r) => r.propertyId === agr.propertyId);
      const pTx = transactions.filter((t) => t.propertyId === agr.propertyId);

      const kpi = computeKpis({
        reservations: pRes,
        rooms: pRooms,
        transactions: pTx,
        properties: [prop],
        startDate,
        endDate,
      });

      const ownershipRatio = agr.ownershipPercent / 100;
      const grossRoom = Math.round(kpi.roomRevenueVnd * ownershipRatio);
      const serviceRev = Math.round(kpi.serviceRevenueVnd * ownershipRatio);
      const totalRev = grossRoom + serviceRev;

      // Operator bears expenses in MASTER_LEASE and REVENUE_SHARE demo rules
      const eligibleExpenses =
        agr.expenseResponsibility === 'OPERATOR' ? 0 : Math.round(kpi.operatingExpensesVnd * ownershipRatio);

      const managementFee = Math.round(totalRev * (agr.managementFeePercent / 100));

      let distribution = 0;
      if (agr.model === 'MASTER_LEASE') {
        distribution = agr.fixedRentMonthlyVnd;
      } else if (agr.model === 'REVENUE_SHARE') {
        distribution = Math.round(totalRev * (agr.revenueSharePercent / 100));
      } else {
        distribution = Math.max(0, totalRev - eligibleExpenses - managementFee);
      }

      return {
        agreementId: agr.id,
        contractNumber: agr.contractNumber,
        ownerId: agr.ownerId,
        ownerName: owner?.name ?? agr.ownerId,
        propertyId: agr.propertyId,
        propertyName: prop.name,
        model: agr.model,
        ownershipPercent: agr.ownershipPercent,
        occupancyRate: kpi.occupancyRate,
        grossRoomRevenueVnd: grossRoom,
        serviceRevenueVnd: serviceRev,
        eligibleExpensesVnd: eligibleExpenses,
        managementFeeVnd: managementFee,
        fixedRentVnd: agr.fixedRentMonthlyVnd,
        estimatedDistributionVnd: distribution,
        status: agr.status,
      };
    });
}
