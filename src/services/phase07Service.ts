import type {
  ApprovalRequest,
  BusinessGroup,
  IntercompanyTransaction,
  LegalCompanyMeta,
} from '../types/mega';

export interface PropertyMetricSnapshot {
  propertyId: string;
  companyId: string;
  propertyName: string;
  roomsAvailable: number;
  roomsSold: number;
  roomRevenueVnd: number;
  ancillaryRevenueVnd: number;
  fleetVehicleDaysAvailable: number;
  fleetVehicleDaysRented: number;
  fleetRevenueVnd: number;
  operatingExpensesVnd: number;
}

export interface ConsolidatedGroupKpis {
  totalRoomsAvailable: number;
  totalRoomsSold: number;
  weightedOccupancyPercent: number;
  adrVnd: number;
  revParVnd: number;
  tRevParVnd: number;
  fleetUtilizationPercent: number;
  fleetRevPavVnd: number;
  grossRevenueVnd: number;
  intercompanyEliminationVnd: number;
  consolidatedRevenueVnd: number;
  operatingExpensesVnd: number;
  consolidatedNoiVnd: number;
}

// ==================================================
// INTERCOMPANY ELIMINATION (MATCHED ONLY!)
// ==================================================

export function computeMatchedIntercompanyEliminations(txns: IntercompanyTransaction[]): {
  eliminatedVnd: number;
  matchedCount: number;
  unmatchedCount: number;
} {
  let eliminatedVnd = 0;
  let matchedCount = 0;
  let unmatchedCount = 0;
  for (const t of txns) {
    if (t.matchedSeller && t.matchedBuyer && (t.status === 'MATCHED' || t.status === 'SETTLED')) {
      eliminatedVnd += Math.round(t.amountVnd);
      matchedCount += 1;
    } else if (t.status !== 'DISPUTED') {
      unmatchedCount += 1;
    }
  }
  return { eliminatedVnd, matchedCount, unmatchedCount };
}

// ==================================================
// WEIGHTED GROUP KPIS (NEVER UNWEIGHTED AVERAGE!)
// ==================================================

export function computeWeightedGroupKpis(
  snapshots: PropertyMetricSnapshot[],
  intercompanyTxns: IntercompanyTransaction[]
): ConsolidatedGroupKpis {
  const totalRoomsAvailable = snapshots.reduce((s, p) => s + Math.max(0, p.roomsAvailable), 0);
  const totalRoomsSold = snapshots.reduce((s, p) => s + Math.max(0, p.roomsSold), 0);
  const totalRoomRevenue = snapshots.reduce((s, p) => s + Math.round(p.roomRevenueVnd), 0);
  const totalAncillary = snapshots.reduce((s, p) => s + Math.round(p.ancillaryRevenueVnd), 0);
  const totalFleetAvail = snapshots.reduce((s, p) => s + Math.max(0, p.fleetVehicleDaysAvailable), 0);
  const totalFleetRented = snapshots.reduce((s, p) => s + Math.max(0, p.fleetVehicleDaysRented), 0);
  const totalFleetRev = snapshots.reduce((s, p) => s + Math.round(p.fleetRevenueVnd), 0);
  const operatingExpensesVnd = snapshots.reduce((s, p) => s + Math.round(p.operatingExpensesVnd), 0);

  const grossRevenueVnd = totalRoomRevenue + totalAncillary + totalFleetRev;
  const elim = computeMatchedIntercompanyEliminations(intercompanyTxns);
  const consolidatedRevenueVnd = Math.max(0, grossRevenueVnd - elim.eliminatedVnd);

  const weightedOccupancyPercent =
    totalRoomsAvailable > 0 ? Number(((totalRoomsSold / totalRoomsAvailable) * 100).toFixed(2)) : 0;
  const adrVnd = totalRoomsSold > 0 ? Math.round(totalRoomRevenue / totalRoomsSold) : 0;
  const revParVnd = totalRoomsAvailable > 0 ? Math.round(totalRoomRevenue / totalRoomsAvailable) : 0;
  const tRevParVnd = totalRoomsAvailable > 0 ? Math.round(consolidatedRevenueVnd / totalRoomsAvailable) : 0;
  const fleetUtilizationPercent =
    totalFleetAvail > 0 ? Number(((totalFleetRented / totalFleetAvail) * 100).toFixed(2)) : 0;
  const fleetRevPavVnd = totalFleetAvail > 0 ? Math.round(totalFleetRev / totalFleetAvail) : 0;

  return {
    totalRoomsAvailable,
    totalRoomsSold,
    weightedOccupancyPercent,
    adrVnd,
    revParVnd,
    tRevParVnd,
    fleetUtilizationPercent,
    fleetRevPavVnd,
    grossRevenueVnd,
    intercompanyEliminationVnd: elim.eliminatedVnd,
    consolidatedRevenueVnd,
    operatingExpensesVnd,
    consolidatedNoiVnd: consolidatedRevenueVnd - operatingExpensesVnd,
  };
}

// ==================================================
// HIERARCHY SCOPING & CRO CROSS-PROPERTY TRANSFER
// ==================================================

export function getAccessiblePropertyIds(params: {
  group?: BusinessGroup;
  companyId?: string;
  companies: LegalCompanyMeta[];
}): string[] {
  if (params.companyId) {
    return params.companies.find((c) => c.id === params.companyId)?.propertyIds ?? [];
  }
  if (params.group) {
    const allowedCompanies = new Set(params.group.companyIds);
    return params.companies
      .filter((c) => allowedCompanies.has(c.id))
      .flatMap((c) => c.propertyIds);
  }
  return params.companies.flatMap((c) => c.propertyIds);
}

export function validateCrossPropertyTransfer(params: {
  sourcePropertyId: string;
  targetPropertyId: string;
  targetAvailableRooms: number;
  requiredRooms: number;
}): { ok: boolean; error?: string } {
  if (params.sourcePropertyId === params.targetPropertyId) {
    return { ok: false, error: 'Source and target property must be different for CRO transfer.' };
  }
  if (params.targetAvailableRooms < params.requiredRooms) {
    return {
      ok: false,
      error: `Target property only has ${params.targetAvailableRooms} available room(s) for transfer.`,
    };
  }
  return { ok: true };
}

// ==================================================
// APPROVAL WORKFLOW ENGINE
// ==================================================

export function resolveApprovalRequest(
  req: ApprovalRequest,
  decision: 'APPROVED' | 'REJECTED',
  approverName: string
): { ok: boolean; updated?: ApprovalRequest; error?: string } {
  if (req.status !== 'PENDING') {
    return { ok: false, error: `Approval ${req.id} is already ${req.status}.` };
  }
  if (req.requestedBy === approverName) {
    return { ok: false, error: 'Self-approval is blocked (maker-checker rule).' };
  }
  return {
    ok: true,
    updated: {
      ...req,
      status: decision,
      approvedBy: approverName,
      resolvedAt: new Date().toISOString(),
    },
  };
}
