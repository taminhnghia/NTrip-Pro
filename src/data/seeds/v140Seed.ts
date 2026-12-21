import { HERO_ASSETS } from '../../config/brand';
import type { DemoDatabase } from '../../types/domain';
import type {
  BusinessCapability,
  DamageDisputeRecord,
  ExtendedVehicleCategory,
  ExtendedVehicleStatus,
  FleetOwner,
  FleetOwnershipType,
  FleetVehicleRecord,
  FolioPaymentEntry,
  GuestFolioCharge,
  HospitalityServiceCode,
  HospitalityV14Database,
  MobilityRentalRecord,
  OwnerRevenueModel,
  OwnerSettlement,
  PartnerSettlementRecord,
  PropertyServiceConfiguration,
  RentalPricingRule,
  RevenueSharingRule,
  ServiceOperatingUnit,
  ServiceProviderRelationship,
  VehicleExpense,
  VehicleMaintenanceRecord,
  VehicleManagementAgreement,
} from '../../types/v14';
import { calculateFlexibleRentalPricing } from '../../services/rentalPricingService';
import { calculateOwnerSettlement } from '../../services/settlementService';

export const V140_MIGRATION_VERSION = 140;

export const HOSPITALITY_CAPABILITIES: BusinessCapability[] = [
  { code: 'ACCOMMODATION', nameVi: 'Lưu trú', nameEn: 'Accommodation', defaultOwnership: 'OWNED', description: 'Rooms, villas, apartments, and stays.' },
  { code: 'MOTORBIKE_RENTAL', nameVi: 'Thuê xe máy', nameEn: 'Motorbike rental', defaultOwnership: 'HYBRID', description: 'Scooters, manual and premium motorbikes.' },
  { code: 'BICYCLE_RENTAL', nameVi: 'Thuê xe đạp', nameEn: 'Bicycle rental', defaultOwnership: 'OWNED', description: 'City bicycles and e-bicycles.' },
  { code: 'ELECTRIC_VEHICLE_RENTAL', nameVi: 'Thuê xe điện', nameEn: 'Electric vehicle rental', defaultOwnership: 'HYBRID', description: 'Electric motorbikes and eco-mobility.' },
  { code: 'SELF_DRIVE_CAR', nameVi: 'Ô tô tự lái', nameEn: 'Self-drive car rental', defaultOwnership: 'PARTNER', description: 'Compact sedans, SUVs, and MPVs.' },
  { code: 'CHAUFFEUR_CAR', nameVi: 'Xe có tài xế', nameEn: 'Chauffeur car', defaultOwnership: 'PARTNER', description: 'Private driver cars and minivans.' },
  { code: 'AIRPORT_TRANSFER', nameVi: 'Đưa đón sân bay', nameEn: 'Airport transfer', defaultOwnership: 'HYBRID', description: 'Scheduled airport pickups and drop-offs.' },
  { code: 'LOCAL_TRANSPORT', nameVi: 'Di chuyển nội vùng', nameEn: 'Local transport', defaultOwnership: 'PARTNER', description: 'Point-to-point shuttle and transfers.' },
  { code: 'LOCAL_TOUR', nameVi: 'Tour địa phương', nameEn: 'Local tours', defaultOwnership: 'PARTNER', description: 'Guided day tours and cultural trips.' },
  { code: 'RESTAURANT', nameVi: 'Nhà hàng / F&B', nameEn: 'Restaurant & Dining', defaultOwnership: 'OWNED', description: 'Breakfast, in-room dining, and tables.' },
  { code: 'COFFEE_SHOP', nameVi: 'Quán cà phê', nameEn: 'Coffee shop', defaultOwnership: 'OWNED', description: 'Specialty coffee and beverages.' },
  { code: 'MINIBAR', nameVi: 'Minibar', nameEn: 'Minibar', defaultOwnership: 'OWNED', description: 'In-room snacks and refreshments.' },
  { code: 'LAUNDRY', nameVi: 'Giặt ủi', nameEn: 'Laundry', defaultOwnership: 'MANAGED', description: 'Express and standard laundry.' },
  { code: 'SPA_WELLNESS', nameVi: 'Spa & chăm sóc sức khỏe', nameEn: 'Spa & Wellness', defaultOwnership: 'HYBRID', description: 'Massage, sauna, and treatments.' },
  { code: 'ATTRACTION_TICKET', nameVi: 'Vé tham quan', nameEn: 'Attraction tickets', defaultOwnership: 'PARTNER', description: 'Parks, museums, and event passes.' },
  { code: 'WORKSHOP', nameVi: 'Workshop & trải nghiệm', nameEn: 'Workshops', defaultOwnership: 'PARTNER', description: 'Craft classes and cultural sessions.' },
  { code: 'SPORTS', nameVi: 'Thể thao', nameEn: 'Sports & Fitness', defaultOwnership: 'OWNED', description: 'Courts, gym, and kayak equipment.' },
  { code: 'TRAVEL_EQUIPMENT', nameVi: 'Thiết bị du lịch', nameEn: 'Travel equipment', defaultOwnership: 'OWNED', description: 'Helmets, strollers, camping gear.' },
];

const SHOWCASE_CITY_LABELS = [
  'HCMC Hotel',
  'Da Lat Homestay',
  'Phu Quoc Resort',
  'Vung Tau Villa',
  'Da Nang Hotel',
  'Hoi An Homestay',
];

const MOTO_MODELS = [
  { brand: 'Honda', model: 'Vision 110', category: 'SCOOTER' as ExtendedVehicleCategory, transmission: 'AUTOMATIC' as const, daily: 150_000, hourly: 35_000, deposit: 1_000_000 },
  { brand: 'Honda', model: 'Air Blade 125', category: 'SCOOTER' as ExtendedVehicleCategory, transmission: 'AUTOMATIC' as const, daily: 180_000, hourly: 40_000, deposit: 1_500_000 },
  { brand: 'Honda', model: 'Lead 125', category: 'SCOOTER' as ExtendedVehicleCategory, transmission: 'AUTOMATIC' as const, daily: 170_000, hourly: 38_000, deposit: 1_200_000 },
  { brand: 'Yamaha', model: 'NVX 155', category: 'PREMIUM_MOTORBIKE' as ExtendedVehicleCategory, transmission: 'AUTOMATIC' as const, daily: 260_000, hourly: 55_000, deposit: 2_000_000 },
  { brand: 'Honda', model: 'SH Mode 125', category: 'PREMIUM_MOTORBIKE' as ExtendedVehicleCategory, transmission: 'AUTOMATIC' as const, daily: 280_000, hourly: 60_000, deposit: 2_500_000 },
  { brand: 'Honda', model: 'Wave Alpha 110', category: 'MANUAL_MOTORBIKE' as ExtendedVehicleCategory, transmission: 'SEMI_AUTO' as const, daily: 120_000, hourly: 25_000, deposit: 800_000 },
  { brand: 'Yamaha', model: 'Sirius FI', category: 'MANUAL_MOTORBIKE' as ExtendedVehicleCategory, transmission: 'SEMI_AUTO' as const, daily: 130_000, hourly: 28_000, deposit: 800_000 },
  { brand: 'Yamaha', model: 'PG-1 115', category: 'MANUAL_MOTORBIKE' as ExtendedVehicleCategory, transmission: 'SEMI_AUTO' as const, daily: 220_000, hourly: 45_000, deposit: 1_500_000 },
];

const BICYCLE_MODELS = [
  { brand: 'Giant', model: 'Escape 3 City', category: 'BICYCLE' as ExtendedVehicleCategory, fuelType: 'HUMAN' as const, daily: 80_000, hourly: 20_000, deposit: 300_000 },
  { brand: 'Trek', model: 'FX 1 Stagger', category: 'BICYCLE' as ExtendedVehicleCategory, fuelType: 'HUMAN' as const, daily: 90_000, hourly: 22_000, deposit: 300_000 },
  { brand: 'Asama', model: 'Hoi An Vintage', category: 'BICYCLE' as ExtendedVehicleCategory, fuelType: 'HUMAN' as const, daily: 60_000, hourly: 15_000, deposit: 200_000 },
  { brand: 'ADO', model: 'A20F Folding E-Bike', category: 'E_BICYCLE' as ExtendedVehicleCategory, fuelType: 'ELECTRIC' as const, daily: 160_000, hourly: 35_000, deposit: 800_000 },
];

const EV_MODELS = [
  { brand: 'VinFast', model: 'Klara S', category: 'ELECTRIC_MOTORBIKE' as ExtendedVehicleCategory, daily: 190_000, hourly: 40_000, deposit: 1_200_000 },
  { brand: 'VinFast', model: 'Feliz S', category: 'ELECTRIC_MOTORBIKE' as ExtendedVehicleCategory, daily: 170_000, hourly: 35_000, deposit: 1_000_000 },
  { brand: 'Dat Bike', model: 'Weaver++', category: 'ELECTRIC_MOTORBIKE' as ExtendedVehicleCategory, daily: 290_000, hourly: 65_000, deposit: 2_000_000 },
];

const CAR_MODELS = [
  { brand: 'Toyota', model: 'Vios G 1.5', category: 'SELF_DRIVE_CAR' as ExtendedVehicleCategory, seats: 5, daily: 850_000, hourly: 150_000, deposit: 5_000_000 },
  { brand: 'Mazda', model: 'CX-5 Luxury', category: 'SUV' as ExtendedVehicleCategory, seats: 5, daily: 1_250_000, hourly: 220_000, deposit: 8_000_000 },
  { brand: 'Mitsubishi', model: 'Xpander Cross', category: 'MPV' as ExtendedVehicleCategory, seats: 7, daily: 1_100_000, hourly: 200_000, deposit: 7_000_000 },
  { brand: 'Hyundai', model: 'Solati Limousine', category: 'MINIVAN' as ExtendedVehicleCategory, seats: 12, daily: 2_400_000, hourly: 420_000, deposit: 10_000_000 },
  { brand: 'Toyota', model: 'Camry 2.5Q (Chauffeur)', category: 'CHAUFFEUR_CAR' as ExtendedVehicleCategory, seats: 5, daily: 1_800_000, hourly: 300_000, deposit: 3_000_000 },
];

const SUPPLIER_NAMES = [
  'Saigon Ride Hub',
  'Da Lat Pine Mobility',
  'Phu Quoc Island Wheels',
  'Vung Tau Coastal Cars',
  'Da Nang Express Fleet',
  'Hoi An Heritage Bikes',
  'GreenEV Vietnam Rentals',
  'VietTransfer Chauffeur Co.',
  'Mekong Touring Motors',
  'Coastal Premium Auto',
];

const OWNER_NAMES = [
  'Nguyễn Văn Minh',
  'Trần Thị Lan Anh',
  'Lê Hoàng Nam',
  'Phạm Quốc Bảo',
  'Hoàng Minh Châu',
  'Vũ Đức Thịnh',
  'Đặng Ngọc Hà',
  'Bùi Tuấn Kiệt',
  'Sài Gòn Auto Invest JSC',
  'Đà Lạt Eco Mobility Ltd.',
  'Phú Quốc Villa Fleet Co.',
  'Miền Trung Drive Holdings',
];

const GUEST_NAMES = [
  'Nguyễn Minh Quân', 'Trần Thu Thảo', 'Lê Anh Tuấn', 'Phạm Khánh Linh', 'Đỗ Gia Huy',
  'Hoàng Bảo Ngọc', 'Vũ Thành Đạt', 'Đặng Phương Uyên', 'Bùi Đức Anh', 'Ngô Hải Yến',
  'David Chen', 'Sarah Miller', 'Kenji Takahashi', 'Minji Park', 'Lucas Moreau',
  'Elena Rossi', 'Liam Wilson', 'Maya Patel',
];

const COLORS = ['White', 'Midnight Blue', 'Matte Black', 'Pearl Red', 'Titanium Grey', 'Emerald Green', 'Sand Beige'];

const PLATE_PREFIXES = ['59X1', '49B1', '68P1', '72C1', '43D1', '92H1'];

function isoOffset(baseMs: number, hoursOffset: number): string {
  return new Date(baseMs + hoursOffset * 3_600_000).toISOString();
}

function resolveVehicleImage(category: ExtendedVehicleCategory, idx: number): string {
  if (category === 'SELF_DRIVE_CAR' || category === 'SUV' || category === 'MPV' || category === 'MINIVAN' || category === 'CHAUFFEUR_CAR') {
    return idx % 2 === 0 ? HERO_ASSETS.centralHotel : HERO_ASSETS.oceanResort;
  }
  if (category === 'BICYCLE' || category === 'E_BICYCLE') {
    return HERO_ASSETS.tourHoiAn;
  }
  return HERO_ASSETS.rideDaLat;
}

export function generateV140Database(db: DemoDatabase, anchorIso: string = new Date().toISOString()): HospitalityV14Database {
  const anchorMs = new Date(anchorIso).getTime();
  const baseProps = db.properties.slice(0, 6);
  const propFallbackCompany = db.companies[0]?.id ?? 'comp-ntrip';

  const cityPropertyTargets = SHOWCASE_CITY_LABELS.map((label, idx) => {
    const existing = baseProps[idx] ?? baseProps[0];
    return {
      propertyId: existing?.id ?? `prop-v14-${idx + 1}`,
      companyId: existing?.companyId ?? propFallbackCompany,
      label,
      city: existing?.city ?? label.split(' ')[0],
      platePrefix: PLATE_PREFIXES[idx % PLATE_PREFIXES.length],
    };
  });

  // 10 External Suppliers
  const providerRelationships: ServiceProviderRelationship[] = SUPPLIER_NAMES.map((partnerName, idx) => {
    const prop = cityPropertyTargets[idx % cityPropertyTargets.length];
    const services: HospitalityServiceCode[] = [
      'MOTORBIKE_RENTAL',
      'SELF_DRIVE_CAR',
      'AIRPORT_TRANSFER',
      'LOCAL_TOUR',
      'ELECTRIC_VEHICLE_RENTAL',
    ];
    return {
      id: `prov-rel-${idx + 1}`,
      propertyId: prop.propertyId,
      serviceCode: services[idx % services.length],
      partnerId: `partner-ext-${idx + 1}`,
      partnerName,
      ownershipModel: idx % 3 === 0 ? 'HYBRID' : 'PARTNER',
      negotiatedCostRatePercent: 72 + (idx % 4) * 3,
      commissionPercent: 12 + (idx % 4) * 2,
      fixedServiceFeeVnd: (idx % 3) * 25_000,
      deliveryEtaMinutes: 15 + (idx % 5) * 10,
      distanceKm: Math.round((0.8 + idx * 0.6) * 10) / 10,
      rating: Math.round((4.3 + (idx % 7) * 0.1) * 10) / 10,
      preferred: idx < 6,
      active: true,
    };
  });

  // 12 Fleet Owners
  const fleetOwners: FleetOwner[] = OWNER_NAMES.map((name, idx) => ({
    id: `fowner-${idx + 1}`,
    companyId: cityPropertyTargets[idx % cityPropertyTargets.length].companyId,
    name,
    ownerType: idx >= 8 ? 'COMPANY' : 'INDIVIDUAL',
    email: `owner${idx + 1}@fleet-demo.ntrip.pro`,
    phone: `090${String(1000000 + idx * 12345).slice(0, 7)}`,
    bankAccountLabel: `VCB •••• ${4100 + idx * 73}`,
    active: true,
    createdAt: isoOffset(anchorMs, -24 * 120),
  }));

  // Property service configurations & operating units
  const propertyServices: PropertyServiceConfiguration[] = [];
  const operatingUnits: ServiceOperatingUnit[] = [];
  const enabledDefaults: HospitalityServiceCode[] = [
    'ACCOMMODATION',
    'MOTORBIKE_RENTAL',
    'BICYCLE_RENTAL',
    'ELECTRIC_VEHICLE_RENTAL',
    'SELF_DRIVE_CAR',
    'CHAUFFEUR_CAR',
    'AIRPORT_TRANSFER',
    'LOCAL_TOUR',
    'RESTAURANT',
    'COFFEE_SHOP',
    'MINIBAR',
    'LAUNDRY',
    'SPA_WELLNESS',
    'ATTRACTION_TICKET',
    'WORKSHOP',
    'SPORTS',
    'TRAVEL_EQUIPMENT',
  ];

  cityPropertyTargets.forEach((prop, pIdx) => {
    enabledDefaults.forEach((code, cIdx) => {
      const cap = HOSPITALITY_CAPABILITIES.find((c) => c.code === code)!;
      const defaultProvider = providerRelationships.find((pr) => pr.propertyId === prop.propertyId);
      propertyServices.push({
        id: `psc-${prop.propertyId}-${code}`,
        companyId: prop.companyId,
        propertyId: prop.propertyId,
        serviceCode: code,
        enabled: !(pIdx === 5 && code === 'SELF_DRIVE_CAR'), // Realistic per-property config variety
        ownershipModel: cap.defaultOwnership,
        defaultPartnerId: cap.defaultOwnership === 'PARTNER' || cap.defaultOwnership === 'HYBRID' ? defaultProvider?.partnerId : undefined,
        markupPercent: code === 'ACCOMMODATION' ? 0 : 8 + (cIdx % 3) * 4,
        guestDiscountPercent: code === 'MOTORBIKE_RENTAL' || code === 'BICYCLE_RENTAL' ? 10 : 5,
        availabilityRule: {
          openTime: code === 'COFFEE_SHOP' ? '06:30' : '07:00',
          closeTime: code === 'AIRPORT_TRANSFER' ? '23:59' : '22:00',
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          minLeadMinutes: code === 'SELF_DRIVE_CAR' ? 60 : 15,
          allowAfterCheckout: code === 'MOTORBIKE_RENTAL' || code === 'AIRPORT_TRANSFER',
        },
        updatedAt: anchorIso,
      });
    });

    operatingUnits.push(
      {
        id: `opunit-mob-${pIdx + 1}`,
        companyId: prop.companyId,
        propertyId: prop.propertyId,
        serviceCode: 'MOTORBIKE_RENTAL',
        name: `${prop.label} — Mobility Desk`,
        ownershipModel: 'HYBRID',
        revenueCenterCode: `MOB-${pIdx + 1}`,
        active: true,
      },
      {
        id: `opunit-fb-${pIdx + 1}`,
        companyId: prop.companyId,
        propertyId: prop.propertyId,
        serviceCode: 'RESTAURANT',
        name: `${prop.label} — Dining & Coffee`,
        ownershipModel: 'OWNED',
        revenueCenterCode: `FNB-${pIdx + 1}`,
        active: true,
      },
    );
  });

  // Pricing rules
  const pricingRules: RentalPricingRule[] = cityPropertyTargets.map((prop, idx) => ({
    id: `pr-rule-${idx + 1}`,
    companyId: prop.companyId,
    propertyId: prop.propertyId,
    weekendMultiplier: 1.15,
    holidayMultiplier: 1.35,
    seasonalMultiplier: 1.2,
    longTermDiscountPercent: 12,
    longTermThresholdDays: 4,
    inHouseGuestDiscountPercent: 10,
    walkInSurchargePercent: 0,
    active: true,
  }));

  // 130 Vehicles: 64 motorcycles + 24 bicycles + 18 EVs + 24 cars
  const fleetVehicles: FleetVehicleRecord[] = [];
  const ownershipCycle: FleetOwnershipType[] = ['OWNED_FLEET', 'OWNED_FLEET', 'MANAGED_FLEET', 'PARTNER_FLEET', 'HYBRID_FLEET'];

  const pushVehicle = (params: {
    id: string;
    idx: number;
    brand: string;
    model: string;
    category: ExtendedVehicleCategory;
    transmission: FleetVehicleRecord['transmission'];
    fuelType: FleetVehicleRecord['fuelType'];
    seats: number;
    daily: number;
    hourly: number;
    deposit: number;
  }) => {
    const prop = cityPropertyTargets[params.idx % cityPropertyTargets.length];
    const ownershipType = ownershipCycle[params.idx % ownershipCycle.length];
    const partner = providerRelationships[params.idx % providerRelationships.length];
    const owner = fleetOwners[params.idx % fleetOwners.length];

    const isMaint = params.idx % 16 === 15; // ~8 maintenance vehicles
    const operationalStatus: ExtendedVehicleStatus = isMaint ? 'MAINTENANCE' : 'AVAILABLE';

    fleetVehicles.push({
      id: params.id,
      companyId: prop.companyId,
      propertyId: prop.propertyId,
      operatingPartnerId: ownershipType === 'PARTNER_FLEET' || ownershipType === 'HYBRID_FLEET' ? partner.partnerId : undefined,
      ownerId: ownershipType === 'MANAGED_FLEET' ? owner.id : undefined,
      registrationPlate: `${prop.platePrefix}-${String(10000 + params.idx * 37).slice(0, 5)}`,
      brand: params.brand,
      model: params.model,
      manufacturingYear: 2022 + (params.idx % 5),
      color: COLORS[params.idx % COLORS.length],
      vehicleCategory: params.category,
      transmission: params.transmission,
      fuelType: params.fuelType,
      batteryLevel: params.fuelType === 'ELECTRIC' ? 65 + (params.idx % 35) : undefined,
      fuelLevel: params.fuelType === 'PETROL' ? 50 + (params.idx % 50) : undefined,
      odometerKm: params.fuelType === 'HUMAN' ? 400 + params.idx * 18 : 2500 + params.idx * 240,
      passengerCapacity: params.seats,
      images: [resolveVehicleImage(params.category, params.idx)],
      hourlyRateVnd: params.hourly,
      halfDayRateVnd: Math.round(params.daily * 0.65),
      dailyRateVnd: params.daily,
      per24hRateVnd: Math.round(params.daily * 1.05),
      overnightRateVnd: Math.round(params.daily * 0.75),
      weeklyRateVnd: Math.round(params.daily * 6),
      monthlyRateVnd: Math.round(params.daily * 22),
      depositAmountVnd: params.deposit,
      deliveryFeeVnd: params.seats >= 5 ? 120_000 : 30_000,
      pickupFeeVnd: params.seats >= 5 ? 120_000 : 30_000,
      lateHourlyFeeVnd: Math.round(params.hourly * 1.25),
      extraKmRateVnd: params.seats >= 5 ? 12_000 : 5_000,
      includedKmPerDay: params.seats >= 5 ? 150 : 100,
      insuranceInfo: params.fuelType === 'HUMAN' ? 'Basic guest liability coverage' : 'Comprehensive 3rd-party + collision',
      insuranceExpiry: isoOffset(anchorMs, 24 * (120 + (params.idx % 180))).slice(0, 10),
      registrationExpiry: isoOffset(anchorMs, 24 * (180 + (params.idx % 240))).slice(0, 10),
      nextMaintenanceKm: (params.fuelType === 'HUMAN' ? 1000 : 5000) + params.idx * 250,
      nextMaintenanceDate: isoOffset(anchorMs, 24 * (20 + (params.idx % 60))).slice(0, 10),
      ownershipType,
      revenueSharingAgreementId: ownershipType === 'MANAGED_FLEET' ? `agr-owner-${(params.idx % fleetOwners.length) + 1}` : undefined,
      currentLocation: `${prop.label} (${prop.city})`,
      operationalStatus,
      active: true,
      notes: isMaint ? 'Scheduled brake & fluid inspection' : undefined,
      createdAt: isoOffset(anchorMs, -24 * 90),
      updatedAt: anchorIso,
    });
  };

  for (let i = 0; i < 64; i += 1) {
    const m = MOTO_MODELS[i % MOTO_MODELS.length];
    pushVehicle({
      id: `veh-moto-${i + 1}`,
      idx: i,
      brand: m.brand,
      model: m.model,
      category: m.category,
      transmission: m.transmission,
      fuelType: 'PETROL',
      seats: 2,
      daily: m.daily,
      hourly: m.hourly,
      deposit: m.deposit,
    });
  }

  for (let i = 0; i < 24; i += 1) {
    const b = BICYCLE_MODELS[i % BICYCLE_MODELS.length];
    pushVehicle({
      id: `veh-bike-${i + 1}`,
      idx: 64 + i,
      brand: b.brand,
      model: b.model,
      category: b.category,
      transmission: 'NONE',
      fuelType: b.fuelType,
      seats: 1,
      daily: b.daily,
      hourly: b.hourly,
      deposit: b.deposit,
    });
  }

  for (let i = 0; i < 18; i += 1) {
    const ev = EV_MODELS[i % EV_MODELS.length];
    pushVehicle({
      id: `veh-ev-${i + 1}`,
      idx: 88 + i,
      brand: ev.brand,
      model: ev.model,
      category: ev.category,
      transmission: 'AUTOMATIC',
      fuelType: 'ELECTRIC',
      seats: 2,
      daily: ev.daily,
      hourly: ev.hourly,
      deposit: ev.deposit,
    });
  }

  for (let i = 0; i < 24; i += 1) {
    const car = CAR_MODELS[i % CAR_MODELS.length];
    pushVehicle({
      id: `veh-car-${i + 1}`,
      idx: 106 + i,
      brand: car.brand,
      model: car.model,
      category: car.category,
      transmission: 'AUTOMATIC',
      fuelType: i % 5 === 0 ? 'HYBRID' : 'PETROL',
      seats: car.seats,
      daily: car.daily,
      hourly: car.hourly,
      deposit: car.deposit,
    });
  }

  // Ensure at least 8 vehicles are flagged in MAINTENANCE
  fleetVehicles.slice(12, 20).forEach((v, idx) => {
    if (idx % 2 === 0) v.operationalStatus = 'MAINTENANCE';
  });
  const maintenanceVehicles = fleetVehicles.filter((v) => v.operationalStatus === 'MAINTENANCE');
  while (maintenanceVehicles.length < 8) {
    const candidate = fleetVehicles[fleetVehicles.length - 1 - maintenanceVehicles.length];
    candidate.operationalStatus = 'MAINTENANCE';
    maintenanceVehicles.push(candidate);
  }

  // Management agreements & revenue-sharing rules for all 12 owners
  const ownerModels: OwnerRevenueModel[] = [
    'REVENUE_PERCENT',
    'NOI_PERCENT',
    'FIXED_MANAGEMENT_FEE',
    'FIXED_LEASE',
    'PER_BOOKING_COMMISSION',
    'HYBRID',
  ];
  const managementAgreements: VehicleManagementAgreement[] = fleetOwners.map((owner, idx) => {
    const ownedIds = fleetVehicles.filter((v) => v.ownerId === owner.id).map((v) => v.id);
    const model = ownerModels[idx % ownerModels.length];
    const prop = cityPropertyTargets[idx % cityPropertyTargets.length];
    return {
      id: `agr-owner-${idx + 1}`,
      companyId: prop.companyId,
      propertyId: prop.propertyId,
      ownerId: owner.id,
      vehicleIds: ownedIds.length > 0 ? ownedIds : [fleetVehicles[idx].id],
      revenueModel: model,
      fixedMonthlyFeeVnd: model === 'FIXED_MANAGEMENT_FEE' ? 800_000 : 0,
      fixedMonthlyLeaseVnd: model === 'FIXED_LEASE' ? 3_500_000 : model === 'HYBRID' ? 1_500_000 : 0,
      ownerSharePercent: model === 'REVENUE_PERCENT' ? 75 : model === 'NOI_PERCENT' ? 70 : model === 'HYBRID' ? 50 : 0,
      hotelSharePercent: 25,
      perBookingCommissionVnd: model === 'PER_BOOKING_COMMISSION' ? 35_000 : 0,
      startDate: isoOffset(anchorMs, -24 * 120).slice(0, 10),
      endDate: isoOffset(anchorMs, 24 * 240).slice(0, 10),
      status: 'ACTIVE',
    };
  });

  const revenueSharingRules: RevenueSharingRule[] = managementAgreements.map((agr, idx) => ({
    id: `rs-rule-${idx + 1}`,
    agreementId: agr.id,
    label: `${agr.revenueModel.replace(/_/g, ' ')} Rule`,
    revenueModel: agr.revenueModel,
    ownerSharePercent: agr.ownerSharePercent || 70,
    deductMaintenance: true,
    deductFuel: idx % 2 === 0,
    deductCleaning: true,
  }));

  // Maintenance records for all maintenance vehicles
  const maintenanceRecords: VehicleMaintenanceRecord[] = maintenanceVehicles.slice(0, 10).map((v, idx) => ({
    id: `maint-v14-${idx + 1}`,
    companyId: v.companyId,
    propertyId: v.propertyId,
    vehicleId: v.id,
    maintenanceType: idx % 3 === 0 ? 'OIL_CHANGE' : idx % 3 === 1 ? 'TIRE' : 'SCHEDULED',
    description: idx % 3 === 0 ? 'Periodic oil & filter change' : idx % 3 === 1 ? 'Front/rear brake pad & tire replacement' : 'Full 10,000km safety inspection',
    startDate: isoOffset(anchorMs, -12 + idx * 2),
    endDate: isoOffset(anchorMs, 24 + idx * 4),
    odometerAtServiceKm: v.odometerKm,
    costVnd: 250_000 + (idx % 4) * 180_000,
    downtimeHours: 18 + (idx % 4) * 6,
    status: idx < 5 ? 'IN_PROGRESS' : 'SCHEDULED',
    hasRentalConflict: false,
    conflictRentalIds: [],
    createdAt: isoOffset(anchorMs, -24),
  }));

  // Rentals: 44 completed + 18 active + 7 overdue = 69 rentals
  const rentals: MobilityRentalRecord[] = [];
  const disputes: DamageDisputeRecord[] = [];
  const folioCharges: GuestFolioCharge[] = [];
  const folioPayments: FolioPaymentEntry[] = [];
  const partnerSettlements: PartnerSettlementRecord[] = [];

  const usableVehicles = fleetVehicles.filter((v) => v.operationalStatus === 'AVAILABLE');
  const activeReservations = db.reservations.filter((r) => r.status === 'CHECKED_IN' || r.status === 'CONFIRMED');

  const createSeedRental = (params: {
    seq: number;
    status: MobilityRentalRecord['status'];
    pickupOffsetHours: number;
    durationHours: number;
    vehicle: FleetVehicleRecord;
    customerType: 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER';
    withDispute?: boolean;
  }) => {
    const { seq, status, pickupOffsetHours, durationHours, vehicle, customerType, withDispute = false } = params;
    const pickupAt = isoOffset(anchorMs, pickupOffsetHours);
    const returnAt = isoOffset(anchorMs, pickupOffsetHours + durationHours);
    const res = customerType === 'IN_HOUSE_GUEST' && activeReservations.length > 0
      ? activeReservations[seq % activeReservations.length]
      : undefined;
    const rule = pricingRules.find((p) => p.propertyId === vehicle.propertyId);
    const snapshot = calculateFlexibleRentalPricing({
      vehicle,
      pickupAt,
      returnAt,
      billingMode: durationHours >= 24 * 7 ? 'WEEKLY' : durationHours <= 12 ? 'HALF_DAY' : seq % 2 === 0 ? 'CALENDAR_DAY' : 'PER_24H',
      customerType,
      pricingRule: rule,
      deliveryRequested: customerType === 'IN_HOUSE_GUEST' && seq % 3 === 0,
      selectedAddons: seq % 4 === 0 ? [{ code: 'EXTRA_HELMET', quantity: 1 }] : [],
      capturedAt: pickupAt,
    });

    const isPartner = vehicle.ownershipType === 'PARTNER_FLEET' || vehicle.ownershipType === 'HYBRID_FLEET';
    const isManaged = vehicle.ownershipType === 'MANAGED_FLEET';
    const partnerCommissionVnd = isPartner ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.15) : 0;
    const ownerRevenueShareVnd = isManaged ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.72) : 0;
    const rentalId = `rent-v14-${seq}`;
    const rentalNumber = `MOB-${String(260000 + seq)}`;
    const guestName = res?.guestName ?? GUEST_NAMES[seq % GUEST_NAMES.length];
    const guestPhone = `091${String(2000000 + seq * 313).slice(0, 7)}`;

    if (status === 'IN_USE' || status === 'HANDED_OVER' || status === 'RETURN_OVERDUE') {
      vehicle.operationalStatus = status === 'RETURN_OVERDUE' ? 'RETURN_OVERDUE' : 'RENTED';
    }

    const depositCollected = status !== 'DRAFT' ? snapshot.refundableDepositVnd : 0;
    const depositRefunded = status === 'COMPLETED' ? (withDispute ? Math.max(0, depositCollected - 300_000) : depositCollected) : 0;
    const disputeId = withDispute ? `disp-v14-${seq}` : undefined;

    if (withDispute && disputeId) {
      disputes.push({
        id: disputeId,
        rentalId,
        vehicleId: vehicle.id,
        description: 'Minor front fender scratch noticed during return inspection.',
        claimedAmountVnd: 350_000,
        approvedAmountVnd: status === 'COMPLETED' ? 300_000 : undefined,
        status: status === 'COMPLETED' ? 'RESOLVED_APPROVED' : 'UNDER_REVIEW',
        evidenceSummary: 'Compared handover front/left photos against return inspection images.',
        createdAt: returnAt,
        resolvedAt: status === 'COMPLETED' ? isoOffset(anchorMs, -12) : undefined,
        resolutionNote: status === 'COMPLETED' ? 'Agreed 300,000 VND deduction from deposit.' : undefined,
      });
    }

    const rental: MobilityRentalRecord = {
      id: rentalId,
      rentalNumber,
      companyId: vehicle.companyId,
      propertyId: vehicle.propertyId,
      vehicleId: vehicle.id,
      customerType,
      guestId: res?.guestId,
      guestName,
      guestPhone,
      reservationId: res?.id,
      roomNumber: res ? (db.physicalRooms.find((rm) => rm.id === res.physicalRoomId)?.roomNumber ?? '201') : undefined,
      checkInTime: res?.arrivalDate,
      expectedCheckoutTime: res?.departureDate,
      extendsBeyondCheckout: false,
      separateSettlementConfirmed: false,
      ownershipType: vehicle.ownershipType,
      supplierPartnerId: vehicle.operatingPartnerId,
      pickupAt,
      returnAt,
      pickupLocation: `${vehicle.currentLocation} Desk`,
      returnLocation: `${vehicle.currentLocation} Desk`,
      status,
      pricingSnapshot: snapshot,
      paymentOption: customerType === 'IN_HOUSE_GUEST' ? 'CHARGE_TO_ROOM' : 'PAY_NOW',
      depositCollectedVnd: depositCollected,
      depositRefundedVnd: depositRefunded,
      depositStatus:
        status === 'COMPLETED'
          ? depositRefunded < depositCollected
            ? 'PARTIALLY_REFUNDED'
            : 'REFUNDED'
          : 'COLLECTED',
      fulfillmentLegs: [
        {
          id: `leg-${rentalId}-1`,
          sourceType: isPartner ? 'EXTERNAL_PARTNER' : 'INTERNAL',
          vehicleId: vehicle.id,
          partnerId: vehicle.operatingPartnerId,
          partnerName: isPartner ? providerRelationships.find((p) => p.partnerId === vehicle.operatingPartnerId)?.partnerName : undefined,
          quantity: 1,
          supplierUnitCostVnd: isPartner ? Math.round(snapshot.rentalRevenueSubtotalVnd * 0.75) : 0,
          retailUnitPriceVnd: snapshot.rentalRevenueSubtotalVnd,
          commissionVnd: partnerCommissionVnd,
          status: status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
        },
      ],
      handoverChecklist: {
        agreementRef: `AGR-${rentalNumber}`,
        authorizedRenterName: guestName,
        driverEligibilityStatus: vehicle.fuelType === 'HUMAN' ? 'EXEMPT_BICYCLE' : 'VERIFIED',
        vehicleCondition: 'Clean, lights/brakes verified',
        existingDamage: 'No visible structural damage',
        photoFront: vehicle.images[0],
        photoRear: vehicle.images[0],
        photoLeft: vehicle.images[0],
        photoRight: vehicle.images[0],
        odometerKm: vehicle.odometerKm,
        fuelLevel: vehicle.fuelLevel,
        batteryLevel: vehicle.batteryLevel,
        helmetQuantity: vehicle.passengerCapacity >= 2 && vehicle.passengerCapacity <= 2 ? 2 : 0,
        keysCount: 1,
        accessories: vehicle.passengerCapacity <= 2 ? ['Helmet', 'Raincoat', 'Phone mount'] : ['Registration copy', 'First-aid kit'],
        handoverEmployeeId: 'emp-frontdesk',
        handoverEmployeeName: 'Lễ tân NTrip Pro',
        handoverAt: pickupAt,
        customerAcknowledged: true,
      },
      returnChecklist:
        status === 'COMPLETED'
          ? {
              actualReturnAt: returnAt,
              odometerKm: vehicle.odometerKm + 45 + (seq % 80),
              fuelLevel: vehicle.fuelLevel,
              batteryLevel: vehicle.batteryLevel,
              newDamage: withDispute ? 'Minor fender scratch' : 'None',
              missingAccessories: [],
              lateHours: 0,
              cleaningRequired: false,
              additionalCharges: [],
              refundableDepositVnd: depositCollected,
              depositDeductedVnd: depositCollected - depositRefunded,
              depositRefundDueVnd: depositRefunded,
              returnEmployeeId: 'emp-frontdesk',
              returnEmployeeName: 'Lễ tân NTrip Pro',
              customerAcknowledged: true,
              staffReviewed: true,
            }
          : undefined,
      disputeId,
      partnerCommissionVnd,
      commissionKey: isPartner ? `comm-${rentalId}` : undefined,
      ownerRevenueShareVnd,
      linkedFolioChargeId: res ? `folio-mob-${seq}` : undefined,
      createdBy: 'System Seed v1.4.0',
      createdAt: isoOffset(anchorMs, pickupOffsetHours - 2),
      updatedAt: anchorIso,
    };

    rentals.push(rental);

    // Folio entries for in-house guests
    if (res) {
      folioCharges.push({
        id: `folio-mob-${seq}`,
        idempotencyKey: `idem-folio-mob-${seq}`,
        companyId: vehicle.companyId,
        propertyId: vehicle.propertyId,
        guestId: res.guestId,
        guestName,
        reservationId: res.id,
        serviceOrderId: rentalId,
        serviceCode: vehicle.fuelType === 'ELECTRIC' ? 'ELECTRIC_VEHICLE_RENTAL' : vehicle.fuelType === 'HUMAN' ? 'BICYCLE_RENTAL' : vehicle.passengerCapacity >= 5 ? 'SELF_DRIVE_CAR' : 'MOTORBIKE_RENTAL',
        description: `${vehicle.brand} ${vehicle.model} (${rentalNumber})`,
        fulfillmentProvider: isPartner ? 'External Mobility Partner' : 'In-house Fleet',
        chargeSource: 'MOBILITY',
        employeeId: 'emp-frontdesk',
        employeeName: 'Lễ tân NTrip Pro',
        currency: 'VND',
        amountVnd: snapshot.rentalRevenueSubtotalVnd,
        paidAmountVnd: status === 'COMPLETED' ? snapshot.rentalRevenueSubtotalVnd : 0,
        isDeposit: false,
        isReversed: false,
        paymentOption: 'CHARGE_TO_ROOM',
        paymentStatus: status === 'COMPLETED' ? 'PAID' : 'UNPAID',
        createdAt: pickupAt,
      });

      folioCharges.push({
        id: `folio-dep-${seq}`,
        idempotencyKey: `idem-folio-dep-${seq}`,
        companyId: vehicle.companyId,
        propertyId: vehicle.propertyId,
        guestId: res.guestId,
        guestName,
        reservationId: res.id,
        serviceOrderId: rentalId,
        serviceCode: 'MOTORBIKE_RENTAL',
        description: `Refundable deposit — ${rentalNumber}`,
        fulfillmentProvider: 'Front Desk Escrow',
        chargeSource: 'MOBILITY',
        employeeId: 'emp-frontdesk',
        employeeName: 'Lễ tân NTrip Pro',
        currency: 'VND',
        amountVnd: depositCollected,
        paidAmountVnd: depositCollected,
        isDeposit: true,
        isReversed: false,
        paymentOption: 'PAY_NOW',
        paymentStatus: status === 'COMPLETED' ? 'REFUNDED' : 'PAID',
        createdAt: pickupAt,
      });

      if (status === 'COMPLETED' && depositRefunded > 0) {
        folioPayments.push({
          id: `fpay-refund-${seq}`,
          folioChargeId: `folio-dep-${seq}`,
          reservationId: res.id,
          propertyId: vehicle.propertyId,
          amountVnd: depositRefunded,
          method: 'CASH',
          kind: 'DEPOSIT_REFUND',
          note: `Deposit refund on return (${rentalNumber})`,
          employeeName: 'Lễ tân NTrip Pro',
          createdAt: returnAt,
        });
      }
    }

    if (isPartner && status === 'COMPLETED' && partnerSettlements.length < 18) {
      partnerSettlements.push({
        id: `pset-${seq}`,
        settlementNumber: `PS-${2600 + seq}`,
        companyId: vehicle.companyId,
        propertyId: vehicle.propertyId,
        partnerId: vehicle.operatingPartnerId ?? 'partner-ext-1',
        partnerName: providerRelationships.find((p) => p.partnerId === vehicle.operatingPartnerId)?.partnerName ?? 'External Mobility Partner',
        rentalId,
        rentalNumber,
        grossAmountVnd: snapshot.rentalRevenueSubtotalVnd,
        supplierPayableVnd: snapshot.rentalRevenueSubtotalVnd - partnerCommissionVnd,
        hotelCommissionVnd: partnerCommissionVnd,
        status: seq % 3 === 0 ? 'PAID' : 'PENDING',
        idempotencyKey: `idem-pset-${rentalId}`,
        createdAt: returnAt,
        paidAt: seq % 3 === 0 ? anchorIso : undefined,
      });
    }
  };

  // 44 Completed Rentals
  for (let i = 0; i < 44; i += 1) {
    createSeedRental({
      seq: i + 1,
      status: 'COMPLETED',
      pickupOffsetHours: -24 * (5 + (i % 25)),
      durationHours: 24 * (1 + (i % 4)),
      vehicle: usableVehicles[i % usableVehicles.length],
      customerType: i % 3 === 0 ? 'WALK_IN_CUSTOMER' : 'IN_HOUSE_GUEST',
      withDispute: i === 5 || i === 19,
    });
  }

  // 18 Active Rentals (distinct vehicles so no unrealistic overlap)
  for (let i = 0; i < 18; i += 1) {
    createSeedRental({
      seq: 45 + i,
      status: i % 2 === 0 ? 'IN_USE' : 'HANDED_OVER',
      pickupOffsetHours: -8 - (i % 16),
      durationHours: 48 + (i % 3) * 24,
      vehicle: usableVehicles[(44 + i) % usableVehicles.length],
      customerType: i % 4 === 0 ? 'WALK_IN_CUSTOMER' : 'IN_HOUSE_GUEST',
      withDispute: i === 3,
    });
  }

  // 7 Overdue Rentals
  for (let i = 0; i < 7; i += 1) {
    createSeedRental({
      seq: 63 + i,
      status: 'RETURN_OVERDUE',
      pickupOffsetHours: -60 - i * 6,
      durationHours: 36,
      vehicle: usableVehicles[(62 + i) % usableVehicles.length],
      customerType: i % 3 === 0 ? 'WALK_IN_CUSTOMER' : 'IN_HOUSE_GUEST',
    });
  }

  // Add mixed-service guest folio charges (room, restaurant, coffee, laundry, spa, transfer, tour)
  activeReservations.slice(0, 6).forEach((res, idx) => {
    const guestName = res.guestName || GUEST_NAMES[idx];
    const items: Array<{ code: HospitalityServiceCode; desc: string; amount: number; paid: boolean }> = [
      { code: 'ACCOMMODATION', desc: `Room stay (${res.reservationNumber})`, amount: res.totalAmountVnd, paid: res.paymentStatus === 'PAID' },
      { code: 'RESTAURANT', desc: 'Buffet breakfast & seafood dinner', amount: 420_000 + idx * 50_000, paid: false },
      { code: 'COFFEE_SHOP', desc: 'Specialty iced coffee & pastries', amount: 135_000, paid: true },
      { code: 'AIRPORT_TRANSFER', desc: 'Airport pickup sedan', amount: 350_000, paid: false },
      { code: 'LAUNDRY', desc: 'Express laundry bundle (3kg)', amount: 140_000, paid: false },
      { code: 'SPA_WELLNESS', desc: '60-min Vietnamese herbal massage', amount: 550_000, paid: false },
      { code: 'LOCAL_TOUR', desc: 'Half-day city & craft village tour', amount: 680_000, paid: false },
    ];
    items.forEach((item, j) => {
      folioCharges.push({
        id: `folio-mix-${idx}-${j}`,
        idempotencyKey: `idem-mix-${res.id}-${item.code}`,
        companyId: res.companyId,
        propertyId: res.propertyId,
        guestId: res.guestId,
        guestName,
        reservationId: res.id,
        serviceCode: item.code,
        description: item.desc,
        fulfillmentProvider: item.code === 'LOCAL_TOUR' || item.code === 'AIRPORT_TRANSFER' ? 'Partner Network' : 'In-house Property',
        chargeSource: item.code === 'COFFEE_SHOP' ? 'POS' : 'FRONT_DESK',
        employeeId: 'emp-frontdesk',
        employeeName: 'Lễ tân NTrip Pro',
        currency: 'VND',
        amountVnd: item.amount,
        paidAmountVnd: item.paid ? item.amount : 0,
        isDeposit: false,
        isReversed: false,
        paymentOption: item.paid ? 'PAY_NOW' : 'CHARGE_TO_ROOM',
        paymentStatus: item.paid ? 'PAID' : 'UNPAID',
        createdAt: isoOffset(anchorMs, -18 + j * 2),
      });
    });
  });

  // Vehicle expenses
  const expenses: VehicleExpense[] = maintenanceRecords.map((m, idx) => ({
    id: `exp-v14-${idx + 1}`,
    companyId: m.companyId,
    propertyId: m.propertyId,
    vehicleId: m.vehicleId,
    category: idx % 3 === 0 ? 'MAINTENANCE' : idx % 3 === 1 ? 'REPAIR' : 'CLEANING',
    amountVnd: m.costVnd,
    description: m.description,
    incurredAt: m.startDate,
    recordedBy: 'Fleet Supervisor',
  }));

  // Owner settlements
  const ownerSettlements: OwnerSettlement[] = managementAgreements.slice(0, 6).map((agr, idx) => {
    const owner = fleetOwners.find((o) => o.id === agr.ownerId)!;
    const settlement = calculateOwnerSettlement({
      owner,
      agreement: agr,
      periodLabel: '2026-12',
      rentals,
      expenses,
      settlementNumber: `OS-2612-${String(idx + 1).padStart(2, '0')}`,
      createdAt: anchorIso,
    });
    return {
      ...settlement,
      status: idx < 2 ? 'PAID' : idx < 4 ? 'APPROVED' : 'DRAFT',
      paidAt: idx < 2 ? anchorIso : undefined,
    };
  });

  return {
    migrationVersion: V140_MIGRATION_VERSION,
    capabilities: HOSPITALITY_CAPABILITIES,
    propertyServices,
    operatingUnits,
    providerRelationships,
    fleetVehicles,
    pricingRules,
    rentals,
    disputes,
    folioCharges,
    folioPayments,
    fleetOwners,
    managementAgreements,
    revenueSharingRules,
    expenses,
    maintenanceRecords,
    ownerSettlements,
    partnerSettlements,
  };
}

/**
 * Non-destructive idempotent migration for V1.4.0.
 * Preserves existing PMS, Marketplace, v1.2, and v1.3.2 data untouched.
 */
export function applyV140Migration(db: DemoDatabase): DemoDatabase {
  if (db.v14 && db.v14.migrationVersion === V140_MIGRATION_VERSION && db.v14.fleetVehicles.length > 0) {
    return db;
  }
  return {
    ...db,
    v14: generateV140Database(db),
  };
}
