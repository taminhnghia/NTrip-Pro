import type { MarketplaceV13Database, ProductMaster, ServiceUnit, Venue } from '../types/v13';

export interface CrossSellItem {
  id: string;
  label: string;
  section:
    | 'SAME_VENUE'
    | 'FREQUENTLY_BOUGHT'
    | 'COMPLETE_TRIP'
    | 'COMBO_DEAL'
    | 'PARTNER_LINKED';
  venue: Venue;
  unit: ServiceUnit;
  product?: ProductMaster;
  partnerId: string;
  priceVnd: number;
  reason: string;
}

/**
 * Generates valid, published cross-selling recommendations referencing real
 * venues, service units, and products while preserving original supplier partnerId.
 */
export function buildCrossSellRecommendations(params: {
  v13: MarketplaceV13Database;
  venue: Venue;
  currentUnit?: ServiceUnit;
  currentProduct?: ProductMaster;
}): {
  sameVenueOtherServices: CrossSellItem[];
  frequentlyBoughtTogether: CrossSellItem[];
  completeYourTrip: CrossSellItem[];
  partnerLinkedOffers: CrossSellItem[];
} {
  const { v13, venue, currentUnit, currentProduct } = params;

  const sameVenueUnits = v13.serviceUnits.filter(
    (u) => u.venueId === venue.id && u.active && u.id !== currentUnit?.id,
  );
  const sameVenueOtherServices: CrossSellItem[] = sameVenueUnits.slice(0, 4).map((u) => {
    const firstProd = v13.products.find((p) => p.serviceUnitId === u.id && p.active);
    return {
      id: `cs-sv-${u.id}`,
      label: u.name,
      section: 'SAME_VENUE',
      venue,
      unit: u,
      product: firstProd,
      partnerId: u.partnerId,
      priceVnd: firstProd?.promoPriceVnd ?? firstProd?.retailPriceVnd ?? 0,
      reason: 'Cùng khuôn viên, tiện kết hợp lịch trình',
    };
  });

  const freqCandidates = v13.products.filter(
    (p) =>
      p.active &&
      !p.soldOut &&
      p.venueId === venue.id &&
      p.id !== currentProduct?.id &&
      (currentProduct
        ? p.menuSection.toLowerCase().includes('combo') ||
          p.menuSection.toLowerCase().includes('bánh') ||
          p.productType === 'WORKSHOP' ||
          p.productType === 'RETAIL' ||
          p.serviceUnitId !== currentProduct.serviceUnitId
        : p.isFeatured),
  );
  const frequentlyBoughtTogether: CrossSellItem[] = freqCandidates.slice(0, 4).map((p): CrossSellItem | null => {
    const u = v13.serviceUnits.find((un) => un.id === p.serviceUnitId);
    if (!u) return null;
    return {
      id: `cs-fb-${p.id}`,
      label: p.name,
      section: 'FREQUENTLY_BOUGHT',
      venue,
      unit: u,
      product: p,
      partnerId: u.partnerId ?? venue.partnerId,
      priceVnd: p.promoPriceVnd ?? p.retailPriceVnd,
      reason: 'Thường được khách chọn kèm',
    };
  }).filter((item): item is CrossSellItem => item !== null);

  const complementaryTypes =
    currentUnit?.unitType === 'COFFEE'
      ? ['WORKSHOP', 'RETAIL', 'RESTAURANT']
      : currentUnit?.unitType === 'SPA'
        ? ['COFFEE', 'RESTAURANT', 'STAY']
        : currentUnit?.unitType === 'RESTAURANT'
          ? ['ENTERTAINMENT', 'COFFEE', 'TOUR']
          : ['COFFEE', 'SPA', 'WORKSHOP'];

  const otherSameCityVenues = v13.venues.filter(
    (v) => v.published && v.id !== venue.id && v.city === venue.city,
  );
  const completeYourTrip: CrossSellItem[] = [];
  const partnerLinkedOffers: CrossSellItem[] = [];

  for (const ov of otherSameCityVenues) {
    const matchingUnits = v13.serviceUnits.filter(
      (u) => u.venueId === ov.id && u.active && complementaryTypes.includes(u.unitType),
    );
    for (const mu of matchingUnits) {
      const fp = v13.products.find((p) => p.serviceUnitId === mu.id && p.active);
      if (!fp) continue;
      const entry: CrossSellItem = {
        id: `cs-trip-${mu.id}`,
        label: `${ov.name} · ${fp.name}`,
        section: 'COMPLETE_TRIP',
        venue: ov,
        unit: mu,
        product: fp,
        partnerId: mu.partnerId,
        priceVnd: fp.promoPriceVnd ?? fp.retailPriceVnd,
        reason: `Cùng khu vực ${venue.city}`,
      };
      if (completeYourTrip.length < 4) completeYourTrip.push(entry);
      else if (partnerLinkedOffers.length < 4 && mu.partnerId !== venue.partnerId) {
        partnerLinkedOffers.push({ ...entry, id: `cs-ptr-${mu.id}`, section: 'PARTNER_LINKED', reason: 'Đối tác liên kết tại điểm đến' });
      }
    }
    if (completeYourTrip.length >= 4 && partnerLinkedOffers.length >= 4) break;
  }

  return {
    sameVenueOtherServices,
    frequentlyBoughtTogether,
    completeYourTrip,
    partnerLinkedOffers,
  };
}
