import { HERO_ASSETS } from '../../config/brand';
import type { DemoDatabase } from '../../types/domain';
import type {
  AttractionTicket,
  CommissionEntry,
  CommissionRule,
  Conversation,
  CustomerAccount,
  CustomerOrder,
  Destination,
  DisputeTicket,
  DistributionMode,
  DistributionRequest,
  ExperienceProduct,
  GuestServiceRequest,
  GuestSession,
  HomepageSectionConfig,
  MarketplaceCategory,
  MarketplaceDatabase,
  MarketplaceListing,
  MarketplacePartner,
  PartnerBusinessType,
  PartnerQuotation,
  PartnerSubOrder,
  PartnerWebsite,
  ReviewItem,
  RfqRequest,
  SettlementBatch,
  TourDeparture,
  TourProduct,
  TransferProduct,
  TravelGuide,
  TravelPackage,
  TravelVideo,
  VehicleUnit,
  VoucherRule,
  WebsiteThemeCode,
} from '../../types/marketplace';
import { addDaysIso, todayIso } from '../../utils/date';

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const IMAGE_POOL = {
  stay: [HERO_ASSETS.centralHotel, HERO_ASSETS.oceanResort, HERO_ASSETS.loginHero, HERO_ASSETS.marketplaceHero],
  tour: [HERO_ASSETS.tourHoiAn, HERO_ASSETS.marketplaceHero, HERO_ASSETS.oceanResort],
  ride: [HERO_ASSETS.rideDaLat, HERO_ASSETS.loginHero, HERO_ASSETS.centralHotel],
};

const DEST_SEEDS: { name: string; en: string; zh: string; ja: string; region: Destination['region']; lat: number; lng: number; popular: boolean; best: string; tagline: string }[] = [
  { name: 'Phú Quốc', en: 'Phu Quoc', zh: '富国岛', ja: 'フーコック', region: 'SOUTH', lat: 10.2899, lng: 103.984, popular: true, best: '11–4', tagline: 'Đảo ngọc biển xanh & nghỉ dưỡng hoàng hôn' },
  { name: 'Đà Lạt', en: 'Da Lat', zh: '大叻', ja: 'ダラット', region: 'HIGHLANDS', lat: 11.9404, lng: 108.4583, popular: true, best: '12–3', tagline: 'Thành phố ngàn thông & khí hậu mát lạnh' },
  { name: 'Đà Nẵng', en: 'Da Nang', zh: '岘港', ja: 'ダナン', region: 'CENTRAL', lat: 16.0544, lng: 108.2022, popular: true, best: '3–8', tagline: 'Thành phố biển hiện đại & cầu Rồng rực rỡ' },
  { name: 'Hội An', en: 'Hoi An', zh: '会安', ja: 'ホイアン', region: 'CENTRAL', lat: 15.8801, lng: 108.338, popular: true, best: '2–5', tagline: 'Phố cổ đèn lồng & ẩm thực di sản' },
  { name: 'Nha Trang', en: 'Nha Trang', zh: '芽庄', ja: 'ニャチャン', region: 'CENTRAL', lat: 12.2388, lng: 109.1967, popular: true, best: '1–8', tagline: 'Vịnh biển tuyệt đẹp & lặn ngắm san hô' },
  { name: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City', zh: '胡志明市', ja: 'ホーチミン', region: 'SOUTH', lat: 10.8231, lng: 106.6297, popular: true, best: '12–4', tagline: 'Nhịp sống sôi động & boutique giữa lòng đô thị' },
  { name: 'Hà Nội', en: 'Hanoi', zh: '河内', ja: 'ハノイ', region: 'NORTH', lat: 21.0285, lng: 105.8542, popular: true, best: '9–11', tagline: 'Phố cổ nghìn năm & văn hóa cà phê vỉa hè' },
  { name: 'Hạ Long', en: 'Ha Long', zh: '下龙湾', ja: 'ハロン湾', region: 'NORTH', lat: 20.9101, lng: 107.1839, popular: true, best: '10–4', tagline: 'Kỳ quan vịnh đá vôi & du thuyền đêm' },
  { name: 'Sa Pa', en: 'Sa Pa', zh: '沙坝', ja: 'サパ', region: 'NORTH', lat: 22.3364, lng: 103.8438, popular: true, best: '9–11', tagline: 'Ruộng bậc thang & đỉnh Fansipan mây phủ' },
  { name: 'Ninh Bình', en: 'Ninh Binh', zh: '宁平', ja: 'ニンビン', region: 'NORTH', lat: 20.2506, lng: 105.9745, popular: true, best: '4–6', tagline: 'Tràng An non nước hữu tình' },
  { name: 'Huế', en: 'Hue', zh: '顺化', ja: 'フエ', region: 'CENTRAL', lat: 16.4637, lng: 107.5909, popular: false, best: '1–4', tagline: 'Cố đô trầm mặc & ẩm thực cung đình' },
  { name: 'Quy Nhơn', en: 'Quy Nhon', zh: '归仁', ja: 'クイニョン', region: 'CENTRAL', lat: 13.7829, lng: 109.2197, popular: true, best: '3–9', tagline: 'Eo Gió hoang sơ & hải sản tươi ngon' },
  { name: 'Mũi Né', en: 'Mui Ne', zh: '美奈', ja: 'ムイネー', region: 'SOUTH', lat: 10.9333, lng: 108.2833, popular: false, best: '11–4', tagline: 'Đồi cát bay & thiên đường lướt ván diều' },
  { name: 'Vũng Tàu', en: 'Vung Tau', zh: '头顿', ja: 'ブンタウ', region: 'SOUTH', lat: 10.346, lng: 107.0843, popular: false, best: '11–4', tagline: 'Biển gần Sài Gòn cho kỳ nghỉ cuối tuần' },
  { name: 'Cần Thơ', en: 'Can Tho', zh: '芹苴', ja: 'カントー', region: 'SOUTH', lat: 10.0452, lng: 105.7469, popular: false, best: '12–4', tagline: 'Chợ nổi Cái Răng & miền tây sông nước' },
  { name: 'Cát Bà', en: 'Cat Ba', zh: '吉婆岛', ja: 'カットバ島', region: 'NORTH', lat: 20.7277, lng: 107.0482, popular: false, best: '4–10', tagline: 'Vịnh Lan Hạ yên bình' },
  { name: 'Hà Giang', en: 'Ha Giang', zh: '河江', ja: 'ハザン', region: 'NORTH', lat: 22.8233, lng: 104.9836, popular: false, best: '9–11', tagline: 'Cung đường đèo Mã Pí Lèng hùng vĩ' },
  { name: 'Mộc Châu', en: 'Moc Chau', zh: '木州', ja: 'モクチャウ', region: 'NORTH', lat: 20.848, lng: 104.6421, popular: false, best: '1–3', tagline: 'Đồi chè xanh mướt & mùa hoa mận trắng' },
  { name: 'Tam Đảo', en: 'Tam Dao', zh: '三岛', ja: 'タムダオ', region: 'NORTH', lat: 21.4563, lng: 105.647, popular: false, best: '4–10', tagline: 'Thị trấn mờ sương gần Hà Nội' },
  { name: 'Mai Châu', en: 'Mai Chau', zh: '枚州', ja: 'マイチャウ', region: 'NORTH', lat: 20.6621, lng: 105.0837, popular: false, best: '3–5', tagline: 'Thung lũng bản Lác bình yên' },
  { name: 'Phú Yên', en: 'Phu Yen', zh: '富安', ja: 'フーイエン', region: 'CENTRAL', lat: 13.0882, lng: 109.0929, popular: false, best: '1–8', tagline: 'Hoa vàng cỏ xanh & Gành Đá Đĩa' },
  { name: 'Lý Sơn', en: 'Ly Son', zh: '李山岛', ja: 'リーソン島', region: 'CENTRAL', lat: 15.3833, lng: 109.1167, popular: false, best: '4–8', tagline: 'Đảo tỏi núi lửa trong vắt' },
  { name: 'Măng Đen', en: 'Mang Den', zh: '茫登', ja: 'マンデン', region: 'HIGHLANDS', lat: 14.6003, lng: 108.2886, popular: false, best: '10–4', tagline: 'Rừng thông nguyên sinh yên tĩnh' },
  { name: 'Buôn Ma Thuột', en: 'Buon Ma Thuot', zh: '邦美蜀', ja: 'バンメトート', region: 'HIGHLANDS', lat: 12.6667, lng: 108.05, popular: false, best: '11–4', tagline: 'Thủ phủ cà phê Tây Nguyên' },
  { name: 'Côn Đảo', en: 'Con Dao', zh: '昆岛', ja: 'コンダオ', region: 'SOUTH', lat: 8.6869, lng: 106.6095, popular: false, best: '3–9', tagline: 'Thiên đường biển hoang sơ & tâm linh' },
  { name: 'Hồ Tràm', en: 'Ho Tram', zh: '胡占', ja: 'ホーチャム', region: 'SOUTH', lat: 10.4648, lng: 107.4465, popular: false, best: '11–5', tagline: 'Resort ven rừng tràm thư giãn' },
  { name: 'Tây Ninh', en: 'Tay Ninh', zh: '西宁', ja: 'タイニン', region: 'SOUTH', lat: 11.3106, lng: 106.0989, popular: false, best: '12–4', tagline: 'Núi Bà Đen & mây trời miền Đông' },
  { name: 'Bảo Lộc', en: 'Bao Loc', zh: '保禄', ja: 'バオロク', region: 'HIGHLANDS', lat: 11.5479, lng: 107.8077, popular: false, best: '12–4', tagline: 'Săn mây đại ngàn & trà ô long' },
  { name: 'Phong Nha', en: 'Phong Nha', zh: '峰牙', ja: 'フォンニャ', region: 'CENTRAL', lat: 17.5919, lng: 106.2836, popular: false, best: '2–8', tagline: 'Vương quốc hang động kỳ vĩ' },
  { name: 'Cù Lao Chàm', en: 'Cham Islands', zh: '占婆岛', ja: 'チャム島', region: 'CENTRAL', lat: 15.9558, lng: 108.5091, popular: false, best: '3–8', tagline: 'Khu dự trữ sinh quyển & lặn biển' },
];

const FIRST_NAMES = ['Minh', 'An', 'Huy', 'Linh', 'Trang', 'Khoa', 'Vy', 'Nam', 'Hà', 'Tuấn', 'Ngọc', 'Dũng', 'Thảo', 'Phúc', 'Quỳnh', 'Long', 'Mai', 'Khánh', 'Tâm', 'Sơn'];
const LAST_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô'];

export const DEFAULT_COMMISSION_RULES: CommissionRule[] = [
  { id: 'cr-stay', category: 'STAY', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 12, label: 'Lưu trú (Marketplace)', active: true },
  { id: 'cr-tour', category: 'TOUR', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 15, label: 'Tour & Khám phá', active: true },
  { id: 'cr-moto', category: 'MOTORBIKE', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 10, label: 'Thuê xe máy', active: true },
  { id: 'cr-car', category: 'CAR', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 10, label: 'Thuê ô tô', active: true },
  { id: 'cr-transfer', category: 'TRANSFER', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 10, label: 'Đưa đón sân bay', active: true },
  { id: 'cr-ticket', category: 'TICKET', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 8, label: 'Vé tham quan', active: true },
  { id: 'cr-exp', category: 'EXPERIENCE', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 12, label: 'Trải nghiệm bản địa', active: true },
  { id: 'cr-food', category: 'RESTAURANT', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 5, label: 'Nhà hàng & Ẩm thực', active: true },
  { id: 'cr-coffee', category: 'COFFEE', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 5, label: 'Quán cà phê', active: true },
  { id: 'cr-spa', category: 'SPA', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 15, label: 'Spa & Wellness', active: true },
  { id: 'cr-shop', category: 'SHOPPING', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 8, label: 'Mua sắm đặc sản', active: true },
  { id: 'cr-pkg', category: 'PACKAGE', bookingSource: 'NTRIP_PRO_MARKETPLACE', ratePercent: 12, label: 'Combo / Gói du lịch', active: true },
  { id: 'cr-direct', category: 'DEFAULT', bookingSource: 'PARTNER_DIRECT_WEBSITE', ratePercent: 0, label: 'Website trực tiếp của đối tác (0%)', active: true },
  { id: 'cr-guest', category: 'DEFAULT', bookingSource: 'GUEST_PORTAL', ratePercent: 0, label: 'Guest Portal tại cơ sở (0%)', active: true },
];

export function generateMarketplaceSeed(pmsDb: DemoDatabase): MarketplaceDatabase {
  const rng = createRng(20261101);
  const today = todayIso();

  // 1. Destinations (30)
  const destinations: Destination[] = DEST_SEEDS.map((d, i) => ({
    id: `dest-${i + 1}`,
    slug: slugify(d.name),
    name: d.name,
    localizedName: { vi: d.name, en: d.en, zh: d.zh, ja: d.ja },
    region: d.region,
    tagline: d.tagline,
    description: `${d.name} mang đến trải nghiệm du lịch đặc trưng vùng ${d.region === 'NORTH' ? 'Bắc Bộ' : d.region === 'CENTRAL' ? 'Miền Trung' : d.region === 'HIGHLANDS' ? 'Tây Nguyên' : 'Nam Bộ'}. Thời điểm lý tưởng: tháng ${d.best}.`,
    coverImage: i % 3 === 0 ? HERO_ASSETS.marketplaceHero : i % 3 === 1 ? HERO_ASSETS.tourHoiAn : HERO_ASSETS.oceanResort,
    latitude: d.lat,
    longitude: d.lng,
    popular: d.popular,
    bestMonths: `Tháng ${d.best}`,
    listingCount: 0,
  }));

  const findDest = (city: string): Destination => {
    const norm = slugify(city);
    return destinations.find((d) => norm.includes(d.slug) || d.slug.includes(norm)) ?? destinations[0];
  };

  // 2. Partners
  const partners: MarketplacePartner[] = [];

  // 2a. Link all 10 existing PMS properties first
  pmsDb.properties.forEach((prop, idx) => {
    const dest = findDest(prop.city || prop.destination);
    partners.push({
      id: `ptr-pms-${idx + 1}`,
      slug: slugify(prop.name),
      name: prop.name,
      businessType: prop.propertyType === 'PT02' ? 'P02_RESORT' : prop.propertyType === 'PT03' ? 'P03_VILLA' : prop.propertyType === 'PT04' ? 'P04_HOMESTAY' : 'P01_HOTEL',
      categories: ['STAY'],
      propertyId: prop.id,
      ownerName: prop.contactPerson,
      email: prop.email,
      phone: prop.phone,
      destinationId: dest.id,
      city: prop.city,
      address: prop.address,
      latitude: dest.latitude + (rng() - 0.5) * 0.04,
      longitude: dest.longitude + (rng() - 0.5) * 0.04,
      approvalStatus: 'APPROVED',
      active: prop.operatingStatus === 'ACTIVE',
      verified: true,
      acceptsMarketplaceOrders: prop.ntripListingStatus === 'PUBLISHED',
      autoConfirmEligible: idx < 7,
      rating: Number((4.5 + rng() * 0.45).toFixed(1)),
      reviewCount: Math.floor(45 + rng() * 210),
      responseTimeMinutes: Math.floor(3 + rng() * 12),
      fulfillmentRate: Number((0.92 + rng() * 0.07).toFixed(2)),
      cancellationRate: Number((rng() * 0.05).toFixed(2)),
      recentAssignmentsCount: Math.floor(rng() * 14),
      maxConcurrentCapacity: 40,
      activeAssignmentsCount: Math.floor(rng() * 12),
      description: prop.description,
      coverImage: prop.imageUrl || IMAGE_POOL.stay[idx % IMAGE_POOL.stay.length],
      createdAt: addDaysIso(today, -180 + idx * 5),
    });
  });

  const makePartners = (
    prefix: string,
    count: number,
    businessType: PartnerBusinessType,
    categories: MarketplaceCategory[],
    names: string[],
    coverPool: string[],
  ) => {
    for (let i = 0; i < count; i++) {
      const dest = destinations[(i * 2 + prefix.length) % Math.min(18, destinations.length)];
      const rawName = names[i] ?? `${names[i % names.length]} ${dest.name} ${i + 1}`;
      const isNew = i === count - 1; // Keep a genuinely new partner with null rating
      const isPending = i === count - 2 && (prefix === 'stay' || prefix === 'tour');
      partners.push({
        id: `ptr-${prefix}-${i + 1}`,
        slug: slugify(`${rawName}-${i + 1}`),
        name: rawName,
        businessType,
        categories,
        ownerName: `${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]} ${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]}`,
        email: `partner.${prefix}${i + 1}@demo.ntrippro.vn`,
        phone: `09${Math.floor(10000000 + rng() * 89999999)}`,
        destinationId: dest.id,
        city: dest.name,
        address: `${Math.floor(10 + rng() * 240)} Đường Trung Tâm, ${dest.name}`,
        latitude: dest.latitude + (rng() - 0.5) * 0.05,
        longitude: dest.longitude + (rng() - 0.5) * 0.05,
        approvalStatus: isPending ? 'PENDING_REVIEW' : 'APPROVED',
        active: true,
        verified: !isNew && !isPending,
        acceptsMarketplaceOrders: !isPending,
        autoConfirmEligible: !isPending && i % 3 !== 2,
        rating: isNew ? null : Number((4.1 + rng() * 0.85).toFixed(1)),
        reviewCount: isNew ? 0 : Math.floor(8 + rng() * 180),
        responseTimeMinutes: Math.floor(2 + rng() * 24),
        fulfillmentRate: Number((0.84 + rng() * 0.15).toFixed(2)),
        cancellationRate: Number((rng() * 0.08).toFixed(2)),
        recentAssignmentsCount: Math.floor(rng() * 22),
        maxConcurrentCapacity: 25 + Math.floor(rng() * 35),
        activeAssignmentsCount: Math.floor(rng() * 10),
        description: `Đối tác ${rawName} cung cấp dịch vụ chất lượng cao tại ${dest.name}. Dữ liệu mô phỏng trong chế độ Demo.`,
        coverImage: coverPool[i % coverPool.length],
        createdAt: addDaysIso(today, -Math.floor(10 + rng() * 320)),
      });
    }
  };

  // Remaining 40 accommodation partners (total 50 accommodation partners)
  makePartners(
    'stay',
    40,
    'P04_HOMESTAY',
    ['STAY'],
    [
      'Solstice Boutique Hotel', 'Mây Trắng Retreat', 'Bình Minh Sea Villa', 'Lá Thông Homestay',
      'An Nhiên Riverside', 'Gió Biển Resort', 'Sương Sớm Chalet', 'Cỏ Mây Eco Stay',
      'Hải Âu Beachfront', 'Phố Cũ Heritage House', 'Kỳ Co Bay Suites', 'Làng Hoa Lodge',
      'Bến Xưa Boutique', 'Sóng Nhỏ Apartment', 'Vườn Nhiệt Đới Villa', 'Mộc Homestay',
      'Horizon Urban Loft', 'Camellia Garden Stay', 'Ngọc Trai Resort', 'Đồi Thông Hideaway',
    ],
    IMAGE_POOL.stay,
  );
  // 15 tour operators
  makePartners(
    'tour',
    15,
    'P07_TOUR_OPERATOR',
    ['TOUR', 'PACKAGE'],
    [
      'Việt Discovery Tours', 'Sông Xanh Expeditions', 'Ánh Dương Travel', 'Đảo Ngọc Cruises',
      'Chân Trời Mới Tour', 'Di Sản Miền Trung', 'Cao Nguyên Adventure', 'Phố Cổ Walking Tour',
    ],
    IMAGE_POOL.tour,
  );
  // 10 motorbike suppliers
  makePartners(
    'moto',
    10,
    'P08_MOTORBIKE_RENTAL',
    ['MOTORBIKE'],
    ['RideEasy Motorbike', 'Phượt Xanh Scooter', 'Minh Phát Rental', 'Gió Cao Nguyên Bikes', 'Biển Xanh Motor'],
    IMAGE_POOL.ride,
  );
  // 10 car suppliers
  makePartners(
    'car',
    10,
    'P09_CAR_RENTAL',
    ['CAR'],
    ['AutoGo Việt Nam', 'Sài Gòn Self-Drive', 'Phú Quốc Car Hub', 'Đà Nẵng Drive', 'Hoàng Gia Auto'],
    [HERO_ASSETS.centralHotel, HERO_ASSETS.loginHero],
  );
  // 10 transport providers
  makePartners(
    'trans',
    10,
    'P10_TRANSPORT_DRIVER',
    ['TRANSFER'],
    ['Airport Express Shuttle', 'Limousine Miền Nam', 'Đưa Đón Chuẩn Giờ', 'SkyLink Transfer', 'Việt Drive'],
    [HERO_ASSETS.centralHotel, HERO_ASSETS.oceanResort],
  );
  // 10 attraction providers
  makePartners(
    'tkt',
    10,
    'P11_ATTRACTION',
    ['TICKET'],
    ['Cáp Treo Kỳ Quan', 'Bảo Tàng Ánh Sáng', 'Công Viên San Hô', 'Làng Nghề Di Sản', 'Show Ký Ức'],
    IMAGE_POOL.tour,
  );
  // 15 restaurant & coffee partners (incl. ROAR Coffee)
  makePartners(
    'food',
    15,
    'P12_RESTAURANT',
    ['RESTAURANT', 'COFFEE'],
    [
      'ROAR Coffee', 'Bếp Quê Mộc', 'Hải Sản Làng Chài', 'Phố Đêm Bistro', 'Tiệm Trà An Yên',
      'Sài Gòn Brew Lab', 'Cơm Nhà Xưa', 'Nướng Thông Reo',
    ],
    [HERO_ASSETS.tourHoiAn, HERO_ASSETS.centralHotel, HERO_ASSETS.loginHero],
  );
  // 10 experience providers
  makePartners(
    'exp',
    10,
    'P14_EXPERIENCE',
    ['EXPERIENCE'],
    ['Xưởng Gốm Thủ Công', 'Lớp Nấu Ăn Bản Địa', 'Workshop Cà Phê Phin', 'Chụp Ảnh Phố Cổ', 'Lồng Đèn Studio'],
    IMAGE_POOL.tour,
  );
  // 5 wellness/spa providers
  makePartners(
    'spa',
    5,
    'P15_SPA_WELLNESS',
    ['SPA'],
    ['Sen Spa & Wellness', 'Thảo Mộc Sanctuary', 'Mộc An Retreat Spa', 'Ocean Breeze Spa', 'Hơi Thở Đá Nóng'],
    [HERO_ASSETS.oceanResort, HERO_ASSETS.loginHero],
  );

  // 3. Products & Listings
  const listings: MarketplaceListing[] = [];
  const tours: TourProduct[] = [];
  const vehicles: VehicleUnit[] = [];
  const transfers: TransferProduct[] = [];
  const tickets: AttractionTicket[] = [];
  const experiences: ExperienceProduct[] = [];
  const packages: TravelPackage[] = [];

  const stayPartners = partners.filter((p) => p.categories.includes('STAY'));
  // 100 accommodation listings
  for (let i = 0; i < 100; i++) {
    const partner = stayPartners[i % stayPartners.length];
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const pmsProp = partner.propertyId ? pmsDb.properties.find((p) => p.id === partner.propertyId) : undefined;
    const roomTypes = pmsProp ? pmsDb.roomTypes.filter((rt) => rt.propertyId === pmsProp.id) : [];
    const minPrice = roomTypes.length ? Math.min(...roomTypes.map((r) => r.basePriceVnd)) : Math.round((550000 + rng() * 3200000) / 50000) * 50000;
    const isDeal = i % 7 === 0;
    const img = pmsProp?.imageUrl || IMAGE_POOL.stay[i % IMAGE_POOL.stay.length];
    const title = i < 10 ? partner.name : `${partner.name} – ${['Phòng Deluxe', 'Suite Hướng Biển', 'Villa Riêng Tư', 'Studio Hiện Đại', 'Phòng Gia Đình'][i % 5]}`;
    listings.push({
      id: `lst-stay-${i + 1}`,
      slug: slugify(`${title}-${i + 1}`),
      partnerId: partner.id,
      destinationId: dest.id,
      city: dest.name,
      category: 'STAY',
      title,
      localizedTitle: { vi: title, en: title, zh: title, ja: title },
      subtitle: `${dest.name} · ${partner.businessType.replace(/^P\d+_/, '').replace(/_/g, ' ')}`,
      description: `Nghỉ dưỡng thoải mái tại ${title} ở ${dest.name}. Gần trung tâm, dễ di chuyển và hỗ trợ nhận phòng nhanh.`,
      imageUrl: img,
      gallery: [img, ...IMAGE_POOL.stay.filter((x) => x !== img).slice(0, 2)],
      priceVnd: minPrice,
      originalPriceVnd: isDeal ? Math.round(minPrice * 1.25) : undefined,
      priceUnit: 'NIGHT',
      maxGuests: 2 + (i % 4),
      amenities: ['Wi-Fi miễn phí', 'Điều hòa', 'Hỗ trợ 24/7', i % 2 === 0 ? 'Bữa sáng' : 'Bãi đỗ xe', i % 3 === 0 ? 'Hồ bơi' : 'Ban công'],
      highlights: ['Xác nhận nhanh', 'Miễn phí hủy trước 48 giờ', partner.propertyId ? 'Đồng bộ trực tiếp PMS' : 'Đối tác đã xác minh'],
      tags: isDeal ? ['DEAL', 'WEEKEND'] : i % 5 === 0 ? ['WEEKEND'] : [],
      isDeal,
      isFeatured: i < 12,
      isSponsored: i === 4 || i === 11,
      instantConfirm: partner.autoConfirmEligible,
      distributionMode: 'DIRECT_BOOKING',
      status: partner.approvalStatus === 'APPROVED' && partner.acceptsMarketplaceOrders ? 'PUBLISHED' : 'PENDING_REVIEW',
      rating: partner.rating,
      reviewCount: partner.reviewCount,
      propertyId: partner.propertyId,
      latitude: partner.latitude,
      longitude: partner.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 48 giờ so với ngày nhận phòng.',
      createdAt: partner.createdAt,
    });
  }

  // 60 tour products
  const tourPartners = partners.filter((p) => p.categories.includes('TOUR'));
  const tourTemplates = [
    'Khám phá 4 đảo & lặn ngắm san hô',
    'Food tour đêm bản địa bằng xe máy',
    'Bình minh đồi thông & săn mây',
    'Tham quan di sản phố cổ & thả hoa đăng',
    'Du thuyền hoàng hôn vịnh xanh',
    'Trekking rừng nguyên sinh & thác nước',
  ];
  for (let i = 0; i < 60; i++) {
    const partner = tourPartners[i % tourPartners.length];
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const price = Math.round((450000 + rng() * 1950000) / 10000) * 10000;
    const tourId = `tour-${i + 1}`;
    const departures: TourDeparture[] = [0, 1, 3, 5, 7].map((offset, dIdx) => ({
      id: `dep-${i + 1}-${dIdx + 1}`,
      tourId,
      departureDate: addDaysIso(today, offset + 1),
      startTime: dIdx % 2 === 0 ? '07:30' : '13:30',
      capacity: 18 + (i % 12),
      bookedSeats: Math.floor(rng() * 12),
      priceAdultVnd: price,
      priceChildVnd: Math.round(price * 0.65),
      status: 'OPEN',
    }));
    const title = `${tourTemplates[i % tourTemplates.length]} tại ${dest.name}`;
    tours.push({
      id: tourId,
      partnerId: partner.id,
      destinationId: dest.id,
      code: `TR-${String(i + 1).padStart(3, '0')}`,
      title,
      durationLabel: i % 3 === 0 ? '1 ngày' : i % 3 === 1 ? 'Nửa ngày (4 giờ)' : '2 ngày 1 đêm',
      tourType: i % 3 === 0 ? 'FULL_DAY' : i % 3 === 1 ? 'HALF_DAY' : 'MULTI_DAY',
      pickupArea: `Trung tâm ${dest.name}`,
      includes: ['Hướng dẫn viên địa phương', 'Xe đưa đón', 'Nước suối', 'Bảo hiểm du lịch'],
      excludes: ['Chi tiêu cá nhân', 'Tiền tip'],
      itinerary: [
        { time: '07:30', title: 'Đón khách', detail: `Đón khách tại điểm hẹn ở ${dest.name}.` },
        { time: '09:00', title: 'Điểm tham quan chính', detail: 'Khám phá cảnh quan, chụp ảnh và trải nghiệm bản địa.' },
        { time: '12:00', title: 'Ăn trưa đặc sản', detail: 'Thưởng thức món ngon vùng miền.' },
        { time: '15:30', title: 'Trở về điểm đón', detail: 'Kết thúc hành trình.' },
      ],
      departures,
      priceAdultVnd: price,
      priceChildVnd: Math.round(price * 0.65),
      active: true,
    });
    listings.push({
      id: `lst-tour-${i + 1}`,
      slug: slugify(`${title}-${i + 1}`),
      partnerId: partner.id,
      destinationId: dest.id,
      city: dest.name,
      category: 'TOUR',
      title,
      localizedTitle: { vi: title, en: title, zh: title, ja: title },
      subtitle: `${dest.name} · ${tours[i].durationLabel}`,
      description: `Hành trình ${title} được thiết kế bởi ${partner.name}, phù hợp cho gia đình, cặp đôi và nhóm bạn.`,
      imageUrl: IMAGE_POOL.tour[i % IMAGE_POOL.tour.length],
      gallery: IMAGE_POOL.tour,
      priceVnd: price,
      originalPriceVnd: i % 5 === 0 ? Math.round(price * 1.18) : undefined,
      priceUnit: 'PERSON',
      maxGuests: 24,
      amenities: ['Hướng dẫn viên', 'Đưa đón tận nơi', 'Bảo hiểm'],
      highlights: ['Khởi hành hằng ngày', 'Vé điện tử tức thì'],
      tags: i % 5 === 0 ? ['DEAL'] : ['LOCAL'],
      isDeal: i % 5 === 0,
      isFeatured: i < 8,
      instantConfirm: true,
      distributionMode: i % 4 === 0 ? 'SMART_MATCHING' : 'DIRECT_BOOKING',
      status: partner.approvalStatus === 'APPROVED' ? 'PUBLISHED' : 'PENDING_REVIEW',
      rating: partner.rating,
      reviewCount: partner.reviewCount,
      tourId,
      latitude: partner.latitude,
      longitude: partner.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 24 giờ khởi hành.',
      createdAt: partner.createdAt,
    });
  }

  // 100 motorbikes
  const motoPartners = partners.filter((p) => p.categories.includes('MOTORBIKE'));
  const motoModels = [
    { brand: 'Honda', model: 'Air Blade 125', daily: 150000, trans: 'AUTOMATIC' as const },
    { brand: 'Honda', model: 'Vision 110', daily: 120000, trans: 'AUTOMATIC' as const },
    { brand: 'Yamaha', model: 'NVX 155', daily: 190000, trans: 'AUTOMATIC' as const },
    { brand: 'Honda', model: 'Wave Alpha', daily: 100000, trans: 'SEMI_AUTO' as const },
    { brand: 'VinFast', model: 'Evo200 (Điện)', daily: 130000, trans: 'AUTOMATIC' as const },
  ];
  for (let i = 0; i < 100; i++) {
    const partner = motoPartners[i % motoPartners.length];
    const m = motoModels[i % motoModels.length];
    vehicles.push({
      id: `veh-moto-${i + 1}`,
      partnerId: partner.id,
      destinationId: partner.destinationId,
      category: 'MOTORBIKE',
      plateNumber: `${49 + (i % 40)}A-${100 + i}.${String(10 + (i % 89))}`,
      brand: m.brand,
      model: m.model,
      year: 2022 + (i % 4),
      transmission: m.trans,
      seats: 2,
      fuelType: m.brand === 'VinFast' ? 'ELECTRIC' : 'PETROL',
      color: ['Trắng', 'Đen nhám', 'Xanh rêu', 'Đỏ đô'][i % 4],
      hourlyRateVnd: Math.round(m.daily / 6),
      dailyRateVnd: m.daily,
      depositVnd: 500000,
      deliveryFeeVnd: 30000,
      multiDayDiscountPercent: 10,
      withDriverAvailable: false,
      helmetsIncluded: 2,
      status: i % 15 === 0 ? 'MAINTENANCE' : 'AVAILABLE',
      active: true,
    });
  }
  motoPartners.forEach((partner, idx) => {
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const m = motoModels[idx % motoModels.length];
    listings.push({
      id: `lst-moto-${idx + 1}`,
      slug: slugify(`thue-xe-may-${dest.name}-${idx + 1}`),
      partnerId: partner.id,
      destinationId: dest.id,
      city: dest.name,
      category: 'MOTORBIKE',
      title: `Thuê xe máy ${m.brand} ${m.model} giao tận nơi`,
      localizedTitle: { vi: `Thuê xe máy ${m.brand} ${m.model}`, en: `${m.brand} ${m.model} Motorbike Rental`, zh: `${m.brand} ${m.model} 摩托车租赁`, ja: `${m.brand} ${m.model} バイクレンタル` },
      subtitle: `${partner.name} · ${dest.name}`,
      description: `Xe đời mới bảo dưỡng định kỳ, kèm 2 mũ bảo hiểm chuẩn và áo mưa. Giao xe tận khách sạn/sân bay.`,
      imageUrl: HERO_ASSETS.rideDaLat,
      gallery: [HERO_ASSETS.rideDaLat, HERO_ASSETS.loginHero],
      priceVnd: m.daily,
      priceUnit: 'DAY',
      depositVnd: 500000,
      deliveryFeeVnd: 30000,
      multiDayDiscountPercent: 10,
      maxGuests: 2,
      amenities: ['2 mũ bảo hiểm', 'Áo mưa', 'Giao tận nơi', 'Hỗ trợ kỹ thuật'],
      highlights: ['Cọc hoàn lại 500.000₫ (tách riêng hoa hồng)', 'Giảm 10% từ 3 ngày'],
      tags: ['SMART_MATCH'],
      isFeatured: idx < 6,
      instantConfirm: true,
      distributionMode: 'SMART_MATCHING',
      status: 'PUBLISHED',
      rating: partner.rating,
      reviewCount: partner.reviewCount,
      vehicleIds: vehicles.filter((v) => v.partnerId === partner.id && v.category === 'MOTORBIKE').map((v) => v.id),
      latitude: partner.latitude,
      longitude: partner.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 6 giờ nhận xe.',
      createdAt: partner.createdAt,
    });
  });

  // 50 cars
  const carPartners = partners.filter((p) => p.categories.includes('CAR'));
  const carModels = [
    { brand: 'Toyota', model: 'Vios 1.5', seats: 4, daily: 750000 },
    { brand: 'Hyundai', model: 'Accent', seats: 4, daily: 700000 },
    { brand: 'Mitsubishi', model: 'Xpander', seats: 7, daily: 1050000 },
    { brand: 'Kia', model: 'Carnival', seats: 7, daily: 2100000 },
    { brand: 'VinFast', model: 'VF 6 (Điện)', seats: 5, daily: 950000 },
  ];
  for (let i = 0; i < 50; i++) {
    const partner = carPartners[i % carPartners.length];
    const c = carModels[i % carModels.length];
    vehicles.push({
      id: `veh-car-${i + 1}`,
      partnerId: partner.id,
      destinationId: partner.destinationId,
      category: 'CAR',
      plateNumber: `${51 + (i % 25)}K-${200 + i}.${String(20 + (i % 70))}`,
      brand: c.brand,
      model: c.model,
      year: 2023 + (i % 3),
      transmission: 'AUTOMATIC',
      seats: c.seats,
      fuelType: c.brand === 'VinFast' ? 'ELECTRIC' : 'PETROL',
      color: ['Bạc', 'Trắng ngọc trai', 'Đen', 'Xám'][i % 4],
      hourlyRateVnd: Math.round(c.daily / 5),
      dailyRateVnd: c.daily,
      depositVnd: 3000000,
      deliveryFeeVnd: 100000,
      multiDayDiscountPercent: 12,
      withDriverAvailable: true,
      status: i % 14 === 0 ? 'MAINTENANCE' : 'AVAILABLE',
      active: true,
    });
  }
  carPartners.forEach((partner, idx) => {
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const c = carModels[idx % carModels.length];
    listings.push({
      id: `lst-car-${idx + 1}`,
      slug: slugify(`thue-o-to-${c.model}-${dest.name}-${idx + 1}`),
      partnerId: partner.id,
      destinationId: dest.id,
      city: dest.name,
      category: 'CAR',
      title: `Thuê ô tô ${c.brand} ${c.model} (${c.seats} chỗ)`,
      localizedTitle: { vi: `Thuê ô tô ${c.brand} ${c.model}`, en: `${c.brand} ${c.model} Car Rental`, zh: `${c.brand} ${c.model} 汽车租赁`, ja: `${c.brand} ${c.model} レンタカー` },
      subtitle: `${partner.name} · Tự lái hoặc có tài xế`,
      description: `Xe ${c.seats} chỗ rộng rãi, bảo hiểm vật chất đầy đủ, hỗ trợ giao xe tận nơi tại ${dest.name}.`,
      imageUrl: HERO_ASSETS.centralHotel,
      gallery: [HERO_ASSETS.centralHotel, HERO_ASSETS.loginHero],
      priceVnd: c.daily,
      priceUnit: 'DAY',
      depositVnd: 3000000,
      deliveryFeeVnd: 100000,
      multiDayDiscountPercent: 12,
      maxGuests: c.seats,
      amenities: ['Số tự động', 'Bảo hiểm đầy đủ', 'Có tùy chọn tài xế'],
      highlights: ['Cọc hoàn lại 3.000.000₫', 'Giảm 12% từ 3 ngày'],
      tags: ['SMART_MATCH'],
      isFeatured: idx < 4,
      instantConfirm: true,
      distributionMode: 'SMART_MATCHING',
      status: 'PUBLISHED',
      rating: partner.rating,
      reviewCount: partner.reviewCount,
      vehicleIds: vehicles.filter((v) => v.partnerId === partner.id && v.category === 'CAR').map((v) => v.id),
      latitude: partner.latitude,
      longitude: partner.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 24 giờ nhận xe.',
      createdAt: partner.createdAt,
    });
  });

  // 30 transfer products
  const transPartners = partners.filter((p) => p.categories.includes('TRANSFER'));
  for (let i = 0; i < 30; i++) {
    const partner = transPartners[i % transPartners.length];
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const cls = (['SEDAN_4', 'SUV_7', 'VAN_16', 'LIMOUSINE_9'] as const)[i % 4];
    const base = cls === 'SEDAN_4' ? 280000 : cls === 'SUV_7' ? 380000 : cls === 'LIMOUSINE_9' ? 680000 : 850000;
    const tid = `trf-${i + 1}`;
    const routeLabel = `Sân bay ${dest.name} → Trung tâm ${dest.name}`;
    transfers.push({
      id: tid,
      partnerId: partner.id,
      destinationId: dest.id,
      routeLabel,
      origin: `Sân bay ${dest.name}`,
      destination: `Trung tâm ${dest.name}`,
      vehicleClass: cls,
      maxPassengers: cls === 'SEDAN_4' ? 3 : cls === 'SUV_7' ? 5 : cls === 'LIMOUSINE_9' ? 8 : 14,
      maxLuggage: cls === 'SEDAN_4' ? 3 : cls === 'SUV_7' ? 5 : 12,
      basePriceVnd: base,
      nightSurchargeVnd: 70000,
      durationMinutes: 25 + (i % 35),
      active: true,
    });
    if (i < 12) {
      listings.push({
        id: `lst-trf-${i + 1}`,
        slug: slugify(`dua-don-${dest.name}-${cls}-${i + 1}`),
        partnerId: partner.id,
        destinationId: dest.id,
        city: dest.name,
        category: 'TRANSFER',
        title: `Đưa đón ${routeLabel} (${cls.replace('_', ' ')})`,
        localizedTitle: { vi: `Đưa đón ${routeLabel}`, en: `Airport Transfer ${dest.localizedName.en}`, zh: `${dest.localizedName.zh} 接送机`, ja: `${dest.localizedName.ja} 空港送迎` },
        subtitle: `${partner.name} · Đón đúng giờ`,
        description: `Tài xế chờ bảng tên tại sảnh đến, miễn phí chờ trễ chuyến bay 60 phút.`,
        imageUrl: HERO_ASSETS.centralHotel,
        gallery: [HERO_ASSETS.centralHotel],
        priceVnd: base,
        priceUnit: 'TRIP',
        maxGuests: transfers[i].maxPassengers,
        amenities: ['Theo dõi chuyến bay', 'Nước suối miễn phí', 'Tài xế bản địa'],
        highlights: ['Phản hồi 5 phút', 'Điều phối tự động khi được đồng ý'],
        tags: ['SMART_MATCH'],
        isFeatured: i < 4,
        instantConfirm: true,
        distributionMode: 'SMART_MATCHING',
        status: 'PUBLISHED',
        rating: partner.rating,
        reviewCount: partner.reviewCount,
        transferId: tid,
        latitude: partner.latitude,
        longitude: partner.longitude,
        cancellationPolicy: 'Miễn phí hủy trước 4 giờ đón.',
        createdAt: partner.createdAt,
      });
    }
  }

  // 50 attraction tickets
  const tktPartners = partners.filter((p) => p.categories.includes('TICKET'));
  for (let i = 0; i < 50; i++) {
    const partner = tktPartners[i % tktPartners.length];
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const price = Math.round((150000 + rng() * 750000) / 10000) * 10000;
    const tid = `tkt-${i + 1}`;
    const title = `Vé ${['Cáp treo & Công viên', 'Show nghệ thuật thực cảnh', 'Bảo tàng trải nghiệm', 'Tổ hợp vui chơi biển', 'Di tích văn hóa'][i % 5]} ${dest.name}`;
    tickets.push({
      id: tid,
      partnerId: partner.id,
      destinationId: dest.id,
      title,
      venueName: `${partner.name} – ${dest.name}`,
      validDays: 1,
      priceAdultVnd: price,
      priceChildVnd: Math.round(price * 0.7),
      dailyQuota: 200,
      soldToday: Math.floor(rng() * 80),
      instantQrDemo: true,
      active: true,
    });
    if (i < 16) {
      listings.push({
        id: `lst-tkt-${i + 1}`,
        slug: slugify(`${title}-${i + 1}`),
        partnerId: partner.id,
        destinationId: dest.id,
        city: dest.name,
        category: 'TICKET',
        title,
        localizedTitle: { vi: title, en: title, zh: title, ja: title },
        subtitle: `${dest.name} · Vé QR điện tử demo`,
        description: `Nhận mã vé điện tử demo ngay sau khi đặt, vào cổng nhanh không xếp hàng.`,
        imageUrl: i % 2 === 0 ? HERO_ASSETS.marketplaceHero : HERO_ASSETS.tourHoiAn,
        gallery: [HERO_ASSETS.marketplaceHero, HERO_ASSETS.tourHoiAn],
        priceVnd: price,
        priceUnit: 'TICKET',
        maxGuests: 20,
        amenities: ['Vé QR demo', 'Xác nhận tức thì'],
        highlights: ['Không cần in vé giấy'],
        tags: i % 4 === 0 ? ['DEAL'] : [],
        isDeal: i % 4 === 0,
        isFeatured: i < 4,
        instantConfirm: true,
        distributionMode: 'DIRECT_BOOKING',
        status: 'PUBLISHED',
        rating: partner.rating,
        reviewCount: partner.reviewCount,
        ticketId: tid,
        latitude: partner.latitude,
        longitude: partner.longitude,
        cancellationPolicy: 'Vé không hoàn tiền sau khi phát hành (bản demo).',
        createdAt: partner.createdAt,
      });
    }
  }

  // 30 experiences
  const expPartners = partners.filter((p) => p.categories.includes('EXPERIENCE'));
  for (let i = 0; i < 30; i++) {
    const partner = expPartners[i % expPartners.length];
    const dest = destinations.find((d) => d.id === partner.destinationId) ?? destinations[0];
    const price = Math.round((250000 + rng() * 650000) / 10000) * 10000;
    const eid = `exp-${i + 1}`;
    const title = `${['Workshop rang xay cà phê', 'Lớp làm gốm thủ công', 'Cooking class đặc sản', 'Tour chụp ảnh bình minh', 'Làm đèn lồng truyền thống'][i % 5]} – ${dest.name}`;
    experiences.push({
      id: eid,
      partnerId: partner.id,
      destinationId: dest.id,
      title,
      category: (['CULINARY', 'WORKSHOP', 'CULINARY', 'PHOTOGRAPHY', 'CULTURE'] as const)[i % 5],
      durationMinutes: 120 + (i % 3) * 30,
      pricePerPersonVnd: price,
      maxParticipants: 12,
      active: true,
    });
    if (i < 12) {
      listings.push({
        id: `lst-exp-${i + 1}`,
        slug: slugify(`${title}-${i + 1}`),
        partnerId: partner.id,
        destinationId: dest.id,
        city: dest.name,
        category: 'EXPERIENCE',
        title,
        localizedTitle: { vi: title, en: title, zh: title, ja: title },
        subtitle: `${partner.name} · ${experiences[i].durationMinutes} phút`,
        description: `Trải nghiệm cùng nghệ nhân bản địa tại ${dest.name}, mang về sản phẩm tự tay làm.`,
        imageUrl: HERO_ASSETS.tourHoiAn,
        gallery: [HERO_ASSETS.tourHoiAn],
        priceVnd: price,
        priceUnit: 'PERSON',
        maxGuests: 12,
        amenities: ['Nguyên liệu bao gồm', 'Hướng dẫn tận tay'],
        highlights: ['Nhóm nhỏ thân mật'],
        tags: ['LOCAL'],
        isFeatured: i < 4,
        instantConfirm: true,
        distributionMode: 'DIRECT_BOOKING',
        status: 'PUBLISHED',
        rating: partner.rating,
        reviewCount: partner.reviewCount,
        experienceId: eid,
        latitude: partner.latitude,
        longitude: partner.longitude,
        cancellationPolicy: 'Miễn phí hủy trước 12 giờ.',
        createdAt: partner.createdAt,
      });
    }
  }

  // Restaurants, Coffee, Spa, Shopping listings
  const foodPartners = partners.filter((p) => p.categories.includes('RESTAURANT') || p.categories.includes('COFFEE'));
  foodPartners.forEach((p, idx) => {
    const dest = destinations.find((d) => d.id === p.destinationId) ?? destinations[0];
    const isCoffee = idx % 2 === 0 || p.name.toLowerCase().includes('coffee');
    listings.push({
      id: `lst-food-${idx + 1}`,
      slug: slugify(`${p.name}-${idx + 1}`),
      partnerId: p.id,
      destinationId: dest.id,
      city: dest.name,
      category: isCoffee ? 'COFFEE' : 'RESTAURANT',
      title: p.name,
      localizedTitle: { vi: p.name, en: p.name, zh: p.name, ja: p.name },
      subtitle: `${dest.name} · ${isCoffee ? 'Cà phê đặc sản' : 'Ẩm thực địa phương'}`,
      description: isCoffee
        ? `${p.name} – Không gian rang xay cà phê hiện đại, đặt bàn hoặc combo đồ uống nhanh chóng.`
        : `${p.name} – Set menu hải sản & đặc sản vùng miền chuẩn vị bản địa.`,
      imageUrl: isCoffee ? HERO_ASSETS.centralHotel : HERO_ASSETS.tourHoiAn,
      gallery: [HERO_ASSETS.tourHoiAn, HERO_ASSETS.centralHotel],
      priceVnd: isCoffee ? 85000 : 320000,
      priceUnit: 'PERSON',
      maxGuests: 16,
      amenities: ['Đặt chỗ trước', 'Wi-Fi', 'Không gian chill'],
      highlights: [p.name.includes('ROAR') ? 'Đối tác thương hiệu nổi bật' : 'Voucher giảm 10% đặt trước'],
      tags: ['LOCAL'],
      isFeatured: idx < 4,
      instantConfirm: true,
      distributionMode: 'DIRECT_BOOKING',
      status: 'PUBLISHED',
      rating: p.rating,
      reviewCount: p.reviewCount,
      latitude: p.latitude,
      longitude: p.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 2 giờ.',
      createdAt: p.createdAt,
    });
  });

  const spaPartners = partners.filter((p) => p.categories.includes('SPA'));
  spaPartners.forEach((p, idx) => {
    const dest = destinations.find((d) => d.id === p.destinationId) ?? destinations[0];
    listings.push({
      id: `lst-spa-${idx + 1}`,
      slug: slugify(`${p.name}-${idx + 1}`),
      partnerId: p.id,
      destinationId: dest.id,
      city: dest.name,
      category: 'SPA',
      title: `${p.name} – Liệu trình thảo mộc 90 phút`,
      localizedTitle: { vi: `${p.name} – Spa 90 phút`, en: `${p.name} – 90m Herbal Spa`, zh: `${p.name} – 90分钟草本水疗`, ja: `${p.name} – ハーブスパ90分` },
      subtitle: `${dest.name} · Thư giãn chuyên sâu`,
      description: `Massage đá nóng & tinh dầu tự nhiên trong không gian yên tĩnh.`,
      imageUrl: HERO_ASSETS.oceanResort,
      gallery: [HERO_ASSETS.oceanResort],
      priceVnd: 590000 + idx * 80000,
      priceUnit: 'SESSION',
      maxGuests: 4,
      amenities: ['Trà thảo mộc', 'Phòng riêng tư', 'Xông hơi'],
      highlights: ['Giảm 15% khung giờ trưa'],
      tags: ['DEAL'],
      isDeal: true,
      isFeatured: idx < 2,
      instantConfirm: true,
      distributionMode: 'DIRECT_BOOKING',
      status: 'PUBLISHED',
      rating: p.rating,
      reviewCount: p.reviewCount,
      latitude: p.latitude,
      longitude: p.longitude,
      cancellationPolicy: 'Miễn phí hủy trước 4 giờ.',
      createdAt: p.createdAt,
    });
  });

  // 25 travel packages
  for (let i = 0; i < 25; i++) {
    const dest = destinations[i % 12];
    const stayListing = listings.find((l) => l.category === 'STAY' && l.destinationId === dest.id) ?? listings[0];
    const tourListing = listings.find((l) => l.category === 'TOUR' && l.destinationId === dest.id) ?? listings.find((l) => l.category === 'TOUR');
    const partner = partners.find((p) => p.id === stayListing.partnerId) ?? partners[0];
    const standaloneTotal = stayListing.priceVnd * 2 + (tourListing?.priceVnd ?? 800000) + 320000;
    const bundlePrice = Math.round((standaloneTotal * 0.85) / 50000) * 50000;
    const pkgId = `pkg-${i + 1}`;
    const title = `Combo ${dest.name} 3N2Đ – Lưu trú + Tour + Đưa đón`;
    packages.push({
      id: pkgId,
      partnerId: partner.id,
      destinationId: dest.id,
      title,
      durationLabel: '3 ngày 2 đêm',
      bundlePriceVnd: bundlePrice,
      standaloneTotalVnd: standaloneTotal,
      savingsVnd: standaloneTotal - bundlePrice,
      components: [
        { id: `pc-${i}-1`, category: 'STAY', listingId: stayListing.id, label: `2 đêm tại ${stayListing.title}`, mandatory: true, allocatedPriceVnd: stayListing.priceVnd * 2, quantity: 2 },
        { id: `pc-${i}-2`, category: 'TOUR', listingId: tourListing?.id, label: tourListing?.title ?? 'Tour khám phá địa phương', mandatory: true, allocatedPriceVnd: tourListing?.priceVnd ?? 800000, quantity: 1 },
        { id: `pc-${i}-3`, category: 'TRANSFER', label: `Đưa đón sân bay ${dest.name}`, mandatory: false, allocatedPriceVnd: 320000, quantity: 1 },
      ],
      active: true,
    });
    if (i < 12) {
      listings.push({
        id: `lst-pkg-${i + 1}`,
        slug: slugify(`combo-${dest.name}-${i + 1}`),
        partnerId: partner.id,
        destinationId: dest.id,
        city: dest.name,
        category: 'PACKAGE',
        title,
        localizedTitle: { vi: title, en: `${dest.localizedName.en} 3D2N Package`, zh: `${dest.localizedName.zh} 3天2晚套餐`, ja: `${dest.localizedName.ja} 2泊3日パッケージ` },
        subtitle: `Tiết kiệm ${(standaloneTotal - bundlePrice).toLocaleString('vi-VN')}₫ so với đặt lẻ`,
        description: `Gói du lịch trọn gói gồm lưu trú 2 đêm, tour đặc sắc và tùy chọn đưa đón sân bay.`,
        imageUrl: i % 2 === 0 ? HERO_ASSETS.oceanResort : HERO_ASSETS.marketplaceHero,
        gallery: [HERO_ASSETS.oceanResort, HERO_ASSETS.tourHoiAn],
        priceVnd: bundlePrice,
        originalPriceVnd: standaloneTotal,
        priceUnit: 'PACKAGE',
        maxGuests: 6,
        amenities: ['2 đêm lưu trú', '1 tour khám phá', 'Tùy chọn đưa đón'],
        highlights: ['Tiết kiệm 15%', 'Kiểm tra thành phần bắt buộc'],
        tags: ['DEAL', 'PACKAGE'],
        isDeal: true,
        isFeatured: i < 6,
        instantConfirm: true,
        distributionMode: 'DIRECT_BOOKING',
        status: 'PUBLISHED',
        rating: partner.rating,
        reviewCount: partner.reviewCount,
        packageId: pkgId,
        latitude: dest.latitude,
        longitude: dest.longitude,
        cancellationPolicy: 'Hỗ trợ đổi ngày 1 lần miễn phí trước 5 ngày.',
        createdAt: partner.createdAt,
      });
    }
  }

  // Update destination listing counts
  destinations.forEach((d) => {
    d.listingCount = listings.filter((l) => l.destinationId === d.id && l.status === 'PUBLISHED').length;
  });

  // 4. Customers (300)
  const customers: CustomerAccount[] = Array.from({ length: 300 }, (_, i) => {
    const fullName = i === 0 ? 'Trần Minh Khôi' : `${LAST_NAMES[i % LAST_NAMES.length]} ${FIRST_NAMES[(i * 3) % FIRST_NAMES.length]} ${i + 1}`;
    return {
      id: `cust-${i + 1}`,
      fullName,
      email: i === 0 ? 'khoi.traveller@demo.ntrippro.vn' : `guest${i + 1}@demo.ntrippro.vn`,
      phone: `09${String(10000000 + i * 719).slice(0, 8)}`,
      preferredLocale: 'vi',
      preferredCurrency: 'VND',
      nationality: i % 10 === 0 ? 'South Korea' : i % 10 === 1 ? 'Japan' : 'Vietnam',
      wishlistIds: i === 0 ? ['lst-stay-1', 'lst-tour-1', 'lst-moto-1'] : [],
      loyaltyPoints: 120 + (i % 15) * 95,
      tier: i % 8 === 0 ? 'GOLD' : i % 3 === 0 ? 'SILVER' : 'EXPLORER',
      savedVouchers: ['NTRIP10', 'WELCOME150'],
      createdAt: addDaysIso(today, -Math.floor(rng() * 300)),
    };
  });

  // 5. Vouchers
  const vouchers: VoucherRule[] = [
    { id: 'vc-1', code: 'NTRIP10', title: 'Giảm 10% đơn đặt từ 1.000.000₫', discountType: 'PERCENT', value: 10, minSpendVnd: 1000000, maxDiscountVnd: 400000, expiresAt: addDaysIso(today, 90), active: true },
    { id: 'vc-2', code: 'WELCOME150', title: 'Giảm 150.000₫ khách hàng mới', discountType: 'FIXED', value: 150000, minSpendVnd: 800000, expiresAt: addDaysIso(today, 60), active: true },
    { id: 'vc-3', code: 'RIDE50', title: 'Giảm 50.000₫ thuê xe máy & ô tô', discountType: 'FIXED', value: 50000, minSpendVnd: 200000, categories: ['MOTORBIKE', 'CAR'], expiresAt: addDaysIso(today, 45), active: true },
    { id: 'vc-4', code: 'GROUP5', title: 'Giảm 5% đơn combo & đoàn lớn', discountType: 'PERCENT', value: 5, minSpendVnd: 5000000, maxDiscountVnd: 2000000, categories: ['PACKAGE', 'STAY', 'TOUR'], expiresAt: addDaysIso(today, 120), active: true },
  ];

  // 6. Marketplace Orders (500) + Commissions (100+)
  const orders: CustomerOrder[] = [];
  const commissions: CommissionEntry[] = [];
  const rateMap = (cat: MarketplaceCategory, source: CustomerOrder['bookingSource']) => {
    if (source === 'PARTNER_DIRECT_WEBSITE' || source === 'GUEST_PORTAL') return 0;
    return DEFAULT_COMMISSION_RULES.find((r) => r.category === cat)?.ratePercent ?? 10;
  };

  const publishedListings = listings.filter((l) => l.status === 'PUBLISHED');
  for (let i = 0; i < 500; i++) {
    const cust = customers[i % customers.length];
    const listing = publishedListings[Math.floor(rng() * publishedListings.length)];
    const partner = partners.find((p) => p.id === listing.partnerId) ?? partners[0];
    const bookingSource: CustomerOrder['bookingSource'] = i % 11 === 0 ? 'PARTNER_DIRECT_WEBSITE' : i % 23 === 0 ? 'GUEST_PORTAL' : 'NTRIP_PRO_MARKETPLACE';
    const qty = listing.category === 'STAY' ? 1 + (i % 3) : 1 + (i % 2);
    const deposit = listing.depositVnd ? listing.depositVnd * qty : 0;
    const subtotal = listing.priceVnd * qty;
    const rate = rateMap(listing.category, bookingSource);
    const commAmount = Math.round((subtotal * rate) / 100);
    const statusPool: CustomerOrder['status'][] = ['CONFIRMED', 'COMPLETED', 'COMPLETED', 'PENDING', 'IN_PROGRESS', 'CANCELLED'];
    const orderStatus = statusPool[i % statusPool.length];
    const createdAt = addDaysIso(today, -Math.floor(rng() * 90)) + 'T09:00:00.000Z';
    const orderId = `ord-${i + 1}`;
    const subId = `sub-${i + 1}-1`;
    const subOrder: PartnerSubOrder = {
      id: subId,
      subOrderNumber: `SUB-${String(i + 1).padStart(4, '0')}`,
      orderId,
      partnerId: partner.id,
      partnerName: partner.name,
      category: listing.category,
      items: [
        {
          id: `oi-${i + 1}`,
          listingId: listing.id,
          category: listing.category,
          title: listing.title,
          startDate: addDaysIso(today, (i % 20) - 10),
          endDate: addDaysIso(today, (i % 20) - 10 + qty),
          quantity: qty,
          adults: 2,
          children: 0,
          unitPriceVnd: listing.priceVnd,
          subtotalVnd: subtotal,
          depositVnd: deposit,
          deliveryFeeVnd: 0,
        },
      ],
      subtotalVnd: subtotal,
      discountVnd: 0,
      depositVnd: deposit,
      totalVnd: subtotal + deposit,
      commissionRatePercent: rate,
      commissionAmountVnd: orderStatus === 'CANCELLED' ? 0 : commAmount,
      netPartnerPayoutVnd: subtotal - (orderStatus === 'CANCELLED' ? 0 : commAmount),
      fulfillmentStatus: orderStatus === 'COMPLETED' ? 'COMPLETED' : orderStatus === 'CANCELLED' ? 'CANCELLED' : orderStatus === 'PENDING' ? 'WAITING_PARTNER' : 'CONFIRMED',
      bookingSource,
      createdAt,
      updatedAt: createdAt,
    };

    orders.push({
      id: orderId,
      orderNumber: `NP-${String(20260000 + i + 1)}`,
      customerId: cust.id,
      customerName: cust.fullName,
      customerEmail: cust.email,
      customerPhone: cust.phone,
      bookingSource,
      status: orderStatus,
      paymentStatus: orderStatus === 'CANCELLED' ? 'REFUNDED' : 'PAID_DEMO',
      currency: 'VND',
      subtotalVnd: subtotal,
      discountVnd: 0,
      deliveryFeeVnd: 0,
      depositVnd: deposit,
      totalVnd: subtotal + deposit,
      subOrders: [subOrder],
      createdAt,
      updatedAt: createdAt,
    });

    if (commissions.length < 120) {
      commissions.push({
        id: `comm-${commissions.length + 1}`,
        orderId,
        subOrderId: subId,
        partnerId: partner.id,
        partnerName: partner.name,
        category: listing.category,
        bookingSource,
        commissionableBaseVnd: subtotal,
        excludedDepositVnd: deposit,
        ratePercent: rate,
        commissionAmountVnd: orderStatus === 'CANCELLED' ? 0 : commAmount,
        partnerNetVnd: subtotal - (orderStatus === 'CANCELLED' ? 0 : commAmount),
        status: orderStatus === 'CANCELLED' ? 'REVERSED' : orderStatus === 'COMPLETED' ? 'CONFIRMED' : 'PENDING',
        createdAt,
      });
    }
  }

  // 7. Settlements (30)
  const settlements: SettlementBatch[] = Array.from({ length: 30 }, (_, i) => {
    const partner = partners[i % partners.length];
    const gross = Math.round((8000000 + rng() * 42000000) / 100000) * 100000;
    const deducted = Math.round(gross * 0.12);
    return {
      id: `stl-mkt-${i + 1}`,
      batchNumber: `STL-2026-${String(i + 1).padStart(3, '0')}`,
      partnerId: partner.id,
      partnerName: partner.name,
      periodStart: addDaysIso(today, -30),
      periodEnd: addDaysIso(today, -1),
      commissionEntryIds: [],
      grossAmountVnd: gross,
      commissionDeductedVnd: deducted,
      adjustmentsVnd: 0,
      netPayoutVnd: gross - deducted,
      status: i < 14 ? 'PAID_DEMO' : i < 24 ? 'APPROVED' : 'DRAFT',
      createdAt: addDaysIso(today, -2) + 'T10:00:00.000Z',
      paidAt: i < 14 ? today + 'T08:00:00.000Z' : undefined,
    };
  });

  // 8. Distribution Requests (100 covering all states)
  const distStatuses: DistributionRequest['status'][] = [
    'CONFIRMED', 'WAITING_PARTNER', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'REASSIGNED', 'COMPLETED', 'CANCELLED', 'NEW', 'QUOTATION_SENT',
  ];
  const distModes: DistributionMode[] = ['DIRECT_BOOKING', 'SMART_MATCHING', 'AUTO_ASSIGNMENT', 'REQUEST_FOR_QUOTATION', 'MANUAL_ASSIGNMENT'];
  const distributionRequests: DistributionRequest[] = Array.from({ length: 100 }, (_, i) => {
    const mode = distModes[i % distModes.length];
    const status = distStatuses[i % distStatuses.length];
    const cat: MarketplaceCategory = (['MOTORBIKE', 'TRANSFER', 'TOUR', 'STAY', 'CAR'] as const)[i % 5];
    const pool = partners.filter((p) => p.categories.includes(cat));
    const chosen = pool[i % pool.length] ?? partners[0];
    const backup = pool[(i + 1) % pool.length] ?? partners[1];
    const nowIso = addDaysIso(today, -(i % 14)) + 'T09:00:00.000Z';
    const deadlineMin = cat === 'TRANSFER' ? 5 : cat === 'MOTORBIKE' ? 10 : cat === 'TOUR' ? 30 : 1440;
    const deadlineAt = new Date(Date.now() + (status === 'EXPIRED' ? -30 : deadlineMin) * 60000).toISOString();
    return {
      id: `dist-${i + 1}`,
      requestNumber: `DR-${String(1000 + i + 1)}`,
      orderId: orders[i]?.id,
      subOrderId: orders[i]?.subOrders[0]?.id,
      customerId: customers[i % customers.length].id,
      customerName: customers[i % customers.length].fullName,
      category: cat,
      destinationId: chosen.destinationId,
      title: `${cat === 'MOTORBIKE' ? 'Thuê 2 xe máy' : cat === 'TRANSFER' ? 'Đưa đón sân bay' : cat === 'TOUR' ? 'Tour nhóm riêng' : cat === 'CAR' ? 'Thuê ô tô 7 chỗ' : 'Đặt lưu trú'} – ${chosen.city}`,
      startDate: addDaysIso(today, 1 + (i % 10)),
      endDate: addDaysIso(today, 3 + (i % 10)),
      quantity: 1 + (i % 4),
      distributionMode: mode,
      autoAssignConsent: mode === 'AUTO_ASSIGNMENT',
      exclusiveService: cat === 'MOTORBIKE' || cat === 'TRANSFER',
      status,
      assignedPartnerId: status === 'REJECTED' || status === 'EXPIRED' || status === 'NEW' ? undefined : chosen.id,
      assignedPartnerName: status === 'REJECTED' || status === 'EXPIRED' || status === 'NEW' ? undefined : chosen.name,
      originalPartnerId: status === 'REASSIGNED' ? backup.id : undefined,
      responseDeadlineMinutes: deadlineMin,
      currentDeadlineAt: deadlineAt,
      candidates: pool.slice(0, 3).map((p, cIdx) => ({
        partnerId: p.id,
        partnerName: p.name,
        eligible: true,
        ineligibilityReasons: [],
        totalScore: Number((91 - cIdx * 7 - (i % 4)).toFixed(1)),
        breakdown: {
          matchScore: 23 - cIdx * 2,
          priceScore: 18 - cIdx,
          qualityScore: 14 - cIdx,
          distanceScore: 9 - cIdx,
          responseScore: 9 - cIdx,
          fulfillmentScore: 9 - cIdx,
          cancellationScore: 4.5,
          fairnessScore: 4.5,
        },
        estimatedPriceVnd: cat === 'MOTORBIKE' ? 150000 : cat === 'TRANSFER' ? 350000 : 1200000,
        distanceKm: Number((0.8 + cIdx * 1.9).toFixed(1)),
      })),
      attempts: [
        {
          id: `att-${i + 1}-1`,
          attemptNumber: 1,
          partnerId: status === 'REASSIGNED' ? backup.id : chosen.id,
          partnerName: status === 'REASSIGNED' ? backup.name : chosen.name,
          mode,
          sentAt: nowIso,
          deadlineAt,
          status: status === 'REASSIGNED' ? 'REJECTED' : status,
          reason: status === 'REJECTED' || status === 'REASSIGNED' ? 'Hết công suất trong khung giờ yêu cầu' : undefined,
          actor: 'SYSTEM_DISTRIBUTOR',
        },
      ],
      auditTrail: [
        { id: `au-${i + 1}-1`, timestamp: nowIso, actor: 'SYSTEM_DISTRIBUTOR', message: `Tạo yêu cầu điều phối (${mode}).` },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  // 9. RFQs & 50 Quotations (including 80-person group RFQ for Scenario D)
  const rfqs: RfqRequest[] = [
    {
      id: 'rfq-group-80',
      rfqNumber: 'RFQ-2026-080',
      customerId: 'cust-1',
      customerName: 'Công ty Công nghệ Sao Việt (Đoàn 80 khách)',
      customerEmail: 'khoi.traveller@demo.ntrippro.vn',
      customerPhone: '0909888777',
      destinationId: destinations[2].id,
      title: 'Team building & Gala Dinner Đà Nẵng 3N2Đ – 80 người',
      groupSize: 80,
      startDate: addDaysIso(today, 21),
      endDate: addDaysIso(today, 23),
      budgetVnd: 260000000,
      requestedCategories: ['STAY', 'TOUR', 'TRANSFER', 'RESTAURANT'],
      requirements: 'Cần 40 phòng Twin/Double gần biển, 2 xe 45 chỗ đưa đón, tour Bà Nà / Hội An và tiệc gala dinner tối ngày 2.',
      status: 'QUOTING',
      invitedPartnerIds: tourPartners.slice(0, 4).map((p) => p.id),
      createdAt: addDaysIso(today, -1) + 'T09:00:00.000Z',
    },
    ...Array.from({ length: 14 }, (_, i) => ({
      id: `rfq-${i + 2}`,
      rfqNumber: `RFQ-2026-${String(i + 2).padStart(3, '0')}`,
      customerId: customers[(i + 1) % customers.length].id,
      customerName: customers[(i + 1) % customers.length].fullName,
      customerEmail: customers[(i + 1) % customers.length].email,
      customerPhone: customers[(i + 1) % customers.length].phone,
      destinationId: destinations[i % 10].id,
      title: `Chuyến đi công ty / gia đình ${15 + i * 3} người tại ${destinations[i % 10].name}`,
      groupSize: 15 + i * 3,
      startDate: addDaysIso(today, 14 + i),
      endDate: addDaysIso(today, 16 + i),
      budgetVnd: 45000000 + i * 8000000,
      requestedCategories: ['STAY', 'TOUR', 'TRANSFER'] as MarketplaceCategory[],
      requirements: 'Yêu cầu báo giá trọn gói đã bao gồm thuế phí (mô phỏng).',
      status: i < 8 ? 'QUOTING' as const : 'OPEN' as const,
      invitedPartnerIds: tourPartners.slice(0, 3).map((p) => p.id),
      createdAt: addDaysIso(today, -3) + 'T08:00:00.000Z',
    })),
  ];

  const quotations: PartnerQuotation[] = Array.from({ length: 50 }, (_, i) => {
    const rfq = rfqs[i % rfqs.length];
    const partner = tourPartners[i % tourPartners.length];
    const stayTotal = rfq.groupSize * 1200000 + (i % 4) * 5000000;
    const tourTotal = rfq.groupSize * 750000;
    const transferTotal = Math.ceil(rfq.groupSize / 35) * 6500000;
    const subtotal = stayTotal + tourTotal + transferTotal;
    return {
      id: `qt-${i + 1}`,
      quoteNumber: `QT-${String(500 + i + 1)}`,
      rfqId: rfq.id,
      partnerId: partner.id,
      partnerName: partner.name,
      partnerRating: partner.rating,
      lines: [
        { id: `ql-${i}-1`, description: `Lưu trú 2 đêm cho ${rfq.groupSize} khách`, category: 'STAY', quantity: 1, unitPriceVnd: stayTotal, totalVnd: stayTotal },
        { id: `ql-${i}-2`, description: 'Tour tham quan & hướng dẫn viên riêng', category: 'TOUR', quantity: 1, unitPriceVnd: tourTotal, totalVnd: tourTotal },
        { id: `ql-${i}-3`, description: 'Xe đưa đón sân bay & di chuyển lịch trình', category: 'TRANSFER', quantity: 1, unitPriceVnd: transferTotal, totalVnd: transferTotal },
      ],
      subtotalVnd: subtotal,
      depositRequiredVnd: Math.round(subtotal * 0.3),
      validUntil: addDaysIso(today, i === 49 ? -2 : 7 + (i % 10)),
      cancellationPolicy: 'Miễn phí hủy trước 14 ngày khởi hành, hỗ trợ đổi danh sách khách trước 3 ngày.',
      notes: `Phương án ${i + 1} từ ${partner.name}. Bao gồm hướng dẫn viên song ngữ và nước uống trên xe.`,
      status: i === 49 ? 'EXPIRED' : 'SENT',
      createdAt: addDaysIso(today, -1) + 'T11:00:00.000Z',
    };
  });

  // 10. Partner Websites (FE03) — covering all 3 themes
  const themes: WebsiteThemeCode[] = ['THEME01_LUXURY_HOTEL', 'THEME02_NATURE_HOMESTAY', 'THEME03_URBAN_SERVICES'];
  const partnerWebsites: PartnerWebsite[] = partners.slice(0, 12).map((p, idx) => ({
    id: `web-${idx + 1}`,
    partnerId: p.id,
    slug: p.slug,
    theme: themes[idx % 3],
    brandName: p.name,
    tagline: idx % 3 === 0 ? 'Nghỉ dưỡng đẳng cấp & dịch vụ tận tâm' : idx % 3 === 1 ? 'Chậm lại giữa thiên nhiên trong lành' : 'Khám phá & di chuyển thông minh mỗi ngày',
    primaryColor: idx % 3 === 0 ? '#10233F' : idx % 3 === 1 ? '#0F766E' : '#0066FF',
    accentColor: idx % 3 === 0 ? '#D97706' : idx % 3 === 1 ? '#00B8A9' : '#FF681F',
    heroImage: p.coverImage,
    contactEmail: p.email,
    contactPhone: p.phone,
    address: p.address,
    published: true,
    sections: [
      { id: 'sec-hero', type: 'HERO', title: p.name, subtitle: p.description, enabled: true, order: 1 },
      { id: 'sec-book', type: 'BOOKING_BAR', title: 'Đặt trực tiếp – 0% hoa hồng sàn', enabled: true, order: 2 },
      { id: 'sec-list', type: 'FEATURED_LISTINGS', title: 'Dịch vụ nổi bật của chúng tôi', enabled: true, order: 3 },
      { id: 'sec-amen', type: 'AMENITIES', title: 'Tiện ích & cam kết chất lượng', enabled: true, order: 4 },
      { id: 'sec-rev', type: 'REVIEWS', title: 'Đánh giá từ khách đã lưu trú', enabled: true, order: 5 },
      { id: 'sec-loc', type: 'LOCATION', title: 'Vị trí & Liên hệ', enabled: true, order: 6 },
    ],
    updatedAt: today + 'T08:00:00.000Z',
  }));

  // 11. Guest Portal Sessions (FE04) linked to real PMS reservations
  const activeRes = pmsDb.reservations.filter((r) => r.status === 'CHECKED_IN' || r.status === 'CONFIRMED').slice(0, 6);
  const guestSessions: GuestSession[] = activeRes.map((res, idx) => {
    const prop = pmsDb.properties.find((p) => p.id === res.propertyId) ?? pmsDb.properties[0];
    const room = pmsDb.physicalRooms.find((rm) => rm.id === res.physicalRoomId);
    return {
      id: `gs-${idx + 1}`,
      token: `DEMO-${1000 + idx}`,
      propertyId: prop.id,
      propertySlug: slugify(prop.name),
      reservationId: res.id,
      guestName: res.guestName,
      roomNumber: room?.roomNumber ?? `10${idx + 1}`,
      checkInDate: res.arrivalDate,
      checkOutDate: res.departureDate,
      active: true,
      createdAt: today + 'T07:00:00.000Z',
    };
  });

  const guestRequests: GuestServiceRequest[] = guestSessions.slice(0, 2).map((gs, idx) => ({
    id: `greq-${idx + 1}`,
    sessionId: gs.id,
    propertyId: gs.propertyId,
    reservationId: gs.reservationId,
    roomNumber: gs.roomNumber,
    category: idx === 0 ? 'COFFEE' : 'HOUSEKEEPING',
    title: idx === 0 ? '2x ROAR Cold Brew Cam Sả' : 'Thêm 2 khăn tắm & nước suối',
    quantity: idx === 0 ? 2 : 1,
    amountVnd: idx === 0 ? 110000 : 0,
    chargeToRoom: idx === 0,
    folioChargeKey: idx === 0 ? `folio-${gs.id}-seed-1` : undefined,
    status: idx === 0 ? 'CONFIRMED' : 'PENDING',
    createdAt: today + 'T09:15:00.000Z',
  }));

  // 12. Conversations, Reviews, Disputes, Guides, Videos, CMS sections
  const conversations: Conversation[] = [
    {
      id: 'conv-1',
      customerId: 'cust-1',
      customerName: customers[0].fullName,
      partnerId: partners[0].id,
      partnerName: partners[0].name,
      subject: 'Hỏi về giờ nhận phòng sớm',
      unreadCustomer: 0,
      unreadPartner: 1,
      messages: [
        { id: 'msg-1', conversationId: 'conv-1', senderRole: 'CUSTOMER', senderName: customers[0].fullName, body: 'Chào khách sạn, gia đình mình bay đến sớm khoảng 11h sáng, mình có thể gửi hành lý được không?', createdAt: addDaysIso(today, -1) + 'T09:00:00.000Z' },
        { id: 'msg-2', conversationId: 'conv-1', senderRole: 'PARTNER', senderName: partners[0].name, body: 'Dạ chào anh Khôi, khách sạn hỗ trợ gửi hành lý miễn phí từ 8h sáng và ưu tiên nhận phòng sớm nếu có phòng trống ạ.', createdAt: addDaysIso(today, -1) + 'T09:06:00.000Z' },
      ],
      updatedAt: addDaysIso(today, -1) + 'T09:06:00.000Z',
    },
  ];

  const reviews: ReviewItem[] = listings.slice(0, 24).map((l, idx) => ({
    id: `rev-${idx + 1}`,
    listingId: l.id,
    partnerId: l.partnerId,
    customerId: customers[idx % customers.length].id,
    customerName: customers[idx % customers.length].fullName,
    rating: idx % 5 === 0 ? 4 : 5,
    comment: [
      'Không gian sạch sẽ, vị trí thuận tiện đi lại và nhân viên hỗ trợ rất nhiệt tình.',
      'Trải nghiệm tuyệt vời đúng như mô tả, sẽ quay lại trong chuyến đi tới.',
      'Giá minh bạch, quy trình nhận xác nhận nhanh chóng và dễ theo dõi đơn hàng.',
    ][idx % 3],
    verifiedBooking: true,
    createdAt: addDaysIso(today, -idx * 3),
  }));

  const disputes: DisputeTicket[] = [
    {
      id: 'dsp-1',
      ticketNumber: 'DSP-2026-001',
      orderId: orders[5]?.id ?? 'ord-6',
      subOrderId: orders[5]?.subOrders[0]?.id,
      customerId: orders[5]?.customerId ?? 'cust-2',
      customerName: orders[5]?.customerName ?? 'Nguyễn An',
      partnerId: orders[5]?.subOrders[0]?.partnerId ?? partners[0].id,
      partnerName: orders[5]?.subOrders[0]?.partnerName ?? partners[0].name,
      reason: 'Khách yêu cầu hoàn một phần do thời tiết xấu hoãn lịch trình tàu ra đảo.',
      refundRequestedVnd: 450000,
      status: 'OPEN',
      createdAt: addDaysIso(today, -1) + 'T14:00:00.000Z',
      updatedAt: addDaysIso(today, -1) + 'T14:00:00.000Z',
    },
  ];

  const guides: TravelGuide[] = [
    { id: 'gd-1', slug: 'cam-nang-phu-quoc-4n3d', destinationId: destinations[0].id, title: 'Cẩm nang du lịch Phú Quốc 4N3Đ tự túc tiết kiệm', excerpt: 'Lịch trình cân đối biển đảo, ẩm thực chợ đêm và điểm ngắm hoàng hôn đẹp nhất.', category: 'ITINERARY', readMinutes: 6, coverImage: HERO_ASSETS.oceanResort, publishedAt: addDaysIso(today, -12) },
    { id: 'gd-2', slug: 'da-lat-thue-xe-may-săn-may', destinationId: destinations[1].id, title: 'Kinh nghiệm thuê xe máy & cung đường săn mây Đà Lạt', excerpt: 'Lưu ý kiểm tra phanh xe, đặt cọc minh bạch và thời điểm đẹp nhất trong năm.', category: 'TIPS', readMinutes: 5, coverImage: HERO_ASSETS.rideDaLat, publishedAt: addDaysIso(today, -8) },
    { id: 'gd-3', slug: 'an-gi-tai-hoi-an-48-gio', destinationId: destinations[3].id, title: '48 giờ khám phá phố cổ Hội An: Ăn gì, chơi gì?', excerpt: 'Từ cao lầu, bánh mì Phượng đến workshop đèn lồng ven sông Hoài.', category: 'FOOD', readMinutes: 4, coverImage: HERO_ASSETS.tourHoiAn, publishedAt: addDaysIso(today, -4) },
  ];

  const videos: TravelVideo[] = [
    { id: 'vid-1', destinationId: destinations[0].id, title: 'Hoàng hôn tại vịnh ngọc Phú Quốc', creatorHandle: '@lananh.travels', durationLabel: '0:58', coverImage: HERO_ASSETS.oceanResort, linkedListingId: 'lst-stay-2', viewsLabel: '42K' },
    { id: 'vid-2', destinationId: destinations[1].id, title: 'Sáng sớm lướt xe qua đồi thông Đà Lạt', creatorHandle: '@minhkhoi.ride', durationLabel: '0:42', coverImage: HERO_ASSETS.rideDaLat, linkedListingId: 'lst-moto-1', viewsLabel: '28K' },
    { id: 'vid-3', destinationId: destinations[3].id, title: 'Thả hoa đăng phố cổ Hội An cuối tuần', creatorHandle: '@hoian.diary', durationLabel: '1:12', coverImage: HERO_ASSETS.tourHoiAn, linkedListingId: 'lst-tour-1', viewsLabel: '65K' },
    { id: 'vid-4', destinationId: destinations[7].id, title: 'Sáng thức dậy giữa vịnh đá vôi hùng vĩ', creatorHandle: '@vietnam.visuals', durationLabel: '0:51', coverImage: HERO_ASSETS.marketplaceHero, linkedListingId: 'lst-stay-1', viewsLabel: '91K' },
  ];

  const homepageSections: HomepageSectionConfig[] = [
    { id: 'hp-dest', key: 'destinations', title: 'Điểm đến nổi bật', enabled: true, order: 1 },
    { id: 'hp-stays', key: 'stays', title: 'Lưu trú được yêu thích', enabled: true, order: 2 },
    { id: 'hp-deals', key: 'deals', title: 'Ưu đãi & Combo tiết kiệm', enabled: true, order: 3 },
    { id: 'hp-tours', key: 'tours', title: 'Tour & Trải nghiệm địa phương', enabled: true, order: 4 },
    { id: 'hp-mobility', key: 'mobility', title: 'Thuê xe máy, ô tô & Đưa đón', enabled: true, order: 5 },
    { id: 'hp-lifestyle', key: 'lifestyle', title: 'Ẩm thực, Cà phê & Spa', enabled: true, order: 6 },
    { id: 'hp-videos', key: 'videos', title: 'Video khám phá ngắn', enabled: true, order: 7 },
    { id: 'hp-guides', key: 'guides', title: 'Cẩm nang du lịch', enabled: true, order: 8 },
  ];

  return {
    destinations,
    partners,
    listings,
    tours,
    vehicles,
    vehicleRentals: [],
    transfers,
    tickets,
    experiences,
    packages,
    customers,
    vouchers,
    cart: {
      customerId: 'cust-1',
      items: [],
      updatedAt: today + 'T08:00:00.000Z',
    },
    orders,
    distributionRequests,
    rfqs,
    quotations,
    commissionRules: DEFAULT_COMMISSION_RULES,
    commissions,
    settlements,
    partnerWebsites,
    guestSessions,
    guestRequests,
    conversations,
    reviews,
    disputes,
    guides,
    videos,
    homepageSections,
    ntripExternalEnabled: false,
  };
}
