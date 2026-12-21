import { HERO_ASSETS } from '../../config/brand';
import type {
  AppNotification,
  AuditLog,
  BedUnit,
  BookingSource,
  Brand,
  Building,
  ChannelConfig,
  Company,
  DemoDatabase,
  Employee,
  ExpenseCategory,
  FinancialTransaction,
  Guest,
  HousekeepingTask,
  IntegrationSyncLog,
  InventoryBlock,
  MaintenanceCategory,
  MaintenanceTicket,
  ManagementAgreement,
  Organization,
  Owner,
  PhysicalRoom,
  Property,
  RatePlan,
  RecurringExpenseSchedule,
  Reservation,
  RoomType,
  ServiceItem,
  Supplier,
} from '../../types/domain';
import { addDaysIso, diffNights, todayIso } from '../../utils/date';

// Deterministic Mulberry32 PRNG
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export const SCHEMA_VERSION = 1;

export function generateDemoDatabase(referenceDate: string = todayIso()): DemoDatabase {
  const rng = createRng(20261221);
  const nowIso = new Date().toISOString();

  const organizations: Organization[] = [
    {
      id: 'org-ntrip-demo',
      name: 'NTrip Demo Hospitality Group',
      code: 'NTD-GRP',
      country: 'VN',
      defaultCurrency: 'VND',
      createdAt: addDaysIso(referenceDate, -365) + 'T08:00:00Z',
    },
  ];

  const companies: Company[] = [
    {
      id: 'comp-horizon',
      organizationId: 'org-ntrip-demo',
      name: 'Horizon Hospitality VN',
      legalName: 'Công ty TNHH Khách sạn Chân Trời Demo',
      taxCode: '0319001122',
      code: 'HRZ',
      operatingMode: 'HOTEL_CHAIN',
      address: '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
      phone: '028 0000 1101',
      email: 'ops@horizon-demo.vn',
      defaultCurrency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
    },
    {
      id: 'comp-coastal',
      organizationId: 'org-ntrip-demo',
      name: 'Coastal Retreats Management',
      legalName: 'Công ty CP Quản lý Nghỉ dưỡng Biển Demo',
      taxCode: '0319002233',
      code: 'CSR',
      operatingMode: 'MULTI_OWNER_MANAGEMENT',
      address: '45 Trần Phú, Nha Trang, Khánh Hòa',
      phone: '0258 0000 2202',
      email: 'hello@coastal-demo.vn',
      defaultCurrency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
    },
    {
      id: 'comp-highland',
      organizationId: 'org-ntrip-demo',
      name: 'Highland Boutique Stays',
      legalName: 'Công ty TNHH Lưu trú Cao Nguyên Demo',
      taxCode: '0319003344',
      code: 'HBS',
      operatingMode: 'REVENUE_SHARE',
      address: '12 Trần Hưng Đạo, Đà Lạt, Lâm Đồng',
      phone: '0263 0000 3303',
      email: 'contact@highland-demo.vn',
      defaultCurrency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
    },
  ];

  const brands: Brand[] = [
    { id: 'brand-central', companyId: 'comp-horizon', name: 'NTrip Central', code: 'NTC', tagline: 'Urban business comfort', primaryColor: '#0066FF' },
    { id: 'brand-bay', companyId: 'comp-horizon', name: 'NTrip City Stay', code: 'NCS', tagline: 'Smart city hostels & stays', primaryColor: '#10233F' },
    { id: 'brand-ocean', companyId: 'comp-coastal', name: 'NTrip Ocean', code: 'NTO', tagline: 'Coastal resorts & villas', primaryColor: '#00B8A9' },
    { id: 'brand-coastal-apt', companyId: 'comp-coastal', name: 'NTrip Residences', code: 'NTR', tagline: 'Short-stay apartments', primaryColor: '#2563EB' },
    { id: 'brand-pine', companyId: 'comp-highland', name: 'NTrip Highland', code: 'NTH', tagline: 'Nature retreats & homestays', primaryColor: '#16A34A' },
  ];

  // 8 property owners + 3 investors = 11 owner/investor records
  const owners: Owner[] = [
    { id: 'own-01', organizationId: 'org-ntrip-demo', name: 'Nguyễn Minh Quân (Demo)', ownerType: 'INDIVIDUAL', email: 'quan.owner@demo.vn', phone: '0900 100 001', taxCode: '800100001', bankInfo: 'DemoBank •••• 1001', active: true },
    { id: 'own-02', organizationId: 'org-ntrip-demo', name: 'Trần Thị Thu Hà (Demo)', ownerType: 'INDIVIDUAL', email: 'ha.owner@demo.vn', phone: '0900 100 002', taxCode: '800100002', bankInfo: 'DemoBank •••• 1002', active: true },
    { id: 'own-03', organizationId: 'org-ntrip-demo', name: 'Lê Hoàng Nam (Demo)', ownerType: 'CORPORATE', email: 'nam.corp@demo.vn', phone: '0900 100 003', taxCode: '031800003', bankInfo: 'DemoBank •••• 1003', active: true },
    { id: 'own-04', organizationId: 'org-ntrip-demo', name: 'Phạm Ngọc Lan (Demo)', ownerType: 'INDIVIDUAL', email: 'lan.owner@demo.vn', phone: '0900 100 004', taxCode: '800100004', bankInfo: 'DemoBank •••• 1004', active: true },
    { id: 'own-05', organizationId: 'org-ntrip-demo', name: 'Võ Đức Thịnh (Demo)', ownerType: 'INDIVIDUAL', email: 'thinh.owner@demo.vn', phone: '0900 100 005', taxCode: '800100005', bankInfo: 'DemoBank •••• 1005', active: true },
    { id: 'own-06', organizationId: 'org-ntrip-demo', name: 'Đặng Phương Uyên (Demo)', ownerType: 'INDIVIDUAL', email: 'uyen.owner@demo.vn', phone: '0900 100 006', taxCode: '800100006', bankInfo: 'DemoBank •••• 1006', active: true },
    { id: 'own-07', organizationId: 'org-ntrip-demo', name: 'Hoàng Gia Holdings (Demo)', ownerType: 'CORPORATE', email: 'holdings@demo.vn', phone: '0900 100 007', taxCode: '031800007', bankInfo: 'DemoBank •••• 1007', active: true },
    { id: 'own-08', organizationId: 'org-ntrip-demo', name: 'Bùi Khánh Linh (Demo)', ownerType: 'INDIVIDUAL', email: 'linh.owner@demo.vn', phone: '0900 100 008', taxCode: '800100008', bankInfo: 'DemoBank •••• 1008', active: true },
    { id: 'inv-01', organizationId: 'org-ntrip-demo', name: 'Mekong Capital Demo Fund', ownerType: 'INVESTOR', email: 'fund1@demo.vn', phone: '0900 200 001', active: true },
    { id: 'inv-02', organizationId: 'org-ntrip-demo', name: 'Saigon Hospitality Ventures', ownerType: 'INVESTOR', email: 'fund2@demo.vn', phone: '0900 200 002', active: true },
    { id: 'inv-03', organizationId: 'org-ntrip-demo', name: 'East Sea Property Group', ownerType: 'INVESTOR', email: 'fund3@demo.vn', phone: '0900 200 003', active: true },
  ];

  // 10 distinct demo properties (total physical rooms: 35+25+30+8+10+12+10+8+15+20 = 173 physical rooms!)
  const propertySpecs: Array<{
    id: string;
    code: string;
    name: string;
    city: string;
    district: string;
    companyId: string;
    brandId: string;
    propertyType: Property['propertyType'];
    managementModel: Property['managementModel'];
    ownerIds: string[];
    roomCount: number;
    hasBedInventory?: boolean;
    imageUrl?: string;
    rating: number;
    ntripListingStatus: Property['ntripListingStatus'];
    roomTypes: Array<{ code: string; name: string; count: number; base: number; weekend: number; maxGuests: number; area: number; beds: string; isDorm?: boolean; bedsPerRoom?: number }>;
  }> = [
    {
      id: 'prop-01', code: 'NTC-HCM', name: 'NTrip Demo Central Hotel', city: 'TP.HCM', district: 'Quận 1',
      companyId: 'comp-horizon', brandId: 'brand-central', propertyType: 'PT03', managementModel: 'OWNER_OPERATED',
      ownerIds: ['own-01', 'inv-01'], roomCount: 35, imageUrl: HERO_ASSETS.centralHotel, rating: 4.8, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'DLX-K', name: 'Deluxe King', count: 16, base: 1450000, weekend: 1750000, maxGuests: 2, area: 30, beds: '1 King' },
        { code: 'SUP-T', name: 'Superior Twin', count: 12, base: 1250000, weekend: 1500000, maxGuests: 2, area: 28, beds: '2 Single' },
        { code: 'EXE-S', name: 'Executive Suite', count: 7, base: 2650000, weekend: 3100000, maxGuests: 4, area: 52, beds: '1 King + Sofa' },
      ],
    },
    {
      id: 'prop-02', code: 'NTH-DLA', name: 'NTrip Demo Pine Valley Hotel', city: 'Đà Lạt', district: 'Phường 3',
      companyId: 'comp-highland', brandId: 'brand-pine', propertyType: 'PT04', managementModel: 'REVENUE_SHARE',
      ownerIds: ['own-02'], roomCount: 25, imageUrl: HERO_ASSETS.loginHero, rating: 4.9, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'PN-STD', name: 'Pine View Standard', count: 10, base: 980000, weekend: 1280000, maxGuests: 2, area: 26, beds: '1 Queen' },
        { code: 'PN-DLX', name: 'Valley Balcony Deluxe', count: 10, base: 1380000, weekend: 1680000, maxGuests: 3, area: 34, beds: '1 King' },
        { code: 'PN-FAM', name: 'Highland Family Loft', count: 5, base: 2150000, weekend: 2600000, maxGuests: 5, area: 56, beds: '2 Queen' },
      ],
    },
    {
      id: 'prop-03', code: 'NTO-PQC', name: 'NTrip Demo Ocean Breeze Resort', city: 'Phú Quốc', district: 'Dương Tơ',
      companyId: 'comp-coastal', brandId: 'brand-ocean', propertyType: 'PT05', managementModel: 'MANAGEMENT_FEE',
      ownerIds: ['own-03', 'inv-02'], roomCount: 30, imageUrl: HERO_ASSETS.oceanResort, rating: 4.9, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'GDN-R', name: 'Garden Pool Room', count: 12, base: 2200000, weekend: 2650000, maxGuests: 2, area: 42, beds: '1 King' },
        { code: 'OCN-B', name: 'Oceanfront Bungalow', count: 12, base: 3400000, weekend: 3950000, maxGuests: 3, area: 58, beds: '1 King' },
        { code: 'BCH-V', name: 'Two-Bedroom Beach Villa', count: 6, base: 6200000, weekend: 7200000, maxGuests: 6, area: 125, beds: '2 King' },
      ],
    },
    {
      id: 'prop-04', code: 'NTH-HOI', name: 'NTrip Demo Riverside Homestay', city: 'Hội An', district: 'Cẩm Nam',
      companyId: 'comp-highland', brandId: 'brand-pine', propertyType: 'PT01', managementModel: 'MASTER_LEASE',
      ownerIds: ['own-04'], roomCount: 8, rating: 4.7, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'RIV-D', name: 'River Terrace Double', count: 5, base: 690000, weekend: 850000, maxGuests: 2, area: 24, beds: '1 Queen' },
        { code: 'RIV-F', name: 'Lantern Family Room', count: 3, base: 1150000, weekend: 1380000, maxGuests: 4, area: 38, beds: '2 Queen' },
      ],
    },
    {
      id: 'prop-05', code: 'NTO-VTU', name: 'NTrip Demo Beachfront Villas', city: 'Vũng Tàu', district: 'Thùy Vân',
      companyId: 'comp-coastal', brandId: 'brand-ocean', propertyType: 'PT02', managementModel: 'MULTI_OWNER',
      ownerIds: ['own-05', 'own-06'], roomCount: 10, rating: 4.8, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'VL-3BR', name: '3-Bedroom Pool Villa', count: 6, base: 4800000, weekend: 6900000, maxGuests: 8, area: 190, beds: '3 King' },
        { code: 'VL-4BR', name: '4-Bedroom Grand Villa', count: 4, base: 6800000, weekend: 9200000, maxGuests: 12, area: 260, beds: '4 King' },
      ],
    },
    {
      id: 'prop-06', code: 'NTH-SAP', name: 'NTrip Demo Mountain Retreat', city: 'Sa Pa', district: 'Tả Van',
      companyId: 'comp-highland', brandId: 'brand-pine', propertyType: 'PT12', managementModel: 'REVENUE_SHARE',
      ownerIds: ['own-06'], roomCount: 12, rating: 4.8, ntripListingStatus: 'APPROVED',
      roomTypes: [
        { code: 'BG-VAL', name: 'Terrace Valley Bungalow', count: 8, base: 1350000, weekend: 1750000, maxGuests: 2, area: 36, beds: '1 King' },
        { code: 'BG-FAM', name: 'Cloud Ridge Family Suite', count: 4, base: 2250000, weekend: 2800000, maxGuests: 4, area: 55, beds: '2 Queen' },
      ],
    },
    {
      id: 'prop-07', code: 'NCS-HAN', name: 'NTrip Demo City Hostel', city: 'Hà Nội', district: 'Hoàn Kiếm',
      companyId: 'comp-horizon', brandId: 'brand-bay', propertyType: 'PT09', managementModel: 'MASTER_LEASE',
      ownerIds: ['own-07'], roomCount: 10, hasBedInventory: true, rating: 4.6, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'DRM-6', name: '6-Bed Mixed Dorm', count: 4, base: 220000, weekend: 260000, maxGuests: 6, area: 32, beds: '6 Bunk Beds', isDorm: true, bedsPerRoom: 6 },
        { code: 'DRM-4', name: '4-Bed Female Dorm', count: 2, base: 260000, weekend: 310000, maxGuests: 4, area: 26, beds: '4 Bunk Beds', isDorm: true, bedsPerRoom: 4 },
        { code: 'PVT-Q', name: 'Old Quarter Private Room', count: 4, base: 720000, weekend: 860000, maxGuests: 2, area: 20, beds: '1 Queen' },
      ],
    },
    {
      id: 'prop-08', code: 'NTH-BLC', name: 'NTrip Demo Green Farmstay', city: 'Bảo Lộc', district: 'Đam Bri',
      companyId: 'comp-highland', brandId: 'brand-pine', propertyType: 'PT13', managementModel: 'CO_HOST',
      ownerIds: ['own-08'], roomCount: 8, rating: 4.7, ntripListingStatus: 'PENDING_REVIEW',
      roomTypes: [
        { code: 'FM-CAB', name: 'Timber Garden Cabin', count: 5, base: 850000, weekend: 1100000, maxGuests: 2, area: 30, beds: '1 Queen' },
        { code: 'FM-TNT', name: 'Glamping Tea Tent', count: 3, base: 990000, weekend: 1290000, maxGuests: 3, area: 28, beds: '1 King' },
      ],
    },
    {
      id: 'prop-09', code: 'NTR-NHA', name: 'NTrip Demo Coastal Apartments', city: 'Nha Trang', district: 'Lộc Thọ',
      companyId: 'comp-coastal', brandId: 'brand-coastal-apt', propertyType: 'PT08', managementModel: 'MULTI_OWNER',
      ownerIds: ['own-01', 'own-05'], roomCount: 15, rating: 4.7, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'APT-ST', name: 'Ocean Studio Apartment', count: 9, base: 920000, weekend: 1150000, maxGuests: 2, area: 35, beds: '1 King' },
        { code: 'APT-2B', name: '2-Bed Sea Suite', count: 6, base: 1750000, weekend: 2150000, maxGuests: 4, area: 68, beds: '2 Queen' },
      ],
    },
    {
      id: 'prop-10', code: 'NTC-DAN', name: 'NTrip Demo Bay Hotel', city: 'Đà Nẵng', district: 'Sơn Trà',
      companyId: 'comp-horizon', brandId: 'brand-central', propertyType: 'PT03', managementModel: 'MANAGEMENT_FEE',
      ownerIds: ['own-07', 'inv-03'], roomCount: 20, rating: 4.8, ntripListingStatus: 'PUBLISHED',
      roomTypes: [
        { code: 'BAY-S', name: 'Superior City View', count: 10, base: 1080000, weekend: 1350000, maxGuests: 2, area: 28, beds: '1 King' },
        { code: 'BAY-D', name: 'Deluxe Bay Balcony', count: 7, base: 1520000, weekend: 1890000, maxGuests: 3, area: 35, beds: '1 King' },
        { code: 'BAY-P', name: 'Panoramic Corner Suite', count: 3, base: 2450000, weekend: 2950000, maxGuests: 4, area: 58, beds: '1 King + Sofa' },
      ],
    },
  ];

  const properties: Property[] = [];
  const buildings: Building[] = [];
  const roomTypes: RoomType[] = [];
  const physicalRooms: PhysicalRoom[] = [];
  const beds: BedUnit[] = [];
  const ratePlans: RatePlan[] = [];

  for (const spec of propertySpecs) {
    properties.push({
      id: spec.id,
      organizationId: 'org-ntrip-demo',
      companyId: spec.companyId,
      brandId: spec.brandId,
      code: spec.code,
      publicListingId: `NTRIP-PUB-${spec.code}`,
      name: spec.name,
      localizedName: {
        vi: spec.name,
        en: spec.name,
        zh: spec.name.replace('Demo', '演示'),
        ja: spec.name.replace('Demo', 'デモ'),
      },
      propertyType: spec.propertyType,
      managementModel: spec.managementModel,
      ownerIds: spec.ownerIds,
      address: `${10 + properties.length * 7} Đường Trung Tâm, ${spec.district}, ${spec.city}`,
      city: spec.city,
      district: spec.district,
      destination: spec.city,
      country: 'VN',
      timezone: 'Asia/Ho_Chi_Minh',
      defaultCurrency: 'VND',
      phone: `028 0000 ${1000 + properties.length}`,
      email: `${spec.code.toLowerCase()}@ntrip-demo.vn`,
      contactPerson: 'Quản lý cơ sở (Demo)',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      cancellationPolicy: 'Miễn phí hủy trước 48 giờ nhận phòng.',
      childPolicy: 'Trẻ em dưới 6 tuổi miễn phí ngủ chung giường bố mẹ.',
      petPolicy: 'Không hỗ trợ thú cưng (trừ villa nghỉ dưỡng theo yêu cầu).',
      paymentPolicy: 'Đặt cọc 30% khi xác nhận, thanh toán phần còn lại khi trả phòng.',
      amenities: ['Wi-Fi', 'Air Conditioning', 'Breakfast', 'Parking', '24h Reception'],
      description: `Cơ sở lưu trú mô phỏng thuộc hệ thống NTrip Pro tại ${spec.city}.`,
      imageUrl: spec.imageUrl,
      operatingStatus: 'ACTIVE',
      ntripListingStatus: spec.ntripListingStatus,
      rating: spec.rating,
      hasBedInventory: spec.hasBedInventory,
    });

    const bldId = `bld-${spec.id}-a`;
    buildings.push({ id: bldId, propertyId: spec.id, name: 'Khu chính (Main)', code: 'A' });

    let floorCounter = 1;
    let roomIdxInProp = 0;

    for (const rtSpec of spec.roomTypes) {
      const rtId = `rt-${spec.id}-${rtSpec.code.toLowerCase()}`;
      roomTypes.push({
        id: rtId,
        companyId: spec.companyId,
        propertyId: spec.id,
        code: rtSpec.code,
        name: rtSpec.name,
        localizedName: { vi: rtSpec.name, en: rtSpec.name, zh: rtSpec.name, ja: rtSpec.name },
        description: `${rtSpec.name} — ${rtSpec.area}m², ${rtSpec.beds}.`,
        maxAdults: Math.min(rtSpec.maxGuests, rtSpec.isDorm ? rtSpec.maxGuests : Math.max(2, rtSpec.maxGuests - 1)),
        maxChildren: rtSpec.isDorm ? 0 : 2,
        maxTotalGuests: rtSpec.maxGuests,
        includedGuests: rtSpec.isDorm ? 1 : Math.min(2, rtSpec.maxGuests),
        bedConfig: rtSpec.beds,
        extraBedAllowed: !rtSpec.isDorm && rtSpec.area >= 30,
        extraBedPriceVnd: 350000,
        areaSqm: rtSpec.area,
        bathrooms: rtSpec.area > 100 ? 3 : rtSpec.area > 55 ? 2 : 1,
        bedrooms: rtSpec.area > 180 ? 3 : rtSpec.area > 100 ? 2 : 1,
        viewType: spec.city === 'Phú Quốc' || spec.city === 'Nha Trang' || spec.city === 'Đà Nẵng' ? 'Sea View' : 'City / Garden View',
        basePriceVnd: rtSpec.base,
        weekendPriceVnd: rtSpec.weekend,
        minStay: 1,
        maxStay: 30,
        cancellationPolicy: 'Free cancellation up to 48h prior to arrival',
        amenities: ['Wi-Fi', 'Smart TV', 'Minibar', 'Air Conditioning', 'Safe Box'],
        isDorm: rtSpec.isDorm,
        bedsPerRoom: rtSpec.bedsPerRoom,
        active: true,
      });

      // Rate plans per room type
      ratePlans.push(
        {
          id: `rp-${rtId}-std`, companyId: spec.companyId, propertyId: spec.id, roomTypeId: rtId,
          name: 'Standard Rate (BAR)', code: 'BAR', rateType: 'BAR', adjustmentPercent: 0,
          minStay: 1, weekendSurchargePercent: Math.round(((rtSpec.weekend - rtSpec.base) / rtSpec.base) * 100),
          channels: ['NTRIP', 'DIRECT_WEBSITE', 'WALK_IN', 'BOOKING_COM', 'AGODA', 'AIRBNB', 'TRAVELOKA'],
          active: true, enabled: true,
        },
        {
          id: `rp-${rtId}-nr`, companyId: spec.companyId, propertyId: spec.id, roomTypeId: rtId,
          name: 'Non-Refundable (-10%)', code: 'NR10', rateType: 'NON_REFUNDABLE', adjustmentPercent: -10,
          minStay: 1, weekendSurchargePercent: 15,
          channels: ['NTRIP', 'DIRECT_WEBSITE', 'BOOKING_COM', 'AGODA'],
          active: true, enabled: true,
        },
        {
          id: `rp-${rtId}-hr`, companyId: spec.companyId, propertyId: spec.id, roomTypeId: rtId,
          name: 'Hourly Rate (Roadmap)', code: 'HOUR', rateType: 'HOURLY', adjustmentPercent: -40,
          minStay: 1, weekendSurchargePercent: 0,
          channels: ['WALK_IN'],
          active: false, enabled: false,
        }
      );

      for (let i = 0; i < rtSpec.count; i++) {
        roomIdxInProp++;
        const floor = Math.ceil(roomIdxInProp / 8);
        floorCounter = Math.max(floorCounter, floor);
        const unitNum = ((roomIdxInProp - 1) % 8) + 1;
        const roomNumber = `${floor}${String(unitNum).padStart(2, '0')}`;
        const roomId = `rm-${spec.id}-${roomNumber}`;

        physicalRooms.push({
          id: roomId,
          companyId: spec.companyId,
          propertyId: spec.id,
          buildingId: bldId,
          buildingName: 'Khu chính (Main)',
          floor,
          roomTypeId: rtId,
          ownerId: spec.ownerIds[i % spec.ownerIds.length],
          roomNumber,
          occupancyStatus: 'VACANT',
          housekeepingStatus: 'CLEAN',
          operationalStatus: 'ACTIVE',
          condition: 'GOOD',
          notes: '',
          active: true,
        });

        // Bed-level inventory for hostel dorms (4*6 + 2*4 = 32 beds!)
        if (rtSpec.isDorm && rtSpec.bedsPerRoom) {
          for (let b = 1; b <= rtSpec.bedsPerRoom; b++) {
            const letter = String.fromCharCode(64 + b);
            beds.push({
              id: `bed-${roomId}-${letter}`,
              companyId: spec.companyId,
              propertyId: spec.id,
              roomId,
              roomTypeId: rtId,
              bedCode: `${roomNumber}-${letter}`,
              label: `Giường ${letter} (${b % 2 === 1 ? 'Tầng dưới' : 'Tầng trên'})`,
              position: b % 2 === 1 ? 'LOWER' : 'UPPER',
              priceVnd: rtSpec.base,
              occupancyStatus: 'VACANT',
              operationalStatus: 'ACTIVE',
              active: true,
            });
          }
        }
      }
    }
  }

  // 12 Management Agreements
  const managementAgreements: ManagementAgreement[] = [
    { id: 'agr-01', contractNumber: 'HD-2026-001', companyId: 'comp-horizon', propertyId: 'prop-01', ownerId: 'own-01', operatorName: 'Horizon Hospitality VN', model: 'OWNER_OPERATED', ownershipPercent: 70, startDate: addDaysIso(referenceDate, -300), endDate: addDaysIso(referenceDate, 430), noticePeriodDays: 60, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 0, profitSharePercent: 70, managementFeePercent: 8, settlementFrequency: 'MONTHLY', paymentDay: 5, expenseResponsibility: 'SHARED', status: 'ACTIVE', notes: 'Hợp đồng vận hành khách sạn trung tâm.', attachmentsCount: 2 },
    { id: 'agr-02', contractNumber: 'HD-2026-002', companyId: 'comp-horizon', propertyId: 'prop-01', ownerId: 'inv-01', operatorName: 'Horizon Hospitality VN', model: 'MULTI_OWNER', ownershipPercent: 30, startDate: addDaysIso(referenceDate, -300), endDate: addDaysIso(referenceDate, 430), noticePeriodDays: 60, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 0, profitSharePercent: 30, managementFeePercent: 8, settlementFrequency: 'QUARTERLY', paymentDay: 10, expenseResponsibility: 'SHARED', status: 'ACTIVE', notes: 'Cổ phần nhà đầu tư thứ cấp.', attachmentsCount: 1 },
    { id: 'agr-03', contractNumber: 'HD-2026-003', companyId: 'comp-highland', propertyId: 'prop-02', ownerId: 'own-02', operatorName: 'Highland Boutique Stays', model: 'REVENUE_SHARE', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -240), endDate: addDaysIso(referenceDate, 24), noticePeriodDays: 30, fixedRentMonthlyVnd: 0, securityDepositVnd: 150000000, revenueSharePercent: 65, profitSharePercent: 0, managementFeePercent: 12, settlementFrequency: 'MONTHLY', paymentDay: 7, expenseResponsibility: 'OPERATOR', status: 'EXPIRING_SOON', notes: 'Sắp hết hạn, cần liên hệ gia hạn.', attachmentsCount: 3 },
    { id: 'agr-04', contractNumber: 'HD-2026-004', companyId: 'comp-coastal', propertyId: 'prop-03', ownerId: 'own-03', operatorName: 'Coastal Retreats Management', model: 'MANAGEMENT_FEE', ownershipPercent: 80, startDate: addDaysIso(referenceDate, -180), endDate: addDaysIso(referenceDate, 550), noticePeriodDays: 90, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 0, profitSharePercent: 80, managementFeePercent: 15, settlementFrequency: 'MONTHLY', paymentDay: 10, expenseResponsibility: 'OWNER', status: 'ACTIVE', notes: 'Phí quản lý 15% trên tổng doanh thu thuần.', attachmentsCount: 2 },
    { id: 'agr-05', contractNumber: 'HD-2026-005', companyId: 'comp-coastal', propertyId: 'prop-03', ownerId: 'inv-02', operatorName: 'Coastal Retreats Management', model: 'MULTI_OWNER', ownershipPercent: 20, startDate: addDaysIso(referenceDate, -180), endDate: addDaysIso(referenceDate, 550), noticePeriodDays: 90, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 0, profitSharePercent: 20, managementFeePercent: 15, settlementFrequency: 'QUARTERLY', paymentDay: 15, expenseResponsibility: 'OWNER', status: 'ACTIVE', notes: 'Nhà đầu tư villa biển.', attachmentsCount: 1 },
    { id: 'agr-06', contractNumber: 'HD-2026-006', companyId: 'comp-highland', propertyId: 'prop-04', ownerId: 'own-04', operatorName: 'Highland Boutique Stays', model: 'MASTER_LEASE', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -150), endDate: addDaysIso(referenceDate, 215), noticePeriodDays: 30, fixedRentMonthlyVnd: 45000000, securityDepositVnd: 90000000, revenueSharePercent: 0, profitSharePercent: 0, managementFeePercent: 0, settlementFrequency: 'MONTHLY', paymentDay: 1, expenseResponsibility: 'OPERATOR', status: 'ACTIVE', notes: 'Thuê khoán đầu vào hàng tháng.', attachmentsCount: 2 },
    { id: 'agr-07', contractNumber: 'HD-2026-007', companyId: 'comp-coastal', propertyId: 'prop-05', ownerId: 'own-05', operatorName: 'Coastal Retreats Management', model: 'MULTI_OWNER', ownershipPercent: 60, startDate: addDaysIso(referenceDate, -200), endDate: addDaysIso(referenceDate, 165), noticePeriodDays: 45, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 70, profitSharePercent: 0, managementFeePercent: 15, settlementFrequency: 'MONTHLY', paymentDay: 5, expenseResponsibility: 'SHARED', status: 'ACTIVE', notes: 'Chủ sở hữu cụm 6 villa.', attachmentsCount: 2 },
    { id: 'agr-08', contractNumber: 'HD-2026-008', companyId: 'comp-coastal', propertyId: 'prop-05', ownerId: 'own-06', operatorName: 'Coastal Retreats Management', model: 'MULTI_OWNER', ownershipPercent: 40, startDate: addDaysIso(referenceDate, -200), endDate: addDaysIso(referenceDate, 18), noticePeriodDays: 45, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 70, profitSharePercent: 0, managementFeePercent: 15, settlementFrequency: 'MONTHLY', paymentDay: 5, expenseResponsibility: 'SHARED', status: 'EXPIRING_SOON', notes: 'Cụm 4 villa lớn, sắp đến kỳ gia hạn.', attachmentsCount: 1 },
    { id: 'agr-09', contractNumber: 'HD-2026-009', companyId: 'comp-highland', propertyId: 'prop-06', ownerId: 'own-06', operatorName: 'Highland Boutique Stays', model: 'REVENUE_SHARE', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -90), endDate: addDaysIso(referenceDate, 275), noticePeriodDays: 30, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 60, profitSharePercent: 0, managementFeePercent: 12, settlementFrequency: 'MONTHLY', paymentDay: 10, expenseResponsibility: 'OPERATOR', status: 'ACTIVE', notes: 'Chia sẻ doanh thu bungalow Sa Pa.', attachmentsCount: 1 },
    { id: 'agr-10', contractNumber: 'HD-2026-010', companyId: 'comp-horizon', propertyId: 'prop-07', ownerId: 'own-07', operatorName: 'Horizon Hospitality VN', model: 'MASTER_LEASE', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -120), endDate: addDaysIso(referenceDate, 245), noticePeriodDays: 60, fixedRentMonthlyVnd: 52000000, securityDepositVnd: 104000000, revenueSharePercent: 0, profitSharePercent: 0, managementFeePercent: 0, settlementFrequency: 'MONTHLY', paymentDay: 3, expenseResponsibility: 'OPERATOR', status: 'ACTIVE', notes: 'Thuê khoán tòa nhà hostel phố cổ.', attachmentsCount: 2 },
    { id: 'agr-11', contractNumber: 'HD-2026-011', companyId: 'comp-highland', propertyId: 'prop-08', ownerId: 'own-08', operatorName: 'Highland Boutique Stays', model: 'CO_HOST', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -60), endDate: addDaysIso(referenceDate, 305), noticePeriodDays: 30, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 80, profitSharePercent: 0, managementFeePercent: 18, settlementFrequency: 'MONTHLY', paymentDay: 8, expenseResponsibility: 'OWNER', status: 'ACTIVE', notes: 'Đồng vận hành farmstay Bảo Lộc.', attachmentsCount: 1 },
    { id: 'agr-12', contractNumber: 'HD-2026-012', companyId: 'comp-horizon', propertyId: 'prop-10', ownerId: 'own-07', operatorName: 'Horizon Hospitality VN', model: 'MANAGEMENT_FEE', ownershipPercent: 100, startDate: addDaysIso(referenceDate, -210), endDate: addDaysIso(referenceDate, 520), noticePeriodDays: 60, fixedRentMonthlyVnd: 0, securityDepositVnd: 0, revenueSharePercent: 0, profitSharePercent: 85, managementFeePercent: 10, settlementFrequency: 'MONTHLY', paymentDay: 6, expenseResponsibility: 'OWNER', status: 'ACTIVE', notes: 'Quản lý khách sạn vịnh Đà Nẵng.', attachmentsCount: 2 },
  ];

  // 42 Employees including demo accounts
  const firstNames = ['Minh', 'Anh', 'Hùng', 'Lan', 'Huy', 'Thảo', 'Tú', 'Trang', 'Khoa', 'Vy', 'Nam', 'Linh', 'Phúc', 'Nhi', 'Quang', 'Duyên'];
  const lastNames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Võ', 'Đặng', 'Bùi', 'Đỗ'];

  const employees: Employee[] = [
    { id: 'emp-demo-owner', organizationId: 'org-ntrip-demo', companyId: 'comp-horizon', propertyIds: properties.map((p) => p.id), fullName: 'Nguyễn Hoàng Long', email: 'owner@ntrip-demo.vn', phone: '0901 000 001', roleCode: 'R02', department: 'Executive', shift: 'FULL_TIME', active: true, isDemoAccount: true, avatarInitials: 'NL' },
    { id: 'emp-demo-mgr', organizationId: 'org-ntrip-demo', companyId: 'comp-horizon', propertyIds: ['prop-01', 'prop-07', 'prop-10'], fullName: 'Trần Thu Thảo', email: 'manager@ntrip-demo.vn', phone: '0901 000 002', roleCode: 'R06', department: 'Operations', shift: 'FULL_TIME', active: true, isDemoAccount: true, avatarInitials: 'TT' },
    { id: 'emp-demo-rec', organizationId: 'org-ntrip-demo', companyId: 'comp-horizon', propertyIds: ['prop-01', 'prop-02'], fullName: 'Lê Bảo Ngọc', email: 'reception@ntrip-demo.vn', phone: '0901 000 003', roleCode: 'R09', department: 'Front Desk', shift: 'MORNING', active: true, isDemoAccount: true, avatarInitials: 'LN' },
    { id: 'emp-demo-hk', organizationId: 'org-ntrip-demo', companyId: 'comp-horizon', propertyIds: ['prop-01', 'prop-02'], fullName: 'Phạm Thị Hoa', email: 'housekeeping@ntrip-demo.vn', phone: '0901 000 004', roleCode: 'R11', department: 'Housekeeping', shift: 'MORNING', active: true, isDemoAccount: true, avatarInitials: 'PH' },
    { id: 'emp-demo-acc', organizationId: 'org-ntrip-demo', companyId: 'comp-horizon', propertyIds: properties.map((p) => p.id), fullName: 'Võ Quang Minh', email: 'accountant@ntrip-demo.vn', phone: '0901 000 005', roleCode: 'R13', department: 'Finance', shift: 'FULL_TIME', active: true, isDemoAccount: true, avatarInitials: 'VM' },
    { id: 'emp-demo-prop-owner', organizationId: 'org-ntrip-demo', companyId: 'comp-highland', propertyIds: ['prop-02'], ownerId: 'own-02', fullName: 'Trần Thị Thu Hà', email: 'propowner@ntrip-demo.vn', phone: '0901 000 006', roleCode: 'R04', department: 'Owner', shift: 'FULL_TIME', active: true, isDemoAccount: true, avatarInitials: 'TH' },
  ];

  const extraRoles: Employee['roleCode'][] = ['R09', 'R11', 'R11', 'R12', 'R10', 'R08', 'R14', 'R15', 'R18'];
  for (let i = 7; i <= 42; i++) {
    const fn = pick(rng, firstNames);
    const ln = pick(rng, lastNames);
    const prop = properties[i % properties.length];
    const rc = pick(rng, extraRoles);
    const dept = rc === 'R11' || rc === 'R10' ? 'Housekeeping' : rc === 'R12' ? 'Maintenance' : rc === 'R09' || rc === 'R08' ? 'Front Desk' : rc === 'R14' ? 'Finance' : 'Sales';
    employees.push({
      id: `emp-${String(i).padStart(3, '0')}`,
      organizationId: 'org-ntrip-demo',
      companyId: prop.companyId,
      propertyIds: [prop.id],
      fullName: `${ln} ${fn} (Demo)`,
      email: `staff${i}@ntrip-demo.vn`,
      phone: `0909 000 ${String(i).padStart(3, '0')}`,
      roleCode: rc,
      department: dept,
      shift: pick(rng, ['MORNING', 'AFTERNOON', 'NIGHT', 'FULL_TIME'] as const),
      active: true,
      avatarInitials: `${ln[0]}${fn[0]}`,
    });
  }

  // 310 fictional guests
  const intlNames = ['Kenji Sato', 'Mei Lin', 'David Carter', 'Sophie Martin', 'Daniel Kim', 'Haruka Tanaka', 'Li Wei', 'Emma Wilson', 'Lucas Meyer', 'Sakura Ito'];
  const nationalities = ['VN', 'VN', 'VN', 'VN', 'VN', 'VN', 'KR', 'JP', 'CN', 'US', 'AU', 'FR', 'SG'];
  const guests: Guest[] = [];

  for (let i = 1; i <= 310; i++) {
    const nat = pick(rng, nationalities);
    const isIntl = nat !== 'VN';
    const name = isIntl ? `${pick(rng, intlNames)} #${i}` : `${pick(rng, lastNames)} ${pick(rng, firstNames)} ${i <= 15 ? 'Minh' : ''}`.trim();
    const tierRoll = rng();
    const membershipTier: Guest['membershipTier'] = tierRoll > 0.92 ? 'PLATINUM' : tierRoll > 0.78 ? 'GOLD' : tierRoll > 0.55 ? 'SILVER' : 'STANDARD';
    guests.push({
      id: `gst-${String(i).padStart(3, '0')}`,
      organizationId: 'org-ntrip-demo',
      fullName: name,
      preferredName: name.split(' ').slice(-1)[0],
      preferredLanguage: nat === 'JP' ? 'ja' : nat === 'CN' ? 'zh' : nat === 'VN' ? 'vi' : 'en',
      nationality: nat,
      email: `guest${i}@example-demo.local`,
      phone: `+84 000 ${String(100 + (i % 899)).padStart(3, '0')} ${String(100 + ((i * 7) % 899)).padStart(3, '0')}`,
      travelPreferences: pick(rng, ['Công tác', 'Nghỉ dưỡng gia đình', 'Cặp đôi', 'Du lịch tự túc']),
      roomPreferences: pick(rng, ['Tầng cao, yên tĩnh', 'Gần thang máy', 'Ban công hướng biển', 'Phòng không hút thuốc']),
      membershipTier,
      totalStays: Math.floor(rng() * 6),
      totalSpentVnd: 0,
      marketingConsent: rng() > 0.35,
      notes: i % 11 === 0 ? 'Khách quen, ưu tiên nhận phòng sớm nếu có.' : '',
    });
  }

  // 42 Service Products including ROAR Coffee demonstration examples
  const serviceSeed: Array<[string, string, ServiceItem['category'], string, number, number]> = [
    ['ROAR-DRIP', 'ROAR Coffee Drip Bag', 'COFFEE', 'Hộp 5 gói', 65000, 125000],
    ['ROAR-INST', 'ROAR Instant Coffee', 'COFFEE', 'Hộp', 48000, 95000],
    ['ROAR-ESP', 'ROAR Espresso', 'COFFEE', 'Ly', 18000, 55000],
    ['ROAR-GOLD', 'ROAR Espresso Gold', 'COFFEE', 'Gói 250g', 135000, 245000],
    ['ROAR-RES', 'ROAR Signature Reserve', 'COFFEE', 'Hộp quà', 290000, 490000],
    ['MN-WTR', 'Nước suối khoáng 500ml', 'WATER', 'Chai', 6000, 25000],
    ['MN-SPK', 'Nước khoáng có ga', 'WATER', 'Chai', 15000, 45000],
    ['MN-COLA', 'Coca-Cola Lon 330ml', 'SOFT_DRINKS', 'Lon', 9000, 30000],
    ['MN-SODA', 'Soda chanh muối', 'SOFT_DRINKS', 'Ly', 10000, 40000],
    ['MN-BEER', 'Bia thủ công địa phương', 'MINIBAR', 'Chai', 28000, 75000],
    ['MN-NUT', 'Hạt điều rang muối', 'MINIBAR', 'Gói', 25000, 65000],
    ['MN-CHOC', 'Socola đen Việt Nam', 'MINIBAR', 'Thanh', 30000, 80000],
    ['MN-CHIP', 'Khoai tây chiên', 'MINIBAR', 'Lon', 18000, 50000],
    ['MN-TEA', 'Trà Oolong Bảo Lộc', 'COFFEE', 'Hộp', 55000, 120000],
    ['MN-JUICE', 'Nước cam tươi ép', 'SOFT_DRINKS', 'Ly', 18000, 60000],
    ['FB-BF1', 'Buffet sáng tiêu chuẩn', 'BREAKFAST', 'Suất', 85000, 180000],
    ['FB-BF2', 'Bữa sáng Á - Âu gọi món', 'BREAKFAST', 'Suất', 70000, 150000],
    ['FB-DIN1', 'Set ăn tối hải sản (2 khách)', 'RESTAURANT', 'Set', 380000, 790000],
    ['FB-DIN2', 'BBQ sân vườn gia đình', 'RESTAURANT', 'Set', 520000, 1050000],
    ['FB-ROOM', 'Cơm chiên dương châu (Room service)', 'RESTAURANT', 'Phần', 45000, 120000],
    ['FB-PHO', 'Phở bò đặc biệt', 'RESTAURANT', 'Tô', 42000, 110000],
    ['LD-STD', 'Giặt ủi tiêu chuẩn', 'LAUNDRY', 'Kg', 20000, 65000],
    ['LD-EXP', 'Giặt nhanh lấy trong 4h', 'LAUNDRY', 'Kg', 35000, 110000],
    ['LD-DRY', 'Giặt hấp áo vest', 'LAUNDRY', 'Bộ', 50000, 150000],
    ['TR-AP1', 'Đưa đón sân bay (Xe 4 chỗ)', 'AIRPORT_TRANSFER', 'Chuyến', 180000, 350000],
    ['TR-AP2', 'Đưa đón sân bay (Xe 7 chỗ)', 'AIRPORT_TRANSFER', 'Chuyến', 240000, 450000],
    ['TR-AP3', 'Đưa đón sân bay (Limousine 9 chỗ)', 'AIRPORT_TRANSFER', 'Chuyến', 550000, 950000],
    ['TR-MB1', 'Thuê xe máy tay ga / ngày', 'MOTORBIKE_RENTAL', 'Ngày', 80000, 160000],
    ['TR-MB2', 'Thuê xe máy số / ngày', 'MOTORBIKE_RENTAL', 'Ngày', 65000, 130000],
    ['TR-CAR', 'Thuê xe tự lái 4 chỗ / ngày', 'CAR_RENTAL', 'Ngày', 650000, 1100000],
    ['TR-DRV', 'Thuê xe có tài xế nửa ngày', 'CAR_RENTAL', 'Ca 4h', 450000, 850000],
    ['TU-CTY', 'City tour nửa ngày', 'TOUR', 'Khách', 260000, 490000],
    ['TU-ISL', 'Tour đảo & lặn ngắm san hô', 'TOUR', 'Khách', 480000, 890000],
    ['TU-CLD', 'Tour săn mây buổi sáng', 'TOUR', 'Khách', 220000, 420000],
    ['SP-MAS1', 'Massage body 60 phút', 'SPA', 'Suất', 180000, 450000],
    ['SP-MAS2', 'Massage đá nóng 90 phút', 'SPA', 'Suất', 260000, 680000],
    ['SP-FT', 'Ngâm chân thảo dược', 'SPA', 'Suất', 80000, 220000],
    ['RM-EXB', 'Giường phụ (Extra bed)', 'EXTRA_BED', 'Đêm', 120000, 350000],
    ['RM-LCO', 'Trả phòng muộn (đến 18:00)', 'LATE_CHECKOUT', 'Lần', 0, 450000],
    ['RM-ECI', 'Nhận phòng sớm (từ 09:00)', 'EARLY_CHECKIN', 'Lần', 0, 350000],
    ['OT-DEC', 'Trang trí sinh nhật / kỷ niệm', 'OTHER', 'Gói', 180000, 450000],
    ['OT-FLW', 'Bó hoa tươi chào mừng', 'OTHER', 'Bó', 150000, 350000],
  ];

  const services: ServiceItem[] = serviceSeed.map(([sku, name, category, unit, costVnd, sellingPriceVnd], idx) => ({
    id: `srv-${String(idx + 1).padStart(2, '0')}`,
    sku,
    name,
    category,
    unit,
    costVnd,
    sellingPriceVnd,
    trackInventory: category === 'MINIBAR' || category === 'WATER' || category === 'SOFT_DRINKS' || category === 'COFFEE',
    stockQty: 40 + (idx % 60),
    active: true,
  }));

  // 20 Suppliers
  const supplierCategories = ['Đồ uống & Cà phê', 'Giặt ủi', 'Nội thất & Vật tư', 'Bảo trì điện lạnh', 'Vận chuyển', 'Thực phẩm tươi', 'Phần mềm & Internet', 'Vệ sinh công nghiệp'];
  const suppliers: Supplier[] = Array.from({ length: 20 }, (_, i) => ({
    id: `sup-${String(i + 1).padStart(2, '0')}`,
    organizationId: 'org-ntrip-demo',
    name: i === 0 ? 'ROAR Coffee Roastery (Demo)' : `Nhà cung cấp Demo ${supplierCategories[i % supplierCategories.length]} ${i + 1}`,
    category: supplierCategories[i % supplierCategories.length],
    contactPerson: `${pick(rng, lastNames)} ${pick(rng, firstNames)}`,
    phone: `028 9900 ${String(1000 + i)}`,
    email: `supplier${i + 1}@demo.local`,
    paymentTerms: i % 2 === 0 ? 'Net 30' : 'Net 15',
    active: true,
  }));

  // 12 Channel configurations
  const channels: ChannelConfig[] = [
    { id: 'ch-ntrip', source: 'NTRIP', name: 'NTrip Marketplace', status: 'DEMO_CONNECTED', commissionRate: 10, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-direct', source: 'DIRECT_WEBSITE', name: 'Direct Website', status: 'CONNECTED', commissionRate: 0, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-booking', source: 'BOOKING_COM', name: 'Booking.com', status: 'DEMO_CONNECTED', commissionRate: 15, lastSyncAt: nowIso, issuesCount: 1, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-agoda', source: 'AGODA', name: 'Agoda', status: 'DEMO_CONNECTED', commissionRate: 16, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-airbnb', source: 'AIRBNB', name: 'Airbnb', status: 'DEMO_CONNECTED', commissionRate: 14, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: false },
    { id: 'ch-traveloka', source: 'TRAVELOKA', name: 'Traveloka', status: 'DEMO_CONNECTED', commissionRate: 15, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-expedia', source: 'EXPEDIA', name: 'Expedia', status: 'PENDING', commissionRate: 18, lastSyncAt: addDaysIso(referenceDate, -2) + 'T10:00:00Z', issuesCount: 1, autoSyncInventory: false, autoSyncRates: false },
    { id: 'ch-trip', source: 'TRIP_COM', name: 'Trip.com', status: 'DEMO_CONNECTED', commissionRate: 15, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-agent', source: 'TRAVEL_AGENT', name: 'Travel Agents', status: 'CONNECTED', commissionRate: 12, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: false, autoSyncRates: false },
    { id: 'ch-corp', source: 'CORPORATE', name: 'Corporate Accounts', status: 'CONNECTED', commissionRate: 5, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: false, autoSyncRates: false },
    { id: 'ch-walkin', source: 'WALK_IN', name: 'Walk-in / Front Desk', status: 'CONNECTED', commissionRate: 0, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: true, autoSyncRates: true },
    { id: 'ch-zalo', source: 'ZALO', name: 'Facebook / Zalo OA', status: 'DEMO_CONNECTED', commissionRate: 0, lastSyncAt: nowIso, issuesCount: 0, autoSyncInventory: false, autoSyncRates: false },
  ];

  // Generate 540+ non-overlapping reservations using a per-room slot scheduler!
  const reservations: Reservation[] = [];
  const sourceWeights: BookingSource[] = [
    'NTRIP', 'NTRIP', 'NTRIP', 'DIRECT_WEBSITE', 'DIRECT_WEBSITE', 'BOOKING_COM', 'BOOKING_COM',
    'AGODA', 'AIRBNB', 'TRAVELOKA', 'TRIP_COM', 'WALK_IN', 'PHONE', 'ZALO', 'CORPORATE', 'TRAVEL_AGENT',
  ];

  let resSeq = 1;
  const rtById = new Map(roomTypes.map((r) => [r.id, r]));

  for (const room of physicalRooms) {
    const rt = rtById.get(room.roomTypeId)!;
    // Place 3 to 4 non-overlapping stays per physical room across [-38 days, +24 days]
    let cursor = -38 + Math.floor(rng() * 5);
    let stayCount = 0;

    while (cursor < 20 && stayCount < 4) {
      const length = 1 + Math.floor(rng() * 4); // 1 to 4 nights
      const arrival = addDaysIso(referenceDate, cursor);
      const departure = addDaysIso(referenceDate, cursor + length);
      const nights = diffNights(arrival, departure);

      // Force some arrivals/departures/in-house on referenceDate
      let status: Reservation['status'];
      if (departure < referenceDate) {
        status = rng() < 0.08 ? 'CANCELLED' : 'CHECKED_OUT';
      } else if (arrival < referenceDate && departure > referenceDate) {
        status = 'CHECKED_IN';
      } else if (arrival === referenceDate) {
        status = rng() < 0.6 ? 'CONFIRMED' : 'PENDING';
      } else if (departure === referenceDate) {
        status = 'CHECKED_IN';
      } else {
        const r = rng();
        status = r < 0.08 ? 'CANCELLED' : r < 0.14 ? 'PENDING' : 'CONFIRMED';
      }

      const guest = guests[(resSeq * 3 + Math.floor(rng() * 10)) % guests.length];
      const source = pick(rng, sourceWeights);
      const nightlyRate = rt.basePriceVnd;
      const roomSubtotal = nightlyRate * nights;
      const discount = rng() < 0.18 ? Math.round(roomSubtotal * 0.08) : 0;
      const tax = Math.round((roomSubtotal - discount) * 0.08);
      const serviceFee = Math.round((roomSubtotal - discount) * 0.05);

      const serviceLines: Reservation['serviceLines'] = [];
      if (status === 'CHECKED_OUT' || status === 'CHECKED_IN') {
        if (rng() < 0.55) {
          const sItem = pick(rng, services);
          const qty = 1 + Math.floor(rng() * 2);
          serviceLines.push({
            id: `sl-${resSeq}-1`,
            serviceId: sItem.id,
            name: sItem.name,
            category: sItem.category,
            quantity: qty,
            unitPriceVnd: sItem.sellingPriceVnd,
            totalVnd: sItem.sellingPriceVnd * qty,
            recordedAt: arrival + 'T16:30:00Z',
          });
        }
      }
      const servicesTotal = serviceLines.reduce((acc, s) => acc + s.totalVnd, 0);
      const totalAmount = roomSubtotal - discount + tax + serviceFee + servicesTotal;
      const requiredDeposit = Math.round(totalAmount * 0.3);

      let receivedAmount = 0;
      let paymentStatus: Reservation['paymentStatus'] = 'UNPAID';
      if (status === 'CHECKED_OUT') {
        receivedAmount = rng() < 0.92 ? totalAmount : Math.round(totalAmount * 0.6);
        paymentStatus = receivedAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID';
      } else if (status === 'CHECKED_IN') {
        receivedAmount = rng() < 0.4 ? totalAmount : requiredDeposit;
        paymentStatus = receivedAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID';
      } else if (status === 'CONFIRMED') {
        receivedAmount = rng() < 0.5 ? requiredDeposit : rng() < 0.25 ? totalAmount : 0;
        paymentStatus = receivedAmount >= totalAmount ? 'PAID' : receivedAmount > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
      } else if (status === 'CANCELLED') {
        receivedAmount = 0;
        paymentStatus = 'UNPAID';
      }

      const payments: Reservation['payments'] = receivedAmount > 0 ? [
        {
          id: `pay-${resSeq}-1`,
          amountVnd: receivedAmount,
          originalAmount: receivedAmount,
          originalCurrency: 'VND',
          exchangeRate: 1,
          method: source === 'BOOKING_COM' || source === 'AGODA' ? 'OTA_COLLECT' : pick(rng, ['BANK_TRANSFER', 'CREDIT_CARD', 'CASH'] as const),
          type: receivedAmount >= totalAmount ? 'PAYMENT' : 'DEPOSIT',
          recordedAt: arrival + 'T14:15:00Z',
          recordedBy: 'Lê Bảo Ngọc',
          note: 'Demo payment record',
        },
      ] : [];

      const refundableSec = rt.areaSqm >= 100 ? 2000000 : 0;

      reservations.push({
        id: `res-${String(resSeq).padStart(4, '0')}`,
        reservationNumber: `NTP-${referenceDate.slice(2, 4)}${referenceDate.slice(5, 7)}-${String(resSeq).padStart(4, '0')}`,
        externalRef: source === 'NTRIP' ? `NTRIP-EXT-${10000 + resSeq}` : source === 'BOOKING_COM' ? `BDC-${50000 + resSeq}` : undefined,
        organizationId: 'org-ntrip-demo',
        companyId: room.companyId,
        propertyId: room.propertyId,
        roomTypeId: room.roomTypeId,
        physicalRoomId: room.id,
        isGroupBooking: stayCount === 1 && resSeq % 27 === 0,
        groupName: stayCount === 1 && resSeq % 27 === 0 ? 'Đoàn Công Tác Demo' : undefined,
        source,
        guestId: guest.id,
        guestName: guest.fullName,
        guestEmail: guest.email,
        guestPhone: guest.phone,
        guestNationality: guest.nationality,
        arrivalDate: arrival,
        departureDate: departure,
        expectedArrivalTime: '14:00',
        adults: Math.min(rt.maxAdults, 1 + Math.floor(rng() * 2)),
        children: rng() < 0.25 ? 1 : 0,
        nights,
        ratePlanId: `rp-${room.roomTypeId}-std`,
        nightlyRateVnd: nightlyRate,
        roomSubtotalVnd: roomSubtotal,
        extraGuestFeeVnd: 0,
        discountVnd: discount,
        taxVnd: tax,
        serviceFeeVnd: serviceFee,
        servicesTotalVnd: servicesTotal,
        totalAmountVnd: totalAmount,
        requiredDepositVnd: requiredDeposit,
        receivedAmountVnd: receivedAmount,
        refundableSecurityDepositVnd: refundableSec,
        outstandingBalanceVnd: Math.max(0, totalAmount - receivedAmount),
        paymentStatus,
        status,
        guestRequests: rng() < 0.3 ? pick(rng, ['Nhận phòng sớm nếu có thể', 'Thêm 2 gối mềm', 'Phòng yên tĩnh tầng cao']) : '',
        internalNotes: '',
        serviceLines,
        payments,
        timeline: [
          {
            id: `evt-${resSeq}-1`,
            timestamp: addDaysIso(arrival, -3) + 'T09:00:00Z',
            actorName: source === 'NTRIP' ? 'NTrip Marketplace' : 'System Demo',
            type: 'CREATED',
            description: `Đặt phòng tạo từ nguồn ${source}`,
          },
        ],
        createdBy: 'System Demo',
        createdAt: addDaysIso(arrival, -3) + 'T09:00:00Z',
        updatedAt: nowIso,
      });

      if (status !== 'CANCELLED') {
        guest.totalSpentVnd += totalAmount;
        if (status === 'CHECKED_OUT') {
          guest.lastVisitDate = departure;
        }
      }

      if (status === 'CHECKED_IN') {
        room.occupancyStatus = 'OCCUPIED';
        room.housekeepingStatus = rng() < 0.35 ? 'DIRTY' : 'CLEAN';
      }

      resSeq++;
      stayCount++;
      cursor += length + 2 + Math.floor(rng() * 9); // Guaranteed gap >= 2 days between stays on same room
    }
  }

  // Mark a few vacant rooms dirty/cleaning/inspection for front-desk demo realism
  let dirtyCount = 0;
  for (const room of physicalRooms) {
    if (room.occupancyStatus === 'VACANT') {
      if (dirtyCount < 14) {
        room.housekeepingStatus = 'DIRTY';
        dirtyCount++;
      } else if (dirtyCount < 22) {
        room.housekeepingStatus = 'CLEANING';
        dirtyCount++;
      } else if (dirtyCount < 28) {
        room.housekeepingStatus = 'INSPECTION';
        dirtyCount++;
      } else {
        room.housekeepingStatus = 'INSPECTED';
      }
    }
  }

  // 32 Maintenance tickets + explicit inventory blocks on rooms with no active conflict
  const maintCategories: MaintenanceCategory[] = [
    'AIR_CONDITIONING', 'PLUMBING', 'ELECTRICAL', 'FURNITURE', 'SMART_LOCK', 'INTERNET', 'WATER', 'APPLIANCES',
  ];
  const maintenanceTickets: MaintenanceTicket[] = [];
  const inventoryBlocks: InventoryBlock[] = [];
  const occupiedRoomIds = new Set(
    reservations
      .filter((r) => r.status === 'CHECKED_IN' || (r.status === 'CONFIRMED' && r.arrivalDate <= addDaysIso(referenceDate, 2) && r.departureDate > referenceDate))
      .map((r) => r.physicalRoomId)
      .filter(Boolean)
  );

  for (let i = 1; i <= 32; i++) {
    const room = physicalRooms[(i * 5) % physicalRooms.length];
    const cat = pick(rng, maintCategories);
    const isCompleted = i > 14;
    const shouldBlock = !isCompleted && i <= 5 && !occupiedRoomIds.has(room.id);
    const blockId = shouldBlock ? `blk-${i}` : undefined;

    maintenanceTickets.push({
      id: `mt-${String(i).padStart(3, '0')}`,
      ticketNumber: `MNT-${String(i).padStart(4, '0')}`,
      companyId: room.companyId,
      propertyId: room.propertyId,
      roomId: room.id,
      areaName: `Phòng ${room.roomNumber}`,
      category: cat,
      priority: i <= 6 ? 'URGENT' : i <= 14 ? 'HIGH' : 'NORMAL',
      description: `Kiểm tra và khắc phục sự cố ${cat.toLowerCase().replace('_', ' ')} tại phòng ${room.roomNumber}.`,
      assignedToName: 'Kỹ thuật viên (Demo)',
      estimatedCostVnd: 250000 + (i % 6) * 200000,
      actualCostVnd: isCompleted ? 220000 + (i % 6) * 180000 : 0,
      reportedAt: addDaysIso(referenceDate, -(i % 15)) + 'T10:00:00Z',
      dueDate: addDaysIso(referenceDate, i % 5),
      completedAt: isCompleted ? addDaysIso(referenceDate, -(i % 4)) + 'T15:00:00Z' : undefined,
      status: isCompleted ? 'CLOSED' : i <= 6 ? 'IN_PROGRESS' : 'OPEN',
      inventoryBlockId: blockId,
      blockStartDate: shouldBlock ? referenceDate : undefined,
      blockEndDate: shouldBlock ? addDaysIso(referenceDate, 3) : undefined,
    });

    if (shouldBlock && blockId) {
      room.operationalStatus = 'OUT_OF_ORDER';
      room.activeMaintenanceTicketId = `mt-${String(i).padStart(3, '0')}`;
      inventoryBlocks.push({
        id: blockId,
        companyId: room.companyId,
        propertyId: room.propertyId,
        roomId: room.id,
        startDate: referenceDate,
        endDate: addDaysIso(referenceDate, 3),
        reason: 'MAINTENANCE',
        maintenanceTicketId: `mt-${String(i).padStart(3, '0')}`,
        note: `Tạm khóa do phiếu bảo trì MNT-${String(i).padStart(4, '0')}`,
        active: true,
        createdAt: nowIso,
      });
    }
  }

  // 115 Housekeeping tasks
  const hkTasks: HousekeepingTask[] = [];
  const hkStaff = employees.filter((e) => e.roleCode === 'R11' || e.roleCode === 'R10');
  for (let i = 1; i <= 115; i++) {
    const room = physicalRooms[(i * 3) % physicalRooms.length];
    const assignee = hkStaff[i % hkStaff.length];
    const status: HousekeepingTask['status'] =
      i <= 18 ? 'PENDING' : i <= 32 ? 'ASSIGNED' : i <= 44 ? 'IN_PROGRESS' : i <= 54 ? 'INSPECTION' : 'APPROVED';
    hkTasks.push({
      id: `hk-${String(i).padStart(3, '0')}`,
      companyId: room.companyId,
      propertyId: room.propertyId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      taskType: pick(rng, ['DEPARTURE_CLEANING', 'STAYOVER_CLEANING', 'DEEP_CLEANING', 'LINEN_REPLACEMENT', 'MINIBAR_REPLENISHMENT'] as const),
      priority: i <= 12 ? 'HIGH' : 'NORMAL',
      assignedToId: assignee.id,
      assignedToName: assignee.fullName,
      status,
      dueDate: i <= 45 ? referenceDate : addDaysIso(referenceDate, -(i % 10)),
      completedAt: status === 'APPROVED' || status === 'INSPECTION' ? nowIso : undefined,
      inspectionResult: status === 'APPROVED' ? 'PASSED' : undefined,
      checklist: [
        { id: 'c1', label: 'Thay ga giường & vỏ gối', done: status === 'APPROVED' || status === 'INSPECTION' },
        { id: 'c2', label: 'Vệ sinh phòng tắm & bổ sung amenities', done: status === 'APPROVED' || status === 'INSPECTION' },
        { id: 'c3', label: 'Kiểm tra minibar & cà phê ROAR', done: status === 'APPROVED' },
        { id: 'c4', label: 'Hút bụi sàn & lau kính', done: status === 'APPROVED' },
      ],
      notes: '',
    });
  }

  // 215+ Financial Transactions (Receipts from stays + operating expenses)
  const transactions: FinancialTransaction[] = [];
  const expCats: ExpenseCategory[] = [
    'PROPERTY_RENT', 'ELECTRICITY', 'WATER', 'INTERNET', 'STAFF', 'CLEANING', 'LAUNDRY',
    'MAINTENANCE', 'CONSUMABLES', 'MARKETING', 'OTA_COMMISSION', 'SOFTWARE',
  ];

  // 120 receipts linked to reservations
  let txIdx = 1;
  for (const res of reservations.filter((r) => r.receivedAmountVnd > 0).slice(0, 125)) {
    transactions.push({
      id: `tx-${String(txIdx).padStart(4, '0')}`,
      organizationId: 'org-ntrip-demo',
      companyId: res.companyId,
      propertyId: res.propertyId,
      department: 'Front Desk',
      type: 'RECEIPT',
      category: 'ROOM_REVENUE',
      reference: res.reservationNumber,
      reservationId: res.id,
      amountVnd: res.receivedAmountVnd,
      originalAmount: res.receivedAmountVnd,
      originalCurrency: 'VND',
      exchangeRate: 1,
      paymentMethod: res.source === 'BOOKING_COM' || res.source === 'AGODA' ? 'OTA_SETTLEMENT' : 'BANK_TRANSFER',
      transactionDate: res.arrivalDate <= referenceDate ? res.arrivalDate : referenceDate,
      status: 'PAID',
      approvalState: 'APPROVED',
      notes: `Thu tiền đặt phòng ${res.reservationNumber}`,
      createdBy: 'Lê Bảo Ngọc',
      createdAt: res.createdAt,
    });
    txIdx++;
  }

  // 95 expense records
  for (let i = 1; i <= 95; i++) {
    const prop = properties[i % properties.length];
    const cat = expCats[i % expCats.length];
    const isDueSoon = i <= 12;
    const txDate = isDueSoon ? addDaysIso(referenceDate, i % 7) : addDaysIso(referenceDate, -(i % 35));
    const amount =
      cat === 'PROPERTY_RENT' ? 45000000 :
      cat === 'STAFF' ? 28000000 :
      cat === 'ELECTRICITY' ? 14500000 :
      cat === 'OTA_COMMISSION' ? 8500000 :
      cat === 'MARKETING' ? 6500000 :
      1800000 + (i % 7) * 950000;

    transactions.push({
      id: `tx-${String(txIdx).padStart(4, '0')}`,
      organizationId: 'org-ntrip-demo',
      companyId: prop.companyId,
      propertyId: prop.id,
      department: cat === 'STAFF' ? 'HR' : cat === 'MARKETING' ? 'Sales' : 'Operations',
      type: 'EXPENSE',
      category: cat,
      reference: `CHI-${String(i).padStart(4, '0')}`,
      amountVnd: amount,
      originalAmount: amount,
      originalCurrency: 'VND',
      exchangeRate: 1,
      paymentMethod: 'BANK_TRANSFER',
      transactionDate: txDate,
      dueDate: isDueSoon ? txDate : undefined,
      status: isDueSoon ? (i <= 3 ? 'OVERDUE' : 'PENDING') : 'PAID',
      approvalState: isDueSoon ? 'PENDING' : 'APPROVED',
      notes: `Chi phí ${cat.toLowerCase().replace('_', ' ')} - ${prop.name}`,
      createdBy: 'Võ Quang Minh',
      createdAt: txDate + 'T09:00:00Z',
    });
    txIdx++;
  }

  // 20 Recurring Expense Schedules
  const recurringExpenses: RecurringExpenseSchedule[] = Array.from({ length: 20 }, (_, i) => {
    const prop = properties[i % properties.length];
    const cat = expCats[i % expCats.length];
    return {
      id: `rec-${String(i + 1).padStart(2, '0')}`,
      companyId: prop.companyId,
      propertyId: prop.id,
      name: `${cat.replace('_', ' ')} — ${prop.code}`,
      category: cat,
      amountVnd: cat === 'PROPERTY_RENT' ? 45000000 : cat === 'STAFF' ? 25000000 : 3500000 + (i % 5) * 2000000,
      frequency: i % 5 === 0 ? 'QUARTERLY' : 'MONTHLY',
      nextDueDate: addDaysIso(referenceDate, (i % 10) + 1),
      vendorName: suppliers[i % suppliers.length].name,
      active: true,
    };
  });

  // 105 Notifications & Audit logs
  const notifications: AppNotification[] = [];
  for (let i = 1; i <= 55; i++) {
    const prop = properties[i % properties.length];
    const types: AppNotification['type'][] = [
      'NEW_RESERVATION', 'GUEST_ARRIVAL', 'CLEANING_REQUIRED', 'EXPENSE_DUE', 'CONTRACT_EXPIRING', 'MAINTENANCE_ISSUE', 'PAYMENT_RECEIVED',
    ];
    const t = types[i % types.length];
    notifications.push({
      id: `ntf-${String(i).padStart(3, '0')}`,
      organizationId: 'org-ntrip-demo',
      companyId: prop.companyId,
      propertyId: prop.id,
      type: t,
      title:
        t === 'NEW_RESERVATION' ? `Đặt phòng mới tại ${prop.code}` :
        t === 'GUEST_ARRIVAL' ? `Khách nhận phòng hôm nay (${prop.code})` :
        t === 'CLEANING_REQUIRED' ? `Cần vệ sinh phòng tại ${prop.name}` :
        t === 'EXPENSE_DUE' ? `Khoản chi sắp đến hạn (${prop.code})` :
        t === 'CONTRACT_EXPIRING' ? `Hợp đồng chủ sở hữu sắp hết hạn` :
        t === 'MAINTENANCE_ISSUE' ? `Phiếu bảo trì mới cần xử lý` :
        `Thanh toán mới đã ghi nhận`,
      message: `Thông báo vận hành mô phỏng #${i} cho ${prop.name}.`,
      link: t === 'CLEANING_REQUIRED' ? '/housekeeping' : t === 'EXPENSE_DUE' ? '/expenses' : t === 'CONTRACT_EXPIRING' ? '/contracts' : t === 'MAINTENANCE_ISSUE' ? '/maintenance' : '/operations',
      read: i > 14,
      priority: i <= 8 ? 'HIGH' : 'NORMAL',
      createdAt: addDaysIso(referenceDate, -(i % 7)) + 'T08:30:00Z',
    });
  }

  const auditLogs: AuditLog[] = Array.from({ length: 55 }, (_, i) => {
    const prop = properties[i % properties.length];
    return {
      id: `aud-${String(i + 1).padStart(3, '0')}`,
      timestamp: addDaysIso(referenceDate, -(i % 10)) + 'T11:00:00Z',
      userId: 'emp-demo-owner',
      userName: i % 2 === 0 ? 'Nguyễn Hoàng Long' : 'Lê Bảo Ngọc',
      userRole: i % 2 === 0 ? 'R02' : 'R09',
      companyId: prop.companyId,
      propertyId: prop.id,
      entityType: i % 3 === 0 ? 'RESERVATION' : i % 3 === 1 ? 'ROOM' : 'EXPENSE',
      entityId: `ENT-${100 + i}`,
      action: i % 4 === 0 ? 'CREATE' : i % 4 === 1 ? 'STATUS_CHANGE' : i % 4 === 2 ? 'PAYMENT' : 'UPDATE',
      summary: `Cập nhật bản ghi vận hành tại ${prop.name}`,
    };
  });

  const syncLogs: IntegrationSyncLog[] = [
    { id: 'syn-01', timestamp: nowIso, channel: 'NTRIP', propertyId: 'prop-01', externalRef: 'NTRIP-SYNC-101', operation: 'syncInventory', requestId: 'REQ-1001', result: 'SUCCESS', message: 'Đồng bộ tồn kho 35 phòng thành công (Demo).', retryCount: 0 },
    { id: 'syn-02', timestamp: nowIso, channel: 'NTRIP', propertyId: 'prop-02', externalRef: 'NTRIP-SYNC-102', operation: 'syncRates', requestId: 'REQ-1002', result: 'SUCCESS', message: 'Cập nhật bảng giá 3 hạng phòng thành công (Demo).', retryCount: 0 },
    { id: 'syn-03', timestamp: addDaysIso(referenceDate, -1) + 'T15:00:00Z', channel: 'BOOKING_COM', propertyId: 'prop-03', externalRef: 'BDC-DUP-889', operation: 'createReservation', requestId: 'REQ-1003', result: 'DUPLICATE', message: 'Sự kiện đặt phòng trùng lặp đã được bỏ qua an toàn.', retryCount: 0 },
    { id: 'syn-04', timestamp: addDaysIso(referenceDate, -1) + 'T18:20:00Z', channel: 'EXPEDIA', propertyId: 'prop-05', externalRef: 'EXP-MAP-09', operation: 'syncRates', requestId: 'REQ-1004', result: 'ERROR', message: 'Thiếu mapping hạng phòng VL-4BR (giả lập lỗi đồng bộ).', retryCount: 2 },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    initializedAt: nowIso,
    organizations,
    companies,
    brands,
    owners,
    managementAgreements,
    properties,
    buildings,
    roomTypes,
    physicalRooms,
    beds,
    guests,
    reservations,
    inventoryBlocks,
    holds: [],
    housekeepingTasks: hkTasks,
    maintenanceTickets,
    ratePlans,
    services,
    suppliers,
    transactions,
    recurringExpenses,
    channels,
    syncLogs,
    employees,
    notifications,
    auditLogs,
    currentPlanCode: 'PREMIUM',
  };
}
