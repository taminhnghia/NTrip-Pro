// ============================================================================
// NTRIP PRO — MEGA RELEASE 07 · SECTION 13
// Navi Pro Intelligence V4 — Deterministic, Local, DB-Grounded Engine.
// External LLM/AI APIs are explicitly optional and disabled in DEMO mode.
// ============================================================================

import type { MultiServiceDatabase } from '../types/multiService';
import { generateNaviProInsightsV3, type NaviInsightItem } from './naviProV3Service';

export type NaviInsightCategoryV4 =
  | 'DISCOVERY'
  | 'IDLE_CAPACITY'
  | 'BOTTLENECK'
  | 'BUNDLE'
  | 'POPULAR_SERVICE'
  | 'RETENTION'
  | 'RECONCILIATION'
  | 'CROSS_SELL';

export interface NaviProInsightV4 extends NaviInsightItem {
  category: NaviInsightCategoryV4;
  severity: 'INFO' | 'ACTION' | 'ALERT';
  externalAiEnabled: false;
}

export interface NaviProReportV4 {
  engine: 'RULE_BASED_LOCAL';
  externalAiEnabled: false;
  externalAiNotice: string;
  generatedFromRecords: {
    venues: number;
    services: number;
    resources: number;
    bookings: number;
    ordersV3: number;
    packages: number;
  };
  insights: NaviProInsightV4[];
}

export function generateNaviProInsightsV4(ms: MultiServiceDatabase): NaviProReportV4 {
  const v3Insights = generateNaviProInsightsV3(ms);
  const insights: NaviProInsightV4[] = v3Insights.map((item) => {
    const category: NaviInsightCategoryV4 =
      item.id === 'nv-cus-pkg'
        ? 'BUNDLE'
        : item.id === 'nv-cus-parallel'
          ? 'DISCOVERY'
          : item.id === 'nv-biz-recon'
            ? 'RECONCILIATION'
            : item.id === 'nv-biz-ops'
              ? 'BOTTLENECK'
              : 'CROSS_SELL';
    const severity: NaviProInsightV4['severity'] =
      item.id === 'nv-biz-recon' && item.metricLabel !== '0 ₫ variance' ? 'ALERT' : 'INFO';
    return {
      ...item,
      category,
      severity,
      externalAiEnabled: false,
    };
  });

  const activeServices = ms.services.filter((s) => s.active);
  const activeResources = ms.resources.filter((r) => r.active);
  const bookings = ms.bookings ?? [];
  const ordersV3 = ms.release03?.v3Orders ?? [];
  const venues = ms.venues.filter((v) => v.active && v.published !== false);

  // 1. Idle Capacity Insight (real booked resource IDs vs active resources)
  const bookedResourceIds = new Set<string>();
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    for (const item of b.items ?? []) {
      for (const rId of item.assignedStaffIds ?? []) bookedResourceIds.add(rId);
      if (item.assignedRoomId) bookedResourceIds.add(item.assignedRoomId);
      for (const rId of item.assignedBedIds ?? []) bookedResourceIds.add(rId);
      for (const rId of item.assignedEquipmentIds ?? []) bookedResourceIds.add(rId);
    }
  }
  const idleResources = activeResources.filter((r) => !bookedResourceIds.has(r.id));
  insights.push({
    id: 'nv4-biz-idle-capacity',
    audience: 'BUSINESS',
    category: 'IDLE_CAPACITY',
    severity: idleResources.length > 0 ? 'ACTION' : 'INFO',
    title: `${idleResources.length} of ${activeResources.length} resource(s) currently have zero booked segments`,
    explanation:
      idleResources.length > 0
        ? `Sample unallocated resource(s): ${idleResources
            .slice(0, 3)
            .map((r) => r.name)
            .join(', ')}. Consider off-peak bundle pricing or walk-in assignment.`
        : 'All active rooms, staff stations, and equipment resources have at least one scheduled allocation.',
    metricLabel: `${idleResources.length} idle`,
    groundedSource: 'multiService.resources & multiService.bookings',
    engine: 'RULE_BASED_LOCAL',
    externalAiEnabled: false,
  });

  // 2. Popular Services (grounded strictly in persisted V3 order lines + bookings)
  const counts = new Map<string, { name: string; count: number }>();
  for (const ord of ordersV3) {
    if (ord.status === 'CANCELLED' || ord.status === 'EXPIRED') continue;
    for (const so of ord.supplierOrders ?? []) {
      for (const line of so.lines ?? []) {
        const key = line.title;
        const prev = counts.get(key) ?? { name: key, count: 0 };
        prev.count += Math.max(1, line.quantity ?? 1);
        counts.set(key, prev);
      }
    }
  }
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    for (const item of b.items ?? []) {
      const key = item.serviceName ?? item.serviceId;
      const prev = counts.get(key) ?? { name: key, count: 0 };
      prev.count += 1;
      counts.set(key, prev);
    }
  }
  const topServices = Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 3);
  insights.push({
    id: 'nv4-biz-popular',
    audience: 'BUSINESS',
    category: 'POPULAR_SERVICE',
    severity: 'INFO',
    title:
      topServices.length > 0
        ? `Top booked service: ${topServices[0].name}`
        : 'No completed or active service demand recorded yet',
    explanation:
      topServices.length > 0
        ? `Ranking from real local orders and bookings: ${topServices.map((s) => `${s.name} (${s.count})`).join(', ')}.`
        : 'Create bookings via Universal Cart or Multi-Service Builder to populate demand ranking.',
    metricLabel: topServices.length > 0 ? `${topServices[0].count} unit(s)` : '0 units',
    groundedSource: 'release03.v3Orders & multiService.bookings',
    engine: 'RULE_BASED_LOCAL',
    externalAiEnabled: false,
  });

  // 3. Cross-Selling Opportunity (multi-unit venues with >1 category)
  const categorySet = new Set(activeServices.map((s) => s.category));
  const multiUnitVenues = venues.filter(
    (v) => ms.businessUnits.filter((u) => u.venueId === v.id && u.active).length >= 2
  );
  insights.push({
    id: 'nv4-cus-cross-sell',
    audience: 'CUSTOMER',
    category: 'CROSS_SELL',
    severity: 'INFO',
    title: `${multiUnitVenues.length} venue(s) support single-visit multi-department combos`,
    explanation: `Across ${categorySet.size} active service categories, guests can combine multiple services into one unified itinerary with conflict-checked staff and rooms.`,
    metricLabel: `${categorySet.size} categories`,
    groundedSource: 'multiService.businessUnits & multiService.services',
    engine: 'RULE_BASED_LOCAL',
    externalAiEnabled: false,
  });

  // 4. Customer Retention (memberships / wallets expiring or low sessions)
  const wallets = ms.packageWallets ?? [];
  const activeWallets = wallets.filter((w) => w.remainingSessions > 0 && w.remainingSessions <= 2);
  insights.push({
    id: 'nv4-biz-retention',
    audience: 'BUSINESS',
    category: 'RETENTION',
    severity: activeWallets.length > 0 ? 'ACTION' : 'INFO',
    title: `${activeWallets.length} package wallet(s) approaching renewal (≤2 sessions left)`,
    explanation:
      activeWallets.length > 0
        ? `Follow up with ${activeWallets
            .slice(0, 3)
            .map((w) => `${w.customerName} (${w.remainingSessions} left)`)
            .join(', ')} to offer package renewal.`
        : `All ${wallets.length} tracked package wallet(s) have healthy session balances or no low-balance wallets yet.`,
    metricLabel: `${activeWallets.length} follow-up`,
    groundedSource: 'multiService.packageWallets',
    engine: 'RULE_BASED_LOCAL',
    externalAiEnabled: false,
  });

  // 5. Customer Discovery Price Snapshot
  if (activeServices.length > 0) {
    const prices = activeServices.map((s) => s.basePriceVnd).sort((a, b) => a - b);
    const minP = prices[0];
    const maxP = prices[prices.length - 1];
    insights.push({
      id: 'nv4-cus-budget',
      audience: 'CUSTOMER',
      category: 'DISCOVERY',
      severity: 'INFO',
      title: 'Live catalog price range (DEMO)',
      explanation: `${activeServices.length} active service(s) span ${minP.toLocaleString('en-US')} ₫ to ${maxP.toLocaleString('en-US')} ₫ before bundle discounts or vouchers.`,
      metricLabel: `From ${minP.toLocaleString('en-US')} ₫`,
      groundedSource: 'multiService.services.basePriceVnd',
      engine: 'RULE_BASED_LOCAL',
      externalAiEnabled: false,
    });
  }

  return {
    engine: 'RULE_BASED_LOCAL',
    externalAiEnabled: false,
    externalAiNotice:
      'External AI/LLM APIs are disabled in DEMO mode. All Navi Pro V4 insights are deterministic and grounded strictly in local IndexedDB records.',
    generatedFromRecords: {
      venues: venues.length,
      services: activeServices.length,
      resources: activeResources.length,
      bookings: bookings.length,
      ordersV3: ordersV3.length,
      packages: ms.packages.length,
    },
    insights,
  };
}
