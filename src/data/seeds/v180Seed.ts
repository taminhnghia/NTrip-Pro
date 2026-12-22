import { buildSafeQrEntry } from '../../services/phase02Service';
import { computeRecipeStandardCost } from '../../services/phase06Service';
import { computeRfmScore, resolveLoyaltyTier } from '../../services/phase08Service';
import type { DemoDatabase } from '../../types/domain';
import type {
  ApprovalRequest,
  AttractionTicketProduct,
  BusinessGroup,
  CapabilityRegistryEntry,
  CashierShift,
  CorporateAccount,
  Customer360Profile,
  DepositLedgerEntry,
  DriverDispatchRecord,
  DriverRecord,
  EquipmentAsset,
  EquipmentPackage,
  EquipmentRentalRecord,
  GuestJourneyEvent,
  IndependentGuestAccount,
  IntercompanyTransaction,
  InventoryMovement,
  InventorySku,
  InventoryWarehouse,
  IssuedAttractionTicket,
  LegalCompanyMeta,
  LoyaltyLedgerEntry,
  LuggageRecord,
  MarketingCampaign,
  MegaReleaseDatabase,
  MinibarConsumption,
  OutboxMessage,
  PosMenuProduct,
  PosOrder,
  PosOutlet,
  PosTable,
  ProcurementOrder,
  PromotionRule,
  QrLocationEntry,
  RecipeBom,
  SalesOpportunity,
  ServiceRequestRecord,
  SupplierInboxRequest,
  TourDepartureOps,
  TourExpenseRecord,
  TourGuideRecord,
  TourManifestEntry,
  TourProductV15,
  TravelAgencyAgreement,
} from '../../types/mega';
import type { HospitalityServiceCode } from '../../types/v14';

export const V180_MIGRATION_VERSION = 180;

const CITIES_12 = [
  'Đà Lạt',
  'Đà Nẵng',
  'Hội An',
  'Nha Trang',
  'Phú Quốc',
  'Sapa',
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Huế',
  'Hạ Long',
  'Quy Nhơn',
  'Vũng Tàu',
];

const FIRST_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ'];
const MIDDLE_NAMES = ['Minh', 'Hoàng', 'Thị', 'Gia', 'Thanh', 'Đức', 'Ngọc', 'Quốc', 'Bảo', 'Hải'];
const LAST_NAMES = ['An', 'Anh', 'Bảo', 'Bình', 'Chi', 'Dũng', 'Dương', 'Hà', 'Huy', 'Khang', 'Khánh', 'Lan', 'Linh', 'Long', 'Minh', 'My', 'Nam', 'Ngân', 'Nhi', 'Phong', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trang', 'Tuấn', 'Vy'];

function seededName(i: number): string {
  return `${FIRST_NAMES[i % FIRST_NAMES.length]} ${MIDDLE_NAMES[(i * 3) % MIDDLE_NAMES.length]} ${LAST_NAMES[(i * 7) % LAST_NAMES.length]}`;
}

export function generateV180MegaSeed(baseDb: DemoDatabase): MegaReleaseDatabase {
  const now = '2026-12-21T08:00:00.000Z';
  const basePropId = baseDb.properties[0]?.id ?? 'prop-dalat-01';
  const baseCompId = baseDb.properties[0]?.companyId ?? 'comp-01';

  // ------------------------------------------------------------------
  // PHASE 07: 3 Business Groups, 6 Legal Companies, 15 Property IDs
  // ------------------------------------------------------------------
  const businessGroups: BusinessGroup[] = [
    { id: 'grp-01', name: 'Đông Dương Hospitality Group', code: 'DDHG', companyIds: ['comp-01', 'comp-02'] },
    { id: 'grp-02', name: 'Mekong Coastal Resorts & Mobility', code: 'MCRM', companyIds: ['comp-03', 'comp-04'] },
    { id: 'grp-03', name: 'Highlands Boutique & Experiences', code: 'HBE', companyIds: ['comp-05', 'comp-06'] },
  ];

  const existingPropIds = baseDb.properties.map((p) => p.id);
  const allPropIds = Array.from({ length: 15 }, (_, idx) => existingPropIds[idx] ?? `prop-mega-${String(idx + 1).padStart(2, '0')}`);

  const legalCompanies: LegalCompanyMeta[] = [
    { id: 'comp-01', groupId: 'grp-01', name: 'Công ty TNHH Lưu Trú Đông Dương', taxCode: '0311223301', currency: 'VND', propertyIds: allPropIds.slice(0, 3) },
    { id: 'comp-02', groupId: 'grp-01', name: 'Công ty TNHH Vận Tải & Du Lịch Đông Dương', taxCode: '0311223302', currency: 'VND', propertyIds: allPropIds.slice(3, 6) },
    { id: 'comp-03', groupId: 'grp-02', name: 'Mekong Beach Resorts JSC', taxCode: '0311223303', currency: 'VND', propertyIds: allPropIds.slice(6, 9) },
    { id: 'comp-04', groupId: 'grp-02', name: 'Mekong F&B & Coffee Co., Ltd', taxCode: '0311223304', currency: 'VND', propertyIds: allPropIds.slice(9, 11) },
    { id: 'comp-05', groupId: 'grp-03', name: 'Highlands Boutique Villa Corp', taxCode: '0311223305', currency: 'VND', propertyIds: allPropIds.slice(11, 13) },
    { id: 'comp-06', groupId: 'grp-03', name: 'Highlands Adventure & Tours Ltd', taxCode: '0311223306', currency: 'VND', propertyIds: allPropIds.slice(13, 15) },
  ];

  // Shared Capability Registry
  const serviceCodes: HospitalityServiceCode[] = [
    'ACCOMMODATION',
    'MOTORBIKE_RENTAL',
    'ELECTRIC_VEHICLE_RENTAL',
    'SELF_DRIVE_CAR',
    'AIRPORT_TRANSFER',
    'LOCAL_TOUR',
    'RESTAURANT',
    'COFFEE_SHOP',
    'TRAVEL_EQUIPMENT',
  ];
  const capabilities: CapabilityRegistryEntry[] = allPropIds.slice(0, 5).flatMap((propId, pi) =>
    serviceCodes.map((sc, si) => ({
      id: `cap-${pi}-${si}`,
      companyId: legalCompanies[pi % legalCompanies.length].id,
      propertyId: propId,
      serviceCode: sc,
      ownershipModel: si % 4 === 2 ? 'PARTNER' : si % 4 === 1 ? 'HYBRID' : 'OWNED',
      status: 'ENABLED',
      openTime: '06:00',
      closeTime: '22:30',
      estimatedLeadMinutes: 15 + (si % 3) * 15,
      allowAfterCheckout: sc === 'TRAVEL_EQUIPMENT' || sc === 'AIRPORT_TRANSFER' || sc === 'MOTORBIKE_RENTAL',
      updatedAt: now,
    })),
  );

  // ------------------------------------------------------------------
  // PHASE 01: Partner Rental Inbox, Deposit Ledger, Cashier Shifts, Independent Accounts
  // ------------------------------------------------------------------
  const existingRentals = baseDb.v14?.rentals ?? [];
  const supplierRequests: SupplierInboxRequest[] = Array.from({ length: 18 }, (_, i) => {
    const rental = existingRentals[i % Math.max(1, existingRentals.length)];
    const statuses: SupplierInboxRequest['status'][] = ['SENT', 'ACCEPTED', 'COUNTEROFFERED', 'ACCEPTED', 'REJECTED', 'TIMEOUT', 'REASSIGNED'];
    const basePrice = 220000 + (i % 6) * 85000;
    return {
      id: `sreq-${i + 1}`,
      rentalId: rental?.id ?? `rent-seed-${i + 1}`,
      rentalNumber: rental?.rentalNumber ?? `MOB-2026${String(i + 1).padStart(3, '0')}`,
      propertyId: allPropIds[i % 5],
      supplierPartnerId: `partner-mob-${(i % 6) + 1}`,
      supplierPartnerName: ['Đà Lạt Moto Express', 'Miền Trung Auto Fleet', 'Phú Quốc E-Ride', 'Hội An Green Bike', 'Sapa Highland 4x4', 'Sài Gòn Premium Car'][i % 6],
      requestedVehicleCategory: ['Scooter 125cc', 'EV Scooter', 'Sedan 5-Seat', 'SUV 7-Seat', 'Cruiser Motorbike'][i % 5],
      pickupAt: `2026-12-${String(21 + (i % 5)).padStart(2, '0')}T09:00:00.000Z`,
      returnAt: `2026-12-${String(23 + (i % 5)).padStart(2, '0')}T18:00:00.000Z`,
      originalPriceVnd: basePrice,
      offeredPriceVnd: i % 7 === 2 ? basePrice + 40000 : basePrice,
      alternativeVehicleLabel: i % 7 === 2 ? 'Honda Lead 125 ABS (2025)' : undefined,
      deliveryConfirmed: i % 3 === 0,
      pickupConfirmed: i % 4 === 0,
      status: statuses[i % statuses.length],
      responseDeadlineAt: `2026-12-21T${String(10 + (i % 8)).padStart(2, '0')}:00:00.000Z`,
      note: i % 7 === 2 ? 'Đề xuất đổi dòng xe mới hơn cùng phân khúc' : undefined,
      createdAt: now,
      updatedAt: now,
    };
  });

  const depositLedger: DepositLedgerEntry[] = [];
  for (let i = 0; i < 32; i++) {
    const rId = existingRentals[i]?.id ?? `rent-dep-${i + 1}`;
    const amt = i % 3 === 0 ? 1500000 : i % 3 === 1 ? 1000000 : 2000000;
    depositLedger.push({
      id: `dep-col-${i + 1}`,
      idempotencyKey: `idem-dep-col-${rId}`,
      rentalId: rId,
      propertyId: allPropIds[i % 5],
      kind: 'COLLECTION',
      amountVnd: amt,
      method: i % 2 === 0 ? 'CASH' : 'BANK_TRANSFER',
      authorizedBy: 'Nguyễn Minh An',
      note: 'Thu tiền cọc nhận xe',
      createdAt: `2026-12-${String(10 + (i % 10)).padStart(2, '0')}T09:00:00.000Z`,
    });
    if (i < 12) {
      depositLedger.push({
        id: `dep-ref-${i + 1}`,
        idempotencyKey: `idem-dep-ref-${rId}`,
        rentalId: rId,
        propertyId: allPropIds[i % 5],
        kind: 'REFUND',
        amountVnd: i === 5 ? amt - 250000 : amt,
        method: i % 2 === 0 ? 'CASH' : 'BANK_TRANSFER',
        authorizedBy: 'Trần Hoàng Bảo',
        note: i === 5 ? 'Hoàn cọc sau khấu trừ xăng & trễ giờ' : 'Hoàn đủ tiền cọc khi trả xe',
        createdAt: `2026-12-${String(12 + (i % 8)).padStart(2, '0')}T17:00:00.000Z`,
      });
    }
    if (i === 5) {
      depositLedger.push({
        id: `dep-ded-${i + 1}`,
        idempotencyKey: `idem-dep-ded-${rId}`,
        rentalId: rId,
        propertyId: allPropIds[i % 5],
        kind: 'DEDUCTION',
        amountVnd: 250000,
        method: 'CASH',
        authorizedBy: 'Trần Hoàng Bảo',
        note: 'Khấu trừ trầy nhẹ gương trái và nhiên liệu',
        createdAt: '2026-12-17T16:50:00.000Z',
      });
    }
  }

  const independentAccounts: IndependentGuestAccount[] = [
    {
      id: 'iga-001',
      sourceReservationId: baseDb.reservations[0]?.id ?? 'res-001',
      guestName: seededName(1),
      guestPhone: '0901234567',
      propertyId: basePropId,
      companyId: baseCompId,
      transferredServiceIds: [existingRentals[0]?.id ?? 'rent-01'],
      balanceDueVnd: 450000,
      depositHeldVnd: 1500000,
      status: 'OPEN',
      createdAt: now,
    },
    {
      id: 'iga-002',
      sourceReservationId: baseDb.reservations[1]?.id ?? 'res-002',
      guestName: seededName(4),
      guestPhone: '0912345678',
      propertyId: basePropId,
      companyId: baseCompId,
      transferredServiceIds: [existingRentals[1]?.id ?? 'rent-02'],
      balanceDueVnd: 0,
      depositHeldVnd: 0,
      status: 'SETTLED',
      createdAt: '2026-12-19T11:00:00.000Z',
      settledAt: '2026-12-20T18:00:00.000Z',
    },
  ];

  // 30 Cashier Shifts
  const cashierShifts: CashierShift[] = Array.from({ length: 30 }, (_, i) => {
    const opening = 3000000;
    const cashSales = 1200000 + (i % 7) * 450000;
    const expected = opening + cashSales;
    const isClosed = i < 28;
    const hasDiff = i === 12 || i === 21;
    const discrepancy = hasDiff ? (i === 12 ? -50000 : 20000) : 0;
    return {
      id: `shift-${i + 1}`,
      shiftNumber: `SH-2026-${String(i + 1).padStart(3, '0')}`,
      companyId: legalCompanies[i % legalCompanies.length].id,
      propertyId: allPropIds[i % 5],
      cashierId: `emp-${(i % 6) + 1}`,
      cashierName: seededName(i + 2),
      openingCashVnd: opening,
      expectedClosingCashVnd: expected,
      actualClosingCashVnd: isClosed ? expected + discrepancy : undefined,
      discrepancyVnd: isClosed ? discrepancy : undefined,
      nonCashTotalVnd: 4500000 + (i % 5) * 900000,
      status: i >= 28 ? 'OPEN' : hasDiff ? 'PENDING_APPROVAL' : 'CLOSED',
      entries: [
        {
          id: `cse-${i + 1}-1`,
          idempotencyKey: `idem-cse-${i + 1}-1`,
          shiftId: `shift-${i + 1}`,
          kind: 'CASH_SALE',
          amountVnd: cashSales,
          referenceId: `FOL-${i + 100}`,
          note: 'Thu tiền mặt tại quầy lễ tân',
          createdAt: now,
        },
      ],
      approvedBy: isClosed && !hasDiff ? 'Nguyễn Quốc Trưởng' : undefined,
      openedAt: `2026-12-${String(Math.max(1, i - 8)).padStart(2, '0')}T06:00:00.000Z`,
      closedAt: isClosed ? `2026-12-${String(Math.max(1, i - 8)).padStart(2, '0')}T22:00:00.000Z` : undefined,
    };
  });

  // ------------------------------------------------------------------
  // PHASE 02: QR Locations, 100 Service Requests, 50 Luggage Records
  // ------------------------------------------------------------------
  const qrLocations: QrLocationEntry[] = [
    buildSafeQrEntry({ propertyId: basePropId, kind: 'PROPERTY', label: 'Main Lobby QR', locationCode: 'LOBBY-01' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'RECEPTION', label: 'Front Desk Check-in QR', locationCode: 'DESK-01' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'ROOM', label: 'Room 101', locationCode: 'RM-101' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'ROOM', label: 'Room 102', locationCode: 'RM-102' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'ROOM', label: 'Room 201', locationCode: 'RM-201' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'TABLE', label: 'Cafe Table T01', locationCode: 'CAFE-T01' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'RESTAURANT', label: 'Bistro Terrace', locationCode: 'REST-TER' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'POOL', label: 'Infinity Pool Bar', locationCode: 'POOL-01' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'SPA', label: 'Herbal Spa Desk', locationCode: 'SPA-01' }),
    buildSafeQrEntry({ propertyId: basePropId, kind: 'RENTAL_COUNTER', label: 'Mobility Desk', locationCode: 'MOB-01' }),
  ];

  const reqDepts: ServiceRequestRecord['department'][] = ['FRONT_DESK', 'HOUSEKEEPING', 'MAINTENANCE', 'FNB', 'MOBILITY', 'SPA', 'TOUR_DESK', 'LUGGAGE'];
  const reqStatuses: ServiceRequestRecord['status'][] = ['NEW', 'ACKNOWLEDGED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_GUEST', 'COMPLETED', 'COMPLETED', 'ESCALATED'];
  const reqTitles = ['Thêm khăn tắm & nước suối', 'Đặt xe máy tay ga giao sảnh', 'Đón sân bay Liên Khương', 'Gọi đồ uống cà phê lên phòng', 'Sửa điều hòa phòng tắm', 'Giặt ủi nhanh trong ngày', 'Tư vấn tour săn mây sáng', 'Nhận ký gửi hành lý sau check-out'];
  const serviceRequests: ServiceRequestRecord[] = Array.from({ length: 100 }, (_, i) => ({
    id: `sr-${i + 1}`,
    requestNumber: `SR-${String(2026001 + i)}`,
    propertyId: allPropIds[i % 5],
    companyId: legalCompanies[i % legalCompanies.length].id,
    reservationId: baseDb.reservations[i % Math.max(1, baseDb.reservations.length)]?.id,
    roomNumber: `${101 + (i % 4) * 100 + (i % 8)}`,
    guestName: seededName(i + 5),
    department: reqDepts[i % reqDepts.length],
    serviceType: reqDepts[i % reqDepts.length],
    title: reqTitles[i % reqTitles.length],
    priority: i % 10 === 0 ? 'URGENT' : i % 4 === 0 ? 'HIGH' : 'NORMAL',
    status: reqStatuses[i % reqStatuses.length],
    assignedTo: seededName((i * 2) % 20),
    estimatedMinutes: 15 + (i % 4) * 10,
    priceVnd: i % 3 === 0 ? 120000 : 0,
    createdAt: `2026-12-21T0${i % 8}:${String((i * 7) % 60).padStart(2, '0')}:00.000Z`,
  }));

  const luggageRecords: LuggageRecord[] = Array.from({ length: 50 }, (_, i) => {
    const mode: LuggageRecord['feeMode'] = i % 4 === 0 ? 'FREE' : i % 4 === 1 ? 'HOURLY' : i % 4 === 2 ? 'DAILY' : 'CUSTOM';
    const statuses: LuggageRecord['status'][] = ['RECEIVED', 'STORED', 'READY_FOR_COLLECTION', 'COLLECTED', 'OVERDUE', 'STORED'];
    const rate = mode === 'FREE' ? 0 : mode === 'HOURLY' ? 20000 : mode === 'DAILY' ? 50000 : 80000;
    return {
      id: `lug-${i + 1}`,
      tagNumber: `TAG-${String(1001 + i)}`,
      claimCode: `CLM${String(4100 + i * 7).slice(-4)}`,
      propertyId: allPropIds[i % 5],
      companyId: legalCompanies[i % legalCompanies.length].id,
      customerKind: i % 4 === 0 ? 'RESERVATION_GUEST' : i % 4 === 1 ? 'CHECKED_IN_GUEST' : i % 4 === 2 ? 'CHECKED_OUT_GUEST' : 'WALK_IN',
      reservationId: baseDb.reservations[i % Math.max(1, baseDb.reservations.length)]?.id,
      guestName: seededName(i + 11),
      guestPhone: `090${String(1000000 + i * 1234).slice(-7)}`,
      pieces: 1 + (i % 3),
      itemType: ['Vali cứng 24"', 'Balo du lịch', 'Túi golf', 'Hộp quà đặc sản', 'Vali xách tay'][i % 5],
      description: 'Đã kiểm đếm & niêm phong thẻ giấy',
      color: ['Đen', 'Xanh navy', 'Bạc', 'Đỏ đô', 'Be'][i % 5],
      storageLocation: i % 2 === 0 ? 'Phòng Hành Lý A' : 'Tủ Khóa Sảnh B',
      shelfOrLocker: `K${(i % 6) + 1}-L${(i % 4) + 1}`,
      receivedAt: '2026-12-21T07:30:00.000Z',
      expectedCollectionAt: '2026-12-21T18:00:00.000Z',
      actualCollectionAt: statuses[i % statuses.length] === 'COLLECTED' ? '2026-12-21T16:15:00.000Z' : undefined,
      receivedBy: 'Lê Thanh Bình',
      releasedBy: statuses[i % statuses.length] === 'COLLECTED' ? 'Lê Thanh Bình' : undefined,
      feeMode: mode,
      unitRateVnd: rate,
      totalFeeVnd: rate * (1 + (i % 3)),
      status: statuses[i % statuses.length],
      postedToFolio: false,
    };
  });

  const guestJourney: GuestJourneyEvent[] = [
    { id: 'gj-1', timestamp: '2026-12-20T10:00:00.000Z', reservationId: baseDb.reservations[0]?.id, guestName: seededName(1), category: 'RESERVATION', title: 'Đặt phòng Deluxe Garden View (2 đêm)', amountVnd: 3200000, refId: baseDb.reservations[0]?.id ?? 'res-01' },
    { id: 'gj-2', timestamp: '2026-12-21T09:15:00.000Z', reservationId: baseDb.reservations[0]?.id, guestName: seededName(1), category: 'LUGGAGE', title: 'Ký gửi 2 kiện hành lý (TAG-1001)', amountVnd: 0, refId: 'lug-1' },
    { id: 'gj-3', timestamp: '2026-12-21T10:00:00.000Z', reservationId: baseDb.reservations[0]?.id, guestName: seededName(1), category: 'VEHICLE_RENTAL', title: 'Thuê xe máy tay ga + Thu cọc 1,500,000 VND', amountVnd: 220000, refId: existingRentals[0]?.id ?? 'rent-01' },
    { id: 'gj-4', timestamp: '2026-12-21T11:30:00.000Z', reservationId: baseDb.reservations[0]?.id, guestName: seededName(1), category: 'SERVICE_REQUEST', title: 'Yêu cầu cà phê sáng tại phòng', amountVnd: 120000, refId: 'sr-1' },
  ];

  // ------------------------------------------------------------------
  // PHASE 03: 150 Equipment Assets & Packages
  // ------------------------------------------------------------------
  const equipCatalog = [
    { cat: 'Camping', name: 'Lều Coleman 4 người', brand: 'Coleman', cost: 4200000, daily: 250000, dep: 500000, mode: 'SERIALIZED_ASSET' as const },
    { cat: 'Camera', name: 'Action Cam GoPro Hero 12', brand: 'GoPro', cost: 9800000, daily: 350000, dep: 2000000, mode: 'SERIALIZED_ASSET' as const },
    { cat: 'Water Sports', name: 'SUP Bơm Hơi Aqua Marina', brand: 'Aqua Marina', cost: 11500000, daily: 400000, dep: 1500000, mode: 'SERIALIZED_ASSET' as const },
    { cat: 'Audio', name: 'Loa Bluetooth JBL PartyBox', brand: 'JBL', cost: 8500000, daily: 300000, dep: 1000000, mode: 'SERIALIZED_ASSET' as const },
    { cat: 'Family', name: 'Xe đẩy em bé gấp gọn', brand: 'Chicco', cost: 4500000, daily: 150000, dep: 500000, mode: 'SERIALIZED_ASSET' as const },
    { cat: 'Cycling', name: 'Mũ bảo hiểm chuẩn 3/4', brand: 'Andes', cost: 450000, daily: 30000, dep: 100000, mode: 'QUANTITY_BASED_ASSET' as const },
    { cat: 'Camping', name: 'Ghế xếp dã ngoại nhôm', brand: 'Naturehike', cost: 650000, daily: 40000, dep: 150000, mode: 'QUANTITY_BASED_ASSET' as const },
    { cat: 'Trekking', name: 'Gậy leo núi carbon', brand: 'Black Diamond', cost: 900000, daily: 50000, dep: 200000, mode: 'QUANTITY_BASED_ASSET' as const },
    { cat: 'Beach', name: 'Áo phao bơi tiêu chuẩn', brand: 'Bestway', cost: 350000, daily: 35000, dep: 100000, mode: 'QUANTITY_BASED_ASSET' as const },
    { cat: 'Business', name: 'Máy chiếu di động mini', brand: 'Anker', cost: 7200000, daily: 320000, dep: 1500000, mode: 'SERIALIZED_ASSET' as const },
  ];

  const equipmentAssets: EquipmentAsset[] = Array.from({ length: 150 }, (_, i) => {
    const tpl = equipCatalog[i % equipCatalog.length];
    const totalQty = tpl.mode === 'SERIALIZED_ASSET' ? 1 : 10;
    const availQty = tpl.mode === 'SERIALIZED_ASSET' ? (i % 7 === 0 ? 0 : 1) : 6 + (i % 5);
    return {
      id: `eq-${i + 1}`,
      assetCode: `AST-${String(1001 + i)}`,
      sku: `SKU-EQ-${String(100 + (i % equipCatalog.length))}`,
      companyId: legalCompanies[i % legalCompanies.length].id,
      propertyId: allPropIds[i % 5],
      department: 'EQUIPMENT_DESK',
      category: tpl.cat,
      name: `${tpl.name} #${Math.floor(i / equipCatalog.length) + 1}`,
      brand: tpl.brand,
      model: `2026-V${(i % 3) + 1}`,
      trackingMode: tpl.mode,
      serialNumber: tpl.mode === 'SERIALIZED_ASSET' ? `SN-${tpl.brand.slice(0, 3).toUpperCase()}-${202600 + i}` : undefined,
      barcode: `89300${String(10000 + i)}`,
      qrRef: `/guest?eq=AST-${String(1001 + i)}`,
      purchaseDate: '2026-01-15',
      purchaseCostVnd: tpl.cost,
      replacementValueVnd: Math.round(tpl.cost * 1.15),
      hourlyRateVnd: Math.round(tpl.daily / 4),
      dailyRateVnd: tpl.daily,
      depositVnd: tpl.dep,
      totalQuantity: totalQty,
      availableQuantity: availQty,
      storageLocation: 'Kho Thiết Bị Trung Tâm',
      ownerName: 'Property Owned',
      condition: i % 19 === 0 ? 'NEEDS_REPAIR' : 'GOOD',
      maintenancePolicy: 'Kiểm tra mỗi 30 lượt thuê',
      maintenanceCostTotalVnd: (i % 5) * 180000,
      revenueTotalVnd: 1200000 + (i % 9) * 450000,
      active: true,
    };
  });

  const equipmentPackages: EquipmentPackage[] = [
    {
      id: 'pkg-camp-01',
      code: 'PKG-CAMP-4P',
      propertyId: basePropId,
      name: 'Gói Cắm Trại 4 Người (Lều + 4 Ghế + Loa)',
      dailyRateVnd: 580000,
      depositVnd: 1200000,
      components: [
        { assetId: 'eq-1', quantity: 1 },
        { assetId: 'eq-7', quantity: 2 },
        { assetId: 'eq-4', quantity: 1 },
      ],
      active: true,
    },
    {
      id: 'pkg-sup-01',
      code: 'PKG-SUP-SUNSET',
      propertyId: basePropId,
      name: 'Gói Chèo SUP Hoàng Hôn (SUP + Áo phao + GoPro)',
      dailyRateVnd: 690000,
      depositVnd: 2500000,
      components: [
        { assetId: 'eq-3', quantity: 1 },
        { assetId: 'eq-9', quantity: 2 },
        { assetId: 'eq-2', quantity: 1 },
      ],
      active: true,
    },
  ];

  const equipmentRentals: EquipmentRentalRecord[] = [
    {
      id: 'eqr-01',
      rentalNumber: 'EQ-2026-001',
      companyId: baseCompId,
      propertyId: basePropId,
      packageId: 'pkg-camp-01',
      guestName: seededName(3),
      guestPhone: '0909112233',
      pickupAt: '2026-12-21T08:00:00.000Z',
      returnAt: '2026-12-22T17:00:00.000Z',
      items: [{ assetId: 'eq-1', quantityIssued: 1, quantityReturned: 0, damagedQuantity: 0, missingQuantity: 0, damageChargeVnd: 0 }],
      rentalSubtotalVnd: 580000,
      depositRequiredVnd: 1200000,
      depositCollectedVnd: 1200000,
      depositRefundedVnd: 0,
      damageChargesVnd: 0,
      status: 'ISSUED',
      createdAt: now,
    },
  ];

  // ------------------------------------------------------------------
  // PHASE 04 & 05: 40 Tours, 30 Attractions, 60 Departures, 20 Guides, 20 Drivers
  // ------------------------------------------------------------------
  const tourKinds: TourProductV15['kind'][] = ['HALF_DAY', 'FULL_DAY', 'COFFEE_FARM', 'CULINARY', 'CULTURAL', 'ADVENTURE', 'CITY', 'ISLAND'];
  const tourProducts: TourProductV15[] = Array.from({ length: 40 }, (_, i) => {
    const city = CITIES_12[i % CITIES_12.length];
    const adult = 450000 + (i % 8) * 180000;
    return {
      id: `tour-${i + 1}`,
      tourCode: `TR-${String(101 + i)}`,
      companyId: legalCompanies[i % legalCompanies.length].id,
      propertyId: allPropIds[i % 5],
      name: `${city} ${['Săn Mây & Cà Phê', 'Khám Phá Ẩm Thực Đêm', 'City Tour Di Sản', 'Trekking Rừng Thông', 'Du Thuyền Hoàng Hôn', 'Làng Nghề Truyền Thống', 'Chèo SUP Bình Minh', 'Foodie & Workshop'][i % 8]}`,
      destination: city,
      departurePoint: 'Sảnh chính khách sạn',
      pickupLocations: ['Sảnh chính', 'Trung tâm thành phố', 'Sân bay'],
      kind: tourKinds[i % tourKinds.length],
      durationLabel: i % 2 === 0 ? '4 giờ' : '8 giờ',
      itinerary: '08:00 Đón khách • 09:00 Trải nghiệm chính • 11:30 Ăn trưa địa phương • 15:00 Trả khách',
      inclusions: ['Xe đưa đón', 'Hướng dẫn viên', 'Nước suối', 'Bảo hiểm du lịch'],
      exclusions: ['Chi phí cá nhân', 'Tiền tip'],
      minParticipants: 2,
      maxParticipants: 16,
      languages: ['vi', 'en'],
      supplierId: `sup-tour-${(i % 6) + 1}`,
      supplierCostAdultVnd: Math.round(adult * 0.68),
      retailPriceAdultVnd: adult,
      retailPriceChildVnd: Math.round(adult * 0.7),
      retailPriceSeniorVnd: Math.round(adult * 0.85),
      agentPriceAdultVnd: Math.round(adult * 0.82),
      guestDiscountPercent: 5,
      hotelCommissionPercent: 12,
      salesCommissionPercent: 5,
      cutoffHours: 6,
      cancellationPolicy: 'Miễn phí hủy trước 24 giờ',
      active: true,
    };
  });

  const attractionProducts: AttractionTicketProduct[] = Array.from({ length: 30 }, (_, i) => {
    const city = CITIES_12[i % CITIES_12.length];
    const tTypes: AttractionTicketProduct['ticketType'][] = ['FIXED_DATE', 'OPEN_DATE', 'TIME_SLOT', 'SINGLE_USE', 'MULTI_ENTRY'];
    const retail = 120000 + (i % 7) * 95000;
    return {
      id: `attr-${i + 1}`,
      code: `AT${String(i + 1).padStart(2, '0')}`,
      propertyId: allPropIds[i % 5],
      supplierId: `sup-attr-${(i % 5) + 1}`,
      name: `Vé ${['Cáp Treo', 'Vườn Hoa Thành Phố', 'Bảo Tàng Nghệ Thuật', 'Công Viên Nước', 'Làng Văn Hóa', 'Show Diễn Thực Cảnh'][i % 6]} ${city}`,
      destination: city,
      category: ['Cable Car', 'Garden', 'Museum', 'Theme Park', 'Show'][i % 5],
      ticketType: tTypes[i % tTypes.length],
      maxUses: tTypes[i % tTypes.length] === 'MULTI_ENTRY' ? 3 : 1,
      capacityPerDay: 150,
      supplierCostVnd: Math.round(retail * 0.75),
      retailPriceVnd: retail,
      isDemoTicket: true,
      active: true,
    };
  });

  const issuedTickets: IssuedAttractionTicket[] = Array.from({ length: 16 }, (_, i) => {
    const prod = attractionProducts[i];
    return {
      id: `itkt-${i + 1}`,
      ticketNumber: `DEMO-TKT-${String(5001 + i)}`,
      productId: prod.id,
      qrPayload: `DEMO_TICKET|${prod.code}|500${i + 1}|2026-12-21`,
      guestName: seededName(i + 2),
      validDate: '2026-12-21',
      usesUsed: i < 4 ? 1 : 0,
      maxUses: prod.maxUses,
      unitPriceVnd: prod.retailPriceVnd,
      status: i < 4 && prod.maxUses === 1 ? 'REDEEMED' : 'ISSUED',
      isDemoTicket: true,
      redemptionHistory: i < 4 ? [{ redeemedAt: '2026-12-21T09:15:00.000Z', staffName: 'Trần Thu Thảo' }] : [],
      createdAt: now,
    };
  });

  const agencyAgreements: TravelAgencyAgreement[] = [
    { id: 'ag-1', agencyPartnerId: 'partner-ag-1', agencyName: 'Saigon Sunrise Travel', agencyType: 'WHOLESALE_AGENCY', commissionPercent: 15, fixedCommissionVnd: 0, creditLimitVnd: 50000000, settlementDays: 15, status: 'ACTIVE', validUntil: '2027-12-31' },
    { id: 'ag-2', agencyPartnerId: 'partner-ag-2', agencyName: 'Dalat Local Explorers', agencyType: 'LOCAL_PROVIDER', commissionPercent: 18, fixedCommissionVnd: 0, creditLimitVnd: 30000000, settlementDays: 7, status: 'ACTIVE', validUntil: '2027-12-31' },
    { id: 'ag-3', agencyPartnerId: 'partner-ag-3', agencyName: 'Delta Holiday Desk (Tạm ngưng)', agencyType: 'RETAIL_AGENCY', commissionPercent: 12, fixedCommissionVnd: 0, creditLimitVnd: 10000000, settlementDays: 30, status: 'SUSPENDED', validUntil: '2027-06-30' },
  ];

  const guides: TourGuideRecord[] = Array.from({ length: 20 }, (_, i) => ({
    id: `guide-${i + 1}`,
    name: seededName(i + 20),
    kind: i % 3 === 0 ? 'INTERNAL' : i % 3 === 1 ? 'FREELANCE' : 'PARTNER',
    languages: i % 2 === 0 ? ['vi', 'en'] : ['vi', 'en', 'zh'],
    destinations: [CITIES_12[i % CITIES_12.length], CITIES_12[(i + 1) % CITIES_12.length]],
    dailyRateVnd: 750000 + (i % 4) * 150000,
    perTourRateVnd: 500000 + (i % 4) * 100000,
    rating: 4.5 + (i % 5) * 0.1,
    active: true,
  }));

  const drivers: DriverRecord[] = Array.from({ length: 20 }, (_, i) => ({
    id: `drv-${i + 1}`,
    name: seededName(i + 40),
    phone: `098${String(2000000 + i * 331).slice(-7)}`,
    licenseClass: i % 3 === 0 ? 'D' : i % 3 === 1 ? 'B2' : 'E',
    vehicleId: baseDb.v14?.fleetVehicles[i % Math.max(1, baseDb.v14.fleetVehicles.length)]?.id,
    active: true,
  }));

  const departures: TourDepartureOps[] = Array.from({ length: 60 }, (_, i) => {
    const day = 21 + (i % 9);
    const dateStr = `2026-12-${String(day).padStart(2, '0')}`;
    const cap = 12 + (i % 3) * 4;
    const confirmed = Math.min(cap, 2 + (i % 10));
    return {
      id: `dep-${i + 1}`,
      departureCode: `DEP-${String(202601 + i)}`,
      tourProductId: tourProducts[i % tourProducts.length].id,
      propertyId: allPropIds[i % 5],
      departureDate: dateStr,
      departureTime: i % 2 === 0 ? '07:30' : '13:30',
      endDate: dateStr,
      capacity: cap,
      minCapacity: 4,
      confirmedParticipants: confirmed,
      waitlistCount: confirmed === cap ? 2 : 0,
      assignedGuideId: guides[i % guides.length].id,
      assignedDriverId: drivers[i % drivers.length].id,
      estimatedCostVnd: 1800000 + (i % 5) * 400000,
      actualCostVnd: 1750000 + (i % 5) * 380000,
      status: confirmed >= cap ? 'CONFIRMED' : confirmed >= 4 ? 'MINIMUM_REACHED' : 'OPEN_FOR_BOOKING',
    };
  });

  const manifests: TourManifestEntry[] = departures.slice(0, 20).flatMap((d, di) =>
    Array.from({ length: 3 }, (_, pi) => ({
      id: `man-${di}-${pi}`,
      departureId: d.id,
      bookingRef: `TBK-${di + 10}-${pi + 1}`,
      guestName: seededName(di * 3 + pi),
      hotelName: baseDb.properties[0]?.name ?? 'NTrip Pro Flagship',
      pickupLocation: 'Sảnh chính khách sạn',
      pickupTime: d.departureTime,
      category: pi === 2 ? 'CHILD' : 'ADULT',
      checkedIn: pi === 0,
      attendanceStatus: pi === 0 ? 'CHECKED_IN' : 'EXPECTED',
    })),
  );

  const dispatches: DriverDispatchRecord[] = Array.from({ length: 24 }, (_, i) => {
    const statuses: DriverDispatchRecord['status'][] = ['REQUESTED', 'ASSIGNED', 'DRIVER_CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'PASSENGER_ON_BOARD', 'COMPLETED'];
    return {
      id: `dsp-${i + 1}`,
      dispatchNumber: `DSP-${String(3001 + i)}`,
      propertyId: allPropIds[i % 5],
      kind: i % 3 === 0 ? 'AIRPORT_PICKUP' : i % 3 === 1 ? 'AIRPORT_DROPOFF' : 'PRIVATE_TRANSFER',
      driverId: drivers[i % drivers.length].id,
      guestName: seededName(i + 18),
      passengerCount: 2 + (i % 4),
      pickupLocation: i % 2 === 0 ? 'Sân bay Liên Khương (DLI)' : 'Sảnh chính khách sạn',
      dropoffLocation: i % 2 === 0 ? 'Khách sạn NTrip Pro' : 'Ga cáp treo Đồi Robin',
      pickupAt: `2026-12-21T${String(6 + (i % 14)).padStart(2, '0')}:30:00.000Z`,
      flightRef: i % 2 === 0 ? `VN138${i % 9}` : undefined,
      customerPriceVnd: 350000 + (i % 4) * 150000,
      driverCostVnd: 180000,
      supplierCostVnd: 0,
      status: statuses[i % statuses.length],
      createdAt: now,
    };
  });

  const tourExpenses: TourExpenseRecord[] = departures.slice(0, 12).map((d, i) => ({
    id: `texp-${i + 1}`,
    departureId: d.id,
    category: i % 2 === 0 ? 'GUIDE' : 'FUEL',
    amountVnd: i % 2 === 0 ? 500000 : 320000,
    note: i % 2 === 0 ? 'Chi phí hướng dẫn viên theo lịch trình' : 'Nhiên liệu tuyến đón trả khách',
    createdAt: now,
  }));

  // ------------------------------------------------------------------
  // PHASE 06: 10 Outlets, 150 POS Products, 60 Recipes, 150 SKUs, 300 Orders
  // ------------------------------------------------------------------
  const outletDefs: Array<{ name: string; kind: PosOutlet['kind'] }> = [
    { name: 'Pine Hill Bistro', kind: 'RESTAURANT' },
    { name: 'Cloud Roastery Cafe', kind: 'COFFEE_SHOP' },
    { name: 'Sunset Rooftop Bar', kind: 'BAR' },
    { name: 'Infinity Pool Bar', kind: 'POOL_BAR' },
    { name: 'Morning Garden Buffet', kind: 'BREAKFAST' },
    { name: 'In-Room Minibar Service', kind: 'MINIBAR' },
    { name: 'Local Craft & Gift Shop', kind: 'GIFT_SHOP' },
    { name: 'Lobby Express Mart', kind: 'CONVENIENCE' },
    { name: 'Reception Coffee Counter', kind: 'RECEPTION_COUNTER' },
    { name: 'Coastal Seafood Pavilion', kind: 'RESTAURANT' },
  ];
  const outlets: PosOutlet[] = outletDefs.map((o, i) => ({
    id: `out-${i + 1}`,
    propertyId: allPropIds[i % 5],
    companyId: legalCompanies[i % legalCompanies.length].id,
    name: o.name,
    kind: o.kind,
    defaultWarehouseId: `wh-${(i % 3) + 1}`,
    active: true,
  }));

  const warehouses: InventoryWarehouse[] = [
    { id: 'wh-1', propertyId: basePropId, companyId: baseCompId, name: 'Kho Trung Tâm F&B', location: 'Tầng hầm B1', active: true },
    { id: 'wh-2', propertyId: basePropId, companyId: baseCompId, name: 'Kho Quầy Cà Phê', location: 'Tầng trệt - Cafe', active: true },
    { id: 'wh-3', propertyId: basePropId, companyId: baseCompId, name: 'Kho Minibar & Quà Tặng', location: 'Tầng 2 - Housekeeping', active: true },
  ];

  const tables: PosTable[] = Array.from({ length: 24 }, (_, i) => ({
    id: `tbl-${i + 1}`,
    outletId: outlets[i % 3].id,
    floor: i < 12 ? 'Tầng 1' : 'Sân thượng',
    zone: i % 2 === 0 ? 'Trong nhà' : 'Ngoài trời',
    tableNumber: `T${String(i + 1).padStart(2, '0')}`,
    capacity: i % 4 === 0 ? 6 : i % 2 === 0 ? 4 : 2,
    status: (['AVAILABLE', 'OCCUPIED', 'ORDERING', 'SERVED', 'PAYMENT_PENDING', 'CLEANING', 'RESERVED', 'AVAILABLE'] as PosTable['status'][])[i % 8],
  }));

  const baseSkus = [
    { code: 'BEAN-ARA', name: 'Hạt Cà Phê Arabica Cầu Đất', unit: 'g', cost: 420 },
    { code: 'MILK-FR', name: 'Sữa Tươi Thanh Trùng Đà Lạt', unit: 'ml', cost: 45 },
    { code: 'COND-MLK', name: 'Sữa Đặc Có Đường', unit: 'ml', cost: 55 },
    { code: 'SALT-CRM', name: 'Kem Muối Biển Đặc Biệt', unit: 'g', cost: 180 },
    { code: 'SYRUP-CAR', name: 'Syrup Caramel Monin', unit: 'ml', cost: 310 },
    { code: 'ICE-CUB', name: 'Đá Viên Tinh Khiết', unit: 'g', cost: 8 },
    { code: 'CUP-12OZ', name: 'Ly Giấy Takeaway 12oz', unit: 'pcs', cost: 1800 },
    { code: 'PASTA-SPG', name: 'Mì Ý Spaghetti Cao Cấp', unit: 'g', cost: 120 },
    { code: 'BEEF-AUS', name: 'Bò Úc Striploin', unit: 'g', cost: 390 },
    { code: 'MATCHA-JP', name: 'Bột Matcha Uji Nhật', unit: 'g', cost: 1100 },
  ];

  const inventorySkus: InventorySku[] = Array.from({ length: 150 }, (_, i) => {
    const b = baseSkus[i % baseSkus.length];
    const wh = warehouses[i % warehouses.length];
    const qty = i < 10 ? 25000 : 120 + (i % 15) * 40;
    const reorder = i < 10 ? 3000 : i % 12 === 0 ? 180 : 60;
    return {
      id: `sku-${i + 1}`,
      skuCode: `${b.code}-${String(i + 1).padStart(3, '0')}`,
      name: i < 10 ? b.name : `${b.name} (${wh.name.split(' ')[1]} #${i + 1})`,
      category: i % 3 === 0 ? 'Coffee & Beverage' : i % 3 === 1 ? 'Kitchen Raw' : 'Packaging',
      unit: b.unit,
      warehouseId: wh.id,
      quantityOnHand: qty,
      minStock: Math.round(reorder * 0.6),
      reorderPoint: reorder,
      weightedAvgCostVnd: b.cost,
      lots: [
        { lotCode: `LOT-A-${i + 1}`, expiryDate: '2027-01-15', quantity: Math.round(qty * 0.4), unitCostVnd: b.cost },
        { lotCode: `LOT-B-${i + 1}`, expiryDate: '2027-04-30', quantity: qty - Math.round(qty * 0.4), unitCostVnd: Math.round(b.cost * 1.05) },
      ],
      active: true,
    };
  });

  const menuBases = [
    { name: 'Cà phê Muối Đà Lạt', cat: 'Coffee', price: 45000, station: 'COFFEE_BAR' as const },
    { name: 'Bạc xỉu đá kem sữa', cat: 'Coffee', price: 49000, station: 'COFFEE_BAR' as const },
    { name: 'Latte Caramel Nóng', cat: 'Coffee', price: 59000, station: 'COFFEE_BAR' as const },
    { name: 'Matcha Latte Uji', cat: 'Tea & Matcha', price: 65000, station: 'BEVERAGE_BAR' as const },
    { name: 'Cold Brew Cam Sả', cat: 'Coffee', price: 55000, station: 'COFFEE_BAR' as const },
    { name: 'Croissant Bơ Pháp', cat: 'Bakery', price: 42000, station: 'BAKERY' as const },
    { name: 'Bò Úc Sốt Tiêu Xanh', cat: 'Main Course', price: 245000, station: 'HOT_KITCHEN' as const },
    { name: 'Mì Ý Hải Sản Kem Trứng', cat: 'Main Course', price: 165000, station: 'HOT_KITCHEN' as const },
    { name: 'Salad Bơ Cá Hồi', cat: 'Starter', price: 135000, station: 'COLD_KITCHEN' as const },
    { name: 'Nước Suối LaVie 500ml', cat: 'Minibar', price: 25000, station: 'ROOM_SERVICE' as const },
  ];

  const posProducts: PosMenuProduct[] = Array.from({ length: 150 }, (_, i) => {
    const m = menuBases[i % menuBases.length];
    return {
      id: `pprod-${i + 1}`,
      sku: `MENU-${String(1001 + i)}`,
      barcode: `89388${String(10000 + i)}`,
      outletId: outlets[i % outlets.length].id,
      category: m.cat,
      name: i < 10 ? m.name : `${m.name} (${outlets[i % outlets.length].name.split(' ')[0]} #${Math.floor(i / 10) + 1})`,
      sellingPriceVnd: m.price + (i % 3) * 5000,
      standardCostVnd: Math.round(m.price * 0.34),
      kdsStation: m.station,
      recipeId: i < 60 ? `rcp-${i + 1}` : undefined,
      active: true,
    };
  });

  // 60 Recipes/BOM
  const recipes: RecipeBom[] = Array.from({ length: 60 }, (_, i) => {
    const p = posProducts[i];
    const base: RecipeBom = {
      id: `rcp-${i + 1}`,
      productId: p.id,
      productName: p.name,
      yieldQty: 1,
      ingredients: [
        { skuId: 'sku-1', name: 'Hạt Cà Phê Arabica', quantity: 18, unit: 'g', unitCostVnd: 420, wastePercent: 3 },
        { skuId: 'sku-2', name: 'Sữa Tươi Thanh Trùng', quantity: 120, unit: 'ml', unitCostVnd: 45, wastePercent: 2 },
        { skuId: 'sku-7', name: 'Ly Giấy Takeaway 12oz', quantity: 1, unit: 'pcs', unitCostVnd: 1800, wastePercent: 0 },
      ],
      standardCostVnd: 0,
      sellingPriceVnd: p.sellingPriceVnd,
    };
    base.standardCostVnd = computeRecipeStandardCost(base).standardCostVnd;
    return base;
  });

  // 300 POS Orders
  const posOrders: PosOrder[] = Array.from({ length: 300 }, (_, i) => {
    const p = posProducts[i % 10];
    const qty = 1 + (i % 3);
    const sub = p.sellingPriceVnd * qty;
    const svc = Math.round(sub * 0.05);
    const tax = Math.round((sub + svc) * 0.08);
    const total = sub + svc + tax;
    const isPaid = i >= 12;
    return {
      id: `pord-${i + 1}`,
      orderNumber: `POS-${String(20260001 + i)}`,
      idempotencyKey: `idem-pos-${i + 1}`,
      propertyId: allPropIds[i % 5],
      companyId: legalCompanies[i % legalCompanies.length].id,
      outletId: outlets[i % 4].id,
      orderType: i % 5 === 0 ? 'ROOM_SERVICE' : i % 3 === 0 ? 'TAKEAWAY' : 'DINE_IN',
      tableId: i % 3 === 0 ? undefined : tables[i % tables.length].id,
      roomNumber: i % 5 === 0 ? `${101 + (i % 8)}` : undefined,
      guestName: seededName(i),
      lines: [
        {
          id: `pl-${i + 1}-1`,
          productId: p.id,
          name: p.name,
          quantity: qty,
          unitPriceVnd: p.sellingPriceVnd,
          modifierTotalVnd: 0,
          lineTotalVnd: sub,
          kdsStation: p.kdsStation,
          kdsStatus: isPaid ? 'SERVED' : (['NEW', 'ACKNOWLEDGED', 'PREPARING', 'READY'] as const)[i % 4],
        },
      ],
      subtotalVnd: sub,
      discountVnd: 0,
      serviceChargeVnd: svc,
      taxVnd: tax,
      totalVnd: total,
      paidVnd: isPaid ? total : 0,
      paymentMethod: isPaid ? (i % 4 === 0 ? 'CHARGE_TO_ROOM' : i % 2 === 0 ? 'CARD' : 'CASH') : undefined,
      status: isPaid ? 'PAID' : i % 2 === 0 ? 'PREPARING' : 'OPEN',
      inventoryDeducted: isPaid,
      createdAt: `2026-12-${String(1 + (i % 21)).padStart(2, '0')}T${String(7 + (i % 13)).padStart(2, '0')}:15:00.000Z`,
    };
  });

  const minibarEntries: MinibarConsumption[] = [
    {
      id: 'mb-1',
      idempotencyKey: 'idem-mb-101-20261221-sku10',
      propertyId: basePropId,
      roomNumber: '101',
      reservationId: baseDb.reservations[0]?.id,
      productId: 'pprod-10',
      productName: 'Nước Suối LaVie 500ml',
      quantity: 2,
      unitPriceVnd: 25000,
      totalVnd: 50000,
      recordedBy: 'Phạm Thị Lan',
      postedToFolio: true,
      createdAt: now,
    },
  ];

  const inventoryMovements: InventoryMovement[] = [
    {
      id: 'mov-init-1',
      idempotencyKey: 'idem-mov-init-1',
      warehouseId: 'wh-1',
      skuId: 'sku-1',
      movementType: 'OPENING',
      quantityDelta: 25000,
      unitCostVnd: 420,
      totalCostVnd: 10500000,
      sourceRef: 'OPENING-2026',
      lotCode: 'LOT-A-1',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const purchaseOrders: ProcurementOrder[] = [
    {
      id: 'po-1',
      poNumber: 'PO-2026-001',
      propertyId: basePropId,
      supplierId: 'sup-roaster-1',
      supplierName: 'Cầu Đất Coffee Roasters',
      warehouseId: 'wh-2',
      lines: [
        { skuId: 'sku-1', name: 'Hạt Cà Phê Arabica Cầu Đất', qtyOrdered: 10000, qtyReceived: 6000, unitCostVnd: 430 },
      ],
      totalVnd: 4300000,
      paidVnd: 2000000,
      status: 'PARTIAL_RECEIVED',
      createdAt: '2026-12-18T09:00:00.000Z',
    },
    {
      id: 'po-2',
      poNumber: 'PO-2026-002',
      propertyId: basePropId,
      supplierId: 'sup-milk-1',
      supplierName: 'Đà Lạt Dairy Farm',
      warehouseId: 'wh-1',
      lines: [
        { skuId: 'sku-2', name: 'Sữa Tươi Thanh Trùng Đà Lạt', qtyOrdered: 20000, qtyReceived: 0, unitCostVnd: 46 },
      ],
      totalVnd: 920000,
      paidVnd: 0,
      status: 'ORDERED',
      createdAt: '2026-12-20T14:00:00.000Z',
    },
  ];

  // ------------------------------------------------------------------
  // PHASE 07: Intercompany Transactions & Approvals
  // ------------------------------------------------------------------
  const intercompanyTxns: IntercompanyTransaction[] = [
    { id: 'ic-1', commonRef: 'IC-2026-001', sellerCompanyId: 'comp-02', buyerCompanyId: 'comp-01', serviceDescription: 'Điều phối xe máy & đưa đón sân bay tháng 12', amountVnd: 48500000, matchedSeller: true, matchedBuyer: true, status: 'MATCHED', createdAt: now },
    { id: 'ic-2', commonRef: 'IC-2026-002', sellerCompanyId: 'comp-04', buyerCompanyId: 'comp-03', serviceDescription: 'Cung ứng hạt cà phê & F&B nội bộ', amountVnd: 22000000, matchedSeller: true, matchedBuyer: true, status: 'SETTLED', createdAt: now },
    { id: 'ic-3', commonRef: 'IC-2026-003', sellerCompanyId: 'comp-06', buyerCompanyId: 'comp-05', serviceDescription: 'Gói tour săn mây phân phối qua quầy lễ tân', amountVnd: 15000000, matchedSeller: true, matchedBuyer: false, status: 'OPEN', createdAt: now },
  ];

  const approvals: ApprovalRequest[] = [
    { id: 'apr-1', companyId: 'comp-01', propertyId: basePropId, kind: 'DEPOSIT_WAIVER', amountVnd: 1000000, requestedBy: 'Lễ tân Minh Anh', reason: 'Khách VIP Diamond đặt 5 phòng', status: 'PENDING', createdAt: now },
    { id: 'apr-2', companyId: 'comp-01', propertyId: basePropId, kind: 'REFUND', amountVnd: 850000, requestedBy: 'Trần Hoàng Bảo', reason: 'Hoàn phí tour do thời tiết xấu', status: 'PENDING', createdAt: now },
    { id: 'apr-3', companyId: 'comp-04', propertyId: basePropId, kind: 'PURCHASE_ORDER', amountVnd: 18500000, requestedBy: 'Bếp trưởng Quốc Huy', reason: 'Nhập lô hạt Arabica cuối năm', status: 'APPROVED', approvedBy: 'Giám đốc Điều hành', createdAt: '2026-12-19T10:00:00.000Z', resolvedAt: '2026-12-19T14:00:00.000Z' },
  ];

  // ------------------------------------------------------------------
  // PHASE 08: 500 Customers 360, Loyalty Ledger, Promos, 10 Campaigns, CRM
  // ------------------------------------------------------------------
  const customers360: Customer360Profile[] = Array.from({ length: 500 }, (_, i) => {
    const visits = 1 + (i % 12);
    const spend = 1200000 + (i % 20) * 3200000;
    const daysAgo = (i * 9) % 190;
    const rfm = computeRfmScore(daysAgo, visits, spend);
    const fullName = i === 1 ? seededName(0) : seededName(i); // intentional duplicate candidate for Customer 360 dedup demo
    return {
      id: `cus360-${i + 1}`,
      fullName,
      email: i === 1 ? 'customer0@ntripdemo.vn' : `customer${i}@ntripdemo.vn`,
      phone: `091${String(1000000 + i * 719).slice(-7)}`,
      companyId: legalCompanies[i % legalCompanies.length].id,
      loyaltyTier: resolveLoyaltyTier(spend),
      pointsBalance: Math.floor(spend / 10000),
      totalEligibleSpendVnd: spend,
      visitCount: visits,
      lastVisitDate: `2026-${String(Math.max(6, 12 - Math.floor(daysAgo / 30))).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`,
      preferredServices: i % 3 === 0 ? ['ACCOMMODATION', 'MOTORBIKE_RENTAL'] : i % 3 === 1 ? ['ACCOMMODATION', 'COFFEE_SHOP', 'TOUR_DESK'] : ['ACCOMMODATION', 'RESTAURANT_SERVICE'],
      segments: [rfm.segment],
      rfmScore: { r: rfm.r, f: rfm.f, m: rfm.m, total: rfm.total },
      marketingConsent: {
        email: i % 5 !== 0,
        sms: i % 3 === 0,
        zalo: i % 2 === 0,
        push: i % 4 !== 0,
        whatsapp: i % 6 === 0,
      },
      unsubscribed: i % 25 === 0,
      createdAt: '2026-01-10T00:00:00.000Z',
    };
  });

  const loyaltyLedger: LoyaltyLedgerEntry[] = customers360.slice(0, 20).map((c, i) => ({
    id: `loy-seed-${i + 1}`,
    idempotencyKey: `idem-loy-seed-${i + 1}`,
    customerId: c.id,
    kind: 'EARN',
    pointsDelta: Math.floor(c.totalEligibleSpendVnd / 10000),
    sourceRef: `STAY-2026-${String(i + 101)}`,
    isDepositExcluded: true,
    note: 'Tích điểm trên doanh thu thực (không tính tiền cọc)',
    createdAt: now,
  }));

  const promotions: PromotionRule[] = [
    { id: 'prm-1', code: 'STAYRIDE10', name: 'Đặt phòng + thuê xe giảm 10%', promoType: 'PERCENT', value: 10, minSpendVnd: 500000, maxDiscountVnd: 300000, usageLimit: 500, usedCount: 64, perCustomerLimit: 2, stackable: false, memberOnly: false, eligiblePropertyIds: [], validFrom: '2026-01-01T00:00:00.000Z', validUntil: '2027-12-31T23:59:59.000Z', active: true },
    { id: 'prm-2', code: 'VIPCOFFEE', name: 'Ưu đãi 50,000 VND cho thành viên Loyalty', promoType: 'FIXED', value: 50000, minSpendVnd: 150000, usageLimit: 300, usedCount: 82, perCustomerLimit: 3, stackable: true, memberOnly: true, eligiblePropertyIds: [], validFrom: '2026-01-01T00:00:00.000Z', validUntil: '2027-12-31T23:59:59.000Z', active: true },
    { id: 'prm-3', code: 'TOURGROUP15', name: 'Đặt tour nhóm giảm 15%', promoType: 'PERCENT', value: 15, minSpendVnd: 2000000, maxDiscountVnd: 800000, usageLimit: 200, usedCount: 28, perCustomerLimit: 1, stackable: false, memberOnly: false, eligiblePropertyIds: [], validFrom: '2026-01-01T00:00:00.000Z', validUntil: '2027-12-31T23:59:59.000Z', active: true },
  ];

  const triggers: MarketingCampaign['trigger'][] = [
    'NEW_RESERVATION', 'UPCOMING_ARRIVAL', 'EARLY_CHECKIN', 'UPCOMING_TOUR',
    'UPCOMING_CHECKOUT', 'POST_CHECKOUT_FEEDBACK', 'ABANDONED_BOOKING',
    'BIRTHDAY', 'LOYALTY_UPGRADE', 'INACTIVITY',
  ];
  const campaigns: MarketingCampaign[] = triggers.map((tr, i) => ({
    id: `cmp-${i + 1}`,
    name: `Chiến dịch ${tr.replace(/_/g, ' ')}`,
    trigger: tr,
    channel: i % 3 === 0 ? 'EMAIL' : i % 3 === 1 ? 'ZALO' : 'IN_APP',
    segment: i % 2 === 0 ? 'ALL_CONSENTED' : 'VIP_CHAMPION',
    messageTemplate: `Chào {{name}}, NTrip Pro gửi ưu đãi dành riêng cho hành trình của bạn.`,
    frequencyCapPerWeek: 2,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    active: true,
    sentCount: 15 + i * 7,
    createdAt: now,
  }));

  const outbox: OutboxMessage[] = [];

  const corporateAccounts: CorporateAccount[] = [
    { id: 'corp-1', name: 'FPT Software Retreats', contactName: 'Trần Minh Quân', email: 'travel@fpt-demo.vn', phone: '02873001122', negotiatedDiscountPercent: 12, creditLimitVnd: 200000000, active: true },
    { id: 'corp-2', name: 'VNG Team Building Desk', contactName: 'Lê Ngọc Vy', email: 'events@vng-demo.vn', phone: '02839623888', negotiatedDiscountPercent: 10, creditLimitVnd: 150000000, active: true },
    { id: 'corp-3', name: 'Vietcombank Regional Office', contactName: 'Nguyễn Đức Long', email: 'hr@vcb-demo.vn', phone: '02439343137', negotiatedDiscountPercent: 15, creditLimitVnd: 300000000, active: true },
  ];

  const opportunities: SalesOpportunity[] = [
    { id: 'opp-1', corporateAccountId: 'corp-1', corporateName: 'FPT Software Retreats', title: 'Company Trip 45 khách Đà Lạt Q1/2027', stage: 'QUOTATION', estimatedValueVnd: 185000000, ownerName: 'Nguyễn Bảo Trang', updatedAt: now },
    { id: 'opp-2', corporateAccountId: 'corp-2', corporateName: 'VNG Team Building Desk', title: 'Workshop & Gala Dinner 30 khách', stage: 'NEGOTIATION', estimatedValueVnd: 125000000, ownerName: 'Trần Hải Nam', updatedAt: now },
    { id: 'opp-3', corporateAccountId: 'corp-3', corporateName: 'Vietcombank Regional Office', title: 'Hội nghị khách hàng VIP 20 phòng', stage: 'WON', estimatedValueVnd: 96000000, ownerName: 'Nguyễn Bảo Trang', convertedReservationId: 'RES-CORP-OPP-3', updatedAt: now },
    { id: 'opp-4', corporateAccountId: 'corp-1', corporateName: 'FPT Software Retreats', title: 'Gói thuê xe & đưa đón sân bay quý 2', stage: 'QUALIFIED', estimatedValueVnd: 54000000, ownerName: 'Lê Minh Khang', updatedAt: now },
  ];

  return {
    migrationVersion: V180_MIGRATION_VERSION,
    demoBusinessDate: '2026-12-21',
    capabilities,
    auditEvents: [
      {
        id: 'aud-init-1',
        timestamp: now,
        actorId: 'system',
        actorName: 'NTrip Pro Migration Engine',
        actorRole: 'SYSTEM',
        module: 'PLATFORM',
        entityType: 'DATABASE',
        entityId: 'mega-v180',
        action: 'SEED_APPLIED',
        summary: 'Initialized Mega Release 01 dataset (v1.8.0) across 8 phases & 12 Vietnamese cities.',
      },
    ],
    journal: [],
    rentalStatusHistory: [],
    supplierRequests,
    depositLedger,
    independentAccounts,
    cashierShifts,
    qrLocations,
    serviceRequests,
    luggageRecords,
    guestJourney,
    equipmentAssets,
    equipmentPackages,
    equipmentRentals,
    assetMaintenanceLogs: [],
    tourProducts,
    attractionProducts,
    issuedTickets,
    agencyAgreements,
    departures,
    manifests,
    guides,
    drivers,
    dispatches,
    tourExpenses,
    outlets,
    tables,
    posProducts,
    posOrders,
    minibarEntries,
    recipes,
    warehouses,
    inventorySkus,
    inventoryMovements,
    purchaseOrders,
    businessGroups,
    legalCompanies,
    intercompanyTxns,
    approvals,
    customers360,
    loyaltyLedger,
    promotions,
    campaigns,
    outbox,
    corporateAccounts,
    opportunities,
  };
}

export function applyV180Migration(db: DemoDatabase): DemoDatabase {
  if (db.mega && db.mega.migrationVersion === V180_MIGRATION_VERSION) {
    return db;
  }
  return {
    ...db,
    mega: generateV180MegaSeed(db),
  };
}
