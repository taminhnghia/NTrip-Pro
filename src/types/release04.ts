// ============================================================================
// NTRIP PRO — MEGA IMPLEMENTATION RELEASE 04
// Executable Domain Adapters, Permissions Separation, Partner Acquisition,
// Refund Workflow, Customer Super App V2 & Recovery Types
// ============================================================================

import type { CanonicalItemType15 } from './release03';

export type PermissionActorRole =
  | 'CUSTOMER'
  | 'EMPLOYEE'
  | 'MANAGER'
  | 'FINANCE'
  | 'ADMIN';

export type ProtectedActionKey =
  | 'CREATE_BOOKING'
  | 'CONFIRM_QUOTE'
  | 'SIMULATE_CUSTOMER_PAYMENT'
  | 'VIEW_OWN_BOOKING'
  | 'REQUEST_RESCHEDULE'
  | 'REQUEST_CANCELLATION'
  | 'REQUEST_REFUND'
  | 'CONTACT_SUPPORT'
  | 'SUBMIT_REVIEW'
  | 'OPERATOR_CONFIRM_BOOKING'
  | 'CHECK_IN_CUSTOMER'
  | 'START_SERVICE'
  | 'UPDATE_SERVICE_PROGRESS'
  | 'COMPLETE_SERVICE'
  | 'RECORD_EXCEPTION'
  | 'APPROVE_DISCOUNT'
  | 'APPROVE_CANCELLATION_EXCEPTION'
  | 'APPROVE_REFUND'
  | 'RESOLVE_DISPUTE'
  | 'RECORD_COLLECTION'
  | 'RECONCILE_TRANSACTIONS'
  | 'APPROVE_SETTLEMENT'
  | 'REVIEW_LEDGER_EXCEPTIONS';

export type DomainAdapterOperation =
  | 'VALIDATE_CATALOG'
  | 'CALCULATE_PRICING'
  | 'CHECK_AVAILABILITY'
  | 'CREATE_HOLD'
  | 'CONFIRM'
  | 'CREATE_DOMAIN_TXN'
  | 'RELEASE_HOLD'
  | 'FULFILL'
  | 'CANCEL'
  | 'REFUND'
  | 'RECONCILE';

export interface DomainAdapterExecutionRecord {
  id: string;
  orderId: string;
  lineId: string;
  itemType: CanonicalItemType15;
  adapterKey: string;
  domainEntityType:
    | 'PMS_RESERVATION'
    | 'VEHICLE_RENTAL_CONTRACT'
    | 'POS_KITCHEN_ORDER'
    | 'WORKSHOP_RESERVATION'
    | 'MEMBERSHIP_ENTITLEMENT'
    | 'GIFT_VOUCHER'
    | 'SERVICE_PACKAGE_WALLET'
    | 'TABLE_RESERVATION'
    | 'EQUIPMENT_RENTAL_CONTRACT'
    | 'TOUR_SEAT_RESERVATION'
    | 'ATTRACTION_TICKET'
    | 'SPORTS_COURT_RESERVATION'
    | 'EVENT_HALL_RESERVATION'
    | 'RETAIL_ORDER'
    | 'MULTI_SERVICE_BOOKING';
  domainEntityId: string;
  venueId: string;
  status: 'HELD' | 'CONFIRMED' | 'FULFILLED' | 'CANCELLED' | 'REFUNDED' | 'RELEASED';
  summary: string;
  secondaryEntityId?: string; // e.g., Kitchen ticket id for F&B
  createdAt: string;
  updatedAt: string;
}

export interface GiftVoucherIssued {
  id: string;
  code: string;
  orderId: string;
  lineId: string;
  venueId: string;
  recipientName: string;
  faceValueVnd: number;
  remainingValueVnd: number;
  status: 'ACTIVE' | 'REDEEMED' | 'VOIDED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}

export interface MembershipEntitlement {
  id: string;
  code: string;
  orderId: string;
  lineId: string;
  venueId: string;
  memberName: string;
  tier: 'SILVER' | 'GOLD' | 'CORPORATE' | 'VIP';
  benefitSummary: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED' | 'EXPIRED';
  validUntil: string;
  createdAt: string;
}

export interface TableReservationRecordV4 {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  guestName: string;
  partySize: number;
  diningMode: 'TABLE_ONLY' | 'PRE_ORDER' | 'TAKEAWAY' | 'SCHEDULED_PICKUP' | 'GROUP_DINING';
  scheduledAt: string;
  dietaryNotes?: string;
  specialInstructions?: string;
  status: 'HELD' | 'CONFIRMED' | 'SEATED' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface SportsCourtReservation {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  courtLabel: string;
  playerName: string;
  startAt: string;
  endAt: string;
  status: 'HELD' | 'CONFIRMED' | 'PLAYING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface EventHallReservation {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  eventTitle: string;
  organizerName: string;
  guestCount: number;
  startAt: string;
  endAt: string;
  status: 'HELD' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface EquipmentContractRecord {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  equipmentName: string;
  renterName: string;
  quantity: number;
  startAt: string;
  endAt: string;
  depositHeldVnd: number;
  inspectionStatus: 'PENDING' | 'PASSED' | 'DAMAGE_NOTED';
  status: 'HELD' | 'CONFIRMED' | 'RETURNED' | 'CANCELLED';
  createdAt: string;
}

export interface RetailOrderRecord {
  id: string;
  orderId: string;
  lineId: string;
  venueId: string;
  productName: string;
  customerName: string;
  quantity: number;
  totalVnd: number;
  status: 'HELD' | 'CONFIRMED' | 'PACKED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';
  createdAt: string;
}

export interface RefundRequestV4 {
  id: string;
  orderId: string;
  lineId: string;
  customerName: string;
  requestedAmountVnd: number;
  requestedSecurityDepositVnd: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
}

export interface CustomerNotificationV4 {
  id: string;
  customerName: string;
  title: string;
  message: string;
  kind: 'BOOKING' | 'PAYMENT' | 'REFUND' | 'OFFER' | 'SYSTEM_DEMO';
  read: boolean;
  createdAt: string;
}

export interface PartnerLeadV4 {
  id: string;
  track: 'PARTNER' | 'LIST_BUSINESS' | 'AFFILIATE' | 'SUPPLIER' | 'RESELLER' | 'ENTERPRISE' | 'DEMO_REQUEST';
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  industry: string;
  notes?: string;
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'ARCHIVED';
  createdAt: string;
}

export interface StudioConfigSnapshot {
  id: string;
  venueId: string;
  savedAt: string;
  label: string;
  snapshot: import('./release03').StorefrontCustomization;
}

export interface RecentlyViewedEntry {
  venueId: string;
  venueName: string;
  city: string;
  viewedAt: string;
}

export interface Release04Review {
  id: string;
  venueId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Release04DatabaseSlice {
  migrationVersion: number;
  adapterRecords: DomainAdapterExecutionRecord[];
  giftVouchers: GiftVoucherIssued[];
  memberships: MembershipEntitlement[];
  tableReservations: TableReservationRecordV4[];
  sportsReservations: SportsCourtReservation[];
  eventReservations: EventHallReservation[];
  equipmentContracts: EquipmentContractRecord[];
  retailOrders: RetailOrderRecord[];
  refundRequests: RefundRequestV4[];
  customerNotifications: CustomerNotificationV4[];
  partnerLeads: PartnerLeadV4[];
  studioSnapshots: StudioConfigSnapshot[];
  recentlyViewed: RecentlyViewedEntry[];
  reviews: Release04Review[];
  activeDemoAccountId: string;
  demoCustomerEmail: string;
  studioMediaDataUrls: Record<string, string>; // venueId -> validated small data URL (<=250KB)
}

export interface MultiDimensionalReconciliationReport {
  checkedAt: string;
  byOrder: Array<{ key: string; orderNumber: string; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number; depositHeldVnd: number }>;
  byCustomer: Array<{ key: string; customerName: string; ordersCount: number; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number }>;
  byVenue: Array<{ key: string; venueName: string; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number; depositHeldVnd: number }>;
  byUnit: Array<{ key: string; businessUnitId: string; earnedVnd: number; deferredVnd: number; cashVnd: number; refundedVnd: number }>;
}
