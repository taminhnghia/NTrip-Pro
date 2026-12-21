import type { SupportedCurrency, SupportedLocale } from '../config/app';
import type { LocalizedText, ListingStatus } from './domain';

export type PartnerBusinessType =
  | 'P01_HOTEL'
  | 'P02_RESORT'
  | 'P03_VILLA'
  | 'P04_HOMESTAY'
  | 'P05_SERVICED_APARTMENT'
  | 'P06_HOSTEL'
  | 'P07_TOUR_OPERATOR'
  | 'P08_MOTORBIKE_RENTAL'
  | 'P09_CAR_RENTAL'
  | 'P10_TRANSPORT_DRIVER'
  | 'P11_ATTRACTION'
  | 'P12_RESTAURANT'
  | 'P13_COFFEE'
  | 'P14_EXPERIENCE'
  | 'P15_SPA_WELLNESS'
  | 'P16_SHOPPING'
  | 'P17_EVENT_TICKET'
  | 'P18_TRAVEL_AGENCY';

export type MarketplaceCategory =
  | 'STAY'
  | 'TOUR'
  | 'MOTORBIKE'
  | 'CAR'
  | 'TRANSFER'
  | 'TICKET'
  | 'EXPERIENCE'
  | 'RESTAURANT'
  | 'COFFEE'
  | 'SPA'
  | 'SHOPPING'
  | 'PACKAGE';

export type DistributionMode =
  | 'DIRECT_BOOKING'
  | 'SMART_MATCHING'
  | 'AUTO_ASSIGNMENT'
  | 'REQUEST_FOR_QUOTATION'
  | 'MANUAL_ASSIGNMENT';

export type AssignmentStatus =
  | 'NEW'
  | 'WAITING_PARTNER'
  | 'ACCEPTED'
  | 'QUOTATION_SENT'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'DISPUTED'
  | 'REASSIGNED';

export type DemoPersonaRole =
  | 'TRAVELLER'
  | 'HOTEL_OWNER'
  | 'HOTEL_RECEPTIONIST'
  | 'TOUR_OPERATOR'
  | 'MOTORBIKE_SUPPLIER'
  | 'CAR_SUPPLIER'
  | 'DRIVER'
  | 'LOCAL_SERVICE_PARTNER'
  | 'PLATFORM_OPERATOR'
  | 'PLATFORM_ADMIN';

export type WebsiteThemeCode = 'THEME01_LUXURY_HOTEL' | 'THEME02_NATURE_HOMESTAY' | 'THEME03_URBAN_SERVICES';

export interface MarketplacePartner {
  id: string;
  slug: string;
  name: string;
  businessType: PartnerBusinessType;
  categories: MarketplaceCategory[];
  propertyId?: string; // Links directly to PMS Property when accommodation partner is managed in PMS
  ownerName: string;
  email: string;
  phone: string;
  taxCode?: string;
  bankAccount?: string;
  destinationId: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  approvalStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
  active: boolean;
  verified: boolean;
  acceptsMarketplaceOrders: boolean;
  autoConfirmEligible: boolean;
  commissionOverridePercent?: number;
  rating: number | null; // null for new partners (never fabricate!)
  reviewCount: number;
  responseTimeMinutes: number;
  fulfillmentRate: number; // 0..1
  cancellationRate: number; // 0..1
  recentAssignmentsCount: number; // Used for fair distribution balancing
  maxConcurrentCapacity: number;
  activeAssignmentsCount: number;
  description: string;
  coverImage: string;
  createdAt: string;
}

export interface Destination {
  id: string;
  slug: string;
  name: string;
  localizedName: LocalizedText;
  region: 'NORTH' | 'CENTRAL' | 'HIGHLANDS' | 'SOUTH';
  tagline: string;
  description: string;
  coverImage: string;
  latitude: number;
  longitude: number;
  popular: boolean;
  bestMonths: string;
  listingCount: number;
}

export interface MarketplaceListing {
  id: string;
  slug: string;
  partnerId: string;
  destinationId: string;
  city: string;
  category: MarketplaceCategory;
  title: string;
  localizedTitle: LocalizedText;
  subtitle: string;
  description: string;
  imageUrl: string;
  gallery: string[];
  priceVnd: number;
  originalPriceVnd?: number;
  priceUnit: 'NIGHT' | 'PERSON' | 'DAY' | 'TRIP' | 'TICKET' | 'SESSION' | 'PACKAGE';
  depositVnd?: number;
  deliveryFeeVnd?: number;
  multiDayDiscountPercent?: number;
  maxGuests: number;
  amenities: string[];
  highlights: string[];
  tags: string[];
  isDeal?: boolean;
  isFeatured?: boolean;
  isSponsored?: boolean; // Strictly separated from organic ranking
  instantConfirm: boolean;
  distributionMode: DistributionMode;
  status: ListingStatus;
  rating: number | null; // null if new
  reviewCount: number;
  propertyId?: string; // Link to PMS property
  tourId?: string;
  vehicleIds?: string[];
  transferId?: string;
  ticketId?: string;
  experienceId?: string;
  packageId?: string;
  venueId?: string;
  serviceUnitId?: string;
  industryGroupId?: string;
  subtypeCode?: string;
  latitude: number;
  longitude: number;
  cancellationPolicy: string;
  createdAt: string;
}

export interface TourDeparture {
  id: string;
  tourId: string;
  departureDate: string; // YYYY-MM-DD
  startTime: string;
  capacity: number;
  bookedSeats: number;
  priceAdultVnd: number;
  priceChildVnd: number;
  status: 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED';
}

export interface TourProduct {
  id: string;
  partnerId: string;
  destinationId: string;
  code: string;
  title: string;
  durationLabel: string;
  tourType: 'HALF_DAY' | 'FULL_DAY' | 'MULTI_DAY' | 'PRIVATE' | 'FOOD' | 'ADVENTURE';
  pickupArea: string;
  includes: string[];
  excludes: string[];
  itinerary: { time: string; title: string; detail: string }[];
  departures: TourDeparture[];
  priceAdultVnd: number;
  priceChildVnd: number;
  active: boolean;
}

export interface VehicleUnit {
  id: string;
  partnerId: string;
  destinationId: string;
  category: 'MOTORBIKE' | 'CAR';
  plateNumber: string;
  brand: string;
  model: string;
  year: number;
  transmission: 'AUTOMATIC' | 'MANUAL' | 'SEMI_AUTO';
  seats: number;
  fuelType: 'PETROL' | 'ELECTRIC' | 'HYBRID';
  color: string;
  hourlyRateVnd: number;
  dailyRateVnd: number;
  depositVnd: number;
  deliveryFeeVnd: number;
  multiDayDiscountPercent: number;
  withDriverAvailable: boolean;
  helmetsIncluded?: number;
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' | 'UNAVAILABLE';
  active: boolean;
}

export interface VehicleRentalBooking {
  id: string;
  orderId: string;
  subOrderId: string;
  vehicleId: string;
  partnerId: string;
  pickupAt: string; // ISO datetime
  returnAt: string; // ISO datetime
  billingMode: 'HOURLY' | 'CALENDAR_DAY' | 'PER_24H';
  deliveryRequested: boolean;
  deliveryAddress?: string;
  rentalSubtotalVnd: number;
  deliveryFeeVnd: number;
  discountVnd: number;
  depositVnd: number;
  status: 'RESERVED' | 'HANDED_OVER' | 'RETURNED' | 'CANCELLED';
}

export interface TransferProduct {
  id: string;
  partnerId: string;
  destinationId: string;
  routeLabel: string;
  origin: string;
  destination: string;
  vehicleClass: 'SEDAN_4' | 'SUV_7' | 'VAN_16' | 'LIMOUSINE_9';
  maxPassengers: number;
  maxLuggage: number;
  basePriceVnd: number;
  nightSurchargeVnd: number;
  durationMinutes: number;
  active: boolean;
}

export interface AttractionTicket {
  id: string;
  partnerId: string;
  destinationId: string;
  title: string;
  venueName: string;
  validDays: number;
  priceAdultVnd: number;
  priceChildVnd: number;
  dailyQuota: number;
  soldToday: number;
  instantQrDemo: boolean;
  active: boolean;
}

export interface ExperienceProduct {
  id: string;
  partnerId: string;
  destinationId: string;
  title: string;
  category: 'WORKSHOP' | 'CULTURE' | 'WELLNESS' | 'PHOTOGRAPHY' | 'CULINARY';
  durationMinutes: number;
  pricePerPersonVnd: number;
  maxParticipants: number;
  active: boolean;
}

export interface PackageComponent {
  id: string;
  category: MarketplaceCategory;
  listingId?: string;
  label: string;
  mandatory: boolean;
  allocatedPriceVnd: number;
  quantity: number;
}

export interface TravelPackage {
  id: string;
  partnerId: string;
  destinationId: string;
  title: string;
  durationLabel: string;
  bundlePriceVnd: number;
  standaloneTotalVnd: number;
  savingsVnd: number;
  components: PackageComponent[];
  active: boolean;
}

export interface CustomerAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  preferredLocale: SupportedLocale;
  preferredCurrency: SupportedCurrency;
  nationality: string;
  wishlistIds: string[];
  loyaltyPoints: number;
  tier: 'EXPLORER' | 'SILVER' | 'GOLD';
  savedVouchers: string[];
  createdAt: string;
}

export interface VoucherRule {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  minSpendVnd: number;
  maxDiscountVnd?: number;
  categories?: MarketplaceCategory[];
  expiresAt: string;
  active: boolean;
}

export interface CartItem {
  id: string;
  listingId: string;
  partnerId: string;
  category: MarketplaceCategory;
  title: string;
  imageUrl: string;
  startDate: string; // YYYY-MM-DD or ISO
  endDate: string;
  quantity: number;
  adults: number;
  children: number;
  unitPriceVnd: number;
  subtotalVnd: number;
  depositVnd: number;
  deliveryFeeVnd: number;
  discountVnd: number;
  roomTypeId?: string;
  departureId?: string;
  vehicleId?: string;
  vehicleRequestMode?: import('./v13').VehicleRequestMode;
  turnaroundMinutes?: number;
  venueId?: string;
  serviceUnitId?: string;
  productId?: string;
  tableId?: string;
  resourceId?: string;
  selectedOptions?: import('./v13').OptionSelectionSnapshot[];
  billingMode?: 'HOURLY' | 'CALENDAR_DAY' | 'PER_24H';
  deliveryRequested?: boolean;
  deliveryAddress?: string;
  autoAssignConsent?: boolean;
  distributionMode: DistributionMode;
  bookingSource?: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
  metadata?: Record<string, string | number | boolean>;
}

export interface CustomerCart {
  customerId: string;
  items: CartItem[];
  voucherCode?: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  listingId: string;
  category: MarketplaceCategory;
  title: string;
  startDate: string;
  endDate: string;
  quantity: number;
  adults: number;
  children: number;
  unitPriceVnd: number;
  subtotalVnd: number;
  depositVnd: number;
  deliveryFeeVnd: number;
  roomTypeId?: string;
  departureId?: string;
  vehicleId?: string;
  reservationId?: string; // Linked PMS reservation ID
  ticketCodeDemo?: string;
}

export interface PartnerSubOrder {
  id: string;
  subOrderNumber: string;
  orderId: string;
  partnerId: string;
  partnerName: string;
  category: MarketplaceCategory;
  items: OrderItem[];
  subtotalVnd: number;
  discountVnd: number;
  depositVnd: number;
  totalVnd: number;
  commissionRatePercent: number;
  commissionAmountVnd: number;
  netPartnerPayoutVnd: number;
  fulfillmentStatus: AssignmentStatus;
  responseDeadlineAt?: string;
  rejectionReason?: string;
  distributionRequestId?: string;
  linkedReservationId?: string;
  linkedReservationIds?: string[];
  fulfillmentGroups?: import('./v12').FulfillmentGroup[];
  version?: number;
  bookingSource: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  bookingSource: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
  status: 'PENDING' | 'CONFIRMED' | 'PARTIALLY_CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED';
  paymentStatus: 'UNPAID' | 'PAID_DEMO' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  currency: SupportedCurrency;
  subtotalVnd: number;
  discountVnd: number;
  deliveryFeeVnd: number;
  depositVnd: number;
  totalVnd: number;
  voucherCode?: string;
  specialRequests?: string;
  subOrders: PartnerSubOrder[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DistributionCandidate {
  partnerId: string;
  partnerName: string;
  eligible: boolean;
  ineligibilityReasons: string[];
  totalScore: number; // 0..100
  breakdown: {
    matchScore: number; // weight 25%
    priceScore: number; // weight 20%
    qualityScore: number; // weight 15%
    distanceScore: number; // weight 10%
    responseScore: number; // weight 10%
    fulfillmentScore: number; // weight 10%
    cancellationScore: number; // weight 5%
    fairnessScore: number; // weight 5%
  };
  estimatedPriceVnd: number;
  distanceKm: number | null;
  weightRedistributionNote?: string;
}

export interface AssignmentAttempt {
  id: string;
  attemptNumber: number;
  partnerId: string;
  partnerName: string;
  mode: DistributionMode;
  sentAt: string;
  deadlineAt: string;
  respondedAt?: string;
  status: AssignmentStatus;
  reason?: string;
  actor: string;
}

export interface DistributionRequest {
  id: string;
  requestNumber: string;
  orderId?: string;
  subOrderId?: string;
  rfqId?: string;
  customerId: string;
  customerName: string;
  category: MarketplaceCategory;
  destinationId: string;
  title: string;
  startDate: string;
  endDate: string;
  quantity: number;
  budgetVnd?: number;
  distributionMode: DistributionMode;
  autoAssignConsent: boolean;
  exclusiveService: boolean;
  status: AssignmentStatus;
  assignedPartnerId?: string;
  assignedPartnerName?: string;
  originalPartnerId?: string;
  responseDeadlineMinutes: number;
  currentDeadlineAt?: string;
  candidates: DistributionCandidate[];
  attempts: AssignmentAttempt[];
  auditTrail: { id: string; timestamp: string; actor: string; message: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface QuotationLine {
  id: string;
  description: string;
  category: MarketplaceCategory;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
}

export interface PartnerQuotation {
  id: string;
  quoteNumber: string;
  rfqId: string;
  partnerId: string;
  partnerName: string;
  partnerRating: number | null;
  lines: QuotationLine[];
  subtotalVnd: number;
  depositRequiredVnd: number;
  validUntil: string;
  cancellationPolicy: string;
  notes: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';
  createdAt: string;
}

export interface RfqRequest {
  id: string;
  rfqNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  destinationId: string;
  title: string;
  groupSize: number;
  startDate: string;
  endDate: string;
  budgetVnd: number;
  requestedCategories: MarketplaceCategory[];
  requirements: string;
  status: 'OPEN' | 'QUOTING' | 'AWARDED' | 'EXPIRED' | 'CANCELLED';
  invitedPartnerIds: string[];
  acceptedQuoteId?: string;
  convertedOrderId?: string;
  createdAt: string;
}

export interface CommissionRule {
  id: string;
  category: MarketplaceCategory | 'DEFAULT';
  bookingSource: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
  ratePercent: number;
  label: string;
  active: boolean;
}

export interface CommissionEntry {
  id: string;
  orderId: string;
  subOrderId: string;
  partnerId: string;
  partnerName: string;
  category: MarketplaceCategory;
  bookingSource: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
  commissionableBaseVnd: number; // Strictly excludes refundable security deposits!
  excludedDepositVnd: number;
  ratePercent: number;
  commissionAmountVnd: number;
  partnerNetVnd: number;
  status: 'PENDING' | 'CONFIRMED' | 'SETTLED' | 'REVERSED';
  settlementBatchId?: string;
  createdAt: string;
  reversedAt?: string;
}

export interface SettlementBatch {
  id: string;
  batchNumber: string;
  partnerId: string;
  partnerName: string;
  periodStart: string;
  periodEnd: string;
  commissionEntryIds: string[];
  grossAmountVnd: number;
  commissionDeductedVnd: number;
  adjustmentsVnd: number;
  netPayoutVnd: number;
  status: 'DRAFT' | 'APPROVED' | 'PAID_DEMO';
  createdAt: string;
  paidAt?: string;
}

export interface WebsiteSection {
  id: string;
  type: 'HERO' | 'ABOUT' | 'FEATURED_LISTINGS' | 'AMENITIES' | 'OFFERS' | 'REVIEWS' | 'GALLERY' | 'LOCATION' | 'CONTACT' | 'BOOKING_BAR';
  title: string;
  subtitle?: string;
  enabled: boolean;
  order: number;
}

export interface PartnerWebsite {
  id: string;
  partnerId: string;
  slug: string;
  theme: WebsiteThemeCode;
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  heroImage: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  published: boolean;
  sections: WebsiteSection[];
  updatedAt: string;
}

export interface GuestSession {
  id: string;
  token: string;
  propertyId: string;
  propertySlug: string;
  reservationId: string;
  guestName: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  active: boolean;
  createdAt: string;
}

export interface GuestServiceRequest {
  id: string;
  sessionId: string;
  propertyId: string;
  reservationId: string;
  roomNumber: string;
  category: 'HOUSEKEEPING' | 'MINIBAR' | 'COFFEE' | 'RESTAURANT' | 'MOTORBIKE' | 'AIRPORT_TRANSFER' | 'TOUR' | 'SPA' | 'MAINTENANCE' | 'LATE_CHECKOUT';
  title: string;
  quantity: number;
  amountVnd: number;
  chargeToRoom: boolean;
  folioChargeKey?: string; // Duplicate charge prevention
  status: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderRole: 'CUSTOMER' | 'PARTNER' | 'ADMIN' | 'SYSTEM';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  customerId: string;
  customerName: string;
  partnerId: string;
  partnerName: string;
  orderId?: string;
  subject: string;
  unreadCustomer: number;
  unreadPartner: number;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface ReviewItem {
  id: string;
  listingId: string;
  partnerId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  verifiedBooking: boolean;
  createdAt: string;
}

export interface DisputeTicket {
  id: string;
  ticketNumber: string;
  orderId: string;
  subOrderId?: string;
  customerId: string;
  customerName: string;
  partnerId: string;
  partnerName: string;
  reason: string;
  refundRequestedVnd: number;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_REFUND' | 'RESOLVED_REJECTED' | 'CLOSED';
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TravelGuide {
  id: string;
  slug: string;
  destinationId: string;
  title: string;
  excerpt: string;
  category: 'GUIDE' | 'FOOD' | 'ITINERARY' | 'TIPS';
  readMinutes: number;
  coverImage: string;
  publishedAt: string;
}

export interface TravelVideo {
  id: string;
  destinationId: string;
  title: string;
  creatorHandle: string;
  durationLabel: string;
  coverImage: string;
  linkedListingId: string;
  viewsLabel: string;
}

export interface HomepageSectionConfig {
  id: string;
  key: string;
  title: string;
  enabled: boolean;
  order: number;
}

export interface MarketplaceDatabase {
  destinations: Destination[];
  partners: MarketplacePartner[];
  listings: MarketplaceListing[];
  tours: TourProduct[];
  vehicles: VehicleUnit[];
  vehicleRentals: VehicleRentalBooking[];
  transfers: TransferProduct[];
  tickets: AttractionTicket[];
  experiences: ExperienceProduct[];
  packages: TravelPackage[];
  customers: CustomerAccount[];
  vouchers: VoucherRule[];
  cart: CustomerCart;
  orders: CustomerOrder[];
  distributionRequests: DistributionRequest[];
  rfqs: RfqRequest[];
  quotations: PartnerQuotation[];
  commissionRules: CommissionRule[];
  commissions: CommissionEntry[];
  settlements: SettlementBatch[];
  partnerWebsites: PartnerWebsite[];
  guestSessions: GuestSession[];
  guestRequests: GuestServiceRequest[];
  conversations: Conversation[];
  reviews: ReviewItem[];
  disputes: DisputeTicket[];
  guides: TravelGuide[];
  videos: TravelVideo[];
  homepageSections: HomepageSectionConfig[];
  ntripExternalEnabled: boolean;
  b2b?: import('./v12').B2BNetworkDatabase;
  v13?: import('./v13').MarketplaceV13Database;
}
