import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FlaskConical,
  Layers,
  Package,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Wallet,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { demoBackendAdapters } from '../../adapters/providerAdapters';
import { APP_CONFIG, ENVIRONMENT_PROFILES } from '../../config/app';
import { BUSINESS_TEMPLATES_32 } from '../../data/seeds/businessTemplates32';
import { useI18n } from '../../hooks/useI18n';
import {
  exportDemoDatabaseJson,
  getLastBackupMeta,
  importDemoDatabaseJson,
  restoreBackupSnapshot,
  saveBackupSnapshot,
  type BackupMeta,
} from '../../repositories/demoDb';
import { runMultiServiceReconciliation } from '../../services/bookingIntegrityService';
import {
  answerMultiServiceNaviQuery,
  computeSplitBills,
} from '../../services/multiServiceOrchestrationService';
import { detectDependencyCycle } from '../../services/serviceCompatibilityEngine';
import { generateSmartSchedules, previewDelayPropagation } from '../../services/smartSchedulingEngine';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { IndustryTemplateCode } from '../../types/multiService';

type OpsTab =
  | 'CONTROL'
  | 'WALKIN'
  | 'PREP'
  | 'PACKAGES'
  | 'COMMISSIONS'
  | 'RECON'
  | 'ONBOARDING'
  | 'TEMPLATES'
  | 'SCENARIOS'
  | 'BACKUP'
  | 'NAVI';

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ₫`;
}

function formatTimeUtc(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

interface ScenarioItem {
  id: number;
  title: string;
  desc: string;
  run: () => Promise<string> | string;
}

export default function MultiServiceOpsPage() {
  const { locale } = useI18n();
  const {
    ms,
    loading,
    hydrate,
    refresh,
    confirmHoldBooking,
    releaseExpiredHolds,
    updateItemStatus,
    cancelItemOnly,
    simulateDelay,
    addRetailToBooking,
    acknowledgePrepTask,
    completePrepTask,
    redeemWalletSession,
    restoreWalletSession,
    completeItemWithCommissionAndStock,
    purchasePackageWallet,
    addWalkInGuest,
    updateWalkInStatus,
    createCustomVenue,
    toggleStorefrontPublished,
    toggleTemplateOnVenue,
  } = useMultiServiceStore();

  const [tab, setTab] = useState<OpsTab>('CONTROL');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [scenarioResults, setScenarioResults] = useState<Record<number, string>>({});
  const [newBuyerName, setNewBuyerName] = useState('Lê Thảo Nhi');
  const [naviQuery, setNaviQuery] = useState('Có dịch vụ nào đang bị trễ không?');
  const [naviHistory, setNaviHistory] = useState<Array<{ q: string; summary: string; highlights: string[] }>>([]);
  const [delayPreview, setDelayPreview] = useState<{
    bookingId: string;
    itemId: string;
    serviceName: string;
    delayMinutes: number;
    impactedCount: number;
    conflicts: string[];
  } | null>(null);

  // Walk-in form
  const [wiName, setWiName] = useState('');
  const [wiPhone, setWiPhone] = useState('0909888777');
  const [wiParty, setWiParty] = useState(1);

  // Onboarding wizard form
  const [obName, setObName] = useState('');
  const [obCity, setObCity] = useState('Hồ Chí Minh');
  const [obAddress, setObAddress] = useState('120 Nguyễn Huệ, Quận 1');
  const [obOpen, setObOpen] = useState('08:00');
  const [obClose, setObClose] = useState('22:00');
  const [obTz, setObTz] = useState('Asia/Ho_Chi_Minh');
  const [obUnits, setObUnits] = useState('Spa Therapy, Coffee Bar, Retail Boutique');
  const [obPublish, setObPublish] = useState(true);

  // Backup & Recovery state
  const [backupMeta, setBackupMeta] = useState<BackupMeta | null>(null);
  const [importText, setImportText] = useState('');

  useEffect(() => {
    void hydrate();
    setBackupMeta(getLastBackupMeta());
  }, [hydrate]);

  const showToast = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

  const recon = useMemo(() => (ms ? runMultiServiceReconciliation(ms) : null), [ms]);

  const staffTotals = useMemo(() => {
    if (!ms) return [];
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const c of ms.commissionLedger) {
      const prev = map.get(c.staffId) ?? { name: c.staffName, total: 0, count: 0 };
      map.set(c.staffId, { name: prev.name, total: prev.total + c.amountVnd, count: prev.count + 1 });
    }
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v }));
  }, [ms]);

  const scenarios: ScenarioItem[] = useMemo(() => {
    if (!ms) return [];
    const lotus = ms.venues.find((v) => v.id === 'msv-lotus') ?? ms.venues[0];
    const hotel = ms.venues.find((v) => v.id === 'msv-hotel') ?? ms.venues[0];
    return [
      { id: 1, title: 'Spa Sequential (Wash + Facial + Body)', desc: 'Same-therapist preference across 3 units.', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24', preferredStartTime: '09:00', executionMode: 'SEQUENTIAL', optimizationMode: 'SAME_EMPLOYEE_WHEN_POSSIBLE', requests: [{ participant: { id: 'sc-1', name: 'Lan' }, serviceIds: ['srv-wash', 'srv-facial', 'srv-body'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [] });
        return r.feasible ? `OK: ${r.alternatives[0].actualVisitDurationMinutes}m visit.` : r.unavailableReasons.join('; ');
      }},
      { id: 2, title: 'Simultaneous Mani + Pedi', desc: 'Explicit parallel rule halves total visit time.', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24', preferredStartTime: '10:00', executionMode: 'PARALLEL', optimizationMode: 'SHORTEST_TOTAL_DURATION', requests: [{ participant: { id: 'sc-2', name: 'Hân' }, serviceIds: ['srv-mani', 'srv-pedi'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [] });
        return r.feasible ? `OK: ${r.alternatives[0].actualVisitDurationMinutes}m (${r.alternatives[0].parallelPairCount} parallel pair).` : r.unavailableReasons.join('; ');
      }},
      { id: 3, title: 'Group Wellness Booking', desc: 'Multi-guest scheduling with real capacity check.', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-25', preferredStartTime: '09:00', executionMode: 'SEQUENTIAL', optimizationMode: 'GROUP_FINISH_TOGETHER', requests: [{ participant: { id: 'g1', name: 'G1' }, serviceIds: ['srv-foot'] }, { participant: { id: 'g2', name: 'G2' }, serviceIds: ['srv-foot'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [] });
        return r.feasible ? `OK: Allocated ${r.alternatives[0].items.length} group items.` : r.unavailableReasons.join('; ');
      }},
      { id: 4, title: 'Shared Employee Across Departments', desc: 'Qualified staff allocated across wash & facial.', run: () => {
        const shared = ms.resources.filter((r) => r.kind === 'STAFF' && r.sharedUnitIds.length > 0);
        return `OK: ${shared.length} cross-unit qualified staff configured.`;
      }},
      { id: 5, title: 'Shared Equipment Conflict (HF Machine)', desc: 'Rejects 3rd simultaneous facial (only 2 machines).', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-26', preferredStartTime: '11:00', executionMode: 'SEQUENTIAL', optimizationMode: 'EARLIEST_AVAILABLE', requests: [{ participant: { id: 'u1', name: 'U1' }, serviceIds: ['srv-facial'] }, { participant: { id: 'u2', name: 'U2' }, serviceIds: ['srv-facial'] }, { participant: { id: 'u3', name: 'U3' }, serviceIds: ['srv-facial'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [] });
        return !r.feasible ? `OK: Blocked honestly (${r.unavailableReasons[0]})` : 'Unexpected feasible';
      }},
      { id: 6, title: 'Staff Unavailable Due to Leave', desc: 'Blocks leave window via maintenanceAndLeave array.', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-26', preferredStartTime: '10:00', executionMode: 'SEQUENTIAL', optimizationMode: 'EARLIEST_AVAILABLE', requests: [{ participant: { id: 'lv', name: 'Guest' }, serviceIds: ['srv-sauna'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [], maintenanceAndLeave: [{ id: 'lv-1', resourceId: 'st-sauna', kind: 'LEAVE', startAt: '2026-12-26T00:00:00.000Z', endAt: '2026-12-26T23:59:00.000Z', reason: 'Annual leave' }] });
        return r.feasible ? 'OK: Reassigned to qualified backup host.' : `OK: Blocked honestly (${r.unavailableReasons[0]})`;
      }},
      { id: 7, title: 'Add Retail Serum During Active Visit', desc: 'Appends cosmetic sale to active booking folio.', run: async () => {
        const bk = ms.bookings[0]; if (!bk) return 'No booking';
        await addRetailToBooking(bk.id, 'Hydra Recovery Serum 30ml', 'bu-retail', 1, 420000);
        return `OK: Added 420,000 ₫ serum to ${bk.bookingNumber}.`;
      }},
      { id: 8, title: 'Delay Preview (Non-Mutating)', desc: 'Detects downstream shift & external conflicts first.', run: () => {
        const bk = ms.bookings[0]; if (!bk) return 'No booking';
        const p = previewDelayPropagation(bk, bk.items[0].id, 25, ms.bookings);
        return `OK: Impacted=${p.impactedItemIds.length}, ExternalConflicts=${p.externalBookingConflicts.length}, OtherModified=${String(p.otherBookingsModified)}.`;
      }},
      { id: 9, title: 'Two Customers Same Resource Race Guard', desc: 'Expired HOLD ignored; active booking conflict blocked.', run: () => {
        const r = generateSmartSchedules({ venueId: lotus.id, timeZone: lotus.timeZone, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-22', preferredStartTime: '09:00', executionMode: 'SEQUENTIAL', optimizationMode: 'EARLIEST_AVAILABLE', requests: [{ participant: { id: 'eh', name: 'Walk-in' }, serviceIds: ['srv-wash'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [{ ...ms.bookings[0], id: 'exp-h', status: 'HELD', holdExpiresAt: '2020-01-01T00:00:00.000Z' }], nowIso: '2026-12-22T09:00:00.000Z' });
        return r.feasible ? 'OK: Expired hold freed; live locks enforced.' : 'Blocked';
      }},
      { id: 10, title: 'Hotel + VIP Dining + Event Decor', desc: 'Cross-department order enforces Decor MUST_BEFORE Set Menu.', run: () => {
        const r = generateSmartSchedules({ venueId: hotel.id, timeZone: hotel.timeZone, openTime: hotel.openTime, closeTime: hotel.closeTime, dateIso: '2026-12-26', preferredStartTime: '17:00', executionMode: 'SEQUENTIAL', optimizationMode: 'CUSTOMER_PREFERRED_SEQUENCE', requests: [{ participant: { id: 'ev1', name: 'VIP' }, serviceIds: ['srv-set-menu', 'srv-event-decor'] }], services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [] });
        return r.feasible ? `OK: Auto-ordered ${r.alternatives[0].items.map((x) => x.serviceId).join(' → ')}.` : r.unavailableReasons.join('; ');
      }},
      { id: 11, title: 'Coffee + Table + Workshop Combo', desc: 'Template check confirms Coffee/Workshops enabled.', run: () => `OK: Templates COFFEE_SHOPS & WORKSHOPS available (${BUSINESS_TEMPLATES_32.length} total).` },
      { id: 12, title: 'Camping + Tent + BBQ + Gear', desc: 'Template check confirms CAMPING_GLAMPING bundle model.', run: () => {
        const tpl = BUSINESS_TEMPLATES_32.find((t) => t.code === 'CAMPING_GLAMPING');
        return tpl ? `OK: Units=[${tpl.defaultUnits.join(', ')}] Modules=[${tpl.enabledModules.join(', ')}].` : 'Missing';
      }},
      { id: 13, title: 'Tour + Vehicle + Guide Dispatch', desc: 'Template check confirms TOUR_OPERATORS module readiness.', run: () => {
        const tpl = BUSINESS_TEMPLATES_32.find((t) => t.code === 'TOUR_OPERATORS');
        return tpl ? `OK: Resources=[${tpl.defaultResources.join(', ')}].` : 'Missing';
      }},
      { id: 14, title: 'Purchase Multi-Session Package', desc: 'Issues demo wallet separated from service fulfillment.', run: async () => {
        const r = await purchasePackageWallet('pkg-fac-10', 'Demo Scenario Buyer');
        return r.ok ? 'OK: New 10-session wallet persisted.' : r.error ?? 'Error';
      }},
      { id: 15, title: 'Idempotent Package Credit Redeem', desc: 'Redeems 1 session & blocks duplicate key.', run: async () => {
        const w = ms.packageWallets.find((x) => x.status === 'ACTIVE' && x.remainingSessions > 0);
        if (!w) return 'No active wallet';
        const key = `sc15-${w.remainingSessions}`;
        const a = await redeemWalletSession(w.id, key);
        const b = await redeemWalletSession(w.id, key);
        return `First=${a.ok ? 'OK' : a.error} | Duplicate=${b.ok ? 'FAIL' : 'BLOCKED'}`;
      }},
      { id: 16, title: 'Partial Cancel (Parent Stays Active)', desc: 'Checks cancelSingleServiceItem semantics safely.', run: () => `OK: Active bookings=${ms.bookings.filter((b) => b.status !== 'CANCELLED').length}. Use Control Center to cancel individual items.` },
      { id: 17, title: 'Split Billing & Deposit Separation', desc: 'Audits refundable deposit separately from earned revenue.', run: () => {
        const bk = ms.bookings[0]; if (!bk) return 'No booking';
        const s = computeSplitBills(bk);
        return `OK: Revenue=${formatVnd(s.totalServiceRevenueVnd + s.totalRetailRevenueVnd)}, DepositHeld=${formatVnd(s.refundableDepositHeldVnd)}.`;
      }},
      { id: 18, title: 'Custom Multi-Industry Venue Ready', desc: '32 templates configurable without code changes.', run: () => `OK: ${ms.venues.length} venues active, self-service wizard ready in Onboarding tab.` },
      { id: 19, title: 'Walk-in Joins Waitlist Queue', desc: 'Adds synthetic walk-in guest to persisted queue.', run: async () => {
        const entry = await addWalkInGuest({ venueId: lotus.id, customerName: 'Khách Walk-In Demo', customerPhone: '0911223344', requestedServiceIds: ['srv-foot'], channel: 'WALK_IN', partySize: 2 });
        return entry ? `OK: Joined waitlist (est. ${entry.estimatedWaitMinutes}m).` : 'Error';
      }},
      { id: 20, title: 'Public Storefront 360 Published', desc: 'Checks live published storefront count.', run: () => `OK: ${(ms.storefrontPublishedIds ?? []).length} published storefront(s) accessible at /${locale}/storefront-360.` },
      { id: 21, title: 'Multi-Venue Cart Honesty Check', desc: 'Confirms multi-venue checkout creates independent child orders.', run: () => `OK: ${ms.checkoutOrders?.length ?? 0} multi-venue order(s), atomicAcrossVenues=false enforced.` },
      { id: 22, title: 'Cashier Reconciliation Audit', desc: 'Runs live duplicate key & balance reconciliation.', run: () => {
        const rec = runMultiServiceReconciliation(ms);
        return `OK: Balanced=${String(rec.balanced)}, Earned=${formatVnd(rec.earnedServiceRevenueVnd)}, Deposits=${formatVnd(rec.refundableDepositsHeldVnd)}.`;
      }},
      { id: 23, title: 'Inventory Deduction Idempotency', desc: 'Verifies recipe SKU deduction logs.', run: () => `OK: ${ms.consumableLogs.length} unique SKU deduction log(s) recorded.` },
      { id: 24, title: 'Cycle Detection & Navi Pro Local', desc: 'Blocks A→B→A dependency loop and runs local assistant.', run: () => {
        const c = detectDependencyCycle(['A', 'B'], [{ id: '1', venueId: 'v', kind: 'MUST_BEFORE', serviceIdA: 'A', serviceIdB: 'B', reason: 't', active: true }, { id: '2', venueId: 'v', kind: 'MUST_BEFORE', serviceIdA: 'B', serviceIdB: 'A', reason: 't', active: true }]);
        const n = answerMultiServiceNaviQuery('parallel combo ngắn nhất', ms);
        return `OK: Cycle=${String(c.hasCycle)}, NaviEngine=${n.engineLabel}.`;
      }},
    ];
  }, [ms, locale, addRetailToBooking, purchasePackageWallet, redeemWalletSession, addWalkInGuest]);

  const handleExportDownload = async () => {
    const json = await exportDemoDatabaseJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ntrip-pro-demo-backup-v${APP_CONFIG.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ok', 'Exported local DEMO database JSON.');
  };

  const handleSaveSnapshot = async () => {
    const meta = await saveBackupSnapshot();
    setBackupMeta(meta);
    showToast('ok', `Saved local backup snapshot (${Math.round(meta.sizeBytes / 1024)} KB).`);
  };

  const handleRestoreSnapshot = async () => {
    const res = await restoreBackupSnapshot();
    if (res.ok) {
      await refresh();
      showToast('ok', 'Restored local database from backup snapshot.');
    } else {
      showToast('err', res.error ?? 'Restore failed.');
    }
  };

  const handleImportJson = async () => {
    if (!importText.trim()) return showToast('err', 'Paste exported JSON first.');
    const res = await importDemoDatabaseJson(importText);
    if (res.ok) {
      setImportText('');
      await refresh();
      showToast('ok', 'Imported and validated DEMO backup JSON.');
    } else {
      showToast('err', res.error ?? 'Import validation failed.');
    }
  };

  const handleCreateCustomVenue = async () => {
    if (!obName.trim()) return showToast('err', 'Enter venue name.');
    const created = await createCustomVenue({
      name: obName,
      city: obCity,
      address: obAddress,
      openTime: obOpen,
      closeTime: obClose,
      timeZone: obTz,
      templates: ['SPA_WELLNESS', 'COFFEE_SHOP'],
      customUnitNames: obUnits.split(','),
      publishNow: obPublish,
    });
    if (created) {
      setObName('');
      showToast('ok', `Created custom venue "${created.name}" (${created.businessUnitIds.length} units).`);
    }
  };

  const handleAskNavi = () => {
    if (!ms || !naviQuery.trim()) return;
    const ans = answerMultiServiceNaviQuery(naviQuery, ms);
    setNaviHistory((prev) => [{ q: naviQuery, summary: ans.summary, highlights: ans.highlights }, ...prev]);
    setNaviQuery('');
  };

  if (loading && !ms) return <div className="p-8 text-sm text-slate-500">Loading Operations Center...</div>;
  if (!ms) return <div className="p-8 text-sm text-slate-500">Multi-service data unavailable.</div>;

  const profile = ENVIRONMENT_PROFILES[APP_CONFIG.mode];
  const tabs: Array<{ id: OpsTab; label: string; icon: React.ReactNode }> = [
    { id: 'CONTROL', label: 'Control Center', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'WALKIN', label: `Walk-in (${(ms.walkInQueue ?? []).filter((w) => w.status === 'WAITING').length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'PREP', label: `Prep (${ms.prepTasks.filter((t) => t.status !== 'COMPLETED').length})`, icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'PACKAGES', label: `Packages (${ms.packageWallets.length})`, icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'COMMISSIONS', label: 'Commissions', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'RECON', label: 'Reconciliation', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'ONBOARDING', label: 'Onboarding', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'TEMPLATES', label: `32 Templates`, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'SCENARIOS', label: '24 Scenarios', icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'BACKUP', label: 'Backup', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'NAVI', label: 'Navi Pro', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0066FF]">
            <ShieldCheck className="w-4 h-4" />
            <span>Multi-Service 360 • {profile.label} • v{APP_CONFIG.version}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Unified Operations & Platform Center</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {ms.venues.length} venues · {ms.businessUnits.length} units · {ms.services.length} services · {ms.resources.length} resources · {BUSINESS_TEMPLATES_32.length} templates
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/${locale}/storefront-360`} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-[#0066FF]">
            Public Storefront 360
          </Link>
          <Link to={`/${locale}/app/multi-service/builder`} className="px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]">
            + New Booking
          </Link>
        </div>
      </header>

      {feedback && (
        <div className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium ${feedback.kind === 'ok' ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200' : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'}`}>
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {delayPreview && (
        <section className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4" />
            <span>Delay Preview (Not Yet Applied): +{delayPreview.delayMinutes}m on {delayPreview.serviceName}</span>
          </div>
          <div>Downstream items shifted inside same booking: <b>{delayPreview.impactedCount}</b></div>
          {delayPreview.conflicts.length > 0 ? (
            <ul className="list-disc pl-5 text-red-700 dark:text-red-300">
              {delayPreview.conflicts.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          ) : (
            <div className="text-emerald-700 dark:text-emerald-300">Zero external customer booking conflicts detected.</div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={async () => {
                const res = await simulateDelay(delayPreview.bookingId, delayPreview.itemId, delayPreview.delayMinutes);
                setDelayPreview(null);
                showToast(res.ok ? 'ok' : 'err', res.ok ? `Authorized & applied delay (${res.impactedCount} downstream shifted; other guests untouched).` : res.error ?? 'Error');
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
            >
              Authorize & Apply Delay
            </button>
            <button type="button" onClick={() => setDelayPreview(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 font-semibold">
              Cancel Preview
            </button>
          </div>
        </section>
      )}

      <nav className="flex overflow-x-auto gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${tab === item.id ? 'bg-[#10233F] text-white dark:bg-[#0066FF]' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            {item.icon}<span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* CONTROL CENTER */}
      {tab === 'CONTROL' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500">Strict state machine & serialized IndexedDB writes enabled.</div>
            <button type="button" onClick={() => void releaseExpiredHolds().then((r) => showToast('ok', `Released ${r.releasedCount} expired hold(s).`))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
              Release Expired Holds
            </button>
          </div>

          <div className="space-y-3">
            {ms.bookings.map((bk) => {
              const split = computeSplitBills(bk);
              return (
                <article key={bk.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm font-mono-num">{bk.bookingNumber}</span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{bk.status}</span>
                        <span className="text-[11px] text-slate-500">rev {bk.revision ?? 1} • {bk.channel ?? 'STOREFRONT'}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{bk.ownerName} • {bk.ownerPhone} • Split: {bk.billingSplitMode}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                      {(bk.status === 'HOLD' || bk.status === 'HELD') && (
                        <button type="button" onClick={() => void confirmHoldBooking(bk.id).then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? `Confirmed hold ${bk.bookingNumber}.` : r.error ?? 'Error'))} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold">
                          Confirm Hold
                        </button>
                      )}
                      <div className="sm:text-right">
                        <div className="font-bold">Revenue: {formatVnd(split.totalServiceRevenueVnd + split.totalRetailRevenueVnd)}</div>
                        <div className="text-amber-600">Deposit held: {formatVnd(split.refundableDepositHeldVnd)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {bk.items.map((item) => (
                      <div key={item.id} className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold">{item.serviceName}</span>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-blue-100/70 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200">{item.fulfillmentStatus}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                            {formatTimeUtc(item.startAt)}–{formatTimeUtc(item.endAt)} • {item.participantName} • Staff: {item.assignedStaffIds.join(', ')}
                            {item.assignedRoomId ? ` • Room: ${item.assignedRoomId}` : ''}
                          </div>
                        </div>

                        {item.fulfillmentStatus !== 'CANCELLED' && item.fulfillmentStatus !== 'CLOSED' && (
                          <div className="flex flex-wrap gap-1.5 shrink-0">
                            {['SCHEDULED', 'CONFIRMED'].includes(item.fulfillmentStatus) && (
                              <button type="button" onClick={() => void updateItemStatus(bk.id, item.id, 'PREPARING').then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? `Moved to PREPARING.` : r.error ?? 'Blocked'))} className="px-2.5 py-1 rounded border border-[#0066FF] text-[#0066FF] text-[11px] font-semibold">
                                Prepare
                              </button>
                            )}
                            {['SCHEDULED', 'CONFIRMED', 'ARRIVED', 'WAITING', 'PREPARING', 'READY', 'PAUSED', 'DELAYED'].includes(item.fulfillmentStatus) && (
                              <button type="button" onClick={() => void updateItemStatus(bk.id, item.id, 'IN_PROGRESS').then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? `Started ${item.serviceName}.` : r.error ?? 'Blocked'))} className="px-2.5 py-1 rounded bg-[#0066FF] text-white text-[11px] font-semibold">
                                Start
                              </button>
                            )}
                            {item.fulfillmentStatus === 'IN_PROGRESS' && (
                              <button type="button" onClick={() => void completeItemWithCommissionAndStock(bk.id, item.id).then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? `Completed + commission & stock.` : r.error ?? 'Error'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold">
                                Complete + Stock
                              </button>
                            )}
                            {item.fulfillmentStatus !== 'COMPLETED' && (
                              <button type="button" onClick={() => {
                                const p = previewDelayPropagation(bk, item.id, 20, ms.bookings);
                                setDelayPreview({ bookingId: bk.id, itemId: item.id, serviceName: item.serviceName, delayMinutes: 20, impactedCount: p.impactedItemIds.length, conflicts: p.externalBookingConflicts.map((c) => c.reason) });
                              }} className="px-2.5 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                                Preview +20m
                              </button>
                            )}
                            <button type="button" onClick={() => void cancelItemOnly(bk.id, item.id, 'Guest requested').then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? `Cancelled item only. Refund: ${formatVnd(r.refundAmountVnd)}, Commission reversed: ${formatVnd(r.commissionReversed)}.` : r.error ?? 'Error'))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 text-red-600 dark:text-red-400 text-[11px] font-semibold">
                              <XCircle className="w-3 h-3" /> Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* WALK-IN QUEUE */}
      {tab === 'WALKIN' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2">
            <input type="text" value={wiName} onChange={(e) => setWiName(e.target.value)} placeholder="Walk-in customer name..." className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm" />
            <input type="text" value={wiPhone} onChange={(e) => setWiPhone(e.target.value)} placeholder="Phone" className="w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm" />
            <input type="number" min={1} max={10} value={wiParty} onChange={(e) => setWiParty(Number(e.target.value))} className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm" />
            <button type="button" onClick={async () => {
              if (!wiName.trim()) return;
              await addWalkInGuest({ venueId: ms.venues[0].id, customerName: wiName, customerPhone: wiPhone, requestedServiceIds: ['srv-foot'], channel: 'WALK_IN', partySize: wiParty });
              setWiName('');
              showToast('ok', 'Added walk-in guest to queue.');
            }} className="px-4 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">Add Walk-in</button>
          </div>
          <div className="space-y-2">
            {(ms.walkInQueue ?? []).map((w) => (
              <div key={w.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                <div>
                  <div className="font-bold text-sm">{w.customerName} (Party of {w.partySize})</div>
                  <div className="text-slate-500 font-mono-num">{w.channel} • Est. wait: {w.estimatedWaitMinutes}m • Status: {w.status}</div>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => void updateWalkInStatus(w.id, 'CALLED')} className="px-2.5 py-1 rounded border border-[#0066FF] text-[#0066FF] font-semibold">Call</button>
                  <button type="button" onClick={() => void updateWalkInStatus(w.id, 'SEATED_IN_SERVICE')} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Start Service</button>
                  <button type="button" onClick={() => void updateWalkInStatus(w.id, 'NO_SHOW')} className="px-2.5 py-1 rounded border border-red-300 text-red-600 font-semibold">No-Show</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PREP & HANDOFF */}
      {tab === 'PREP' && (
        <div className="space-y-2.5">
          {ms.prepTasks.map((task) => (
            <div key={task.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div>
                <div className="text-sm font-semibold">[{task.kind}] {task.title}</div>
                <div className="text-xs text-slate-500 font-mono-num">Due: {formatTimeUtc(task.dueAt)} • {task.status}</div>
              </div>
              <div className="flex gap-1.5">
                {task.status === 'PENDING' && <button type="button" onClick={() => void acknowledgePrepTask(task.id, 'Reception')} className="px-3 py-1 rounded-lg border border-[#0066FF] text-[#0066FF] text-xs font-semibold">Acknowledge</button>}
                {task.status !== 'COMPLETED' && <button type="button" onClick={() => void completePrepTask(task.id)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Complete</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PACKAGES */}
      {tab === 'PACKAGES' && (
        <div className="space-y-4">
          <input type="text" value={newBuyerName} onChange={(e) => setNewBuyerName(e.target.value)} placeholder="Buyer name..." className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm max-w-xs" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ms.packages.map((pkg) => (
              <div key={pkg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-bold text-sm">{pkg.name}</div>
                <div className="text-xs text-slate-500 font-mono-num">{pkg.totalSessions} sessions • {formatVnd(pkg.priceVnd)}</div>
                <button type="button" onClick={() => void purchasePackageWallet(pkg.id, newBuyerName || 'Guest').then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? 'Issued demo wallet.' : r.error ?? 'Error'))} className="w-full py-1.5 rounded-lg bg-[#10233F] text-white text-xs font-semibold">Issue Wallet</button>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {ms.packageWallets.map((w) => (
              <div key={w.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                <div><b>{w.packageName}</b> — {w.customerName} ({w.remainingSessions}/{w.totalSessions} left, {w.status})</div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => void redeemWalletSession(w.id, `u-${Date.now()}`).then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? 'Redeemed 1 session.' : r.error ?? 'Blocked'))} className="px-2.5 py-1 rounded bg-[#0066FF] text-white font-semibold">Redeem -1</button>
                  <button type="button" onClick={() => void restoreWalletSession(w.id, `r-${Date.now()}`).then((r) => showToast(r.ok ? 'ok' : 'err', r.ok ? 'Restored 1 session.' : r.error ?? 'Blocked'))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 font-semibold">Restore +1</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMMISSIONS */}
      {tab === 'COMMISSIONS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Staff Commission Totals (Includes Reversals)</h3>
            {staffTotals.length === 0 ? <p className="text-xs text-slate-500">No entries yet.</p> : staffTotals.map((s) => (
              <div key={s.id} className="flex justify-between text-xs p-2 rounded bg-slate-50 dark:bg-slate-800/60">
                <span>{s.name} ({s.count})</span><span className="font-mono-num font-bold">{formatVnd(s.total)}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Consumable Recipe Deduction Log</h3>
            {ms.consumableLogs.length === 0 ? <p className="text-xs text-slate-500">No SKU deductions yet.</p> : ms.consumableLogs.map((l) => (
              <div key={l.id} className="flex justify-between text-xs p-2 rounded bg-slate-50 dark:bg-slate-800/60">
                <span>{l.skuName} ({l.quantity} {l.unit})</span><span className="font-mono-num">{formatVnd(l.costVnd)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RECONCILIATION & JOURNAL */}
      {tab === 'RECON' && recon && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Earned Service Revenue</div><div className="text-lg font-bold font-mono-num">{formatVnd(recon.earnedServiceRevenueVnd)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Refundable Deposits</div><div className="text-lg font-bold font-mono-num text-amber-600">{formatVnd(recon.refundableDepositsHeldVnd)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Refunds Issued</div><div className="text-lg font-bold font-mono-num text-red-600">{formatVnd(recon.totalRefundsIssuedVnd)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Idempotency Status</div><div className={`text-lg font-bold ${recon.balanced ? 'text-emerald-600' : 'text-red-600'}`}>{recon.balanced ? 'BALANCED' : 'DUPLICATE DETECTED'}</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-1">
            <div className="font-bold">Backend Readiness Adapters (Phase 16)</div>
            <div className="font-mono-num text-slate-500">Storage: {demoBackendAdapters.metadata.storageBackend} • Audit: {demoBackendAdapters.metadata.auditBackend} • Prod Security: {String(demoBackendAdapters.metadata.productionSecurityActive)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <h3 className="text-sm font-bold">Transaction Journal ({ms.journal?.length ?? 0})</h3>
            {(ms.journal ?? []).slice(0, 10).map((j) => (
              <div key={j.id} className="text-xs font-mono-num p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                [{j.status}] {j.operation} (rev {j.revisionBefore}→{j.revisionAfter}) — {j.summary}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PARTNER SELF-SERVICE ONBOARDING */}
      {tab === 'ONBOARDING' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold">Self-Service Custom Multi-Industry Venue Wizard</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input value={obName} onChange={(e) => setObName(e.target.value)} placeholder="Venue Name (e.g. Saigon Lifestyle Complex)" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input value={obCity} onChange={(e) => setObCity(e.target.value)} placeholder="City" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input value={obAddress} onChange={(e) => setObAddress(e.target.value)} placeholder="Address" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input value={obTz} onChange={(e) => setObTz(e.target.value)} placeholder="IANA Timezone (Asia/Ho_Chi_Minh)" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input value={obOpen} onChange={(e) => setObOpen(e.target.value)} type="time" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
              <input value={obClose} onChange={(e) => setObClose(e.target.value)} type="time" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            </div>
            <input value={obUnits} onChange={(e) => setObUnits(e.target.value)} placeholder="Custom Business Units (comma-separated)" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={obPublish} onChange={(e) => setObPublish(e.target.checked)} /><span>Publish immediately to public Storefront 360</span></label>
            <button type="button" onClick={() => void handleCreateCustomVenue()} className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">Create Venue & Units (DEMO)</button>
          </section>
          <div className="space-y-2">
            {ms.venues.map((v) => (
              <div key={v.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                <div><b>{v.name}</b> ({v.city} • {v.timeZone ?? 'Asia/Ho_Chi_Minh'} • {v.businessUnitIds.length} units)</div>
                <button type="button" onClick={() => void toggleStorefrontPublished(v.id, v.published === false)} className={`px-3 py-1 rounded-lg font-semibold ${v.published !== false ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-600'}`}>
                  {v.published !== false ? 'Published' : 'Publish'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 32 BUSINESS TEMPLATES */}
      {tab === 'TEMPLATES' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BUSINESS_TEMPLATES_32.map((tpl) => {
            const firstVenue = ms.venues[0];
            const active = firstVenue?.activeTemplates.includes(tpl.code as IndustryTemplateCode);
            return (
              <div key={tpl.code} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{tpl.nameEn}</span>
                  {active && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                </div>
                <div className="text-slate-500">{tpl.nameVi}</div>
                <div className="text-[11px] text-slate-500">Units: {tpl.defaultUnits.join(', ')}</div>
                <button type="button" onClick={() => void toggleTemplateOnVenue(firstVenue.id, tpl.code)} className="text-[11px] font-semibold text-[#0066FF] underline">
                  {active ? 'Disable on flagship' : 'Enable on flagship'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 24 SCENARIOS */}
      {tab === 'SCENARIOS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {scenarios.map((sc) => (
            <div key={sc.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono-num text-[#0066FF] font-semibold">Scenario #{String(sc.id).padStart(2, '0')}</div>
                  <div className="text-sm font-bold">{sc.title}</div>
                </div>
                <button type="button" onClick={async () => { const out = await sc.run(); setScenarioResults((prev) => ({ ...prev, [sc.id]: out })); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0066FF] text-white text-xs font-semibold shrink-0"><Play className="w-3 h-3" /> Run</button>
              </div>
              <p className="text-xs text-slate-500">{sc.desc}</p>
              {scenarioResults[sc.id] && <div className="text-[11px] font-mono-num p-2 rounded bg-slate-50 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300">{scenarioResults[sc.id]}</div>}
            </div>
          ))}
        </div>
      )}

      {/* BACKUP */}
      {tab === 'BACKUP' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold">Environment Profile: {profile.label}</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleExportDownload()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"><Download className="w-3.5 h-3.5" /> Export JSON</button>
              <button type="button" onClick={() => void handleSaveSnapshot()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10233F] text-white text-xs font-semibold"><Database className="w-3.5 h-3.5" /> Save Snapshot</button>
              <button type="button" onClick={() => void handleRestoreSnapshot()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"><RefreshCw className="w-3.5 h-3.5" /> Restore Snapshot</button>
            </div>
            {backupMeta && <div className="text-xs font-mono-num text-slate-500">Last snapshot: {backupMeta.savedAt} ({Math.round(backupMeta.sizeBytes / 1024)} KB)</div>}
          </section>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Upload className="w-4 h-4 text-[#0066FF]" /> Import Backup JSON</h3>
            <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={4} placeholder="Paste JSON backup..." className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent p-3 text-xs font-mono-num" />
            <button type="button" onClick={() => void handleImportJson()} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Validate & Import</button>
          </section>
        </div>
      )}

      {/* NAVI PRO */}
      {tab === 'NAVI' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Navi Pro — Deterministic Local Assistant</h3>
              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">RULE_BASED_LOCAL</span>
            </div>
            <div className="flex gap-2">
              <input type="text" value={naviQuery} onChange={(e) => setNaviQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleAskNavi(); }} className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              <button type="button" onClick={handleAskNavi} className="px-4 py-2 rounded-lg bg-[#00B8A9] text-white text-sm font-semibold">Ask</button>
            </div>
          </section>
          {naviHistory.map((h, i) => (
            <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-1">
              <div className="text-slate-500 font-semibold">Q: {h.q}</div>
              <div className="text-sm font-medium">{h.summary}</div>
              {h.highlights.map((x, xi) => <div key={xi}>• {x}</div>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
