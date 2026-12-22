import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckSquare,
  Handshake,
  Mail,
  Sparkles,
  Users,
} from 'lucide-react';
import { computeWeightedGroupKpis } from '../../services/phase07Service';
import { answerNaviProQuery, detectDuplicateCustomers } from '../../services/phase08Service';
import { useAppStore } from '../../stores/useAppStore';
import { useMegaStore } from '../../stores/useMegaStore';

type TabKey = 'group' | 'approvals' | 'customers' | 'loyalty' | 'campaigns' | 'crm' | 'navi';

export const GroupCrmPage: React.FC = () => {
  const { db } = useAppStore();
  const { mega, hydrate, decideApproval, matchIntercompanyTxn, mergeCustomers, earnLoyalty, triggerCampaignOutbox, updateOpportunityStage } = useMegaStore();
  const [tab, setTab] = useState<TabKey>('group');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [naviQuery, setNaviQuery] = useState('Tổng tiền cọc xe đang giữ là bao nhiêu?');
  const [naviAnswer, setNaviAnswer] = useState<ReturnType<typeof answerNaviProQuery> | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  const kpis = useMemo(() => {
    if (!mega) return null;
    const snapshots = mega.legalCompanies.map((c, idx) => ({
      propertyId: c.propertyIds[0] || `p-${idx}`,
      companyId: c.id,
      propertyName: c.name,
      roomsAvailable: 20 + idx * 10,
      roomsSold: 14 + idx * 8,
      roomRevenueVnd: (14 + idx * 8) * (1400000 + idx * 150000),
      ancillaryRevenueVnd: 12000000 + idx * 4000000,
      fleetVehicleDaysAvailable: 100 + idx * 20,
      fleetVehicleDaysRented: 65 + idx * 14,
      fleetRevenueVnd: 18000000 + idx * 3000000,
      operatingExpensesVnd: 22000000 + idx * 5000000,
    }));
    return computeWeightedGroupKpis(snapshots, mega.intercompanyTxns);
  }, [mega]);

  const duplicates = useMemo(() => (mega ? detectDuplicateCustomers(mega.customers360.slice(0, 40)) : []), [mega]);

  if (!mega || !kpis) return <div className="p-6 text-sm text-slate-500">Loading Group & CRM Hub...</div>;

  const tabs: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'group', label: `Group & KPIs (${mega.legalCompanies.length})`, icon: <Building2 className="w-4 h-4" /> },
    { id: 'approvals', label: `Approvals (${mega.approvals.filter((a) => a.status === 'PENDING').length})`, icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'customers', label: `Customer 360 (${mega.customers360.length})`, icon: <Users className="w-4 h-4" /> },
    { id: 'loyalty', label: `Loyalty (${mega.loyaltyLedger.length})`, icon: <Award className="w-4 h-4" /> },
    { id: 'campaigns', label: `Marketing (${mega.campaigns.length})`, icon: <Mail className="w-4 h-4" /> },
    { id: 'crm', label: `Sales CRM (${mega.opportunities.length})`, icon: <Handshake className="w-4 h-4" /> },
    { id: 'navi', label: 'Navi Pro Local AI', icon: <Sparkles className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Multi-Company Group, Consolidation, CRM & Navi Pro</h1>
        <p className="text-sm text-slate-500">Phase 07 & 08 — Group hierarchy, matched-only intercompany eliminations, weighted KPIs, approvals, Customer 360 dedup, RFM, loyalty ledger, marketing outbox & local AI copilot.</p>
      </div>

      {banner && (
        <div className={`px-4 py-3 rounded-xl text-sm font-medium ${banner.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {banner.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium ${
              tab === t.id ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'group' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 uppercase font-semibold">Weighted Occupancy</div>
              <div className="text-2xl font-bold text-blue-600 mt-1">{kpis.weightedOccupancyPercent}%</div>
              <div className="text-xs text-slate-400">{kpis.totalRoomsSold} / {kpis.totalRoomsAvailable} room-nights</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 uppercase font-semibold">Group ADR / RevPAR</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">{kpis.adrVnd.toLocaleString('en-US')} ₫</div>
              <div className="text-xs text-slate-400">RevPAR: {kpis.revParVnd.toLocaleString('en-US')} ₫</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 uppercase font-semibold">Matched IC Elimination</div>
              <div className="text-xl font-bold text-amber-600 mt-1">{kpis.intercompanyEliminationVnd.toLocaleString('en-US')} ₫</div>
              <div className="text-xs text-slate-400">Unmatched excluded</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 uppercase font-semibold">Consolidated Revenue</div>
              <div className="text-xl font-bold text-emerald-600 mt-1">{kpis.consolidatedRevenueVnd.toLocaleString('en-US')} ₫</div>
              <div className="text-xs text-slate-400">Fleet RevPAV: {kpis.fleetRevPavVnd.toLocaleString('en-US')} ₫</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <div className="px-4 py-3 font-bold text-sm border-b border-slate-100 dark:border-slate-800">Intercompany Transactions</div>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Match Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.intercompanyTxns.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono text-xs">{t.commonRef}</td>
                    <td className="px-4 py-3">{t.serviceDescription}</td>
                    <td className="px-4 py-3 text-right font-semibold">{t.amountVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${t.matchedSeller && t.matchedBuyer ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {t.matchedSeller && t.matchedBuyer ? 'MATCHED (Eliminated)' : 'UNMATCHED'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {!(t.matchedSeller && t.matchedBuyer) && (
                        <button
                          onClick={async () => {
                            await matchIntercompanyTxn(t.id);
                            flash('ok', `Matched ${t.commonRef} for consolidation elimination.`);
                          }}
                          className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs"
                        >
                          Confirm Match
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'approvals' && (
        <div className="space-y-3">
          {mega.approvals.map((a) => (
            <div key={a.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm">{a.kind} — {a.amountVnd.toLocaleString('en-US')} ₫</div>
                <div className="text-xs text-slate-500">By {a.requestedBy} • {a.reason}</div>
              </div>
              <div className="flex items-center gap-2">
                {a.status === 'PENDING' ? (
                  <>
                    <button onClick={async () => { const r = await decideApproval(a.id, 'APPROVED', db?.employees[0]?.fullName || 'General Manager'); flash(r.ok ? 'ok' : 'err', r.ok ? 'Approved' : r.error || 'Error'); }} className="px-3 py-1 bg-emerald-600 text-white rounded text-xs">Approve</button>
                    <button onClick={async () => { const r = await decideApproval(a.id, 'REJECTED', db?.employees[0]?.fullName || 'General Manager'); flash(r.ok ? 'ok' : 'err', r.ok ? 'Rejected' : r.error || 'Error'); }} className="px-3 py-1 bg-rose-600 text-white rounded text-xs">Reject</button>
                  </>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">{a.status}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'customers' && (
        <div className="space-y-4">
          {duplicates.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-amber-900">
                Detected <strong>{duplicates.length}</strong> duplicate customer pair(s) by email/phone ({duplicates[0].pair[0]} & {duplicates[0].pair[1]}).
              </div>
              <button
                onClick={async () => {
                  const r = await mergeCustomers(duplicates[0].pair[0], duplicates[0].pair[1]);
                  flash(r.ok ? 'ok' : 'err', r.ok ? 'Merged duplicate customer profile cleanly.' : r.error || 'Error');
                }}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium"
              >
                Review & Merge First Pair
              </button>
            </div>
          )}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">Segment</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Eligible Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.customers360.slice(0, 18).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{c.fullName}</div>
                      <div className="text-xs text-slate-400">{c.email} • {c.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-blue-600">{c.loyaltyTier}</td>
                    <td className="px-4 py-3 text-xs">{c.segments[0]}</td>
                    <td className="px-4 py-3 text-right font-semibold">{c.pointsBalance.toLocaleString('en-US')}</td>
                    <td className="px-4 py-3 text-right">{c.totalEligibleSpendVnd.toLocaleString('en-US')} ₫</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={async () => {
                const c = mega.customers360[0];
                const r = await earnLoyalty(c.id, 3000000, 1500000, `DEMO-${Date.now()}`);
                flash(r.ok ? 'ok' : 'err', r.ok ? `Earned points on 1,500,000 ₫ net spend (1,500,000 ₫ deposit excluded).` : r.error || 'Error');
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium"
            >
              + Earn Test (Exclude 1.5M Deposit)
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Points Δ</th>
                  <th className="px-4 py-3">Deposit Excluded</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.loyaltyLedger.slice(0, 15).map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-mono text-xs">{l.customerId}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{l.kind}</td>
                    <td className={`px-4 py-3 text-right font-bold ${l.pointsDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{l.pointsDelta >= 0 ? `+${l.pointsDelta}` : l.pointsDelta}</td>
                    <td className="px-4 py-3 text-xs">{l.isDepositExcluded ? 'Yes' : 'No'}</td>
                    <td className="px-4 py-3 text-slate-500">{l.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'campaigns' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mega.campaigns.slice(0, 6).map((cmp) => (
              <div key={cmp.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm">{cmp.name}</div>
                  <div className="text-xs text-slate-500">{cmp.channel} • Quiet: {cmp.quietHoursStart}–{cmp.quietHoursEnd} • Sent: {cmp.sentCount}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      const r = await triggerCampaignOutbox(cmp.id, mega.customers360[0].id, 14);
                      flash('ok', `Outbox simulated (14:00): ${r.status}`);
                    }}
                    className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs"
                  >
                    Simulate Send
                  </button>
                  <button
                    onClick={async () => {
                      const r = await triggerCampaignOutbox(cmp.id, mega.customers360[0].id, 23);
                      flash('ok', `Outbox quiet-hours test (23:00): ${r.status}`);
                    }}
                    className="px-2.5 py-1 bg-slate-800 text-white rounded text-xs"
                  >
                    23:00 Test
                  </button>
                </div>
              </div>
            ))}
          </div>
          {mega.outbox.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="font-bold text-sm mb-2">Simulated Local Outbox ({mega.outbox.length})</div>
              {mega.outbox.slice(0, 6).map((o) => (
                <div key={o.id} className="text-xs py-1.5 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                  <span>{o.customerName} — {o.subject}</span>
                  <span className="font-semibold">{o.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'crm' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mega.opportunities.map((opp) => (
            <div key={opp.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex justify-between">
                <span className="font-bold">{opp.title}</span>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">{opp.stage}</span>
              </div>
              <div className="text-xs text-slate-500">{opp.corporateName} • Est: {opp.estimatedValueVnd.toLocaleString('en-US')} ₫</div>
              {opp.convertedReservationId && (
                <div className="text-xs text-emerald-600 font-semibold">Converted Reservation: {opp.convertedReservationId}</div>
              )}
              {opp.stage !== 'WON' && (
                <button
                  onClick={async () => {
                    await updateOpportunityStage(opp.id, 'WON');
                    flash('ok', `Converted ${opp.title} to WON corporate reservation.`);
                  }}
                  className="px-3 py-1 bg-emerald-600 text-white rounded text-xs"
                >
                  Mark WON & Convert
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'navi' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-lg text-slate-900 dark:text-white">Navi Pro Copilot</h3>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">RULE-BASED LOCAL ENGINE (No Paid LLM)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              'Tổng tiền cọc xe đang giữ là bao nhiêu?',
              'Tình hình tour và vé tham quan hôm nay?',
              'Doanh thu POS và tồn kho thấp?',
              'Doanh thu tập đoàn và phê duyệt đang chờ?',
            ].map((q) => (
              <button key={q} onClick={() => { setNaviQuery(q); setNaviAnswer(answerNaviProQuery(q, mega)); }} className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs text-slate-800">
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input value={naviQuery} onChange={(e) => setNaviQuery(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg text-sm" />
            <button onClick={() => setNaviAnswer(answerNaviProQuery(naviQuery, mega))} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium">
              Ask Navi Pro
            </button>
          </div>
          {naviAnswer && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-3">
              <div className="text-sm text-slate-800 font-medium">{naviAnswer.summary}</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {naviAnswer.metrics.map((m) => (
                  <div key={m.label} className="bg-white rounded-lg p-2.5 border border-blue-100">
                    <div className="text-xs text-slate-500">{m.label}</div>
                    <div className="font-bold text-sm text-slate-900">{m.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GroupCrmPage;
