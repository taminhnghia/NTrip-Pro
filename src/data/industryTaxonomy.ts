import type { SupportedLocale } from '../config/app';
import type { LocalizedText } from '../types/domain';
import type { MarketplaceCategory } from '../types/marketplace';
import type { BookingMethodCode, ServiceUnitType } from '../types/v13';

export type IndustryGroupId =
  | 'IG01_ACCOMMODATION'
  | 'IG02_COFFEE'
  | 'IG03_RESTAURANT'
  | 'IG04_BAKERY'
  | 'IG05_SPA'
  | 'IG06_BEAUTY'
  | 'IG07_SPORTS'
  | 'IG08_ENTERTAINMENT'
  | 'IG09_VEHICLES'
  | 'IG10_TOURS'
  | 'IG11_CRAFT'
  | 'IG12_WORKSHOPS'
  | 'IG13_FARM'
  | 'IG14_EVENTS'
  | 'IG15_RETAIL';

export type PresentationFormat =
  | 'GRID_MENU'
  | 'COMPACT_LIST'
  | 'VISUAL_EDITORIAL'
  | 'PRICE_LIST'
  | 'COMPARISON_TABLE'
  | 'PACKAGE_CARDS'
  | 'STYLIST_PORTFOLIO'
  | 'GALLERY_SELECTION'
  | 'INTERACTIVE_SEATING'
  | 'TIME_SLOT_MATRIX'
  | 'CALENDAR_AVAILABILITY'
  | 'WORKSHOP_SESSIONS'
  | 'VEHICLE_COMPARISON'
  | 'COURSE_ENROLLMENT'
  | 'TICKET_SELECTION';

export type BookingActionCode =
  | 'VIEW_MENU'
  | 'CHOOSE_DISH'
  | 'ORDER_NOW'
  | 'BOOK_TABLE'
  | 'PRE_ORDER'
  | 'BOOK_BANQUET'
  | 'BOOK_APPOINTMENT'
  | 'CHOOSE_SPECIALIST'
  | 'CHOOSE_DESIGN'
  | 'ENROLL_CLASS'
  | 'BOOK_COURT'
  | 'RENT_VEHICLE'
  | 'CHOOSE_ROOM'
  | 'BUY_TICKET'
  | 'BOOK_TOUR'
  | 'BUY_PRODUCT'
  | 'BOOK_COMBO'
  | 'REQUEST_QUOTE'
  | 'GROUP_BOOKING'
  | 'RECURRING_BOOKING'
  | 'REORDER'
  | 'ADD_TO_TRIP'
  | 'ADD_TO_CART';

export interface BusinessSubtype {
  code: string;
  groupId: IndustryGroupId;
  slug: string;
  name: LocalizedText;
  recommendedThemeId: string;
  defaultBookingMethods: BookingMethodCode[];
  presentationFormat: PresentationFormat;
  primaryCta: BookingActionCode;
  capabilities: string[];
  productFields: string[];
}

export interface IndustryGroup {
  id: IndustryGroupId;
  code: string;
  slug: string;
  routeSegment: string;
  marketplaceCategories: MarketplaceCategory[];
  unitTypes: ServiceUnitType[];
  name: LocalizedText;
  tagline: LocalizedText;
  iconKey: string;
  accentHex: string;
  defaultThemeId: string;
  defaultPresentation: PresentationFormat;
  supportedBookingMethods: BookingMethodCode[];
  primaryCta: BookingActionCode;
  secondaryCta: BookingActionCode;
  defaultProductFields: string[];
  subtypes: BusinessSubtype[];
}

const l = (vi: string, en: string, zh?: string, ja?: string): LocalizedText => ({
  vi,
  en,
  zh: zh ?? en,
  ja: ja ?? en,
});

export const BOOKING_ACTION_LABELS: Record<BookingActionCode, LocalizedText> = {
  VIEW_MENU: l('Xem menu', 'View menu', '查看菜单', 'メニューを見る'),
  CHOOSE_DISH: l('Chọn món', 'Choose dishes', '选择菜品', '料理を選ぶ'),
  ORDER_NOW: l('Đặt món ngay', 'Order now', '立即点餐', '今すぐ注文'),
  BOOK_TABLE: l('Đặt bàn', 'Book a table', '预订餐桌', '席を予約'),
  PRE_ORDER: l('Đặt trước', 'Pre-order', '提前预订', '事前予約'),
  BOOK_BANQUET: l('Đặt tiệc', 'Book event dining', '预订宴会', 'パーティー予約'),
  BOOK_APPOINTMENT: l('Đặt lịch', 'Book appointment', '预约服务', '予約する'),
  CHOOSE_SPECIALIST: l('Chọn chuyên viên', 'Choose specialist', '选择技师', '担当者を選ぶ'),
  CHOOSE_DESIGN: l('Chọn mẫu', 'Choose design', '选择款式', 'デザインを選ぶ'),
  ENROLL_CLASS: l('Đăng ký lớp', 'Enroll class', '报名课程', 'クラス申込'),
  BOOK_COURT: l('Đặt sân', 'Book court', '预订场地', 'コート予約'),
  RENT_VEHICLE: l('Thuê xe', 'Rent vehicle', '租车', '車両を借りる'),
  CHOOSE_ROOM: l('Chọn phòng', 'Choose room', '选择房间', '部屋を選ぶ'),
  BUY_TICKET: l('Mua vé', 'Buy ticket', '购票', 'チケット購入'),
  BOOK_TOUR: l('Đặt tour', 'Book tour', '预订行程', 'ツアー予約'),
  BUY_PRODUCT: l('Mua sản phẩm', 'Buy product', '购买商品', '商品を購入'),
  BOOK_COMBO: l('Đặt combo', 'Book combo', '预订套餐', 'コンボ予約'),
  REQUEST_QUOTE: l('Nhận báo giá', 'Request quote', '获取报价', '見積依頼'),
  GROUP_BOOKING: l('Đặt cho nhóm', 'Group booking', '团体预订', 'グループ予約'),
  RECURRING_BOOKING: l('Đặt định kỳ', 'Recurring booking', '周期预订', '定期予約'),
  REORDER: l('Đặt lại', 'Reorder', '再次预订', '再注文'),
  ADD_TO_TRIP: l('Thêm vào chuyến đi', 'Add to trip', '加入行程', '旅程に追加'),
  ADD_TO_CART: l('Thêm vào giỏ hàng', 'Add to cart', '加入购物车', 'カートに追加'),
};

export function getBookingActionLabel(code: BookingActionCode, locale: SupportedLocale): string {
  return BOOKING_ACTION_LABELS[code]?.[locale] ?? BOOKING_ACTION_LABELS[code]?.vi ?? code;
}

function makeSubtypes(
  groupId: IndustryGroupId,
  prefix: string,
  defaultThemeId: string,
  defaultBookingMethods: BookingMethodCode[],
  presentationFormat: PresentationFormat,
  primaryCta: BookingActionCode,
  rows: [string, string, string, string?, string?, string[]?][],
): BusinessSubtype[] {
  return rows.map(([slug, vi, en, theme, capsNote, extraFields], idx) => ({
    code: `${prefix}_${String(idx + 1).padStart(2, '0')}`,
    groupId,
    slug,
    name: l(vi, en),
    recommendedThemeId: theme ?? defaultThemeId,
    defaultBookingMethods,
    presentationFormat,
    primaryCta,
    capabilities: capsNote ? capsNote.split(',').map((s) => s.trim()) : ['BOOKABLE', 'DIRECT_STOREFRONT'],
    productFields: extraFields ?? ['name', 'price', 'description', 'availability'],
  }));
}

export const INDUSTRY_TAXONOMY: IndustryGroup[] = [
  {
    id: 'IG01_ACCOMMODATION',
    code: 'IG01',
    slug: 'stays',
    routeSegment: 'stays',
    marketplaceCategories: ['STAY'],
    unitTypes: ['STAY', 'CAMPING'],
    name: l('Lưu trú & Nghỉ dưỡng', 'Accommodation', '住宿与度假', '宿泊・リゾート'),
    tagline: l('Khách sạn, resort, villa, homestay và glamping', 'Hotels, resorts, villas, homestays and glamping', '酒店、度假村、别墅与民宿', 'ホテル・リゾート・ヴィラ'),
    iconKey: 'building',
    accentHex: '#0066FF',
    defaultThemeId: 'T01_LUXURY_GOLD',
    defaultPresentation: 'CALENDAR_AVAILABILITY',
    supportedBookingMethods: ['BM01_NIGHT_BASED', 'BM11_PACKAGE_BASED'],
    primaryCta: 'CHOOSE_ROOM',
    secondaryCta: 'BOOK_COMBO',
    defaultProductFields: ['roomType', 'bedConfig', 'areaSqm', 'maxGuests', 'breakfastIncluded'],
    subtypes: makeSubtypes(
      'IG01_ACCOMMODATION',
      'ACC',
      'T01_LUXURY_GOLD',
      ['BM01_NIGHT_BASED'],
      'CALENDAR_AVAILABILITY',
      'CHOOSE_ROOM',
      [
        ['luxury-hotel', 'Khách sạn 5 sao', 'Luxury Hotel', 'T01_LUXURY_GOLD'],
        ['boutique-hotel', 'Khách sạn Boutique', 'Boutique Hotel', 'T12_MODERN_URBAN'],
        ['beach-resort', 'Resort biển', 'Beach Resort', 'T08_OCEAN_BLUE'],
        ['mountain-retreat', 'Retreat núi rừng', 'Mountain Retreat', 'T09_MOUNTAIN_PINE'],
        ['private-villa', 'Biệt thự riêng', 'Private Villa', 'T04_SCANDINAVIAN'],
        ['homestay', 'Homestay bản địa', 'Local Homestay', 'T13_VIETNAMESE_HERITAGE'],
        ['eco-lodge', 'Eco Lodge sinh thái', 'Eco Lodge', 'T07_TROPICAL_GREEN'],
        ['glamping', 'Glamping cao cấp', 'Glamping Camp', 'T20_ADVENTURE_OUTDOOR'],
        ['serviced-apartment', 'Căn hộ dịch vụ', 'Serviced Apartment', 'T03_MINIMAL_WHITE'],
        ['hostel', 'Hostel & Dorm', 'Hostel & Dorm', 'T18_CREATIVE_COLORFUL'],
      ],
    ),
  },
  {
    id: 'IG02_COFFEE',
    code: 'IG02',
    slug: 'coffee',
    routeSegment: 'coffee',
    marketplaceCategories: ['COFFEE'],
    unitTypes: ['COFFEE'],
    name: l('Cà phê & Đồ uống', 'Coffee & Beverage', '咖啡与饮品', 'カフェ・ドリンク'),
    tagline: l('Quán cà phê đặc sản, phin Việt, coworking, acoustic và nông trại cà phê', 'Specialty coffee, Vietnamese phin, coworking, acoustic and coffee farms', '精品咖啡、越式滴漏、办公与庄园咖啡', 'スペシャルティ・越式・農園カフェ'),
    iconKey: 'coffee',
    accentHex: '#8C4A27',
    defaultThemeId: 'T10_VINTAGE_COFFEE',
    defaultPresentation: 'GRID_MENU',
    supportedBookingMethods: ['BM07_QUANTITY_BASED', 'BM05_TABLE_BASED', 'BM03_TIME_SLOT', 'BM10_MULTI_SESSION'],
    primaryCta: 'ORDER_NOW',
    secondaryCta: 'VIEW_MENU',
    defaultProductFields: ['beanOrigin', 'roastLevel', 'brewMethod', 'tastingNotes', 'size', 'sugar', 'ice', 'milk'],
    subtypes: makeSubtypes(
      'IG02_COFFEE',
      'COF',
      'T10_VINTAGE_COFFEE',
      ['BM07_QUANTITY_BASED', 'BM05_TABLE_BASED'],
      'GRID_MENU',
      'ORDER_NOW',
      [
        ['vietnamese-traditional', 'Cà phê truyền thống Việt', 'Vietnamese Traditional Coffee', 'T13_VIETNAMESE_HERITAGE', 'PHIN,STRENGTH,SUGAR,ICE,MILK'],
        ['specialty-coffee', 'Cà phê đặc sản (Specialty)', 'Specialty Coffee', 'T03_MINIMAL_WHITE', 'BEAN_ORIGIN,PROCESS,ROAST,BREW,NOTES'],
        ['espresso-bar', 'Espresso Bar', 'Espresso Bar', 'T11_INDUSTRIAL', 'QUICK_ORDER,SINGLE_ORIGIN'],
        ['takeaway-coffee', 'Cà phê mang đi', 'Takeaway Coffee', 'T12_MODERN_URBAN', 'FAST_PICKUP,SCHEDULED'],
        ['garden-coffee', 'Cà phê sân vườn', 'Garden Coffee', 'T07_TROPICAL_GREEN', 'OUTDOOR,TABLE_MAP'],
        ['rooftop-coffee', 'Cà phê sân thượng', 'Rooftop Coffee', 'T02_PREMIUM_BLACK', 'VIEW,SUNSET_BOOKING'],
        ['mountain-view-coffee', 'Cà phê view núi', 'Mountain View Coffee', 'T09_MOUNTAIN_PINE', 'SCENIC,OUTDOOR'],
        ['cloud-hunting-coffee', 'Cà phê săn mây', 'Cloud Hunting Coffee', 'T09_MOUNTAIN_PINE', 'SUNRISE_SLOT,CAMPING'],
        ['beachfront-coffee', 'Cà phê sát biển', 'Beachfront Coffee', 'T08_OCEAN_BLUE', 'BEACH,LOUNGE'],
        ['book-cafe', 'Cà phê sách', 'Book Cafe', 'T04_SCANDINAVIAN', 'QUIET_ZONE,LIBRARY'],
        ['coworking-coffee', 'Cà phê Coworking', 'Coworking Coffee', 'T12_MODERN_URBAN', 'HOURLY_DESK,MEETING_ROOM,WIFI'],
        ['pet-cafe', 'Cà phê thú cưng', 'Pet Cafe', 'T19_FAMILY_FRIENDLY', 'PET_ZONE,TICKET'],
        ['acoustic-coffee', 'Cà phê Acoustic', 'Acoustic Coffee', 'T14_INDOCHINE', 'LIVE_MUSIC,EVENT_TICKET,TABLE'],
        ['family-coffee', 'Cà phê gia đình', 'Family Coffee', 'T19_FAMILY_FRIENDLY', 'KIDS_CORNER,PARKING'],
        ['coffee-workshop', 'Cà phê Workshop', 'Coffee Workshop', 'T23_ARTISAN_CRAFT', 'BREWING_CLASS,CUPPING'],
        ['coffee-farm', 'Nông trại cà phê', 'Coffee Farm', 'T15_ORGANIC_FARM', 'FARM_TOUR,HARVEST,ROASTING,RETAIL'],
        ['coffee-roastery', 'Xưởng rang cà phê', 'Coffee Roastery', 'T11_INDUSTRIAL', 'ROASTERY,WHOLESALE,BEANS'],
        ['coffee-bakery', 'Cà phê & Bánh ngọt', 'Coffee & Bakery', 'T06_KOREAN_PASTEL', 'PASTRY,COMBO'],
        ['coffee-spa', 'Cà phê & Spa', 'Coffee & Spa', 'T16_WELLNESS_BEIGE', 'MULTI_SERVICE,WELLNESS'],
        ['coffee-camping', 'Cà phê & Cắm trại', 'Coffee & Camping', 'T20_ADVENTURE_OUTDOOR', 'TENT_SLOT,BBQ,SUNRISE'],
      ],
    ),
  },
  {
    id: 'IG03_RESTAURANT',
    code: 'IG03',
    slug: 'restaurants',
    routeSegment: 'restaurants',
    marketplaceCategories: ['RESTAURANT'],
    unitTypes: ['RESTAURANT'],
    name: l('Nhà hàng & Ẩm thực', 'Restaurants & Dining', '餐厅与美食', 'レストラン・ダイニング'),
    tagline: l('Đặt bàn, gọi món trước, buffet, BBQ, hải sản và ẩm thực bản địa', 'Table booking, pre-order, buffet, BBQ, seafood and fine dining', '订座、提前点餐、自助、烧烤与海鲜', '席予約・事前注文・ビュッフェ・BBQ'),
    iconKey: 'utensils',
    accentHex: '#B91C1C',
    defaultThemeId: 'T21_FINE_DINING',
    defaultPresentation: 'INTERACTIVE_SEATING',
    supportedBookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED', 'BM12_REQUEST_QUOTE'],
    primaryCta: 'BOOK_TABLE',
    secondaryCta: 'CHOOSE_DISH',
    defaultProductFields: ['portionSize', 'cuisine', 'spiceLevel', 'dietary', 'weightUnit', 'cookingMethod'],
    subtypes: makeSubtypes(
      'IG03_RESTAURANT',
      'RST',
      'T21_FINE_DINING',
      ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'],
      'INTERACTIVE_SEATING',
      'BOOK_TABLE',
      [
        ['buffet', 'Nhà hàng Buffet', 'Buffet Restaurant', 'T01_LUXURY_GOLD', 'DINING_SESSION,AGE_PRICING,SEAT'],
        ['bbq', 'Nhà hàng BBQ Nướng', 'BBQ Grill', 'T11_INDUSTRIAL', 'GRILL_TABLE,MEAT_COMBO'],
        ['hotpot', 'Nhà hàng Lẩu', 'Hotpot Restaurant', 'T22_STREET_FOOD', 'BROTH_SELECT,TOPPINGS'],
        ['seafood', 'Nhà hàng Hải sản', 'Seafood Restaurant', 'T08_OCEAN_BLUE', 'WEIGHT_PRICING,COOKING_STYLE'],
        ['fine-dining', 'Fine Dining cao cấp', 'Fine Dining', 'T21_FINE_DINING', 'TASTING_MENU,DIETARY,SEATING_TIME'],
        ['vegetarian', 'Ẩm thực Chay', 'Vegetarian Dining', 'T05_JAPANESE_ZEN', 'VEGAN,ORGANIC'],
        ['vietnamese-cuisine', 'Ẩm thực Việt Nam', 'Vietnamese Cuisine', 'T13_VIETNAMESE_HERITAGE', 'TRADITIONAL,FAMILY_SET'],
        ['japanese-cuisine', 'Ẩm thực Nhật Bản', 'Japanese Cuisine', 'T05_JAPANESE_ZEN', 'OMAKASE,COUNTER'],
        ['korean-cuisine', 'Ẩm thực Hàn Quốc', 'Korean Cuisine', 'T06_KOREAN_PASTEL', 'BBQ,BANCHAN'],
        ['european-cuisine', 'Ẩm thực Âu', 'European Cuisine', 'T04_SCANDINAVIAN', 'WINE_PAIRING,COURSES'],
        ['family-restaurant', 'Nhà hàng gia đình', 'Family Restaurant', 'T19_FAMILY_FRIENDLY', 'KIDS_MENU,LARGE_TABLE'],
        ['garden-restaurant', 'Nhà hàng sân vườn', 'Garden Restaurant', 'T07_TROPICAL_GREEN', 'OUTDOOR,PRIVATE_AREA'],
        ['riverside-restaurant', 'Nhà hàng ven sông', 'Riverside Restaurant', 'T08_OCEAN_BLUE', 'VIEW,SUNSET'],
        ['floating-restaurant', 'Nhà hàng nổi', 'Floating Restaurant', 'T08_OCEAN_BLUE', 'BOAT_ACCESS,SEAFOOD'],
        ['banquet-restaurant', 'Nhà hàng tiệc cưới / Hội nghị', 'Banquet Restaurant', 'T01_LUXURY_GOLD', 'EVENT_QUOTE,CAPACITY'],
        ['street-food', 'Ẩm thực đường phố', 'Street Food', 'T22_STREET_FOOD', 'FAST_ORDER,TAKEAWAY'],
        ['food-court', 'Food Court đa quầy', 'Food Court', 'T18_CREATIVE_COLORFUL', 'MULTI_COUNTER,SHARED_CART'],
        ['cloud-kitchen', 'Bếp trung tâm (Cloud Kitchen)', 'Cloud Kitchen', 'T12_MODERN_URBAN', 'DELIVERY_ONLY,PICKUP'],
        ['office-lunch', 'Cơm trưa văn phòng', 'Office Lunch', 'T03_MINIMAL_WHITE', 'SCHEDULED,RECURRING_PLAN'],
        ['catering', 'Dịch vụ Catering / Tiệc lưu động', 'Catering Service', 'T01_LUXURY_GOLD', 'CUSTOM_QUOTE,EVENT_CAPACITY'],
      ],
    ),
  },
  {
    id: 'IG04_BAKERY',
    code: 'IG04',
    slug: 'bakery',
    routeSegment: 'coffee',
    marketplaceCategories: ['COFFEE', 'SHOPPING'],
    unitTypes: ['COFFEE', 'RETAIL'],
    name: l('Tiệm bánh & Tráng miệng', 'Bakery & Desserts', '烘焙与甜品', 'ベーカリー・スイーツ'),
    tagline: l('Bánh mì thủ công, bánh ngọt Pháp, trà chiều và kem gelato', 'Artisan bakery, French pastry, afternoon tea and gelato', '手工面包、法式甜点与下午茶', 'ベーカリー・パティスリー'),
    iconKey: 'cake',
    accentHex: '#C2410C',
    defaultThemeId: 'T06_KOREAN_PASTEL',
    defaultPresentation: 'VISUAL_EDITORIAL',
    supportedBookingMethods: ['BM07_QUANTITY_BASED', 'BM03_TIME_SLOT'],
    primaryCta: 'PRE_ORDER',
    secondaryCta: 'VIEW_MENU',
    defaultProductFields: ['flavor', 'size', 'allergens', 'bakedAt', 'customMessage'],
    subtypes: makeSubtypes(
      'IG04_BAKERY',
      'BAK',
      'T06_KOREAN_PASTEL',
      ['BM07_QUANTITY_BASED'],
      'VISUAL_EDITORIAL',
      'PRE_ORDER',
      [
        ['artisan-bakery', 'Tiệm bánh mì thủ công', 'Artisan Bakery'],
        ['patisserie', 'Tiệm bánh ngọt Pháp', 'French Patisserie'],
        ['custom-cake', 'Bánh kem thiết kế theo yêu cầu', 'Custom Cake Studio'],
        ['gelato-bar', 'Kem thủ công Gelato', 'Gelato & Ice Cream'],
        ['afternoon-tea', 'Trà chiều & Bánh', 'Afternoon Tea Lounge'],
        ['traditional-sweet', 'Chè & Tráng miệng Việt', 'Vietnamese Desserts'],
      ],
    ),
  },
  {
    id: 'IG05_SPA',
    code: 'IG05',
    slug: 'spa',
    routeSegment: 'spa',
    marketplaceCategories: ['SPA'],
    unitTypes: ['SPA', 'YOGA'],
    name: l('Spa & Trị liệu', 'Spa & Wellness', '水疗与康养', 'スパ・ウェルネス'),
    tagline: l('Massage thảo mộc, spa cặp đôi, trị liệu đá nóng và wellness retreat', 'Herbal massage, couple spa, hot stone therapy and retreats', '草本水疗、双人Spa与疗愈', 'ハーブスパ・カップルスパ・療養'),
    iconKey: 'sparkles',
    accentHex: '#0F766E',
    defaultThemeId: 'T16_WELLNESS_BEIGE',
    defaultPresentation: 'GALLERY_SELECTION',
    supportedBookingMethods: ['BM09_APPOINTMENT_BASED', 'BM11_PACKAGE_BASED'],
    primaryCta: 'BOOK_APPOINTMENT',
    secondaryCta: 'CHOOSE_SPECIALIST',
    defaultProductFields: ['durationMinutes', 'treatmentSteps', 'includedProducts', 'therapistSkill', 'roomType'],
    subtypes: makeSubtypes(
      'IG05_SPA',
      'SPA',
      'T16_WELLNESS_BEIGE',
      ['BM09_APPOINTMENT_BASED'],
      'GALLERY_SELECTION',
      'BOOK_APPOINTMENT',
      [
        ['day-spa', 'Day Spa thư giãn', 'Day Spa', 'T16_WELLNESS_BEIGE'],
        ['luxury-spa', 'Luxury Spa cao cấp', 'Luxury Spa', 'T01_LUXURY_GOLD'],
        ['couple-spa', 'Spa cặp đôi', 'Couple Spa', 'T05_JAPANESE_ZEN', 'SIMULTANEOUS_STAFF,COUPLE_ROOM'],
        ['foot-massage', 'Massage chân', 'Foot Massage', 'T13_VIETNAMESE_HERITAGE'],
        ['herbal-spa', 'Spa thảo mộc bản địa', 'Herbal Spa', 'T15_ORGANIC_FARM'],
        ['head-spa', 'Gội đầu dưỡng sinh (Head Spa)', 'Head Spa', 'T05_JAPANESE_ZEN'],
        ['wellness-retreat', 'Wellness Retreat', 'Wellness Retreat', 'T09_MOUNTAIN_PINE'],
      ],
    ),
  },
  {
    id: 'IG06_BEAUTY',
    code: 'IG06',
    slug: 'salons',
    routeSegment: 'salons',
    marketplaceCategories: ['SPA'],
    unitTypes: ['SALON'],
    name: l('Làm đẹp & Chăm sóc cá nhân', 'Beauty & Personal Care', '美容与个人护理', 'ビューティー・ケア'),
    tagline: l('Hair salon, barber shop, nail studio và trang điểm chuyên nghiệp', 'Hair salon, barber shop, nail studio and makeup artists', '美发、男士理发、美甲与彩妆', 'ヘアサロン・ネイル・メイク'),
    iconKey: 'scissors',
    accentHex: '#9D174D',
    defaultThemeId: 'T24_CONTEMPORARY_FASHION',
    defaultPresentation: 'STYLIST_PORTFOLIO',
    supportedBookingMethods: ['BM09_APPOINTMENT_BASED'],
    primaryCta: 'CHOOSE_SPECIALIST',
    secondaryCta: 'CHOOSE_DESIGN',
    defaultProductFields: ['hairLength', 'designCode', 'colorPalette', 'durationMinutes', 'specialistLevel'],
    subtypes: makeSubtypes(
      'IG06_BEAUTY',
      'BEA',
      'T24_CONTEMPORARY_FASHION',
      ['BM09_APPOINTMENT_BASED'],
      'STYLIST_PORTFOLIO',
      'CHOOSE_SPECIALIST',
      [
        ['hair-salon', 'Hair Salon thiết kế tóc', 'Hair Salon', 'T24_CONTEMPORARY_FASHION', 'HAIR_LENGTH,STYLIST,COMBO'],
        ['barber-shop', 'Barber Shop nam', 'Barber Shop', 'T11_INDUSTRIAL', 'BARBER,GROOMING'],
        ['nail-studio', 'Nail Studio nghệ thuật', 'Nail Studio', 'T06_KOREAN_PASTEL', 'NAIL_DESIGN,COLOR,TECHNICIAN'],
        ['makeup-studio', 'Makeup Studio', 'Makeup Studio', 'T02_PREMIUM_BLACK', 'EVENT_MAKEUP,PORTFOLIO'],
        ['yoga-studio', 'Yoga Studio', 'Yoga Studio', 'T05_JAPANESE_ZEN', 'GROUP_CLASS,PRIVATE_COACH'],
        ['pilates-studio', 'Pilates Studio', 'Pilates Studio', 'T03_MINIMAL_WHITE', 'EQUIPMENT_CAPACITY,REFORMER,COACH'],
      ],
    ),
  },
  {
    id: 'IG07_SPORTS',
    code: 'IG07',
    slug: 'sports',
    routeSegment: 'sports',
    marketplaceCategories: ['TICKET', 'EXPERIENCE'],
    unitTypes: ['SPORTS'],
    name: l('Thể thao & Thể hình', 'Sports & Fitness', '体育与健身', 'スポーツ・フィットネス'),
    tagline: l('Sân pickleball, tennis, cầu lông, bóng đá, golf, gym và bơi lội', 'Pickleball, tennis, badminton, football, golf, gym and swimming', '匹克球、网球、羽毛球、高尔夫与健身', 'ピックルボール・テニス・ゴルフ'),
    iconKey: 'trophy',
    accentHex: '#0284C7',
    defaultThemeId: 'T17_SPORT_DYNAMIC',
    defaultPresentation: 'TIME_SLOT_MATRIX',
    supportedBookingMethods: ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT', 'BM11_PACKAGE_BASED'],
    primaryCta: 'BOOK_COURT',
    secondaryCta: 'GROUP_BOOKING',
    defaultProductFields: ['courtSurface', 'indoorOutdoor', 'lighting', 'peakPrice', 'equipmentRental', 'coachAvailable'],
    subtypes: makeSubtypes(
      'IG07_SPORTS',
      'SPT',
      'T17_SPORT_DYNAMIC',
      ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT'],
      'TIME_SLOT_MATRIX',
      'BOOK_COURT',
      [
        ['pickleball', 'Sân Pickleball', 'Pickleball Courts', 'T17_SPORT_DYNAMIC', 'COURTS,PADDLES,COACH'],
        ['tennis', 'Sân Tennis', 'Tennis Courts', 'T17_SPORT_DYNAMIC', 'COURTS,LIGHTING,COACH'],
        ['badminton', 'Sân Cầu lông', 'Badminton Courts', 'T12_MODERN_URBAN', 'INDOOR_COURTS,RACKET'],
        ['football', 'Sân Bóng đá mini', 'Mini Football Pitch', 'T17_SPORT_DYNAMIC', 'TEAM_BOOKING,NIGHT_SLOT'],
        ['golf', 'Sân Golf & Driving Range', 'Golf & Tee Times', 'T01_LUXURY_GOLD', 'TEE_TIME,CADDY,CLUBS'],
        ['swimming', 'Bể bơi & Bơi lội', 'Swimming Pool', 'T08_OCEAN_BLUE', 'LANE_SLOT,DAY_PASS'],
        ['gym', 'Phòng Gym & Fitness', 'Gym & Fitness', 'T02_PREMIUM_BLACK', 'MEMBERSHIP,PT_SESSION'],
        ['boxing', 'Boxing & Võ thuật', 'Boxing & Martial Arts', 'T11_INDUSTRIAL', 'CLASS_SLOT,COACH'],
        ['yoga-fitness', 'Studio Yoga', 'Yoga Studio', 'T05_JAPANESE_ZEN', 'GROUP_CLASS,MAT'],
        ['pilates-fitness', 'Studio Pilates', 'Pilates Reformer', 'T03_MINIMAL_WHITE', 'REFORMER,EQUIPMENT'],
      ],
    ),
  },
  {
    id: 'IG08_ENTERTAINMENT',
    code: 'IG08',
    slug: 'entertainment',
    routeSegment: 'entertainment',
    marketplaceCategories: ['TICKET', 'EXPERIENCE'],
    unitTypes: ['ENTERTAINMENT'],
    name: l('Giải trí & Vui chơi', 'Entertainment', '娱乐与休闲', 'エンターテインメント'),
    tagline: l('Karaoke, bowling, bida, board game, escape room và khu vui chơi trẻ em', 'Karaoke, bowling, billiards, board games, escape rooms and kids play', 'KTV、保龄球、台球、桌游与儿童乐园', 'カラオケ・ボウリング・ビリヤード'),
    iconKey: 'music',
    accentHex: '#7C3AED',
    defaultThemeId: 'T18_CREATIVE_COLORFUL',
    defaultPresentation: 'PRICE_LIST',
    supportedBookingMethods: ['BM08_RESOURCE_BASED', 'BM06_TICKET_BASED', 'BM03_TIME_SLOT'],
    primaryCta: 'BUY_TICKET',
    secondaryCta: 'BOOK_TABLE',
    defaultProductFields: ['roomCapacity', 'hourlyRate', 'ageRange', 'fbMenuAvailable'],
    subtypes: makeSubtypes(
      'IG08_ENTERTAINMENT',
      'ENT',
      'T18_CREATIVE_COLORFUL',
      ['BM08_RESOURCE_BASED', 'BM06_TICKET_BASED'],
      'PRICE_LIST',
      'BUY_TICKET',
      [
        ['bowling', 'Trung tâm Bowling', 'Bowling Center', 'T17_SPORT_DYNAMIC'],
        ['billiards', 'CLB Bida / Billiards', 'Billiards Lounge', 'T02_PREMIUM_BLACK', 'TABLE_RATE,REFRESHMENTS'],
        ['karaoke', 'Karaoke giải trí', 'Karaoke Rooms', 'T02_PREMIUM_BLACK', 'ROOM_CAPACITY,HOURLY,FOOD'],
        ['board-game-cafe', 'Board Game Cafe', 'Board Game Cafe', 'T18_CREATIVE_COLORFUL'],
        ['escape-room', 'Escape Room', 'Escape Room', 'T11_INDUSTRIAL'],
        ['kids-play-center', 'Khu vui chơi trẻ em', "Children's Play Center", 'T19_FAMILY_FRIENDLY', 'AGE_RANGE,ADULT_ENTRY,BIRTHDAY'],
        ['indoor-entertainment', 'Khu giải trí trong nhà', 'Indoor Arcade & Fun', 'T18_CREATIVE_COLORFUL'],
        ['adventure-park', 'Công viên mạo hiểm ngoài trời', 'Outdoor Adventure Park', 'T20_ADVENTURE_OUTDOOR'],
      ],
    ),
  },
  {
    id: 'IG09_VEHICLES',
    code: 'IG09',
    slug: 'vehicles',
    routeSegment: 'vehicles',
    marketplaceCategories: ['MOTORBIKE', 'CAR', 'TRANSFER'],
    unitTypes: ['MOTORBIKE', 'CAR'],
    name: l('Thuê xe & Di chuyển', 'Vehicles & Transport', '租车与出行', 'レンタル車両・送迎'),
    tagline: l('Thuê xe máy, ô tô tự lái, xe đưa đón sân bay có tài xế', 'Motorbike, car rentals and airport transfers', '摩托、自驾租车与接送机', 'バイク・レンタカー・送迎'),
    iconKey: 'bike',
    accentHex: '#0F172A',
    defaultThemeId: 'T11_INDUSTRIAL',
    defaultPresentation: 'VEHICLE_COMPARISON',
    supportedBookingMethods: ['BM02_DURATION_BASED', 'BM08_RESOURCE_BASED'],
    primaryCta: 'RENT_VEHICLE',
    secondaryCta: 'ADD_TO_TRIP',
    defaultProductFields: ['brand', 'transmission', 'year', 'depositVnd', 'deliveryAvailable'],
    subtypes: makeSubtypes(
      'IG09_VEHICLES',
      'VEH',
      'T11_INDUSTRIAL',
      ['BM02_DURATION_BASED'],
      'VEHICLE_COMPARISON',
      'RENT_VEHICLE',
      [
        ['motorbike-rental', 'Thuê xe máy', 'Motorbike Rental'],
        ['electric-scooter', 'Thuê xe máy điện', 'Electric Scooter Rental'],
        ['self-drive-car', 'Thuê ô tô tự lái', 'Self-Drive Car'],
        ['chauffeur-car', 'Xe du lịch có tài xế', 'Chauffeur Service'],
        ['airport-transfer', 'Đưa đón sân bay', 'Airport Transfer'],
        ['limousine-bus', 'Xe Limousine liên tỉnh', 'Limousine Shuttle'],
      ],
    ),
  },
  {
    id: 'IG10_TOURS',
    code: 'IG10',
    slug: 'tours',
    routeSegment: 'tours',
    marketplaceCategories: ['TOUR'],
    unitTypes: ['TOUR'],
    name: l('Tour & Du lịch', 'Tours & Travel', '旅游与行程', 'ツアー・旅行'),
    tagline: l('Tour trong ngày, khám phá đảo, food tour và lịch trình riêng', 'Day tours, island hopping, food tours and custom trips', '一日游、跳岛游、美食团与定制行程', '日帰り・アイランド・グルメツアー'),
    iconKey: 'compass',
    accentHex: '#0284C7',
    defaultThemeId: 'T08_OCEAN_BLUE',
    defaultPresentation: 'CALENDAR_AVAILABILITY',
    supportedBookingMethods: ['BM04_SEAT_BASED', 'BM12_REQUEST_QUOTE'],
    primaryCta: 'BOOK_TOUR',
    secondaryCta: 'GROUP_BOOKING',
    defaultProductFields: ['departureDate', 'duration', 'guideLanguage', 'pickupArea', 'includedMeals'],
    subtypes: makeSubtypes(
      'IG10_TOURS',
      'TOR',
      'T08_OCEAN_BLUE',
      ['BM04_SEAT_BASED'],
      'CALENDAR_AVAILABILITY',
      'BOOK_TOUR',
      [
        ['day-tour', 'Tour trong ngày', 'Day Tour'],
        ['island-tour', 'Tour biển đảo', 'Island Tour'],
        ['food-tour', 'Food Tour bản địa', 'Local Food Tour'],
        ['trekking-tour', 'Tour trekking / Leo núi', 'Trekking Tour'],
        ['city-tour', 'City Tour văn hóa', 'City Cultural Tour'],
        ['private-tour', 'Tour thiết kế riêng', 'Private Custom Tour'],
      ],
    ),
  },
  {
    id: 'IG11_CRAFT',
    code: 'IG11',
    slug: 'craft-villages',
    routeSegment: 'craft-villages',
    marketplaceCategories: ['EXPERIENCE'],
    unitTypes: ['WORKSHOP'],
    name: l('Làng nghề & Văn hóa', 'Craft Villages & Culture', '手工艺村与文化', '伝統工芸・文化体験'),
    tagline: l('Làm gốm, dệt thổ cẩm, đan tre, làm đèn lồng, nón lá và khắc gỗ', 'Pottery, weaving, bamboo craft, lantern making and wood carving', '陶艺、织锦、竹编、灯笼与木雕', '陶芸・織物・竹細工・ランタン'),
    iconKey: 'palette',
    accentHex: '#B45309',
    defaultThemeId: 'T23_ARTISAN_CRAFT',
    defaultPresentation: 'WORKSHOP_SESSIONS',
    supportedBookingMethods: ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION'],
    primaryCta: 'ENROLL_CLASS',
    secondaryCta: 'GROUP_BOOKING',
    defaultProductFields: ['artisanName', 'materialsIncluded', 'takeHomeProduct', 'language', 'ageRange'],
    subtypes: makeSubtypes(
      'IG11_CRAFT',
      'CRF',
      'T23_ARTISAN_CRAFT',
      ['BM04_SEAT_BASED'],
      'WORKSHOP_SESSIONS',
      'ENROLL_CLASS',
      [
        ['pottery', 'Làm gốm thủ công', 'Pottery Making', 'T23_ARTISAN_CRAFT'],
        ['traditional-weaving', 'Dệt vải truyền thống', 'Traditional Weaving', 'T13_VIETNAMESE_HERITAGE'],
        ['bamboo-craft', 'Đan tre nứa', 'Bamboo Craft', 'T15_ORGANIC_FARM'],
        ['lantern-making', 'Làm đèn lồng', 'Lantern Making', 'T13_VIETNAMESE_HERITAGE'],
        ['traditional-painting', 'Vẽ tranh dân gian', 'Traditional Painting', 'T14_INDOCHINE'],
        ['incense-making', 'Làm nhang thảo mộc', 'Incense Making', 'T16_WELLNESS_BEIGE'],
        ['wood-carving', 'Điêu khắc gỗ', 'Wood Carving', 'T23_ARTISAN_CRAFT'],
        ['conical-hat', 'Làm nón lá', 'Conical Hat Making', 'T13_VIETNAMESE_HERITAGE'],
        ['leather-craft', 'Làm đồ da thủ công', 'Leather Craft', 'T10_VINTAGE_COFFEE'],
        ['jewelry-making', 'Chế tác trang sức bạc', 'Jewelry Making', 'T01_LUXURY_GOLD'],
        ['local-culture', 'Hoạt động văn hóa bản địa', 'Local Cultural Activities', 'T13_VIETNAMESE_HERITAGE'],
      ],
    ),
  },
  {
    id: 'IG12_WORKSHOPS',
    code: 'IG12',
    slug: 'workshops',
    routeSegment: 'workshops',
    marketplaceCategories: ['EXPERIENCE'],
    unitTypes: ['WORKSHOP'],
    name: l('Workshop & Lớp học', 'Workshops & Education', '工作坊与课程', 'ワークショップ・講座'),
    tagline: l('Pha chế, rang cà phê, nấu ăn, làm bánh, nến thơm, nước hoa và trà đạo', 'Coffee brewing, roasting, cooking, baking, candles, perfume and tea', '咖啡烘焙、烹饪、香薰蜡烛、调香与茶道', 'コーヒー・料理・キャンドル・茶道'),
    iconKey: 'graduation',
    accentHex: '#C26D27',
    defaultThemeId: 'T23_ARTISAN_CRAFT',
    defaultPresentation: 'WORKSHOP_SESSIONS',
    supportedBookingMethods: ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION', 'BM12_REQUEST_QUOTE'],
    primaryCta: 'ENROLL_CLASS',
    secondaryCta: 'REQUEST_QUOTE',
    defaultProductFields: ['instructor', 'skillLevel', 'durationMinutes', 'materialsIncluded', 'language', 'takeHomeProduct'],
    subtypes: makeSubtypes(
      'IG12_WORKSHOPS',
      'WSP',
      'T23_ARTISAN_CRAFT',
      ['BM04_SEAT_BASED', 'BM10_MULTI_SESSION'],
      'WORKSHOP_SESSIONS',
      'ENROLL_CLASS',
      [
        ['coffee-brewing', 'Pha chế cà phê thủ công', 'Coffee Brewing', 'T10_VINTAGE_COFFEE'],
        ['coffee-roasting', 'Rang cà phê thủ công', 'Coffee Roasting', 'T11_INDUSTRIAL'],
        ['coffee-cupping', 'Thử nếm cà phê (Cupping)', 'Coffee Cupping', 'T03_MINIMAL_WHITE'],
        ['vietnamese-cooking', 'Lớp nấu ăn Việt Nam', 'Vietnamese Cooking', 'T13_VIETNAMESE_HERITAGE'],
        ['baking-class', 'Workshop làm bánh', 'Baking Workshop', 'T06_KOREAN_PASTEL'],
        ['candle-making', 'Làm nến thơm', 'Candle Making', 'T16_WELLNESS_BEIGE'],
        ['perfume-making', 'Pha chế nước hoa', 'Perfume Making', 'T24_CONTEMPORARY_FASHION'],
        ['flower-arrangement', 'Cắm hoa nghệ thuật', 'Flower Arrangement', 'T04_SCANDINAVIAN'],
        ['photography-class', 'Workshop nhiếp ảnh', 'Photography Workshop', 'T02_PREMIUM_BLACK'],
        ['tea-ceremony', 'Trà đạo & Thưởng trà', 'Tea Ceremony', 'T05_JAPANESE_ZEN'],
      ],
    ),
  },
  {
    id: 'IG13_FARM',
    code: 'IG13',
    slug: 'farms',
    routeSegment: 'farms',
    marketplaceCategories: ['EXPERIENCE', 'TICKET'],
    unitTypes: ['FARM', 'CAMPING'],
    name: l('Nông nghiệp & Trang trại', 'Agriculture & Farm Experiences', '农业与庄园体验', '農業・ファーム体験'),
    tagline: l('Thu hoạch cà phê, hái trà, hái trái cây, câu cá và tham quan nông trại', 'Coffee harvest, tea picking, fruit picking, fishing and farm tours', '咖啡采摘、采茶、摘果与垂钓', '収穫・茶摘み・釣り・農園ツアー'),
    iconKey: 'sprout',
    accentHex: '#15803D',
    defaultThemeId: 'T15_ORGANIC_FARM',
    defaultPresentation: 'TICKET_SELECTION',
    supportedBookingMethods: ['BM06_TICKET_BASED', 'BM04_SEAT_BASED'],
    primaryCta: 'BUY_TICKET',
    secondaryCta: 'BOOK_COMBO',
    defaultProductFields: ['season', 'includedHarvestKg', 'ageSuitability', 'weatherPolicy'],
    subtypes: makeSubtypes(
      'IG13_FARM',
      'FRM',
      'T15_ORGANIC_FARM',
      ['BM06_TICKET_BASED'],
      'TICKET_SELECTION',
      'BUY_TICKET',
      [
        ['tea-harvesting', 'Hái trà & Tham quan đồi chè', 'Tea Harvesting', 'T09_MOUNTAIN_PINE'],
        ['coffee-harvesting', 'Thu hoạch cà phê mùa vụ', 'Coffee Harvesting', 'T15_ORGANIC_FARM'],
        ['fruit-picking', 'Hái trái cây tại vườn', 'Fruit Picking', 'T07_TROPICAL_GREEN'],
        ['farm-experience', 'Trải nghiệm nông trại hữu cơ', 'Farm Experience', 'T15_ORGANIC_FARM'],
        ['fishing-experience', 'Câu cá giải trí ven sông', 'Fishing Experience', 'T08_OCEAN_BLUE'],
        ['camping-park', 'Cắm trại & Nông trại dã ngoại', 'Camping & Farm Park', 'T20_ADVENTURE_OUTDOOR'],
      ],
    ),
  },
  {
    id: 'IG14_EVENTS',
    code: 'IG14',
    slug: 'events',
    routeSegment: 'workshops',
    marketplaceCategories: ['EXPERIENCE', 'PACKAGE'],
    unitTypes: ['EVENT_SPACE', 'PHOTOGRAPHY'],
    name: l('Sự kiện & Sáng tạo', 'Events & Creative Services', '活动与创意服务', 'イベント・クリエイティブ'),
    tagline: l('Chụp ảnh, thuê trang phục, không gian sự kiện và team building', 'Photography, costume rental, event venues and team building', '摄影、服装租赁与活动场地', '撮影・衣装・イベント会場'),
    iconKey: 'camera',
    accentHex: '#4F46E5',
    defaultThemeId: 'T18_CREATIVE_COLORFUL',
    defaultPresentation: 'PACKAGE_CARDS',
    supportedBookingMethods: ['BM03_TIME_SLOT', 'BM12_REQUEST_QUOTE', 'BM11_PACKAGE_BASED'],
    primaryCta: 'REQUEST_QUOTE',
    secondaryCta: 'BOOK_COMBO',
    defaultProductFields: ['capacity', 'durationHours', 'equipmentIncluded', 'crewCount'],
    subtypes: makeSubtypes(
      'IG14_EVENTS',
      'EVT',
      'T18_CREATIVE_COLORFUL',
      ['BM12_REQUEST_QUOTE'],
      'PACKAGE_CARDS',
      'REQUEST_QUOTE',
      [
        ['photo-studio', 'Studio chụp ảnh nghệ thuật', 'Photography Studio', 'T24_CONTEMPORARY_FASHION'],
        ['costume-rental', 'Thuê trang phục & Concept', 'Costume Rental', 'T13_VIETNAMESE_HERITAGE'],
        ['event-venue', 'Không gian tổ chức sự kiện', 'Event Space', 'T01_LUXURY_GOLD'],
        ['wedding-concept', 'Dịch vụ tiệc cưới ngoài trời', 'Outdoor Wedding Service', 'T04_SCANDINAVIAN'],
        ['team-building', 'Tổ chức Team Building', 'Team Building', 'T20_ADVENTURE_OUTDOOR'],
        ['private-dining-event', 'Tiệc riêng tư & Sinh nhật', 'Private Event & Birthday', 'T19_FAMILY_FRIENDLY'],
      ],
    ),
  },
  {
    id: 'IG15_RETAIL',
    code: 'IG15',
    slug: 'shops',
    routeSegment: 'shops',
    marketplaceCategories: ['SHOPPING'],
    unitTypes: ['RETAIL'],
    name: l('Bán lẻ & Đặc sản địa phương', 'Retail & Local Products', '零售与当地特产', 'ショップ・特産品'),
    tagline: l('Cà phê rang xay, trà, đồ thủ công, quà tặng và đặc sản vùng miền', 'Roasted coffee, tea, handicrafts, souvenirs and local specialties', '烘焙咖啡豆、茶叶、手工艺品与伴手礼', '焙煎豆・茶・工芸品・お土産'),
    iconKey: 'shopping-bag',
    accentHex: '#D97706',
    defaultThemeId: 'T23_ARTISAN_CRAFT',
    defaultPresentation: 'GRID_MENU',
    supportedBookingMethods: ['BM07_QUANTITY_BASED'],
    primaryCta: 'BUY_PRODUCT',
    secondaryCta: 'ADD_TO_CART',
    defaultProductFields: ['sku', 'weight', 'origin', 'stockQty', 'expiryInfo'],
    subtypes: makeSubtypes(
      'IG15_RETAIL',
      'RET',
      'T23_ARTISAN_CRAFT',
      ['BM07_QUANTITY_BASED'],
      'GRID_MENU',
      'BUY_PRODUCT',
      [
        ['coffee-retail', 'Cửa hàng cà phê hạt & dụng cụ', 'Coffee Beans & Gear'],
        ['specialty-tea', 'Cửa hàng trà đặc sản', 'Specialty Tea Shop'],
        ['local-souvenirs', 'Đặc sản & Quà tặng địa phương', 'Local Specialties & Gifts'],
        ['handicraft-shop', 'Cửa hàng đồ thủ công mỹ nghệ', 'Handicraft Store'],
        ['organic-market', 'Nông sản hữu cơ', 'Organic Farm Market'],
        ['fashion-boutique', 'Thời trang thiết kế bản địa', 'Local Fashion Boutique'],
      ],
    ),
  },
];

export const ALL_BUSINESS_SUBTYPES: BusinessSubtype[] = INDUSTRY_TAXONOMY.flatMap((g) => g.subtypes);

export function getIndustryGroupById(id: IndustryGroupId): IndustryGroup | undefined {
  return INDUSTRY_TAXONOMY.find((g) => g.id === id);
}

export function getIndustryGroupByRoute(segment: string): IndustryGroup | undefined {
  return INDUSTRY_TAXONOMY.find((g) => g.slug === segment || g.routeSegment === segment);
}

export function getSubtypeByCode(code: string): BusinessSubtype | undefined {
  return ALL_BUSINESS_SUBTYPES.find((s) => s.code === code);
}

export const MULTI_SERVICE_CONCEPTS: {
  id: string;
  title: LocalizedText;
  units: ServiceUnitType[];
  summary: LocalizedText;
  themeId: string;
}[] = [
  { id: 'ms-01', title: l('Coffee Farm', 'Coffee Farm'), units: ['COFFEE', 'WORKSHOP', 'FARM', 'RETAIL'], summary: l('Cà phê + Workshop + Farm Tour + Bán lẻ', 'Coffee + Workshop + Farm Tour + Retail'), themeId: 'T15_ORGANIC_FARM' },
  { id: 'ms-02', title: l('Mountain Retreat', 'Mountain Retreat'), units: ['STAY', 'SPA', 'YOGA', 'RESTAURANT'], summary: l('Homestay + Spa + Yoga + Nhà hàng', 'Homestay + Spa + Yoga + Restaurant'), themeId: 'T09_MOUNTAIN_PINE' },
  { id: 'ms-03', title: l('Beach Club', 'Beach Club'), units: ['RESTAURANT', 'COFFEE', 'SPORTS', 'EVENT_SPACE'], summary: l('Nhà hàng + Cafe + Hồ bơi + Sự kiện', 'Restaurant + Cafe + Pool + Events'), themeId: 'T08_OCEAN_BLUE' },
  { id: 'ms-04', title: l('Sports Complex', 'Sports Complex'), units: ['SPORTS', 'COFFEE', 'RETAIL'], summary: l('Pickleball + Gym + Coffee + Dụng cụ', 'Pickleball + Gym + Coffee + Equipment'), themeId: 'T17_SPORT_DYNAMIC' },
  { id: 'ms-05', title: l('Creative Studio', 'Creative Studio'), units: ['PHOTOGRAPHY', 'SALON', 'RETAIL'], summary: l('Chụp ảnh + Makeup + Thuê trang phục', 'Photography + Makeup + Costume Rental'), themeId: 'T24_CONTEMPORARY_FASHION' },
  { id: 'ms-06', title: l('Eco Resort', 'Eco Resort'), units: ['STAY', 'SPA', 'FARM', 'TOUR'], summary: l('Lưu trú + Spa + Farm + Tour', 'Stay + Spa + Farm + Tours'), themeId: 'T07_TROPICAL_GREEN' },
  { id: 'ms-07', title: l('Cultural Village', 'Cultural Village'), units: ['WORKSHOP', 'RESTAURANT', 'RETAIL'], summary: l('Thủ công + Workshop + Ẩm thực bản địa', 'Handicrafts + Workshops + Local Food'), themeId: 'T13_VIETNAMESE_HERITAGE' },
  { id: 'ms-08', title: l('Family Center', 'Family Center'), units: ['COFFEE', 'ENTERTAINMENT', 'EVENT_SPACE'], summary: l('Cà phê + Khu trẻ em + Sinh nhật', 'Coffee + Kids Activities + Birthdays'), themeId: 'T19_FAMILY_FRIENDLY' },
  { id: 'ms-09', title: l('Camping Park', 'Camping Park'), units: ['CAMPING', 'RESTAURANT', 'TOUR'], summary: l('Cắm trại + BBQ + Hoạt động ngoài trời', 'Camping + BBQ + Outdoor Activities'), themeId: 'T20_ADVENTURE_OUTDOOR' },
  { id: 'ms-10', title: l('Entertainment Center', 'Entertainment Center'), units: ['ENTERTAINMENT', 'RESTAURANT', 'COFFEE'], summary: l('Karaoke + Bowling + Bida + Ẩm thực', 'Karaoke + Bowling + Billiards + Food'), themeId: 'T02_PREMIUM_BLACK' },
  { id: 'ms-11', title: l('Tea House', 'Tea House'), units: ['COFFEE', 'WORKSHOP', 'RETAIL'], summary: l('Trà đạo + Workshop + Cửa hàng trà', 'Tea Ceremony + Workshop + Shop'), themeId: 'T05_JAPANESE_ZEN' },
  { id: 'ms-12', title: l('Lifestyle Center', 'Lifestyle Center'), units: ['COFFEE', 'YOGA', 'SPA'], summary: l('Cà phê + Coworking + Yoga + Spa', 'Coffee + Coworking + Yoga + Spa'), themeId: 'T04_SCANDINAVIAN' },
  { id: 'ms-13', title: l('Boutique Hotel', 'Boutique Hotel'), units: ['STAY', 'COFFEE', 'SPA', 'TOUR'], summary: l('Khách sạn + Rooftop Cafe + Spa + Tour', 'Hotel + Rooftop Cafe + Spa + Tours'), themeId: 'T12_MODERN_URBAN' },
  { id: 'ms-14', title: l('Agricultural Park', 'Agricultural Park'), units: ['FARM', 'RESTAURANT', 'WORKSHOP'], summary: l('Nông trại + Nhà hàng + Workshop + Vé', 'Farm + Restaurant + Workshop + Tickets'), themeId: 'T15_ORGANIC_FARM' },
  { id: 'ms-15', title: l('Riverside Garden', 'Riverside Garden'), units: ['FARM', 'RESTAURANT', 'CAMPING'], summary: l('Câu cá + Nhà hàng + BBQ + Cắm trại', 'Fishing + Restaurant + BBQ + Camping'), themeId: 'T08_OCEAN_BLUE' },
];
