import { HERO_ASSETS } from '../../config/brand';
import type { DemoDatabase, LocalizedText } from '../../types/domain';
import type { MarketplaceCategory, MarketplaceDatabase } from '../../types/marketplace';
import type {
  BookingMethodCode,
  IndustryCategoryConfig,
  KitchenStation,
  KitchenTicket,
  LoyaltyAccount,
  MarketplaceV13Database,
  OptionGroup,
  OperatingSchedule,
  ProductMaster,
  QrEntryPoint,
  RecurringBookingRule,
  ResourceAllocation,
  RestaurantTable,
  SavedCustomerPreference,
  ServicePackageBalance,
  ServiceUnit,
  ServiceUnitType,
  SharedExpenseAllocation,
  SharedResource,
  SharedResourceType,
  StorefrontBlock,
  StorefrontThemeId,
  TripItinerary,
  Venue,
  WorkshopSessionRecord,
} from '../../types/v13';
import { addDaysIso, todayIso } from '../../utils/date';

const loc = (vi: string, en: string, zh?: string, ja?: string): LocalizedText => ({
  vi,
  en,
  zh: zh ?? en,
  ja: ja ?? en,
});

const FULL_WEEK_SCHEDULE = (openTime = '07:00', closeTime = '22:00'): OperatingSchedule => ({
  openTime,
  closeTime,
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
});

export const STOREFRONT_BLOCK_CATALOG: { code: string; label: string; defaultEnabled: boolean; styleVariant: StorefrontBlock['styleVariant'] }[] = [
  { code: 'BL01', label: 'Hero Banner & Quick Action', defaultEnabled: true, styleVariant: 'BOLD' },
  { code: 'BL02', label: 'Smart Booking Bar', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL03', label: 'About & Story', defaultEnabled: true, styleVariant: 'MINIMAL' },
  { code: 'BL04', label: 'Venue Service Units', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL05', label: 'Featured Offerings', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL06', label: 'Coffee & Beverage Menu', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL07', label: 'Restaurant Signature Dishes', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL08', label: 'Interactive Table Map', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL09', label: 'Spa & Wellness Menu', defaultEnabled: true, styleVariant: 'MINIMAL' },
  { code: 'BL10', label: 'Workshop & Class Schedule', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL11', label: 'Accommodation Rooms', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL12', label: 'Farm & Nature Experiences', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL13', label: 'Sports Court Booking Matrix', defaultEnabled: false, styleVariant: 'DEFAULT' },
  { code: 'BL14', label: 'Retail & Gift Shop', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL15', label: 'Combos & Bundles', defaultEnabled: true, styleVariant: 'BOLD' },
  { code: 'BL16', label: 'Daily Deals & Vouchers', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL17', label: 'Photo Gallery', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL18', label: 'Short Video Stories', defaultEnabled: false, styleVariant: 'GRID' },
  { code: 'BL19', label: 'Verified Reviews', defaultEnabled: true, styleVariant: 'MINIMAL' },
  { code: 'BL20', label: 'Artisans & Therapists Team', defaultEnabled: false, styleVariant: 'GRID' },
  { code: 'BL21', label: 'Loyalty & Membership Perks', defaultEnabled: true, styleVariant: 'BOLD' },
  { code: 'BL22', label: 'QR Fast Ordering Banner', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL23', label: 'Events & Private Hire', defaultEnabled: false, styleVariant: 'MINIMAL' },
  { code: 'BL24', label: 'Motorbike & Mobility Add-on', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL25', label: 'Cross-Selling Partner Picks', defaultEnabled: true, styleVariant: 'GRID' },
  { code: 'BL26', label: 'Location & Opening Hours', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL27', label: 'Policies & Cancellation', defaultEnabled: true, styleVariant: 'MINIMAL' },
  { code: 'BL28', label: 'FAQ Accordion', defaultEnabled: false, styleVariant: 'MINIMAL' },
  { code: 'BL29', label: 'Direct Contact & Hotline', defaultEnabled: true, styleVariant: 'DEFAULT' },
  { code: 'BL30', label: 'Sticky Mobile Booking Bar', defaultEnabled: true, styleVariant: 'BOLD' },
];

export function createDefaultStorefrontBlocks(): StorefrontBlock[] {
  return STOREFRONT_BLOCK_CATALOG.map((b, i) => ({
    id: `blk-${b.code.toLowerCase()}`,
    code: b.code,
    label: b.label,
    enabled: b.defaultEnabled,
    order: i + 1,
    styleVariant: b.styleVariant,
  }));
}

export const STOREFRONT_THEMES: {
  id: StorefrontThemeId;
  name: string;
  desc: string;
  bgClass: string;
  surfaceClass: string;
  textClass: string;
  mutedClass: string;
  primaryHex: string;
  accentHex: string;
  fontHint: string;
}[] = [
  { id: 'T01_ROYAL', name: 'Royal Luxury', desc: 'Khách sạn 5 sao & Fine Dining', bgClass: 'bg-[#FAF8F5]', surfaceClass: 'bg-white', textClass: 'text-[#1C1917]', mutedClass: 'text-stone-600', primaryHex: '#1C1917', accentHex: '#B45309', fontHint: 'Editorial Serif' },
  { id: 'T02_PINE', name: 'Pine & Highland', desc: 'Đà Lạt, Farmstay & Coffee', bgClass: 'bg-[#F4F7F2]', surfaceClass: 'bg-white', textClass: 'text-[#1A2E22]', mutedClass: 'text-emerald-800/70', primaryHex: '#1F4D36', accentHex: '#C26D27', fontHint: 'Warm Botanical' },
  { id: 'T03_OCEAN', name: 'Ocean Breeze', desc: 'Resort biển, Nha Trang & Phú Quốc', bgClass: 'bg-[#F1F8FA]', surfaceClass: 'bg-white', textClass: 'text-[#0E2A3B]', mutedClass: 'text-sky-900/70', primaryHex: '#0284C7', accentHex: '#0D9488', fontHint: 'Clean Coastal' },
  { id: 'T04_URBAN', name: 'Urban Modern', desc: 'Boutique hotel & Café đô thị', bgClass: 'bg-[#F6F8FC]', surfaceClass: 'bg-white', textClass: 'text-[#10233F]', mutedClass: 'text-slate-600', primaryHex: '#0066FF', accentHex: '#10233F', fontHint: 'Sharp Geometric' },
  { id: 'T05_HERITAGE', name: 'Heritage Lantern', desc: 'Hội An, Huế & Văn hóa', bgClass: 'bg-[#FBF6EE]', surfaceClass: 'bg-[#FFFDF9]', textClass: 'text-[#2F1E14]', mutedClass: 'text-amber-900/70', primaryHex: '#8C3B2B', accentHex: '#D97706', fontHint: 'Classic Craft' },
  { id: 'T06_TROPICAL', name: 'Tropical Escape', desc: 'Glamping, Bungalow & Farm', bgClass: 'bg-[#F2FAF6]', surfaceClass: 'bg-white', textClass: 'text-[#123328]', mutedClass: 'text-teal-900/70', primaryHex: '#059669', accentHex: '#EA580C', fontHint: 'Bright Organic' },
  { id: 'T07_ADVENTURE', name: 'Adventure Pulse', desc: 'Tour khám phá & Thể thao', bgClass: 'bg-[#F4F5F7]', surfaceClass: 'bg-white', textClass: 'text-[#111827]', mutedClass: 'text-slate-600', primaryHex: '#EA580C', accentHex: '#111827', fontHint: 'Bold Condensed' },
  { id: 'T08_MOBILITY', name: 'Mobility Fleet', desc: 'Thuê xe máy, ô tô & Đưa đón', bgClass: 'bg-[#F3F6FA]', surfaceClass: 'bg-white', textClass: 'text-[#0F172A]', mutedClass: 'text-slate-600', primaryHex: '#0F172A', accentHex: '#0066FF', fontHint: 'Crisp Industrial' },
  { id: 'T09_RETREAT', name: 'Calm Retreat', desc: 'Spa, Yoga & Trị liệu', bgClass: 'bg-[#F7F4F1]', surfaceClass: 'bg-[#FFFCFA]', textClass: 'text-[#2C2520]', mutedClass: 'text-stone-500', primaryHex: '#6B5B53', accentHex: '#84A59D', fontHint: 'Soft Zen' },
  { id: 'T10_LOCAL', name: 'Local Market', desc: 'Đặc sản, Quà tặng & Thủ công', bgClass: 'bg-[#FAF5F0]', surfaceClass: 'bg-white', textClass: 'text-[#291F18]', mutedClass: 'text-stone-600', primaryHex: '#B45309', accentHex: '#0F766E', fontHint: 'Friendly Craft' },
];

export function generateV13Seed(pmsDb: DemoDatabase, mkt: MarketplaceDatabase): MarketplaceV13Database {
  const today = todayIso();
  const nowIso = new Date().toISOString();
  const orgId = pmsDb.organizations[0]?.id ?? 'org-1';
  const companyId = pmsDb.companies[0]?.id ?? 'co-1';
  const branchId = pmsDb.properties[0]?.id ?? 'br-1';
  const pmsPartner = mkt.partners.find((p) => p.propertyId) ?? mkt.partners[0];
  const destDalat = mkt.destinations.find((d) => d.slug.includes('da-lat'))?.id ?? 'dest-2';
  const destNhatrang = mkt.destinations.find((d) => d.slug.includes('nha-trang'))?.id ?? 'dest-5';
  const destPhuquoc = mkt.destinations.find((d) => d.slug.includes('phu-quoc'))?.id ?? 'dest-1';
  const destHoian = mkt.destinations.find((d) => d.slug.includes('hoi-an'))?.id ?? 'dest-4';
  const destDanang = mkt.destinations.find((d) => d.slug.includes('da-nang'))?.id ?? 'dest-3';
  const foodPartner = mkt.partners.find((p) => p.categories.includes('COFFEE') || p.categories.includes('RESTAURANT')) ?? pmsPartner;
  const spaPartner = mkt.partners.find((p) => p.categories.includes('SPA')) ?? pmsPartner;
  const motoPartner = mkt.partners.find((p) => p.categories.includes('MOTORBIKE')) ?? pmsPartner;

  // 1. 5 Multi-Service Venues
  const venues: Venue[] = [
    {
      id: 'venue-roar-farm',
      organizationId: orgId,
      companyId,
      brandId: 'brand-roar',
      branchId,
      partnerId: foodPartner.id,
      propertyId: pmsPartner.propertyId,
      slug: 'roar-farm',
      name: 'ROAR Coffee & Experience Farm',
      localizedName: loc('ROAR Coffee & Experience Farm', 'ROAR Coffee & Experience Farm', 'ROAR 咖啡体验农场', 'ROAR コーヒー＆体験ファーム'),
      description: 'Tổ hợp cà phê rang xay thủ công, nông trại hữu cơ, nhà hàng bếp củi, workshop, spa thảo mộc, yoga, lưu trú gỗ thông và thuê xe khám phá Đà Lạt.',
      localizedDescription: loc(
        'Tổ hợp 12 dịch vụ giữa rừng thông Đà Lạt: Coffee, Restaurant, Farm, Workshop, Spa, Yoga, Stay, Camping, Retail, Event Space, Photography và Thuê xe.',
        'A 12-unit lifestyle farm in Da Lat pine hills: Coffee, Dining, Farm, Workshop, Spa, Yoga, Stay, Camping, Retail, Events, Photography & Motorbike rental.',
      ),
      destinationId: destDalat,
      city: 'Đà Lạt',
      address: 'Đồi Thông 18, Phường 11, TP. Đà Lạt, Lâm Đồng',
      latitude: 11.9482,
      longitude: 108.4721,
      phone: '0263 398 1212',
      email: 'hello@roarfarm.demo',
      coverImage: HERO_ASSETS.rideDaLat,
      gallery: [HERO_ASSETS.rideDaLat, HERO_ASSETS.centralHotel, HERO_ASSETS.tourHoiAn, HERO_ASSETS.marketplaceHero],
      themeId: 'T02_PINE',
      primaryColor: '#1F4D36',
      accentColor: '#C26D27',
      operatingSchedule: FULL_WEEK_SCHEDULE('06:30', '22:00'),
      isDemoConcept: true,
      published: true,
      rating: 4.9,
      reviewCount: 428,
      tags: ['Đà Lạt', 'Multi-Service', 'Farm-to-Cup', 'Pet Friendly', 'QR Order'],
      blocks: createDefaultStorefrontBlocks(),
      version: 1,
      updatedAt: nowIso,
    },
    {
      id: 'venue-azure-nha-trang',
      organizationId: orgId,
      companyId,
      brandId: 'brand-azure',
      branchId,
      partnerId: pmsPartner.id,
      propertyId: pmsDb.properties[0]?.id,
      slug: 'azure-bay-retreat',
      name: 'Azure Bay Resort & Sports Club',
      localizedName: loc('Azure Bay Resort & Sports Club', 'Azure Bay Resort & Sports Club'),
      description: 'Khu nghỉ dưỡng ven biển kết hợp nhà hàng hải sản, spa đá nóng, sân pickleball/tennis và bến tour đảo.',
      localizedDescription: loc('Nghỉ dưỡng biển, thể thao và chăm sóc sức khỏe tại Nha Trang.', 'Beach resort, racquet sports & wellness club in Nha Trang.'),
      destinationId: destNhatrang,
      city: 'Nha Trang',
      address: '88 Trần Phú, Lộc Thọ, Nha Trang',
      latitude: 12.2388,
      longitude: 109.1967,
      phone: '0258 388 4545',
      email: 'stay@azurebay.demo',
      coverImage: HERO_ASSETS.oceanResort,
      gallery: [HERO_ASSETS.oceanResort, HERO_ASSETS.marketplaceHero],
      themeId: 'T03_OCEAN',
      primaryColor: '#0284C7',
      accentColor: '#0D9488',
      operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '23:00'),
      isDemoConcept: true,
      published: true,
      rating: 4.8,
      reviewCount: 312,
      tags: ['Nha Trang', 'Beachfront', 'Pickleball', 'Spa'],
      blocks: createDefaultStorefrontBlocks(),
      version: 1,
      updatedAt: nowIso,
    },
    {
      id: 'venue-lantern-hoian',
      organizationId: orgId,
      companyId,
      brandId: 'brand-lantern',
      branchId,
      partnerId: spaPartner.id,
      slug: 'lantern-house-hoian',
      name: 'Lantern House Heritage & Craft',
      localizedName: loc('Lantern House Heritage & Craft', 'Lantern House Heritage & Craft'),
      description: 'Không gian di sản Hội An với trà chiều, workshop làm đèn lồng/gốm, ẩm thực miền Trung và boutique shop.',
      localizedDescription: loc('Ẩm thực, trà chiều, workshop thủ công và cửa hàng đặc sản tại phố cổ Hội An.', 'Heritage dining, craft workshops, tea house and artisan retail in Hoi An.'),
      destinationId: destHoian,
      city: 'Hội An',
      address: '24 Nguyễn Thái Học, Minh An, Hội An',
      latitude: 15.8778,
      longitude: 108.3282,
      phone: '0235 391 6688',
      email: 'craft@lanternhouse.demo',
      coverImage: HERO_ASSETS.tourHoiAn,
      gallery: [HERO_ASSETS.tourHoiAn, HERO_ASSETS.centralHotel],
      themeId: 'T05_HERITAGE',
      primaryColor: '#8C3B2B',
      accentColor: '#D97706',
      operatingSchedule: FULL_WEEK_SCHEDULE('07:30', '21:30'),
      isDemoConcept: true,
      published: true,
      rating: 4.9,
      reviewCount: 196,
      tags: ['Hội An', 'Workshop', 'Heritage', 'Retail'],
      blocks: createDefaultStorefrontBlocks(),
      version: 1,
      updatedAt: nowIso,
    },
    {
      id: 'venue-sunset-phuquoc',
      organizationId: orgId,
      companyId,
      brandId: 'brand-sunset',
      branchId,
      partnerId: pmsPartner.id,
      slug: 'sunset-pearl-phuquoc',
      name: 'Sunset Pearl Beach House',
      localizedName: loc('Sunset Pearl Beach House', 'Sunset Pearl Beach House'),
      description: 'Tổ hợp villa hoàng hôn Phú Quốc tích hợp beach bar, lặn ngắm san hô, đưa đón sân bay và thuê xe.',
      localizedDescription: loc('Villa biển, cocktail hoàng hôn và tour đảo tại Phú Quốc.', 'Sunset villas, beach dining and island tours in Phu Quoc.'),
      destinationId: destPhuquoc,
      city: 'Phú Quốc',
      address: 'Bãi Trường, Dương Tơ, Phú Quốc',
      latitude: 10.1712,
      longitude: 103.9721,
      phone: '0297 399 7788',
      email: 'hi@sunsetpearl.demo',
      coverImage: HERO_ASSETS.marketplaceHero,
      gallery: [HERO_ASSETS.marketplaceHero, HERO_ASSETS.oceanResort],
      themeId: 'T06_TROPICAL',
      primaryColor: '#059669',
      accentColor: '#EA580C',
      operatingSchedule: FULL_WEEK_SCHEDULE('06:30', '23:30'),
      isDemoConcept: true,
      published: true,
      rating: 4.7,
      reviewCount: 245,
      tags: ['Phú Quốc', 'Sunset Bar', 'Villa', 'Snorkeling'],
      blocks: createDefaultStorefrontBlocks(),
      version: 1,
      updatedAt: nowIso,
    },
    {
      id: 'venue-metro-danang',
      organizationId: orgId,
      companyId,
      brandId: 'brand-metro',
      branchId,
      partnerId: motoPartner.id,
      slug: 'han-river-hub-danang',
      name: 'Han River Urban Hub',
      localizedName: loc('Han River Urban Hub', 'Han River Urban Hub'),
      description: 'Trung tâm dịch vụ đô thị Đà Nẵng gồm Specialty Coffee, Coworking Event Space, Thuê xe máy/ô tô & Gym/Pickleball.',
      localizedDescription: loc('Cà phê đặc sản, phòng họp, sân thể thao và đội xe tại trung tâm Đà Nẵng.', 'Specialty coffee, coworking rooms, sports courts & mobility hub in Da Nang.'),
      destinationId: destDanang,
      city: 'Đà Nẵng',
      address: '112 Bạch Đằng, Hải Châu, Đà Nẵng',
      latitude: 16.0678,
      longitude: 108.2238,
      phone: '0236 365 9090',
      email: 'desk@hanriverhub.demo',
      coverImage: HERO_ASSETS.centralHotel,
      gallery: [HERO_ASSETS.centralHotel, HERO_ASSETS.loginHero],
      themeId: 'T04_URBAN',
      primaryColor: '#0066FF',
      accentColor: '#10233F',
      operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:30'),
      isDemoConcept: true,
      published: true,
      rating: 4.8,
      reviewCount: 164,
      tags: ['Đà Nẵng', 'Coffee', 'Mobility', 'Sports'],
      blocks: createDefaultStorefrontBlocks(),
      version: 1,
      updatedAt: nowIso,
    },
  ];

  // Helper to construct ServiceUnit
  const makeUnit = (
    id: string,
    venueId: string,
    partnerId: string,
    code: string,
    slug: string,
    unitType: ServiceUnitType,
    category: MarketplaceCategory,
    name: string,
    imageUrl: string,
    bookingMethods: BookingMethodCode[],
    openTime: string,
    closeTime: string,
    sharedResourceIds: string[],
    staffIds: string[],
    monthlyTarget: number,
  ): ServiceUnit => ({
    id,
    venueId,
    partnerId,
    code,
    slug,
    unitType,
    category,
    name,
    localizedName: loc(name, name),
    description: `${name} vận hành trực tiếp hoặc liên kết chuẩn hóa trong hệ sinh thái NTrip Pro.`,
    imageUrl,
    operatorType: code === 'UNIT12' ? 'EXTERNAL_SUPPLIER' : 'VENUE_OWNER',
    bookingMethods,
    operatingSchedule: FULL_WEEK_SCHEDULE(openTime, closeTime),
    revenueCenterId: `rc-${id}`,
    costCenterId: `cc-${id}`,
    qrCodeToken: `QR-${code}-${venueId.slice(-6).toUpperCase()}`,
    active: true,
    acceptingBookings: true,
    cancellationPolicy: 'Miễn phí hủy trước 24 giờ cho dịch vụ đặt trước.',
    staffIds,
    sharedResourceIds,
    targetMonthlyRevenueVnd: monthlyTarget,
    allocatedExpenseBudgetVnd: Math.round(monthlyTarget * 0.42),
  });

  // 2. 22 Service Units (ROAR Farm UNIT01..UNIT12 + 10 units across other 4 venues)
  const serviceUnits: ServiceUnit[] = [
    makeUnit('su-roar-01', 'venue-roar-farm', foodPartner.id, 'UNIT01', 'coffee', 'COFFEE', 'COFFEE', 'ROAR Roastery & Coffee', HERO_ASSETS.rideDaLat, ['BM07_QUANTITY_BASED', 'BM03_TIME_SLOT'], '06:30', '21:30', [], ['res-staff-barista-1'], 280_000_000),
    makeUnit('su-roar-02', 'venue-roar-farm', foodPartner.id, 'UNIT02', 'restaurant', 'RESTAURANT', 'RESTAURANT', 'ROAR Woodfire Restaurant', HERO_ASSETS.centralHotel, ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'], '10:30', '22:00', ['res-table-pool'], ['res-staff-chef-1'], 360_000_000),
    makeUnit('su-roar-03', 'venue-roar-farm', foodPartner.id, 'UNIT03', 'farm', 'FARM', 'EXPERIENCE', 'ROAR Organic Farm Tour', HERO_ASSETS.rideDaLat, ['BM06_TICKET_BASED', 'BM04_SEAT_BASED'], '07:30', '17:00', ['res-outdoor-lawn'], ['res-staff-guide-1'], 95_000_000),
    makeUnit('su-roar-04', 'venue-roar-farm', foodPartner.id, 'UNIT04', 'workshop', 'WORKSHOP', 'EXPERIENCE', 'ROAR Coffee & Craft Workshop', HERO_ASSETS.tourHoiAn, ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION'], '08:30', '18:00', ['res-hall-multi'], ['res-staff-artisan-1'], 120_000_000),
    makeUnit('su-roar-05', 'venue-roar-farm', spaPartner.id, 'UNIT05', 'spa', 'SPA', 'SPA', 'ROAR Pine Herbal Spa', HERO_ASSETS.oceanResort, ['BM09_APPOINTMENT_BASED', 'BM11_PACKAGE_BASED'], '09:00', '21:00', ['res-spa-bed-1', 'res-spa-bed-2', 'res-spa-room-couple'], ['res-staff-therapist-1', 'res-staff-therapist-2'], 180_000_000),
    makeUnit('su-roar-06', 'venue-roar-farm', spaPartner.id, 'UNIT06', 'yoga', 'YOGA', 'EXPERIENCE', 'ROAR Morning Yoga Studio', HERO_ASSETS.rideDaLat, ['BM03_TIME_SLOT', 'BM10_MULTI_SESSION', 'BM11_PACKAGE_BASED'], '06:00', '19:00', ['res-hall-multi'], ['res-staff-yoga-1'], 75_000_000),
    makeUnit('su-roar-07', 'venue-roar-farm', pmsPartner.id, 'UNIT07', 'stay', 'STAY', 'STAY', 'ROAR Pine Cabins & Stay', HERO_ASSETS.loginHero, ['BM01_NIGHT_BASED', 'BM11_PACKAGE_BASED'], '00:00', '23:59', [], [], 420_000_000),
    makeUnit('su-roar-08', 'venue-roar-farm', pmsPartner.id, 'UNIT08', 'camping', 'CAMPING', 'STAY', 'ROAR Glamping & Campfire', HERO_ASSETS.rideDaLat, ['BM01_NIGHT_BASED', 'BM06_TICKET_BASED'], '14:00', '23:00', ['res-outdoor-lawn'], [], 110_000_000),
    makeUnit('su-roar-09', 'venue-roar-farm', foodPartner.id, 'UNIT09', 'shop', 'RETAIL', 'SHOPPING', 'ROAR Beans & Artisan Shop', HERO_ASSETS.tourHoiAn, ['BM07_QUANTITY_BASED'], '07:00', '21:00', [], [], 145_000_000),
    makeUnit('su-roar-10', 'venue-roar-farm', pmsPartner.id, 'UNIT10', 'events', 'EVENT_SPACE', 'EXPERIENCE', 'ROAR Event & Meeting Hall', HERO_ASSETS.centralHotel, ['BM08_RESOURCE_BASED', 'BM12_REQUEST_QUOTE'], '08:00', '22:00', ['res-hall-multi', 'res-projector-1'], [], 160_000_000),
    makeUnit('su-roar-11', 'venue-roar-farm', foodPartner.id, 'UNIT11', 'photography', 'PHOTOGRAPHY', 'EXPERIENCE', 'ROAR Photo & Concept Studio', HERO_ASSETS.marketplaceHero, ['BM09_APPOINTMENT_BASED', 'BM03_TIME_SLOT'], '07:00', '18:00', ['res-outdoor-lawn'], ['res-staff-photo-1'], 85_000_000),
    makeUnit('su-roar-12', 'venue-roar-farm', motoPartner.id, 'UNIT12', 'motorbike', 'MOTORBIKE', 'MOTORBIKE', 'ROAR Partner Motorbike Rental', HERO_ASSETS.rideDaLat, ['BM02_DURATION_BASED'], '07:00', '20:00', [], [], 90_000_000),
    // Azure Bay Nha Trang
    makeUnit('su-az-01', 'venue-azure-nha-trang', pmsPartner.id, 'AZ01', 'stay', 'STAY', 'STAY', 'Azure Sea Suites', HERO_ASSETS.oceanResort, ['BM01_NIGHT_BASED'], '00:00', '23:59', [], [], 650_000_000),
    makeUnit('su-az-02', 'venue-azure-nha-trang', foodPartner.id, 'AZ02', 'restaurant', 'RESTAURANT', 'RESTAURANT', 'Azure Seafood Terrace', HERO_ASSETS.marketplaceHero, ['BM05_TABLE_BASED'], '11:00', '22:30', [], ['res-staff-chef-1'], 320_000_000),
    makeUnit('su-az-03', 'venue-azure-nha-trang', spaPartner.id, 'AZ03', 'spa', 'SPA', 'SPA', 'Azure Ocean Spa', HERO_ASSETS.oceanResort, ['BM09_APPOINTMENT_BASED'], '09:00', '21:30', ['res-spa-bed-1'], ['res-staff-therapist-1'], 210_000_000),
    makeUnit('su-az-04', 'venue-azure-nha-trang', pmsPartner.id, 'AZ04', 'sports', 'SPORTS', 'EXPERIENCE', 'Azure Pickleball & Tennis Club', HERO_ASSETS.centralHotel, ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT'], '06:00', '22:00', ['res-court-pb-1', 'res-court-pb-2', 'res-court-tn-1'], [], 140_000_000),
    // Lantern House Hoi An
    makeUnit('su-lh-01', 'venue-lantern-hoian', foodPartner.id, 'LH01', 'coffee', 'COFFEE', 'COFFEE', 'Lantern Tea & Coffee House', HERO_ASSETS.tourHoiAn, ['BM07_QUANTITY_BASED'], '07:30', '21:00', [], ['res-staff-barista-1'], 135_000_000),
    makeUnit('su-lh-02', 'venue-lantern-hoian', spaPartner.id, 'LH02', 'workshop', 'WORKSHOP', 'EXPERIENCE', 'Lantern & Ceramic Craft Studio', HERO_ASSETS.tourHoiAn, ['BM04_SEAT_BASED'], '09:00', '18:00', [], ['res-staff-artisan-1'], 115_000_000),
    makeUnit('su-lh-03', 'venue-lantern-hoian', foodPartner.id, 'LH03', 'shop', 'RETAIL', 'SHOPPING', 'Hoi An Artisan Gift Shop', HERO_ASSETS.centralHotel, ['BM07_QUANTITY_BASED'], '08:00', '21:30', [], [], 95_000_000),
    // Sunset Pearl Phu Quoc
    makeUnit('su-sp-01', 'venue-sunset-phuquoc', pmsPartner.id, 'SP01', 'stay', 'STAY', 'STAY', 'Sunset Pearl Villas', HERO_ASSETS.oceanResort, ['BM01_NIGHT_BASED'], '00:00', '23:59', [], [], 780_000_000),
    makeUnit('su-sp-02', 'venue-sunset-phuquoc', foodPartner.id, 'SP02', 'restaurant', 'RESTAURANT', 'RESTAURANT', 'Pearl Sunset Grill & Bar', HERO_ASSETS.marketplaceHero, ['BM05_TABLE_BASED'], '16:00', '23:30', [], [], 290_000_000),
    // Han River Hub Da Nang
    makeUnit('su-hr-01', 'venue-metro-danang', motoPartner.id, 'HR01', 'sports', 'SPORTS', 'EXPERIENCE', 'Han River Rooftop Pickleball', HERO_ASSETS.centralHotel, ['BM08_RESOURCE_BASED'], '06:00', '22:00', ['res-court-pb-3', 'res-court-bd-1'], [], 130_000_000),
    makeUnit('su-hr-02', 'venue-metro-danang', foodPartner.id, 'HR02', 'coffee', 'COFFEE', 'COFFEE', 'Han Specialty Roasters', HERO_ASSETS.loginHero, ['BM07_QUANTITY_BASED'], '06:30', '21:00', [], [], 185_000_000),
  ];

  // 3. 20 Option Groups (incl. ROAR Vietnamese Iced Milk Coffee incompatibilities)
  const optionGroups: OptionGroup[] = [
    {
      id: 'og-coffee-brew',
      name: 'Phương pháp pha',
      localizedName: loc('Phương pháp pha', 'Brewing Style', '冲泡方式', '抽出方法'),
      required: true,
      multiSelect: false,
      minSelect: 1,
      maxSelect: 1,
      displayOrder: 1,
      values: [
        { id: 'ov-brew-phin', label: 'Phin truyền thống', localizedLabel: loc('Phin truyền thống', 'Traditional Phin'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: 'ov-brew-esp', label: 'Espresso máy', localizedLabel: loc('Espresso máy', 'Espresso Machine'), priceDeltaVnd: 5000, available: true },
        { id: 'ov-brew-cold', label: 'Ủ lạnh 18h', localizedLabel: loc('Ủ lạnh 18h', 'Cold Brew 18h'), priceDeltaVnd: 10000, available: true },
      ],
    },
    {
      id: 'og-coffee-temp',
      name: 'Nhiệt độ & Đá',
      localizedName: loc('Nhiệt độ & Đá', 'Temp & Ice', '温度与冰量', '温度と氷'),
      required: true,
      multiSelect: false,
      minSelect: 1,
      maxSelect: 1,
      displayOrder: 2,
      values: [
        { id: 'ov-temp-hot', label: 'Nóng', localizedLabel: loc('Nóng', 'Hot', '热', 'ホット'), priceDeltaVnd: 0, available: true },
        { id: 'ov-temp-normal-ice', label: 'Đá vừa', localizedLabel: loc('Đá vừa', 'Regular Ice'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: 'ov-temp-less-ice', label: 'Ít đá', localizedLabel: loc('Ít đá', 'Less Ice'), priceDeltaVnd: 0, available: true },
        { id: 'ov-temp-extra-ice', label: 'Nhiều đá', localizedLabel: loc('Nhiều đá', 'Extra Ice'), priceDeltaVnd: 0, available: true },
      ],
      incompatibleValueIds: {
        'ov-temp-hot': ['ov-temp-extra-ice', 'ov-ice-extra'],
      },
    },
    {
      id: 'og-coffee-strength',
      name: 'Độ đậm cà phê',
      localizedName: loc('Độ đậm', 'Coffee Strength'),
      required: true,
      multiSelect: false,
      minSelect: 1,
      maxSelect: 1,
      displayOrder: 3,
      values: [
        { id: 'ov-str-light', label: 'Nhẹ dịu', localizedLabel: loc('Nhẹ dịu', 'Mild'), priceDeltaVnd: 0, available: true },
        { id: 'ov-str-med', label: 'Cân bằng', localizedLabel: loc('Cân bằng', 'Balanced'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: 'ov-str-bold', label: 'Đậm Đà Lạt', localizedLabel: loc('Đậm Đà Lạt', 'Bold'), priceDeltaVnd: 0, available: true },
      ],
    },
    {
      id: 'og-coffee-sweet',
      name: 'Độ ngọt',
      localizedName: loc('Độ ngọt', 'Sweetness'),
      required: true,
      multiSelect: false,
      minSelect: 1,
      maxSelect: 1,
      displayOrder: 4,
      values: [
        { id: 'ov-sw-0', label: '0% Không đường', localizedLabel: loc('0% Không đường', '0% Unsweetened'), priceDeltaVnd: 0, available: true },
        { id: 'ov-sw-30', label: '30% Ít ngọt', localizedLabel: loc('30% Ít ngọt', '30% Light'), priceDeltaVnd: 0, available: true },
        { id: 'ov-sw-50', label: '50% Vừa', localizedLabel: loc('50% Vừa', '50% Regular'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: 'ov-sw-100', label: '100% Ngọt truyền thống', localizedLabel: loc('100% Truyền thống', '100% Classic'), priceDeltaVnd: 0, available: true },
      ],
    },
    {
      id: 'og-coffee-size',
      name: 'Kích cỡ ly',
      localizedName: loc('Kích cỡ', 'Cup Size'),
      required: true,
      multiSelect: false,
      minSelect: 1,
      maxSelect: 1,
      displayOrder: 5,
      values: [
        { id: 'ov-size-m', label: 'Size M (350ml)', localizedLabel: loc('Size M', 'Medium'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: 'ov-size-l', label: 'Size L (500ml)', localizedLabel: loc('Size L (+10k)', 'Large (+10k)'), priceDeltaVnd: 10000, available: true },
      ],
    },
    {
      id: 'og-coffee-addon',
      name: 'Topping & Add-on',
      localizedName: loc('Topping & Add-on', 'Add-ons'),
      required: false,
      multiSelect: true,
      minSelect: 0,
      maxSelect: 3,
      displayOrder: 6,
      values: [
        { id: 'ov-add-esp', label: 'Thêm Espresso shot', localizedLabel: loc('Extra Espresso (+15k)', 'Extra Espresso (+15k)'), priceDeltaVnd: 15000, available: true },
        { id: 'ov-add-oat', label: 'Đổi sữa yến mạch Oatside', localizedLabel: loc('Sữa yến mạch (+12k)', 'Oat Milk (+12k)'), priceDeltaVnd: 12000, available: true },
        { id: 'ov-add-cream', label: 'Kem muối Đà Lạt', localizedLabel: loc('Kem muối (+10k)', 'Sea Salt Cream (+10k)'), priceDeltaVnd: 10000, available: true },
        { id: 'ov-ice-extra', label: 'Ly đá riêng (Extra Ice)', localizedLabel: loc('Extra Ice', 'Extra Ice'), priceDeltaVnd: 0, available: true },
      ],
    },
    ...Array.from({ length: 14 }, (_, i): OptionGroup => ({
      id: `og-extra-${i + 7}`,
      name: [
        'Mức độ cay', 'Độ chín steak', 'Loại sốt kèm', 'Khẩu phần', 'Dầu massage thảo mộc',
        'Lực tay trị liệu', 'Phòng trị liệu', 'Khối lượng rang', 'Độ xay cà phê', 'Màu sắc túi quà',
        'Gói thiệp viết tay', 'Mức đường trà trái cây', 'Loại sữa hạt', 'Thời lượng chụp ảnh',
      ][i],
      localizedName: loc(
        ['Mức độ cay', 'Độ chín steak', 'Loại sốt kèm', 'Khẩu phần', 'Dầu massage thảo mộc', 'Lực tay trị liệu', 'Phòng trị liệu', 'Khối lượng rang', 'Độ xay cà phê', 'Màu sắc túi quà', 'Gói thiệp viết tay', 'Mức đường trà', 'Loại sữa hạt', 'Thời lượng chụp'][i],
        ['Spice Level', 'Doneness', 'Dipping Sauce', 'Portion', 'Essential Oil', 'Pressure', 'Room Type', 'Roast Weight', 'Grind Size', 'Gift Bag Color', 'Greeting Card', 'Tea Sweetness', 'Milk Type', 'Shoot Duration'][i],
      ),
      required: i < 4,
      multiSelect: false,
      minSelect: i < 4 ? 1 : 0,
      maxSelect: 1,
      displayOrder: i + 7,
      values: [
        { id: `ov-ex-${i}-1`, label: 'Tiêu chuẩn', localizedLabel: loc('Tiêu chuẩn', 'Standard'), priceDeltaVnd: 0, available: true, isDefault: true },
        { id: `ov-ex-${i}-2`, label: 'Nâng cấp đặc biệt', localizedLabel: loc('Nâng cấp (+25k)', 'Upgrade (+25k)'), priceDeltaVnd: 25000, available: true },
      ],
    })),
  ];

  // 4. 88 Products across Coffee, Food, Spa (15+), Workshop (15+), Sports (10+), Retail (15+), Packages
  const products: ProductMaster[] = [];
  const pushProduct = (
    id: string,
    venueId: string,
    serviceUnitId: string,
    menuSection: string,
    category: MarketplaceCategory,
    name: string,
    productType: ProductMaster['productType'],
    priceVnd: number,
    imageUrl: string,
    opts?: Partial<ProductMaster>,
  ) => {
    products.push({
      id,
      sku: id.toUpperCase(),
      venueId,
      serviceUnitId,
      menuSection,
      category,
      name,
      localizedName: loc(name, name),
      description: `${name} — phục vụ chuẩn chất lượng NTrip Pro v1.3.0 tại cơ sở.`,
      productType,
      unit: productType === 'DRINK' ? 'ly' : productType === 'FOOD' ? 'phần' : productType === 'RETAIL' ? 'sản phẩm' : 'suất',
      imageUrl,
      costPriceVnd: Math.round(priceVnd * 0.42),
      retailPriceVnd: priceVnd,
      taxPercent: 8,
      trackInventory: productType === 'RETAIL',
      stockQty: productType === 'RETAIL' ? 28 : undefined,
      prepMinutes: productType === 'DRINK' ? 5 : productType === 'FOOD' ? 18 : 10,
      minOrder: 1,
      maxOrder: 20,
      kitchenStation: productType === 'DRINK' ? 'COFFEE_BAR' : productType === 'FOOD' ? 'HOT_KITCHEN' : undefined,
      bookingMethods: opts?.bookingMethods ?? ['BM07_QUANTITY_BASED'],
      optionGroupIds: opts?.optionGroupIds ?? [],
      availableChannels: ['STOREFRONT', 'MARKETPLACE', 'GUEST_PORTAL', 'TABLE_QR'],
      soldOut: false,
      active: true,
      savedFavoriteCount: 12 + (products.length % 40),
      ...opts,
    });
  };

  // Hero Demo Product: ROAR Vietnamese Iced Milk Coffee (35,000₫)
  pushProduct(
    'prod-roar-suada',
    'venue-roar-farm',
    'su-roar-01',
    'Cà phê đặc sản',
    'COFFEE',
    'ROAR Vietnamese Iced Milk Coffee',
    'DRINK',
    35000,
    HERO_ASSETS.rideDaLat,
    {
      localizedName: loc('ROAR Cà phê sữa đá (Vietnamese Iced Milk Coffee)', 'ROAR Vietnamese Iced Milk Coffee', 'ROAR 越南冰炼乳咖啡', 'ROAR ベトナム練乳アイスコーヒー'),
      optionGroupIds: ['og-coffee-brew', 'og-coffee-temp', 'og-coffee-strength', 'og-coffee-sweet', 'og-coffee-size', 'og-coffee-addon'],
      isFeatured: true,
      kitchenStation: 'COFFEE_BAR',
      savedFavoriteCount: 284,
    },
  );

  // 14 more Coffee & Bakery items
  const coffeeNames: [string, number, KitchenStation][] = [
    ['ROAR Cold Brew Cam Sả', 52000, 'BEVERAGE_BAR'],
    ['Cà phê muối rừng thông', 48000, 'COFFEE_BAR'],
    ['Latte Arabica Cầu Đất', 55000, 'COFFEE_BAR'],
    ['Pour Over V60 Typica', 68000, 'COFFEE_BAR'],
    ['Bạc xỉu kem béo Đà Lạt', 42000, 'COFFEE_BAR'],
    ['Trà Ô long đào hồng Bảo Lộc', 49000, 'BEVERAGE_BAR'],
    ['Matcha Latte sữa yến mạch', 62000, 'BEVERAGE_BAR'],
    ['Cacao nóng thảo mộc', 45000, 'COFFEE_BAR'],
    ['Espresso Tonic hương chanh', 58000, 'BEVERAGE_BAR'],
    ['Croissant bơ Pháp nướng mới', 42000, 'BAKERY'],
    ['Bánh tart dâu tây Đà Lạt', 56000, 'DESSERT'],
    ['Tiramisu espresso ROAR', 64000, 'DESSERT'],
    ['Trà atiso mật ong rừng', 44000, 'BEVERAGE_BAR'],
    ['Saffron Almond Milk ấm', 59000, 'BEVERAGE_BAR'],
  ];
  coffeeNames.forEach(([name, price, station], i) => {
    pushProduct(`prod-coffee-${i + 1}`, i % 4 === 0 ? 'venue-metro-danang' : 'venue-roar-farm', i % 4 === 0 ? 'su-hr-02' : 'su-roar-01', station === 'BAKERY' || station === 'DESSERT' ? 'Bánh tươi' : 'Đồ uống', 'COFFEE', name, 'DRINK', price, HERO_ASSETS.rideDaLat, {
      kitchenStation: station,
      optionGroupIds: station === 'COFFEE_BAR' ? ['og-coffee-temp', 'og-coffee-sweet', 'og-coffee-size', 'og-coffee-addon'] : [],
      soldOut: i === 13,
    });
  });

  // 15 Restaurant dishes
  const foodNames: [string, number, KitchenStation][] = [
    ['Gà nướng lá é bếp củi', 245000, 'HOT_KITCHEN'],
    ['Lẩu atiso sườn non thảo mộc', 380000, 'HOT_KITCHEN'],
    ['Salad rau hữu cơ sốt chanh dây', 115000, 'COLD_KITCHEN'],
    ['Bò lúc lắc khoai tây bi Đà Lạt', 215000, 'HOT_KITCHEN'],
    ['Cá tầm nướng ống tre', 320000, 'HOT_KITCHEN'],
    ['Súp bí đỏ kem tươi hạt thông', 88000, 'HOT_KITCHEN'],
    ['Bruschetta bơ nướng & cà chua bi', 95000, 'COLD_KITCHEN'],
    ['Sườn cừu nướng thảo mộc', 395000, 'HOT_KITCHEN'],
    ['Cơm chiên tỏi rừng & nấm hương', 128000, 'HOT_KITCHEN'],
    ['Tôm sú hấp nước dừa Nha Trang', 285000, 'HOT_KITCHEN'],
    ['Hàu nướng phô mai bơ tỏi', 165000, 'HOT_KITCHEN'],
    ['Gỏi cá mai phố biển', 190000, 'COLD_KITCHEN'],
    ['Mực lá nướng muối ớt xanh', 260000, 'HOT_KITCHEN'],
    ['Panna cotta dâu rừng', 68000, 'DESSERT'],
    ['Kem gelato cà phê rang đậm', 62000, 'DESSERT'],
  ];
  foodNames.forEach(([name, price, station], i) => {
    pushProduct(`prod-food-${i + 1}`, i >= 9 && i <= 12 ? 'venue-azure-nha-trang' : 'venue-roar-farm', i >= 9 && i <= 12 ? 'su-az-02' : 'su-roar-02', 'Thực đơn chính', 'RESTAURANT', name, 'FOOD', price, HERO_ASSETS.centralHotel, {
      kitchenStation: station,
      optionGroupIds: ['og-extra-7', 'og-extra-9'],
      bookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'],
    });
  });

  // 15 Spa & Wellness Offerings
  const spaNames: [string, number, number, boolean][] = [
    ['Gội đầu dưỡng sinh thảo mộc', 290000, 60, false],
    ['Massage body tinh dầu thông 60p', 480000, 60, false],
    ['Massage body tinh dầu thông 90p', 680000, 90, false],
    ['Trị liệu đá nóng bazan 90p', 750000, 90, false],
    ['Liệu trình Couple VIP rừng thông', 1490000, 120, true],
    ['Ngâm chân lá thuốc người Dao', 220000, 45, false],
    ['Chăm sóc da mặt cấp ẩm hoa hồng', 550000, 60, false],
    ['Massage cổ vai gáy chuyên sâu', 360000, 45, false],
    ['Xông hơi thảo mộc & tẩy tế bào chết', 420000, 60, false],
    ['Foot reflexology thư giãn', 310000, 60, false],
    ['Gói Detox năng lượng biển xanh', 980000, 120, false],
    ['Massage Thái kéo giãn 75p', 590000, 75, false],
    ['Liệu trình hương sả chanh thư thái', 520000, 75, false],
    ['Gói 5 buổi Massage cổ vai gáy', 1550000, 45, false],
    ['Gói 10 buổi Yoga & Trị liệu sáng', 1950000, 60, false],
  ];
  spaNames.forEach(([name, price, dur, isCouple], i) => {
    pushProduct(`prod-spa-${i + 1}`, i === 10 ? 'venue-azure-nha-trang' : 'venue-roar-farm', i === 10 ? 'su-az-03' : 'su-roar-05', 'Spa & Trị liệu', 'SPA', name, i >= 13 ? 'PACKAGE' : 'SPA_SERVICE', price, HERO_ASSETS.oceanResort, {
      durationMinutes: dur,
      cleanupMinutes: 15,
      requiredResourceType: isCouple ? 'TREATMENT_ROOM' : 'SPA_BED',
      requiresCoupleResources: isCouple,
      optionGroupIds: ['og-extra-11', 'og-extra-12'],
      bookingMethods: i >= 13 ? ['BM11_PACKAGE_BASED'] : ['BM09_APPOINTMENT_BASED'],
    });
  });

  // 15 Workshop Offerings
  const workshopNames: [string, number][] = [
    ['Workshop Rang & Pha Cà Phê Thủ Công', 450000],
    ['Lớp Gốm Mộc & Men Rừng Thông', 520000],
    ['Làm Nến Thơm Tinh Dầu Đà Lạt', 340000],
    ['Đan Đèn Lồng Phố Cổ Hội An', 320000],
    ['Terrarium Rừng Thông Mini', 390000],
    ['Cắm Hoa Tươi Phong Cách Nông Trại', 420000],
    ['Vẽ Màu Nước Hoàng Hôn Cao Nguyên', 380000],
    ['Nấu Ăn Hữu Cơ Farm-to-Table', 650000],
    ['Làm Xà Phòng Thảo Mộc Thiên Nhiên', 310000],
    ['Làm Da Thủ Công — Ví Card Holder', 580000],
    ['Yoga Thở & Thiền Chuông Xoay', 280000],
    ['Khám Phá Cupping Cà Phê Specialty', 490000],
    ['Nhuộm Vải Chàm Tự Nhiên', 410000],
    ['Workshop Làm Bánh Croissant Cơ Bản', 560000],
    ['Nhiếp Ảnh Bình Minh Điện Thoại', 350000],
  ];
  workshopNames.forEach(([name, price], i) => {
    pushProduct(`prod-ws-${i + 1}`, i === 3 || i === 12 ? 'venue-lantern-hoian' : 'venue-roar-farm', i === 3 || i === 12 ? 'su-lh-02' : i === 10 ? 'su-roar-06' : 'su-roar-04', 'Workshop & Học thuật', 'EXPERIENCE', name, 'WORKSHOP', price, HERO_ASSETS.tourHoiAn, {
      durationMinutes: 120,
      requiredResourceType: 'CLASSROOM',
      bookingMethods: ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION'],
    });
  });

  // 10 Sports Passes & Court Slots
  const sportsNames: [string, number][] = [
    ['Sân Pickleball 01 (Giờ thường)', 180000],
    ['Sân Pickleball 01 (Giờ vàng)', 260000],
    ['Sân Pickleball 02 (Có mái che)', 220000],
    ['Sân Tennis hướng biển Azure', 320000],
    ['Sân Cầu lông tiêu chuẩn thảm PVC', 140000],
    ['Thuê vợt Pickleball Carbon (Cặp)', 80000],
    ['Thuê huấn luyện viên 1-1 (60p)', 450000],
    ['Vé bơi vô cực trong ngày', 195000],
    ['Gói hội viên Pickleball 10 giờ', 1650000],
    ['Đặt giải đấu mini nửa ngày (2 sân)', 1450000],
  ];
  sportsNames.forEach(([name, price], i) => {
    pushProduct(`prod-sp-${i + 1}`, i === 4 || i === 2 ? 'venue-metro-danang' : 'venue-azure-nha-trang', i === 4 || i === 2 ? 'su-hr-01' : 'su-az-04', 'Thể thao & Sân bãi', 'EXPERIENCE', name, 'SPORTS_PASS', price, HERO_ASSETS.centralHotel, {
      durationMinutes: 60,
      requiredResourceType: 'COURT',
      bookingMethods: i === 8 ? ['BM11_PACKAGE_BASED'] : ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT'],
    });
  });

  // 18 Retail / Gift / Specialty Products
  const retailNames: [string, number][] = [
    ['Cà phê hạt Arabica Cầu Đất 250g', 165000],
    ['Cà phê Fine Robusta mật ong 500g', 240000],
    ['Trà Ô long sâm hương núi 200g', 195000],
    ['Mật ong hoa cà phê nguyên chất 500ml', 220000],
    ['Tinh dầu thông đỏ Đà Lạt 10ml', 180000],
    ['Nến thơm gỗ tuyết tùng & cam bergamot', 260000],
    ['Ly gốm thủ công ROAR 300ml', 210000],
    ['Bộ phin nhôm mộc anodized', 145000],
    ['Hộp quà đặc sản Đà Lạt 4 món', 480000],
    ['Mứt dâu tây hữu cơ ít đường', 135000],
    ['Atiso sấy lạnh túi lọc (40 gói)', 125000],
    ['Đèn lồng lụa Hội An xếp gọn', 175000],
    ['Khăn choàng linen nhuộm chàm', 320000],
    ['Xà phòng thảo mộc sả gừng (3 bánh)', 155000],
    ['Túi tote canvas ROAR Farm', 190000],
    ['Gói cà phê túi lọc Drip Bag (10 gói)', 140000],
    ['Rượu sim rừng Phú Quốc 500ml', 290000],
    ['Muối ớt chanh xanh Nha Trang hũ 250g', 65000],
  ];
  retailNames.forEach(([name, price], i) => {
    pushProduct(`prod-ret-${i + 1}`, i === 11 || i === 12 ? 'venue-lantern-hoian' : 'venue-roar-farm', i === 11 || i === 12 ? 'su-lh-03' : 'su-roar-09', 'Đặc sản & Quà tặng', 'SHOPPING', name, 'RETAIL', price, HERO_ASSETS.tourHoiAn, {
      trackInventory: true,
      stockQty: 18 + (i % 20),
      optionGroupIds: i < 2 ? ['og-extra-14', 'og-extra-15'] : ['og-extra-16'],
    });
  });

  // 5. 14 Shared Resources (incl. multifunction room shared by Workshop + Yoga + Meeting, staff, spa rooms, courts)
  const sharedResources: SharedResource[] = [
    { id: 'res-hall-multi', venueId: 'venue-roar-farm', name: 'Phòng Đa Năng Rừng Thông (Workshop/Yoga/Họp)', type: 'CLASSROOM', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-04', 'su-roar-06', 'su-roar-10'], cleanupMinutes: 20, prepMinutes: 15, hourlyRateVnd: 650000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-outdoor-lawn', venueId: 'venue-roar-farm', name: 'Bãi Cỏ Đồi Thông (Farm/Camping/Photo)', type: 'OUTDOOR_AREA', exclusive: false, capacity: 4, serviceUnitIds: ['su-roar-03', 'su-roar-08', 'su-roar-11'], cleanupMinutes: 30, prepMinutes: 15, hourlyRateVnd: 500000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-spa-bed-1', venueId: 'venue-roar-farm', name: 'Giường Trị Liệu 01', type: 'SPA_BED', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05', 'su-az-03'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('09:00', '21:30'), active: true },
    { id: 'res-spa-bed-2', venueId: 'venue-roar-farm', name: 'Giường Trị Liệu 02', type: 'SPA_BED', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('09:00', '21:30'), active: true },
    { id: 'res-spa-room-couple', venueId: 'venue-roar-farm', name: 'Phòng Couple VIP Đồi Thông', type: 'TREATMENT_ROOM', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05'], cleanupMinutes: 20, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('09:00', '21:30'), active: true },
    { id: 'res-projector-1', venueId: 'venue-roar-farm', name: 'Bộ Máy Chiếu 4K Di Động', type: 'PROJECTOR', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-04', 'su-roar-10'], cleanupMinutes: 10, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('07:00', '22:00'), active: true },
    // Sports courts (6+)
    { id: 'res-court-pb-1', venueId: 'venue-azure-nha-trang', name: 'Sân Pickleball 01 (Hướng biển)', type: 'COURT', exclusive: true, capacity: 1, serviceUnitIds: ['su-az-04'], cleanupMinutes: 10, prepMinutes: 5, hourlyRateVnd: 180000, peakHourlyRateVnd: 260000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-court-pb-2', venueId: 'venue-azure-nha-trang', name: 'Sân Pickleball 02 (Có mái che)', type: 'COURT', exclusive: true, capacity: 1, serviceUnitIds: ['su-az-04'], cleanupMinutes: 10, prepMinutes: 5, hourlyRateVnd: 220000, peakHourlyRateVnd: 290000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-court-tn-1', venueId: 'venue-azure-nha-trang', name: 'Sân Tennis Trung Tâm', type: 'COURT', exclusive: true, capacity: 1, serviceUnitIds: ['su-az-04'], cleanupMinutes: 15, prepMinutes: 5, hourlyRateVnd: 320000, peakHourlyRateVnd: 420000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-court-pb-3', venueId: 'venue-metro-danang', name: 'Rooftop Pickleball A', type: 'COURT', exclusive: true, capacity: 1, serviceUnitIds: ['su-hr-01'], cleanupMinutes: 10, prepMinutes: 5, hourlyRateVnd: 200000, peakHourlyRateVnd: 280000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    { id: 'res-court-bd-1', venueId: 'venue-metro-danang', name: 'Sân Cầu Lông PVC 01', type: 'COURT', exclusive: true, capacity: 1, serviceUnitIds: ['su-hr-01'], cleanupMinutes: 10, prepMinutes: 5, hourlyRateVnd: 140000, peakHourlyRateVnd: 180000, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '22:00'), active: true },
    // 10+ Staff Resources
    { id: 'res-staff-therapist-1', venueId: 'venue-roar-farm', name: 'KTV Lan Anh (Massage & Đá nóng)', type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05', 'su-az-03'], skills: ['THERAPY', 'HOT_STONE', 'HERBAL'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('09:00', '21:00'), active: true },
    { id: 'res-staff-therapist-2', venueId: 'venue-roar-farm', name: 'KTV Minh Tâm (Gội dưỡng sinh & Facial)', type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05'], skills: ['FACIAL', 'SHAMPOO', 'HERBAL'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('09:00', '21:00'), active: true },
    { id: 'res-staff-therapist-3', venueId: 'venue-roar-farm', name: 'KTV Thu Hà (Massage Thái & Cổ vai gáy)', type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-05'], skills: ['THAI', 'SHOULDER'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('10:00', '21:00'), active: true },
    { id: 'res-staff-artisan-1', venueId: 'venue-roar-farm', name: 'Nghệ nhân Quốc Bảo (Gốm & Cà phê)', type: 'INSTRUCTOR', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-04', 'su-lh-02'], skills: ['COFFEE', 'CERAMIC'], cleanupMinutes: 15, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('08:00', '18:00'), active: true },
    { id: 'res-staff-yoga-1', venueId: 'venue-roar-farm', name: 'HLV Bảo Vy (Yoga & Thiền)', type: 'INSTRUCTOR', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-06'], skills: ['YOGA', 'SOUND_BATH'], cleanupMinutes: 15, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '19:00'), active: true },
    { id: 'res-staff-barista-1', venueId: 'venue-roar-farm', name: 'Barista Gia Huy (Head Roaster)', type: 'STAFF', exclusive: false, capacity: 3, serviceUnitIds: ['su-roar-01', 'su-roar-04'], skills: ['ROASTING', 'V60'], cleanupMinutes: 0, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:30', '21:00'), active: true },
    { id: 'res-staff-chef-1', venueId: 'venue-roar-farm', name: 'Chef Đức Minh (Bếp củi)', type: 'STAFF', exclusive: false, capacity: 3, serviceUnitIds: ['su-roar-02', 'su-az-02'], skills: ['WOODFIRE', 'FARM_TO_TABLE'], cleanupMinutes: 0, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('10:00', '22:00'), active: true },
    { id: 'res-staff-guide-1', venueId: 'venue-roar-farm', name: 'HDV Hoàng Nam (Farm Tour)', type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-03'], skills: ['VI', 'EN'], cleanupMinutes: 10, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('07:30', '17:00'), active: true },
    { id: 'res-staff-photo-1', venueId: 'venue-roar-farm', name: 'Photographer An Nhiên', type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: ['su-roar-11'], skills: ['PORTRAIT', 'CONCEPT'], cleanupMinutes: 10, prepMinutes: 10, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('07:00', '18:00'), active: true },
    { id: 'res-staff-coach-1', venueId: 'venue-azure-nha-trang', name: 'HLV Pickleball Tuấn Kiệt', type: 'INSTRUCTOR', exclusive: true, capacity: 1, serviceUnitIds: ['su-az-04', 'su-hr-01'], skills: ['PICKLEBALL', 'TENNIS'], cleanupMinutes: 10, prepMinutes: 5, status: 'AVAILABLE', operatingSchedule: FULL_WEEK_SCHEDULE('06:00', '21:00'), active: true },
  ];

  const resourceAllocations: ResourceAllocation[] = [
    {
      id: 'ra-demo-1',
      resourceId: 'res-hall-multi',
      serviceUnitId: 'su-roar-06',
      orderId: 'ord-demo-yoga',
      fulfillmentGroupId: 'fg-demo-yoga',
      date: today,
      startTime: '06:30',
      endTime: '08:00',
      bufferEndTime: '08:20',
      unitsReserved: 1,
      status: 'CONFIRMED',
      note: 'Lớp Yoga sáng bình minh (khóa phòng đa năng đến 08:20 gồm dọn dẹp)',
    },
    {
      id: 'ra-demo-2',
      resourceId: 'res-hall-multi',
      serviceUnitId: 'su-roar-04',
      orderId: 'ord-demo-ws',
      fulfillmentGroupId: 'fg-demo-ws',
      date: today,
      startTime: '14:00',
      endTime: '16:00',
      bufferEndTime: '16:20',
      unitsReserved: 1,
      status: 'CONFIRMED',
      note: 'Workshop Rang Cà Phê Thủ Công',
    },
    {
      id: 'ra-demo-3',
      resourceId: 'res-spa-bed-1',
      serviceUnitId: 'su-roar-05',
      orderId: 'ord-demo-spa',
      fulfillmentGroupId: 'fg-demo-spa',
      date: today,
      startTime: '15:00',
      endTime: '16:00',
      bufferEndTime: '16:15',
      unitsReserved: 1,
      status: 'CONFIRMED',
    },
    {
      id: 'ra-demo-4',
      resourceId: 'res-staff-therapist-1',
      serviceUnitId: 'su-roar-05',
      orderId: 'ord-demo-spa',
      fulfillmentGroupId: 'fg-demo-spa',
      date: today,
      startTime: '15:00',
      endTime: '16:00',
      bufferEndTime: '16:15',
      unitsReserved: 1,
      status: 'CONFIRMED',
    },
  ];

  // 6. 22 Restaurant Tables across ROAR & Azure
  const areaCycle: RestaurantTable['area'][] = ['WINDOW', 'GARDEN', 'INDOOR', 'OUTDOOR', 'ROOFTOP', 'PRIVATE_ROOM', 'VIP'];
  const statusCycle: RestaurantTable['status'][] = ['AVAILABLE', 'RESERVED', 'OCCUPIED', 'AVAILABLE', 'CLEANING', 'AVAILABLE'];
  const restaurantTables: RestaurantTable[] = Array.from({ length: 22 }, (_, i) => {
    const isAzure = i >= 16;
    const area = areaCycle[i % areaCycle.length];
    const minG = area === 'PRIVATE_ROOM' || area === 'VIP' ? 6 : 2;
    const maxG = area === 'PRIVATE_ROOM' ? 12 : area === 'VIP' ? 10 : i % 3 === 0 ? 6 : 4;
    return {
      id: `tbl-${i + 1}`,
      venueId: isAzure ? 'venue-azure-nha-trang' : 'venue-roar-farm',
      serviceUnitId: isAzure ? 'su-az-02' : 'su-roar-02',
      tableNumber: isAzure ? `A${i - 15}` : `T${String(i + 1).padStart(2, '0')}`,
      area,
      floor: area === 'ROOFTOP' ? 'Tầng thượng' : area === 'VIP' ? 'Tầng 2' : 'Tầng trệt',
      minGuests: minG,
      maxGuests: maxG,
      status: statusCycle[i % statusCycle.length],
      joinableWithIds: i < 15 && i % 2 === 0 ? [`tbl-${i + 2}`] : [],
      bookingDepositVnd: area === 'VIP' || area === 'PRIVATE_ROOM' ? 500000 : area === 'WINDOW' ? 150000 : 0,
      minimumSpendVnd: area === 'VIP' ? 2000000 : area === 'PRIVATE_ROOM' ? 1500000 : 0,
      turnaroundMinutes: 20,
    };
  });

  // 7. Kitchen Display Tickets (including a future SCHEDULED order!)
  const in5Min = new Date(Date.now() + 5 * 60000).toISOString();
  const in2Hours = new Date(Date.now() + 120 * 60000).toISOString();
  const kitchenTickets: KitchenTicket[] = [
    {
      id: 'kds-101',
      orderNumber: 'NP-88321',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-01',
      station: 'COFFEE_BAR',
      orderMode: 'DINE_IN',
      tableRef: 'Bàn T03',
      productName: 'ROAR Vietnamese Iced Milk Coffee',
      quantity: 2,
      optionsSummary: 'Phin · Ít đá · 50% ngọt · Size L',
      notes: 'Mang kèm 1 ly nước lọc',
      requestedServingAt: in5Min,
      leadTimeMinutes: 10,
      status: 'PREPARING',
      priority: 'HIGH',
      createdAt: nowIso,
    },
    {
      id: 'kds-102',
      orderNumber: 'NP-88324',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-02',
      station: 'HOT_KITCHEN',
      orderMode: 'TABLE_PREORDER',
      tableRef: 'Bàn T01 (Cửa sổ)',
      productName: 'Gà nướng lá é bếp củi + Lẩu atiso',
      quantity: 1,
      optionsSummary: 'Không cay · 4 khách',
      notes: 'Khách đặt bàn trước cho bữa tối',
      requestedServingAt: in2Hours,
      leadTimeMinutes: 30,
      status: 'SCHEDULED',
      priority: 'NORMAL',
      createdAt: nowIso,
    },
    {
      id: 'kds-103',
      orderNumber: 'NP-88325',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-01',
      station: 'BEVERAGE_BAR',
      orderMode: 'TAKEAWAY',
      productName: 'ROAR Cold Brew Cam Sả',
      quantity: 1,
      optionsSummary: 'Ít đá · 30% ngọt · Size M',
      requestedServingAt: in5Min,
      leadTimeMinutes: 8,
      status: 'RECEIVED',
      priority: 'NORMAL',
      createdAt: nowIso,
    },
    {
      id: 'kds-104',
      orderNumber: 'NP-88326',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-01',
      station: 'BAKERY',
      orderMode: 'DINE_IN',
      tableRef: 'Bàn T05',
      productName: 'Croissant bơ Pháp nướng mới',
      quantity: 2,
      optionsSummary: 'Hâm nóng giòn',
      requestedServingAt: in5Min,
      leadTimeMinutes: 5,
      status: 'READY',
      priority: 'RUSH',
      createdAt: nowIso,
    },
    {
      id: 'kds-105',
      orderNumber: 'NP-88327',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-02',
      station: 'COLD_KITCHEN',
      orderMode: 'DINE_IN',
      tableRef: 'Bàn T08',
      productName: 'Salad rau hữu cơ sốt chanh dây',
      quantity: 1,
      optionsSummary: 'Để sốt riêng',
      requestedServingAt: in5Min,
      leadTimeMinutes: 10,
      status: 'ACCEPTED',
      priority: 'NORMAL',
      createdAt: nowIso,
    },
  ];

  // 8. 15 Workshop Sessions
  const workshopSessions: WorkshopSessionRecord[] = workshopNames.map(([title, price], i) => ({
    id: `wss-${i + 1}`,
    venueId: i === 3 || i === 12 ? 'venue-lantern-hoian' : 'venue-roar-farm',
    serviceUnitId: i === 3 || i === 12 ? 'su-lh-02' : i === 10 ? 'su-roar-06' : 'su-roar-04',
    productId: `prod-ws-${i + 1}`,
    title,
    artisanName: i === 10 ? 'HLV Bảo Vy' : 'Nghệ nhân Quốc Bảo',
    instructorResourceId: i === 10 ? 'res-staff-yoga-1' : 'res-staff-artisan-1',
    classroomResourceId: 'res-hall-multi',
    date: addDaysIso(today, (i % 7) + 1),
    startTime: i % 2 === 0 ? '09:30' : '14:30',
    endTime: i % 2 === 0 ? '11:30' : '16:30',
    capacity: 12,
    bookedCount: i === 1 ? 12 : 4 + (i % 7),
    priceVnd: price,
    sessionsCount: i === 0 ? 1 : i === 1 ? 2 : 1,
    languages: ['Tiếng Việt', 'English'],
    materialsIncluded: ['Toàn bộ nguyên liệu', 'Thức uống chào đón', 'Thành phẩm mang về'],
    skillLevel: i % 3 === 0 ? 'BEGINNER' : 'ALL',
    status: i === 1 ? 'FULL' : 'OPEN',
  }));

  // 9. 10 Service Package Balances
  const packageBalances: ServicePackageBalance[] = Array.from({ length: 10 }, (_, i) => ({
    id: `pkg-bal-${i + 1}`,
    customerId: 'cust-1',
    productId: i % 2 === 0 ? 'prod-spa-14' : 'prod-sp-9',
    serviceUnitId: i % 2 === 0 ? 'su-roar-05' : 'su-az-04',
    title: i % 2 === 0 ? `Gói Spa Thảo Mộc (${5 + (i % 3)} buổi)` : `Gói Sân Pickleball (${10} giờ)`,
    totalSessions: i % 2 === 0 ? 5 : 10,
    usedSessions: (i % 3) + 1,
    expiresAt: addDaysIso(today, 120),
    active: true,
  }));

  // 10. QR Entry Points
  const qrEntries: QrEntryPoint[] = [
    { id: 'qr-venue-roar', code: 'ROAR-MAIN', type: 'VENUE_QR', venueId: 'venue-roar-farm', targetPath: '/vi/p/roar-farm', label: 'Trang chủ ROAR Farm', requiresGuestSession: false },
    { id: 'qr-coffee-menu', code: 'ROAR-COFFEE', type: 'MENU_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-01', targetPath: '/vi/p/roar-farm/coffee', label: 'Menu ROAR Coffee', requiresGuestSession: false },
    { id: 'qr-table-t01', code: 'ROAR-T01', type: 'TABLE_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-02', targetPath: '/vi/p/roar-farm/restaurant?table=T01', label: 'Bàn T01 — Gọi món tại bàn', tableNumber: 'T01', requiresGuestSession: false },
    { id: 'qr-table-t03', code: 'ROAR-T03', type: 'TABLE_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-01', targetPath: '/vi/p/roar-farm/coffee?table=T03', label: 'Bàn T03 — Coffee QR', tableNumber: 'T03', requiresGuestSession: false },
    { id: 'qr-spa', code: 'ROAR-SPA', type: 'SERVICE_UNIT_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-05', targetPath: '/vi/p/roar-farm/spa', label: 'Đặt lịch ROAR Herbal Spa', requiresGuestSession: false },
    { id: 'qr-ws', code: 'ROAR-WS', type: 'WORKSHOP_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-04', targetPath: '/vi/p/roar-farm/workshop', label: 'Đăng ký Workshop cà phê', requiresGuestSession: false },
    { id: 'qr-room', code: 'ROOM-201', type: 'ROOM_QR', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-07', targetPath: '/vi/guest/dalat-pine-demo', label: 'Phòng 201 — Guest Portal', requiresGuestSession: true },
    { id: 'qr-staff-ref', code: 'REF-STAFF-AN', type: 'EMPLOYEE_REFERRAL_QR', venueId: 'venue-roar-farm', targetPath: '/vi/p/roar-farm?ref=STAFF_AN', label: 'Mã giới thiệu nhân viên An', referralCode: 'STAFF_AN', requiresGuestSession: false },
  ];

  // 11. Saved Customer Preferences (for Quick Reorder)
  const savedPreferences: SavedCustomerPreference[] = [
    {
      id: 'pref-coffee-1',
      customerId: 'cust-1',
      category: 'COFFEE',
      label: 'Cà phê sáng quen thuộc',
      productId: 'prod-roar-suada',
      selectedOptions: [
        { groupId: 'og-coffee-brew', groupName: 'Phương pháp pha', valueIds: ['ov-brew-phin'], labels: ['Phin truyền thống'], priceDeltaVnd: 0 },
        { groupId: 'og-coffee-temp', groupName: 'Nhiệt độ & Đá', valueIds: ['ov-temp-less-ice'], labels: ['Ít đá'], priceDeltaVnd: 0 },
        { groupId: 'og-coffee-sweet', groupName: 'Độ ngọt', valueIds: ['ov-sw-30'], labels: ['30% Ít ngọt'], priceDeltaVnd: 0 },
        { groupId: 'og-coffee-size', groupName: 'Kích cỡ ly', valueIds: ['ov-size-l'], labels: ['Size L (500ml)'], priceDeltaVnd: 10000 },
      ],
      notes: 'Ít ngọt, giao nhanh quầy lễ tân',
      updatedAt: nowIso,
    },
    {
      id: 'pref-spa-1',
      customerId: 'cust-1',
      category: 'SPA',
      label: 'Liệu trình đá nóng yêu thích',
      productId: 'prod-spa-4',
      selectedOptions: [],
      notes: 'Ưu tiên KTV Lan Anh, phòng yên tĩnh',
      updatedAt: nowIso,
    },
  ];

  // 12. Recurring Bookings
  const recurringBookings: RecurringBookingRule[] = [
    {
      id: 'rec-1',
      customerId: 'cust-1',
      venueId: 'venue-roar-farm',
      serviceUnitId: 'su-roar-01',
      productId: 'prod-roar-suada',
      title: 'Cà phê sữa đá Size L mỗi sáng cuối tuần',
      pattern: 'WEEKLY',
      preferredTime: '08:00',
      startDate: today,
      endDate: addDaysIso(today, 90),
      maxOccurrences: 12,
      spendingLimitVnd: 60000,
      mode: 'REMINDER_ONLY',
      nextOccurrenceDate: addDaysIso(today, 3),
      active: true,
    },
    {
      id: 'rec-2',
      customerId: 'cust-1',
      venueId: 'venue-azure-nha-trang',
      serviceUnitId: 'su-az-04',
      productId: 'prod-sp-1',
      title: 'Sân Pickleball 01 chiều thứ 6',
      pattern: 'WEEKLY',
      preferredTime: '17:30',
      startDate: today,
      endDate: addDaysIso(today, 60),
      maxOccurrences: 8,
      spendingLimitVnd: 260000,
      mode: 'APPROVAL_REQUIRED',
      nextOccurrenceDate: addDaysIso(today, 4),
      active: true,
    },
  ];

  // 13. Loyalty Accounts
  const loyaltyAccounts: LoyaltyAccount[] = [
    {
      id: 'loy-platform-1',
      customerId: 'cust-1',
      scope: 'PLATFORM_MEMBERSHIP',
      scopeEntityId: 'ntrip-pro',
      tier: 'GOLD',
      pointsBalance: 2450,
      issuedOrderIds: [],
      expiresAt: addDaysIso(today, 365),
    },
    {
      id: 'loy-roar-1',
      customerId: 'cust-1',
      scope: 'VENUE_MEMBERSHIP',
      scopeEntityId: 'venue-roar-farm',
      tier: 'SILVER',
      pointsBalance: 680,
      issuedOrderIds: [],
      expiresAt: addDaysIso(today, 180),
    },
  ];

  // 14. Sample Itinerary: Đà Lạt 3N2Đ (Passive stay & motorbike do NOT conflict with active appointments!)
  const itineraries: TripItinerary[] = [
    {
      id: 'itin-dalat-3n2d',
      customerId: 'cust-1',
      title: 'Đà Lạt 3N2Đ — Cà phê, Rừng thông & Thư giãn',
      destinationId: destDalat,
      startDate: addDaysIso(today, 5),
      endDate: addDaysIso(today, 7),
      participants: 2,
      budgetVnd: 6500000,
      updatedAt: nowIso,
      items: [
        { id: 'it-1', day: 1, startTime: '14:00', endTime: '23:59', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-07', title: 'Nhận phòng ROAR Pine Cabin (2 đêm)', category: 'STAY', isPassive: true, participants: 2, estimatedCostVnd: 2800000, locationArea: 'Đồi Thông' },
        { id: 'it-2', day: 1, startTime: '09:00', endTime: '20:00', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-12', title: 'Thuê xe máy tay ga khám phá (2 ngày)', category: 'MOTORBIKE', isPassive: true, participants: 2, estimatedCostVnd: 320000, locationArea: 'Đồi Thông' },
        { id: 'it-3', day: 1, startTime: '15:00', endTime: '16:30', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-01', productId: 'prod-roar-suada', title: 'ROAR Coffee & Ngắm sương chiều', category: 'COFFEE', isPassive: false, participants: 2, estimatedCostVnd: 120000, locationArea: 'Đồi Thông' },
        { id: 'it-4', day: 2, startTime: '09:00', endTime: '11:00', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-04', productId: 'prod-ws-1', title: 'Workshop Rang & Pha Cà Phê Thủ Công', category: 'EXPERIENCE', isPassive: false, participants: 2, estimatedCostVnd: 900000, locationArea: 'Đồi Thông' },
        { id: 'it-5', day: 2, startTime: '15:30', endTime: '17:00', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-05', productId: 'prod-spa-4', title: 'Trị liệu đá nóng bazan 90p', category: 'SPA', isPassive: false, participants: 2, estimatedCostVnd: 1500000, locationArea: 'Đồi Thông' },
        { id: 'it-6', day: 2, startTime: '18:30', endTime: '20:30', venueId: 'venue-roar-farm', serviceUnitId: 'su-roar-02', productId: 'prod-food-2', title: 'Bữa tối Lẩu atiso & Gà nướng lá é', category: 'RESTAURANT', isPassive: false, participants: 2, estimatedCostVnd: 625000, locationArea: 'Đồi Thông' },
      ],
    },
  ];

  // 15. Shared Expense Allocation sample
  const sharedExpenses: SharedExpenseAllocation[] = [
    {
      id: 'exp-alloc-1',
      expenseTitle: 'Chi phí điện nước & bảo trì khuôn viên ROAR Farm (Tháng hiện tại)',
      totalAmountVnd: 45000000,
      method: 'REVENUE_SHARE',
      periodLabel: today.slice(0, 7),
      createdAt: nowIso,
      allocations: [
        { serviceUnitId: 'su-roar-01', amountVnd: 12000000, weight: 280 },
        { serviceUnitId: 'su-roar-02', amountVnd: 15400000, weight: 360 },
        { serviceUnitId: 'su-roar-05', amountVnd: 7700000, weight: 180 },
        { serviceUnitId: 'su-roar-07', amountVnd: 9900000, weight: 230 },
      ],
    },
  ];

  // 16. Industry Category Configs (Admin Config Center)
  const industryConfigs: IndustryCategoryConfig[] = [
    { id: 'ind-stay', code: 'STAY', localizedName: loc('Lưu trú & Resort', 'Hospitality & Stays'), iconKey: 'Building2', supportedBookingMethods: ['BM01_NIGHT_BASED', 'BM11_PACKAGE_BASED'], recommendedTheme: 'T01_ROYAL', requiredResourceTypes: ['ROOM'], defaultCommissionPercent: 12, requiresApproval: true, active: true },
    { id: 'ind-coffee', code: 'COFFEE', localizedName: loc('Cà phê & Đồ uống', 'Coffee & Bakery'), iconKey: 'Coffee', supportedBookingMethods: ['BM07_QUANTITY_BASED', 'BM03_TIME_SLOT'], recommendedTheme: 'T02_PINE', requiredResourceTypes: ['KITCHEN_STATION'], defaultCommissionPercent: 5, requiresApproval: false, active: true },
    { id: 'ind-food', code: 'RESTAURANT', localizedName: loc('Nhà hàng & Ẩm thực', 'Restaurants & Dining'), iconKey: 'Utensils', supportedBookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'], recommendedTheme: 'T05_HERITAGE', requiredResourceTypes: ['TABLE'], defaultCommissionPercent: 5, requiresApproval: false, active: true },
    { id: 'ind-spa', code: 'SPA', localizedName: loc('Spa & Trị liệu', 'Spa & Wellness'), iconKey: 'Sparkles', supportedBookingMethods: ['BM09_APPOINTMENT_BASED', 'BM11_PACKAGE_BASED'], recommendedTheme: 'T09_RETREAT', requiredResourceTypes: ['SPA_BED', 'STAFF'], defaultCommissionPercent: 15, requiresApproval: false, active: true },
    { id: 'ind-ws', code: 'WORKSHOP', localizedName: loc('Workshop & Lớp học', 'Workshops & Classes'), iconKey: 'Palette', supportedBookingMethods: ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION'], recommendedTheme: 'T05_HERITAGE', requiredResourceTypes: ['CLASSROOM', 'INSTRUCTOR'], defaultCommissionPercent: 12, requiresApproval: false, active: true },
    { id: 'ind-sports', code: 'SPORTS', localizedName: loc('Thể thao & Sân bãi', 'Sports & Courts'), iconKey: 'Trophy', supportedBookingMethods: ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT', 'BM11_PACKAGE_BASED'], recommendedTheme: 'T07_ADVENTURE', requiredResourceTypes: ['COURT'], defaultCommissionPercent: 10, requiresApproval: false, active: true },
    { id: 'ind-retail', code: 'RETAIL', localizedName: loc('Đặc sản & Bán lẻ', 'Retail & Artisan Goods'), iconKey: 'ShoppingBag', supportedBookingMethods: ['BM07_QUANTITY_BASED'], recommendedTheme: 'T10_LOCAL', requiredResourceTypes: [], defaultCommissionPercent: 8, requiresApproval: false, active: true },
    { id: 'ind-mobility', code: 'MOBILITY', localizedName: loc('Thuê xe & Di chuyển', 'Mobility & Rentals'), iconKey: 'Bike', supportedBookingMethods: ['BM02_DURATION_BASED'], recommendedTheme: 'T08_MOBILITY', requiredResourceTypes: ['VEHICLE'], defaultCommissionPercent: 10, requiresApproval: true, active: true },
    { id: 'ind-event', code: 'EVENT_SPACE', localizedName: loc('Sự kiện & Phòng họp', 'Events & Spaces'), iconKey: 'Calendar', supportedBookingMethods: ['BM08_RESOURCE_BASED', 'BM12_REQUEST_QUOTE'], recommendedTheme: 'T04_URBAN', requiredResourceTypes: ['EVENT_SPACE', 'PROJECTOR'], defaultCommissionPercent: 10, requiresApproval: true, active: true },
  ];

  return {
    venues,
    serviceUnits,
    products,
    optionGroups,
    sharedResources,
    resourceAllocations,
    restaurantTables,
    kitchenTickets,
    workshopSessions,
    packageBalances,
    qrEntries,
    savedPreferences,
    recurringBookings,
    loyaltyAccounts,
    itineraries,
    sharedExpenses,
    industryConfigs,
  };
}
