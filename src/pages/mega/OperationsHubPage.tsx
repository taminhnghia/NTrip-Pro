import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { runReconciliationScan } from '../../services/phase01Service';
import { isServiceRequestSlaBreached, validateQrPathHasNoPii } from '../../services/phase02Service';
import { useAppStore } from '../../stores/useAppStore';
import { useMegaStore } from '../../stores/useMegaStore';
import { useMobilityStore } from '../../stores/useMobilityStore';

type TabKey = 'shifts' | 'reconciliation' | 'supplier_inbox' | 'deposits' | 'service_requests' | 'room_qr' | 'luggage';

export const OperationsHubPage: React.FC = () => {
  const { selectedPropertyId, db, activeUserId } = useAppStore();
  const { mega, hydrate, supplierAction, recordDepositTxn, openShift, closeShift, createQrLocation, rotateQrLocation, updateServiceRequestStatus, createLuggageTag, collectLuggage } = useMegaStore();
  const { v14, hydrate: hydrateMob } = useMobilityStore();

  const [tab, setTab] = useState<TabKey>('shifts');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [claimInput, setClaimInput] = useState<Record<string, string>>({});
  const [shiftCashInput, setShiftCashInput] = useState<Record<string, string>>({});
  const [newLugGuest, setNewLugGuest] = useState('');
  const [newLugPhone, setNewLugPhone] = useState('0901234567');
  const [newQrLabel, setNewQrLabel] = useState('');
  const [newQrCode, setNewQrCode] = useState('');

  useEffect(() => {
    void hydrate();
    void hydrateMob();
  }, [hydrate, hydrateMob]);

  const activeEmployee = useMemo(
    () => db?.employees.find((e) => e.id === activeUserId),
    [db?.employees, activeUserId],
  );
  const propertyId = selectedPropertyId || db?.properties[0]?.id || 'prop-dalat-01';
  const companyId = db?.properties[0]?.companyId || 'comp-01';

  const findings = useMemo(() => {
    if (!mega) return [];
    return runReconciliationScan({
      rentals: (v14?.rentals ?? []) as never[],
      folioCharges: (v14?.folioCharges ?? []) as never[],
      settlements: (v14?.partnerSettlements ?? []) as never[],
      depositLedger: mega.depositLedger,
      shifts: mega.cashierShifts,
    });
  }, [mega, v14]);

  const depositSummary = useMemo(() => {
    if (!mega) return { collected: 0, refunded: 0, deducted: 0, held: 0 };
    const collected = mega.depositLedger.filter((d) => d.kind === 'COLLECTION').reduce((s, d) => s + d.amountVnd, 0);
    const refunded = mega.depositLedger.filter((d) => d.kind === 'REFUND').reduce((s, d) => s + d.amountVnd, 0);
    const deducted = mega.depositLedger.filter((d) => d.kind === 'DEDUCTION').reduce((s, d) => s + d.amountVnd, 0);
    return { collected, refunded, deducted, held: collected - refunded - deducted };
  }, [mega]);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  if (!mega) {
    return (
      <div className="p-6 text-sm text-slate-500">Loading Operations Hub...</div>
    );
  }

  const tabs: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'shifts', label: `Cashier Shifts (${mega.cashierShifts.length})`, icon: <Banknote className="w-4 h-4" /> },
    { id: 'reconciliation', label: `Reconciliation (${findings.length})`, icon: <AlertTriangle className="w-4 h-4" /> },
    { id: 'supplier_inbox', label: `Partner Inbox (${mega.supplierRequests.length})`, icon: <Inbox className="w-4 h-4" /> },
    { id: 'deposits', label: `Deposit Ledger (${mega.depositLedger.length})`, icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'service_requests', label: `Service Requests (${mega.serviceRequests.length})`, icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'room_qr', label: `Room QR (${mega.qrLocations.length})`, icon: <QrCode className="w-4 h-4" /> },
    { id: 'luggage', label: `Luggage (${mega.luggageRecords.length})`, icon: <Briefcase className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Operations & Financial Control Hub</h1>
          <p className="text-sm text-slate-500">Phase 01 & 02 — Cashier shifts, reconciliation, partner rental inbox, deposit ledger, SLA service requests, Room QR & luggage.</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 print:hidden"
        >
          <Printer className="w-4 h-4" /> Print Report / Tags
        </button>
      </div>

      {banner && (
        <div className={`px-4 py-3 rounded-xl text-sm font-medium ${banner.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {banner.text}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 uppercase font-semibold">Held Deposits</div>
          <div className="text-xl font-bold text-emerald-600 mt-1">{depositSummary.held.toLocaleString('en-US')} ₫</div>
          <div className="text-xs text-slate-400 mt-1">Invariant: Collected − Refunded − Deducted</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 uppercase font-semibold">Open Cashier Shifts</div>
          <div className="text-xl font-bold text-blue-600 mt-1">{mega.cashierShifts.filter((s) => s.status === 'OPEN').length}</div>
          <div className="text-xs text-slate-400 mt-1">{mega.cashierShifts.filter((s) => s.status === 'PENDING_APPROVAL').length} pending approval</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 uppercase font-semibold">Reconciliation Findings</div>
          <div className="text-xl font-bold text-amber-600 mt-1">{findings.length}</div>
          <div className="text-xs text-slate-400 mt-1">10 automated control checks</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 uppercase font-semibold">Stored Luggage</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">{mega.luggageRecords.filter((l) => l.status !== 'COLLECTED').length}</div>
          <div className="text-xs text-slate-400 mt-1">Claim-code protected</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 print:hidden">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition ${
              tab === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* TAB: CASHIER SHIFTS */}
      {tab === 'shifts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={async () => {
                await openShift(propertyId, companyId, activeUserId || 'emp-1', activeEmployee?.fullName || 'Front Desk Cashier', 3000000);
                flash('ok', 'Opened new cashier shift with 3,000,000 ₫ opening float.');
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
            >
              + Open Shift (3,000,000 ₫)
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Cashier</th>
                  <th className="px-4 py-3 text-right">Opening</th>
                  <th className="px-4 py-3 text-right">Expected Cash</th>
                  <th className="px-4 py-3 text-right">Non-Cash (Excluded)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.cashierShifts.slice(0, 12).map((sh) => (
                  <tr key={sh.id}>
                    <td className="px-4 py-3 font-medium">{sh.shiftNumber}</td>
                    <td className="px-4 py-3">{sh.cashierName}</td>
                    <td className="px-4 py-3 text-right">{sh.openingCashVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-right font-semibold">{sh.expectedClosingCashVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-right text-slate-500">{sh.nonCashTotalVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        sh.status === 'OPEN' ? 'bg-blue-100 text-blue-700' : sh.status === 'CLOSED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {sh.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {sh.status === 'OPEN' ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            placeholder={String(sh.expectedClosingCashVnd)}
                            value={shiftCashInput[sh.id] ?? ''}
                            onChange={(e) => setShiftCashInput((prev) => ({ ...prev, [sh.id]: e.target.value }))}
                            className="w-28 px-2 py-1 border rounded text-xs"
                          />
                          <button
                            onClick={async () => {
                              const actual = Number(shiftCashInput[sh.id] || sh.expectedClosingCashVnd);
                              const res = await closeShift(sh.id, actual, activeEmployee?.fullName || 'Manager');
                              flash(res.ok ? 'ok' : 'err', res.ok ? `Shift ${sh.shiftNumber} closed.` : res.error || 'Failed');
                            }}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-xs"
                          >
                            Close
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {sh.discrepancyVnd ? `Diff: ${sh.discrepancyVnd.toLocaleString('en-US')} ₫` : 'Locked'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: RECONCILIATION */}
      {tab === 'reconciliation' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          {findings.length === 0 ? (
            <div className="p-8 text-center text-emerald-700 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8" />
              <div className="font-semibold">Zero unreconciled anomalies found across all active checks.</div>
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Impact</th>
                  <th className="px-4 py-3">Suggested Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {findings.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{f.code}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        f.severity === 'CRITICAL' ? 'bg-rose-100 text-rose-700' : f.severity === 'HIGH' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'
                      }`}>{f.severity}</span>
                    </td>
                    <td className="px-4 py-3">{f.description}</td>
                    <td className="px-4 py-3 text-right font-semibold">{f.financialImpactVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-slate-500">{f.suggestedAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB: SUPPLIER INBOX */}
      {tab === 'supplier_inbox' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Rental #</th>
                <th className="px-4 py-3">Supplier Partner</th>
                <th className="px-4 py-3">Vehicle Category</th>
                <th className="px-4 py-3 text-right">Offer Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.supplierRequests.map((req) => (
                <tr key={req.id}>
                  <td className="px-4 py-3 font-medium">{req.rentalNumber}</td>
                  <td className="px-4 py-3">{req.supplierPartnerName}</td>
                  <td className="px-4 py-3">{req.requestedVehicleCategory}</td>
                  <td className="px-4 py-3 text-right">{req.offeredPriceVnd.toLocaleString('en-US')} ₫</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">{req.status}</span>
                  </td>
                  <td className="px-4 py-3 flex gap-2">
                    <button
                      onClick={async () => {
                        const r = await supplierAction(req.id, 'ACCEPT');
                        flash(r.ok ? 'ok' : 'err', r.ok ? `Accepted ${req.rentalNumber}` : r.error || 'Error');
                      }}
                      className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs"
                    >
                      Accept
                    </button>
                    <button
                      onClick={async () => {
                        const r = await supplierAction(req.id, 'COUNTEROFFER', { offeredPriceVnd: req.originalPriceVnd + 30000 });
                        flash(r.ok ? 'ok' : 'err', r.ok ? `Counteroffered ${req.rentalNumber}` : r.error || 'Error');
                      }}
                      className="px-2.5 py-1 bg-amber-600 text-white rounded text-xs"
                    >
                      Counter +30k
                    </button>
                    <button
                      onClick={async () => {
                        const r = await supplierAction(req.id, 'REJECT');
                        flash(r.ok ? 'ok' : 'err', r.ok ? `Rejected ${req.rentalNumber}` : r.error || 'Error');
                      }}
                      className="px-2.5 py-1 bg-rose-600 text-white rounded text-xs"
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: DEPOSITS */}
      {tab === 'deposits' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 justify-end">
            <button
              onClick={async () => {
                const res = await recordDepositTxn({
                  rentalId: 'rent-demo-1',
                  propertyId,
                  kind: 'COLLECTION',
                  amountVnd: 1500000,
                  method: 'CASH',
                  authorizedBy: activeEmployee?.fullName || 'Front Desk',
                  actorRole: 'RECEPTION',
                  note: 'Thu cọc xe mẫu 1,500,000 VND',
                });
                flash(res.ok ? 'ok' : 'err', res.ok ? 'Recorded deposit collection.' : res.error || 'Error');
              }}
              className="px-3.5 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium"
            >
              + Collect 1,500,000 ₫ Deposit
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Rental ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Authorized By</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.depositLedger.slice(0, 20).map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs">{d.rentalId}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        d.kind === 'COLLECTION' ? 'bg-emerald-100 text-emerald-700' : d.kind === 'REFUND' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                      }`}>{d.kind}</span>
                    </td>
                    <td className="px-4 py-3">{d.method}</td>
                    <td className="px-4 py-3 text-right font-semibold">{d.amountVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3">{d.authorizedBy}</td>
                    <td className="px-4 py-3 text-slate-500">{d.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: SERVICE REQUESTS */}
      {tab === 'service_requests' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Request #</th>
                <th className="px-4 py-3">Room / Guest</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">SLA</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.serviceRequests.slice(0, 20).map((sr) => {
                const breached = isServiceRequestSlaBreached(sr);
                return (
                  <tr key={sr.id}>
                    <td className="px-4 py-3 font-mono text-xs">{sr.requestNumber}</td>
                    <td className="px-4 py-3">{sr.roomNumber ? `Rm ${sr.roomNumber}` : 'Walk-in'} • {sr.guestName}</td>
                    <td className="px-4 py-3 text-xs font-medium">{sr.department}</td>
                    <td className="px-4 py-3">{sr.title}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${breached ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {breached ? 'SLA Breached' : `${sr.estimatedMinutes}m`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{sr.status}</td>
                    <td className="px-4 py-3">
                      {sr.status !== 'COMPLETED' && sr.status !== 'CANCELLED' && (
                        <button
                          onClick={async () => {
                            const next = sr.status === 'NEW' ? 'ACKNOWLEDGED' : sr.status === 'ACKNOWLEDGED' ? 'IN_PROGRESS' : 'COMPLETED';
                            const r = await updateServiceRequestStatus(sr.id, next);
                            flash(r.ok ? 'ok' : 'err', r.ok ? `${sr.requestNumber} → ${next}` : r.error || 'Error');
                          }}
                          className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs"
                        >
                          Advance
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: ROOM QR */}
      {tab === 'room_qr' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Label</label>
              <input value={newQrLabel} onChange={(e) => setNewQrLabel(e.target.value)} placeholder="Room 305" className="px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Location Code</label>
              <input value={newQrCode} onChange={(e) => setNewQrCode(e.target.value)} placeholder="RM-305" className="px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <button
              onClick={async () => {
                if (!newQrLabel.trim() || !newQrCode.trim()) return;
                await createQrLocation(propertyId, 'ROOM', newQrLabel.trim(), newQrCode.trim());
                setNewQrLabel('');
                setNewQrCode('');
                flash('ok', 'Created PII-safe Room QR entry.');
              }}
              className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium"
            >
              + Add QR Location
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mega.qrLocations.map((qr) => (
              <div key={qr.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">{qr.label}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">v{qr.tokenVersion}</span>
                </div>
                <div className="text-xs font-mono text-slate-500 break-all">{qr.publicCatalogPath}</div>
                <div className="flex items-center justify-between pt-2">
                  <span className={`text-xs font-semibold ${validateQrPathHasNoPii(qr.publicCatalogPath) ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {validateQrPathHasNoPii(qr.publicCatalogPath) ? '✓ No PII in URL' : '⚠ PII Detected'}
                  </span>
                  <button
                    onClick={async () => {
                      await rotateQrLocation(qr.id);
                      flash('ok', `Rotated QR token for ${qr.label}`);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Rotate Token
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: LUGGAGE */}
      {tab === 'luggage' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3 items-end print:hidden">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Guest Name</label>
              <input value={newLugGuest} onChange={(e) => setNewLugGuest(e.target.value)} placeholder="Trần Minh Anh" className="px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Phone</label>
              <input value={newLugPhone} onChange={(e) => setNewLugPhone(e.target.value)} className="px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <button
              onClick={async () => {
                if (!newLugGuest.trim()) return;
                const res = await createLuggageTag({
                  propertyId,
                  companyId,
                  guestName: newLugGuest.trim(),
                  guestPhone: newLugPhone,
                  pieces: 2,
                  itemType: 'Vali cứng 24"',
                  color: 'Đen',
                  shelfOrLocker: 'K1-L2',
                  feeMode: 'HOURLY',
                  unitRateVnd: 20000,
                });
                setNewLugGuest('');
                flash('ok', `Issued luggage tag ${res.tagNumber} (Claim Code: ${res.claimCode})`);
              }}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-medium"
            >
              + Issue Luggage Tag
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tag / Claim</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Pieces / Locker</th>
                  <th className="px-4 py-3">Fee Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Release (Claim Code)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.luggageRecords.slice(0, 15).map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold">{l.tagNumber}</div>
                      <div className="text-xs font-mono text-slate-400">Code: {l.claimCode}</div>
                    </td>
                    <td className="px-4 py-3">{l.guestName}</td>
                    <td className="px-4 py-3">{l.pieces} pcs • {l.shelfOrLocker}</td>
                    <td className="px-4 py-3">{l.feeMode} ({l.totalFeeVnd.toLocaleString('en-US')} ₫)</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        l.status === 'COLLECTED' ? 'bg-slate-100 text-slate-600' : l.status === 'OVERDUE' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'
                      }`}>{l.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      {l.status !== 'COLLECTED' ? (
                        <div className="flex gap-2">
                          <input
                            placeholder={l.claimCode}
                            value={claimInput[l.id] ?? ''}
                            onChange={(e) => setClaimInput((p) => ({ ...p, [l.id]: e.target.value }))}
                            className="w-24 px-2 py-1 border rounded text-xs"
                          />
                          <button
                            onClick={async () => {
                              const r = await collectLuggage(l.id, claimInput[l.id] || '', activeEmployee?.fullName || 'Front Desk');
                              flash(r.ok ? 'ok' : 'err', r.ok ? `Released ${l.tagNumber}` : r.error || 'Error');
                            }}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-xs"
                          >
                            Release
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Collected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default OperationsHubPage;
