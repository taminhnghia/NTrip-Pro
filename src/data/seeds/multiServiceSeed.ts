import type { DemoDatabase } from '../../types/domain';
import type {
  BusinessUnit,
  CustomerPackageWallet,
  IndustryTemplateDef,
  MultiServiceBooking,
  MultiServiceDatabase,
  MultiServiceVenue,
  PackageCreditTransaction,
  ServiceCompatibilityRule,
  ServicePackageDefinition,
  SharedPhysicalResource,
  UniversalService,
} from '../../types/multiService';
import { generatePrepTasksForBooking } from '../../services/multiServiceOrchestrationService';

export const MULTI_SERVICE_MIGRATION_VERSION = 500;

export const INDUSTRY_TEMPLATES_19: IndustryTemplateDef[] = [
  { code: 'SPA_WELLNESS', nameVi: 'Spa & Trị liệu', nameEn: 'Spa & Wellness', defaultUnitNames: ['Body Massage', 'Facial', 'Sauna'], sampleServices: ['Body Massage', 'Aroma Sauna'], supportsParallel: true },
  { code: 'BEAUTY_CENTER', nameVi: 'Trung tâm làm đẹp', nameEn: 'Beauty Center', defaultUnitNames: ['Facial', 'Hair Washing', 'Nail', 'Cosmetics'], sampleServices: ['Hydro Facial', 'Herbal Hair Wash'], supportsParallel: true },
  { code: 'HAIR_SALON', nameVi: 'Salon tóc', nameEn: 'Hair Salon', defaultUnitNames: ['Hair Styling', 'Hair Washing'], sampleServices: ['Cut & Style', 'Keratin Treatment'], supportsParallel: true },
  { code: 'NAIL_SALON', nameVi: 'Tiệm nail', nameEn: 'Nail Salon', defaultUnitNames: ['Manicure', 'Pedicure'], sampleServices: ['Gel Manicure', 'Spa Pedicure'], supportsParallel: true },
  { code: 'COFFEE_SHOP', nameVi: 'Cà phê & Đồ uống', nameEn: 'Coffee Shop', defaultUnitNames: ['Espresso Bar', 'Roastery'], sampleServices: ['Salted Coffee', 'Cold Brew Flight'], supportsParallel: true },
  { code: 'RESTAURANT', nameVi: 'Nhà hàng & Ẩm thực', nameEn: 'Restaurant', defaultUnitNames: ['Main Dining', 'VIP Rooms', 'Events'], sampleServices: ['Tasting Set Menu', 'VIP Room Dining'], supportsParallel: true },
  { code: 'HOTEL', nameVi: 'Khách sạn', nameEn: 'Hotel', defaultUnitNames: ['Rooms', 'Spa', 'Lobby Cafe', 'Rental Desk'], sampleServices: ['Room + Spa Combo', 'Late Checkout'], supportsParallel: true },
  { code: 'RESORT', nameVi: 'Resort nghỉ dưỡng', nameEn: 'Resort', defaultUnitNames: ['Villas', 'Spa', 'Pool Bar', 'Tours'], sampleServices: ['Couple Retreat', 'Sunset Cruise'], supportsParallel: true },
  { code: 'HOMESTAY', nameVi: 'Homestay', nameEn: 'Homestay', defaultUnitNames: ['Stay', 'Local Kitchen', 'Motorbikes'], sampleServices: ['Stay + Scooter', 'BBQ Dinner'], supportsParallel: true },
  { code: 'CAMPING', nameVi: 'Cắm trại & Glamping', nameEn: 'Camping', defaultUnitNames: ['Tents', 'Campfire Dining', 'Gear'], sampleServices: ['Glamping Tent', 'Campfire BBQ'], supportsParallel: true },
  { code: 'COWORKING', nameVi: 'Không gian làm việc', nameEn: 'Coworking', defaultUnitNames: ['Hot Desk', 'Meeting Room', 'Cafe'], sampleServices: ['Private Pod', 'Boardroom 2h'], supportsParallel: true },
  { code: 'PHOTOGRAPHY_STUDIO', nameVi: 'Studio chụp ảnh', nameEn: 'Photography Studio', defaultUnitNames: ['Set Rooms', 'Makeup', 'Wardrobe'], sampleServices: ['Concept Shoot', 'Editorial Makeup'], supportsParallel: false },
  { code: 'SPORTS_CENTER', nameVi: 'Trung tâm thể thao', nameEn: 'Sports Center', defaultUnitNames: ['Pickleball Courts', 'Gym', 'Recovery Sauna'], sampleServices: ['Court 60m', 'Ice Bath Recovery'], supportsParallel: true },
  { code: 'ENTERTAINMENT_CENTER', nameVi: 'Trung tâm giải trí', nameEn: 'Entertainment Center', defaultUnitNames: ['Karaoke', 'Lounge', 'F&B'], sampleServices: ['VIP Karaoke Room', 'Drink Tower'], supportsParallel: true },
  { code: 'PET_CARE', nameVi: 'Chăm sóc thú cưng', nameEn: 'Pet Care', defaultUnitNames: ['Grooming', 'Pet Hotel', 'Vet Check'], sampleServices: ['Full Grooming', 'Daycare Boarding'], supportsParallel: false },
  { code: 'AGRICULTURAL_EXPERIENCE', nameVi: 'Trải nghiệm nông trại', nameEn: 'Agricultural Experience', defaultUnitNames: ['Farm Tour', 'Harvesting', 'Cafe'], sampleServices: ['Coffee Farm Walk', 'Roasting Class'], supportsParallel: false },
  { code: 'WORKSHOP', nameVi: 'Workshop & Đào tạo', nameEn: 'Workshop', defaultUnitNames: ['Studio', 'Materials Bar'], sampleServices: ['Pottery Class', 'Perfume Blending'], supportsParallel: false },
  { code: 'EVENT_VENUE', nameVi: 'Trung tâm sự kiện', nameEn: 'Event Venue', defaultUnitNames: ['Banquet Hall', 'Decoration', 'Catering'], sampleServices: ['Gala Setup', 'Set Menu 30p'], supportsParallel: true },
  { code: 'VEHICLE_EQUIPMENT_RENTAL', nameVi: 'Thuê xe & Thiết bị', nameEn: 'Vehicle & Equipment Rental', defaultUnitNames: ['Fleet Desk', 'Gear Store'], sampleServices: ['Scooter 24h', 'Camping Kit'], supportsParallel: true },
];

export function generateMultiServiceSeed(baseDb: DemoDatabase): MultiServiceDatabase {
  const now = '2026-12-22T02:00:00.000Z';
  const companyId = baseDb.properties[0]?.companyId ?? 'comp-01';

  const venues: MultiServiceVenue[] = [
    {
      id: 'msv-lotus',
      organizationId: 'grp-01',
      companyId,
      branchId: 'br-dalat-01',
      name: 'Serene Lotus Beauty & Wellness Center',
      city: 'Đà Lạt',
      address: '18 Trần Hưng Đạo, Đà Lạt',
      openTime: '08:00',
      closeTime: '22:00',
      timeZone: 'Asia/Ho_Chi_Minh',
      taxPercent: 8,
      published: true,
      description: 'Flagship multi-department beauty, herbal hair wash, massage, nail, sauna, retail & wellness beverage center in Đà Lạt.',
      activeTemplates: ['BEAUTY_CENTER', 'SPA_WELLNESS', 'HAIR_SALON', 'NAIL_SALON', 'COFFEE_SHOP'],
      businessUnitIds: ['bu-facial', 'bu-wash', 'bu-hair', 'bu-body', 'bu-foot', 'bu-nail', 'bu-sauna', 'bu-retail', 'bu-bev'],
      active: true,
    },
    {
      id: 'msv-hotel',
      organizationId: 'grp-01',
      companyId,
      branchId: 'br-danang-01',
      name: 'NTrip Coastal Hotel, Dining & Event Complex',
      city: 'Đà Nẵng',
      address: '88 Võ Nguyên Giáp, Đà Nẵng',
      openTime: '07:00',
      closeTime: '23:00',
      timeZone: 'Asia/Ho_Chi_Minh',
      taxPercent: 10,
      published: true,
      description: 'Coastal hotel combining private VIP dining, floral event decoration, ocean spa, and concierge mobility services.',
      activeTemplates: ['HOTEL', 'RESTAURANT', 'EVENT_VENUE', 'SPA_WELLNESS', 'VEHICLE_EQUIPMENT_RENTAL'],
      businessUnitIds: ['bu-dining', 'bu-event', 'bu-hotel-spa'],
      active: true,
    },
  ];

  const businessUnits: BusinessUnit[] = [
    { id: 'bu-facial', venueId: 'msv-lotus', code: 'FACIAL', name: 'Facial Treatment', templateCode: 'BEAUTY_CENTER', openTime: '08:00', closeTime: '21:30', capacity: 4, defaultPrepMinutes: 10, defaultCleanMinutes: 10, commissionPercent: 12, active: true },
    { id: 'bu-wash', venueId: 'msv-lotus', code: 'WASH', name: 'Hair Washing (Gội đầu dưỡng sinh)', templateCode: 'HAIR_SALON', openTime: '08:00', closeTime: '22:00', capacity: 4, defaultPrepMinutes: 5, defaultCleanMinutes: 5, commissionPercent: 10, active: true },
    { id: 'bu-hair', venueId: 'msv-lotus', code: 'HAIR', name: 'Hair Salon', templateCode: 'HAIR_SALON', openTime: '09:00', closeTime: '21:00', capacity: 5, defaultPrepMinutes: 5, defaultCleanMinutes: 10, commissionPercent: 15, active: true },
    { id: 'bu-body', venueId: 'msv-lotus', code: 'BODY', name: 'Body Massage', templateCode: 'SPA_WELLNESS', openTime: '08:00', closeTime: '22:00', capacity: 4, defaultPrepMinutes: 10, defaultCleanMinutes: 15, commissionPercent: 14, active: true },
    { id: 'bu-foot', venueId: 'msv-lotus', code: 'FOOT', name: 'Foot Massage', templateCode: 'SPA_WELLNESS', openTime: '08:00', closeTime: '22:00', capacity: 6, defaultPrepMinutes: 5, defaultCleanMinutes: 5, commissionPercent: 12, active: true },
    { id: 'bu-nail', venueId: 'msv-lotus', code: 'NAIL', name: 'Nail Department', templateCode: 'NAIL_SALON', openTime: '09:00', closeTime: '21:00', capacity: 6, defaultPrepMinutes: 5, defaultCleanMinutes: 5, commissionPercent: 12, active: true },
    { id: 'bu-sauna', venueId: 'msv-lotus', code: 'SAUNA', name: 'Herbal Sauna', templateCode: 'SPA_WELLNESS', openTime: '08:00', closeTime: '21:30', capacity: 4, defaultPrepMinutes: 10, defaultCleanMinutes: 10, commissionPercent: 8, active: true },
    { id: 'bu-retail', venueId: 'msv-lotus', code: 'RETAIL', name: 'Cosmetic Retail', templateCode: 'BEAUTY_CENTER', openTime: '08:00', closeTime: '22:00', capacity: 10, defaultPrepMinutes: 0, defaultCleanMinutes: 0, commissionPercent: 8, active: true },
    { id: 'bu-bev', venueId: 'msv-lotus', code: 'BEV', name: 'Wellness Beverage Counter', templateCode: 'COFFEE_SHOP', openTime: '08:00', closeTime: '22:00', capacity: 12, defaultPrepMinutes: 0, defaultCleanMinutes: 0, commissionPercent: 5, active: true },
    { id: 'bu-dining', venueId: 'msv-hotel', code: 'DINING', name: 'VIP Dining & Set Menus', templateCode: 'RESTAURANT', openTime: '07:00', closeTime: '23:00', capacity: 20, defaultPrepMinutes: 15, defaultCleanMinutes: 15, commissionPercent: 5, active: true },
    { id: 'bu-event', venueId: 'msv-hotel', code: 'EVENT', name: 'Event Decoration & Hosting', templateCode: 'EVENT_VENUE', openTime: '08:00', closeTime: '23:00', capacity: 5, defaultPrepMinutes: 30, defaultCleanMinutes: 30, commissionPercent: 10, active: true },
    { id: 'bu-hotel-spa', venueId: 'msv-hotel', code: 'HSPA', name: 'Ocean Breeze Spa', templateCode: 'SPA_WELLNESS', openTime: '09:00', closeTime: '22:00', capacity: 6, defaultPrepMinutes: 10, defaultCleanMinutes: 10, commissionPercent: 12, active: true },
  ];

  const services: UniversalService[] = [
    {
      id: 'srv-wash', code: 'HW-01', venueId: 'msv-lotus', businessUnitId: 'bu-wash', category: 'Hair Care',
      name: 'Herbal Hair Washing (Gội đầu dưỡng sinh)', description: 'Warm herbal scalp cleanse, acupressure & neck relaxation.',
      imageSeedKey: 'spa-hair-wash', standardDurationMinutes: 45, minDurationMinutes: 30, maxDurationMinutes: 60,
      prepMinutes: 5, cleanMinutes: 5, basePriceVnd: 220000,
      variants: [{ id: 'v-w-45', name: 'Standard 45m', durationMinutes: 45, priceVnd: 220000 }, { id: 'v-w-60', name: 'Deluxe 60m', durationMinutes: 60, priceVnd: 290000 }],
      addons: [{ id: 'ad-serum', name: 'Scalp Tonic Serum', extraMinutes: 5, priceVnd: 65000 }],
      resourceReq: { staffCount: 1, requiredQualifications: ['HAIR_WASH'], bedCount: 1 },
      maxParticipants: 4, allowParallelDefault: false, cancellationPolicy: 'Free before 2h', bookingPolicy: 'Confirm 30m prior',
      commissionType: 'PERCENT', commissionValue: 10,
      consumables: [{ skuId: 'c-shampoo', skuName: 'Herbal Shampoo', quantity: 20, unit: 'ml', unitCostVnd: 350 }, { skuId: 'c-cond', skuName: 'Conditioner', quantity: 15, unit: 'ml', unitCostVnd: 400 }],
      active: true,
    },
    {
      id: 'srv-facial', code: 'FC-01', venueId: 'msv-lotus', businessUnitId: 'bu-facial', category: 'Facial',
      name: 'Hydro Glow Facial Treatment', description: 'Deep cleanse, ultrasonic extraction, serum infusion & LED mask.',
      imageSeedKey: 'spa-facial', standardDurationMinutes: 60, minDurationMinutes: 45, maxDurationMinutes: 90,
      prepMinutes: 10, cleanMinutes: 10, basePriceVnd: 650000,
      variants: [{ id: 'v-f-60', name: 'Glow 60m', durationMinutes: 60, priceVnd: 650000 }, { id: 'v-f-90', name: 'Recovery 90m', durationMinutes: 90, priceVnd: 890000 }],
      addons: [{ id: 'ad-eye', name: 'Collagen Eye Mask', extraMinutes: 10, priceVnd: 120000 }],
      resourceReq: { staffCount: 1, requiredQualifications: ['FACIAL'], roomType: 'FACIAL_ROOM', bedCount: 1, equipmentCategory: 'FACIAL_MACHINE', equipmentCount: 1 },
      maxParticipants: 2, allowParallelDefault: false, cancellationPolicy: 'Free before 4h', bookingPolicy: 'Deposit 20%',
      commissionType: 'PERCENT', commissionValue: 12,
      consumables: [{ skuId: 'c-cleanser', skuName: 'Facial Cleanser', quantity: 10, unit: 'ml', unitCostVnd: 1200 }, { skuId: 'c-mask', skuName: 'Hydra Mask', quantity: 1, unit: 'pcs', unitCostVnd: 45000 }, { skuId: 'c-towel', skuName: 'Disposable Towel', quantity: 2, unit: 'pcs', unitCostVnd: 4000 }],
      active: true,
    },
    {
      id: 'srv-body', code: 'BM-01', venueId: 'msv-lotus', businessUnitId: 'bu-body', category: 'Massage',
      name: 'Signature Aroma Body Massage', description: 'Full-body essential oil therapy to release deep tension.',
      imageSeedKey: 'spa-body-massage', standardDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120,
      prepMinutes: 10, cleanMinutes: 10, basePriceVnd: 580000,
      variants: [{ id: 'v-b-60', name: '60 Minutes', durationMinutes: 60, priceVnd: 580000 }, { id: 'v-b-90', name: '90 Minutes', durationMinutes: 90, priceVnd: 820000 }],
      addons: [{ id: 'ad-stone', name: 'Hot Volcanic Stones', extraMinutes: 15, priceVnd: 150000 }],
      resourceReq: { staffCount: 1, requiredQualifications: ['MASSAGE'], roomType: 'MASSAGE_ROOM', bedCount: 1 },
      maxParticipants: 4, allowParallelDefault: false, cancellationPolicy: 'Free before 3h', bookingPolicy: 'Deposit 20%',
      commissionType: 'PERCENT', commissionValue: 14,
      consumables: [{ skuId: 'c-oil', skuName: 'Essential Aroma Oil', quantity: 15, unit: 'ml', unitCostVnd: 1800 }],
      active: true,
    },
    {
      id: 'srv-couple', code: 'CM-01', venueId: 'msv-lotus', businessUnitId: 'bu-body', category: 'Massage',
      name: 'Couple Aroma Massage Suite', description: 'Private suite with 2 therapists, 2 beds & herbal foot soak.',
      imageSeedKey: 'spa-couple', standardDurationMinutes: 90, minDurationMinutes: 60, maxDurationMinutes: 120,
      prepMinutes: 10, cleanMinutes: 15, basePriceVnd: 1450000,
      variants: [{ id: 'v-cp-90', name: '90m Suite', durationMinutes: 90, priceVnd: 1450000 }],
      addons: [{ id: 'ad-tea', name: 'Herbal Tea & Fruit', extraMinutes: 0, priceVnd: 120000 }],
      resourceReq: { staffCount: 2, requiredQualifications: ['MASSAGE'], roomType: 'COUPLE_ROOM', bedCount: 2 },
      maxParticipants: 2, allowParallelDefault: false, cancellationPolicy: 'Free before 6h', bookingPolicy: 'Deposit 30%',
      commissionType: 'PERCENT', commissionValue: 15,
      consumables: [{ skuId: 'c-oil', skuName: 'Essential Aroma Oil', quantity: 30, unit: 'ml', unitCostVnd: 1800 }],
      active: true,
    },
    {
      id: 'srv-mani', code: 'NL-MANI', venueId: 'msv-lotus', businessUnitId: 'bu-nail', category: 'Nail',
      name: 'Gel Manicure', description: 'Cuticle care, shaping, and long-wear gel color.',
      imageSeedKey: 'nail-mani', standardDurationMinutes: 45, minDurationMinutes: 30, maxDurationMinutes: 60,
      prepMinutes: 5, cleanMinutes: 5, basePriceVnd: 260000,
      variants: [{ id: 'v-m-gel', name: 'Classic Gel', durationMinutes: 45, priceVnd: 260000 }],
      addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['NAIL'] },
      maxParticipants: 4, allowParallelDefault: true, cancellationPolicy: 'Free before 2h', bookingPolicy: 'Instant confirm',
      commissionType: 'FIXED', commissionValue: 40000, consumables: [], active: true,
    },
    {
      id: 'srv-pedi', code: 'NL-PEDI', venueId: 'msv-lotus', businessUnitId: 'bu-nail', category: 'Nail',
      name: 'Spa Pedicure', description: 'Warm mineral soak, exfoliation, polish & heel balm.',
      imageSeedKey: 'nail-pedi', standardDurationMinutes: 45, minDurationMinutes: 30, maxDurationMinutes: 60,
      prepMinutes: 5, cleanMinutes: 5, basePriceVnd: 290000,
      variants: [{ id: 'v-p-gel', name: 'Spa Gel', durationMinutes: 45, priceVnd: 290000 }],
      addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['NAIL'] },
      maxParticipants: 4, allowParallelDefault: true, cancellationPolicy: 'Free before 2h', bookingPolicy: 'Instant confirm',
      commissionType: 'FIXED', commissionValue: 45000, consumables: [], active: true,
    },
    {
      id: 'srv-foot', code: 'FM-01', venueId: 'msv-lotus', businessUnitId: 'bu-foot', category: 'Massage',
      name: 'Reflexology Foot Massage', description: 'Soothing pressure-point foot and calf therapy.',
      imageSeedKey: 'spa-foot', standardDurationMinutes: 45, minDurationMinutes: 30, maxDurationMinutes: 60,
      prepMinutes: 5, cleanMinutes: 5, basePriceVnd: 280000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['MASSAGE'] },
      maxParticipants: 6, allowParallelDefault: true, cancellationPolicy: 'Free before 2h', bookingPolicy: 'Instant confirm',
      commissionType: 'PERCENT', commissionValue: 12, consumables: [], active: true,
    },
    {
      id: 'srv-sauna', code: 'SN-01', venueId: 'msv-lotus', businessUnitId: 'bu-sauna', category: 'Wellness',
      name: 'Herbal Steam & Sauna Session', description: 'Eucalyptus steam room & Himalayan salt sauna.',
      imageSeedKey: 'spa-sauna', standardDurationMinutes: 30, minDurationMinutes: 30, maxDurationMinutes: 45,
      prepMinutes: 5, cleanMinutes: 10, basePriceVnd: 190000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['SAUNA'], roomType: 'SAUNA_ROOM' },
      maxParticipants: 4, allowParallelDefault: false, cancellationPolicy: 'Free before 1h', bookingPolicy: 'Instant confirm',
      commissionType: 'FIXED', commissionValue: 20000, consumables: [], active: true,
    },
    {
      id: 'srv-hair-style', code: 'HR-01', venueId: 'msv-lotus', businessUnitId: 'bu-hair', category: 'Hair Care',
      name: 'Salon Cut & Blow-Dry', description: 'Consultation, precision cut & thermal styling.',
      imageSeedKey: 'hair-salon', standardDurationMinutes: 50, minDurationMinutes: 40, maxDurationMinutes: 75,
      prepMinutes: 5, cleanMinutes: 5, basePriceVnd: 350000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['HAIR_STYLE'] },
      maxParticipants: 3, allowParallelDefault: false, cancellationPolicy: 'Free before 2h', bookingPolicy: 'Instant confirm',
      commissionType: 'PERCENT', commissionValue: 15, consumables: [], active: true,
    },
    {
      id: 'srv-vip-room', code: 'VIP-DR', venueId: 'msv-hotel', businessUnitId: 'bu-dining', category: 'VIP Dining',
      name: 'VIP Private Dining Room', description: 'Reserved soundproof dining room for up to 12 guests.',
      imageSeedKey: 'vip-dining', standardDurationMinutes: 120, minDurationMinutes: 90, maxDurationMinutes: 240,
      prepMinutes: 15, cleanMinutes: 15, basePriceVnd: 1500000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['HOSPITALITY'], roomType: 'VIP_ROOM' },
      maxParticipants: 12, allowParallelDefault: true, cancellationPolicy: 'Free before 24h', bookingPolicy: 'Deposit 30%',
      commissionType: 'PERCENT', commissionValue: 5, consumables: [], active: true,
    },
    {
      id: 'srv-set-menu', code: 'SET-01', venueId: 'msv-hotel', businessUnitId: 'bu-dining', category: 'VIP Dining',
      name: 'Coastal Tasting Set Menu', description: '5-course Vietnamese seafood tasting experience.',
      imageSeedKey: 'tasting-menu', standardDurationMinutes: 90, minDurationMinutes: 60, maxDurationMinutes: 120,
      prepMinutes: 10, cleanMinutes: 10, basePriceVnd: 2800000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['HOSPITALITY'] },
      maxParticipants: 12, allowParallelDefault: true, cancellationPolicy: 'Free before 12h', bookingPolicy: 'Pre-order',
      commissionType: 'PERCENT', commissionValue: 5, consumables: [], active: true,
    },
    {
      id: 'srv-event-decor', code: 'EV-DEC', venueId: 'msv-hotel', businessUnitId: 'bu-event', category: 'Events',
      name: 'Floral & Lighting Event Decoration', description: 'Custom centerpiece, warm lighting & welcome board.',
      imageSeedKey: 'event-decor', standardDurationMinutes: 60, minDurationMinutes: 45, maxDurationMinutes: 90,
      prepMinutes: 20, cleanMinutes: 20, basePriceVnd: 3200000,
      variants: [], addons: [], resourceReq: { staffCount: 1, requiredQualifications: ['EVENT'] },
      maxParticipants: 12, allowParallelDefault: false, cancellationPolicy: 'Free before 48h', bookingPolicy: 'Deposit 50%',
      commissionType: 'PERCENT', commissionValue: 10, consumables: [], active: true,
    },
  ];

  const resources: SharedPhysicalResource[] = [
    // Staff (qualified across units)
    { id: 'st-mai', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: ['bu-body', 'bu-wash'], kind: 'STAFF', name: 'Mai Anh (Senior Therapist)', resourceType: 'THERAPIST', qualifications: ['FACIAL', 'MASSAGE', 'HAIR_WASH'], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'st-lan', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-facial', 'bu-foot'], kind: 'STAFF', name: 'Ngọc Lan (Spa Specialist)', resourceType: 'THERAPIST', qualifications: ['MASSAGE', 'FACIAL', 'SAUNA'], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'st-huong', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-foot', 'bu-wash'], kind: 'STAFF', name: 'Thu Hương (Body & Wash)', resourceType: 'THERAPIST', qualifications: ['MASSAGE', 'HAIR_WASH'], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'st-vy', venueId: 'msv-lotus', homeUnitId: 'bu-nail', sharedUnitIds: ['bu-foot'], kind: 'STAFF', name: 'Thảo Vy (Nail Artist)', resourceType: 'NAIL_TECH', qualifications: ['NAIL', 'MASSAGE'], capacity: 1, openTime: '09:00', closeTime: '21:00', active: true },
    { id: 'st-linh', venueId: 'msv-lotus', homeUnitId: 'bu-nail', sharedUnitIds: ['bu-wash'], kind: 'STAFF', name: 'Khánh Linh (Nail & Wash)', resourceType: 'NAIL_TECH', qualifications: ['NAIL', 'HAIR_WASH'], capacity: 1, openTime: '09:00', closeTime: '21:00', active: true },
    { id: 'st-minh', venueId: 'msv-lotus', homeUnitId: 'bu-hair', sharedUnitIds: ['bu-wash'], kind: 'STAFF', name: 'Minh Quân (Lead Stylist)', resourceType: 'STYLIST', qualifications: ['HAIR_STYLE', 'HAIR_WASH'], capacity: 1, openTime: '09:00', closeTime: '21:00', active: true },
    { id: 'st-sauna', venueId: 'msv-lotus', homeUnitId: 'bu-sauna', sharedUnitIds: [], kind: 'STAFF', name: 'Bảo Trâm (Wellness Host)', resourceType: 'HOST', qualifications: ['SAUNA'], capacity: 1, openTime: '08:00', closeTime: '21:30', active: true },
    { id: 'st-host', venueId: 'msv-hotel', homeUnitId: 'bu-dining', sharedUnitIds: ['bu-event'], kind: 'STAFF', name: 'Quốc Bảo (Event Butler)', resourceType: 'HOST', qualifications: ['HOSPITALITY', 'EVENT'], capacity: 1, openTime: '07:00', closeTime: '23:00', active: true },
    // Rooms (shared across units where valid)
    { id: 'rm-fac-1', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: ['bu-body'], kind: 'ROOM', name: 'Facial Suite F01', resourceType: 'FACIAL_ROOM', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'rm-fac-2', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: [], kind: 'ROOM', name: 'Facial Suite F02', resourceType: 'FACIAL_ROOM', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'rm-msg-1', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: [], kind: 'ROOM', name: 'Zen Massage M01', resourceType: 'MASSAGE_ROOM', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'rm-couple-1', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-facial'], kind: 'ROOM', name: 'Couple Suite C01', resourceType: 'COUPLE_ROOM', qualifications: [], capacity: 2, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'rm-sauna-1', venueId: 'msv-lotus', homeUnitId: 'bu-sauna', sharedUnitIds: [], kind: 'ROOM', name: 'Herbal Sauna Room S01', resourceType: 'SAUNA_ROOM', qualifications: [], capacity: 4, openTime: '08:00', closeTime: '22:00', active: true },
    { id: 'rm-vip-1', venueId: 'msv-hotel', homeUnitId: 'bu-dining', sharedUnitIds: ['bu-event'], kind: 'ROOM', name: 'VIP Ocean Dining Suite', resourceType: 'VIP_ROOM', qualifications: [], capacity: 12, openTime: '07:00', closeTime: '23:00', active: true },
    // Beds (linked to actual physical rooms via parentRoomId)
    { id: 'bed-1', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: ['bu-wash', 'bu-body'], kind: 'BED', name: 'Treatment Bed B01', resourceType: 'BED', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-fac-1', active: true },
    { id: 'bed-2', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: ['bu-wash', 'bu-body'], kind: 'BED', name: 'Treatment Bed B02', resourceType: 'BED', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-fac-2', active: true },
    { id: 'bed-3', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-wash'], kind: 'BED', name: 'Treatment Bed B03', resourceType: 'BED', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-couple-1', active: true },
    { id: 'bed-4', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-wash'], kind: 'BED', name: 'Treatment Bed B04', resourceType: 'BED', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-couple-1', active: true },
    { id: 'bed-5', venueId: 'msv-lotus', homeUnitId: 'bu-body', sharedUnitIds: ['bu-wash'], kind: 'BED', name: 'Treatment Bed B05', resourceType: 'BED', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-msg-1', active: true },
    // Shared Equipment (linked to facial rooms where mounted)
    { id: 'eq-fac-1', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: ['bu-body'], kind: 'EQUIPMENT', name: 'Hydro Facial Machine HF-01', resourceType: 'FACIAL_MACHINE', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-fac-1', active: true },
    { id: 'eq-fac-2', venueId: 'msv-lotus', homeUnitId: 'bu-facial', sharedUnitIds: [], kind: 'EQUIPMENT', name: 'Hydro Facial Machine HF-02', resourceType: 'FACIAL_MACHINE', qualifications: [], capacity: 1, openTime: '08:00', closeTime: '22:00', parentRoomId: 'rm-fac-2', active: true },
  ];

  const compatibilityRules: ServiceCompatibilityRule[] = [
    { id: 'cr-1', venueId: 'msv-lotus', kind: 'CAN_RUN_PARALLEL', serviceIdA: 'srv-mani', serviceIdB: 'srv-pedi', reason: 'Manicure & Pedicure run simultaneously with 2 nail artists.', active: true },
    { id: 'cr-2', venueId: 'msv-lotus', kind: 'CAN_RUN_PARALLEL', serviceIdA: 'srv-mani', serviceIdB: 'srv-foot', reason: 'Manicure & Foot Massage compatible when 2 staff available.', active: true },
    { id: 'cr-3', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'srv-wash', serviceIdB: 'srv-hair-style', reason: 'Hair washing must precede salon styling.', active: true },
    { id: 'cr-4', venueId: 'msv-lotus', kind: 'MUST_BEFORE', serviceIdA: 'srv-sauna', serviceIdB: 'srv-body', reason: 'Warm sauna opens pores before body massage.', active: true },
    { id: 'cr-5', venueId: 'msv-lotus', kind: 'CANNOT_RUN_PARALLEL', serviceIdA: 'srv-body', serviceIdB: 'srv-facial', reason: 'Requires different body positions and dedicated rooms.', active: true },
    { id: 'cr-6', venueId: 'msv-lotus', kind: 'CANNOT_RUN_PARALLEL', serviceIdA: 'srv-sauna', serviceIdB: 'srv-mani', reason: 'High humidity ruins gel nail curing.', active: true },
    { id: 'cr-7', venueId: 'msv-lotus', kind: 'DEDICATED_ROOM', serviceIdA: 'srv-couple', serviceIdB: 'srv-couple', reason: 'Couple suite must remain private.', active: true },
    { id: 'cr-8', venueId: 'msv-lotus', kind: 'PREP_RECOVERY_INTERVAL', serviceIdA: 'srv-sauna', serviceIdB: 'srv-facial', intervalMinutes: 15, reason: '15m cool-down interval after sauna before facial.', active: true },
    { id: 'cr-9', venueId: 'msv-hotel', kind: 'MUST_BEFORE', serviceIdA: 'srv-event-decor', serviceIdB: 'srv-set-menu', reason: 'Event decoration must finish before dining service starts.', active: true },
  ];

  const packages: ServicePackageDefinition[] = [
    { id: 'pkg-fac-10', code: 'FAC-10S', venueId: 'msv-lotus', name: '10-Session Hydro Glow Facial', kind: 'MULTI_SESSION', eligibleServiceIds: ['srv-facial'], totalSessions: 10, priceVnd: 5200000, retailValueVnd: 6500000, validityDays: 365, allowSubstitutions: false, active: true },
    { id: 'pkg-lotus-5', code: 'LOTUS-5', venueId: 'msv-lotus', name: 'Lotus Full-Day 5-Service Retreat', kind: 'CUSTOM_BUNDLE', eligibleServiceIds: ['srv-sauna', 'srv-wash', 'srv-facial', 'srv-body', 'srv-mani'], totalSessions: 5, priceVnd: 1990000, retailValueVnd: 2290000, validityDays: 90, allowSubstitutions: true, active: true },
    { id: 'pkg-couple', code: 'CPL-01', venueId: 'msv-lotus', name: 'Couple Harmony Suite + Tea', kind: 'COUPLE_PACKAGE', eligibleServiceIds: ['srv-couple', 'srv-foot'], totalSessions: 2, priceVnd: 1590000, retailValueVnd: 1730000, validityDays: 60, allowSubstitutions: false, active: true },
    { id: 'pkg-nail-duo', code: 'NAIL-DUO', venueId: 'msv-lotus', name: 'Express Mani + Pedi Parallel Pack', kind: 'FIXED_BUNDLE', eligibleServiceIds: ['srv-mani', 'srv-pedi'], totalSessions: 2, priceVnd: 490000, retailValueVnd: 550000, validityDays: 30, allowSubstitutions: false, active: true },
    { id: 'pkg-family', code: 'FAM-03', venueId: 'msv-lotus', name: 'Family Weekend Wellness (3 Guests)', kind: 'FAMILY_PACKAGE', eligibleServiceIds: ['srv-wash', 'srv-body', 'srv-foot', 'srv-mani'], totalSessions: 6, priceVnd: 1650000, retailValueVnd: 1980000, validityDays: 90, allowSubstitutions: true, active: true },
    { id: 'pkg-vip-event', code: 'VIP-EV', venueId: 'msv-hotel', name: 'VIP Dining + Floral Decor Bundle', kind: 'CROSS_DEPARTMENT', eligibleServiceIds: ['srv-vip-room', 'srv-set-menu', 'srv-event-decor'], totalSessions: 3, priceVnd: 6900000, retailValueVnd: 7500000, validityDays: 60, allowSubstitutions: false, active: true },
  ];

  const packageWallets: CustomerPackageWallet[] = [
    {
      id: 'wal-01', packageId: 'pkg-fac-10', packageName: '10-Session Hydro Glow Facial',
      customerId: 'cus360-1', customerName: 'Nguyễn Minh An', totalSessions: 10, remainingSessions: 8,
      expiresAt: '2027-12-22T00:00:00.000Z', status: 'ACTIVE', createdAt: '2026-11-01T00:00:00.000Z',
    },
    {
      id: 'wal-02', packageId: 'pkg-nail-duo', packageName: 'Express Mani + Pedi Parallel Pack',
      customerId: 'cus360-2', customerName: 'Trần Hoàng Bảo', totalSessions: 2, remainingSessions: 2,
      expiresAt: '2027-01-22T00:00:00.000Z', status: 'ACTIVE', createdAt: '2026-12-18T00:00:00.000Z',
    },
  ];

  const packageTxns: PackageCreditTransaction[] = [
    { id: 'ptxn-init-1', idempotencyKey: 'idem-wal-01-buy', walletId: 'wal-01', kind: 'PURCHASE', sessionsDelta: 10, note: 'Purchased 10-session facial package', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'ptxn-init-2', idempotencyKey: 'idem-wal-01-u1', walletId: 'wal-01', kind: 'REDEEM', sessionsDelta: -1, bookingItemId: 'hist-1', note: 'Session #1 completed', createdAt: '2026-11-10T00:00:00.000Z' },
    { id: 'ptxn-init-3', idempotencyKey: 'idem-wal-01-u2', walletId: 'wal-01', kind: 'REDEEM', sessionsDelta: -1, bookingItemId: 'hist-2', note: 'Session #2 completed', createdAt: '2026-12-01T00:00:00.000Z' },
  ];

  const bookings: MultiServiceBooking[] = [
    {
      id: 'msb-01',
      bookingNumber: 'MSB-2026-001',
      venueId: 'msv-lotus',
      ownerName: 'Nguyễn Minh An',
      ownerPhone: '0901234567',
      executionMode: 'SEQUENTIAL',
      optimizationMode: 'SAME_EMPLOYEE_WHEN_POSSIBLE',
      participants: [{ id: 'p-a', name: 'Nguyễn Minh An' }],
      items: [
        {
          id: 'sbi-01-1', parentBookingId: 'msb-01', serviceId: 'srv-wash', serviceName: 'Herbal Hair Washing',
          businessUnitId: 'bu-wash', participantId: 'p-a', participantName: 'Nguyễn Minh An', addonIds: [],
          startAt: '2026-12-22T09:00:00.000Z', endAt: '2026-12-22T09:45:00.000Z',
          prepStartAt: '2026-12-22T08:55:00.000Z', cleanEndAt: '2026-12-22T09:50:00.000Z',
          durationMinutes: 45, waitBeforeMinutes: 0, assignedStaffIds: ['st-mai'], assignedBedIds: ['bed-1'], assignedEquipmentIds: [],
          priceSnapshotVnd: 220000, discountAllocatedVnd: 0, netPriceVnd: 220000,
          preparationStatus: 'DONE', fulfillmentStatus: 'IN_PROGRESS', cancellationPolicy: 'Free before 2h', consumablesDeducted: false,
        },
        {
          id: 'sbi-01-2', parentBookingId: 'msb-01', serviceId: 'srv-facial', serviceName: 'Hydro Glow Facial Treatment',
          businessUnitId: 'bu-facial', participantId: 'p-a', participantName: 'Nguyễn Minh An', addonIds: [],
          startAt: '2026-12-22T09:45:00.000Z', endAt: '2026-12-22T10:45:00.000Z',
          prepStartAt: '2026-12-22T09:35:00.000Z', cleanEndAt: '2026-12-22T10:55:00.000Z',
          durationMinutes: 60, waitBeforeMinutes: 0, assignedStaffIds: ['st-mai'], assignedRoomId: 'rm-fac-1', assignedBedIds: ['bed-1'], assignedEquipmentIds: ['eq-fac-1'],
          priceSnapshotVnd: 650000, discountAllocatedVnd: 0, netPriceVnd: 650000,
          preparationStatus: 'PENDING', fulfillmentStatus: 'SCHEDULED', cancellationPolicy: 'Free before 4h', consumablesDeducted: false,
        },
        {
          id: 'sbi-01-3', parentBookingId: 'msb-01', serviceId: 'srv-body', serviceName: 'Signature Aroma Body Massage',
          businessUnitId: 'bu-body', participantId: 'p-a', participantName: 'Nguyễn Minh An', addonIds: [],
          startAt: '2026-12-22T10:45:00.000Z', endAt: '2026-12-22T11:45:00.000Z',
          prepStartAt: '2026-12-22T10:35:00.000Z', cleanEndAt: '2026-12-22T11:55:00.000Z',
          durationMinutes: 60, waitBeforeMinutes: 0, assignedStaffIds: ['st-lan'], assignedRoomId: 'rm-msg-1', assignedBedIds: ['bed-3'], assignedEquipmentIds: [],
          priceSnapshotVnd: 580000, discountAllocatedVnd: 0, netPriceVnd: 580000,
          preparationStatus: 'PENDING', fulfillmentStatus: 'SCHEDULED', cancellationPolicy: 'Free before 3h', consumablesDeducted: false,
        },
      ],
      retailAddons: [],
      subtotalVnd: 1450000,
      packageDiscountVnd: 0,
      voucherDiscountVnd: 0,
      netTotalVnd: 1450000,
      depositRequiredVnd: 300000,
      depositCollectedVnd: 300000,
      paidAmountVnd: 0,
      billingSplitMode: 'UNIFIED',
      status: 'IN_VISIT',
      visitSession: {
        id: 'vs-01', bookingId: 'msb-01', arrivedAt: '2026-12-22T08:55:00.000Z', currentUnitId: 'bu-wash', status: 'IN_SERVICE',
        events: [{ id: 'ev-1', at: '2026-12-22T08:55:00.000Z', kind: 'INFO', message: 'Guest checked in for 3-service sequential itinerary.' }],
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'msb-02',
      bookingNumber: 'MSB-2026-002',
      venueId: 'msv-lotus',
      ownerName: 'Trần Gia Hân',
      ownerPhone: '0912345678',
      executionMode: 'PARALLEL',
      optimizationMode: 'SHORTEST_TOTAL_DURATION',
      participants: [{ id: 'p-han', name: 'Trần Gia Hân' }],
      items: [
        {
          id: 'sbi-02-1', parentBookingId: 'msb-02', serviceId: 'srv-mani', serviceName: 'Gel Manicure',
          businessUnitId: 'bu-nail', participantId: 'p-han', participantName: 'Trần Gia Hân', addonIds: [],
          startAt: '2026-12-22T10:00:00.000Z', endAt: '2026-12-22T10:45:00.000Z',
          prepStartAt: '2026-12-22T09:55:00.000Z', cleanEndAt: '2026-12-22T10:50:00.000Z',
          durationMinutes: 45, waitBeforeMinutes: 0, assignedStaffIds: ['st-vy'], assignedBedIds: [], assignedEquipmentIds: [],
          priceSnapshotVnd: 260000, discountAllocatedVnd: 0, netPriceVnd: 260000,
          preparationStatus: 'PENDING', fulfillmentStatus: 'SCHEDULED', cancellationPolicy: 'Free before 2h', consumablesDeducted: false,
        },
        {
          id: 'sbi-02-2', parentBookingId: 'msb-02', serviceId: 'srv-pedi', serviceName: 'Spa Pedicure',
          businessUnitId: 'bu-nail', participantId: 'p-han', participantName: 'Trần Gia Hân', addonIds: [],
          startAt: '2026-12-22T10:00:00.000Z', endAt: '2026-12-22T10:45:00.000Z',
          prepStartAt: '2026-12-22T09:55:00.000Z', cleanEndAt: '2026-12-22T10:50:00.000Z',
          durationMinutes: 45, waitBeforeMinutes: 0, assignedStaffIds: ['st-linh'], assignedBedIds: [], assignedEquipmentIds: [],
          priceSnapshotVnd: 290000, discountAllocatedVnd: 0, netPriceVnd: 290000,
          preparationStatus: 'PENDING', fulfillmentStatus: 'SCHEDULED', cancellationPolicy: 'Free before 2h', consumablesDeducted: false,
        },
      ],
      retailAddons: [],
      subtotalVnd: 550000,
      packageDiscountVnd: 0,
      voucherDiscountVnd: 0,
      netTotalVnd: 550000,
      depositRequiredVnd: 100000,
      depositCollectedVnd: 100000,
      paidAmountVnd: 0,
      billingSplitMode: 'UNIFIED',
      status: 'CONFIRMED',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const prepTasks = bookings.flatMap((b) => generatePrepTasksForBooking(b));

  return {
    migrationVersion: MULTI_SERVICE_MIGRATION_VERSION,
    venues,
    businessUnits,
    services,
    resources,
    compatibilityRules,
    packages,
    packageWallets,
    packageTxns,
    bookings,
    prepTasks,
    commissionLedger: [],
    consumableLogs: [],
    maintenanceAndLeave: [],
    stateAuditLog: [],
    walkInQueue: [
      {
        id: 'wi-01',
        venueId: 'msv-lotus',
        customerName: 'Phạm Khánh Vy',
        customerPhone: '0933445566',
        requestedServiceIds: ['srv-mani', 'srv-pedi'],
        channel: 'WALK_IN',
        partySize: 1,
        estimatedWaitMinutes: 15,
        status: 'WAITING',
        notes: 'Prefers parallel nail artists if available.',
        joinedAt: now,
        updatedAt: now,
      },
    ],
    notifications: [],
    cartItems: [],
    checkoutOrders: [],
    journal: [],
    storefrontPublishedIds: ['msv-lotus', 'msv-hotel'],
  };
}

/**
 * Non-destructive migration to version 500.
 * Preserves existing user-created bookings, wallets, packages, commissions, and logs.
 */
export function applyMultiServiceMigration(db: DemoDatabase): DemoDatabase {
  if (db.multiService && db.multiService.migrationVersion === MULTI_SERVICE_MIGRATION_VERSION) {
    return db;
  }
  if (!db.multiService) {
    return {
      ...db,
      multiService: generateMultiServiceSeed(db),
    };
  }
  const existing = db.multiService;
  return {
    ...db,
    multiService: {
      ...existing,
      migrationVersion: MULTI_SERVICE_MIGRATION_VERSION,
      venues: existing.venues.map((v) => ({
        ...v,
        timeZone: v.timeZone ?? 'Asia/Ho_Chi_Minh',
        taxPercent: v.taxPercent ?? 8,
        published: v.published ?? true,
      })),
      maintenanceAndLeave: existing.maintenanceAndLeave ?? [],
      stateAuditLog: existing.stateAuditLog ?? [],
      walkInQueue: existing.walkInQueue ?? [],
      notifications: existing.notifications ?? [],
      cartItems: existing.cartItems ?? [],
      checkoutOrders: existing.checkoutOrders ?? [],
      journal: existing.journal ?? [],
      storefrontPublishedIds: existing.storefrontPublishedIds ?? existing.venues.map((v) => v.id),
    },
  };
}
