import type { SupportedCurrency } from '../config/app';
import type { HospitalityServiceCode, ServiceOwnershipModel } from './v14';

// ==================================================
// SHARED CAPABILITY REGISTRY & AUDIT / JOURNAL
// ==================================================

export type CapabilityStatus = 'ENABLED' | 'DISABLED' | 'TRIAL' | 'SUSPENDED';

export interface CapabilityRegistryEntry {
  id: string;
  companyId: string;
  propertyId: string;
  serviceCode: HospitalityServiceCode;
  ownershipModel: ServiceOwnershipModel;
  status: CapabilityStatus;
  openTime: string;
  closeTime: string;
  estimatedLeadMinutes: number;
  allowAfterCheckout: boolean;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  companyId?: string;
  propertyId?: string;
  module: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  beforeRef?: string;
  afterRef?: string;
}

export interface OperationJournalEntry {
  id: string;
  idempotencyKey: string;
  operationType: string;
  entityId: string;
  status: 'PENDING' | 'COMMITTED' | 'ROLLED_BACK' | 'FAILED';
  payloadSummary: string;
  createdAt: string;
  completedAt?: string;
  error?: string;
}

// ==================================================
// PHASE 01 — v1.4.1 RENTAL INTEGRITY & FINANCIAL CONTROL
// ==================================================

export type ExtendedRentalStatus =
  | 'DRAFT'
  | 'QUOTED'
  | 'HELD'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'READY_FOR_HANDOVER'
  | 'HANDED_OVER'
  | 'IN_USE'
  | 'RETURN_OVERDUE'
  | 'RETURNED'
  | 'INSPECTED'
  | 'SETTLEMENT_PENDING'
  | 'SETTLED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'NO_SHOW'
  | 'DISPUTED';

export interface RentalStatusHistoryEntry {
  id: string;
  rentalId: string;
  fromStatus: ExtendedRentalStatus | null;
  toStatus: ExtendedRentalStatus;
  actorName: string;
  reason?: string;
  timestamp: string;
}

export interface SupplierInboxRequest {
  id: string;
  rentalId: string;
  rentalNumber: string;
  propertyId: string;
  supplierPartnerId: string;
  supplierPartnerName: string;
  requestedVehicleCategory: string;
  pickupAt: string;
  returnAt: string;
  originalPriceVnd: number;
  offeredPriceVnd: number;
  alternativeVehicleLabel?: string;
  deliveryConfirmed: boolean;
  pickupConfirmed: boolean;
  status: 'SENT' | 'ACCEPTED' | 'REJECTED' | 'COUNTEROFFERED' | 'TIMEOUT' | 'REASSIGNED' | 'CANCELLED';
  responseDeadlineAt: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type DepositTxnKind =
  | 'COLLECTION'
  | 'REFUND'
  | 'DEDUCTION'
  | 'WAIVER'
  | 'RECEIVABLE_OVERAGE';

export interface DepositLedgerEntry {
  id: string;
  idempotencyKey: string;
  rentalId: string;
  reservationId?: string;
  propertyId: string;
  kind: DepositTxnKind;
  amountVnd: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'WAIVER';
  authorizedBy: string;
  note: string;
  createdAt: string;
}

export interface DepositBalanceSummary {
  rentalId: string;
  requiredDepositVnd: number;
  collectedVnd: number;
  refundedVnd: number;
  deductedVnd: number;
  waivedVnd: number;
  overageReceivableVnd: number;
  remainingHeldVnd: number;
  outstandingToCollectVnd: number;
  invariantValid: boolean;
}

export interface IndependentGuestAccount {
  id: string;
  sourceReservationId: string;
  guestId?: string;
  guestName: string;
  guestPhone: string;
  propertyId: string;
  companyId: string;
  transferredServiceIds: string[];
  balanceDueVnd: number;
  depositHeldVnd: number;
  status: 'OPEN' | 'SETTLED' | 'CLOSED';
  createdAt: string;
  settledAt?: string;
}

export interface CashierShiftEntry {
  id: string;
  idempotencyKey: string;
  shiftId: string;
  kind: 'CASH_SALE' | 'CASH_DEPOSIT_IN' | 'CASH_REFUND_OUT' | 'CASH_PAYOUT' | 'ADJUSTMENT';
  amountVnd: number;
  referenceId: string;
  note: string;
  createdAt: string;
}

export interface CashierShift {
  id: string;
  shiftNumber: string;
  companyId: string;
  propertyId: string;
  cashierId: string;
  cashierName: string;
  openingCashVnd: number;
  expectedClosingCashVnd: number;
  actualClosingCashVnd?: number;
  discrepancyVnd?: number;
  nonCashTotalVnd: number;
  status: 'OPEN' | 'PENDING_APPROVAL' | 'CLOSED';
  entries: CashierShiftEntry[];
  handoverNote?: string;
  approvedBy?: string;
  openedAt: string;
  closedAt?: string;
}

export type ReconciliationSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface ReconciliationFinding {
  id: string;
  code:
    | 'DUPLICATE_CHARGE'
    | 'MISSING_CHARGE'
    | 'MISSING_PAYMENT_REF'
    | 'INVALID_DEPOSIT_BALANCE'
    | 'DUPLICATE_COMMISSION'
    | 'CANCELLED_ACTIVE_CHARGE'
    | 'SETTLED_WITH_BALANCE'
    | 'OVERLAPPING_RENTAL'
    | 'EXPIRED_HOLD'
    | 'SHIFT_DISCREPANCY';
  severity: ReconciliationSeverity;
  entityId: string;
  propertyId?: string;
  responsibleEmployee?: string;
  financialImpactVnd: number;
  description: string;
  suggestedAction: string;
  resolved: boolean;
}

// ==================================================
// PHASE 02 — v1.4.2 GUEST SERVICE HUB, ROOM QR & LUGGAGE
// ==================================================

export type GuestStayStage = 'PRE_ARRIVAL' | 'EARLY_ARRIVAL' | 'CHECKED_IN' | 'PRE_DEPARTURE' | 'POST_CHECKOUT';

export type QrLocationKind =
  | 'PROPERTY'
  | 'ROOM'
  | 'TABLE'
  | 'RESTAURANT'
  | 'POOL'
  | 'LOBBY'
  | 'RECEPTION'
  | 'SPA'
  | 'RENTAL_COUNTER';

export interface QrLocationEntry {
  id: string;
  propertyId: string;
  kind: QrLocationKind;
  label: string;
  locationCode: string;
  publicCatalogPath: string;
  tokenVersion: number;
  expiresAt?: string;
  revoked: boolean;
  createdAt: string;
}

export type ServiceRequestStatus =
  | 'NEW'
  | 'ACKNOWLEDGED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'WAITING_GUEST'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ESCALATED';

export interface ServiceRequestRecord {
  id: string;
  requestNumber: string;
  propertyId: string;
  companyId: string;
  reservationId?: string;
  roomNumber?: string;
  guestName: string;
  department: 'FRONT_DESK' | 'HOUSEKEEPING' | 'MAINTENANCE' | 'FNB' | 'MOBILITY' | 'SPA' | 'TOUR_DESK' | 'LUGGAGE';
  serviceType: string;
  title: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: ServiceRequestStatus;
  assignedTo?: string;
  estimatedMinutes: number;
  priceVnd: number;
  internalNote?: string;
  guestNote?: string;
  rating?: number;
  createdAt: string;
  acknowledgedAt?: string;
  completedAt?: string;
}

export type LuggageStatus = 'RECEIVED' | 'STORED' | 'READY_FOR_COLLECTION' | 'COLLECTED' | 'OVERDUE' | 'DISPUTED';
export type LuggageFeeMode = 'FREE' | 'HOURLY' | 'DAILY' | 'CUSTOM';

export interface LuggageRecord {
  id: string;
  tagNumber: string;
  claimCode: string;
  propertyId: string;
  companyId: string;
  customerKind: 'RESERVATION_GUEST' | 'CHECKED_IN_GUEST' | 'CHECKED_OUT_GUEST' | 'WALK_IN';
  reservationId?: string;
  guestName: string;
  guestPhone: string;
  pieces: number;
  itemType: string;
  description: string;
  color: string;
  storageLocation: string;
  shelfOrLocker: string;
  receivedAt: string;
  expectedCollectionAt: string;
  actualCollectionAt?: string;
  receivedBy: string;
  releasedBy?: string;
  feeMode: LuggageFeeMode;
  unitRateVnd: number;
  totalFeeVnd: number;
  status: LuggageStatus;
  postedToFolio: boolean;
  notes?: string;
}

export interface GuestJourneyEvent {
  id: string;
  timestamp: string;
  reservationId?: string;
  guestName: string;
  category: 'RESERVATION' | 'ARRIVAL' | 'SERVICE_REQUEST' | 'ORDER' | 'VEHICLE_RENTAL' | 'DEPOSIT' | 'TOUR' | 'LUGGAGE' | 'PAYMENT' | 'CHECKOUT' | 'FEEDBACK';
  title: string;
  amountVnd?: number;
  refId: string;
}

// ==================================================
// PHASE 03 — v1.4.3 EQUIPMENT RENTAL & ASSET MANAGEMENT
// ==================================================

export type AssetTrackingMode = 'SERIALIZED_ASSET' | 'QUANTITY_BASED_ASSET';
export type EquipmentCondition = 'NEW' | 'GOOD' | 'FAIR' | 'NEEDS_REPAIR' | 'DAMAGED' | 'RETIRED' | 'LOST';

export interface EquipmentAsset {
  id: string;
  assetCode: string;
  sku: string;
  companyId: string;
  propertyId: string;
  department: string;
  category: string;
  name: string;
  brand: string;
  model: string;
  trackingMode: AssetTrackingMode;
  serialNumber?: string;
  barcode: string;
  qrRef: string;
  purchaseDate: string;
  purchaseCostVnd: number;
  replacementValueVnd: number;
  hourlyRateVnd: number;
  dailyRateVnd: number;
  depositVnd: number;
  totalQuantity: number;
  availableQuantity: number;
  storageLocation: string;
  ownerName: string;
  condition: EquipmentCondition;
  maintenancePolicy: string;
  maintenanceCostTotalVnd: number;
  revenueTotalVnd: number;
  active: boolean;
}

export interface EquipmentPackageComponent {
  assetId: string;
  quantity: number;
}

export interface EquipmentPackage {
  id: string;
  code: string;
  propertyId: string;
  name: string;
  dailyRateVnd: number;
  depositVnd: number;
  components: EquipmentPackageComponent[];
  active: boolean;
}

export interface EquipmentRentalItem {
  assetId: string;
  quantityIssued: number;
  quantityReturned: number;
  damagedQuantity: number;
  missingQuantity: number;
  damageChargeVnd: number;
}

export interface EquipmentRentalRecord {
  id: string;
  rentalNumber: string;
  companyId: string;
  propertyId: string;
  reservationId?: string;
  packageId?: string;
  guestName: string;
  guestPhone: string;
  pickupAt: string;
  returnAt: string;
  items: EquipmentRentalItem[];
  rentalSubtotalVnd: number;
  depositRequiredVnd: number;
  depositCollectedVnd: number;
  depositRefundedVnd: number;
  damageChargesVnd: number;
  status: 'RESERVED' | 'HELD' | 'CONFIRMED' | 'ISSUED' | 'PARTIAL_RETURN' | 'RETURNED' | 'INSPECTED' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface AssetMaintenanceLog {
  id: string;
  assetId: string;
  propertyId: string;
  description: string;
  costVnd: number;
  conditionAfter: EquipmentCondition;
  recordedAt: string;
}

// ==================================================
// PHASE 04 & 05 — v1.5.0 / v1.5.1 TOURS, TICKETS, GUIDES, DISPATCH
// ==================================================

export type TourKind =
  | 'HALF_DAY' | 'FULL_DAY' | 'MULTI_DAY' | 'PRIVATE' | 'GROUP' | 'JOIN_IN'
  | 'CUSTOM' | 'ADVENTURE' | 'CULINARY' | 'CULTURAL' | 'COFFEE_FARM'
  | 'CITY' | 'ISLAND' | 'TEAM_BUILDING' | 'CORPORATE' | 'EDUCATIONAL';

export interface TourProductV15 {
  id: string;
  tourCode: string;
  companyId: string;
  propertyId: string;
  name: string;
  destination: string;
  departurePoint: string;
  pickupLocations: string[];
  kind: TourKind;
  durationLabel: string;
  itinerary: string;
  inclusions: string[];
  exclusions: string[];
  minParticipants: number;
  maxParticipants: number;
  languages: string[];
  supplierId: string;
  supplierCostAdultVnd: number;
  retailPriceAdultVnd: number;
  retailPriceChildVnd: number;
  retailPriceSeniorVnd: number;
  agentPriceAdultVnd: number;
  guestDiscountPercent: number;
  hotelCommissionPercent: number;
  salesCommissionPercent: number;
  cutoffHours: number;
  cancellationPolicy: string;
  active: boolean;
}

export type TicketValidityType = 'OPEN_DATE' | 'FIXED_DATE' | 'TIME_SLOT' | 'SINGLE_USE' | 'MULTI_ENTRY';

export interface AttractionTicketProduct {
  id: string;
  code: string;
  propertyId: string;
  supplierId: string;
  name: string;
  destination: string;
  category: string;
  ticketType: TicketValidityType;
  maxUses: number;
  capacityPerDay: number;
  supplierCostVnd: number;
  retailPriceVnd: number;
  isDemoTicket: boolean;
  active: boolean;
}

export interface IssuedAttractionTicket {
  id: string;
  ticketNumber: string;
  productId: string;
  qrPayload: string;
  guestName: string;
  reservationId?: string;
  validDate: string;
  timeSlot?: string;
  usesUsed: number;
  maxUses: number;
  unitPriceVnd: number;
  status: 'ISSUED' | 'REDEEMED' | 'CANCELLED' | 'REFUNDED' | 'EXPIRED';
  isDemoTicket: boolean;
  redemptionHistory: Array<{ redeemedAt: string; staffName: string }>;
  createdAt: string;
}

export interface TravelAgencyAgreement {
  id: string;
  agencyPartnerId: string;
  agencyName: string;
  agencyType: 'DIRECT_OPERATOR' | 'RETAIL_AGENCY' | 'WHOLESALE_AGENCY' | 'HOTEL_RESELLER' | 'AFFILIATE' | 'LOCAL_PROVIDER';
  commissionPercent: number;
  fixedCommissionVnd: number;
  creditLimitVnd: number;
  settlementDays: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'TERMINATED';
  validUntil: string;
}

export type DepartureOpsStatus =
  | 'PLANNED' | 'OPEN_FOR_BOOKING' | 'MINIMUM_REACHED' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface TourDepartureOps {
  id: string;
  departureCode: string;
  tourProductId: string;
  propertyId: string;
  departureDate: string;
  departureTime: string;
  endDate: string;
  capacity: number;
  minCapacity: number;
  confirmedParticipants: number;
  waitlistCount: number;
  assignedGuideId?: string;
  assignedVehicleId?: string;
  assignedDriverId?: string;
  estimatedCostVnd: number;
  actualCostVnd: number;
  status: DepartureOpsStatus;
}

export interface TourManifestEntry {
  id: string;
  departureId: string;
  bookingRef: string;
  guestName: string;
  hotelName: string;
  pickupLocation: string;
  pickupTime: string;
  category: 'ADULT' | 'CHILD' | 'INFANT' | 'SENIOR';
  mealPreference?: string;
  checkedIn: boolean;
  attendanceStatus: 'EXPECTED' | 'CHECKED_IN' | 'NO_SHOW' | 'CANCELLED';
  note?: string;
}

export interface TourGuideRecord {
  id: string;
  name: string;
  kind: 'INTERNAL' | 'FREELANCE' | 'PARTNER';
  languages: string[];
  destinations: string[];
  dailyRateVnd: number;
  perTourRateVnd: number;
  rating: number;
  active: boolean;
}

export type DispatchStatus =
  | 'REQUESTED' | 'ASSIGNED' | 'DRIVER_CONFIRMED' | 'EN_ROUTE' | 'ARRIVED' | 'PASSENGER_ON_BOARD' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface DriverRecord {
  id: string;
  name: string;
  phone: string;
  licenseClass: string;
  vehicleId?: string;
  supplierId?: string;
  active: boolean;
}

export interface DriverDispatchRecord {
  id: string;
  dispatchNumber: string;
  propertyId: string;
  kind: 'AIRPORT_PICKUP' | 'AIRPORT_DROPOFF' | 'HOTEL_SHUTTLE' | 'PRIVATE_TRANSFER' | 'SHARED_TRANSFER' | 'TOUR_TRANSPORT' | 'INTERCITY' | 'STATION_PICKUP';
  driverId?: string;
  vehicleId?: string;
  supplierId?: string;
  guestName: string;
  passengerCount: number;
  pickupLocation: string;
  dropoffLocation: string;
  pickupAt: string;
  flightRef?: string;
  customerPriceVnd: number;
  driverCostVnd: number;
  supplierCostVnd: number;
  status: DispatchStatus;
  createdAt: string;
}

export interface TourExpenseRecord {
  id: string;
  departureId: string;
  category: 'VEHICLE' | 'FUEL' | 'DRIVER' | 'GUIDE' | 'MEALS' | 'ACCOMMODATION' | 'TICKETS' | 'SUPPLIER' | 'OTHER';
  amountVnd: number;
  note: string;
  createdAt: string;
}

// ==================================================
// PHASE 06 — v1.6.0 POS, F&B, RECIPES, INVENTORY & PROCUREMENT
// ==================================================

export type OutletKind = 'RESTAURANT' | 'COFFEE_SHOP' | 'BAR' | 'POOL_BAR' | 'BREAKFAST' | 'MINIBAR' | 'GIFT_SHOP' | 'CONVENIENCE' | 'RECEPTION_COUNTER';
export type PosOrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'ROOM_SERVICE' | 'MINIBAR' | 'PRE_ORDER' | 'EVENT_ORDER';
export type KdsStation = 'HOT_KITCHEN' | 'COLD_KITCHEN' | 'COFFEE_BAR' | 'BEVERAGE_BAR' | 'BAKERY' | 'ROOM_SERVICE';
export type KdsStatus = 'NEW' | 'ACKNOWLEDGED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

export interface PosOutlet {
  id: string;
  propertyId: string;
  companyId: string;
  name: string;
  kind: OutletKind;
  defaultWarehouseId: string;
  active: boolean;
}

export interface PosTable {
  id: string;
  outletId: string;
  floor: string;
  zone: string;
  tableNumber: string;
  capacity: number;
  status: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'ORDERING' | 'SERVED' | 'PAYMENT_PENDING' | 'CLEANING' | 'OUT_OF_SERVICE';
  activeOrderId?: string;
}

export interface PosMenuProduct {
  id: string;
  sku: string;
  barcode: string;
  outletId: string;
  category: string;
  name: string;
  sellingPriceVnd: number;
  standardCostVnd: number;
  kdsStation: KdsStation;
  recipeId?: string;
  active: boolean;
}

export interface PosOrderLine {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  unitPriceVnd: number;
  modifierTotalVnd: number;
  lineTotalVnd: number;
  kdsStation: KdsStation;
  kdsStatus: KdsStatus;
  note?: string;
}

export interface PosOrder {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  propertyId: string;
  companyId: string;
  outletId: string;
  orderType: PosOrderType;
  tableId?: string;
  reservationId?: string;
  roomNumber?: string;
  guestName?: string;
  lines: PosOrderLine[];
  subtotalVnd: number;
  discountVnd: number;
  serviceChargeVnd: number;
  taxVnd: number;
  totalVnd: number;
  paidVnd: number;
  paymentMethod?: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHARGE_TO_ROOM' | 'SPLIT';
  status: 'OPEN' | 'HELD' | 'PREPARING' | 'SERVED' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  inventoryDeducted: boolean;
  cancellationPolicy?: 'NOT_PREPARED' | 'ALREADY_PREPARED' | 'RETURN_REUSABLE' | 'WASTE';
  createdAt: string;
}

export interface MinibarConsumption {
  id: string;
  idempotencyKey: string;
  propertyId: string;
  roomNumber: string;
  reservationId?: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
  recordedBy: string;
  postedToFolio: boolean;
  createdAt: string;
}

export interface RecipeIngredient {
  skuId: string;
  name: string;
  quantity: number;
  unit: string;
  unitCostVnd: number;
  wastePercent: number;
}

export interface RecipeBom {
  id: string;
  productId: string;
  productName: string;
  yieldQty: number;
  ingredients: RecipeIngredient[];
  standardCostVnd: number;
  sellingPriceVnd: number;
}

export interface InventoryWarehouse {
  id: string;
  propertyId: string;
  companyId: string;
  name: string;
  location: string;
  active: boolean;
}

export interface InventoryLot {
  lotCode: string;
  expiryDate: string;
  quantity: number;
  unitCostVnd: number;
}

export interface InventorySku {
  id: string;
  skuCode: string;
  name: string;
  category: string;
  unit: string;
  warehouseId: string;
  quantityOnHand: number;
  minStock: number;
  reorderPoint: number;
  weightedAvgCostVnd: number;
  lots: InventoryLot[];
  active: boolean;
}

export interface InventoryMovement {
  id: string;
  idempotencyKey: string;
  warehouseId: string;
  skuId: string;
  movementType: 'OPENING' | 'PURCHASE_RECEIPT' | 'ISSUE_POS' | 'ISSUE_MINIBAR' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'ADJUSTMENT' | 'PHYSICAL_COUNT' | 'WASTE' | 'SPOILAGE' | 'RETURN';
  quantityDelta: number;
  unitCostVnd: number;
  totalCostVnd: number;
  sourceRef: string;
  lotCode?: string;
  createdAt: string;
}

export interface ProcurementOrder {
  id: string;
  poNumber: string;
  propertyId: string;
  supplierId: string;
  supplierName: string;
  warehouseId: string;
  lines: Array<{ skuId: string; name: string; qtyOrdered: number; qtyReceived: number; unitCostVnd: number }>;
  totalVnd: number;
  paidVnd: number;
  status: 'REQUESTED' | 'APPROVED' | 'ORDERED' | 'PARTIAL_RECEIVED' | 'RECEIVED' | 'CLOSED' | 'CANCELLED';
  createdAt: string;
}

// ==================================================
// PHASE 07 — v1.7.0 MULTI-COMPANY, CONSOLIDATION & APPROVALS
// ==================================================

export interface BusinessGroup {
  id: string;
  name: string;
  code: string;
  companyIds: string[];
}

export interface LegalCompanyMeta {
  id: string;
  groupId: string;
  name: string;
  taxCode: string;
  currency: SupportedCurrency;
  propertyIds: string[];
}

export interface IntercompanyTransaction {
  id: string;
  commonRef: string;
  sellerCompanyId: string;
  buyerCompanyId: string;
  serviceDescription: string;
  amountVnd: number;
  matchedSeller: boolean;
  matchedBuyer: boolean;
  status: 'OPEN' | 'MATCHED' | 'SETTLED' | 'DISPUTED';
  createdAt: string;
}

export interface ApprovalRequest {
  id: string;
  companyId: string;
  propertyId: string;
  kind: 'REFUND' | 'DISCOUNT' | 'DEPOSIT_WAIVER' | 'PURCHASE_ORDER' | 'STOCK_ADJUSTMENT' | 'FINANCIAL_CORRECTION' | 'PARTNER_SETTLEMENT';
  amountVnd: number;
  requestedBy: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

// ==================================================
// PHASE 08 — v1.8.0 CRM, LOYALTY, MARKETING & NAVI PRO AI
// ==================================================

export type LoyaltyTier = 'MEMBER' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';

export interface Customer360Profile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  companyId: string;
  loyaltyTier: LoyaltyTier;
  pointsBalance: number;
  totalEligibleSpendVnd: number;
  visitCount: number;
  lastVisitDate: string;
  preferredServices: string[];
  segments: string[];
  rfmScore: { r: number; f: number; m: number; total: number };
  marketingConsent: { email: boolean; sms: boolean; zalo: boolean; push: boolean; whatsapp: boolean };
  unsubscribed: boolean;
  mergedFromIds?: string[];
  createdAt: string;
}

export interface LoyaltyLedgerEntry {
  id: string;
  idempotencyKey: string;
  customerId: string;
  kind: 'EARN' | 'REDEEM' | 'REVERSE' | 'EXPIRE' | 'BONUS' | 'REFERRAL';
  pointsDelta: number;
  sourceRef: string;
  isDepositExcluded: boolean;
  note: string;
  createdAt: string;
}

export interface PromotionRule {
  id: string;
  code: string;
  name: string;
  promoType: 'PERCENT' | 'FIXED' | 'FREE_SERVICE' | 'BUNDLE' | 'BOGO';
  value: number;
  minSpendVnd: number;
  maxDiscountVnd?: number;
  usageLimit: number;
  usedCount: number;
  perCustomerLimit: number;
  stackable: boolean;
  memberOnly: boolean;
  eligiblePropertyIds: string[];
  validFrom: string;
  validUntil: string;
  active: boolean;
}

export type CampaignTrigger =
  | 'NEW_RESERVATION' | 'UPCOMING_ARRIVAL' | 'EARLY_CHECKIN' | 'UPCOMING_TOUR'
  | 'UPCOMING_CHECKOUT' | 'POST_CHECKOUT_FEEDBACK' | 'ABANDONED_BOOKING'
  | 'BIRTHDAY' | 'LOYALTY_UPGRADE' | 'INACTIVITY' | 'RETURNED_GUEST' | 'VOUCHER_EXPIRY';

export interface MarketingCampaign {
  id: string;
  name: string;
  trigger: CampaignTrigger;
  channel: 'EMAIL' | 'SMS' | 'ZALO' | 'IN_APP' | 'PUSH' | 'WHATSAPP';
  segment: string;
  messageTemplate: string;
  frequencyCapPerWeek: number;
  quietHoursStart: string;
  quietHoursEnd: string;
  active: boolean;
  sentCount: number;
  createdAt: string;
}

export interface OutboxMessage {
  id: string;
  campaignId: string;
  customerId: string;
  customerName: string;
  channel: MarketingCampaign['channel'];
  subject: string;
  body: string;
  status: 'SIMULATED_SENT' | 'BLOCKED_NO_CONSENT' | 'BLOCKED_UNSUBSCRIBED' | 'BLOCKED_QUIET_HOURS' | 'BLOCKED_CAP';
  createdAt: string;
}

export interface CorporateAccount {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  negotiatedDiscountPercent: number;
  creditLimitVnd: number;
  active: boolean;
}

export type SalesStage = 'LEAD' | 'QUALIFIED' | 'CONTACTED' | 'QUOTATION' | 'NEGOTIATION' | 'WON' | 'LOST';

export interface SalesOpportunity {
  id: string;
  corporateAccountId: string;
  corporateName: string;
  title: string;
  stage: SalesStage;
  estimatedValueVnd: number;
  ownerName: string;
  convertedReservationId?: string;
  updatedAt: string;
}

// ==================================================
// UNIFIED MEGA RELEASE 01 DATABASE SLICE
// ==================================================

export interface MegaReleaseDatabase {
  migrationVersion: number;
  demoBusinessDate: string;
  capabilities: CapabilityRegistryEntry[];
  auditEvents: AuditEvent[];
  journal: OperationJournalEntry[];

  // Phase 01
  rentalStatusHistory: RentalStatusHistoryEntry[];
  supplierRequests: SupplierInboxRequest[];
  depositLedger: DepositLedgerEntry[];
  independentAccounts: IndependentGuestAccount[];
  cashierShifts: CashierShift[];

  // Phase 02
  qrLocations: QrLocationEntry[];
  serviceRequests: ServiceRequestRecord[];
  luggageRecords: LuggageRecord[];
  guestJourney: GuestJourneyEvent[];

  // Phase 03
  equipmentAssets: EquipmentAsset[];
  equipmentPackages: EquipmentPackage[];
  equipmentRentals: EquipmentRentalRecord[];
  assetMaintenanceLogs: AssetMaintenanceLog[];

  // Phase 04 & 05
  tourProducts: TourProductV15[];
  attractionProducts: AttractionTicketProduct[];
  issuedTickets: IssuedAttractionTicket[];
  agencyAgreements: TravelAgencyAgreement[];
  departures: TourDepartureOps[];
  manifests: TourManifestEntry[];
  guides: TourGuideRecord[];
  drivers: DriverRecord[];
  dispatches: DriverDispatchRecord[];
  tourExpenses: TourExpenseRecord[];

  // Phase 06
  outlets: PosOutlet[];
  tables: PosTable[];
  posProducts: PosMenuProduct[];
  posOrders: PosOrder[];
  minibarEntries: MinibarConsumption[];
  recipes: RecipeBom[];
  warehouses: InventoryWarehouse[];
  inventorySkus: InventorySku[];
  inventoryMovements: InventoryMovement[];
  purchaseOrders: ProcurementOrder[];

  // Phase 07
  businessGroups: BusinessGroup[];
  legalCompanies: LegalCompanyMeta[];
  intercompanyTxns: IntercompanyTransaction[];
  approvals: ApprovalRequest[];

  // Phase 08
  customers360: Customer360Profile[];
  loyaltyLedger: LoyaltyLedgerEntry[];
  promotions: PromotionRule[];
  campaigns: MarketingCampaign[];
  outbox: OutboxMessage[];
  corporateAccounts: CorporateAccount[];
  opportunities: SalesOpportunity[];
}
