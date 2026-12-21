import type { LocalizedText } from './domain';
import type { MarketplaceCategory } from './marketplace';

export type BookingMethodCode =
  | 'BM01_NIGHT_BASED'
  | 'BM02_DURATION_BASED'
  | 'BM03_TIME_SLOT'
  | 'BM04_SEAT_BASED'
  | 'BM05_TABLE_BASED'
  | 'BM06_TICKET_BASED'
  | 'BM07_QUANTITY_BASED'
  | 'BM08_RESOURCE_BASED'
  | 'BM09_APPOINTMENT_BASED'
  | 'BM10_MULTI_SESSION'
  | 'BM11_PACKAGE_BASED'
  | 'BM12_REQUEST_QUOTE';

export type StorefrontThemeId =
  | 'T01_ROYAL'
  | 'T02_PINE'
  | 'T03_OCEAN'
  | 'T04_URBAN'
  | 'T05_HERITAGE'
  | 'T06_TROPICAL'
  | 'T07_ADVENTURE'
  | 'T08_MOBILITY'
  | 'T09_RETREAT'
  | 'T10_LOCAL'
  | 'T01_LUXURY_GOLD'
  | 'T02_PREMIUM_BLACK'
  | 'T03_MINIMAL_WHITE'
  | 'T04_SCANDINAVIAN'
  | 'T05_JAPANESE_ZEN'
  | 'T06_KOREAN_PASTEL'
  | 'T07_TROPICAL_GREEN'
  | 'T08_OCEAN_BLUE'
  | 'T09_MOUNTAIN_PINE'
  | 'T10_VINTAGE_COFFEE'
  | 'T11_INDUSTRIAL'
  | 'T12_MODERN_URBAN'
  | 'T13_VIETNAMESE_HERITAGE'
  | 'T14_INDOCHINE'
  | 'T15_ORGANIC_FARM'
  | 'T16_WELLNESS_BEIGE'
  | 'T17_SPORT_DYNAMIC'
  | 'T18_CREATIVE_COLORFUL'
  | 'T19_FAMILY_FRIENDLY'
  | 'T20_ADVENTURE_OUTDOOR'
  | 'T21_FINE_DINING'
  | 'T22_STREET_FOOD'
  | 'T23_ARTISAN_CRAFT'
  | 'T24_CONTEMPORARY_FASHION';

export type ServiceUnitType =
  | 'COFFEE'
  | 'RESTAURANT'
  | 'FARM'
  | 'WORKSHOP'
  | 'SPA'
  | 'YOGA'
  | 'STAY'
  | 'CAMPING'
  | 'RETAIL'
  | 'EVENT_SPACE'
  | 'PHOTOGRAPHY'
  | 'MOTORBIKE'
  | 'CAR'
  | 'SPORTS'
  | 'ENTERTAINMENT'
  | 'TOUR'
  | 'SALON';

export type ServiceOperatorType =
  | 'VENUE_OWNER'
  | 'MANAGEMENT_COMPANY'
  | 'INDEPENDENT_OPERATOR'
  | 'EXTERNAL_SUPPLIER'
  | 'FRANCHISE'
  | 'REVENUE_SHARE_PARTNER';

export type VehicleRequestMode =
  | 'SPECIFIC_VEHICLE'
  | 'VEHICLE_CATEGORY'
  | 'FLEET_ALLOCATION';

export interface VehicleAllocationRecord {
  vehicleId: string;
  plateNumber: string;
  pickupAt: string;
  returnAt: string;
  cartItemId: string;
  turnaroundMinutes: number;
}

export interface OperatingSchedule {
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  daysOfWeek: number[]; // 0..6
  closedDates?: string[];
}

export interface Venue {
  id: string;
  organizationId: string;
  companyId: string;
  brandId: string;
  branchId: string;
  partnerId: string;
  propertyId?: string; // Backward-compatible map to PMS Property
  slug: string;
  name: string;
  localizedName: LocalizedText;
  description: string;
  localizedDescription: LocalizedText;
  destinationId: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  email: string;
  coverImage: string;
  gallery: string[];
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  operatingSchedule: OperatingSchedule;
  isDemoConcept: boolean;
  published: boolean;
  rating: number | null;
  reviewCount: number;
  tags: string[];
  industryGroupId?: string;
  subtypeCode?: string;
  isMultiService?: boolean;
  priceRangeLabel?: string;
  amenities?: string[];
  blocks: StorefrontBlock[];
  version: number;
  updatedAt: string;
}

export interface ServiceUnit {
  id: string;
  venueId: string;
  partnerId: string;
  code: string; // e.g. UNIT01
  slug: string; // coffee, restaurant, spa...
  unitType: ServiceUnitType;
  category: MarketplaceCategory;
  name: string;
  localizedName: LocalizedText;
  description: string;
  imageUrl: string;
  operatorType: ServiceOperatorType;
  operatorPartnerId?: string;
  bookingMethods: BookingMethodCode[];
  operatingSchedule: OperatingSchedule;
  themeOverride?: StorefrontThemeId;
  revenueCenterId: string;
  costCenterId: string;
  qrCodeToken: string;
  active: boolean;
  acceptingBookings: boolean;
  cancellationPolicy: string;
  staffIds: string[];
  sharedResourceIds: string[];
  targetMonthlyRevenueVnd: number;
  allocatedExpenseBudgetVnd: number;
}

export interface OptionValue {
  id: string;
  label: string;
  localizedLabel: LocalizedText;
  priceDeltaVnd: number;
  available: boolean;
  isDefault?: boolean;
  inventoryRefId?: string;
}

export interface OptionGroup {
  id: string;
  productId?: string;
  name: string;
  localizedName: LocalizedText;
  required: boolean;
  multiSelect: boolean;
  minSelect: number;
  maxSelect: number;
  displayOrder: number;
  values: OptionValue[];
  incompatibleValueIds?: Record<string, string[]>; // e.g. Hot incompatible with Extra Ice
}

export interface OptionSelectionSnapshot {
  groupId: string;
  groupName: string;
  valueIds: string[];
  labels: string[];
  priceDeltaVnd: number;
}

export type KitchenStation =
  | 'COFFEE_BAR'
  | 'BEVERAGE_BAR'
  | 'HOT_KITCHEN'
  | 'COLD_KITCHEN'
  | 'BAKERY'
  | 'DESSERT'
  | 'OTHER';

export interface ProductMaster {
  id: string;
  sku: string;
  venueId: string;
  serviceUnitId: string;
  menuSection: string;
  category: MarketplaceCategory;
  name: string;
  localizedName: LocalizedText;
  description: string;
  productType: 'DRINK' | 'FOOD' | 'RETAIL' | 'SPA_SERVICE' | 'WORKSHOP' | 'SPORTS_PASS' | 'PACKAGE' | 'TICKET';
  unit: string;
  imageUrl: string;
  ingredients?: string[];
  allergens?: string[];
  costPriceVnd: number;
  retailPriceVnd: number;
  promoPriceVnd?: number;
  resellerPriceVnd?: number;
  taxPercent: number;
  trackInventory: boolean;
  stockQty?: number;
  prepMinutes: number;
  minOrder: number;
  maxOrder: number;
  kitchenStation?: KitchenStation;
  bookingMethods: BookingMethodCode[];
  optionGroupIds: string[];
  durationMinutes?: number;
  cleanupMinutes?: number;
  requiredResourceType?: SharedResourceType;
  requiresCoupleResources?: boolean;
  availableChannels: ('STOREFRONT' | 'MARKETPLACE' | 'GUEST_PORTAL' | 'TABLE_QR' | 'RESELLER')[];
  isFeatured?: boolean;
  isMarketPrice?: boolean;
  soldOut: boolean;
  active: boolean;
  savedFavoriteCount: number;
  slug?: string;
  originalPriceVnd?: number;
  attributes?: Record<string, string | number | boolean | string[]>;
  gallery?: string[];
  videoUrl?: string;
  shortSummary?: string;
  dietaryTags?: string[];
  serviceSteps?: string[];
  prepInstructions?: string;
  cancellationPolicy?: string;
  reviews?: ProductReviewRecord[];
  coffeeProfile?: CoffeeProductProfile;
}

export interface ProductReviewRecord {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  isDemoSample: true;
}

export interface CoffeeProductProfile {
  beanType: string;
  origin: string;
  roastProfile: string;
  processMethod: string;
  brewMethod: string;
  flavorNotes: string[];
}

export type SharedResourceType =
  | 'ROOM'
  | 'TABLE'
  | 'SEAT'
  | 'COURT'
  | 'SPA_BED'
  | 'TREATMENT_ROOM'
  | 'CLASSROOM'
  | 'INSTRUCTOR'
  | 'STAFF'
  | 'DRIVER'
  | 'VEHICLE'
  | 'EQUIPMENT'
  | 'PROJECTOR'
  | 'KITCHEN_STATION'
  | 'EVENT_SPACE'
  | 'OUTDOOR_AREA'
  | 'OTHER';

export interface SharedResource {
  id: string;
  venueId: string;
  name: string;
  type: SharedResourceType;
  exclusive: boolean;
  capacity: number;
  serviceUnitIds: string[]; // Shared across multiple service units!
  skills?: string[];
  cleanupMinutes: number;
  prepMinutes: number;
  hourlyRateVnd?: number;
  peakHourlyRateVnd?: number;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'BLOCKED';
  operatingSchedule: OperatingSchedule;
  active: boolean;
}

export interface ResourceAllocation {
  id: string;
  resourceId: string;
  serviceUnitId: string;
  orderId: string;
  fulfillmentGroupId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  bufferEndTime: string; // HH:mm including cleanupMinutes
  unitsReserved: number;
  status: 'HELD' | 'CONFIRMED' | 'RELEASED' | 'CANCELLED';
  cartItemId?: string;
  expiresAt?: string;
  note?: string;
}

export interface RestaurantTable {
  id: string;
  venueId: string;
  serviceUnitId: string;
  tableNumber: string;
  area: 'INDOOR' | 'OUTDOOR' | 'WINDOW' | 'PRIVATE_ROOM' | 'GARDEN' | 'ROOFTOP' | 'VIP';
  floor: string;
  minGuests: number;
  maxGuests: number;
  status: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'CLEANING' | 'BLOCKED';
  joinableWithIds: string[];
  bookingDepositVnd: number;
  minimumSpendVnd: number;
  turnaroundMinutes: number;
}

export type KitchenTicketStatus =
  | 'RECEIVED'
  | 'ACCEPTED'
  | 'SCHEDULED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface KitchenTicket {
  id: string;
  orderNumber: string;
  venueId: string;
  serviceUnitId: string;
  station: KitchenStation;
  orderMode: 'DINE_IN' | 'TAKEAWAY' | 'SCHEDULED_PICKUP' | 'DELIVERY' | 'TABLE_PREORDER';
  tableRef?: string;
  productName: string;
  quantity: number;
  optionsSummary: string;
  notes?: string;
  requestedServingAt: string; // ISO datetime
  leadTimeMinutes: number;
  status: KitchenTicketStatus;
  priority: 'NORMAL' | 'HIGH' | 'RUSH';
  createdAt: string;
}

export interface WorkshopSessionRecord {
  id: string;
  venueId: string;
  serviceUnitId: string;
  productId: string;
  title: string;
  artisanName: string;
  instructorResourceId: string;
  classroomResourceId: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  heldCount?: number;
  cancelledCount?: number;
  priceVnd: number;
  sessionsCount: number;
  languages: string[];
  materialsIncluded: string[];
  skillLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ALL';
  status: 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';
}

export interface WorkshopParticipant {
  fullName: string;
  ageGroup?: 'ADULT' | 'CHILD';
  note?: string;
}

export interface WorkshopSessionHold {
  id: string;
  sessionId: string;
  venueId: string;
  serviceUnitId: string;
  cartItemId: string;
  participantsCount: number;
  customerName: string;
  status: 'HELD' | 'CONFIRMED' | 'RELEASED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}

export interface WorkshopCapacityAllocation {
  totalCapacity: number;
  confirmedCount: number;
  activeHeldCount: number;
  cancelledCount: number;
  availableCount: number;
}

export interface WorkshopEnrollment {
  id: string;
  sessionId: string;
  venueId: string;
  serviceUnitId: string;
  orderId: string;
  customerId: string;
  customerName: string;
  participants: WorkshopParticipant[];
  participantsCount: number;
  unitPriceVnd: number;
  totalPriceVnd: number;
  status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  sourceHoldId?: string;
  createdAt: string;
  cancelledAt?: string;
}

export type RestaurantBookingMode =
  | 'TABLE_ONLY'
  | 'TABLE_PREORDER'
  | 'SET_MENU'
  | 'PRIVATE_ROOM'
  | 'GROUP_DINING'
  | 'TAKEAWAY'
  | 'CATERING_QUOTE';

export interface TableReservationRecord {
  id: string;
  venueId: string;
  serviceUnitId: string;
  tableId?: string;
  tableNumber?: string;
  area?: RestaurantTable['area'];
  bookingMode: RestaurantBookingMode;
  date: string;
  arrivalTime: string;
  durationMinutes: number;
  adults: number;
  children: number;
  customerName: string;
  customerPhone: string;
  notes?: string;
  depositVnd: number;
  preorderTotalVnd: number;
  orderId?: string;
  status: 'HELD' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  createdAt: string;
}

export interface SportsReservationRecord {
  id: string;
  venueId: string;
  serviceUnitId: string;
  orderId: string;
  fulfillmentGroupId: string;
  cartItemId?: string;
  date: string;
  slots: { courtId: string; courtName: string; startTime: string; endTime: string; rateVnd: number }[];
  players: number;
  equipmentIds: string[];
  coachResourceId?: string;
  addonProductIds: string[];
  courtTotalVnd: number;
  equipmentTotalVnd: number;
  coachTotalVnd: number;
  addonTotalVnd: number;
  totalVnd: number;
  status: 'HELD' | 'CONFIRMED' | 'CANCELLED';
  createdAt: string;
}

export interface SavedLocation {
  id: string;
  label: string;
  city: string;
  lat: number;
  lng: number;
}

export interface ServicePackageBalance {
  id: string;
  customerId: string;
  productId: string;
  serviceUnitId: string;
  title: string;
  totalSessions: number;
  usedSessions: number;
  expiresAt: string;
  active: boolean;
}

export interface StorefrontBlock {
  id: string;
  code: string; // BL01..BL30
  label: string;
  enabled: boolean;
  order: number;
  styleVariant: 'DEFAULT' | 'MINIMAL' | 'BOLD' | 'GRID';
  ctaLabel?: string;
}

export interface QrEntryPoint {
  id: string;
  code: string;
  type:
    | 'VENUE_QR'
    | 'SERVICE_UNIT_QR'
    | 'TABLE_QR'
    | 'ROOM_QR'
    | 'PRODUCT_QR'
    | 'MENU_QR'
    | 'WORKSHOP_QR'
    | 'EMPLOYEE_REFERRAL_QR'
    | 'CREATOR_REFERRAL_QR'
    | 'PROMOTION_QR';
  venueId: string;
  serviceUnitId?: string;
  targetPath: string;
  label: string;
  tableNumber?: string;
  referralCode?: string;
  requiresGuestSession: boolean;
}

export interface SavedCustomerPreference {
  id: string;
  customerId: string;
  category: 'COFFEE' | 'RESTAURANT' | 'SPA' | 'WORKSHOP' | 'TRAVEL';
  label: string;
  productId?: string;
  selectedOptions: OptionSelectionSnapshot[];
  notes?: string;
  updatedAt: string;
}

export interface RecurringBookingRule {
  id: string;
  customerId: string;
  venueId: string;
  serviceUnitId: string;
  productId: string;
  title: string;
  pattern: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  preferredTime: string;
  startDate: string;
  endDate: string;
  maxOccurrences: number;
  spendingLimitVnd: number;
  mode: 'REMINDER_ONLY' | 'APPROVAL_REQUIRED';
  nextOccurrenceDate: string;
  active: boolean;
}

export interface LoyaltyAccount {
  id: string;
  customerId: string;
  scope: 'PLATFORM_MEMBERSHIP' | 'BRAND_MEMBERSHIP' | 'VENUE_MEMBERSHIP' | 'SERVICE_UNIT_MEMBERSHIP';
  scopeEntityId: string; // e.g. 'ntrip-pro' or venueId
  tier: 'MEMBER' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND' | 'ELITE';
  pointsBalance: number;
  issuedOrderIds: string[]; // Prevents duplicate point issuance
  expiresAt: string;
}

export interface TripItineraryItem {
  id: string;
  day: number;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  venueId?: string;
  serviceUnitId?: string;
  listingId?: string;
  productId?: string;
  title: string;
  category: MarketplaceCategory;
  isPassive: boolean; // Accommodation nights & continuous vehicle rental
  participants: number;
  estimatedCostVnd: number;
  locationArea: string;
}

export interface TripItinerary {
  id: string;
  customerId: string;
  title: string;
  destinationId: string;
  startDate: string;
  endDate: string;
  participants: number;
  budgetVnd: number;
  items: TripItineraryItem[];
  updatedAt: string;
}

export interface SharedExpenseAllocation {
  id: string;
  expenseTitle: string;
  totalAmountVnd: number;
  method: 'EQUAL' | 'REVENUE_SHARE' | 'FLOOR_AREA' | 'HEADCOUNT' | 'CUSTOM_PERCENT';
  allocations: { serviceUnitId: string; amountVnd: number; weight: number }[];
  periodLabel: string;
  createdAt: string;
}

export interface IndustryCategoryConfig {
  id: string;
  code: string;
  localizedName: LocalizedText;
  iconKey: string;
  supportedBookingMethods: BookingMethodCode[];
  recommendedTheme: StorefrontThemeId;
  requiredResourceTypes: SharedResourceType[];
  defaultCommissionPercent: number;
  requiresApproval: boolean;
  active: boolean;
}

export interface MarketplaceV13Database {
  venues: Venue[];
  serviceUnits: ServiceUnit[];
  products: ProductMaster[];
  optionGroups: OptionGroup[];
  sharedResources: SharedResource[];
  resourceAllocations: ResourceAllocation[];
  restaurantTables: RestaurantTable[];
  kitchenTickets: KitchenTicket[];
  workshopSessions: WorkshopSessionRecord[];
  workshopHolds?: WorkshopSessionHold[];
  workshopEnrollments?: WorkshopEnrollment[];
  tableReservations?: TableReservationRecord[];
  sportsReservations?: SportsReservationRecord[];
  savedLocations?: SavedLocation[];
  recentlyVisitedVenueIds?: string[];
  packageBalances: ServicePackageBalance[];
  qrEntries: QrEntryPoint[];
  savedPreferences: SavedCustomerPreference[];
  recurringBookings: RecurringBookingRule[];
  loyaltyAccounts: LoyaltyAccount[];
  itineraries: TripItinerary[];
  sharedExpenses: SharedExpenseAllocation[];
  industryConfigs: IndustryCategoryConfig[];
  datasetMode?: 'LIGHT' | 'STANDARD' | 'FULL';
  migrationVersion?: number;
}
