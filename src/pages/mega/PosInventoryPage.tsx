import React, { useEffect, useState } from 'react';
import {
  ChefHat,
  Coffee,
  LayoutGrid,
  PackageSearch,
  ShoppingBag,
  Wine,
} from 'lucide-react';
import { computeRecipeStandardCost } from '../../services/phase06Service';
import { useAppStore } from '../../stores/useAppStore';
import { useMegaStore } from '../../stores/useMegaStore';

type TabKey = 'pos' | 'tables' | 'kds' | 'minibar' | 'recipes' | 'inventory' | 'procurement';

export const PosInventoryPage: React.FC = () => {
  const { selectedPropertyId, db } = useAppStore();
  const { mega, hydrate, createPosOrder, advanceKdsLine, recordMinibar, deductOrderInventory, receivePoLine } = useMegaStore();
  const [tab, setTab] = useState<TabKey>('pos');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [selectedOutletId, setSelectedOutletId] = useState('');
  const [roomInput, setRoomInput] = useState('101');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const propertyId = selectedPropertyId || db?.properties[0]?.id || 'prop-dalat-01';
  const companyId = db?.properties[0]?.companyId || 'comp-01';

  const flash = (kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  if (!mega) return <div className="p-6 text-sm text-slate-500">Loading POS & Inventory Hub...</div>;

  const outletId = selectedOutletId || mega.outlets[0]?.id || 'out-1';
  const openOrders = mega.posOrders.filter((o) => o.status !== 'PAID' && o.status !== 'CANCELLED').slice(0, 12);

  const tabs: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'pos', label: `POS Orders (${mega.posOrders.length})`, icon: <Coffee className="w-4 h-4" /> },
    { id: 'tables', label: `Table Map (${mega.tables.length})`, icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'kds', label: `KDS (${openOrders.length})`, icon: <ChefHat className="w-4 h-4" /> },
    { id: 'minibar', label: `Minibar (${mega.minibarEntries.length})`, icon: <Wine className="w-4 h-4" /> },
    { id: 'recipes', label: `Recipes / BOM (${mega.recipes.length})`, icon: <Coffee className="w-4 h-4" /> },
    { id: 'inventory', label: `FEFO Stock (${mega.inventorySkus.length})`, icon: <PackageSearch className="w-4 h-4" /> },
    { id: 'procurement', label: `POs (${mega.purchaseOrders.length})`, icon: <ShoppingBag className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Multi-Outlet POS, KDS, Recipes & FEFO Inventory</h1>
        <p className="text-sm text-slate-500">Phase 06 — Unified POS outlets, table status map, KDS station workflow, idempotent minibar charges, coffee/F&B recipes, weighted-avg FEFO inventory & PO partial receipts.</p>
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

      {tab === 'pos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs font-semibold text-slate-500 uppercase">Outlet:</span>
            {mega.outlets.slice(0, 6).map((o) => (
              <button
                key={o.id}
                onClick={() => setSelectedOutletId(o.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium ${outletId === o.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
              >
                {o.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {mega.posProducts.slice(0, 10).map((p) => (
              <button
                key={p.id}
                onClick={async () => {
                  const res = await createPosOrder({
                    propertyId,
                    companyId,
                    outletId,
                    orderType: 'DINE_IN',
                    productId: p.id,
                    quantity: 1,
                  });
                  flash(res.ok ? 'ok' : 'err', res.ok ? `Created POS order ${res.order?.orderNumber}` : res.error || 'Error');
                }}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 hover:border-blue-500 transition"
              >
                <div className="text-xs text-slate-400">{p.kdsStation}</div>
                <div className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5 line-clamp-1">{p.name}</div>
                <div className="text-sm font-bold text-blue-600 mt-1">{p.sellingPriceVnd.toLocaleString('en-US')} ₫</div>
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Inventory</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.posOrders.slice(0, 12).map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-xs">{o.orderNumber}</td>
                    <td className="px-4 py-3">{o.orderType}</td>
                    <td className="px-4 py-3 text-right font-semibold">{o.totalVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-xs font-semibold">{o.status}</td>
                    <td className="px-4 py-3">
                      {o.inventoryDeducted ? (
                        <span className="text-xs text-emerald-600 font-semibold">Deducted</span>
                      ) : (
                        <button
                          onClick={async () => {
                            const r = await deductOrderInventory(o.id);
                            flash(r.ok ? 'ok' : 'err', r.ok ? `Deducted FEFO recipe stock for ${o.orderNumber}` : r.error || 'Error');
                          }}
                          className="px-2.5 py-1 bg-slate-900 text-white rounded text-xs"
                        >
                          Deduct FEFO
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

      {tab === 'tables' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {mega.tables.map((tbl) => (
            <div
              key={tbl.id}
              className={`border rounded-xl p-4 text-center ${
                tbl.status === 'AVAILABLE'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : tbl.status === 'CLEANING'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-blue-50 border-blue-200 text-blue-800'
              }`}
            >
              <div className="text-lg font-bold">{tbl.tableNumber}</div>
              <div className="text-xs opacity-75">{tbl.capacity} seats • {tbl.zone}</div>
              <div className="text-xs font-semibold mt-1">{tbl.status}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'kds' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {openOrders.map((o) => (
            <div key={o.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex justify-between font-bold text-sm">
                <span>{o.orderNumber}</span>
                <span className="text-xs text-blue-600">{o.orderType}</span>
              </div>
              {o.lines.map((l) => (
                <div key={l.id} className="flex items-center justify-between text-xs border-t pt-2">
                  <div>
                    <div className="font-semibold">{l.quantity}x {l.name}</div>
                    <div className="text-slate-400">{l.kdsStation} • {l.kdsStatus}</div>
                  </div>
                  {l.kdsStatus !== 'SERVED' && (
                    <button
                      onClick={() => {
                        const next = l.kdsStatus === 'NEW' ? 'PREPARING' : l.kdsStatus === 'PREPARING' ? 'READY' : 'SERVED';
                        void advanceKdsLine(o.id, l.id, next);
                      }}
                      className="px-2 py-1 bg-blue-600 text-white rounded"
                    >
                      Next
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === 'minibar' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Room #</label>
              <input value={roomInput} onChange={(e) => setRoomInput(e.target.value)} className="w-24 px-3 py-1.5 border rounded-lg text-sm" />
            </div>
            <button
              onClick={async () => {
                const key = `idem-mb-${roomInput}-2026-12-21-lavie`;
                const res = await recordMinibar(propertyId, roomInput, 'pprod-10', 'Nước Suối LaVie 500ml', 2, 25000, 'Housekeeping', key);
                flash(res.ok ? 'ok' : 'err', res.ok ? `Posted minibar for Room ${roomInput}` : res.error || 'Duplicate blocked');
              }}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-medium"
            >
              + Post Minibar (Idempotent Test)
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Key</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mega.minibarEntries.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-semibold">{m.roomNumber}</td>
                    <td className="px-4 py-3">{m.productName}</td>
                    <td className="px-4 py-3 text-right">{m.quantity}</td>
                    <td className="px-4 py-3 text-right font-semibold">{m.totalVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{m.idempotencyKey}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'recipes' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Ingredients</th>
                <th className="px-4 py-3 text-right">Std. Cost</th>
                <th className="px-4 py-3 text-right">Sell Price</th>
                <th className="px-4 py-3 text-right">Food Cost %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.recipes.slice(0, 15).map((r) => {
                const c = computeRecipeStandardCost(r);
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.productName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{r.ingredients.map((i) => `${i.name} (${i.quantity}${i.unit})`).join(', ')}</td>
                    <td className="px-4 py-3 text-right">{c.standardCostVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-right font-semibold">{r.sellingPriceVnd.toLocaleString('en-US')} ₫</td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-semibold">{c.foodCostPercent}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3 text-right">On Hand</th>
                <th className="px-4 py-3 text-right">Weighted Cost</th>
                <th className="px-4 py-3">FEFO Lots</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mega.inventorySkus.slice(0, 18).map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.skuCode}</td>
                  <td className="px-4 py-3 font-medium">{s.name}</td>
                  <td className="px-4 py-3 text-right font-semibold">{s.quantityOnHand} {s.unit}</td>
                  <td className="px-4 py-3 text-right">{s.weightedAvgCostVnd.toLocaleString('en-US')} ₫</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{s.lots.map((l) => `${l.lotCode} (exp ${l.expiryDate})`).join(' • ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'procurement' && (
        <div className="space-y-4">
          {mega.purchaseOrders.map((po) => (
            <div key={po.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="font-bold">{po.poNumber}</span> — {po.supplierName}
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">{po.status}</span>
              </div>
              {po.lines.map((l) => (
                <div key={l.skuId} className="flex flex-wrap justify-between items-center gap-2 text-sm border-t pt-2">
                  <div>{l.name}: <strong>{l.qtyReceived} / {l.qtyOrdered}</strong> received @ {l.unitCostVnd.toLocaleString('en-US')} ₫</div>
                  {l.qtyReceived < l.qtyOrdered && (
                    <button
                      onClick={async () => {
                        const r = await receivePoLine(po.id, l.skuId, Math.min(2000, l.qtyOrdered - l.qtyReceived), l.unitCostVnd + 5);
                        flash(r.ok ? 'ok' : 'err', r.ok ? `Received partial batch for ${po.poNumber} (WAC updated)` : r.error || 'Error');
                      }}
                      className="px-3 py-1 bg-emerald-600 text-white rounded text-xs"
                    >
                      Receive Batch
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PosInventoryPage;
