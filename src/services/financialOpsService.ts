// ============================================================================
// NTRIP PRO — MEGA RELEASE 10 · SECTION 07
// Financial Operations Center Engine (Integer Minor Currency Units)
// Includes CSV export hardened against spreadsheet formula injection.
// ============================================================================

import type { MultiServiceDatabase } from '../types/multiService';

export interface FinancialOpsSnapshot {
  tenantScope: string;
  currency: 'VND';
  grossBookingValueMinor: number;
  discountsMinor: number;
  netRevenueMinor: number;
  partnerRevenueMinor: number;
  platformCommissionMinor: number;
  affiliateCommissionMinor: number;
  refundsMinor: number;
  accountsReceivableMinor: number;
  accountsPayableMinor: number;
  discrepancyCount: number;
  realMoneyMoved: false;
  generatedAt: string;
}

export interface SettlementScheduleRow {
  partnerId: string;
  partnerName: string;
  periodLabel: string;
  grossMinor: number;
  commissionMinor: number;
  netPayoutMinor: number;
  status: 'SCHEDULED_DEMO' | 'READY_FOR_REVIEW' | 'SETTLED_DEMO';
}

export function buildFinancialOpsSnapshot(
  ms: MultiServiceDatabase,
  options?: { venueId?: string; platformCommissionBps?: number; affiliateCommissionBps?: number }
): FinancialOpsSnapshot {
  const venueFilter = options?.venueId && options.venueId !== 'ALL' ? options.venueId : undefined;
  const platformBps = options?.platformCommissionBps ?? 1000; // 10% default demo rate
  const affiliateBps = options?.affiliateCommissionBps ?? 300; // 3% default demo rate

  const orders = (ms.release03?.v3Orders ?? []).filter(
    (o) => !venueFilter || (o.supplierOrders ?? []).some((so) => so.venueId === venueFilter)
  );
  const ledger = ms.release03?.canonicalLedger ?? [];

  let grossBookingValueMinor = 0;
  let discountsMinor = 0;
  let netRevenueMinor = 0;
  let accountsReceivableMinor = 0;
  let refundsMinor = 0;
  let discrepancyCount = 0;

  for (const ord of orders) {
    if (ord.status === 'CANCELLED' || ord.status === 'EXPIRED') continue;
    grossBookingValueMinor += Math.round(ord.grandGrossVnd ?? ord.grandNetTotalVnd ?? 0);
    discountsMinor += Math.round(ord.grandDiscountVnd ?? 0);
    netRevenueMinor += Math.round(ord.grandNetTotalVnd ?? 0);

    if ((ord.grandNetTotalVnd ?? 0) < 0) discrepancyCount += 1;

    for (const so of ord.supplierOrders ?? []) {
      if (venueFilter && so.venueId !== venueFilter) continue;
      for (const ln of so.lines ?? []) {
        const lineNet = Math.round(ln.quote?.netTotalVnd ?? 0);
        const linePaid = Math.round(ln.paidAmountVnd ?? 0);
        if (linePaid < lineNet) accountsReceivableMinor += lineNet - linePaid;
        refundsMinor += Math.round(ln.refundedAmountVnd ?? 0);
      }
    }
  }

  // Detect duplicate idempotency keys in canonical ledger
  const seenKeys = new Set<string>();
  for (const entry of ledger) {
    if (!entry.idempotencyKey) continue;
    if (seenKeys.has(entry.idempotencyKey)) discrepancyCount += 1;
    else seenKeys.add(entry.idempotencyKey);
  }

  const platformCommissionMinor = Math.floor((netRevenueMinor * platformBps) / 10_000);
  const affiliateCommissionMinor = Math.floor((netRevenueMinor * affiliateBps) / 10_000);
  const partnerRevenueMinor = Math.max(0, netRevenueMinor - platformCommissionMinor - affiliateCommissionMinor);
  const accountsPayableMinor = partnerRevenueMinor + affiliateCommissionMinor;

  return {
    tenantScope: venueFilter ? `VENUE:${venueFilter}` : 'ALL_DEMO_TENANTS',
    currency: 'VND',
    grossBookingValueMinor,
    discountsMinor,
    netRevenueMinor,
    partnerRevenueMinor,
    platformCommissionMinor,
    affiliateCommissionMinor,
    refundsMinor,
    accountsReceivableMinor,
    accountsPayableMinor,
    discrepancyCount,
    realMoneyMoved: false,
    generatedAt: new Date().toISOString(),
  };
}

export function buildSettlementSchedule(
  ms: MultiServiceDatabase,
  periodLabel = 'Current Monthly Cycle'
): SettlementScheduleRow[] {
  const byPartner = new Map<string, { name: string; gross: number }>();
  for (const ord of ms.release03?.v3Orders ?? []) {
    if (ord.status === 'CANCELLED' || ord.status === 'EXPIRED') continue;
    for (const so of ord.supplierOrders ?? []) {
      const prev = byPartner.get(so.venueId) ?? { name: so.venueName, gross: 0 };
      prev.gross += (so.lines ?? []).reduce((s, l) => s + Math.round(l.quote?.netTotalVnd ?? 0), 0);
      byPartner.set(so.venueId, prev);
    }
  }
  return Array.from(byPartner.entries()).map(([partnerId, row]) => {
    const commissionMinor = Math.floor((row.gross * 1000) / 10_000);
    return {
      partnerId,
      partnerName: row.name,
      periodLabel,
      grossMinor: row.gross,
      commissionMinor,
      netPayoutMinor: Math.max(0, row.gross - commissionMinor),
      status: row.gross > 0 ? 'READY_FOR_REVIEW' : 'SCHEDULED_DEMO',
    };
  });
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw);
  // Neutralize spreadsheet formula prefixes
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportFinancialReportCsv(snapshot: FinancialOpsSnapshot, schedule: SettlementScheduleRow[]): string {
  const lines: string[] = [
    ['Metric', 'ValueMinor', 'Currency', 'TenantScope', 'RealMoneyMoved'].map(escapeCsvCell).join(','),
    ['GrossBookingValue', snapshot.grossBookingValueMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['Discounts', snapshot.discountsMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['NetRevenue', snapshot.netRevenueMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['PartnerRevenue', snapshot.partnerRevenueMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['PlatformCommission', snapshot.platformCommissionMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['AffiliateCommission', snapshot.affiliateCommissionMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['Refunds', snapshot.refundsMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['AccountsReceivable', snapshot.accountsReceivableMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    ['AccountsPayable', snapshot.accountsPayableMinor, snapshot.currency, snapshot.tenantScope, 'false'].map(escapeCsvCell).join(','),
    '',
    ['PartnerId', 'PartnerName', 'Period', 'GrossMinor', 'CommissionMinor', 'NetPayoutMinor', 'Status'].map(escapeCsvCell).join(','),
    ...schedule.map((s) =>
      [s.partnerId, s.partnerName, s.periodLabel, s.grossMinor, s.commissionMinor, s.netPayoutMinor, s.status]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];
  return lines.join('\n');
}
