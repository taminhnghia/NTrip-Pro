import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, CheckCircle2, Layers, Receipt, ShieldAlert, Wallet } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { computeHospitalityDashboardKpis } from '../../services/settlementService';
import { useAppStore } from '../../stores/useAppStore';
import { useMobilityStore } from '../../stores/useMobilityStore';
import { formatCurrency } from '../../utils/currency';

interface HospitalityFinancePageProps {
  mode: 'DASHBOARD' | 'FOLIOS' | 'DEPOSITS' | 'PARTNER_SETTLEMENTS' | 'OWNER_SETTLEMENTS' | 'GUEST_SERVICES';
}

export function HospitalityFinancePage({ mode }: HospitalityFinancePageProps) {
  const [params] = useSearchParams();
  const initialResId = params.get('reservationId') ?? '';
  const { db, currency, selectedPropertyId: rawSelectedPropId, activeUserId, pushToast } = useAppStore();
  const currentUser = db?.employees.find((e) => e.id === activeUserId);
  const {
    v14,
    hydrate,
    togglePropertyService,
    recordFolioPayment,
    refundDeposit,
    updatePartnerSettlementStatus,
    updateOwnerSettlementStatus,
  } = useMobilityStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const [filterOwnership, setFilterOwnership] = useState('');
  const [filterCustomerType, setFilterCustomerType] = useState<'' | 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER'>('');
  const [folioResFilter, setFolioResFilter] = useState(initialResId);

  const selectedPropertyId =
    rawSelectedPropId && rawSelectedPropId !== 'ALL' ? rawSelectedPropId : undefined;

  const kpis = useMemo(() => {
    if (!v14) return null;
    return computeHospitalityDashboardKpis({
      vehicles: v14.fleetVehicles,
      rentals: v14.rentals,
      folioCharges: v14.folioCharges,
      expenses: v14.expenses,
      filter: {
        propertyId: selectedPropertyId,
        ownershipType: filterOwnership || undefined,
        customerType: filterCustomerType || undefined,
      },
    });
  }, [v14, selectedPropertyId, filterOwnership, filterCustomerType]);

  if (!v14 || !kpis) return null;

  const titleMap: Record<HospitalityFinancePageProps['mode'], string> = {
    DASHBOARD: 'Hospitality Service Revenue Dashboard',
    FOLIOS: 'Unified Guest Folios',
    DEPOSITS: 'Refundable Deposits Ledger',
    PARTNER_SETTLEMENTS: 'Partner Commission Settlements',
    OWNER_SETTLEMENTS: 'Fleet Owner Settlements',
    GUEST_SERVICES: 'Property Service Capabilities',
  };

  const targetPropId = selectedPropertyId ?? db?.properties[0]?.id ?? '';
  const propServices = v14.propertyServices.filter((ps) => ps.propertyId === targetPropId);

  const folioRows = v14.folioCharges.filter((c) => {
    if (selectedPropertyId && c.propertyId !== selectedPropertyId) return false;
    if (folioResFilter && c.reservationId !== folioResFilter) return false;
    if (mode === 'DEPOSITS') return c.isDeposit;
    return !c.isDeposit;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={titleMap[mode]}
        subtitle="100% live aggregated metrics from operational records · Refundable deposits strictly separated from revenue"
      />

      {mode === 'DASHBOARD' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2 text-xs">
            <select value={filterOwnership} onChange={(e) => setFilterOwnership(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="">All ownership types</option>
              <option value="OWNED_FLEET">Owned Fleet</option>
              <option value="MANAGED_FLEET">Managed Fleet</option>
              <option value="PARTNER_FLEET">Partner Fleet</option>
              <option value="HYBRID_FLEET">Hybrid Fleet</option>
            </select>
            <select value={filterCustomerType} onChange={(e) => setFilterCustomerType(e.target.value as '' | 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER')} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="">All customers</option>
              <option value="IN_HOUSE_GUEST">In-house Guests</option>
              <option value="WALK_IN_CUSTOMER">Walk-in Customers</option>
            </select>
          </div>

          {/* Real 17-KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Vehicles', value: String(kpis.totalVehicles) },
              { label: 'Available Vehicles', value: String(kpis.availableVehicles) },
              { label: 'Rented Vehicles', value: String(kpis.rentedVehicles) },
              { label: 'Overdue Returns', value: String(kpis.overdueReturns), accent: kpis.overdueReturns > 0 ? 'text-rose-600' : '' },
              { label: 'Maintenance Vehicles', value: String(kpis.maintenanceVehicles) },
              { label: 'Utilization Rate', value: `${kpis.utilizationRatePercent}%` },
              { label: 'Rental Revenue', value: formatCurrency(kpis.rentalRevenueVnd, currency) },
              { label: 'Partner Commission', value: formatCurrency(kpis.partnerCommissionVnd, currency) },
              { label: 'Owner Share', value: formatCurrency(kpis.ownerRevenueShareVnd, currency) },
              { label: 'Deposits Held (Escrow)', value: formatCurrency(kpis.depositsHeldVnd, currency), accent: 'text-amber-700' },
              { label: 'Unpaid Folios', value: formatCurrency(kpis.unpaidFoliosVnd, currency), accent: 'text-rose-600' },
              { label: 'Non-Room Rev %', value: `${kpis.roomRevenueVsNonRoomRatio.nonRoomPercent}%` },
              { label: 'In-House Guest %', value: `${kpis.walkInVsInHouseRatio.inHousePercent}%` },
              { label: 'Avg Rental Duration', value: `${kpis.avgRentalDurationHours}h` },
              { label: 'Cancellation Rate', value: `${kpis.cancellationRatePercent}%` },
              { label: 'Maint. Cost / Vehicle', value: formatCurrency(kpis.maintenanceCostPerVehicleVnd, currency) },
              { label: 'Room Revenue', value: formatCurrency(kpis.roomRevenueVsNonRoomRatio.roomVnd, currency) },
            ].map((kpi) => (
              <div key={kpi.label} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">{kpi.label}</div>
                <div className={`text-lg font-bold tabular-nums mt-0.5 ${kpi.accent ?? ''}`}>{kpi.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-sm font-bold flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-[#0066FF]" /> Revenue by Service</div>
              {Object.entries(kpis.ancillaryRevenueByService).map(([svc, val]) => (
                <div key={svc} className="flex justify-between text-xs py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <span>{svc.replace(/_/g, ' ')}</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(val, currency)}</span>
                </div>
              ))}
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-sm font-bold flex items-center gap-1.5"><Layers className="w-4 h-4 text-[#0066FF]" /> Top Rented Models</div>
              {kpis.topRentedModels.map((m) => (
                <div key={m.model} className="flex justify-between text-xs py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <span className="font-medium">{m.model} ({m.count})</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(m.revenueVnd, currency)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {(mode === 'FOLIOS' || mode === 'DEPOSITS') && (
        <div className="space-y-4">
          {mode === 'DEPOSITS' && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Deposits are held strictly as refundable escrow liabilities and are excluded from rental revenue and partner commissions.
            </div>
          )}
          <div className="flex items-center gap-2 text-xs">
            <Receipt className="w-4 h-4 text-slate-400" />
            <input value={folioResFilter} onChange={(e) => setFolioResFilter(e.target.value)} placeholder="Filter by reservation ID..." className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 w-72" />
          </div>
          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Guest</th>
                  <th className="px-4 py-3 font-semibold">Service</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {folioRows.slice(0, 60).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium">{c.guestName}</td>
                    <td className="px-4 py-2.5">{c.serviceCode.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5">{c.description}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(c.amountVnd, currency)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600">{formatCurrency(c.paidAmountVnd, currency)}</td>
                    <td className="px-4 py-2.5 font-semibold">{c.paymentStatus}</td>
                    <td className="px-4 py-2.5 text-right">
                      {!c.isDeposit && c.paymentStatus !== 'PAID' && !c.isReversed && (
                        <button
                          type="button"
                          onClick={async () => {
                            await recordFolioPayment(c.id, c.amountVnd - c.paidAmountVnd, 'BANK_TRANSFER', currentUser?.fullName ?? 'Cashier', 'Full folio payment');
                            pushToast('success', 'Recorded payment');
                          }}
                          className="text-[#0066FF] font-semibold hover:underline"
                        >
                          Mark Paid
                        </button>
                      )}
                      {c.isDeposit && c.paymentStatus !== 'REFUNDED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await refundDeposit(c.reservationId, c.propertyId, c.id, c.paidAmountVnd, currentUser?.fullName ?? 'Cashier', 'Full deposit refund');
                            pushToast('success', 'Refunded deposit');
                          }}
                          className="text-amber-700 font-semibold hover:underline"
                        >
                          Refund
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

      {mode === 'PARTNER_SETTLEMENTS' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Settlement #</th>
                <th className="px-4 py-3 font-semibold">Partner</th>
                <th className="px-4 py-3 font-semibold">Rental</th>
                <th className="px-4 py-3 font-semibold text-right">Gross</th>
                <th className="px-4 py-3 font-semibold text-right">Commission</th>
                <th className="px-4 py-3 font-semibold text-right">Supplier Payable</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {v14.partnerSettlements.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">{s.settlementNumber}</td>
                  <td className="px-4 py-2.5">{s.partnerName}</td>
                  <td className="px-4 py-2.5 font-mono">{s.rentalNumber}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(s.grossAmountVnd, currency)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600">{formatCurrency(s.hotelCommissionVnd, currency)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatCurrency(s.supplierPayableVnd, currency)}</td>
                  <td className="px-4 py-2.5 font-semibold">{s.status}</td>
                  <td className="px-4 py-2.5 text-right">
                    {s.status !== 'PAID' && (
                      <button type="button" onClick={() => void updatePartnerSettlementStatus(s.id, 'PAID')} className="inline-flex items-center gap-1 text-[#0066FF] font-semibold hover:underline">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'OWNER_SETTLEMENTS' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Statement #</th>
                <th className="px-4 py-3 font-semibold">Owner</th>
                <th className="px-4 py-3 font-semibold">Period</th>
                <th className="px-4 py-3 font-semibold text-right">Gross Revenue</th>
                <th className="px-4 py-3 font-semibold text-right">Expenses</th>
                <th className="px-4 py-3 font-semibold text-right">Owner Payable</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {v14.ownerSettlements.map((s) => {
                const owner = v14.fleetOwners.find((o) => o.id === s.ownerId);
                const exp = s.maintenanceExpenseVnd + s.fuelExpenseVnd + s.cleaningExpenseVnd;
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{s.settlementNumber}</td>
                    <td className="px-4 py-2.5">{owner?.name ?? s.ownerId}</td>
                    <td className="px-4 py-2.5 tabular-nums">{s.periodLabel}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(s.grossRentalRevenueVnd, currency)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">{formatCurrency(exp, currency)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#0066FF]">{formatCurrency(s.ownerPayableVnd, currency)}</td>
                    <td className="px-4 py-2.5 font-semibold">{s.status}</td>
                    <td className="px-4 py-2.5 text-right">
                      {s.status !== 'PAID' && (
                        <button type="button" onClick={() => void updateOwnerSettlementStatus(s.id, 'PAID')} className="inline-flex items-center gap-1 text-[#0066FF] font-semibold hover:underline">
                          <Wallet className="w-3.5 h-3.5" /> Pay Owner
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

      {mode === 'GUEST_SERVICES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {propServices.map((ps) => {
            const cap = v14.capabilities.find((c) => c.code === ps.serviceCode);
            return (
              <div key={ps.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{cap?.nameEn ?? ps.serviceCode}</div>
                    <div className="text-[11px] text-slate-500">{cap?.description}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={ps.enabled}
                    onChange={(e) => void togglePropertyService(ps.propertyId, ps.serviceCode, e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#0066FF]"
                  />
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#0066FF]">{ps.ownershipModel}</span>
                  <span className="text-slate-500">{ps.availabilityRule.openTime}–{ps.availabilityRule.closeTime}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
