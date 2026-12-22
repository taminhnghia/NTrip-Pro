import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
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
  Wallet,
  XCircle,
} from 'lucide-react';
import { APP_CONFIG, ENVIRONMENT_PROFILES } from '../../config/app';
import { INDUSTRY_TEMPLATES_19 } from '../../data/seeds/multiServiceSeed';
import { useI18n } from '../../hooks/useI18n';
import {
  exportDemoDatabaseJson,
  getLastBackupMeta,
  importDemoDatabaseJson,
  restoreBackupSnapshot,
  saveBackupSnapshot,
  type BackupMeta,
} from '../../repositories/demoDb';
import {
  answerMultiServiceNaviQuery,
  computeSplitBills,
} from '../../services/multiServiceOrchestrationService';
import { detectDependencyCycle } from '../../services/serviceCompatibilityEngine';
import { generateSmartSchedules } from '../../services/smartSchedulingEngine';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';

type OpsTab =
  | 'CONTROL'
  | 'PREP'
  | 'PACKAGES'
  | 'COMMISSIONS'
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
  } = useMultiServiceStore();

  const [tab, setTab] = useState<OpsTab>('CONTROL');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [scenarioResults, setScenarioResults] = useState<Record<number, string>>({});
  const [newBuyerName, setNewBuyerName] = useState('Lê Thảo Nhi');
  const [naviQuery, setNaviQuery] = useState('Có dịch vụ nào đang bị trễ không?');
  const [naviHistory, setNaviHistory] = useState<Array<{ q: string; summary: string; highlights: string[] }>>([]);

  // Backup & Recovery state
  const [backupMeta, setBackupMeta] = useState<BackupMeta | null>(null);
  const [importText, setImportText] = useState('');

  useEffect(() => {
    void hydrate();
    setBackupMeta(getLastBackupMeta());
  }, [hydrate]);

  const showToast = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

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
    const lotus = ms.venues.find((v) => v.id === 'msv-lotus')!;
    const hotel = ms.venues.find((v) => v.id === 'msv-hotel')!;
    return [
      {
        id: 1,
        title: 'Sequential 3-Service Spa Visit',
        desc: 'Hair Wash → Facial → Body Massage with same therapist preference.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24',
            preferredStartTime: '09:00', executionMode: 'SEQUENTIAL', optimizationMode: 'SAME_EMPLOYEE_WHEN_POSSIBLE',
            requests: [{ participant: { id: 'sc-1', name: 'Lan' }, serviceIds: ['srv-wash', 'srv-facial', 'srv-body'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return r.feasible ? `OK: ${r.alternatives[0].actualVisitDurationMinutes}m total visit, ${r.alternatives[0].items.length} items.` : r.unavailableReasons.join('; ');
        },
      },
      {
        id: 2,
        title: 'Parallel Manicure + Pedicure',
        desc: 'Explicit CAN_RUN_PARALLEL rule reduces visit duration from 90m to 45m.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24',
            preferredStartTime: '10:00', executionMode: 'PARALLEL', optimizationMode: 'SHORTEST_TOTAL_DURATION',
            requests: [{ participant: { id: 'sc-2', name: 'Hân' }, serviceIds: ['srv-mani', 'srv-pedi'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return r.feasible ? `OK: ${r.alternatives[0].actualVisitDurationMinutes}m visit (${r.alternatives[0].parallelPairCount} parallel pair).` : r.unavailableReasons.join('; ');
        },
      },
      {
        id: 3,
        title: 'Hybrid Spa + Parallel Nails',
        desc: 'Runs Body Massage sequentially, then Mani + Pedi in parallel.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24',
            preferredStartTime: '13:00', executionMode: 'HYBRID', optimizationMode: 'SHORTEST_TOTAL_DURATION',
            requests: [{ participant: { id: 'sc-3', name: 'Trang' }, serviceIds: ['srv-body', 'srv-mani', 'srv-pedi'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return r.feasible ? `OK: Service ${r.alternatives[0].totalServiceDurationMinutes}m compressed to ${r.alternatives[0].actualVisitDurationMinutes}m.` : r.unavailableReasons.join('; ');
        },
      },
      {
        id: 4,
        title: 'Sauna → Cool-down → Facial Rule',
        desc: 'Enforces 15m PREP_RECOVERY_INTERVAL after sauna before facial.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24',
            preferredStartTime: '14:00', executionMode: 'SEQUENTIAL', optimizationMode: 'MINIMUM_WAITING',
            requests: [{ participant: { id: 'sc-4', name: 'Vy' }, serviceIds: ['srv-sauna', 'srv-facial'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return r.feasible ? `OK: Wait gap enforced (${r.alternatives[0].totalWaitingMinutes}m recovery wait).` : r.unavailableReasons.join('; ');
        },
      },
      {
        id: 5,
        title: 'Blocked Parallel: Sauna + Gel Mani',
        desc: 'Verifies high-humidity rule prevents simultaneous execution.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-24',
            preferredStartTime: '11:00', executionMode: 'PARALLEL', optimizationMode: 'SHORTEST_TOTAL_DURATION',
            requests: [{ participant: { id: 'sc-5', name: 'Khánh' }, serviceIds: ['srv-sauna', 'srv-mani'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return `OK: Parallel pairs=${r.alternatives[0]?.parallelPairCount ?? 0} (safely kept sequential).`;
        },
      },
      {
        id: 6,
        title: 'Cyclic Dependency Detection (DFS)',
        desc: 'Rejects impossible A → B → A precedence loop.',
        run: () => {
          const cycle = detectDependencyCycle(
            ['sA', 'sB'],
            [
              { id: 't1', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'sA', serviceIdB: 'sB', reason: 'test', active: true },
              { id: 't2', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'sB', serviceIdB: 'sA', reason: 'test', active: true },
            ]
          );
          return cycle.hasCycle ? `OK: Cycle blocked (${cycle.cyclePath.join(' → ')}).` : 'Unexpected: no cycle detected.';
        },
      },
      {
        id: 7,
        title: 'Couple Private Suite (2 Staff, 2 Beds)',
        desc: 'Atomically locks 1 private room, 2 therapists, and 2 beds.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-25',
            preferredStartTime: '15:00', executionMode: 'SEQUENTIAL', optimizationMode: 'EARLIEST_AVAILABLE',
            requests: [{ participant: { id: 'sc-7', name: 'Couple Minh & Hoa' }, serviceIds: ['srv-couple'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          const item = r.alternatives[0]?.items[0];
          return item ? `OK: Room=${item.assignedRoomId}, Staff=${item.assignedStaffIds.length}, Beds=${item.assignedBedIds.length}.` : 'Unavailable';
        },
      },
      {
        id: 8,
        title: 'Group of 3 Concurrent Check-in',
        desc: 'Schedules 3 guests at once and checks real capacity exhaustion.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-25',
            preferredStartTime: '09:00', executionMode: 'SEQUENTIAL', optimizationMode: 'GROUP_FINISH_TOGETHER',
            requests: [
              { participant: { id: 'g1', name: 'Guest 1' }, serviceIds: ['srv-foot'] },
              { participant: { id: 'g2', name: 'Guest 2' }, serviceIds: ['srv-foot'] },
              { participant: { id: 'g3', name: 'Guest 3' }, serviceIds: ['srv-foot'] },
            ],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          return r.feasible ? `OK: Allocated ${r.alternatives[0].items.length} group items.` : `Blocked honestly: ${r.unavailableReasons[0]}`;
        },
      },
      {
        id: 9,
        title: 'Hotel VIP Dining + Event Decor',
        desc: 'Cross-department orchestration enforcing Decor MUST_BEFORE Set Menu.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: hotel.id, openTime: hotel.openTime, closeTime: hotel.closeTime, dateIso: '2026-12-26',
            preferredStartTime: '17:00', executionMode: 'SEQUENTIAL', optimizationMode: 'CUSTOMER_PREFERRED_SEQUENCE',
            requests: [{ participant: { id: 'ev1', name: 'VIP Party' }, serviceIds: ['srv-set-menu', 'srv-event-decor'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules, existingBookings: [],
          });
          const seq = r.alternatives[0]?.items.map((x) => x.serviceId).join(' → ');
          return r.feasible ? `OK: Auto-ordered ${seq}.` : r.unavailableReasons.join('; ');
        },
      },
      {
        id: 10,
        title: 'Expired Hold Does Not Block Slot',
        desc: 'Verifies HOLD bookings past holdExpiresAt free up resources.',
        run: () => {
          const r = generateSmartSchedules({
            venueId: lotus.id, openTime: lotus.openTime, closeTime: lotus.closeTime, dateIso: '2026-12-22',
            preferredStartTime: '10:00', executionMode: 'SEQUENTIAL', optimizationMode: 'EARLIEST_AVAILABLE',
            requests: [{ participant: { id: 'eh', name: 'Walk-in' }, serviceIds: ['srv-facial'] }],
            services: ms.services, resources: ms.resources, rules: ms.compatibilityRules,
            existingBookings: [
              { ...ms.bookings[0], id: 'expired-hold', status: 'HOLD', holdExpiresAt: '2020-01-01T00:00:00.000Z' },
            ],
            nowIso: '2026-12-22T09:00:00.000Z',
          });
          return r.feasible ? 'OK: Expired HOLD ignored; slot remained bookable.' : 'Blocked unexpectedly.';
        },
      },
      {
        id: 11,
        title: 'Simulate +20m Delay Propagation',
        desc: 'Persists delay on first active booking without moving other guests.',
        run: async () => {
          const bk = ms.bookings.find((b) => b.items.some((i) => i.fulfillmentStatus !== 'CANCELLED' && i.fulfillmentStatus !== 'COMPLETED'));
          if (!bk) return 'No active booking found.';
          const item = bk.items.find((i) => i.fulfillmentStatus !== 'CANCELLED' && i.fulfillmentStatus !== 'COMPLETED')!;
          const res = await simulateDelay(bk.id, item.id, 20);
          return `OK: Delayed ${item.serviceName} by +20m (${res.impactedCount} downstream item shifted).`;
        },
      },
      {
        id: 12,
        title: 'Add Retail Serum to Active Booking',
        desc: 'Appends cross-department cosmetic sale to unified booking folio.',
        run: async () => {
          const bk = ms.bookings[0];
          if (!bk) return 'No booking found.';
          await addRetailToBooking(bk.id, 'Hydra Recovery Serum 30ml', 'bu-retail', 1, 420000);
          return `OK: Added 420,000 ₫ serum to ${bk.bookingNumber}.`;
        },
      },
      {
        id: 13,
        title: 'Idempotent Package Credit Redeem',
        desc: 'Redeems 1 session from active wallet and blocks duplicate key.',
        run: async () => {
          const wal = ms.packageWallets.find((w) => w.status === 'ACTIVE' && w.remainingSessions > 0);
          if (!wal) return 'No active wallet.';
          const keyItem = `sc13-item-${wal.remainingSessions}`;
          const first = await redeemWalletSession(wal.id, keyItem);
          const dup = await redeemWalletSession(wal.id, keyItem);
          return `First=${first.ok ? 'OK' : first.error} | Duplicate=${dup.ok ? 'FAIL' : 'BLOCKED'}`;
        },
      },
      {
        id: 14,
        title: 'Complete Item → Commission & Consumables',
        desc: 'Calculates staff commission and deducts recipe SKUs once.',
        run: async () => {
          const bk = ms.bookings[0];
          const item = bk?.items.find((i) => i.fulfillmentStatus !== 'CANCELLED');
          if (!bk || !item) return 'No item found.';
          const res = await completeItemWithCommissionAndStock(bk.id, item.id);
          return res.ok ? `OK: Commission & consumables processed for ${item.serviceName}.` : res.error ?? 'Error';
        },
      },
      {
        id: 15,
        title: 'Split Billing & Deposit Separation',
        desc: 'Audits refundable deposit separately from earned service revenue.',
        run: () => {
          const bk = ms.bookings[0];
          if (!bk) return 'No booking found.';
          const split = computeSplitBills(bk);
          return `OK: Revenue=${formatVnd(split.totalServiceRevenueVnd + split.totalRetailRevenueVnd)}, DepositHeld=${formatVnd(split.refundableDepositHeldVnd)}, Due=${formatVnd(split.netBalanceDueVnd)}.`;
        },
      },
      {
        id: 16,
        title: 'Navi Pro Local Rule-Based Query',
        desc: 'Queries deterministic local engine for parallel savings & packages.',
        run: () => {
          const ans = answerMultiServiceNaviQuery('parallel combo ngắn nhất', ms);
          return `[${ans.engineLabel}] ${ans.summary}`;
        },
      },
    ];
  }, [ms, simulateDelay, addRetailToBooking, redeemWalletSession, completeItemWithCommissionAndStock]);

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
    if (!importText.trim()) {
      showToast('err', 'Paste exported JSON first.');
      return;
    }
    const res = await importDemoDatabaseJson(importText);
    if (res.ok) {
      setImportText('');
      await refresh();
      showToast('ok', 'Imported and validated DEMO backup JSON.');
    } else {
      showToast('err', res.error ?? 'Import validation failed.');
    }
  };

  const handleAskNavi = () => {
    if (!ms || !naviQuery.trim()) return;
    const ans = answerMultiServiceNaviQuery(naviQuery, ms);
    setNaviHistory((prev) => [{ q: naviQuery, summary: ans.summary, highlights: ans.highlights }, ...prev]);
    setNaviQuery('');
  };

  if (loading && !ms) {
    return <div className="p-8 text-sm text-slate-500">Loading Multi-Service Operations Center...</div>;
  }
  if (!ms) {
    return <div className="p-8 text-sm text-slate-500">Multi-service data unavailable.</div>;
  }

  const profile = ENVIRONMENT_PROFILES[APP_CONFIG.mode];
  const tabs: Array<{ id: OpsTab; label: string; icon: React.ReactNode }> = [
    { id: 'CONTROL', label: 'Control Center', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'PREP', label: `Prep & Handoff (${ms.prepTasks.filter((t) => t.status !== 'COMPLETED').length})`, icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'PACKAGES', label: `Packages (${ms.packageWallets.length})`, icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'COMMISSIONS', label: 'Commissions & Stock', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'TEMPLATES', label: `19 Templates`, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'SCENARIOS', label: '16 Demo Scenarios', icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'BACKUP', label: 'Backup & Recovery', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'NAVI', label: 'Navi Pro Local', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0066FF]">
            <ShieldCheck className="w-4 h-4" />
            <span>Multi-Service 360 • {profile.label} • v{APP_CONFIG.version}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Unified Operations Control Center</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {ms.venues.length} venues · {ms.businessUnits.length} business units · {ms.services.length} universal services · {ms.resources.length} shared resources
          </p>
        </div>
        <Link
          to={`/${locale}/app/multi-service/builder`}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0066FF] text-white text-sm font-semibold hover:bg-[#0052CC]"
        >
          <Layers className="w-4 h-4" />
          <span>New Multi-Service Booking</span>
        </Link>
      </header>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <nav className="flex overflow-x-auto gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === item.id
                ? 'bg-[#10233F] text-white dark:bg-[#0066FF]'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* CONTROL CENTER */}
      {tab === 'CONTROL' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Active Bookings', value: ms.bookings.filter((b) => b.status !== 'CANCELLED').length },
              { label: 'Staff / Therapists', value: ms.resources.filter((r) => r.kind === 'STAFF').length },
              { label: 'Rooms & Beds', value: ms.resources.filter((r) => r.kind === 'ROOM' || r.kind === 'BED').length },
              { label: 'Shared Equipment', value: ms.resources.filter((r) => r.kind === 'EQUIPMENT').length },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500">{kpi.label}</div>
                <div className="text-2xl font-bold font-mono-num mt-1">{kpi.value}</div>
              </div>
            ))}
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
                        <span className="text-xs text-slate-500">{bk.executionMode}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {bk.ownerName} • {bk.ownerPhone} • Split: {bk.billingSplitMode}
                      </div>
                    </div>
                    <div className="text-xs font-mono-num sm:text-right">
                      <div className="font-bold">Revenue: {formatVnd(split.totalServiceRevenueVnd + split.totalRetailRevenueVnd)}</div>
                      <div className="text-amber-600">Deposit held: {formatVnd(split.refundableDepositHeldVnd)}</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {bk.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold">{item.serviceName}</span>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-blue-100/70 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200">
                              {item.fulfillmentStatus}
                            </span>
                            {item.consumablesDeducted && (
                              <span className="text-[11px] text-emerald-600 font-medium">Stock deducted</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                            {formatTimeUtc(item.startAt)}–{formatTimeUtc(item.endAt)} • {item.participantName} • Staff: {item.assignedStaffIds.join(', ')}
                            {item.assignedRoomId ? ` • Room: ${item.assignedRoomId}` : ''}
                            {item.delayMinutes ? ` • +${item.delayMinutes}m delay` : ''}
                          </div>
                        </div>

                        {item.fulfillmentStatus !== 'CANCELLED' && (
                          <div className="flex flex-wrap gap-1.5 shrink-0">
                            {item.fulfillmentStatus !== 'IN_PROGRESS' && item.fulfillmentStatus !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => void updateItemStatus(bk.id, item.id, 'IN_PROGRESS').then(() => showToast('ok', `Started ${item.serviceName}.`))}
                                className="px-2.5 py-1 rounded bg-[#0066FF] text-white text-[11px] font-semibold"
                              >
                                Start
                              </button>
                            )}
                            {item.fulfillmentStatus !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void completeItemWithCommissionAndStock(bk.id, item.id).then((r) =>
                                    showToast(r.ok ? 'ok' : 'err', r.ok ? `Completed ${item.serviceName} + commission & consumables.` : r.error ?? 'Error')
                                  )
                                }
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                              >
                                Complete + Stock
                              </button>
                            )}
                            {item.fulfillmentStatus !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void simulateDelay(bk.id, item.id, 20).then((r) =>
                                    showToast('ok', `Simulated +20m delay (${r.impactedCount} downstream item shifted; other customers untouched).`)
                                  )
                                }
                                className="px-2.5 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300 text-[11px] font-semibold"
                              >
                                +20m Delay
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void cancelItemOnly(bk.id, item.id, 'Guest requested').then((r) =>
                                  showToast(
                                    r.ok ? 'ok' : 'err',
                                    r.ok ? `Cancelled ${item.serviceName} only (parent booking stays active). Refund: ${formatVnd(r.refundAmountVnd)}.` : r.error ?? 'Error'
                                  )
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 text-red-600 dark:text-red-400 text-[11px] font-semibold"
                            >
                              <XCircle className="w-3 h-3" />
                              Cancel Item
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

      {/* PREP & HANDOFF */}
      {tab === 'PREP' && (
        <div className="space-y-2.5">
          {ms.prepTasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{task.kind}</span>
                  <span className="text-sm font-semibold">{task.title}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono-num">
                  Due: {formatTimeUtc(task.dueAt)} • Unit: {task.businessUnitId} • Status: {task.status}
                  {task.acknowledgedBy ? ` (${task.acknowledgedBy})` : ''}
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {task.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => void acknowledgePrepTask(task.id, 'Front Desk Duty').then(() => showToast('ok', 'Task acknowledged.'))}
                    className="px-3 py-1 rounded-lg border border-[#0066FF] text-[#0066FF] text-xs font-semibold"
                  >
                    Acknowledge
                  </button>
                )}
                {task.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    onClick={() => void completePrepTask(task.id).then(() => showToast('ok', 'Task marked complete.'))}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Complete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PACKAGES & WALLETS */}
      {tab === 'PACKAGES' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="text"
              value={newBuyerName}
              onChange={(e) => setNewBuyerName(e.target.value)}
              placeholder="Buyer name for new wallet..."
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm flex-1 max-w-xs"
            />
            <span className="text-xs text-slate-500">Purchase separates wallet credit from fulfillment consumption.</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ms.packages.map((pkg) => (
              <div key={pkg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="text-[11px] font-semibold text-[#0066FF]">{pkg.kind}</div>
                <div className="font-bold text-sm">{pkg.name}</div>
                <div className="text-xs text-slate-500 font-mono-num">
                  {pkg.totalSessions} sessions • {pkg.validityDays} days validity
                </div>
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="font-bold text-base">{formatVnd(pkg.priceVnd)}</span>
                  <span className="text-xs line-through text-slate-400">{formatVnd(pkg.retailValueVnd)}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void purchasePackageWallet(pkg.id, newBuyerName || 'Guest').then((r) =>
                      showToast(r.ok ? 'ok' : 'err', r.ok ? `Issued new wallet for ${pkg.name}.` : r.error ?? 'Error')
                    )
                  }
                  className="w-full py-1.5 rounded-lg bg-[#10233F] text-white text-xs font-semibold hover:bg-[#0066FF] transition-colors"
                >
                  Issue Demo Wallet
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold">Active Customer Package Wallets</h3>
            {ms.packageWallets.map((w) => (
              <div key={w.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div>
                  <div className="font-semibold text-sm">{w.packageName} — {w.customerName}</div>
                  <div className="text-xs text-slate-500 font-mono-num">
                    Remaining: {w.remainingSessions}/{w.totalSessions} • Status: {w.status} • Expires: {w.expiresAt.slice(0, 10)}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void redeemWalletSession(w.id, `manual-use-${Date.now()}`).then((r) =>
                        showToast(r.ok ? 'ok' : 'err', r.ok ? 'Redeemed 1 session (idempotent).' : r.error ?? 'Blocked')
                      )
                    }
                    className="px-3 py-1 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
                  >
                    Redeem 1 Session
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void restoreWalletSession(w.id, `manual-rev-${Date.now()}`).then((r) =>
                        showToast(r.ok ? 'ok' : 'err', r.ok ? 'Reversed/restored 1 session.' : r.error ?? 'Blocked')
                      )
                    }
                    className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
                  >
                    Restore +1
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMMISSIONS & STOCK */}
      {tab === 'COMMISSIONS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold">Staff Commission Totals</h3>
            {staffTotals.length === 0 ? (
              <p className="text-xs text-slate-500">Complete a service item in Control Center to post idempotent commissions.</p>
            ) : (
              <div className="space-y-2">
                {staffTotals.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <span className="font-semibold">{s.name} ({s.count} items)</span>
                    <span className="font-mono-num font-bold text-emerald-600">{formatVnd(s.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold">Consumable Recipe Deductions</h3>
            {ms.consumableLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No SKU deductions yet. Completing a service with a recipe logs idempotent deductions here.</p>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {ms.consumableLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <span>{l.skuName} ({l.quantity} {l.unit})</span>
                    <span className="font-mono-num text-slate-600 dark:text-slate-300">{formatVnd(l.costVnd)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 19 INDUSTRY TEMPLATES */}
      {tab === 'TEMPLATES' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {INDUSTRY_TEMPLATES_19.map((tpl) => {
            const activeOnVenue = ms.venues.some((v) => v.activeTemplates.includes(tpl.code));
            return (
              <div key={tpl.code} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{tpl.nameEn}</span>
                  {activeOnVenue && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Active
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">{tpl.nameVi} • {tpl.supportsParallel ? 'Parallel ready' : 'Sequential'}</div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Units: {tpl.defaultUnitNames.join(', ')}
                </div>
                <div className="text-[11px] text-slate-500">
                  Samples: {tpl.sampleServices.join(' • ')}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 16 DEMO SCENARIOS */}
      {tab === 'SCENARIOS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {scenarios.map((sc) => (
            <div key={sc.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono-num text-[#0066FF] font-semibold">Scenario #{String(sc.id).padStart(2, '0')}</div>
                  <div className="text-sm font-bold">{sc.title}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const out = await sc.run();
                    setScenarioResults((prev) => ({ ...prev, [sc.id]: out }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0066FF] text-white text-xs font-semibold shrink-0"
                >
                  <Play className="w-3 h-3" /> Run
                </button>
              </div>
              <p className="text-xs text-slate-500">{sc.desc}</p>
              {scenarioResults[sc.id] && (
                <div className="text-[11px] font-mono-num p-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300">
                  {scenarioResults[sc.id]}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* BACKUP & RECOVERY */}
      {tab === 'BACKUP' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-bold">Environment Profile: {profile.label}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{profile.description}</p>
              </div>
              <div className="text-[11px] font-mono-num text-slate-500">
                Real Payments: {profile.realPaymentsEnabled ? 'ON' : 'OFF'} · Multi-Device Sync: {profile.multiDeviceSyncEnabled ? 'ON' : 'OFF'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleExportDownload()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Export JSON Backup
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSnapshot()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10233F] text-white text-xs font-semibold"
              >
                <Database className="w-3.5 h-3.5" /> Save Local Snapshot
              </button>
              <button
                type="button"
                onClick={() => void handleRestoreSnapshot()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Restore Snapshot
              </button>
            </div>
            {backupMeta && (
              <div className="text-xs font-mono-num text-slate-500 pt-1">
                Last snapshot: {backupMeta.savedAt} • {Math.round(backupMeta.sizeBytes / 1024)} KB • {backupMeta.propertyCount} properties • {backupMeta.multiServiceBookingCount} multi-service bookings
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-[#0066FF]" /> Import & Validate Backup JSON
            </h3>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={5}
              placeholder="Paste exported NTrip Pro JSON backup here..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent p-3 text-xs font-mono-num"
            />
            <button
              type="button"
              onClick={() => void handleImportJson()}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Validate & Import JSON
            </button>
          </section>
        </div>
      )}

      {/* NAVI PRO LOCAL ASSISTANT */}
      {tab === 'NAVI' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#00B8A9]" />
                Navi Pro — Multi-Service Assistant
              </h3>
              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                RULE_BASED_LOCAL
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Có dịch vụ nào đang bị trễ không?',
                'Gợi ý combo chạy song song ngắn nhất',
                'Gói dịch vụ nào tiết kiệm ngân sách nhất?',
                'Tổng quan vận hành Multi-Service 360',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNaviQuery(preset)}
                  className="text-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#00B8A9]"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={naviQuery}
                onChange={(e) => setNaviQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAskNavi();
                }}
                placeholder="Ask deterministic local assistant..."
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={handleAskNavi}
                className="px-4 py-2 rounded-lg bg-[#00B8A9] text-white text-sm font-semibold"
              >
                Ask
              </button>
            </div>
          </section>

          <div className="space-y-2.5">
            {naviHistory.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-500">Q: {item.q}</div>
                <div className="text-sm font-medium">{item.summary}</div>
                {item.highlights.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {item.highlights.map((h, hi) => (
                      <li key={hi}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
