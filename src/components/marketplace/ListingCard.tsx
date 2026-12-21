import { Link } from 'react-router-dom';
import { Heart, MapPin, Star } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory, type MediaCategory } from '../../config/mediaRegistry';
import { useI18n } from '../../hooks/useI18n';
import { resolveListingRoute } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { MarketplaceListing } from '../../types/marketplace';
import { formatCurrency } from '../../utils/currency';

const UNIT_LABELS: Record<MarketplaceListing['priceUnit'], string> = {
  NIGHT: '/ đêm',
  PERSON: '/ khách',
  DAY: '/ ngày',
  TRIP: '/ chuyến',
  TICKET: '/ vé',
  SESSION: '/ buổi',
  PACKAGE: '/ gói',
};

function listingMediaCategory(cat: MarketplaceListing['category'], title: string): MediaCategory {
  if (cat === 'COFFEE') return 'COFFEE';
  if (cat === 'RESTAURANT') return 'RESTAURANT';
  if (cat === 'SPA') return 'SPA';
  if (cat === 'STAY') return 'STAY';
  if (cat === 'TOUR') return 'TOUR';
  if (cat === 'MOTORBIKE' || cat === 'CAR' || cat === 'TRANSFER') return 'VEHICLE';
  if (cat === 'SHOPPING') return 'RETAIL';
  if (cat === 'EXPERIENCE') return mapProductTypeToMediaCategory('WORKSHOP', title);
  return 'WORKSHOP';
}

export function ListingCard({ listing, basePath }: { listing: MarketplaceListing; basePath?: string }) {
  const { locale, t } = useI18n();
  const { currency, db } = useAppStore();
  const { activeCustomerId, toggleWishlist } = useMarketplaceStore();

  const customer = db?.marketplace?.customers.find((c) => c.id === activeCustomerId);
  const wished = customer?.wishlistIds.includes(listing.id) ?? false;
  const href = basePath ? `${basePath}/${listing.id}` : resolveListingRoute(locale, listing, db);

  return (
    <article className="group flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
        <Link to={href} className="block w-full h-full">
          <SafeImage
            src={listing.imageUrl}
            alt={listing.title}
            category={listingMediaCategory(listing.category, listing.title)}
            seedKey={listing.id}
            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
          />
        </Link>
        <button
          type="button"
          onClick={() => toggleWishlist(listing.id)}
          aria-label="Wishlist"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 flex items-center justify-center text-slate-700 hover:text-[#FF681F] transition-colors"
        >
          <Heart className={`w-4 h-4 ${wished ? 'fill-[#FF681F] text-[#FF681F]' : ''}`} />
        </button>
        {listing.isSponsored && (
          <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[11px] font-medium">
            {t('mkt_sponsored')}
          </span>
        )}
      </div>

      <div className="flex-1 p-4 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            {listing.city}
          </span>
          {listing.rating !== null ? (
            <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {listing.rating.toFixed(1)}
              <span className="text-slate-400 font-normal">({listing.reviewCount})</span>
            </span>
          ) : (
            <span className="text-slate-500 font-medium shrink-0">{t('mkt_new_partner')}</span>
          )}
        </div>

        <Link to={href} className="mt-2 font-semibold text-sm leading-snug text-[#172B4D] dark:text-white group-hover:text-[#0066FF] line-clamp-2 transition-colors">
          {listing.title}
        </Link>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
          {listing.highlights.slice(0, 2).join(' · ')}
        </p>

        <div className="mt-auto pt-4 flex items-end justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            {listing.originalPriceVnd && listing.originalPriceVnd > listing.priceVnd && (
              <div className="text-[11px] text-slate-400 line-through tabular-nums">
                {formatCurrency(listing.originalPriceVnd, currency)}
              </div>
            )}
            <div className="text-base font-bold text-[#10233F] dark:text-white tabular-nums">
              {formatCurrency(listing.priceVnd, currency)}
              <span className="text-xs font-normal text-slate-500 ml-1">{UNIT_LABELS[listing.priceUnit]}</span>
            </div>
          </div>
          <Link
            to={href}
            className="text-xs font-semibold text-[#0066FF] hover:underline whitespace-nowrap shrink-0"
          >
            {t('view_details')}
          </Link>
        </div>
      </div>
    </article>
  );
}
