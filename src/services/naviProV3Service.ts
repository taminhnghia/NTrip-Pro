import type { MultiServiceDatabase } from '../types/multiService';
import { runFinancialReconciliationV3 } from './financialIntegrityV3';

export interface NaviInsightItem {
  id: string;
  audience: 'CUSTOMER' | 'BUSINESS';
  title: string;
  explanation: string;
  metricLabel: string;
  groundedSource: string;
  engine: 'RULE_BASED_LOCAL';
}

/**
 * Navi Pro Intelligence V3 — Strictly deterministic RULE_BASED_LOCAL engine.
 * Grounded exclusively in persisted DEMO records. Zero paid API calls, zero fabricated metrics.
 */
export function generateNaviProInsightsV3(ms: MultiServiceDatabase): NaviInsightItem[] {
  const insights: NaviInsightItem[] = [];
  const publishedVenues = ms.venues.filter((v) => v.active && v.published !== false);
  const activeServices = ms.services.filter((s) => s.active);
  const activePackages = ms.packages.filter((p) => p.active);
  const recon = runFinancialReconciliationV3(ms);

  // Customer insights
  if (activePackages.length > 0) {
    const bestSaving = activePackages.reduce((best, p) => {
      const savePct = p.retailValueVnd > 0 ? Math.round(((p.retailValueVnd - p.priceVnd) / p.retailValueVnd) * 100) : 0;
      return savePct > best.savePct ? { pkg: p, savePct } : best;
    }, { pkg: activePackages[0], savePct: 0 });
    insights.push({
      id: 'nv-cus-pkg',
      audience: 'CUSTOMER',
      title: `Top bundle value: ${bestSaving.pkg.name}`,
      explanation: `Saves approximately ${bestSaving.savePct}% compared to retail value (${bestSaving.pkg.retailValueVnd.toLocaleString('en-US')} ₫) over ${bestSaving.pkg.totalSessions} session(s).`,
      metricLabel: `${bestSaving.savePct}% vs retail`,
      groundedSource: `service_packages (${activePackages.length} active)`,
      engine: 'RULE_BASED_LOCAL',
    });
  }

  const parallelEligible = activeServices.filter((s) => s.allowParallelDefault);
  insights.push({
    id: 'nv-cus-parallel',
    audience: 'CUSTOMER',
    title: `${parallelEligible.length} service(s) eligible for parallel scheduling`,
    explanation: `Combine eligible services at ${publishedVenues.length} published venue(s) in Experience Planner to reduce total visit duration without violating room/staff rules.`,
    metricLabel: `${parallelEligible.length}/${activeServices.length} services`,
    groundedSource: 'universal_services.allowParallelDefault',
    engine: 'RULE_BASED_LOCAL',
  });

  // Business insights
  insights.push({
    id: 'nv-biz-recon',
    audience: 'BUSINESS',
    title: recon.balanced ? 'Financial Ledger V3 is balanced' : 'Financial reconciliation variance detected',
    explanation: recon.balanced
      ? `Earned (${recon.actualEarnedRevenueVnd.toLocaleString('en-US')} ₫), Deferred (${recon.actualDeferredRevenueVnd.toLocaleString('en-US')} ₫), and Deposit Liability (${recon.actualDepositLiabilityVnd.toLocaleString('en-US')} ₫) match expected order states with zero variance.`
      : `Inspect Financial Reconciliation: Earned variance ${recon.earnedVarianceVnd.toLocaleString('en-US')} ₫, Deferred variance ${recon.deferredVarianceVnd.toLocaleString('en-US')} ₫, Duplicates ${recon.duplicateIdempotencyKeys.length}.`,
    metricLabel: recon.balanced ? '0 ₫ variance' : 'Check required',
    groundedSource: `canonical_ledger (${ms.release03?.canonicalLedger.length ?? 0} entries)`,
    engine: 'RULE_BASED_LOCAL',
  });

  const waitingWalkIns = (ms.walkInQueue ?? []).filter((w) => w.status === 'WAITING').length;
  const expiredHolds = (ms.release03?.v3Orders ?? []).filter((o) => o.status === 'EXPIRED').length;
  insights.push({
    id: 'nv-biz-ops',
    audience: 'BUSINESS',
    title: 'Live queue & hold status',
    explanation: `${waitingWalkIns} walk-in guest(s) waiting in queue; ${expiredHolds} expired V3 hold(s) recorded. Releasing overdue holds keeps inventory accurate.`,
    metricLabel: `${waitingWalkIns} waiting`,
    groundedSource: 'walk_in_queue & v3_orders',
    engine: 'RULE_BASED_LOCAL',
  });

  const affiliates = ms.release03?.affiliateAttributions ?? [];
  const activeComm = affiliates.filter((a) => a.status === 'APPROVED').reduce((s, a) => s + a.commissionVnd, 0);
  const revComm = affiliates.filter((a) => a.status === 'REVERSED').reduce((s, a) => s + a.commissionVnd, 0);
  insights.push({
    id: 'nv-biz-aff',
    audience: 'BUSINESS',
    title: 'Affiliate attribution summary',
    explanation: `${affiliates.length} attribution record(s) tracked; ${activeComm.toLocaleString('en-US')} ₫ approved commission and ${revComm.toLocaleString('en-US')} ₫ reversed on cancellations.`,
    metricLabel: `${affiliates.length} orders`,
    groundedSource: 'release03.affiliateAttributions',
    engine: 'RULE_BASED_LOCAL',
  });

  return insights;
}
