import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Layers,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import {
  exportDemoDatabaseJson,
  isWebLocksSupported,
  previewBackupJsonSummary,
  saveBackupSnapshot,
} from '../../repositories/demoDb';
import { COMMERCIAL_PLANS_V3 } from '../../services/affiliateAndCommercialService';
import { runFinancialReconciliationV3 } from '../../services/financialIntegrityV3';
import { generateNaviProInsightsV3 } from '../../services/naviProV3Service';
import { runMultiDimensionalReconciliationV4 } from '../../services/reconciliationV4';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { OperationalRole9, Release03FeatureFlags } from '../../types/release03';
import type { PermissionActorRole } from '../../types/release04';

const ROLE_WORKSPACES_9: Array<{ role: OperationalRole9; label: string; scope: string; actions: string[] }> = [
  { role: 'OWNER', label: 'Owner', scope: 'All organization venues', actions: ['Commercial plans', 'Financial V3 reports', 'Partner agreements'] },
  { role: 'BRANCH_MANAGER', label: 'Branch Manager', scope: 'Assigned branch/venue', actions: ['Schedule overrides', 'Walk-in queue', 'Delay propagation'] },
  { role: 'RECEPTIONIST', label: 'Receptionist', scope: 'Front desk & check-in', actions: ['Hold confirmation', 'Arrivals', 'Luggage tags'] },
  { role: 'CASHIER', label: 'Cashier', scope: 'POS & cash shifts', actions: ['Shift float control', 'Order collection', 'Split bills'] },
  { role: 'SERVICE_STAFF', label: 'Service Staff', scope: 'Assigned items only', actions: ['Start/complete task', 'Prep checklist', 'Commission view'] },
  { role: 'WAREHOUSE', label: 'Warehouse', scope: 'SKU & FEFO inventory', actions: ['PO receipt (WAC)', 'Consumable deduction', 'Low stock alerts'] },
  { role: 'FINANCE', label: 'Finance', scope: 'Ledger & settlements', actions: ['15-bucket recon', 'Deposit liability', 'Capped refunds'] },
  { role: 'PARTNER', label: 'Partner / Affiliate', scope: 'Referral links & payouts', actions: ['Conversion metrics', 'Commission status', 'Simulated payouts'] },
  { role: 'GROUP_ADMIN', label: 'Group Admin', scope: 'Platform-wide governance', actions: ['Storefront moderation', 'Feature flags', 'Audit logs'] },
];

export default function CommercialAndAdminV3Page({ defaultTab = 'PLANS' }: { defaultTab?: 'PLANS' | 'ADMIN' }) {
  const { money } = useI18n();
  const {
    ms,
    hydrate,
    changeSubscriptionPlanV3,
    toggleFeatureFlagV3,
    moderateStorefrontV3,
    expireHoldsV3,
    decideRefundRequestV4,
  } = useMultiServiceStore();

  const [tab, setTab] = useState<'PLANS' | 'AFFILIATE' | 'ROLES' | 'REFUNDS' | 'ADMIN' | 'NAVI'>(defaultTab);
  const [selectedRole, setSelectedRole] = useState<OperationalRole9>('OWNER');
  const [approvalRole, setApprovalRole] = useState<PermissionActorRole>('FINANCE');
  const [backupJsonInput, setBackupJsonInput] = useState('');
  const [backupPreview, setBackupPreview] = useState<ReturnType<typeof previewBackupJsonSummary> | null>(null);
  const [msg, setMsg] = useState('');
  const [msgOk, setMsgOk] = useState(true);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const recon = useMemo(() => (ms ? runFinancialReconciliationV3(ms) : null), [ms]);
  const multiRecon = useMemo(() => (ms ? runMultiDimensionalReconciliationV4(ms) : null), [ms]);
  const insights = useMemo(() => (ms ? generateNaviProInsightsV3(ms) : []), [ms]);

  if (!ms || !ms.release03) {
    return <div className="p-6 text-sm text-slate-500">Loading Commercial &amp; Super Admin V3...</div>;
  }

  const r3 = ms.release03;
  const r4 = ms.release04;
  const activeRole = ROLE_WORKSPACES_9.find((r) => r.role === selectedRole) ?? ROLE_WORKSPACES_9[0];
  const refundRequests = r4?.refundRequests ?? [];
  const pendingRefundCount = refundRequests.filter((r) => r.status === 'PENDING').length;

  const flagKeys: Array<keyof Omit<Release03FeatureFlags, 'realPaymentsLockedFalse' | 'realNotificationsLockedFalse'>> = [
    'universalTransactionV3',
    'storefrontStudio',
    'affiliateNetwork',
    'simulatedCommercialPlans',
    'naviProRuleEngineV3',
    'catalogImporterV2',
  ];

  const notify = (ok: boolean, text: string) => {
    setMsgOk(ok);
    setMsg(text);
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Commercial Model, Affiliates, Roles &amp; Super Admin V3</h1>
          <p className="text-xs text-slate-500">
            DEMO simulation only — zero commercial billing, real payouts, or server-enforced production auth claimed.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const res = await expireHoldsV3();
            notify(true, `Released ${res.expiredCount} overdue V3 hold(s).`);
          }}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
        >
          Expire Overdue V3 Holds
        </button>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            msgOk
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['PLANS', Layers, 'Commercial Plans'],
            ['AFFILIATE', Users, `Affiliate (${r3.affiliateLinks.length})`],
            ['ROLES', Shield, '9 Role Workspaces'],
            ['REFUNDS', RotateCcw, `Refund Queue (${pendingRefundCount})`],
            ['ADMIN', ShieldCheck, 'Super Admin & Ledger V3'],
            ['NAVI', Sparkles, 'Navi Pro V3'],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border ${
              tab === id
                ? 'bg-[#10233F] text-white border-[#10233F]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'PLANS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {COMMERCIAL_PLANS_V3.map((plan) => {
            const active = r3.subscription.planCode === plan.code;
            return (
              <div
                key={plan.code}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-[#0066FF] bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#0066FF]">{plan.name}</div>
                  <div className="text-lg font-bold font-mono-num">
                    {plan.monthlyFeeVnd === null ? 'Custom' : plan.monthlyFeeVnd === 0 ? 'Free' : `${money(plan.monthlyFeeVnd)}/mo`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Comm: {plan.marketplaceCommissionPercent}% • Booking fee: {money(plan.bookingFeeVnd)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Venues: {plan.maxVenues ?? '∞'} • Units: {plan.maxBusinessUnits ?? '∞'} • Staff: {plan.maxStaff ?? '∞'}
                  </div>
                  <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 pt-1">
                    {plan.highlights.map((h) => <li key={h}>• {h}</li>)}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={active}
                  onClick={async () => {
                    await changeSubscriptionPlanV3(plan.code);
                    notify(true, `Simulated plan switched to ${plan.name}. No real billing occurred.`);
                  }}
                  className="w-full py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold disabled:bg-emerald-600"
                >
                  {active ? 'Current (DEMO)' : 'Simulate Switch'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'AFFILIATE' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h2 className="font-bold text-sm">Active Referral Links</h2>
            {r3.affiliateLinks.map((l) => (
              <div key={l.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs flex justify-between gap-2">
                <div>
                  <div className="font-bold font-mono-num text-[#0066FF]">{l.code} ({l.tier})</div>
                  <div className="text-slate-500">{l.partnerName}</div>
                </div>
                <div className="text-right font-mono-num">
                  <div>{l.commissionPercent}% comm</div>
                  <div className="text-slate-500">{l.conversions} conv / {l.clicks} clicks</div>
                </div>
              </div>
            ))}
          </section>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h2 className="font-bold text-sm">Order Attributions ({r3.affiliateAttributions.length})</h2>
            {r3.affiliateAttributions.length === 0 ? (
              <div className="text-xs text-slate-500">Check out via Universal Cart with referral code <code>DALATVIP</code> to record an attribution.</div>
            ) : (
              r3.affiliateAttributions.map((a) => (
                <div key={a.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs flex justify-between">
                  <span className="font-mono-num">{a.referralCode} → {a.orderId.slice(-6)}</span>
                  <span className="font-mono-num font-bold">{money(a.commissionVnd)} • {a.status}</span>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {tab === 'ROLES' && (
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            <strong>Security Disclosure:</strong> Role-scoped views below demonstrate UX segregation in client-side DEMO mode only. They are NOT production backend authorization.
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_WORKSPACES_9.map((r) => (
              <button
                key={r.role}
                type="button"
                onClick={() => setSelectedRole(r.role)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  selectedRole === r.role ? 'bg-[#0066FF] text-white border-[#0066FF]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <h2 className="font-bold text-base">{activeRole.label} Workspace</h2>
            <div className="text-xs text-slate-500">Scope: {activeRole.scope}</div>
            <div className="flex flex-wrap gap-2 pt-2">
              {activeRole.actions.map((a) => (
                <span key={a} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-medium">{a}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'REFUNDS' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm">Customer Refund Approval Queue (V4)</h2>
              <p className="text-xs text-slate-500">
                Requires MANAGER, FINANCE, or ADMIN DEMO role. Capped refund ledger validation prevents over-refunds.
              </p>
            </div>
            <select
              value={approvalRole}
              onChange={(e) => setApprovalRole(e.target.value as PermissionActorRole)}
              className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200"
            >
              <option value="FINANCE">Act as DEMO Role: FINANCE</option>
              <option value="MANAGER">Act as DEMO Role: MANAGER</option>
              <option value="ADMIN">Act as DEMO Role: ADMIN</option>
              <option value="EMPLOYEE">Act as DEMO Role: EMPLOYEE (blocked)</option>
              <option value="CUSTOMER">Act as DEMO Role: CUSTOMER (blocked)</option>
            </select>
          </div>
          {refundRequests.length === 0 ? (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
              No refund requests submitted yet.
            </div>
          ) : (
            <div className="space-y-2">
              {refundRequests.map((req) => (
                <div key={req.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      {req.customerName} — {money(req.requestedAmountVnd)}
                      {req.requestedSecurityDepositVnd > 0 && ` (+ ${money(req.requestedSecurityDepositVnd)} deposit)`}
                    </div>
                    <div className="text-slate-500">
                      Status: <strong>{req.status}</strong> • Order {req.orderId.slice(-8)} • {req.reason}
                    </div>
                  </div>
                  {req.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await decideRefundRequestV4({
                            requestId: req.id,
                            decision: 'APPROVED',
                            actorName: `Super Admin (${approvalRole})`,
                            actorRole: approvalRole,
                            note: 'Approved in Super Admin V3',
                          });
                          notify(r.ok, r.ok ? `Approved refund ${req.id.slice(-6)}.` : r.error ?? 'Denied.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await decideRefundRequestV4({
                            requestId: req.id,
                            decision: 'REJECTED',
                            actorName: `Super Admin (${approvalRole})`,
                            actorRole: approvalRole,
                            note: 'Rejected in Super Admin V3',
                          });
                          notify(r.ok, r.ok ? `Rejected refund ${req.id.slice(-6)}.` : r.error ?? 'Denied.');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'ADMIN' && recon && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">15-Bucket Financial Integrity V3 Reconciliation</h2>
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${recon.balanced ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                {recon.balanced ? 'BALANCED' : 'VARIANCE'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
              {Object.entries(recon.buckets).map(([k, v]) => (
                <div key={k} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="text-[10px] text-slate-500 truncate">{k}</div>
                  <div className="font-mono-num font-bold mt-0.5">{money(v)}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Multi-Dimensional Reconciliation (V4) */}
          {multiRecon && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-bold text-sm">Multi-Dimensional Reconciliation (Order / Customer / Venue / Unit)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="font-bold mb-1">By Order ({multiRecon.byOrder.length})</div>
                  {multiRecon.byOrder.slice(0, 4).map((o) => (
                    <div key={o.key} className="flex justify-between py-0.5 font-mono-num">
                      <span className="truncate">{o.orderNumber}</span>
                      <span>{money(o.earnedVnd + o.deferredVnd)}</span>
                    </div>
                  ))}
                  {multiRecon.byOrder.length === 0 && <div className="text-slate-500">No V3/V4 orders</div>}
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="font-bold mb-1">By Customer ({multiRecon.byCustomer.length})</div>
                  {multiRecon.byCustomer.slice(0, 4).map((c) => (
                    <div key={c.key} className="flex justify-between py-0.5">
                      <span className="truncate">{c.customerName}</span>
                      <span className="font-mono-num">{money(c.cashVnd)}</span>
                    </div>
                  ))}
                  {multiRecon.byCustomer.length === 0 && <div className="text-slate-500">No customer data</div>}
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="font-bold mb-1">By Venue ({multiRecon.byVenue.length})</div>
                  {multiRecon.byVenue.slice(0, 4).map((v) => (
                    <div key={v.key} className="flex justify-between py-0.5">
                      <span className="truncate">{v.venueName}</span>
                      <span className="font-mono-num">{money(v.earnedVnd)}</span>
                    </div>
                  ))}
                  {multiRecon.byVenue.length === 0 && <div className="text-slate-500">No venue data</div>}
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="font-bold mb-1">By Unit ({multiRecon.byUnit.length})</div>
                  {multiRecon.byUnit.slice(0, 4).map((u) => (
                    <div key={u.key} className="flex justify-between py-0.5 font-mono-num">
                      <span className="truncate">{u.businessUnitId}</span>
                      <span>{money(u.earnedVnd + u.deferredVnd)}</span>
                    </div>
                  ))}
                  {multiRecon.byUnit.length === 0 && <div className="text-slate-500">No unit data</div>}
                </div>
              </div>
            </section>
          )}

          {/* Partner Leads & System Health / Backup Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h2 className="font-bold text-sm">Partner Acquisition Leads ({r4?.partnerLeads.length ?? 0})</h2>
              {(r4?.partnerLeads ?? []).length === 0 ? (
                <div className="text-xs text-slate-500">No partner inquiries submitted yet via /partners.</div>
              ) : (
                (r4?.partnerLeads ?? []).slice(0, 6).map((lead) => (
                  <div key={lead.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{lead.businessName} ({lead.track})</div>
                      <div className="text-slate-500 truncate">{lead.contactName} • {lead.email}</div>
                    </div>
                    <span className="font-mono-num font-bold shrink-0">{lead.status}</span>
                  </div>
                ))
              )}
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-[#0066FF]" /> Local DB Health &amp; Backup Preview
                </h2>
                <span className="font-mono-num text-[11px] text-slate-500">
                  Web Locks: {isWebLocksSupported() ? 'SUPPORTED' : 'FIFO_FALLBACK'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const meta = await saveBackupSnapshot();
                    notify(true, `Backup snapshot saved (${meta.sizeBytes} bytes, v${meta.version}).`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white font-semibold"
                >
                  Save Snapshot
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const json = await exportDemoDatabaseJson();
                    setBackupJsonInput(json);
                    setBackupPreview(previewBackupJsonSummary(json));
                    notify(true, 'Loaded current DB JSON for non-destructive preview.');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Export &amp; Preview JSON
                </button>
              </div>
              <textarea
                rows={3}
                value={backupJsonInput}
                onChange={(e) => setBackupJsonInput(e.target.value)}
                placeholder="Paste backup JSON to validate before restore..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 font-mono-num text-[11px]"
              />
              {backupJsonInput.trim() && (
                <button
                  type="button"
                  onClick={() => setBackupPreview(previewBackupJsonSummary(backupJsonInput))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Validate JSON Preview
                </button>
              )}
              {backupPreview && (
                <div className={`p-2.5 rounded-lg ${backupPreview.ok ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200'}`}>
                  {backupPreview.ok
                    ? `Valid backup: schema v${backupPreview.schemaVersion}, ${backupPreview.propertyCount} properties, ${backupPreview.reservationCount} reservations, ${backupPreview.multiServiceBookingCount} MS bookings, ${backupPreview.v3OrderCount} V3 orders, R4 v${backupPreview.release04Version ?? 'N/A'}.`
                    : `Invalid backup: ${backupPreview.error}`}
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h2 className="font-bold text-sm">Storefront Moderation</h2>
              {r3.storefrontConfigs.map((c) => (
                <div key={c.venueId} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">{c.slug} — {c.moderationStatus}</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void moderateStorefrontV3(c.venueId, 'APPROVED')} className="px-2 py-1 rounded bg-emerald-600 text-white">Approve</button>
                    <button type="button" onClick={() => void moderateStorefrontV3(c.venueId, 'SUSPENDED')} className="px-2 py-1 rounded bg-rose-600 text-white">Suspend</button>
                  </div>
                </div>
              ))}
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h2 className="font-bold text-sm">Feature Flags (Safety Locks Enforced)</h2>
              {flagKeys.map((k) => (
                <label key={k} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <span>{k}</span>
                  <input type="checkbox" checked={r3.featureFlags[k]} onChange={() => void toggleFeatureFlagV3(k)} />
                </label>
              ))}
              <div className="text-[11px] text-slate-500">Hard-locked false: realPayments=false, realNotifications=false</div>
            </section>
          </div>
        </div>
      )}

      {tab === 'NAVI' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {insights.map((ins) => (
            <div key={ins.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between font-bold text-[#0066FF]">
                <span>{ins.audience} • {ins.title}</span>
                <span className="font-mono-num">{ins.engine}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{ins.explanation}</p>
              <div className="text-[11px] text-slate-400">Source: {ins.groundedSource} • Metric: {ins.metricLabel}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
