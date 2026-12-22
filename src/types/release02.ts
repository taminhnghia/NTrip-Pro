// ============================================================================
// NTRIP PRO — MEGA IMPLEMENTATION RELEASE 02
// Extended Domain Types: Universal Business, Scheduling V2, State Machine,
// Storefront 360, Universal Cart, Walk-In Queue & Backend Adapter Readiness
// ============================================================================

export type IndustryTemplateCode32 =
  | 'HOTELS'
  | 'RESORTS'
  | 'HOMESTAYS'
  | 'SERVICED_ACCOMMODATION'
  | 'COFFEE_SHOPS'
  | 'RESTAURANTS'
  | 'BAKERIES'
  | 'BARS_LOUNGES'
  | 'SPA_WELLNESS'
  | 'BEAUTY_CENTERS'
  | 'HAIR_SALONS'
  | 'NAIL_SALONS'
  | 'VEHICLE_RENTAL'
  | 'EQUIPMENT_RENTAL'
  | 'CAMPING_GLAMPING'
  | 'TRAVEL_AGENCIES'
  | 'TOUR_OPERATORS'
  | 'ATTRACTION_TICKETING'
  | 'WORKSHOPS'
  | 'PHOTOGRAPHY_STUDIOS'
  | 'COWORKING'
  | 'MEETING_ROOMS'
  | 'SPORTS_CENTERS'
  | 'FITNESS_YOGA'
  | 'ENTERTAINMENT_CENTERS'
  | 'KARAOKE'
  | 'AGRICULTURAL_EXPERIENCES'
  | 'PET_CARE'
  | 'EVENT_VENUES'
  | 'LOCAL_RETAIL'
  | 'LOCAL_PERSONAL_SERVICES'
  | 'MULTI_SERVICE_LIFESTYLE';

export interface BusinessTemplate32Def {
  code: IndustryTemplateCode32;
  nameVi: string;
  nameEn: string;
  catalogTypes: string[];
  bookingModels: string[];
  defaultUnits: string[];
  defaultResources: string[];
  storefrontSections: Array<'MENU' | 'SERVICES' | 'ROOMS' | 'RENTALS' | 'PACKAGES' | 'EVENTS' | 'STAFF' | 'REVIEWS' | 'GALLERY'>;
  enabledModules: string[];
  supportsParallel: boolean;
}

// ==================================================
// STRICT SERVICE & BOOKING STATE MACHINE (PHASE 03)
// ==================================================

export type LifecycleStatus =
  | 'DRAFT'
  | 'HELD'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'WAITING'
  | 'PREPARING'
  | 'READY'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'SETTLEMENT_PENDING'
  | 'CLOSED';

export interface StateTransitionAuditEntry {
  id: string;
  entityType: 'BOOKING' | 'SERVICE_ITEM';
  entityId: string;
  previousStatus: string;
  nextStatus: string;
  actorName: string;
  actorRole: string;
  reason: string;
  timestamp: string;
}

// ==================================================
// SCHEDULING V2: SHIFTS, LEAVE, MAINTENANCE (PHASE 02)
// ==================================================

export interface ShiftWindow {
  dayOfWeek: number; // 0=Sun .. 6=Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm (may wrap overnight)
  breakStart?: string;
  breakEnd?: string;
}

export interface MaintenanceOrLeaveBlock {
  id: string;
  resourceId: string;
  kind: 'LEAVE' | 'MAINTENANCE' | 'HOLIDAY' | 'PRIVATE_BLOCK';
  startAt: string; // UTC ISO
  endAt: string; // UTC ISO
  reason: string;
}

// ==================================================
// CONFIGURABLE DEPOSIT POLICY (PHASE 01)
// ==================================================

export interface DepositPolicyConfig {
  mode: 'PERCENT' | 'FIXED' | 'NONE';
  percent?: number;
  fixedVnd?: number;
  refundable: boolean;
  freeCancelHoursBefore: number;
  refundPercentWithinWindow: number;
}

// ==================================================
// TRANSACTION JOURNAL (PHASE 01)
// ==================================================

export interface TransactionJournalEntry {
  id: string;
  idempotencyKey?: string;
  operation: string;
  entityType: string;
  entityId: string;
  revisionBefore: number;
  revisionAfter: number;
  actorName: string;
  status: 'COMMITTED' | 'REJECTED' | 'ROLLED_BACK';
  summary: string;
  timestamp: string;
}

// ==================================================
// WALK-IN & OMNICHANNEL QUEUE (PHASE 09)
// ==================================================

export type BookingChannelSource =
  | 'MARKETPLACE'
  | 'STOREFRONT'
  | 'FRONT_DESK'
  | 'RECEPTION'
  | 'POS'
  | 'TELEPHONE'
  | 'WALK_IN'
  | 'GUEST_PORTAL'
  | 'ROOM_QR'
  | 'PARTNER_REFERRAL'
  | 'TRAVEL_AGENCY'
  | 'EXTERNAL_PLACEHOLDER';

export interface WalkInQueueEntry {
  id: string;
  venueId: string;
  customerName: string;
  customerPhone: string;
  requestedServiceIds: string[];
  channel: BookingChannelSource;
  partySize: number;
  estimatedWaitMinutes: number;
  status: 'WAITING' | 'CALLED' | 'CHECKED_IN' | 'SEATED_IN_SERVICE' | 'NO_SHOW' | 'CANCELLED';
  notes?: string;
  joinedAt: string;
  updatedAt: string;
}

export interface LocalNotificationRecord {
  id: string;
  venueId: string;
  recipient: string;
  channel: 'SIMULATED_SMS' | 'SIMULATED_EMAIL' | 'SIMULATED_ZALO';
  title: string;
  body: string;
  status: 'DEMO_QUEUED' | 'DEMO_SENT';
  createdAt: string;
}

// ==================================================
// UNIVERSAL CUSTOMER CART (PHASE 07)
// ==================================================

export type UniversalCartItemKind =
  | 'PHYSICAL_PRODUCT'
  | 'FOOD_BEVERAGE'
  | 'SCHEDULED_SERVICE'
  | 'ACCOMMODATION'
  | 'VEHICLE_RENTAL'
  | 'EQUIPMENT_RENTAL'
  | 'TICKET'
  | 'TOUR'
  | 'WORKSHOP'
  | 'SERVICE_PACKAGE'
  | 'MEMBERSHIP_CREDIT'
  | 'GIFT_VOUCHER';

export interface UniversalCartItem {
  id: string;
  venueId: string;
  venueName: string;
  businessUnitId: string;
  kind: UniversalCartItemKind;
  refId: string;
  title: string;
  participantName?: string;
  quantity: number;
  unitPriceVnd: number;
  scheduledStartAt?: string;
  notes?: string;
  refundableDepositVnd?: number;
}

export interface CheckoutChildOrder {
  id: string;
  venueId: string;
  venueName: string;
  orderNumber: string;
  items: UniversalCartItem[];
  subtotalVnd: number;
  depositRequiredVnd: number;
  status: 'CONFIRMED_DEMO' | 'PARTIALLY_CONFIRMED_DEMO' | 'REJECTED_DEMO' | 'CANCELLED_DEMO';
  note: string;
  createdAt: string;
}

export interface UniversalCheckoutOrder {
  id: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  childOrders: CheckoutChildOrder[];
  grandTotalVnd: number;
  totalDepositVnd: number;
  atomicAcrossVenues: false; // Honest guarantee: multi-venue checkout creates independent child orders
  createdAt: string;
}
