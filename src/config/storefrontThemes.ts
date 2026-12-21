export type ThemeLayoutFamily =
  | 'EDITORIAL'
  | 'MODERN_GRID'
  | 'WARM_CRAFT'
  | 'ZEN_MINIMAL'
  | 'BOLD_ATHLETIC'
  | 'DARK_PREMIUM'
  | 'MARKET_LIST';

export interface StorefrontThemePreset {
  id: string;
  legacyId?: string;
  name: string;
  desc: string;
  layoutFamily: ThemeLayoutFamily;
  bgClass: string;
  surfaceClass: string;
  headerClass: string;
  textClass: string;
  mutedClass: string;
  borderClass: string;
  primaryHex: string;
  accentHex: string;
  fontHeadingClass: string;
  fontHint: string;
  heroLayout: 'FULL_BLEED' | 'SPLIT_EDITORIAL' | 'COMPACT_BANNER' | 'FRAMED_ARCH';
  photoRatioClass: string;
  cardRadiusClass: string;
  buttonRadiusClass: string;
  menuLayout: 'GRID' | 'LIST' | 'EDITORIAL';
  sectionSpacingClass: string;
}

export const STOREFRONT_THEME_PRESETS: StorefrontThemePreset[] = [
  {
    id: 'T01_LUXURY_GOLD', legacyId: 'T01_ROYAL', name: 'Luxury Gold', desc: 'Khách sạn 5 sao, Fine Dining & Luxury Spa',
    layoutFamily: 'EDITORIAL', bgClass: 'bg-[#FAF7F2]', surfaceClass: 'bg-white', headerClass: 'bg-[#FAF7F2]/95',
    textClass: 'text-[#1C1917]', mutedClass: 'text-stone-600', borderClass: 'border-stone-200',
    primaryHex: '#1C1917', accentHex: '#B45309', fontHeadingClass: 'font-serif tracking-tight', fontHint: 'Editorial Serif',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[16/10]', cardRadiusClass: 'rounded-lg', buttonRadiusClass: 'rounded-md', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-14',
  },
  {
    id: 'T02_PREMIUM_BLACK', name: 'Premium Black', desc: 'Rooftop Bar, Karaoke VIP & Espresso Noir',
    layoutFamily: 'DARK_PREMIUM', bgClass: 'bg-[#0F1115]', surfaceClass: 'bg-[#181B22]', headerClass: 'bg-[#0F1115]/95',
    textClass: 'text-slate-100', mutedClass: 'text-slate-400', borderClass: 'border-white/10',
    primaryHex: '#E5A93B', accentHex: '#F59E0B', fontHeadingClass: 'font-sans tracking-tight uppercase', fontHint: 'Noir Modern',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T03_MINIMAL_WHITE', name: 'Minimal White', desc: 'Specialty Coffee, Pilates & Studio tối giản',
    layoutFamily: 'ZEN_MINIMAL', bgClass: 'bg-white', surfaceClass: 'bg-[#F8FAFC]', headerClass: 'bg-white/95',
    textClass: 'text-slate-900', mutedClass: 'text-slate-500', borderClass: 'border-slate-200',
    primaryHex: '#0F172A', accentHex: '#334155', fontHeadingClass: 'font-sans font-semibold tracking-tight', fontHint: 'Swiss Minimal',
    heroLayout: 'COMPACT_BANNER', photoRatioClass: 'aspect-square', cardRadiusClass: 'rounded-none', buttonRadiusClass: 'rounded-none', menuLayout: 'LIST', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T04_SCANDINAVIAN', name: 'Scandinavian', desc: 'Book Cafe, Villa gỗ sáng & Coworking',
    layoutFamily: 'ZEN_MINIMAL', bgClass: 'bg-[#F5F4F0]', surfaceClass: 'bg-white', headerClass: 'bg-[#F5F4F0]/95',
    textClass: 'text-[#232524]', mutedClass: 'text-stone-500', borderClass: 'border-stone-200/80',
    primaryHex: '#2F4858', accentHex: '#C2845A', fontHeadingClass: 'font-sans font-medium tracking-tight', fontHint: 'Nordic Clean',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T05_JAPANESE_ZEN', name: 'Japanese Zen', desc: 'Trà đạo, Omakase, Head Spa & Yoga',
    layoutFamily: 'ZEN_MINIMAL', bgClass: 'bg-[#F6F3ED]', surfaceClass: 'bg-[#FFFEFB]', headerClass: 'bg-[#F6F3ED]/95',
    textClass: 'text-[#27231E]', mutedClass: 'text-stone-500', borderClass: 'border-stone-200',
    primaryHex: '#3E4C3E', accentHex: '#8C6239', fontHeadingClass: 'font-serif font-normal tracking-wide', fontHint: 'Quiet Serif',
    heroLayout: 'FRAMED_ARCH', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-md', buttonRadiusClass: 'rounded-md', menuLayout: 'LIST', sectionSpacingClass: 'space-y-16',
  },
  {
    id: 'T06_KOREAN_PASTEL', name: 'Korean Pastel', desc: 'Tiệm bánh, Nail Studio & Coffee & Bakery',
    layoutFamily: 'MODERN_GRID', bgClass: 'bg-[#FCF7F7]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#31262A]', mutedClass: 'text-rose-950/60', borderClass: 'border-rose-100',
    primaryHex: '#B85D6E', accentHex: '#D98B96', fontHeadingClass: 'font-sans font-semibold tracking-tight', fontHint: 'Soft Rounded',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-square', cardRadiusClass: 'rounded-2xl', buttonRadiusClass: 'rounded-full', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T07_TROPICAL_GREEN', legacyId: 'T06_TROPICAL', name: 'Tropical Green', desc: 'Garden Coffee, Eco Resort & Glamping',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#F1F7F4]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#123328]', mutedClass: 'text-emerald-900/70', borderClass: 'border-emerald-100',
    primaryHex: '#059669', accentHex: '#EA580C', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Botanical Sans',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-2xl', buttonRadiusClass: 'rounded-xl', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T08_OCEAN_BLUE', legacyId: 'T03_OCEAN', name: 'Ocean Blue', desc: 'Beachfront Cafe, Hải sản, Resort & Tour đảo',
    layoutFamily: 'MODERN_GRID', bgClass: 'bg-[#F0F7FA]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#0E2A3B]', mutedClass: 'text-sky-900/70', borderClass: 'border-sky-100',
    primaryHex: '#0284C7', accentHex: '#0D9488', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Clean Coastal',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[16/10]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T09_MOUNTAIN_PINE', legacyId: 'T02_PINE', name: 'Mountain Pine', desc: 'Đà Lạt, Săn mây, Farmstay & Coffee',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#F3F6F1]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#1A2E22]', mutedClass: 'text-emerald-900/70', borderClass: 'border-emerald-900/10',
    primaryHex: '#1F4D36', accentHex: '#C26D27', fontHeadingClass: 'font-serif font-semibold tracking-tight', fontHint: 'Highland Serif',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T10_VINTAGE_COFFEE', name: 'Vintage Coffee', desc: 'Cà phê phin truyền thống, Rang xay & Acoustic',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#F7EFE6]', surfaceClass: 'bg-[#FFFDF9]', headerClass: 'bg-[#F7EFE6]/95',
    textClass: 'text-[#2D1E15]', mutedClass: 'text-amber-950/70', borderClass: 'border-amber-900/15',
    primaryHex: '#6F3B1F', accentHex: '#C26D27', fontHeadingClass: 'font-serif font-bold tracking-tight', fontHint: 'Roaster Serif',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-lg', buttonRadiusClass: 'rounded-md', menuLayout: 'LIST', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T11_INDUSTRIAL', legacyId: 'T08_MOBILITY', name: 'Industrial', desc: 'Espresso Bar, Xưởng rang, BBQ & Thuê xe',
    layoutFamily: 'BOLD_ATHLETIC', bgClass: 'bg-[#F3F4F6]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#111827]', mutedClass: 'text-slate-600', borderClass: 'border-slate-300',
    primaryHex: '#18181B', accentHex: '#EA580C', fontHeadingClass: 'font-sans font-extrabold uppercase tracking-tight', fontHint: 'Steel Grotesk',
    heroLayout: 'COMPACT_BANNER', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-md', buttonRadiusClass: 'rounded-md', menuLayout: 'LIST', sectionSpacingClass: 'space-y-10',
  },
  {
    id: 'T12_MODERN_URBAN', legacyId: 'T04_URBAN', name: 'Modern Urban', desc: 'Coworking Coffee, Boutique Hotel & Takeaway',
    layoutFamily: 'MODERN_GRID', bgClass: 'bg-[#F6F8FC]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#10233F]', mutedClass: 'text-slate-600', borderClass: 'border-slate-200',
    primaryHex: '#0066FF', accentHex: '#10233F', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Urban Neo',
    heroLayout: 'COMPACT_BANNER', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'GRID', sectionSpacingClass: 'space-y-10',
  },
  {
    id: 'T13_VIETNAMESE_HERITAGE', legacyId: 'T05_HERITAGE', name: 'Vietnamese Heritage', desc: 'Làng nghề, Hội An, Ẩm thực Việt & Đèn lồng',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#FBF5EC]', surfaceClass: 'bg-[#FFFDF8]', headerClass: 'bg-[#FBF5EC]/95',
    textClass: 'text-[#311F14]', mutedClass: 'text-amber-900/75', borderClass: 'border-amber-200',
    primaryHex: '#8C3B2B', accentHex: '#D97706', fontHeadingClass: 'font-serif font-bold tracking-tight', fontHint: 'Heritage Serif',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-lg', buttonRadiusClass: 'rounded-md', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-14',
  },
  {
    id: 'T14_INDOCHINE', name: 'Indochine', desc: 'Acoustic Coffee, Cocktail & Không gian Đông Dương',
    layoutFamily: 'EDITORIAL', bgClass: 'bg-[#F4F2EC]', surfaceClass: 'bg-[#FFFDF9]', headerClass: 'bg-[#F4F2EC]/95',
    textClass: 'text-[#1F2D27]', mutedClass: 'text-stone-600', borderClass: 'border-stone-300',
    primaryHex: '#1B4332', accentHex: '#B68A4C', fontHeadingClass: 'font-serif font-semibold tracking-normal', fontHint: 'Indochine Classic',
    heroLayout: 'FRAMED_ARCH', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-md', buttonRadiusClass: 'rounded-none', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-14',
  },
  {
    id: 'T15_ORGANIC_FARM', legacyId: 'T10_LOCAL', name: 'Organic Farm', desc: 'Nông trại cà phê, Thu hoạch & Spa thảo mộc',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#F6F8F2]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#24301E]', mutedClass: 'text-lime-950/65', borderClass: 'border-lime-900/15',
    primaryHex: '#3F6212', accentHex: '#B45309', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Organic Earth',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-2xl', buttonRadiusClass: 'rounded-xl', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T16_WELLNESS_BEIGE', legacyId: 'T09_RETREAT', name: 'Wellness Beige', desc: 'Day Spa, Herbal Therapy & Retreat yên tĩnh',
    layoutFamily: 'ZEN_MINIMAL', bgClass: 'bg-[#F7F3EE]', surfaceClass: 'bg-[#FFFCFA]', headerClass: 'bg-[#F7F3EE]/95',
    textClass: 'text-[#2C2520]', mutedClass: 'text-stone-500', borderClass: 'border-stone-200',
    primaryHex: '#6B5B53', accentHex: '#648E85', fontHeadingClass: 'font-serif font-medium tracking-tight', fontHint: 'Calm Botanical',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-full', menuLayout: 'LIST', sectionSpacingClass: 'space-y-14',
  },
  {
    id: 'T17_SPORT_DYNAMIC', legacyId: 'T07_ADVENTURE', name: 'Sport Dynamic', desc: 'Pickleball, Tennis, Cầu lông, Gym & Boxing',
    layoutFamily: 'BOLD_ATHLETIC', bgClass: 'bg-[#F2F5F9]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#0F172A]', mutedClass: 'text-slate-600', borderClass: 'border-slate-200',
    primaryHex: '#0284C7', accentHex: '#F97316', fontHeadingClass: 'font-sans font-black uppercase tracking-tight', fontHint: 'Athletic Bold',
    heroLayout: 'COMPACT_BANNER', photoRatioClass: 'aspect-[16/10]', cardRadiusClass: 'rounded-lg', buttonRadiusClass: 'rounded-md', menuLayout: 'GRID', sectionSpacingClass: 'space-y-10',
  },
  {
    id: 'T18_CREATIVE_COLORFUL', name: 'Creative Colorful', desc: 'Board Game, Studio sáng tạo & Workshop nghệ thuật',
    layoutFamily: 'MODERN_GRID', bgClass: 'bg-[#F8F7FF]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#1E1B4B]', mutedClass: 'text-indigo-950/65', borderClass: 'border-indigo-100',
    primaryHex: '#4F46E5', accentHex: '#E11D48', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Studio Play',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-square', cardRadiusClass: 'rounded-2xl', buttonRadiusClass: 'rounded-xl', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T19_FAMILY_FRIENDLY', name: 'Family Friendly', desc: 'Cà phê gia đình, Pet Cafe & Khu vui chơi trẻ em',
    layoutFamily: 'MODERN_GRID', bgClass: 'bg-[#FFFBF2]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#2D2A24]', mutedClass: 'text-stone-600', borderClass: 'border-amber-200/70',
    primaryHex: '#D97706', accentHex: '#0D9488', fontHeadingClass: 'font-sans font-bold tracking-tight', fontHint: 'Warm Friendly',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-2xl', buttonRadiusClass: 'rounded-full', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T20_ADVENTURE_OUTDOOR', name: 'Adventure Outdoor', desc: 'Camping, Trekking, Cà phê săn mây & Thể thao ngoài trời',
    layoutFamily: 'BOLD_ATHLETIC', bgClass: 'bg-[#F4F5F0]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#1F241C]', mutedClass: 'text-stone-600', borderClass: 'border-stone-300/80',
    primaryHex: '#365314', accentHex: '#EA580C', fontHeadingClass: 'font-sans font-extrabold tracking-tight', fontHint: 'Trail Rugged',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[16/10]', cardRadiusClass: 'rounded-lg', buttonRadiusClass: 'rounded-md', menuLayout: 'GRID', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T21_FINE_DINING', name: 'Fine Dining', desc: 'Tasting menu, Nhà hàng rượu vang & Đặt bàn VIP',
    layoutFamily: 'EDITORIAL', bgClass: 'bg-[#171413]', surfaceClass: 'bg-[#211D1B]', headerClass: 'bg-[#171413]/95',
    textClass: 'text-[#F5EFE6]', mutedClass: 'text-[#C2B6A6]', borderClass: 'border-white/10',
    primaryHex: '#C8A464', accentHex: '#9F1239', fontHeadingClass: 'font-serif font-normal tracking-wide', fontHint: 'Gastronomy Serif',
    heroLayout: 'FULL_BLEED', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-none', buttonRadiusClass: 'rounded-none', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-16',
  },
  {
    id: 'T22_STREET_FOOD', name: 'Street Food', desc: 'Lẩu, BBQ bình dân, Món đường phố & Food Court',
    layoutFamily: 'MARKET_LIST', bgClass: 'bg-[#FFF8F1]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#2B1912]', mutedClass: 'text-orange-950/70', borderClass: 'border-orange-200/80',
    primaryHex: '#C2410C', accentHex: '#B91C1C', fontHeadingClass: 'font-sans font-extrabold tracking-tight', fontHint: 'Vibrant Market',
    heroLayout: 'COMPACT_BANNER', photoRatioClass: 'aspect-square', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'LIST', sectionSpacingClass: 'space-y-8',
  },
  {
    id: 'T23_ARTISAN_CRAFT', name: 'Artisan Craft', desc: 'Gốm, Đan tre, Đồ da, Cửa hàng đặc sản & Workshop',
    layoutFamily: 'WARM_CRAFT', bgClass: 'bg-[#F8F4EE]', surfaceClass: 'bg-[#FFFDFB]', headerClass: 'bg-[#F8F4EE]/95',
    textClass: 'text-[#2B2118]', mutedClass: 'text-stone-600', borderClass: 'border-stone-200',
    primaryHex: '#7C4A2D', accentHex: '#0F766E', fontHeadingClass: 'font-serif font-semibold tracking-tight', fontHint: 'Maker Serif',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[4/3]', cardRadiusClass: 'rounded-xl', buttonRadiusClass: 'rounded-lg', menuLayout: 'EDITORIAL', sectionSpacingClass: 'space-y-12',
  },
  {
    id: 'T24_CONTEMPORARY_FASHION', name: 'Contemporary Fashion', desc: 'Hair Salon, Nail Studio, Makeup & Boutique thời trang',
    layoutFamily: 'EDITORIAL', bgClass: 'bg-[#F9F9F8]', surfaceClass: 'bg-white', headerClass: 'bg-white/95',
    textClass: 'text-[#18181B]', mutedClass: 'text-zinc-500', borderClass: 'border-zinc-200',
    primaryHex: '#18181B', accentHex: '#9D174D', fontHeadingClass: 'font-sans font-semibold tracking-[0.04em] uppercase', fontHint: 'Editorial Sans',
    heroLayout: 'SPLIT_EDITORIAL', photoRatioClass: 'aspect-[3/4]', cardRadiusClass: 'rounded-none', buttonRadiusClass: 'rounded-none', menuLayout: 'GRID', sectionSpacingClass: 'space-y-14',
  },
];

export function resolveStorefrontTheme(themeId?: string): StorefrontThemePreset {
  if (!themeId) return STOREFRONT_THEME_PRESETS[8]; // Mountain Pine default
  return (
    STOREFRONT_THEME_PRESETS.find((t) => t.id === themeId || t.legacyId === themeId) ??
    STOREFRONT_THEME_PRESETS[8]
  );
}
