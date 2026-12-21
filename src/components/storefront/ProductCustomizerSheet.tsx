import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, ExternalLink, Heart, X } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import { calculateConfiguredProductPrice } from '../../services/productPricingService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { KitchenTicket, OptionGroup, ProductMaster, ServiceUnit, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { todayIso } from '../../utils/date';

interface ProductCustomizerSheetProps {
  venue: Venue;
  unit: ServiceUnit;
  product: ProductMaster;
  optionGroups: OptionGroup[];
  tableId?: string;
  defaultOrderMode?: KitchenTicket['orderMode'];
  onClose: () => void;
}

export function ProductCustomizerSheet({
  venue,
  unit,
  product,
  optionGroups,
  tableId,
  defaultOrderMode = 'TAKEAWAY',
  onClose,
}: ProductCustomizerSheetProps) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart, saveCustomerPreference } = useMarketplaceStore();

  const relevantGroups = optionGroups
    .filter((g) => product.optionGroupIds.includes(g.id))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const [selected, setSelected] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    relevantGroups.forEach((g) => {
      const def = g.values.find((v) => v.isDefault && v.available);
      init[g.id] = def ? [def.id] : [];
    });
    return init;
  });
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [orderMode, setOrderMode] = useState<KitchenTicket['orderMode']>(tableId ? 'DINE_IN' : defaultOrderMode);
  const [pickupDate, setPickupDate] = useState(todayIso());
  const [pickupTime, setPickupTime] = useState('');

  const priced = calculateConfiguredProductPrice({
    product,
    optionGroups,
    selectedValueIdsByGroup: selected,
    quantity: qty,
  });

  const toggleValue = (groupId: string, valueId: string, multi: boolean, maxSelect: number) => {
    setSelected((prev) => {
      const curr = prev[groupId] ?? [];
      if (!multi) return { ...prev, [groupId]: [valueId] };
      if (curr.includes(valueId)) return { ...prev, [groupId]: curr.filter((x) => x !== valueId) };
      if (curr.length >= maxSelect) return prev;
      return { ...prev, [groupId]: [...curr, valueId] };
    });
  };

  const handleAdd = () => {
    const requestedServingAt =
      orderMode === 'SCHEDULED_PICKUP' && pickupTime
        ? new Date(`${pickupDate}T${pickupTime}:00`).toISOString()
        : undefined;
    const res = addProductToCart({
      productId: product.id,
      quantity: qty,
      selectedValueIdsByGroup: selected,
      startDate: pickupDate,
      endDate: pickupDate,
      tableId,
      orderMode,
      requestedServingAt,
      notes,
      createKdsTicket: product.productType === 'DRINK' || product.productType === 'FOOD',
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
    if (res.ok) onClose();
  };

  const handleSaveFavorite = () => {
    if (!priced.ok) return;
    const res = saveCustomerPreference({
      customerId: 'cust-1',
      category: product.category === 'RESTAURANT' ? 'RESTAURANT' : 'COFFEE',
      label: `${product.name} (${venue.name})`,
      productId: product.id,
      selectedOptions: priced.snapshots,
      notes,
    });
    pushToast('success', res.message);
  };

  const detailHref = resolveProductRoute({
    locale,
    venueSlug: venue.slug,
    serviceUnitSlug: unit.slug,
    product,
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        <div className="relative h-40 bg-slate-900 shrink-0 overflow-hidden">
          <SafeImage
            src={product.imageUrl}
            alt={product.name}
            category={mapProductTypeToMediaCategory(product.productType, product.name)}
            seedKey={product.id}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow"
          >
            <X className="w-4 h-4" />
          </button>
          <Link
            to={detailHref}
            onClick={onClose}
            className="absolute bottom-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-medium hover:bg-black/80"
          >
            Xem trang chi tiết <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-5">
          <div>
            <div className="text-xs text-slate-500">{product.menuSection} · {unit.name}</div>
            <h3 className="text-xl font-bold mt-0.5">{product.localizedName[locale] ?? product.name}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{product.description}</p>
          </div>

          {/* Fulfillment Mode */}
          {(product.productType === 'DRINK' || product.productType === 'FOOD') && (
            <div>
              <div className="text-xs font-semibold mb-2">Hình thức nhận món</div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(['DINE_IN', 'TAKEAWAY', 'SCHEDULED_PICKUP'] as KitchenTicket['orderMode'][]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setOrderMode(mode)}
                    className={`py-2 px-2 rounded-lg border font-semibold transition-colors ${
                      orderMode === mode ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {mode === 'DINE_IN' ? 'Tại chỗ' : mode === 'TAKEAWAY' ? 'Mang đi' : 'Hẹn giờ lấy'}
                  </button>
                ))}
              </div>
              {orderMode === 'SCHEDULED_PICKUP' && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input type="date" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs" />
                  <input type="time" value={pickupTime} onChange={(e) => setPickupTime(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs" />
                </div>
              )}
            </div>
          )}

          {relevantGroups.map((grp) => {
            const chosen = selected[grp.id] ?? [];
            return (
              <div key={grp.id}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold">
                    {grp.localizedName[locale] ?? grp.name} {grp.required && <span className="text-rose-600">*</span>}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {grp.multiSelect ? `Tối đa ${grp.maxSelect}` : 'Chọn 1'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {grp.values.map((val) => {
                    const active = chosen.includes(val.id);
                    return (
                      <button
                        key={val.id}
                        type="button"
                        disabled={!val.available}
                        onClick={() => toggleValue(grp.id, val.id, grp.multiSelect, grp.maxSelect)}
                        className={`p-2.5 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors disabled:opacity-40 ${
                          active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 truncate font-medium">
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          {val.localizedLabel[locale] ?? val.label}
                        </span>
                        {val.priceDeltaVnd > 0 && (
                          <span className="tabular-nums opacity-80 shrink-0">+{formatCurrency(val.priceDeltaVnd, currency)}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <label className="block text-xs font-semibold mb-1">Ghi chú pha chế / chế biến</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ít ngọt, tách đá riêng..."
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Số lượng</span>
            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3.5 py-1.5 font-bold hover:bg-slate-100 dark:hover:bg-slate-800">-</button>
              <span className="px-4 py-1.5 text-sm font-bold tabular-nums">{qty}</span>
              <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3.5 py-1.5 font-bold hover:bg-slate-100 dark:hover:bg-slate-800">+</button>
            </div>
          </div>

          {!priced.ok && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{priced.message}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveFavorite}
              aria-label="Save favorite"
              className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:text-rose-600"
            >
              <Heart className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[11px] text-slate-500">Tổng cộng</div>
              <div className="text-lg font-bold tabular-nums">
                {formatCurrency(priced.ok ? priced.lineTotalVnd : product.retailPriceVnd * qty, currency)}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={!priced.ok || product.soldOut}
            onClick={handleAdd}
            className="h-11 px-5 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
            style={{ backgroundColor: venue.primaryColor }}
          >
            Thêm vào giỏ
          </button>
        </div>
      </div>
    </div>
  );
}
