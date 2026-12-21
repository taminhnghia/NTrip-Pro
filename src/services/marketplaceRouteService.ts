import type { SupportedLocale } from '../config/app';
import type { DemoDatabase } from '../types/domain';
import type { MarketplaceCategory, MarketplaceListing } from '../types/marketplace';
import type { ProductMaster, ServiceUnit, ServiceUnitType, Venue } from '../types/v13';

export type IndustryRouteKey =
  | 'stays'
  | 'coffee'
  | 'restaurants'
  | 'spa'
  | 'salons'
  | 'nail'
  | 'workshops'
  | 'craft-villages'
  | 'farms'
  | 'sports'
  | 'karaoke'
  | 'entertainment'
  | 'shops'
  | 'tours'
  | 'vehicles'
  | 'transfers'
  | 'tickets'
  | 'experiences'
  | 'packages'
  | 'deals';

export function categoryToIndustryKey(category: MarketplaceCategory): IndustryRouteKey {
  switch (category) {
    case 'STAY': return 'stays';
    case 'COFFEE': return 'coffee';
    case 'RESTAURANT': return 'restaurants';
    case 'SPA': return 'spa';
    case 'EXPERIENCE': return 'workshops';
    case 'TOUR': return 'tours';
    case 'MOTORBIKE':
    case 'CAR': return 'vehicles';
    case 'TRANSFER': return 'transfers';
    case 'TICKET': return 'tickets';
    case 'SHOPPING': return 'shops';
    case 'PACKAGE': return 'packages';
    default: return 'stays';
  }
}

export function unitTypeToIndustryKey(unitType: ServiceUnitType): IndustryRouteKey {
  switch (unitType) {
    case 'COFFEE': return 'coffee';
    case 'RESTAURANT': return 'restaurants';
    case 'SPA': return 'spa';
    case 'YOGA': return 'spa';
    case 'SALON': return 'salons';
    case 'WORKSHOP': return 'workshops';
    case 'FARM': return 'farms';
    case 'CAMPING': return 'farms';
    case 'SPORTS': return 'sports';
    case 'ENTERTAINMENT': return 'entertainment';
    case 'RETAIL': return 'shops';
    case 'STAY': return 'stays';
    case 'TOUR': return 'tours';
    case 'MOTORBIKE':
    case 'CAR': return 'vehicles';
    case 'EVENT_SPACE':
    case 'PHOTOGRAPHY': return 'workshops';
    default: return 'stays';
  }
}

export function resolveIndustryRoute(locale: SupportedLocale, key: IndustryRouteKey, query?: Record<string, string | undefined>): string {
  const base = `/${locale}/${key}`;
  if (!query) return base;
  const params = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v) params.set(k, v);
  });
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function resolveVenueRoute(locale: SupportedLocale, venueSlug: string, industryHint?: ServiceUnitType): string {
  if (industryHint === 'COFFEE') return `/${locale}/coffee/${venueSlug}`;
  if (industryHint === 'RESTAURANT') return `/${locale}/restaurants/${venueSlug}`;
  if (industryHint === 'SPA') return `/${locale}/spa/${venueSlug}`;
  if (industryHint === 'WORKSHOP') return `/${locale}/workshops/${venueSlug}`;
  if (industryHint === 'SPORTS') return `/${locale}/sports/${venueSlug}`;
  return `/${locale}/p/${venueSlug}`;
}

export function resolveServiceUnitRoute(locale: SupportedLocale, venueSlug: string, serviceUnitSlug: string, subView?: 'menu' | 'book'): string {
  const base = `/${locale}/p/${venueSlug}/s/${serviceUnitSlug}`;
  return subView ? `${base}/${subView}` : base;
}

export function slugifyItem(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

export function resolveProductRoute(params: {
  locale: SupportedLocale;
  venueSlug: string;
  serviceUnitSlug: string;
  product: Pick<ProductMaster, 'id' | 'slug' | 'productType' | 'name'>;
}): string {
  const slug = params.product.slug || params.product.id;
  const segment = params.product.productType === 'SPA_SERVICE' ? 'services' : 'products';
  return `/${params.locale}/p/${params.venueSlug}/s/${params.serviceUnitSlug}/${segment}/${encodeURIComponent(slug)}`;
}

export function resolveBookingRoute(params: {
  locale: SupportedLocale;
  venue: Venue;
  unit?: ServiceUnit;
}): string {
  if (params.unit) {
    return resolveServiceUnitRoute(params.locale, params.venue.slug, params.unit.slug, 'book');
  }
  return `/${params.locale}/p/${params.venue.slug}`;
}

/**
 * Resolves the authoritative destination URL for any MarketplaceListing.
 * Strictly maps only when an explicit Venue / ServiceUnit link exists.
 * Never routes a listing to an unrelated demonstration venue.
 */
export function resolveListingRoute(
  locale: SupportedLocale,
  listing: MarketplaceListing,
  db?: DemoDatabase | null,
): string {
  const v13 = db?.marketplace?.v13;
  if (v13 && (listing.venueId || listing.partnerId)) {
    const venue = listing.venueId
      ? v13.venues.find((v) => v.id === listing.venueId)
      : v13.venues.find((v) => v.partnerId === listing.partnerId);

    if (venue) {
      const units = v13.serviceUnits.filter((u) => u.venueId === venue.id && u.active);
      const matchedUnit = listing.serviceUnitId
        ? units.find((u) => u.id === listing.serviceUnitId)
        : units.find((u) => u.category === listing.category);

      if (matchedUnit) {
        if (units.length === 1) {
          return resolveVenueRoute(locale, venue.slug, matchedUnit.unitType);
        }
        return resolveServiceUnitRoute(locale, venue.slug, matchedUnit.slug);
      }

      if (['COFFEE', 'RESTAURANT', 'SPA', 'EXPERIENCE'].includes(listing.category)) {
        const hint: ServiceUnitType =
          listing.category === 'COFFEE' ? 'COFFEE'
          : listing.category === 'RESTAURANT' ? 'RESTAURANT'
          : listing.category === 'SPA' ? 'SPA'
          : 'WORKSHOP';
        return resolveVenueRoute(locale, venue.slug, hint);
      }
    }
  }

  // Legacy listings without explicit venue mapping stay safely on their own listing detail route
  return `/${locale}/listing/${listing.id}`;
}

export function resolveBackNavigation(params: {
  locale: SupportedLocale;
  category?: MarketplaceCategory;
  unitType?: ServiceUnitType;
}): { to: string; key: IndustryRouteKey; label: Record<SupportedLocale, string> } {
  const key: IndustryRouteKey = params.unitType
    ? unitTypeToIndustryKey(params.unitType)
    : params.category
      ? categoryToIndustryKey(params.category)
      : 'stays';

  const LABELS: Record<IndustryRouteKey, Record<SupportedLocale, string>> = {
    stays: { vi: 'Lưu trú', en: 'Stays', zh: '住宿', ja: '宿泊' },
    coffee: { vi: 'Cà phê', en: 'Coffee', zh: '咖啡', ja: 'カフェ' },
    restaurants: { vi: 'Nhà hàng', en: 'Restaurants', zh: '餐厅', ja: 'レストラン' },
    spa: { vi: 'Spa & Wellness', en: 'Spa & Wellness', zh: '水疗康养', ja: 'スパ・癒し' },
    salons: { vi: 'Salon & Làm đẹp', en: 'Salons & Beauty', zh: '美发美容', ja: 'サロン・美容' },
    nail: { vi: 'Nail Studio', en: 'Nail Studio', zh: '美甲', ja: 'ネイル' },
    workshops: { vi: 'Workshop', en: 'Workshops', zh: '工作坊', ja: 'ワークショップ' },
    'craft-villages': { vi: 'Làng nghề', en: 'Craft Villages', zh: '手工艺村', ja: '伝統工芸' },
    farms: { vi: 'Nông trại', en: 'Farms', zh: '农场', ja: 'ファーム' },
    sports: { vi: 'Thể thao', en: 'Sports', zh: '体育场地', ja: 'スポーツ' },
    karaoke: { vi: 'Karaoke', en: 'Karaoke', zh: 'KTV', ja: 'カラオケ' },
    entertainment: { vi: 'Giải trí', en: 'Entertainment', zh: '娱乐', ja: 'エンタメ' },
    shops: { vi: 'Cửa hàng', en: 'Shops', zh: '商店', ja: 'ショップ' },
    tours: { vi: 'Tour', en: 'Tours', zh: '旅游', ja: 'ツアー' },
    vehicles: { vi: 'Thuê xe', en: 'Vehicles', zh: '租车', ja: 'レンタカー' },
    transfers: { vi: 'Đưa đón', en: 'Transfers', zh: '接送', ja: '送迎' },
    tickets: { vi: 'Vé tham quan', en: 'Tickets', zh: '门票', ja: 'チケット' },
    experiences: { vi: 'Trải nghiệm', en: 'Experiences', zh: '体验', ja: '体験' },
    packages: { vi: 'Combo', en: 'Packages', zh: '套餐', ja: 'パッケージ' },
    deals: { vi: 'Ưu đãi', en: 'Deals', zh: '优惠', ja: 'お得' },
  };

  return {
    to: resolveIndustryRoute(params.locale, key),
    key,
    label: LABELS[key],
  };
}
