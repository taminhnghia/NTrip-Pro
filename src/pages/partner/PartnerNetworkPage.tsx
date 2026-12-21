import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Handshake, PauseCircle, Plus, Store, TrendingUp } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { generateB2BSeed } from '../../data/seeds/b2bSeed';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';

type NetworkTab = 'DISCOVER' | 'SUPPLIERS' | 'AGREEMENTS' | 'CATALOG' | 'RESELLER' | 'PERFORMANCE';

interface PartnerNetworkPageProps {
  initialTab?: NetworkTab;
}

export function PartnerNetworkPage({ initialTab = 'DISCOVER' }: PartnerNetworkPageProps) {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const {
    activePartnerId,
    requestCollaboration,
    updateRelationshipStatus,
    addResellerProduct,
    toggleResellerProduct,
  } = useMarketplaceStore();
  const [tab, setTab] = useState<NetworkTab>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const mkt = db?.marketplace;
  if (!db || !mkt) return null;

  const b2b = mkt.b2b ?? generateB2BSeed(db, mkt);
  const hotelPartner = mkt.partners.find((p) => p.id === activePartnerId && p.categories.includes('STAY'))
    ?? mkt.partners.find((p) => p.categories.includes('STAY'));
  const hotelId = hotelPartner?.id ?? '';

  const suppliers = mkt.partners.filter(
    (p) =>
      p.id !== hotelId &&
      p.approvalStatus === 'APPROVED' &&
      (categoryFilter === 'ALL' || p.categories.includes(categoryFilter as never)),
  );

  const myRelationships = b2b.relationships.filter((r) => r.hotelPartnerId === hotelId);
  const activeRelIds = new Set(myRelationships.filter((r) => r.status === 'ACTIVE').map((r) => r.id));
  const activeSupplierIds = new Set(myRelationships.filter((r) => r.status === 'ACTIVE').map((r) => r.supplierPartnerId));
  const myAgreements = b2b.agreements.filter((a) => a.hotelPartnerId === hotelId);
  const myResellerProducts = b2b.resellerProducts.filter((rp) => rp.hotelPartnerId === hotelId);
  const supplierCatalog = mkt.listings.filter((l) => l.status === 'PUBLISHED' && activeSupplierIds.has(l.partnerId));

  // Performance derived strictly from actual demo orders involving supplier partners
  const perfOrders = mkt.orders.filter((o) =>
    o.subOrders.some((s) => activeSupplierIds.has(s.partnerId)),
  );
  const perfGmv = perfOrders.reduce(
    (sum, o) => sum + o.subOrders.filter((s) => activeSupplierIds.has(s.partnerId)).reduce((ss, x) => ss + x.subtotalVnd, 0),
    0,
  );

  const tabs: { key: NetworkTab; label: string; route: string }[] = [
    { key: 'DISCOVER', label: 'Khám phá NCC', route: `/${locale}/app/network/discover` },
    { key: 'SUPPLIERS', label: `Đối tác (${myRelationships.length})`, route: `/${locale}/app/network/suppliers` },
    { key: 'AGREEMENTS', label: `Thỏa thuận (${myAgreements.length})`, route: `/${locale}/app/network/agreements` },
    { key: 'CATALOG', label: `Danh mục NCC (${supplierCatalog.length})`, route: `/${locale}/app/network/catalog` },
    { key: 'RESELLER', label: `Sản phẩm bán chéo (${myResellerProducts.length})`, route: `/${locale}/app/network/reseller-products` },
    { key: 'PERFORMANCE', label: 'Hiệu quả B2B', route: `/${locale}/app/network/performance` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mạng lưới đối tác địa phương (B2B)"
        subtitle={
          hotelPartner
            ? `Cơ sở lưu trú: ${hotelPartner.name} · Kết nối nhà cung cấp và bán chéo không nhân bản tồn kho`
            : 'Kết nối nhà cung cấp dịch vụ địa phương'
        }
      />

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <Link
            key={item.key}
            to={item.route}
            onClick={() => setTab(item.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === item.key
                ? 'bg-[#0066FF] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {tab === 'DISCOVER' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['ALL', 'MOTORBIKE', 'CAR', 'TOUR', 'TRANSFER', 'RESTAURANT', 'COFFEE', 'SPA'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  categoryFilter === cat
                    ? 'border-[#0066FF] bg-[#EBF2FF] text-[#0066FF]'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat === 'ALL' ? 'Tất cả danh mục' : cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suppliers.slice(0, 12).map((sup) => {
              const rel = myRelationships.find((r) => r.supplierPartnerId === sup.id);
              return (
                <div key={sup.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm">{sup.name}</div>
                      <span className="text-[11px] font-medium text-slate-500 shrink-0">{sup.city}</span>
                    </div>
                    <div className="text-xs text-slate-500">{sup.businessType} · {sup.categories.join(', ')}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">{sup.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500">
                      {sup.rating === null ? 'Đối tác mới' : `Đánh giá ${sup.rating.toFixed(1)} (${sup.reviewCount})`}
                    </span>
                    {rel ? (
                      <span className="font-semibold text-[#0066FF]">{rel.status}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const res = requestCollaboration({
                            hotelPartnerId: hotelId,
                            supplierPartnerId: sup.id,
                            note: 'Đề nghị hợp tác bán chéo cho khách lưu trú.',
                          });
                          pushToast(res.ok ? 'success' : 'error', res.message);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white font-semibold"
                      >
                        <Handshake className="w-3.5 h-3.5" /> Mời hợp tác
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'SUPPLIERS' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Nhà cung cấp</th>
                <th className="px-4 py-3 font-semibold">Danh mục</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {myRelationships.map((rel) => (
                <tr key={rel.id}>
                  <td className="px-4 py-3 font-medium">{rel.supplierPartnerName}</td>
                  <td className="px-4 py-3 text-slate-500">{rel.categories.join(', ')}</td>
                  <td className="px-4 py-3 font-semibold">{rel.status}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {rel.status !== 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = updateRelationshipStatus(rel.id, 'ACTIVE');
                          pushToast(res.ok ? 'success' : 'error', res.message);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        <Check className="w-3 h-3" /> Kích hoạt
                      </button>
                    )}
                    {rel.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = updateRelationshipStatus(rel.id, 'SUSPENDED');
                          pushToast(res.ok ? 'info' : 'error', res.message);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 text-rose-600 font-semibold"
                      >
                        <PauseCircle className="w-3 h-3" /> Tạm ngưng
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'AGREEMENTS' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã thỏa thuận</th>
                <th className="px-4 py-3 font-semibold">Mô hình</th>
                <th className="px-4 py-3 font-semibold">Khách sạn</th>
                <th className="px-4 py-3 font-semibold">Nền tảng</th>
                <th className="px-4 py-3 font-semibold">Nhân viên</th>
                <th className="px-4 py-3 font-semibold">Creator</th>
                <th className="px-4 py-3 font-semibold">Kỳ đối soát</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {myAgreements.map((agr) => (
                <tr key={agr.id}>
                  <td className="px-4 py-3 font-mono font-medium">{agr.id}</td>
                  <td className="px-4 py-3">{agr.commissionModel}</td>
                  <td className="px-4 py-3 tabular-nums font-semibold text-emerald-700">{agr.hotelCommissionPercent}%</td>
                  <td className="px-4 py-3 tabular-nums">{agr.platformCommissionPercent}%</td>
                  <td className="px-4 py-3 tabular-nums">{agr.staffCommissionPercent}%</td>
                  <td className="px-4 py-3 tabular-nums">{agr.creatorCommissionPercent}%</td>
                  <td className="px-4 py-3">{agr.settlementSchedule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'CATALOG' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {supplierCatalog.map((item) => {
            const rel = myRelationships.find((r) => r.supplierPartnerId === item.partnerId && r.status === 'ACTIVE');
            const alreadyAdded = myResellerProducts.some((rp) => rp.sourceListingId === item.id);
            return (
              <div key={item.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{item.title}</div>
                  <div className="text-xs text-slate-500">{item.category} · Giá nguồn: <span className="tabular-nums font-medium">{formatCurrency(item.priceVnd, currency)}</span></div>
                </div>
                {alreadyAdded ? (
                  <span className="text-xs font-semibold text-emerald-600 shrink-0">Đang bán chéo</span>
                ) : (
                  <button
                    type="button"
                    disabled={!rel}
                    onClick={() => {
                      if (!rel) return;
                      const res = addResellerProduct({
                        relationshipId: rel.id,
                        sourceListingId: item.id,
                        resellerPriceVnd: item.priceVnd,
                        publishToWebsite: true,
                        publishToGuestPortal: true,
                      });
                      pushToast(res.ok ? 'success' : 'error', res.message);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold shrink-0 disabled:bg-slate-300"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm bán chéo
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'RESELLER' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Dịch vụ (Tham chiếu nguồn)</th>
                <th className="px-4 py-3 font-semibold">Mã tồn kho gốc</th>
                <th className="px-4 py-3 font-semibold">Giá bán</th>
                <th className="px-4 py-3 font-semibold">Website</th>
                <th className="px-4 py-3 font-semibold">Guest Portal</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {myResellerProducts.map((rp) => (
                <tr key={rp.id}>
                  <td className="px-4 py-3 font-medium">{rp.title}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{rp.sourceListingId}</td>
                  <td className="px-4 py-3 tabular-nums">{formatCurrency(rp.resellerPriceVnd, currency)}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleResellerProduct(rp.id, { publishToWebsite: !rp.publishToWebsite })}
                      className={`font-semibold ${rp.publishToWebsite ? 'text-[#0066FF]' : 'text-slate-400'}`}
                    >
                      {rp.publishToWebsite ? 'Đang bật' : 'Tắt'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleResellerProduct(rp.id, { publishToGuestPortal: !rp.publishToGuestPortal })}
                      className={`font-semibold ${rp.publishToGuestPortal ? 'text-[#0066FF]' : 'text-slate-400'}`}
                    >
                      {rp.publishToGuestPortal ? 'Đang bật' : 'Tắt'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        const res = toggleResellerProduct(rp.id, { enabled: !rp.enabled });
                        if (!res.ok) pushToast('error', res.message);
                      }}
                      className={`font-semibold ${rp.enabled && activeRelIds.has(rp.relationshipId) ? 'text-emerald-600' : 'text-rose-500'}`}
                    >
                      {rp.enabled ? 'ACTIVE' : 'DISABLED'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'PERFORMANCE' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Handshake className="w-4 h-4 text-[#0066FF]" /> Đối tác đang hợp tác</div>
            <div className="text-2xl font-bold tabular-nums">{activeSupplierIds.size}</div>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Store className="w-4 h-4 text-[#0066FF]" /> Đơn phát sinh qua mạng lưới NCC</div>
            <div className="text-2xl font-bold tabular-nums">{perfOrders.length}</div>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><TrendingUp className="w-4 h-4 text-emerald-600" /> Tổng GMV thực tế (Demo)</div>
            <div className="text-2xl font-bold tabular-nums">{formatCurrency(perfGmv, currency)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
