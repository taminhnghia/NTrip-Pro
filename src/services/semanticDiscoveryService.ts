import type { ProductMaster, ServiceUnit, ServiceUnitType, SharedResource, Venue } from '../types/v13';

export interface SemanticSearchFilters {
  rawQuery?: string;
  requiredUnitTypes: ServiceUnitType[];
  optionalUnitTypes: ServiceUnitType[];
  requiredAmenities: string[];
  logicMode: 'AND' | 'OR';
  maxBudgetVnd?: number;
  minGuests?: number;
  city?: string;
  openNowTime?: string; // HH:mm
  radiusKm?: number;
  originLat?: number;
  originLng?: number;
}

export interface SemanticVenueMatch {
  venue: Venue;
  matchingUnits: ServiceUnit[];
  matchedCriteria: string[];
  distanceKm?: number;
  minPriceVnd?: number;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const KEYWORD_TO_UNIT_TYPE: { patterns: string[]; unitType: ServiceUnitType; label: string }[] = [
  { patterns: ['ca phe', 'coffee', 'cafe', 'espresso', 'specialty', 'phin'], unitType: 'COFFEE', label: 'Cà phê' },
  { patterns: ['workshop', 'lam gom', 'pottery', 'long den', 'lop hoc', 'class', 'craft'], unitType: 'WORKSHOP', label: 'Workshop' },
  { patterns: ['spa', 'massage', 'tri lieu', 'head spa', 'wellness'], unitType: 'SPA', label: 'Spa & Wellness' },
  { patterns: ['nha hang', 'restaurant', 'dining', 'an toi', 'hai san', 'bbq', 'lau'], unitType: 'RESTAURANT', label: 'Nhà hàng' },
  { patterns: ['homestay', 'khach san', 'hotel', 'resort', 'villa', 'luu tru', 'stay'], unitType: 'STAY', label: 'Lưu trú' },
  { patterns: ['thue xe may', 'xe may', 'motorbike', 'scooter'], unitType: 'MOTORBIKE', label: 'Thuê xe máy' },
  { patterns: ['karaoke', 'ktv', 'phong hat', 'giai tri', 'entertainment'], unitType: 'ENTERTAINMENT', label: 'Karaoke / Giải trí' },
  { patterns: ['pickleball', 'tennis', 'cau long', 'badminton', 'golf', 'san', 'the thao', 'sport'], unitType: 'SPORTS', label: 'Thể thao' },
  { patterns: ['salon', 'cat toc', 'hair', 'nail', 'lam dep'], unitType: 'SALON', label: 'Salon / Nail' },
  { patterns: ['nong trai', 'farm', 'hai dau', 'eco farm'], unitType: 'FARM', label: 'Nông trại' },
  { patterns: ['cua hang', 'shop', 'dac san', 'retail', 'souvenir'], unitType: 'RETAIL', label: 'Cửa hàng' },
  { patterns: ['yoga', 'pilates', 'gym', 'fitness'], unitType: 'YOGA', label: 'Fitness / Yoga' },
  { patterns: ['chup anh', 'photography', 'studio anh'], unitType: 'PHOTOGRAPHY', label: 'Chụp ảnh' },
  { patterns: ['su kien', 'event', 'hoi nghi', 'tiec cuoi'], unitType: 'EVENT_SPACE', label: 'Không gian sự kiện' },
];

const KEYWORD_TO_AMENITY: { patterns: string[]; tag: string }[] = [
  { patterns: ['san vuon', 'garden'], tag: 'Garden' },
  { patterns: ['khu vui choi', 'tre em', 'kids', 'family'], tag: 'Kids area' },
  { patterns: ['phong rieng', 'private room', 'vip'], tag: 'Private room' },
  { patterns: ['thue vot', 'equipment', 'dung cu'], tag: 'Equipment rental' },
  { patterns: ['ban nuoc', 'do uong', 'drink'], tag: 'Drinks' },
  { patterns: ['rooftop', 'san thuong'], tag: 'Rooftop' },
  { patterns: ['view bien', 'beach', 'bien'], tag: 'Beach view' },
  { patterns: ['wifi', 'lam viec', 'cowork'], tag: 'Working space' },
  { patterns: ['bai xe', 'parking'], tag: 'Parking' },
];

export function parseSemanticQuery(rawQuery: string): SemanticSearchFilters {
  const clean = norm(rawQuery.trim());
  const requiredUnitTypes: ServiceUnitType[] = [];
  const requiredAmenities: string[] = [];

  for (const entry of KEYWORD_TO_UNIT_TYPE) {
    if (entry.patterns.some((pat) => clean.includes(pat))) {
      if (!requiredUnitTypes.includes(entry.unitType)) {
        requiredUnitTypes.push(entry.unitType);
      }
    }
  }

  for (const entry of KEYWORD_TO_AMENITY) {
    if (entry.patterns.some((pat) => clean.includes(pat))) {
      if (!requiredAmenities.includes(entry.tag)) {
        requiredAmenities.push(entry.tag);
      }
    }
  }

  // Parse budget like "duoi 1 trieu", "duoi mot trieu", "duoi 500k", "under 500000"
  let maxBudgetVnd: number | undefined;
  const millionMatch = clean.match(/(?:duoi|under|<)\s*(?:mot|1)\s*(?:trieu|m\b)/);
  const numMillion = clean.match(/(?:duoi|under|<)\s*(\d+(?:[.,]\d+)?)\s*(?:trieu|m\b)/);
  const kMatch = clean.match(/(?:duoi|under|<)\s*(\d+)\s*(?:k|nghin|ngan)\b/);
  const vndMatch = clean.match(/(?:duoi|under|<)\s*(\d{5,9})/);
  if (millionMatch) maxBudgetVnd = 1_000_000;
  else if (numMillion) maxBudgetVnd = Math.round(Number(numMillion[1].replace(',', '.')) * 1_000_000);
  else if (kMatch) maxBudgetVnd = Number(kMatch[1]) * 1_000;
  else if (vndMatch) maxBudgetVnd = Number(vndMatch[1]);

  // Parse guests like "hai nguoi", "2 nguoi", "4 khach"
  let minGuests: number | undefined;
  if (clean.includes('hai nguoi') || clean.includes('couple') || clean.includes('cap doi')) {
    minGuests = 2;
  } else {
    const guestMatch = clean.match(/(\d+)\s*(?:nguoi|khach|people|guests)/);
    if (guestMatch) minGuests = Number(guestMatch[1]);
  }

  const logicMode: 'AND' | 'OR' = clean.includes(' hoac ') || clean.includes(' or ') ? 'OR' : 'AND';

  return {
    rawQuery,
    requiredUnitTypes,
    optionalUnitTypes: [],
    requiredAmenities,
    logicMode,
    maxBudgetVnd,
    minGuests,
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function isOpenAtTime(openTime: string, closeTime: string, checkTime: string): boolean {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map((n) => Number(n) || 0);
    return h * 60 + m;
  };
  const c = toMin(checkTime);
  const o = toMin(openTime);
  const cl = toMin(closeTime);
  return cl >= o ? c >= o && c <= cl : c >= o || c <= cl;
}

/**
 * Deterministic multi-service venue matcher enforcing AND/OR required capabilities,
 * budget, amenity tags, open hours, and optional radius.
 */
export function evaluateVenuesSemantic(params: {
  venues: Venue[];
  serviceUnits: ServiceUnit[];
  products: ProductMaster[];
  sharedResources: SharedResource[];
  filters: SemanticSearchFilters;
}): SemanticVenueMatch[] {
  const { venues, serviceUnits, products, sharedResources, filters } = params;
  const qNorm = filters.rawQuery ? norm(filters.rawQuery.trim()) : '';
  const hasStructured =
    filters.requiredUnitTypes.length > 0 ||
    filters.requiredAmenities.length > 0 ||
    typeof filters.maxBudgetVnd === 'number';

  const results: SemanticVenueMatch[] = [];

  for (const venue of venues) {
    if (!venue.published) continue;
    if (filters.city && filters.city !== 'ALL' && venue.city !== filters.city) continue;

    const units = serviceUnits.filter((u) => u.venueId === venue.id && u.active);
    if (units.length === 0) continue;

    let distanceKm: number | undefined;
    if (typeof filters.originLat === 'number' && typeof filters.originLng === 'number') {
      distanceKm = haversineKm(filters.originLat, filters.originLng, venue.latitude, venue.longitude);
      if (typeof filters.radiusKm === 'number' && distanceKm > filters.radiusKm) continue;
    }

    if (filters.openNowTime && !isOpenAtTime(venue.operatingSchedule.openTime, venue.operatingSchedule.closeTime, filters.openNowTime)) {
      continue;
    }

    const venueProds = products.filter((p) => p.venueId === venue.id && p.active);
    const venueUnitTypes = new Set<ServiceUnitType>(units.map((u) => u.unitType));
    const venueAmenitiesNorm = norm(
      [...(venue.amenities ?? []), ...venue.tags, venue.description, ...venueProds.map((p) => p.name)].join(' '),
    );
    const hasEquipment = sharedResources.some((r) => r.venueId === venue.id && r.type === 'EQUIPMENT');

    const matchedCriteria: string[] = [];

    // Check required unit types with AND or OR
    if (filters.requiredUnitTypes.length > 0) {
      const unitHits = filters.requiredUnitTypes.filter((ut) => venueUnitTypes.has(ut));
      if (filters.logicMode === 'AND' && unitHits.length < filters.requiredUnitTypes.length) {
        continue;
      }
      if (filters.logicMode === 'OR' && unitHits.length === 0) {
        continue;
      }
      unitHits.forEach((ut) => matchedCriteria.push(`Dịch vụ: ${ut}`));
    }

    // Check amenities
    if (filters.requiredAmenities.length > 0) {
      const amHits = filters.requiredAmenities.filter((am) => {
        const amNorm = norm(am);
        if (amNorm.includes('equipment') && hasEquipment) return true;
        if (amNorm.includes('drink') && (venueUnitTypes.has('COFFEE') || venueAmenitiesNorm.includes('nuoc'))) return true;
        if (amNorm.includes('private') && venueAmenitiesNorm.includes('phong')) return true;
        if (amNorm.includes('garden') && (venueAmenitiesNorm.includes('vuon') || venueAmenitiesNorm.includes('garden'))) return true;
        if (amNorm.includes('kids') && (venueAmenitiesNorm.includes('tre em') || venueAmenitiesNorm.includes('gia dinh') || venueAmenitiesNorm.includes('kids'))) return true;
        return venueAmenitiesNorm.includes(amNorm);
      });
      if (filters.logicMode === 'AND' && amHits.length < filters.requiredAmenities.length) {
        continue;
      }
      amHits.forEach((am) => matchedCriteria.push(`Tiện ích: ${am}`));
    }

    const prices = venueProds.map((p) => p.promoPriceVnd ?? p.retailPriceVnd).filter((pr) => pr > 0);
    const minPriceVnd = prices.length > 0 ? Math.min(...prices) : undefined;
    if (typeof filters.maxBudgetVnd === 'number') {
      const effectiveCost = (minPriceVnd ?? 0) * Math.max(1, filters.minGuests ?? 1);
      if (minPriceVnd === undefined || effectiveCost > filters.maxBudgetVnd) {
        // Fallback: check if any single package/item fits under maxBudget
        const anySingleFits = prices.some((pr) => pr <= filters.maxBudgetVnd!);
        if (!anySingleFits) continue;
      }
      matchedCriteria.push(`Phù hợp ngân sách ≤ ${filters.maxBudgetVnd.toLocaleString('vi-VN')}₫`);
    }

    // Fallback plain text match if query has no structured capability hits
    if (!hasStructured && qNorm) {
      const hay = norm([venue.name, venue.city, venue.address, venue.description, ...venue.tags].join(' '));
      if (!hay.includes(qNorm)) continue;
      matchedCriteria.push(`Khớp từ khóa "${filters.rawQuery}"`);
    }

    const matchingUnits =
      filters.requiredUnitTypes.length > 0
        ? units.filter((u) => filters.requiredUnitTypes.includes(u.unitType))
        : units;

    results.push({
      venue,
      matchingUnits,
      matchedCriteria,
      distanceKm,
      minPriceVnd,
    });
  }

  return results.sort((a, b) => {
    if (typeof a.distanceKm === 'number' && typeof b.distanceKm === 'number') {
      return a.distanceKm - b.distanceKm;
    }
    return b.matchedCriteria.length - a.matchedCriteria.length;
  });
}
