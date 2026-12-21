import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, Download, ExternalLink, Pencil, Plus, Search, X } from 'lucide-react';
import { HERO_ASSETS } from '../../config/brand';
import { useI18n } from '../../hooks/useI18n';
import { auditDemoDataQuality } from '../../services/dataQualityService';
import { resolveProductRoute, slugifyItem } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { ProductMaster } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';

export function ServiceCatalogPage({ defaultSection }: { defaultSection?: string }) {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { toggleProductSoldOut, upsertProduct, bulkUpdateProductPrices } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [bulkPercent, setBulkPercent] = useState(5);
  const [showCreate, setShowCreate] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState(45000);
  const [draftType, setDraftType] = useState<ProductMaster['productType']>('DRINK');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState<number>(0);

  const filtered = useMemo(() => {
    if (!v13) return [];
    const q = query.trim().toLowerCase();
    return v13.products.filter((p) => {
      if (selectedUnitId !== 'ALL' && p.serviceUnitId !== selectedUnitId) return false;
      if (defaultSection === 'OPTIONS') return p.optionGroupIds.length > 0;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [v13, selectedUnitId, query, defaultSection]);

  const quality = useMemo(() => (v13 ? auditDemoDataQuality(v13, db?.marketplace?.listings ?? []) : null), [v13, db?.marketplace?.listings]);

  if (!v13) return null;

  const exportCsv = () => {
    const header = ['SKU', 'Tên sản phẩm', 'Loại', 'Bộ phận', 'Giá bán (VND)', 'Tồn kho', 'Hết hàng'].join(',');
    const rows = filtered.map((p) =>
      [p.sku, `"${p.name.replace(/"/g, '""')}"`, p.productType, p.serviceUnitId, p.retailPriceVnd, p.stockQty ?? '', p.soldOut].join(','),
    );
    const blob = new Blob([`${header}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ntrip-pro-catalog.csv';
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Đã xuất danh mục sản phẩm CSV.');
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    const targetUnit = selectedUnitId !== 'ALL' ? v13.serviceUnits.find((u) => u.id === selectedUnitId) : v13.serviceUnits[0];
    if (!targetUnit) return;
    const id = `prod-new-${Date.now()}`;
    const product: ProductMaster = {
      id,
      sku: `SKU-${String(Date.now()).slice(-5)}`,
      venueId: targetUnit.venueId,
      serviceUnitId: targetUnit.id,
      menuSection: 'Mới thêm',
      category: targetUnit.category,
      slug: slugifyItem(draftName.trim()),
      name: draftName.trim(),
      localizedName: { vi: draftName.trim(), en: draftName.trim(), zh: draftName.trim(), ja: draftName.trim() },
      description: draftName.trim(),
      productType: draftType,
      unit: draftType === 'DRINK' ? 'ly' : draftType === 'FOOD' ? 'phần' : 'suất',
      imageUrl: HERO_ASSETS.rideDaLat,
      costPriceVnd: Math.round(draftPrice * 0.42),
      retailPriceVnd: draftPrice,
      taxPercent: 8,
      trackInventory: draftType === 'RETAIL',
      stockQty: draftType === 'RETAIL' ? 20 : undefined,
      prepMinutes: 10,
      minOrder: 1,
      maxOrder: 20,
      kitchenStation: draftType === 'DRINK' ? 'COFFEE_BAR' : draftType === 'FOOD' ? 'HOT_KITCHEN' : undefined,
      bookingMethods: ['BM07_QUANTITY_BASED'],
      optionGroupIds: draftType === 'DRINK' ? ['og-coffee-temp', 'og-coffee-sweet', 'og-coffee-size'] : [],
      availableChannels: ['STOREFRONT', 'MARKETPLACE', 'GUEST_PORTAL', 'TABLE_QR'],
      soldOut: false,
      active: true,
      savedFavoriteCount: 0,
    };
    const res = upsertProduct(product);
    pushToast('success', res.message);
    setDraftName('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {defaultSection === 'OPTIONS' ? 'Nhóm tùy chọn & Add-on' : 'Danh mục Sản phẩm, Menu & Dịch vụ'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản lý tập trung {v13.products.length} sản phẩm/dịch vụ và {v13.optionGroups.length} nhóm tùy chọn trên toàn bộ tổ hợp.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="h-10 px-4 rounded-lg bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Thêm sản phẩm
          </button>
        </div>
      </div>

      {/* Content Readiness Bar */}
      {quality && (
        <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
          quality.emptyCatalogCount > 0 || quality.missingPriceCount > 0
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="inline-flex items-center gap-2 font-semibold">
            {quality.emptyCatalogCount > 0 || quality.missingPriceCount > 0 ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              Sẵn sàng nội dung: {quality.activeServiceUnitCount} bộ phận hoạt động · {quality.activeProductCount} mục
            </span>
          </div>
          <div className="flex flex-wrap gap-3 tabular-nums">
            <span>Menu trống: <b>{quality.emptyCatalogCount}</b></span>
            <span>Thiếu ảnh: <b>{quality.missingPhotoCount}</b></span>
            <span>Thiếu giá: <b>{quality.missingPriceCount}</b></span>
            <span>Thiếu nhân sự: <b>{quality.unassignedStaffUnitCount}</b></span>
            <span>Thiếu lịch workshop: <b>{quality.missingWorkshopAvailabilityCount}</b></span>
          </div>
        </div>
      )}

      {/* Filters & Bulk Price */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên hoặc SKU..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <select
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
          >
            <option value="ALL">Tất cả bộ phận ({v13.serviceUnits.length})</option>
            {v13.serviceUnits.map((u) => (
              <option key={u.id} value={u.id}>{u.code} — {u.name}</option>
            ))}
          </select>
        </div>

        {selectedUnitId !== 'ALL' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Điều chỉnh giá:</span>
            <input
              type="number"
              value={bulkPercent}
              onChange={(e) => setBulkPercent(Number(e.target.value))}
              className="w-16 h-9 px-2 rounded-lg border border-slate-200 text-center tabular-nums font-semibold"
            />
            <span>%</span>
            <button
              type="button"
              onClick={() => {
                const res = bulkUpdateProductPrices(selectedUnitId, bulkPercent);
                pushToast('success', res.message);
              }}
              className="h-9 px-3 rounded-lg bg-[#10233F] text-white font-semibold"
            >
              Áp dụng
            </button>
          </div>
        )}
      </div>

      {/* Product Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-left">
              <th className="p-3 font-semibold">SKU</th>
              <th className="p-3 font-semibold">Tên sản phẩm / Dịch vụ</th>
              <th className="p-3 font-semibold">Loại</th>
              <th className="p-3 font-semibold">Tùy chọn</th>
              <th className="p-3 font-semibold text-right">Giá vốn</th>
              <th className="p-3 font-semibold text-right">Giá bán</th>
              <th className="p-3 font-semibold text-center">Trạng thái bán</th>
              <th className="p-3 font-semibold text-right">Khách hàng</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => {
              const parentVenue = v13.venues.find((v) => v.id === p.venueId);
              const parentUnit = v13.serviceUnits.find((u) => u.id === p.serviceUnitId);
              const previewUrl =
                parentVenue && parentUnit
                  ? resolveProductRoute({
                      locale,
                      venueSlug: parentVenue.slug,
                      serviceUnitSlug: parentUnit.slug,
                      product: p,
                    })
                  : null;
              const isEditing = editingPriceId === p.id;
              return (
                <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0 hover:bg-slate-50/70">
                  <td className="p-3 font-mono text-slate-500">{p.sku}</td>
                  <td className="p-3 font-semibold">
                    <div>{p.name}</div>
                    <div className="text-[11px] font-normal text-slate-500">{p.menuSection}</div>
                  </td>
                  <td className="p-3">{p.productType}</td>
                  <td className="p-3 tabular-nums">{p.optionGroupIds.length} nhóm</td>
                  <td className="p-3 text-right tabular-nums text-slate-500">{formatCurrency(p.costPriceVnd, currency)}</td>
                  <td className="p-3 text-right tabular-nums font-bold">
                    {isEditing ? (
                      <div className="inline-flex items-center gap-1 justify-end">
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={editingPriceVal}
                          onChange={(e) => setEditingPriceVal(Number(e.target.value))}
                          className="w-24 h-7 px-2 rounded border border-slate-300 text-right tabular-nums text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingPriceVal > 0) {
                              upsertProduct({ ...p, retailPriceVnd: editingPriceVal });
                              pushToast('success', `Đã cập nhật giá ${p.name}`);
                            }
                            setEditingPriceId(null);
                          }}
                          className="p-1 rounded bg-emerald-600 text-white"
                          title="Lưu giá"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPriceId(null)}
                          className="p-1 rounded border border-slate-200 text-slate-500"
                          title="Hủy"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceId(p.id);
                          setEditingPriceVal(p.retailPriceVnd);
                        }}
                        className="inline-flex items-center gap-1 hover:text-[#0066FF]"
                        title="Nhấn để sửa giá"
                      >
                        {formatCurrency(p.retailPriceVnd, currency)}
                        <Pencil className="w-3 h-3 opacity-50" />
                      </button>
                    )}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const res = toggleProductSoldOut(p.id, !p.soldOut);
                        pushToast('info', res.message);
                      }}
                      className={`px-3 py-1 rounded-lg font-semibold ${
                        p.soldOut ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {p.soldOut ? 'Tạm hết' : 'Đang bán'}
                    </button>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {previewUrl ? (
                      <Link
                        to={previewUrl}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-[#0066FF] hover:bg-blue-50"
                      >
                        Xem trang khách hàng <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create Product Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Thêm sản phẩm / dịch vụ mới</h3>
              <button type="button" onClick={() => setShowCreate(false)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tên hiển thị</label>
              <input required value={draftName} onChange={(e) => setDraftName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" placeholder="Ví dụ: Cold Brew Mật Ong Rừng" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Loại</label>
                <select value={draftType} onChange={(e) => setDraftType(e.target.value as ProductMaster['productType'])} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm">
                  <option value="DRINK">Đồ uống</option>
                  <option value="FOOD">Món ăn</option>
                  <option value="SPA_SERVICE">Spa</option>
                  <option value="WORKSHOP">Workshop</option>
                  <option value="RETAIL">Bán lẻ</option>
                  <option value="SPORTS_PASS">Thể thao</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Giá bán (VND)</label>
                <input type="number" min={1000} step={1000} value={draftPrice} onChange={(e) => setDraftPrice(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm tabular-nums" />
              </div>
            </div>
            <button type="submit" className="w-full h-10 rounded-lg bg-[#0066FF] text-white text-sm font-semibold">
              Lưu sản phẩm
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
