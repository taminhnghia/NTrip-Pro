import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  Car,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Package,
  RefreshCcw,
  Users,
  Utensils,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { runFinancialReconciliationV3 } from '../../services/financialIntegrityV3';
import { reconcileRelease05Integrity } from '../../services/domainStateMachineV5';
import {
  findCalendarConflictsAndExpiredHolds,
  releaseExpiredCalendarHolds,
} from '../../services/universalResourceCalendar';
import {
  generatePreparationTasksFromLines,
  transitionPreparationTaskStatus,
  type PreparationTaskStatus,
} from '../../services/operationsAndVisitServiceV6';
import { saveDemoDatabase } from '../../repositories/demoDb';
import { useAppStore } from '../../stores/useAppStore';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { PermissionActorRole } from '../../types/release04';

export default function OperationsCommandCenterPage() {
  const { locale, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const {
    ms,
    hydrate,
    refresh,
    fulfillOrderLineV3,
    cancelOrderLineV4,
    confirmHeldOrderV3,
    decideRefundRequestV4,
  } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState<string>('ALL');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');
  const [operatorRole, setOperatorRole] = useState<PermissionActorRole>('MANAGER');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const taskStatusOverrides = db?.multiService?.release05?.preparationTaskOverrides ?? {};

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const recon = useMemo(() => (ms ? runFinancialReconciliationV3(ms) : null), [ms]);
  const r5Recon = useMemo(() => (db ? reconcileRelease05Integrity(db) : null), [db]);
  const calStatus = useMemo(
    () =>
      db
        ? findCalendarConflictsAndExpiredHolds(db, {
            venueId: selectedVenueId === 'ALL' ? undefined : selectedVenueId,
          })
        : { conflicts: [], expiredHolds: [] },
    [db, selectedVenueId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const venueUnits = useMemo(() => {
    if (!ms) return [];
    return selectedVenueId === 'ALL'
      ? ms.businessUnits
      : ms.businessUnits.filter((u) => u.venueId === selectedVenueId);
  }, [ms, selectedVenueId]);

  if (!ms) {
    return (
      <div className="p-6 text-sm text-slate-500">
        Loading Operations Command Center...
      </div>
    );
  }

  const v3Orders = ms.release03?.v3Orders ?? [];
  const r4 = ms.release04;

  // Filtered V3 lines across venue & unit
  const allOrderLines = v3Orders.flatMap((ord) =>
    ord.supplierOrders
      .filter((so) => selectedVenueId === 'ALL' || so.venueId === selectedVenueId)
      .flatMap((so) =>
        so.lines
          .filter((ln) => selectedUnitId === 'ALL' || ln.businessUnitId === selectedUnitId)
          .map((ln) => ({ order: ord, supplierOrder: so, line: ln }))
      )
  );

  const todayBookingsCount = ms.bookings.filter(
    (b) =>
      (selectedVenueId === 'ALL' || b.venueId === selectedVenueId) &&
      (b.createdAt.slice(0, 10) === todayIso ||
        b.items.some((i) => i.startAt.slice(0, 10) === todayIso))
  ).length;

  const activeVisitsCount = ms.bookings.filter(
    (b) =>
      (selectedVenueId === 'ALL' || b.venueId === selectedVenueId) &&
      (b.status === 'IN_VISIT' || b.visitSession?.status === 'CHECKED_IN' || b.visitSession?.status === 'IN_SERVICE')
  ).length;

  const arrivalsToday = (db?.reservations ?? []).filter(
    (r) => r.arrivalDate === todayIso && r.status !== 'CANCELLED'
  ).length;

  const walkInQueue = (ms.walkInQueue ?? []).filter(
    (w) =>
      (selectedVenueId === 'ALL' || w.venueId === selectedVenueId) &&
      (w.status === 'WAITING' || w.status === 'CALLED')
  );

  const rooms = db?.physicalRooms ?? [];
  const vacantRooms = rooms.filter((r) => r.active && r.occupancyStatus === 'VACANT').length;

  const vehicles = db?.v14?.fleetVehicles ?? [];
  const availableVehicles = vehicles.filter((v) => v.active && v.operationalStatus === 'AVAILABLE').length;

  const equipmentContracts = (r4?.equipmentContracts ?? []).filter(
    (c) =>
      (selectedVenueId === 'ALL' || c.venueId === selectedVenueId) &&
      c.status !== 'CANCELLED' &&
      c.status !== 'RETURNED'
  );

  const kitchenQueue = (db?.mega?.posOrders ?? []).filter(
    (o) => o.status === 'OPEN' || o.status === 'PREPARING'
  );

  const unpaidLines = allOrderLines.filter(
    ({ line }) =>
      (line.status === 'CONFIRMED' || line.status === 'HELD' || line.status === 'FULFILLED') &&
      line.paidAmountVnd < line.quote.netTotalVnd
  );

  const pendingRefundRequests = (r4?.refundRequests ?? []).filter((req) => req.status === 'PENDING');
  const heldOrders = v3Orders.filter(
    (o) =>
      o.status === 'HELD' &&
      (selectedVenueId === 'ALL' || o.supplierOrders.some((so) => so.venueId === selectedVenueId))
  );
  const upcomingReservations = (db?.reservations ?? []).filter(
    (r) =>
      r.arrivalDate >= todayIso &&
      r.status !== 'CANCELLED' &&
      r.status !== 'COMPLETED' &&
      r.status !== 'NO_SHOW' &&
      (selectedVenueId === 'ALL' || r.propertyId === selectedVenueId)
  );
  const tableReservations = (r4?.tableReservations ?? []).filter(
    (t) =>
      (selectedVenueId === 'ALL' || t.venueId === selectedVenueId) &&
      (t.status === 'HELD' || t.status === 'CONFIRMED' || t.status === 'SEATED')
  );
  const pendingSupplierConfirmations = v3Orders.reduce(
    (count, ord) =>
      count +
      ord.supplierOrders.filter(
        (so) =>
          (selectedVenueId === 'ALL' || so.venueId === selectedVenueId) &&
          (so.status === 'HELD' || so.status === 'PENDING_CONFIRMATION' || so.status === 'PARTIALLY_CONFIRMED')
      ).length,
    0
  );
  const depositObligationsVnd = allOrderLines.reduce(
    (sum, { line }) => sum + Math.max(0, line.securityDepositHeldVnd - line.securityDepositRefundedVnd),
    0
  );
  const staffResources = ms.resources.filter(
    (r) => r.kind === 'STAFF' && (selectedVenueId === 'ALL' || r.venueId === selectedVenueId)
  );

  const showNotice = (ok: boolean, text: string) => setFeedback({ ok, text });

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0066FF] uppercase tracking-wider">
            <Activity className="w-3.5 h-3.5" />
            <span>Business Operations Center</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#10233F] dark:text-white mt-0.5">
            Live Operations Command Center
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Unified operational view grounded in live local PMS, fleet, POS, multi-service, and V4 transaction records.
            Client-side DEMO role selector enforces UX guards only (not production backend RBAC).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter venue"
            value={selectedVenueId}
            onChange={(e) => {
              setSelectedVenueId(e.target.value);
              setSelectedUnitId('ALL');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Venues ({ms.venues.length})</option>
            {ms.venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter business unit"
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Units ({venueUnits.length})</option>
            {venueUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Operator DEMO role"
            value={operatorRole}
            onChange={(e) => setOperatorRole(e.target.value as PermissionActorRole)}
            className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200"
          >
            <option value="EMPLOYEE">DEMO Role: EMPLOYEE</option>
            <option value="MANAGER">DEMO Role: MANAGER</option>
            <option value="FINANCE">DEMO Role: FINANCE</option>
            <option value="ADMIN">DEMO Role: ADMIN</option>
            <option value="CUSTOMER">DEMO Role: CUSTOMER (restricted)</option>
          </select>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCcw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard icon={Clock} label="Today Bookings" value={String(todayBookingsCount)} sub={`+${allOrderLines.length} V3/V4 lines`} to={`/${locale}/app/multi-service/ops`} />
        <KpiCard icon={Users} label="Arrivals Today" value={String(arrivalsToday)} sub={`${activeVisitsCount} active visits`} to={`/${locale}/app/front-desk`} />
        <KpiCard icon={Utensils} label="Walk-In Queue" value={String(walkInQueue.length)} sub="Waiting / called" to={`/${locale}/app/multi-service/ops`} />
        <KpiCard icon={Building2} label="Available Rooms" value={`${vacantRooms}/${rooms.length}`} sub="Vacant PMS inventory" to={`/${locale}/app/room-board`} />
        <KpiCard icon={Car} label="Available Vehicles" value={`${availableVehicles}/${vehicles.length}`} sub="Ready fleet units" to={`/${locale}/app/fleet`} />
        <KpiCard icon={Wrench} label="Active Equipment" value={String(equipmentContracts.length)} sub="Open rental contracts" to={`/${locale}/app/mega/equipment-tours`} />
        <KpiCard icon={ChefHat} label="Kitchen Queue" value={String(kitchenQueue.length)} sub="Sent / preparing POS" to={`/${locale}/app/kitchen`} />
        <KpiCard
          icon={CreditCard}
          label="Unpaid Order Lines"
          value={String(unpaidLines.length)}
          sub={money(unpaidLines.reduce((s, x) => s + Math.max(0, x.line.quote.netTotalVnd - x.line.paidAmountVnd), 0))}
          to={`/${locale}/app/super-admin-v3`}
        />
        <KpiCard
          icon={AlertCircle}
          label="Pending Refunds"
          value={String(pendingRefundRequests.length)}
          sub="Awaiting approval"
          highlight={pendingRefundRequests.length > 0}
        />
        <KpiCard
          icon={Package}
          label="Ledger Integrity"
          value={recon?.balanced && r5Recon?.balanced ? 'BALANCED' : 'VARIANCE'}
          sub={recon ? `Earned ${money(recon.actualEarnedRevenueVnd)}` : 'N/A'}
          highlight={Boolean((recon && !recon.balanced) || (r5Recon && !r5Recon.balanced))}
          to={`/${locale}/app/super-admin-v3`}
        />
        <KpiCard icon={Clock} label="Upcoming Stays" value={String(upcomingReservations.length)} sub="Future non-cancelled" to={`/${locale}/app/reservations`} />
        <KpiCard icon={Utensils} label="Table Occupancy" value={String(tableReservations.length)} sub="Held / confirmed / seated" />
        <KpiCard icon={AlertCircle} label="Pending Suppliers" value={String(pendingSupplierConfirmations)} sub="Awaiting confirmation" highlight={pendingSupplierConfirmations > 0} />
        <KpiCard icon={CreditCard} label="Deposit Obligations" value={money(depositObligationsVnd)} sub="Refundable liabilities" />
        <KpiCard
          icon={AlertCircle}
          label="Calendar Conflicts"
          value={String(calStatus.conflicts.length)}
          sub={`${calStatus.expiredHolds.length} expired hold(s)`}
          highlight={calStatus.conflicts.length > 0 || calStatus.expiredHolds.length > 0}
        />
      </div>

      {/* Refund Approval Queue */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm text-[#10233F] dark:text-white">
              Refund Approval Queue ({pendingRefundRequests.length} pending)
            </h2>
            <p className="text-xs text-slate-500">
              Only MANAGER, FINANCE, or ADMIN DEMO roles may approve/reject customer refund requests.
            </p>
          </div>
          <Link to={`/${locale}/app/super-admin-v3`} className="text-xs font-semibold text-[#0066FF] inline-flex items-center gap-1">
            Open Ledger &amp; Admin <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {pendingRefundRequests.length === 0 ? (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
            No pending refund requests right now. Customers can submit refund requests from the Universal Cart page.
          </div>
        ) : (
          <div className="space-y-2">
            {pendingRefundRequests.map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-[#10233F] dark:text-white">
                    {req.customerName} — Request {money(req.requestedAmountVnd)}
                    {req.requestedSecurityDepositVnd > 0 && ` (+ ${money(req.requestedSecurityDepositVnd)} deposit)`}
                  </div>
                  <div className="text-slate-500">
                    Order <span className="font-mono-num">{req.orderId.slice(-8)}</span> • Reason: {req.reason}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await decideRefundRequestV4({
                        requestId: req.id,
                        decision: 'APPROVED',
                        actorName: `Command Center (${operatorRole})`,
                        actorRole: operatorRole,
                        note: 'Approved from Operations Command Center',
                      });
                      showNotice(res.ok, res.ok ? `Approved refund request ${req.id.slice(-6)}.` : res.error ?? 'Denied.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await decideRefundRequestV4({
                        requestId: req.id,
                        decision: 'REJECTED',
                        actorName: `Command Center (${operatorRole})`,
                        actorRole: operatorRole,
                        note: 'Rejected during review',
                      });
                      showNotice(res.ok, res.ok ? `Rejected refund request ${req.id.slice(-6)}.` : res.error ?? 'Denied.');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Order Lines Operations Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm text-[#10233F] dark:text-white">
              Multi-Service Order Fulfillment Queue ({allOrderLines.length} lines)
            </h2>
            <p className="text-xs text-slate-500">
              Fulfilling a confirmed line transitions Deferred Revenue to Earned Revenue and updates its domain adapter record.
            </p>
          </div>
          {heldOrders.length > 0 && (
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {heldOrders.length} held order(s) awaiting confirmation
            </span>
          )}
        </div>

        {allOrderLines.length === 0 ? (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
            No V3/V4 order lines match the selected filter. Create a checkout in Universal Cart or run Demo Scenario #19.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-2.5">Order / Line</th>
                  <th className="p-2.5">Venue</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-right">Net / Paid</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {allOrderLines.slice(0, 25).map(({ order, supplierOrder, line }) => (
                  <tr key={line.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-2.5">
                      <div className="font-semibold text-[#10233F] dark:text-white">{line.title}</div>
                      <div className="text-[11px] font-mono-num text-slate-500">{order.orderNumber} • {order.customerName}</div>
                    </td>
                    <td className="p-2.5">{supplierOrder.venueName}</td>
                    <td className="p-2.5 font-mono-num text-[11px]">{line.itemType}</td>
                    <td className="p-2.5 font-semibold">{line.status}</td>
                    <td className="p-2.5 text-right font-mono-num">
                      <div>{money(line.quote.netTotalVnd)}</div>
                      <div className="text-[11px] text-slate-500">Paid {money(line.paidAmountVnd)}</div>
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {order.status === 'HELD' && line.status === 'HELD' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await confirmHeldOrderV3(order.id, `Command Center (${operatorRole})`);
                              showNotice(r.ok, r.ok ? `Confirmed held order ${order.orderNumber}.` : r.error ?? 'Failed.');
                            }}
                            className="px-2 py-1 rounded bg-amber-600 text-white font-semibold"
                          >
                            Confirm Hold
                          </button>
                        )}
                        {line.status === 'CONFIRMED' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await fulfillOrderLineV3(order.id, line.id, `Command Center (${operatorRole})`, operatorRole);
                                showNotice(r.ok, r.ok ? `Fulfilled ${line.title}.` : r.error ?? 'Denied.');
                              }}
                              className="px-2 py-1 rounded bg-[#0066FF] text-white font-semibold"
                            >
                              Fulfill
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await cancelOrderLineV4(order.id, line.id, 'Cancelled by operations', `Command Center (${operatorRole})`);
                                showNotice(r.ok, r.ok ? `Cancelled ${line.title}.` : r.error ?? 'Failed.');
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quick Links & Domain Snapshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="font-bold text-sm">Walk-In Queue ({walkInQueue.length})</h3>
          {walkInQueue.length === 0 ? (
            <p className="text-slate-500">No waiting walk-ins.</p>
          ) : (
            walkInQueue.slice(0, 4).map((w) => (
              <div key={w.id} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                <span className="font-semibold">{w.customerName} ({w.partySize}p)</span>
                <span className="font-mono-num text-slate-500">~{w.estimatedWaitMinutes}m</span>
              </div>
            ))
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="font-bold text-sm">Adapter Executions ({r4?.adapterRecords.length ?? 0})</h3>
          <div className="space-y-1.5">
            {(r4?.adapterRecords ?? []).slice(0, 4).map((rec) => (
              <div key={rec.id} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50 gap-2">
                <span className="truncate font-medium">{rec.itemType}: {rec.summary}</span>
                <span className="font-mono-num text-[#0066FF] shrink-0">{rec.status}</span>
              </div>
            ))}
            {(r4?.adapterRecords.length ?? 0) === 0 && (
              <p className="text-slate-500">Domain adapter records appear here automatically after V3/V4 checkout.</p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="font-bold text-sm">Actionable Workspaces</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <Link to={`/${locale}/app/room-board`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>PMS &amp; Rooms</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/kitchen`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>POS &amp; Kitchen</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/fleet`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Fleet &amp; Transit</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/mega/equipment-tours`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Tours &amp; Equipment</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/mega/pos-inventory`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Retail &amp; Inventory</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/business-studio`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Business Studio</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/commercial-plans`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Settlement &amp; Affiliates</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link to={`/${locale}/app/financial-ops`} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center">
              <span>Financial Ops</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to={`/${locale}/app/navi-pro`}
              title="Upgraded from NaviPro V4.1 to V4.3"
              className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold flex justify-between items-center"
            >
              <span>NaviPro V4.3</span><ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      </div>

      {/* Release 05 Resource Calendar, Employee Schedules & Reconciliation Exceptions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Calendar Conflicts &amp; Holds</h3>
            {calStatus.expiredHolds.length > 0 && operatorRole !== 'CUSTOMER' && (
              <button
                type="button"
                onClick={async () => {
                  if (!db) return;
                  const res = releaseExpiredCalendarHolds(db);
                  if (res.releasedCount > 0) {
                    await saveDemoDatabase(res.db);
                    useAppStore.setState({ db: res.db });
                    await refresh();
                    showNotice(true, `Released ${res.releasedCount} expired calendar hold(s) safely.`);
                  }
                }}
                className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px]"
              >
                Release Expired ({calStatus.expiredHolds.length})
              </button>
            )}
          </div>
          {calStatus.conflicts.length === 0 && calStatus.expiredHolds.length === 0 ? (
            <p className="text-emerald-700 dark:text-emerald-400">0 active resource conflicts or expired holds.</p>
          ) : (
            <div className="space-y-1.5">
              {calStatus.conflicts.slice(0, 3).map((c) => (
                <div key={`${c.entryAId}-${c.entryBId}`} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200">
                  <div className="font-semibold">{c.resourceKind} · {c.resourceId}</div>
                  <div>{c.reason}</div>
                </div>
              ))}
              {calStatus.expiredHolds.slice(0, 3).map((h) => (
                <div key={h.id} className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
                  <div className="font-semibold">Expired Hold · {h.resourceKind}</div>
                  <div className="font-mono-num">{h.resourceId}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="font-bold text-sm">Employee Schedules ({staffResources.length})</h3>
          {staffResources.length === 0 ? (
            <p className="text-slate-500">No staff resources in selected scope.</p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {staffResources.slice(0, 6).map((st) => (
                <div key={st.id} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50 gap-2">
                  <span className="font-semibold truncate">{st.name}</span>
                  <span className="font-mono-num text-slate-500 shrink-0">
                    {st.openTime ?? '09:00'}–{st.closeTime ?? '20:00'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="font-bold text-sm">
            Reconciliation Exceptions ({r5Recon?.exceptions.length ?? 0})
          </h3>
          {!r5Recon || r5Recon.exceptions.length === 0 ? (
            <p className="text-emerald-700 dark:text-emerald-400">
              All orders, payments, refunds, deposits, and calendar records reconcile cleanly.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {r5Recon.exceptions.slice(0, 5).map((exc) => (
                <div
                  key={exc.id}
                  className={`p-2 rounded border ${
                    exc.severity === 'ERROR'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <div className="font-semibold">{exc.category}</div>
                  <div>{exc.message}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Release 06 Preparation Tasks Queue by Station */}
      {(() => {
        const prepTasks = generatePreparationTasksFromLines(
          'ops-live',
          allOrderLines
            .filter(({ line }) => line.status === 'CONFIRMED' || line.status === 'HELD')
            .slice(0, 12)
            .map(({ supplierOrder, line }) => ({
              lineId: line.id,
              venueId: supplierOrder.venueId,
              itemType: line.itemType,
              title: line.title,
              dueAt: line.scheduledStartAt ?? new Date().toISOString(),
            }))
        ).map((t) => {
          const ov = taskStatusOverrides[t.lineId];
          return ov ? { ...t, status: ov.status, updatedAt: ov.updatedAt } : t;
        });
        const nextFor = (s: PreparationTaskStatus): PreparationTaskStatus | null =>
          s === 'PENDING' ? 'ASSIGNED' : s === 'ASSIGNED' ? 'IN_PROGRESS' : s === 'IN_PROGRESS' ? 'READY' : s === 'READY' ? 'DELIVERED' : null;
        return (
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-[#10233F] dark:text-white">
                  Service Preparation Tasks Queue ({prepTasks.length})
                </h3>
                <p className="text-slate-500">
                  Workflow: PENDING → ASSIGNED → IN_PROGRESS → READY → DELIVERED / CANCELLED across coffee bar, kitchen, treatment rooms, vehicle/equipment handover, and tours.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono-num text-[11px]">
                {(['COFFEE_BAR', 'KITCHEN', 'TREATMENT_ROOM', 'VEHICLE_HANDOVER', 'EQUIPMENT_HANDOVER', 'TOUR_DEPARTURE'] as const).map((st) => (
                  <span key={st} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {st}: {prepTasks.filter((t) => t.station === st).length}
                  </span>
                ))}
              </div>
            </div>
            {prepTasks.length === 0 ? (
              <p className="text-slate-500">No active preparation tasks. Confirm a booking to generate operational station tasks.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {prepTasks.map((task) => {
                  const nextStatus = nextFor(task.status);
                  return (
                    <div key={task.lineId} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#0066FF]">{task.station}</span>
                        <span className="font-mono-num text-[10px] font-semibold">{task.status}</span>
                      </div>
                      <div className="font-semibold text-[#10233F] dark:text-white truncate">{task.title}</div>
                      {nextStatus && operatorRole !== 'CUSTOMER' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = transitionPreparationTaskStatus(task, nextStatus, operatorRole);
                            if (res.ok) {
                              if (db?.multiService) {
                                const r5 = db.multiService.release05 ?? {
                                  migrationVersion: 800,
                                  calendarEntries: [],
                                  substitutions: [],
                                  entitlementRevocations: [],
                                  domainTransitionAudit: [],
                                };
                                const nextOverrides = {
                                  ...(r5.preparationTaskOverrides ?? {}),
                                  [task.lineId]: {
                                    status: res.task.status,
                                    actorId: operatorRole,
                                    updatedAt: res.task.updatedAt,
                                  },
                                };
                                const nextDb = {
                                  ...db,
                                  multiService: {
                                    ...db.multiService,
                                    release05: {
                                      ...r5,
                                      preparationTaskOverrides: nextOverrides,
                                    },
                                  },
                                };
                                await saveDemoDatabase(nextDb);
                                useAppStore.setState({ db: nextDb });
                                await refresh();
                              }
                              showNotice(true, `Preparation task moved to ${res.task.status} (saved).`);
                            } else {
                              showNotice(false, res.error ?? 'Transition blocked.');
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold text-[11px]"
                        >
                          Mark {nextStatus}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  to,
  highlight,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  to?: string;
  highlight?: boolean;
}) {
  const body = (
    <div
      className={`rounded-xl border p-3.5 h-full flex flex-col justify-between gap-2 transition-colors ${
        highlight
          ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0066FF]/50'
      }`}
    >
      <div className="flex items-center justify-between text-slate-500">
        <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
        <Icon className="w-4 h-4 text-[#0066FF]" />
      </div>
      <div>
        <div className="text-xl font-bold font-mono-num text-[#10233F] dark:text-white">{value}</div>
        <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sub}</div>
      </div>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}
