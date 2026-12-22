import type { SupportedCurrency, SupportedLocale } from '../config/app';

export type PropertyTypeCode =
  | 'PT01' | 'PT02' | 'PT03' | 'PT04' | 'PT05' | 'PT06' | 'PT07' | 'PT08' | 'PT09' | 'PT10'
  | 'PT11' | 'PT12' | 'PT13' | 'PT14' | 'PT15' | 'PT16' | 'PT17' | 'PT18' | 'PT19' | 'PT20';

export type OperatingMode =
  | 'INDIVIDUAL'
  | 'MULTI_PROPERTY'
  | 'HOTEL_CHAIN'
  | 'MULTI_OWNER_MANAGEMENT'
  | 'MASTER_LEASE'
  | 'REVENUE_SHARE'
  | 'PROPERTY_AGENCY'
  | 'FRANCHISE'
  | 'CO_HOST'
  | 'INVESTOR_OWNED';

export type ManagementModel =
  | 'OWNER_OPERATED'
  | 'MASTER_LEASE'
  | 'REVENUE_SHARE'
  | 'PROFIT_SHARE'
  | 'MANAGEMENT_FEE'
  | 'FRANCHISE'
  | 'CO_HOST'
  | 'MULTI_OWNER';

export type ListingStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'PAUSED'
  | 'REJECTED'
  | 'ARCHIVED';

export type OccupancyStatus = 'VACANT' | 'OCCUPIED';
export type HousekeepingStatus = 'CLEAN' | 'DIRTY' | 'CLEANING' | 'INSPECTION' | 'INSPECTED';
export type OperationalStatus = 'ACTIVE' | 'OUT_OF_ORDER' | 'OUT_OF_SERVICE';

export type BookingSource =
  | 'NTRIP_PRO_MARKETPLACE'
  | 'PARTNER_DIRECT_WEBSITE'
  | 'GUEST_PORTAL'
  | 'NTRIP'
  | 'DIRECT_WEBSITE'
  | 'WALK_IN'
  | 'PHONE'
  | 'EMAIL'
  | 'FACEBOOK'
  | 'ZALO'
  | 'BOOKING_COM'
  | 'AGODA'
  | 'AIRBNB'
  | 'TRAVELOKA'
  | 'EXPEDIA'
  | 'TRIP_COM'
  | 'TRAVEL_AGENT'
  | 'CORPORATE'
  | 'AFFILIATE'
  | 'CREATOR'
  | 'OTHER';

export type ReservationStatus =
  | 'DRAFT'
  | 'HELD'
  | 'PENDING'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type PaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'FAILED';

export type HousekeepingTaskType =
  | 'DEPARTURE_CLEANING'
  | 'STAYOVER_CLEANING'
  | 'DEEP_CLEANING'
  | 'LINEN_REPLACEMENT'
  | 'TOWEL_REPLACEMENT'
  | 'MINIBAR_REPLENISHMENT'
  | 'INSPECTION'
  | 'SPECIAL_REQUEST';

export type HousekeepingTaskStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'INSPECTION'
  | 'APPROVED'
  | 'REOPENED';

export type PriorityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type MaintenanceCategory =
  | 'ELECTRICAL'
  | 'WATER'
  | 'AIR_CONDITIONING'
  | 'FURNITURE'
  | 'SMART_LOCK'
  | 'INTERNET'
  | 'PLUMBING'
  | 'APPLIANCES'
  | 'BUILDING'
  | 'SAFETY'
  | 'OTHER';

export type MaintenanceStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED';

export type RoleCode =
  | 'R01' | 'R02' | 'R03' | 'R04' | 'R05' | 'R06' | 'R07' | 'R08' | 'R09' | 'R10'
  | 'R11' | 'R12' | 'R13' | 'R14' | 'R15' | 'R16' | 'R17' | 'R18' | 'R19' | 'R20';

export type LocalizedText = Record<SupportedLocale, string>;

export interface Organization {
  id: string;
  name: string;
  code: string;
  country: string;
  defaultCurrency: SupportedCurrency;
  createdAt: string;
}

export interface Company {
  id: string;
  organizationId: string;
  name: string;
  legalName: string;
  taxCode: string;
  code: string;
  operatingMode: OperatingMode;
  address: string;
  phone: string;
  email: string;
  defaultCurrency: SupportedCurrency;
  timezone: string;
}

export interface Brand {
  id: string;
  companyId: string;
  name: string;
  code: string;
  tagline: string;
  primaryColor: string;
}

export interface Owner {
  id: string;
  organizationId: string;
  name: string;
  ownerType: 'INDIVIDUAL' | 'CORPORATE' | 'INVESTOR';
  email: string;
  phone: string;
  taxCode?: string;
  bankInfo?: string;
  active: boolean;
}

export interface ManagementAgreement {
  id: string;
  contractNumber: string;
  companyId: string;
  propertyId: string;
  ownerId: string;
  operatorName: string;
  model: ManagementModel;
  ownershipPercent: number;
  startDate: string;
  endDate: string;
  renewalDate?: string;
  noticePeriodDays: number;
  fixedRentMonthlyVnd: number;
  securityDepositVnd: number;
  revenueSharePercent: number;
  profitSharePercent: number;
  managementFeePercent: number;
  settlementFrequency: 'MONTHLY' | 'QUARTERLY';
  paymentDay: number;
  expenseResponsibility: 'OWNER' | 'OPERATOR' | 'SHARED';
  status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'DRAFT';
  notes: string;
  attachmentsCount: number;
}

export interface Property {
  id: string;
  organizationId: string;
  companyId: string;
  brandId: string;
  code: string;
  publicListingId?: string;
  name: string;
  localizedName: LocalizedText;
  propertyType: PropertyTypeCode;
  managementModel: ManagementModel;
  ownerIds: string[];
  address: string;
  city: string;
  district: string;
  destination: string;
  country: string;
  timezone: string;
  defaultCurrency: SupportedCurrency;
  phone: string;
  email: string;
  contactPerson: string;
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: string;
  childPolicy: string;
  petPolicy: string;
  paymentPolicy: string;
  amenities: string[];
  description: string;
  imageUrl?: string;
  operatingStatus: 'ACTIVE' | 'PAUSED' | 'PRE_OPENING';
  ntripListingStatus: ListingStatus;
  rating: number;
  hasBedInventory?: boolean;
}

export interface Building {
  id: string;
  propertyId: string;
  name: string;
  code: string;
}

export interface RoomType {
  id: string;
  companyId: string;
  propertyId: string;
  code: string;
  name: string;
  localizedName: LocalizedText;
  description: string;
  maxAdults: number;
  maxChildren: number;
  maxTotalGuests: number;
  includedGuests: number;
  bedConfig: string;
  extraBedAllowed: boolean;
  extraBedPriceVnd: number;
  areaSqm: number;
  bathrooms: number;
  bedrooms: number;
  viewType: string;
  basePriceVnd: number;
  weekendPriceVnd: number;
  minStay: number;
  maxStay: number;
  cancellationPolicy: string;
  amenities: string[];
  isDorm?: boolean;
  bedsPerRoom?: number;
  active: boolean;
}

export interface PhysicalRoom {
  id: string;
  companyId: string;
  propertyId: string;
  buildingId: string;
  buildingName: string;
  floor: number;
  zone?: string;
  roomTypeId: string;
  ownerId?: string;
  roomNumber: string;
  occupancyStatus: OccupancyStatus;
  housekeepingStatus: HousekeepingStatus;
  operationalStatus: OperationalStatus;
  condition: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'NEEDS_REPAIR';
  notes: string;
  active: boolean;
  activeMaintenanceTicketId?: string;
}

export interface BedUnit {
  id: string;
  companyId: string;
  propertyId: string;
  roomId: string;
  roomTypeId: string;
  bedCode: string;
  label: string;
  position: 'LOWER' | 'UPPER' | 'SINGLE';
  priceVnd: number;
  occupancyStatus: OccupancyStatus;
  operationalStatus: OperationalStatus;
  active: boolean;
}

export interface Guest {
  id: string;
  organizationId: string;
  fullName: string;
  preferredName?: string;
  preferredLanguage: SupportedLocale;
  nationality: string;
  email: string;
  phone: string;
  travelPreferences: string;
  roomPreferences: string;
  dietaryPreferences?: string;
  specialRequests?: string;
  membershipTier: 'STANDARD' | 'SILVER' | 'GOLD' | 'PLATINUM';
  totalStays: number;
  totalSpentVnd: number;
  lastVisitDate?: string;
  marketingConsent: boolean;
  notes: string;
}

export interface ReservationServiceLine {
  id: string;
  serviceId: string;
  name: string;
  category: ServiceCategory;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
  recordedAt: string;
  cancelled?: boolean;
  note?: string;
}

export interface ReservationPayment {
  id: string;
  amountVnd: number;
  originalAmount: number;
  originalCurrency: SupportedCurrency;
  exchangeRate: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'OTA_COLLECT';
  type: 'PAYMENT' | 'DEPOSIT' | 'REFUND';
  isRefundableSecurityDeposit?: boolean;
  recordedAt: string;
  recordedBy: string;
  note?: string;
}

export interface ReservationEvent {
  id: string;
  timestamp: string;
  actorName: string;
  type: string;
  description: string;
}

export interface Reservation {
  id: string;
  reservationNumber: string;
  externalRef?: string;
  organizationId: string;
  companyId: string;
  propertyId: string;
  roomTypeId: string;
  physicalRoomId?: string;
  bedId?: string;
  isGroupBooking?: boolean;
  groupName?: string;
  source: BookingSource;
  guestId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestNationality: string;
  arrivalDate: string; // YYYY-MM-DD (inclusive)
  departureDate: string; // YYYY-MM-DD (exclusive)
  expectedArrivalTime?: string;
  adults: number;
  children: number;
  nights: number;
  ratePlanId?: string;
  nightlyRateVnd: number;
  roomSubtotalVnd: number;
  extraGuestFeeVnd: number;
  discountVnd: number;
  voucherCode?: string;
  taxVnd: number;
  serviceFeeVnd: number;
  servicesTotalVnd: number;
  totalAmountVnd: number;
  requiredDepositVnd: number;
  receivedAmountVnd: number;
  refundableSecurityDepositVnd: number;
  outstandingBalanceVnd: number;
  paymentStatus: PaymentStatus;
  status: ReservationStatus;
  holdExpiresAt?: string;
  operationKey?: string;
  guestRequests: string;
  internalNotes: string;
  serviceLines: ReservationServiceLine[];
  payments: ReservationPayment[];
  timeline: ReservationEvent[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryBlock {
  id: string;
  companyId: string;
  propertyId: string;
  roomId: string;
  startDate: string; // inclusive
  endDate: string; // exclusive
  reason: 'MAINTENANCE' | 'OWNER_USE' | 'OPERATIONAL' | 'RENOVATION';
  maintenanceTicketId?: string;
  note: string;
  active: boolean;
  createdAt: string;
}

export interface HoldRecord {
  id: string;
  propertyId: string;
  roomTypeId: string;
  physicalRoomId?: string;
  arrivalDate: string;
  departureDate: string;
  adults: number;
  children: number;
  draftId: string;
  operationKey: string;
  expiresAt: string;
  status: 'ACTIVE' | 'CONVERTED' | 'RELEASED' | 'EXPIRED';
  createdAt: string;
}

export interface HousekeepingTask {
  id: string;
  companyId: string;
  propertyId: string;
  roomId: string;
  roomNumber: string;
  reservationId?: string; // Prevents duplicate task creation for same checkout
  taskType: HousekeepingTaskType;
  priority: PriorityLevel;
  assignedToId?: string;
  assignedToName?: string;
  status: HousekeepingTaskStatus;
  dueDate: string;
  startedAt?: string;
  completedAt?: string;
  inspectedBy?: string;
  inspectionResult?: 'PASSED' | 'FAILED';
  checklist: { id: string; label: string; done: boolean }[];
  notes: string;
}

export interface MaintenanceTicket {
  id: string;
  ticketNumber: string;
  companyId: string;
  propertyId: string;
  roomId?: string;
  areaName: string;
  category: MaintenanceCategory;
  priority: PriorityLevel;
  description: string;
  assignedToName?: string;
  estimatedCostVnd: number;
  actualCostVnd: number;
  reportedAt: string;
  dueDate: string;
  completedAt?: string;
  status: MaintenanceStatus;
  inventoryBlockId?: string;
  blockStartDate?: string;
  blockEndDate?: string;
}

export type RateType =
  | 'STANDARD'
  | 'BAR'
  | 'NON_REFUNDABLE'
  | 'WEEKEND'
  | 'SEASONAL'
  | 'HOLIDAY'
  | 'EARLY_BIRD'
  | 'LAST_MINUTE'
  | 'CORPORATE'
  | 'TRAVEL_AGENT'
  | 'GROUP'
  | 'MEMBER'
  | 'LONG_STAY'
  | 'DAY_USE'
  | 'HOURLY';

export interface RatePlan {
  id: string;
  companyId: string;
  propertyId: string;
  roomTypeId: string;
  name: string;
  code: string;
  rateType: RateType;
  adjustmentPercent: number; // e.g., -10, 0, +20
  minStay: number;
  weekendSurchargePercent: number;
  startDate?: string;
  endDate?: string;
  channels: BookingSource[];
  active: boolean;
  enabled: boolean; // false for roadmap DAY_USE/HOURLY
}

export type ServiceCategory =
  | 'MINIBAR'
  | 'WATER'
  | 'SOFT_DRINKS'
  | 'COFFEE'
  | 'BREAKFAST'
  | 'RESTAURANT'
  | 'LAUNDRY'
  | 'AIRPORT_TRANSFER'
  | 'MOTORBIKE_RENTAL'
  | 'CAR_RENTAL'
  | 'TOUR'
  | 'SPA'
  | 'EXTRA_BED'
  | 'LATE_CHECKOUT'
  | 'EARLY_CHECKIN'
  | 'OTHER';

export interface ServiceItem {
  id: string;
  sku: string;
  name: string;
  category: ServiceCategory;
  unit: string;
  costVnd: number;
  sellingPriceVnd: number;
  propertyId?: string; // undefined = all properties
  trackInventory: boolean;
  stockQty?: number;
  active: boolean;
}

export interface Supplier {
  id: string;
  organizationId: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  paymentTerms: string;
  active: boolean;
}

export type ExpenseCategory =
  | 'PROPERTY_RENT'
  | 'ELECTRICITY'
  | 'WATER'
  | 'INTERNET'
  | 'STAFF'
  | 'CLEANING'
  | 'LAUNDRY'
  | 'MAINTENANCE'
  | 'CONSUMABLES'
  | 'MARKETING'
  | 'OTA_COMMISSION'
  | 'INSURANCE'
  | 'TRANSPORTATION'
  | 'SOFTWARE'
  | 'OTHER';

export interface FinancialTransaction {
  id: string;
  organizationId: string;
  companyId: string;
  propertyId: string;
  department: string;
  type: 'RECEIPT' | 'PAYMENT' | 'EXPENSE' | 'DEPOSIT' | 'REFUND';
  category: ExpenseCategory | 'ROOM_REVENUE' | 'SERVICE_REVENUE' | 'DEPOSIT_HELD' | 'OWNER_PAYMENT';
  reference: string;
  reservationId?: string;
  recurringScheduleId?: string;
  occurrenceKey?: string; // Prevents duplicate recurring expense generation
  amountVnd: number;
  originalAmount: number;
  originalCurrency: SupportedCurrency;
  exchangeRate: number;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'OTA_SETTLEMENT';
  transactionDate: string; // YYYY-MM-DD
  dueDate?: string;
  status: 'PAID' | 'PENDING' | 'OVERDUE' | 'VOID';
  approvalState: 'APPROVED' | 'PENDING' | 'REJECTED';
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface RecurringExpenseSchedule {
  id: string;
  companyId: string;
  propertyId: string;
  name: string;
  category: ExpenseCategory;
  amountVnd: number;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  nextDueDate: string;
  lastGeneratedDate?: string;
  vendorName: string;
  active: boolean;
}

export interface ChannelConfig {
  id: string;
  source: BookingSource;
  name: string;
  status: 'CONNECTED' | 'DEMO_CONNECTED' | 'PENDING' | 'ERROR' | 'NOT_CONNECTED' | 'DISABLED';
  commissionRate: number; // 0 to 100
  lastSyncAt: string;
  issuesCount: number;
  autoSyncInventory: boolean;
  autoSyncRates: boolean;
}

export interface IntegrationSyncLog {
  id: string;
  timestamp: string;
  channel: BookingSource;
  propertyId: string;
  externalRef: string;
  operation: string;
  requestId: string;
  result: 'SUCCESS' | 'REJECTED' | 'DUPLICATE' | 'ERROR';
  message: string;
  retryCount: number;
}

export interface Employee {
  id: string;
  organizationId: string;
  companyId: string;
  propertyIds: string[];
  ownerId?: string; // For R03 / R04 scoped owner access
  fullName: string;
  email: string;
  phone: string;
  roleCode: RoleCode;
  department: string;
  shift: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'FULL_TIME';
  active: boolean;
  isDemoAccount?: boolean;
  avatarInitials: string;
}

export interface AppNotification {
  id: string;
  organizationId: string;
  companyId?: string;
  propertyId?: string;
  type:
    | 'NEW_RESERVATION'
    | 'BOOKING_MODIFIED'
    | 'BOOKING_CANCELLED'
    | 'HOLD_EXPIRING'
    | 'PAYMENT_RECEIVED'
    | 'BALANCE_OUTSTANDING'
    | 'GUEST_ARRIVAL'
    | 'GUEST_DEPARTURE'
    | 'CLEANING_REQUIRED'
    | 'MAINTENANCE_ISSUE'
    | 'CONTRACT_EXPIRING'
    | 'EXPENSE_DUE'
    | 'OWNER_PAYMENT_DUE'
    | 'SYNC_ERROR';
  title: string;
  message: string;
  link?: string;
  read: boolean;
  priority: PriorityLevel;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: RoleCode;
  companyId?: string;
  propertyId?: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'CANCEL' | 'PAYMENT' | 'REFUND' | 'RATE_CHANGE' | 'PERMISSION_CHANGE' | 'PUBLISH';
  summary: string;
  beforeSummary?: string;
  afterSummary?: string;
}

export interface DemoDatabase {
  schemaVersion: number;
  initializedAt: string;
  organizations: Organization[];
  companies: Company[];
  brands: Brand[];
  owners: Owner[];
  managementAgreements: ManagementAgreement[];
  properties: Property[];
  buildings: Building[];
  roomTypes: RoomType[];
  physicalRooms: PhysicalRoom[];
  beds: BedUnit[];
  guests: Guest[];
  reservations: Reservation[];
  inventoryBlocks: InventoryBlock[];
  holds: HoldRecord[];
  housekeepingTasks: HousekeepingTask[];
  maintenanceTickets: MaintenanceTicket[];
  ratePlans: RatePlan[];
  services: ServiceItem[];
  suppliers: Supplier[];
  transactions: FinancialTransaction[];
  recurringExpenses: RecurringExpenseSchedule[];
  channels: ChannelConfig[];
  syncLogs: IntegrationSyncLog[];
  employees: Employee[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  currentPlanCode: 'FREE' | 'STARTER' | 'GROWTH' | 'BUSINESS' | 'PROFESSIONAL' | 'PREMIUM' | 'ENTERPRISE';
  marketplace?: import('./marketplace').MarketplaceDatabase;
  v14?: import('./v14').HospitalityV14Database;
  mega?: import('./mega').MegaReleaseDatabase;
  multiService?: import('./multiService').MultiServiceDatabase;
}

export * from './marketplace';
export * from './v12';
export * from './v13';
export * from './v14';
export * from './mega';
export * from './multiService';

export interface OnboardingDraft {
  currentStep: number;
  companyName: string;
  taxCode: string;
  operatingMode: OperatingMode;
  propertyType: PropertyTypeCode;
  propertyName: string;
  city: string;
  address: string;
  roomTypeName: string;
  roomTypeBasePrice: number;
  roomPrefix: string;
  roomCount: number;
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: string;
  managerName: string;
  managerEmail: string;
  updatedAt: string;
}
