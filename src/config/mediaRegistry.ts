import { HERO_ASSETS } from './brand';

export type MediaCategory =
  | 'COFFEE'
  | 'COFFEE_DRINK'
  | 'COFFEE_ROAST'
  | 'BAKERY'
  | 'RESTAURANT'
  | 'FOOD_DISH'
  | 'SEAFOOD'
  | 'BBQ_HOTPOT'
  | 'SPA'
  | 'SALON'
  | 'NAIL'
  | 'YOGA'
  | 'WORKSHOP'
  | 'POTTERY'
  | 'LANTERN'
  | 'COOKING'
  | 'SPORTS'
  | 'PICKLEBALL'
  | 'TENNIS'
  | 'BADMINTON'
  | 'GOLF'
  | 'KARAOKE'
  | 'FARM'
  | 'CAMPING'
  | 'RETAIL'
  | 'STAY'
  | 'TOUR'
  | 'VEHICLE';

interface PaletteSpec {
  bg1: string;
  bg2: string;
  accent: string;
  light: string;
  label: string;
  motif: 'cup' | 'dish' | 'leaf' | 'court' | 'craft' | 'wave' | 'bag' | 'mic' | 'pot' | 'lantern';
}

const PALETTES: Record<Exclude<MediaCategory, 'STAY' | 'TOUR' | 'VEHICLE'>, PaletteSpec> = {
  COFFEE: { bg1: '#3E2723', bg2: '#6D4C41', accent: '#D7A86E', light: '#FFF8EE', label: 'COFFEE HOUSE', motif: 'cup' },
  COFFEE_DRINK: { bg1: '#4A2C1D', bg2: '#8D5B3E', accent: '#F3D5A5', light: '#FFF9F0', label: 'CRAFT DRINK', motif: 'cup' },
  COFFEE_ROAST: { bg1: '#231712', bg2: '#4E342E', accent: '#C68B59', light: '#F7EFE6', label: 'ROASTERY', motif: 'cup' },
  BAKERY: { bg1: '#6D3B22', bg2: '#B57249', accent: '#F6DFB8', light: '#FFF7EC', label: 'BAKERY', motif: 'dish' },
  RESTAURANT: { bg1: '#3B1E1A', bg2: '#7F2E22', accent: '#E8B86D', light: '#FFF5EB', label: 'DINING', motif: 'dish' },
  FOOD_DISH: { bg1: '#5C2618', bg2: '#A04A2A', accent: '#F5C469', light: '#FFF8EE', label: 'KITCHEN', motif: 'dish' },
  SEAFOOD: { bg1: '#0C3B5E', bg2: '#0E7490', accent: '#99F6E4', light: '#F0FDFA', label: 'SEAFOOD', motif: 'wave' },
  BBQ_HOTPOT: { bg1: '#451A03', bg2: '#9A3412', accent: '#FDBA74', light: '#FFF7ED', label: 'GRILL & POT', motif: 'pot' },
  SPA: { bg1: '#1F3A34', bg2: '#3D6B5E', accent: '#CBE4DA', light: '#F4F9F6', label: 'SPA & WELLNESS', motif: 'leaf' },
  SALON: { bg1: '#2D1E2F', bg2: '#6B3455', accent: '#F3C6D3', light: '#FDF2F8', label: 'HAIR STUDIO', motif: 'craft' },
  NAIL: { bg1: '#4C1D3D', bg2: '#9D4674', accent: '#FBCFE8', light: '#FDF2F8', label: 'NAIL ART', motif: 'craft' },
  YOGA: { bg1: '#2C3E35', bg2: '#5B7A67', accent: '#DCE8DE', light: '#F6FAF6', label: 'YOGA & MIND', motif: 'leaf' },
  WORKSHOP: { bg1: '#51311E', bg2: '#8F5832', accent: '#F3D2A2', light: '#FFF8EE', label: 'WORKSHOP', motif: 'craft' },
  POTTERY: { bg1: '#4A3123', bg2: '#8C5B3E', accent: '#E8C5A0', light: '#FAF3EA', label: 'POTTERY', motif: 'pot' },
  LANTERN: { bg1: '#5B1F1B', bg2: '#B45309', accent: '#FDE68A', light: '#FFFBEB', label: 'CRAFT VILLAGE', motif: 'lantern' },
  COOKING: { bg1: '#3F2D19', bg2: '#854D0E', accent: '#FDE68A', light: '#FEFCE8', label: 'COOKING CLASS', motif: 'pot' },
  SPORTS: { bg1: '#0C2D48', bg2: '#0284C7', accent: '#BAE6FD', light: '#F0F9FF', label: 'SPORTS ARENA', motif: 'court' },
  PICKLEBALL: { bg1: '#0F3443', bg2: '#0D9488', accent: '#CCFBF1', light: '#F0FDFA', label: 'PICKLEBALL', motif: 'court' },
  TENNIS: { bg1: '#14532D', bg2: '#16A34A', accent: '#DCFCE7', light: '#F0FDF4', label: 'TENNIS COURT', motif: 'court' },
  BADMINTON: { bg1: '#1E3A5F', bg2: '#2563EB', accent: '#DBEAFE', light: '#EFF6FF', label: 'BADMINTON', motif: 'court' },
  GOLF: { bg1: '#143D2B', bg2: '#2F6F4E', accent: '#D9F99D', light: '#F7FEE7', label: 'GOLF CLUB', motif: 'court' },
  KARAOKE: { bg1: '#1E1B4B', bg2: '#6D28D9', accent: '#DDD6FE', light: '#F5F3FF', label: 'KARAOKE VIP', motif: 'mic' },
  FARM: { bg1: '#1F3B24', bg2: '#4D7C0F', accent: '#D9F99D', light: '#F7FEE7', label: 'ECO FARM', motif: 'leaf' },
  CAMPING: { bg1: '#1B3124', bg2: '#3F6212', accent: '#FED7AA', light: '#FFF7ED', label: 'CAMPING', motif: 'leaf' },
  RETAIL: { bg1: '#3A281A', bg2: '#7C4A2D', accent: '#FDE68A', light: '#FFFBEB', label: 'ARTISAN SHOP', motif: 'bag' },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function motifSvg(motif: PaletteSpec['motif'], accent: string, light: string, shift: number): string {
  const sx = (shift % 40) - 20;
  switch (motif) {
    case 'cup':
      return `
        <ellipse cx="400" cy="405" rx="145" ry="26" fill="rgba(0,0,0,0.28)"/>
        <path d="M295 215 H505 L485 370 C482 390 465 402 444 402 H356 C335 402 318 390 315 370 Z" fill="${light}" opacity="0.94"/>
        <ellipse cx="400" cy="215" rx="105" ry="22" fill="${accent}"/>
        <ellipse cx="400" cy="215" rx="86" ry="15" fill="rgba(52,30,18,0.68)"/>
        <path d="M500 245 C558 245 558 340 490 342" fill="none" stroke="${light}" stroke-width="20" stroke-linecap="round" opacity="0.9"/>
        <path d="M${355 + sx * 0.3} 170 Q${340 + sx * 0.4} 135 ${360 + sx * 0.2} 102" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" opacity="0.6"/>
        <path d="M${405 + sx * 0.3} 165 Q${390 + sx * 0.4} 128 ${412 + sx * 0.2} 95" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" opacity="0.5"/>
        <path d="M${448 + sx * 0.3} 172 Q${438 + sx * 0.4} 142 ${455 + sx * 0.2} 112" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round" opacity="0.4"/>
      `;
    case 'dish':
      return `
        <ellipse cx="400" cy="390" rx="190" ry="34" fill="rgba(0,0,0,0.28)"/>
        <ellipse cx="400" cy="315" rx="185" ry="96" fill="${light}" opacity="0.95"/>
        <ellipse cx="400" cy="315" rx="142" ry="70" fill="${accent}" opacity="0.55"/>
        <circle cx="${360 + sx * 0.4}" cy="295" r="34" fill="rgba(160,60,30,0.5)"/>
        <circle cx="${435 - sx * 0.3}" cy="308" r="28" fill="rgba(45,115,65,0.55)"/>
        <circle cx="398" cy="336" r="22" fill="rgba(255,255,255,0.75)"/>
      `;
    case 'pot':
      return `
        <ellipse cx="400" cy="405" rx="150" ry="26" fill="rgba(0,0,0,0.28)"/>
        <path d="M265 250 H535 C535 355 480 400 400 400 C320 400 265 355 265 250 Z" fill="${light}" opacity="0.92"/>
        <ellipse cx="400" cy="250" rx="135" ry="28" fill="${accent}"/>
        <path d="M350 198 Q365 162 350 128" fill="none" stroke="${light}" stroke-width="6" stroke-linecap="round" opacity="0.65"/>
        <path d="M405 190 Q422 150 405 114" fill="none" stroke="${light}" stroke-width="6" stroke-linecap="round" opacity="0.65"/>
        <path d="M452 202 Q465 168 450 138" fill="none" stroke="${light}" stroke-width="5" stroke-linecap="round" opacity="0.55"/>
      `;
    case 'leaf':
      return `
        <path d="M400 410 C250 380 220 220 340 130 C460 110 560 220 400 410 Z" fill="${accent}" opacity="0.82"/>
        <path d="M400 410 L358 178" stroke="${light}" stroke-width="6" stroke-linecap="round" opacity="0.7"/>
        <path d="M400 410 C515 390 570 285 495 195 C430 225 405 315 400 410 Z" fill="${light}" opacity="0.35"/>
        <circle cx="${260 + sx}" cy="170" r="24" fill="${light}" opacity="0.22"/>
      `;
    case 'court':
      return `
        <rect x="170" y="145" width="460" height="270" rx="14" fill="rgba(255,255,255,0.12)" stroke="${light}" stroke-width="6"/>
        <line x1="400" y1="145" x2="400" y2="415" stroke="${light}" stroke-width="6" stroke-dasharray="14 10"/>
        <line x1="265" y1="145" x2="265" y2="415" stroke="${accent}" stroke-width="4" opacity="0.85"/>
        <line x1="535" y1="145" x2="535" y2="415" stroke="${accent}" stroke-width="4" opacity="0.85"/>
        <line x1="170" y1="280" x2="630" y2="280" stroke="${light}" stroke-width="4" opacity="0.7"/>
        <circle cx="${330 + sx}" cy="240" r="18" fill="${accent}"/>
      `;
    case 'wave':
      return `
        <path d="M120 310 Q210 245 300 310 T480 310 T680 310" fill="none" stroke="${accent}" stroke-width="14" stroke-linecap="round" opacity="0.8"/>
        <path d="M120 365 Q210 305 300 365 T480 365 T680 365" fill="none" stroke="${light}" stroke-width="10" stroke-linecap="round" opacity="0.55"/>
        <circle cx="400" cy="195" r="56" fill="${light}" opacity="0.25"/>
      `;
    case 'lantern':
      return `
        <line x1="400" y1="70" x2="400" y2="145" stroke="${light}" stroke-width="5"/>
        <ellipse cx="400" cy="275" rx="115" ry="128" fill="${accent}" opacity="0.9"/>
        <ellipse cx="400" cy="275" rx="68" ry="128" fill="none" stroke="rgba(120,40,15,0.45)" stroke-width="5"/>
        <rect x="348" y="138" width="104" height="22" rx="6" fill="#2A120A"/>
        <rect x="348" y="392" width="104" height="22" rx="6" fill="#2A120A"/>
        <line x1="400" y1="414" x2="400" y2="465" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
      `;
    case 'mic':
      return `
        <circle cx="400" cy="215" r="76" fill="${accent}" opacity="0.88"/>
        <rect x="372" y="280" width="56" height="125" rx="22" fill="${light}" opacity="0.9"/>
        <circle cx="235" cy="180" r="24" fill="${accent}" opacity="0.35"/>
        <circle cx="565" cy="240" r="34" fill="${light}" opacity="0.22"/>
      `;
    case 'bag':
      return `
        <path d="M325 205 C325 140 475 140 475 205" fill="none" stroke="${light}" stroke-width="14" stroke-linecap="round"/>
        <rect x="270" y="200" width="260" height="205" rx="22" fill="${light}" opacity="0.92"/>
        <circle cx="400" cy="302" r="44" fill="${accent}"/>
      `;
    default:
      return `
        <circle cx="${350 + sx}" cy="240" r="95" fill="${accent}" opacity="0.32"/>
        <rect x="260" y="185" width="280" height="190" rx="24" fill="${light}" opacity="0.9"/>
        <circle cx="400" cy="280" r="48" fill="${accent}"/>
      `;
  }
}

const SVG_CACHE = new Map<string, string>();

const REAL_PHOTO_POOLS: Partial<Record<MediaCategory, readonly string[]>> = {
  COFFEE: [HERO_ASSETS.coffeeInterior, HERO_ASSETS.coffeeDrinks],
  COFFEE_DRINK: [HERO_ASSETS.coffeeDrinks, HERO_ASSETS.coffeeInterior],
  COFFEE_ROAST: [HERO_ASSETS.coffeeInterior, HERO_ASSETS.workshopStudio],
  BAKERY: [HERO_ASSETS.coffeeDrinks, HERO_ASSETS.vietnameseFeast],
  RESTAURANT: [HERO_ASSETS.restaurantDining, HERO_ASSETS.vietnameseFeast],
  FOOD_DISH: [HERO_ASSETS.vietnameseFeast, HERO_ASSETS.restaurantDining],
  SEAFOOD: [HERO_ASSETS.vietnameseFeast, HERO_ASSETS.restaurantDining],
  BBQ_HOTPOT: [HERO_ASSETS.restaurantDining, HERO_ASSETS.vietnameseFeast],
  SPA: [HERO_ASSETS.spaWellness],
  YOGA: [HERO_ASSETS.spaWellness, HERO_ASSETS.rideDaLat],
  SALON: [HERO_ASSETS.spaWellness],
  NAIL: [HERO_ASSETS.spaWellness],
  WORKSHOP: [HERO_ASSETS.workshopStudio, HERO_ASSETS.tourHoiAn],
  POTTERY: [HERO_ASSETS.workshopStudio],
  LANTERN: [HERO_ASSETS.tourHoiAn, HERO_ASSETS.restaurantDining],
  COOKING: [HERO_ASSETS.vietnameseFeast, HERO_ASSETS.workshopStudio],
  FARM: [HERO_ASSETS.rideDaLat, HERO_ASSETS.workshopStudio],
  CAMPING: [HERO_ASSETS.rideDaLat, HERO_ASSETS.oceanResort],
  RETAIL: [HERO_ASSETS.workshopStudio, HERO_ASSETS.tourHoiAn],
  STAY: [HERO_ASSETS.centralHotel, HERO_ASSETS.oceanResort, HERO_ASSETS.loginHero],
  TOUR: [HERO_ASSETS.tourHoiAn, HERO_ASSETS.marketplaceHero],
  VEHICLE: [HERO_ASSETS.rideDaLat, HERO_ASSETS.marketplaceHero],
};

export function hasRealPhotoForCategory(category: MediaCategory): boolean {
  const pool = REAL_PHOTO_POOLS[category];
  return Boolean(pool && pool.length > 0);
}

export function getCategoryFallbackSvg(category: MediaCategory, seedKey: string, title?: string): string {
  const svgCategory: Exclude<MediaCategory, 'STAY' | 'TOUR' | 'VEHICLE'> =
    category === 'STAY' || category === 'TOUR' || category === 'VEHICLE' ? 'WORKSHOP' : category;
  const cacheKey = `svg:${svgCategory}:${seedKey}:${title ?? ''}`;
  const cached = SVG_CACHE.get(cacheKey);
  if (cached) return cached;

  const p = PALETTES[svgCategory];
  const h = hashSeed(seedKey);
  const angle = 115 + (h % 65);
  const shortTitle = escapeXml((title ?? p.label).slice(0, 34));
  const safeLabel = escapeXml(p.label);
  const circleX = 120 + (h % 560);
  const circleY = 70 + (h % 180);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
    <defs>
      <linearGradient id="g${h}" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle - 135} 0.5 0.5)">
        <stop offset="0%" stop-color="${p.bg1}"/>
        <stop offset="100%" stop-color="${p.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="600" fill="url(#g${h})"/>
    <circle cx="${circleX}" cy="${circleY}" r="${120 + (h % 80)}" fill="${p.accent}" opacity="0.14"/>
    <circle cx="${800 - circleX}" cy="${520 - (h % 120)}" r="${90 + (h % 60)}" fill="${p.light}" opacity="0.08"/>
    ${motifSvg(p.motif, p.accent, p.light, h)}
    <rect x="0" y="455" width="800" height="145" fill="rgba(0,0,0,0.28)"/>
    <text x="48" y="505" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" letter-spacing="3" fill="${p.accent}">${safeLabel}</text>
    <text x="48" y="548" font-family="system-ui, -apple-system, sans-serif" font-size="30" font-weight="700" fill="${p.light}">${shortTitle}</text>
  </svg>`;

  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  SVG_CACHE.set(cacheKey, uri);
  return uri;
}

/**
 * Returns a bundled local real photograph for supported hospitality categories
 * (Coffee, Restaurant, Food, Spa, Workshop, Farm, Retail, Stay, Tour, Vehicle),
 * rotating deterministically across the pool per seedKey.
 * Falls back to category-specific local SVG artwork when no photo exists (e.g. Sports/Karaoke).
 */
export function getCategoryMediaUrl(category: MediaCategory, seedKey: string, title?: string): string {
  const pool = REAL_PHOTO_POOLS[category];
  if (pool && pool.length > 0) {
    return pool[hashSeed(seedKey) % pool.length];
  }
  return getCategoryFallbackSvg(category, seedKey, title);
}

export function mapUnitTypeToMediaCategory(unitType: string): MediaCategory {
  switch (unitType) {
    case 'COFFEE': return 'COFFEE';
    case 'RESTAURANT': return 'RESTAURANT';
    case 'SPA': return 'SPA';
    case 'YOGA': return 'YOGA';
    case 'SALON': return 'SALON';
    case 'WORKSHOP': return 'WORKSHOP';
    case 'SPORTS': return 'SPORTS';
    case 'ENTERTAINMENT': return 'KARAOKE';
    case 'FARM': return 'FARM';
    case 'CAMPING': return 'CAMPING';
    case 'RETAIL': return 'RETAIL';
    case 'STAY': return 'STAY';
    case 'TOUR': return 'TOUR';
    case 'MOTORBIKE':
    case 'CAR': return 'VEHICLE';
    default: return 'WORKSHOP';
  }
}

export function mapProductTypeToMediaCategory(productType: string, name = ''): MediaCategory {
  const low = name.toLowerCase();
  if (productType === 'DRINK') return low.includes('rang') || low.includes('hạt') ? 'COFFEE_ROAST' : 'COFFEE_DRINK';
  if (productType === 'FOOD') {
    if (low.includes('hải sản') || low.includes('tôm') || low.includes('cá') || low.includes('mực')) return 'SEAFOOD';
    if (low.includes('lẩu') || low.includes('nướng') || low.includes('bbq')) return 'BBQ_HOTPOT';
    if (low.includes('bánh') || low.includes('croissant') || low.includes('tiramisu')) return 'BAKERY';
    return 'FOOD_DISH';
  }
  if (productType === 'SPA_SERVICE') {
    if (low.includes('nail') || low.includes('móng')) return 'NAIL';
    if (low.includes('tóc') || low.includes('hair')) return 'SALON';
    return 'SPA';
  }
  if (productType === 'WORKSHOP') {
    if (low.includes('gốm')) return 'POTTERY';
    if (low.includes('đèn lồng')) return 'LANTERN';
    if (low.includes('nấu ăn')) return 'COOKING';
    if (low.includes('cà phê') || low.includes('rang') || low.includes('cupping')) return 'COFFEE_ROAST';
    return 'WORKSHOP';
  }
  if (productType === 'SPORTS_PASS') {
    if (low.includes('pickleball')) return 'PICKLEBALL';
    if (low.includes('tennis')) return 'TENNIS';
    if (low.includes('cầu lông')) return 'BADMINTON';
    if (low.includes('golf')) return 'GOLF';
    return 'SPORTS';
  }
  if (productType === 'RETAIL') return 'RETAIL';
  return 'WORKSHOP';
}

export const MEDIA_CATEGORY_LIST: MediaCategory[] = [
  'COFFEE', 'COFFEE_DRINK', 'COFFEE_ROAST', 'BAKERY', 'RESTAURANT', 'FOOD_DISH', 'SEAFOOD', 'BBQ_HOTPOT',
  'SPA', 'SALON', 'NAIL', 'YOGA', 'WORKSHOP', 'POTTERY', 'LANTERN', 'COOKING', 'SPORTS', 'PICKLEBALL',
  'TENNIS', 'BADMINTON', 'GOLF', 'KARAOKE', 'FARM', 'CAMPING', 'RETAIL', 'STAY', 'TOUR', 'VEHICLE',
];

// ============================================================================
// MEGA RELEASE 07 — STRUCTURED MEDIA ASSET METADATA REGISTRY
// ============================================================================

export type MediaAssetSource = 'BUNDLED_LOCAL_ASSET' | 'GENERATED_CATEGORY_SVG';

export interface MediaAssetMetadata {
  url: string;
  category: MediaCategory;
  altText: string;
  source: MediaAssetSource;
  license: string;
  attribution: string;
  aspectRatio: '16/10' | '4/3' | '3/4' | '1/1';
  fallbackUrl: string;
  isIllustrative: true;
  disclaimer: string;
}

const DEFAULT_ILLUSTRATIVE_DISCLAIMER =
  'Illustrative media asset for fictional DEMO showcase; not a verified live partner photo.';

const CATEGORY_ALT_LABELS: Record<MediaCategory, string> = {
  COFFEE: 'Coffee house and specialty cafe interior',
  COFFEE_DRINK: 'Handcrafted coffee and signature beverage',
  COFFEE_ROAST: 'Coffee roastery and tasting space',
  BAKERY: 'Artisan bakery and pastry selection',
  RESTAURANT: 'Restaurant dining room ambiance',
  FOOD_DISH: 'Vietnamese culinary dish presentation',
  SEAFOOD: 'Coastal seafood dining experience',
  BBQ_HOTPOT: 'Grill and hotpot dining table',
  SPA: 'Spa and herbal wellness treatment room',
  SALON: 'Hair studio and styling service',
  NAIL: 'Nail care and boutique beauty studio',
  YOGA: 'Yoga and mindfulness retreat session',
  WORKSHOP: 'Local hands-on craft workshop studio',
  POTTERY: 'Traditional pottery wheel and ceramics',
  LANTERN: 'Handcrafted lantern heritage village',
  COOKING: 'Local cooking class kitchen experience',
  SPORTS: 'Multi-sport recreational court facility',
  PICKLEBALL: 'Outdoor and indoor pickleball court',
  TENNIS: 'Tennis court sports facility',
  BADMINTON: 'Indoor badminton court hall',
  GOLF: 'Golf club driving range and course',
  KARAOKE: 'Private entertainment and karaoke suite',
  FARM: 'Eco-farm stay and outdoor coffee garden',
  CAMPING: 'Glamping and highland camping site',
  RETAIL: 'Artisan souvenir and local goods shop',
  STAY: 'Boutique hotel, villa, or resort stay',
  TOUR: 'Guided local sightseeing and day tour',
  VEHICLE: 'Motorbike or car rental mobility service',
};

/**
 * Returns full structured metadata (url, category, altText, source, license,
 * attribution, aspectRatio, fallbackUrl, illustrative notice) for any media category.
 */
export function getMediaAssetMetadata(
  category: MediaCategory,
  seedKey: string,
  title?: string,
  aspectRatio: MediaAssetMetadata['aspectRatio'] = '16/10'
): MediaAssetMetadata {
  const hasReal = hasRealPhotoForCategory(category);
  const url = getCategoryMediaUrl(category, seedKey, title);
  const fallbackUrl = getCategoryFallbackSvg(category, seedKey, title);
  const cleanTitle = title?.trim();
  const baseAlt = CATEGORY_ALT_LABELS[category];

  return {
    url,
    category,
    altText: cleanTitle ? `${cleanTitle} — ${baseAlt} (Illustrative)` : `${baseAlt} (Illustrative)`,
    source: hasReal ? 'BUNDLED_LOCAL_ASSET' : 'GENERATED_CATEGORY_SVG',
    license: hasReal ? 'Bundled NTrip Pro Demo Asset License (Local Only)' : 'Original Procedural SVG (MIT / Local)',
    attribution: hasReal ? 'NTrip Pro Local Media Bundle' : 'NTrip Pro Category Artwork Generator',
    aspectRatio,
    fallbackUrl,
    isIllustrative: true,
    disclaimer: DEFAULT_ILLUSTRATIVE_DISCLAIMER,
  };
}

/**
 * Full registry summary across all 28 supported categories for auditing and docs.
 */
export function buildMediaAssetRegistrySnapshot(): MediaAssetMetadata[] {
  return MEDIA_CATEGORY_LIST.map((cat) => getMediaAssetMetadata(cat, `registry-${cat}`));
}

