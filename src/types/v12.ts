import type { AssignmentStatus, MarketplaceCategory } from './marketplace';

export type UserAccountType =
  | 'CUSTOMER'
  | 'PARTNER_OWNER'
  | 'PARTNER_MANAGER'
  | 'PARTNER_EMPLOYEE'
  | 'SUPPLIER'
  | 'DRIVER'
  | 'CREATOR'
  | 'AFFILIATE'
  | 'PLATFORM_SUPPORT'
  | 'PLATFORM_OPERATOR'
  | 'PLATFORM_ADMIN';

export interface ActorContext {
  userId: string;
  userName: string;
  accountType: UserAccountType;
  authorizedPartnerIds: string[];
  authorizedPropertyIds: string[];
  isDemoMode: boolean;
}

export type BookingSourceChannel =
  | 'NTRIP_PRO_MARKETPLACE'
  | 'PARTNER_DIRECT_WEBSITE'
  | 'GUEST_PORTAL'
  | 'FRONT_DESK'
  | 'PHONE'
  | 'WALK_IN'
  | 'AGENCY'
  | 'AFFILIATE';

export interface ServiceReservationRef {
  id: string;
  system: 'PMS_ROOM' | 'TOUR_DEPARTURE' | 'VEHICLE_RENTAL' | 'TRANSFER_TRIP' | 'TICKET_ALLOCATION' | 'SERVICE_REQUEST';
  externalRefId: string;
  createdAt: string;
}

export interface InventoryAllocation {
  id: string;
  category: MarketplaceCategory;
  sourceEntityId: string; // roomId / departureId / vehicleId / ticketId
  quantity: number;
  startDate: string;
  endDate: string;
  status: 'HELD' | 'ALLOCATED' | 'RELEASED' | 'CONSUMED';
  createdAt: string;
}

export interface FinancialAllocation {
  id: string;
  fulfillmentGroupId: string;
  grossPaidVnd: number;
  voucherDiscountVnd: number;
  refundableDepositVnd: number;
  commissionableBaseVnd: number;
  supplierPayableVnd: number;
  platformCommissionVnd: number;
  accommodationCommissionVnd: number;
  staffCommissionVnd: number;
  creatorCommissionVnd: number;
  refundedVnd: number;
  roundingResidualVnd: number;
  settlementStatus: 'UNSETTLED' | 'PENDING' | 'SETTLED' | 'REVERSED';
  snapshotAt: string;
  immutable: true;
}

export interface FulfillmentGroup {
  id: string;
  groupNumber: string;
  orderId: string;
  subOrderId: string;
  partnerId: string;
  partnerName: string;
  venueId?: string;
  serviceUnitId?: string;
  distributionRequestId?: string;
  category: MarketplaceCategory;
  inventorySource: 'PMS' | 'TOUR' | 'VEHICLE' | 'TRANSFER' | 'TICKET' | 'LOCAL_SERVICE' | 'PACKAGE';
  serviceDateStart: string;
  serviceDateEnd: string;
  confirmationMethod: 'INSTANT' | 'SUPPLIER_ACCEPT' | 'DRIVER_ACCEPT' | 'MANUAL';
  bookingStatus: 'PENDING' | 'CONFIRMED' | 'PARTIAL' | 'CANCELLED' | 'COMPLETED';
  fulfillmentStatus: AssignmentStatus;
  itemIds: string[];
  allocations: InventoryAllocation[];
  vehicleAllocations?: import('./v13').VehicleAllocationRecord[];
  selectedOptions?: import('./v13').OptionSelectionSnapshot[];
  reservationRefs: ServiceReservationRef[];
  priceSnapshotVnd: number;
  discountSnapshotVnd: number;
  depositSnapshotVnd: number;
  cancellationPolicy: string;
  refundAmountVnd: number;
  financialAllocation?: FinancialAllocation;
  version: number;
  responseDeadlineAt?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  idempotencyKey?: string;
  updatedAt: string;
}

export type RelationshipStatus =
  | 'DISCOVERED'
  | 'INVITED'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'TERMINATED';

export interface PartnerRelationship {
  id: string;
  hotelPartnerId: string;
  hotelPartnerName: string;
  supplierPartnerId: string;
  supplierPartnerName: string;
  destinationId: string;
  categories: MarketplaceCategory[];
  status: RelationshipStatus;
  requestedBy: 'HOTEL' | 'SUPPLIER';
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierAgreement {
  id: string;
  relationshipId: string;
  hotelPartnerId: string;
  supplierPartnerId: string;
  commissionModel: 'PERCENTAGE' | 'NET_RATE';
  hotelCommissionPercent: number;
  platformCommissionPercent: number;
  staffCommissionPercent: number;
  creatorCommissionPercent: number;
  settlementSchedule: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  allowWebsiteResale: boolean;
  allowGuestPortalResale: boolean;
  validFrom: string;
  validTo: string;
  active: boolean;
}

export interface ResellerProduct {
  id: string;
  relationshipId: string;
  agreementId: string;
  hotelPartnerId: string;
  supplierPartnerId: string;
  sourceListingId: string; // References authoritative supplier inventory (NO duplicate inventory!)
  category: MarketplaceCategory;
  title: string;
  supplierBasePriceVnd: number;
  resellerPriceVnd: number;
  publishToWebsite: boolean;
  publishToGuestPortal: boolean;
  enabled: boolean;
  updatedAt: string;
}

export type GuestJourneyStage =
  | 'BOOKING_CONFIRMED'
  | 'PRE_ARRIVAL_7_DAYS'
  | 'PRE_ARRIVAL_3_DAYS'
  | 'PRE_ARRIVAL_1_DAY'
  | 'CHECKED_IN'
  | 'DURING_STAY'
  | 'PRE_CHECKOUT'
  | 'CHECKED_OUT'
  | 'POST_STAY';

export interface GuestJourneyRule {
  id: string;
  stage: GuestJourneyStage;
  title: string;
  categories: MarketplaceCategory[];
  channel: 'GUEST_PORTAL' | 'IN_APP_SIMULATED' | 'EMAIL_SIMULATED';
  enabled: boolean;
}

export interface ServiceRecommendation {
  id: string;
  dedupeKey: string;
  reservationId: string;
  guestName: string;
  stage: GuestJourneyStage;
  listingId: string;
  title: string;
  category: MarketplaceCategory;
  estimatedPriceVnd: number;
  potentialCommissionVnd: number;
  reason: string;
  status: 'SUGGESTED' | 'VIEWED' | 'ACCEPTED' | 'DISMISSED';
  createdAt: string;
}

export interface MarketingConsent {
  customerId: string;
  emailOptIn: boolean;
  inAppOptIn: boolean;
  smsOptIn: boolean;
  updatedAt: string;
}

export interface B2BNetworkDatabase {
  relationships: PartnerRelationship[];
  agreements: SupplierAgreement[];
  resellerProducts: ResellerProduct[];
  journeyRules: GuestJourneyRule[];
  recommendations: ServiceRecommendation[];
  marketingConsents: MarketingConsent[];
}
