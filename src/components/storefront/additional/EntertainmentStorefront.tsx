import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Gamepad2, Plus, Users } from 'lucide-react';
import { SafeImage } from '../../common/SafeImage';
import type { StorefrontThemePreset } from '../../../config/storefrontThemes';
import { useI18n } from '../../../hooks/useI18n';
import { resolveProductRoute } from '../../../services/marketplaceRouteService';
import { useAppStore } from '../../../stores/useAppStore';
import { useMarketplaceStore } from '../../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnit, Venue } from '../../../types/v13';
import { formatCurrency } from '../../../utils/currency';
import { todayIso } from '../../../utils/date';

export function EntertainmentStorefront({
  venue,
  unit,
  products,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const { addProductToCart } = useMarketplaceStore();
  const [date, setDate] = useState(todayIso());
  const [players, setPlayers] = useState(2);

  const handleBook = (prod: ProductMaster) => {
    const res = addProductToCart({
      productId: prod.id,
      quantity: players,
      selectedValueIdsByGroup: {},
      startDate: date,
      endDate: date,
      notes: `Vé/Lượt giải trí (${players} khách) ngày ${date}`,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      <div className={`p-5 border flex flex-wrap items-center justify-between gap-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
        <div>
          <h2 className={`text-2xl font-bold inline-flex items-center gap-2 ${theme.fontHeadingClass}`}>
            <Gamepad2 className="w-5 h-5" style={{ color: venue.primaryColor }} /> Vé vui chơi & Combo Giải trí
          </h2>
          <p className={`text-xs mt-1 ${theme.mutedClass}`}>Đặt trước lượt chơi, bàn bida, bowling hoặc combo gia đình theo ngày.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <Calendar className="w-4 h-4" />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`h-9 px-2.5 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <Users className="w-4 h-4" />
            <input type="number" min={1} max={30} value={players} onChange={(e) => setPlayers(Math.max(1, Number(e.target.value)))} className={`w-16 h-9 px-2 border text-center tabular-nums bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`} />
            khách
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {products.map((prod) => {
          const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
          return (
            <article key={prod.id} className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
              <Link to={detailHref} className="aspect-[16/10] overflow-hidden bg-slate-900 block">
                <SafeImage src={prod.imageUrl} alt={prod.name} category="KARAOKE" seedKey={prod.id} className="w-full h-full object-cover" />
              </Link>
              <div className="p-4 flex-1 flex flex-col">
                <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                <Link to={detailHref} className="font-bold text-base mt-0.5 hover:underline">{prod.localizedName[locale] ?? prod.name}</Link>
                <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className="font-bold text-base tabular-nums">{formatCurrency(prod.retailPriceVnd, currency)}</span>
                  <button
                    type="button"
                    onClick={() => handleBook(prod)}
                    className={`inline-flex items-center gap-1 px-3.5 py-2 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
                    style={{ backgroundColor: venue.primaryColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Đặt ({players})
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
