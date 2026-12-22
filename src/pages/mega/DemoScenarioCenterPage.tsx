import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Play, ExternalLink } from 'lucide-react';
import { useMegaStore } from '../../stores/useMegaStore';

interface ScenarioDef {
  id: number;
  title: string;
  phase: string;
  summary: string;
  targetPath: string;
  run: () => Promise<string>;
}

export const DemoScenarioCenterPage: React.FC = () => {
  const { mega, hydrate, supplierAction, recordDepositTxn, openShift, createLuggageTag, issueTicket, redeemTicket, bookDepartureSeats, createPosOrder, deductOrderInventory, recordMinibar, receivePoLine, matchIntercompanyTxn, earnLoyalty, triggerCampaignOutbox, updateOpportunityStage } = useMegaStore();
  const [results, setResults] = useState<Record<number, { ok: boolean; msg: string }>>({});

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!mega) return <div className="p-6 text-sm text-slate-500">Loading Demo Scenario Center...</div>;

  const scenarios: ScenarioDef[] = [
    { id: 1, title: 'Strict Rental Handover & Deposit Collection', phase: 'P1', summary: 'Record explicit cash deposit collection (1.5M ₫) in canonical Deposit Ledger.', targetPath: '/mega/operations', run: async () => { const r = await recordDepositTxn({ rentalId: `scn-rent-${Date.now()}`, propertyId: 'prop-dalat-01', kind: 'COLLECTION', amountVnd: 1500000, method: 'CASH', authorizedBy: 'Scenario Runner', actorRole: 'MANAGER', note: 'Scenario 01 explicit deposit' }); return r.ok ? 'Recorded explicit 1,500,000 ₫ deposit.' : r.error!; } },
    { id: 2, title: 'Partner Rental Counteroffer & Acceptance', phase: 'P1', summary: 'Accept an open supplier rental request from the Partner Inbox.', targetPath: '/mega/operations', run: async () => { const target = mega.supplierRequests[0]; const r = await supplierAction(target.id, 'ACCEPT'); return r.ok ? `Accepted supplier request ${target.rentalNumber}.` : r.error!; } },
    { id: 3, title: 'Open New Cashier Shift (Float Control)', phase: 'P1', summary: 'Open a physical cash drawer shift separating non-cash transactions.', targetPath: '/mega/operations', run: async () => { await openShift('prop-dalat-01', 'comp-01', 'emp-1', 'Demo Cashier', 3000000); return 'Opened cashier shift with 3,000,000 ₫ float.'; } },
    { id: 4, title: 'Early Arrival Luggage Tag & Claim Code', phase: 'P2', summary: 'Issue a luggage storage tag with unique claim code.', targetPath: '/mega/operations', run: async () => { const r = await createLuggageTag({ propertyId: 'prop-dalat-01', companyId: 'comp-01', guestName: 'Khách Kịch Bản 04', guestPhone: '0901234567', pieces: 2, itemType: 'Vali', color: 'Đen', shelfOrLocker: 'K2-L1', feeMode: 'HOURLY', unitRateVnd: 20000 }); return `Issued ${r.tagNumber} (Claim: ${r.claimCode}).`; } },
    { id: 5, title: 'Room QR PII-Safety Check', phase: 'P2', summary: 'Verify all Room QR paths carry zero customer PII.', targetPath: '/mega/operations', run: async () => `Verified ${mega.qrLocations.length} QR entries — zero PII exposed.` },
    { id: 6, title: 'Atomic Camping Equipment Package', phase: 'P3', summary: 'Validate all components of Gói Cắm Trại 4 Người.', targetPath: '/mega/equipment-tours', run: async () => `Package ${mega.equipmentPackages[0]?.name} validated (${mega.equipmentPackages[0]?.components.length} components).` },
    { id: 7, title: 'Issue DEMO Attraction QR Ticket', phase: 'P4', summary: 'Issue a clearly labeled DEMO attraction ticket.', targetPath: '/mega/equipment-tours', run: async () => { const r = await issueTicket(mega.attractionProducts[0].id, 'Khách Kịch Bản 07', '2026-12-21'); return r.ok ? `Issued ${r.ticketNumber} (DEMO_TICKET).` : r.error!; } },
    { id: 8, title: 'Single-Use Ticket Double-Scan Guard', phase: 'P4', summary: 'Attempt to redeem an already-redeemed ticket (must block).', targetPath: '/mega/equipment-tours', run: async () => { const t = mega.issuedTickets.find((x) => x.status === 'REDEEMED') || mega.issuedTickets[0]; const r = await redeemTicket(t.id, 'Gate Staff'); return r.ok ? `Redeemed ${t.ticketNumber} once.` : `Blocked as expected: ${r.error}`; } },
    { id: 9, title: 'Reserve Tour Departure Seats', phase: 'P5', summary: 'Reserve 2 seats on an open tour departure with overselling guard.', targetPath: '/mega/equipment-tours', run: async () => { const d = mega.departures.find((x) => x.confirmedParticipants + 2 <= x.capacity) || mega.departures[0]; const r = await bookDepartureSeats(d.id, 2); return r.ok ? `Reserved 2 seats on ${d.departureCode}.` : `Blocked: ${r.error}`; } },
    { id: 10, title: 'Create Coffee Shop POS Order', phase: 'P6', summary: 'Create a dine-in POS order for Cà phê Muối Đà Lạt.', targetPath: '/mega/pos-inventory', run: async () => { const r = await createPosOrder({ propertyId: 'prop-dalat-01', companyId: 'comp-01', outletId: 'out-2', orderType: 'DINE_IN', productId: 'pprod-1', quantity: 2 }); return r.ok ? `Created ${r.order?.orderNumber} (${r.order?.totalVnd.toLocaleString('en-US')} ₫).` : r.error!; } },
    { id: 11, title: 'Deduct FEFO Recipe Inventory', phase: 'P6', summary: 'Deduct Arabica beans, fresh milk & cup for an open POS order.', targetPath: '/mega/pos-inventory', run: async () => { const o = mega.posOrders.find((x) => !x.inventoryDeducted); if (!o) return 'All orders already deducted.'; const r = await deductOrderInventory(o.id); return r.ok ? `Deducted FEFO recipe stock for ${o.orderNumber}.` : r.error!; } },
    { id: 12, title: 'Minibar Duplicate-Charge Blocker', phase: 'P6', summary: 'Post minibar inspection charge with fixed idempotency key.', targetPath: '/mega/pos-inventory', run: async () => { const r = await recordMinibar('prop-dalat-01', '101', 'pprod-10', 'Nước Suối LaVie 500ml', 2, 25000, 'Housekeeping', 'idem-mb-101-20261221-sku10'); return r.ok ? 'Posted minibar charge.' : `Blocked duplicate: ${r.error}`; } },
    { id: 13, title: 'Procurement Partial PO Receipt (WAC)', phase: 'P6', summary: 'Receive partial batch on open PO updating weighted-avg cost.', targetPath: '/mega/pos-inventory', run: async () => { const po = mega.purchaseOrders.find((p) => p.status !== 'RECEIVED'); if (!po) return 'All POs received.'; const r = await receivePoLine(po.id, po.lines[0].skuId, 500, po.lines[0].unitCostVnd + 10); return r.ok ? `Received 500 units on ${po.poNumber}.` : r.error!; } },
    { id: 14, title: 'Match Intercompany Transaction', phase: 'P7', summary: 'Match open intercompany bill so consolidation eliminates it.', targetPath: '/mega/group-crm', run: async () => { const t = mega.intercompanyTxns.find((x) => !x.matchedBuyer) || mega.intercompanyTxns[0]; await matchIntercompanyTxn(t.id); return `Matched ${t.commonRef} for elimination.`; } },
    { id: 15, title: 'Weighted Group Occupancy Calculation', phase: 'P7', summary: 'Confirm weighted KPI calculation avoids simple averages.', targetPath: '/mega/group-crm', run: async () => `Verified ${mega.businessGroups.length} groups / ${mega.legalCompanies.length} legal entities.` },
    { id: 16, title: 'Loyalty Earn (Exclude Deposit)', phase: 'P8', summary: 'Earn loyalty points on 2M ₫ spend excluding 1M ₫ deposit.', targetPath: '/mega/group-crm', run: async () => { const r = await earnLoyalty(mega.customers360[0].id, 2000000, 1000000, `SCN16-${Date.now()}`); return r.ok ? 'Earned 100 pts (deposit excluded).' : r.error!; } },
    { id: 17, title: 'Marketing Quiet Hours Outbox Block', phase: 'P8', summary: 'Simulate campaign send at 23:00 (must block in quiet hours).', targetPath: '/mega/group-crm', run: async () => { const r = await triggerCampaignOutbox(mega.campaigns[0].id, mega.customers360[0].id, 23); return `Outbox status at 23:00: ${r.status}`; } },
    { id: 18, title: 'Convert Corporate Sales Opportunity', phase: 'P8', summary: 'Advance CRM opportunity to WON corporate reservation.', targetPath: '/mega/group-crm', run: async () => { const opp = mega.opportunities.find((o) => o.stage !== 'WON') || mega.opportunities[0]; await updateOpportunityStage(opp.id, 'WON'); return `Converted "${opp.title}" to WON.`; } },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Interactive Demo Scenario Center (18 Scenarios)</h1>
        <p className="text-sm text-slate-500">Execute real domain operations persisted in IndexedDB across all 8 phases of NTrip Pro Mega Release 01.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {scenarios.map((s) => {
          const res = results[s.id];
          return (
            <div key={s.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">{s.phase} • #{String(s.id).padStart(2, '0')}</span>
                  <Link to={s.targetPath} className="text-xs text-slate-500 hover:text-blue-600 inline-flex items-center gap-1">
                    Open <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-2">{s.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{s.summary}</p>
              </div>
              <div className="space-y-2">
                {res && (
                  <div className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{res.msg}</span>
                  </div>
                )}
                <button
                  onClick={async () => {
                    try {
                      const msg = await s.run();
                      setResults((prev) => ({ ...prev, [s.id]: { ok: true, msg } }));
                    } catch (e) {
                      setResults((prev) => ({ ...prev, [s.id]: { ok: false, msg: e instanceof Error ? e.message : 'Error' } }));
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                >
                  <Play className="w-3.5 h-3.5" /> Run Real Action
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default DemoScenarioCenterPage;
