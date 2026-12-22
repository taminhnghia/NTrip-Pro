// ============================================================================
// NTRIP PRO — MEGA UPGRADE 04: MULTI-SERVICE BOOKING 360 & SMART ORCHESTRATION
// ============================================================================

export type IndustryTemplateCode =
  | 'SPA_WELLNESS'
  | 'BEAUTY_CENTER'
  | 'HAIR_SALON'
  | 'NAIL_SALON'
  | 'COFFEE_SHOP'
  | 'RESTAURANT'
  | 'HOTEL'
  | 'RESORT'
  | 'HOMESTAY'
  | 'CAMPING'
  | 'COWORKING'
  | 'PHOTOGRAPHY_STUDIO'
  | 'SPORTS_CENTER'
  | 'ENTERTAINMENT_CENTER'
  | 'PET_CARE'
  | 'AGRICULTURAL_EXPERIENCE'
  | 'WORKSHOP'
  | 'EVENT_VENUE'
  | 'VEHICLE_EQUIPMENT_RENTAL';

export interface IndustryTemplateDef {
  code: IndustryTemplateCode;
  nameVi: string;
  nameEn: string;
  defaultUnitNames: string[];
  sampleServices: string[];
  supportsParallel: boolean;
}

export type ExecutionMode =
  | 'SEQUENTIAL'
  | 'PARALLEL'
  | 'HYBRID'
  | 'FLEXIBLE'
  | 'CUSTOM_SEQUENCE';

export type OptimizationMode =
  | 'EARLIEST_AVAILABLE'
  | 'SHORTEST_TOTAL_DURATION'
  | 'MINIMUM_WAITING'
  | 'SAME_EMPLOYEE_WHEN_POSSIBLE'
  | 'CUSTOMER_PREFERRED_SEQUENCE'
  | 'GROUP_FINISH_TOGETHER'
  | 'MINIMUM_RESOURCE_TRANSFERS'
  | 'LOWEST_ELIGIBLE_PRICE';

export type CompatibilityRuleKind =
  | 'CAN_RUN_PARALLEL'
  | 'CANNOT_RUN_PARALLEL'
  | 'MUST_BEFORE'
  | 'MUST_AFTER'
  | 'SAME_EMPLOYEE'
  | 'DIFFERENT_EMPLOYEE'
  | 'SAME_ROOM'
  | 'DEDICATED_ROOM'
  | 'MIN_WAIT_INTERVAL'
  | 'PREP_RECOVERY_INTERVAL';

export type PhysicalResourceKind =
  | 'STAFF'
  | 'ROOM'
  | 'BED'
  | 'EQUIPMENT'
  | 'SEAT'
  | 'VEHICLE'
  | 'SPACE';

export interface MultiServiceVenue {
  id: string;
  organizationId: string;
  companyId: string;
  branchId: string;
  name: string;
  city: string;
  address: string;
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  timeZone?: string; // IANA timezone e.g. Asia/Ho_Chi_Minh
  taxPercent?: number;
  published?: boolean;
  description?: string;
  activeTemplates: IndustryTemplateCode[];
  businessUnitIds: string[];
  active: boolean;
}

export interface BusinessUnit {
  id: string;
  venueId: string;
  code: string;
  name: string;
  templateCode: IndustryTemplateCode;
  openTime: string;
  closeTime: string;
  capacity: number;
  defaultPrepMinutes: number;
  defaultCleanMinutes: number;
  commissionPercent: number;
  active: boolean;
}

export interface ServiceVariant {
  id: string;
  name: string;
  durationMinutes: number;
  priceVnd: number;
}

export interface ServiceAddon {
  id: string;
  name: string;
  extraMinutes: number;
  priceVnd: number;
}

export interface ConsumableRecipeLine {
  skuId: string;
  skuName: string;
  quantity: number;
  unit: string;
  unitCostVnd: number;
}

export interface ServiceResourceRequirement {
  staffCount: number;
  requiredQualifications: string[];
  roomType?: string;
  bedCount?: number;
  equipmentCategory?: string;
  equipmentCount?: number;
  seatCount?: number;
}

export interface UniversalService {
  id: string;
  code: string;
  venueId: string;
  businessUnitId: string;
  category: string;
  name: string;
  description: string;
  imageSeedKey: string;
  standardDurationMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  prepMinutes: number;
  cleanMinutes: number;
  basePriceVnd: number;
  variants: ServiceVariant[];
  addons: ServiceAddon[];
  resourceReq: ServiceResourceRequirement;
  maxParticipants: number;
  allowParallelDefault: boolean;
  mandatorySequenceGroup?: string;
  cancellationPolicy: string;
  bookingPolicy: string;
  commissionType: 'FIXED' | 'PERCENT';
  commissionValue: number;
  consumables: ConsumableRecipeLine[];
  openTime?: string; // Service-specific override HH:mm
  closeTime?: string;
  depositPolicy?: import('./release02').DepositPolicyConfig;
  active: boolean;
}

export interface SharedPhysicalResource {
  id: string;
  venueId: string;
  homeUnitId: string;
  sharedUnitIds: string[];
  kind: PhysicalResourceKind;
  name: string;
  resourceType: string; // e.g., FACIAL_ROOM, COUPLE_ROOM, VIP_ROOM, THERAPIST, FACIAL_MACHINE
  qualifications: string[];
  capacity: number;
  openTime: string;
  closeTime: string;
  parentRoomId?: string; // Links beds/chairs/equipment to actual room/station
  shifts?: import('./release02').ShiftWindow[];
  active: boolean;
}

export interface ServiceCompatibilityRule {
  id: string;
  venueId: string;
  kind: CompatibilityRuleKind;
  serviceIdA: string;
  serviceIdB: string;
  intervalMinutes?: number;
  reason: string;
  active: boolean;
}

export type ServiceItemStatus =
  | 'DRAFT'
  | 'HELD'
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'WAITING'
  | 'PREPARING'
  | 'READY'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'DELAYED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'SETTLEMENT_PENDING'
  | 'CLOSED';

export interface ServiceBookingItem {
  id: string;
  parentBookingId: string;
  serviceId: string;
  serviceName: string;
  businessUnitId: string;
  participantId: string;
  participantName: string;
  variantId?: string;
  addonIds: string[];
  startAt: string; // ISO
  endAt: string; // ISO
  prepStartAt: string; // ISO
  cleanEndAt: string; // ISO
  durationMinutes: number;
  waitBeforeMinutes: number;
  assignedStaffIds: string[];
  assignedRoomId?: string;
  assignedBedIds: string[];
  assignedEquipmentIds: string[];
  priceSnapshotVnd: number;
  discountAllocatedVnd: number;
  netPriceVnd: number;
  preparationStatus: 'PENDING' | 'READY' | 'DONE';
  fulfillmentStatus: ServiceItemStatus;
  cancellationPolicy: string;
  actualStartAt?: string;
  actualEndAt?: string;
  delayMinutes?: number;
  consumablesDeducted: boolean;
  paidWithPackageWalletId?: string;
}

export interface BookingParticipant {
  id: string;
  name: string;
  phone?: string;
  preferredArrivalAt?: string;
  preferredDepartureAt?: string;
  preferredStaffId?: string;
}

export interface RetailOrderAddon {
  id: string;
  productName: string;
  businessUnitId: string;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
  staffId?: string;
}

export interface VisitSession {
  id: string;
  bookingId: string;
  arrivedAt?: string;
  departedAt?: string;
  currentUnitId?: string;
  status: 'EXPECTED' | 'CHECKED_IN' | 'IN_SERVICE' | 'DELAYED' | 'COMPLETED';
  events: Array<{ id: string; at: string; message: string; kind: 'INFO' | 'DELAY' | 'HANDOFF' | 'CANCEL' | 'ADD_ON' }>;
}

export type BillingSplitMode = 'UNIFIED' | 'BY_PARTICIPANT' | 'BY_DEPARTMENT' | 'ROOM_CHARGE';

export interface MultiServiceBooking {
  id: string;
  bookingNumber: string;
  idempotencyKey?: string;
  venueId: string;
  channel?: import('./release02').BookingChannelSource;
  ownerName: string;
  ownerPhone: string;
  hotelReservationId?: string;
  executionMode: ExecutionMode;
  optimizationMode: OptimizationMode;
  participants: BookingParticipant[];
  items: ServiceBookingItem[];
  retailAddons: RetailOrderAddon[];
  subtotalVnd: number;
  packageDiscountVnd: number;
  voucherDiscountVnd: number;
  netTotalVnd: number;
  depositRequiredVnd: number;
  depositCollectedVnd: number;
  paidAmountVnd: number;
  refundedAmountVnd?: number;
  billingSplitMode: BillingSplitMode;
  status: 'DRAFT' | 'HOLD' | 'HELD' | 'CONFIRMED' | 'ARRIVED' | 'IN_VISIT' | 'IN_PROGRESS' | 'SETTLEMENT_PENDING' | 'COMPLETED' | 'CLOSED' | 'PARTIALLY_CANCELLED' | 'CANCELLED' | 'NO_SHOW';
  holdExpiresAt?: string;
  revision?: number;
  visitSession?: VisitSession;
  createdAt: string;
  updatedAt: string;
}

export type PackageKind =
  | 'FIXED_BUNDLE'
  | 'CUSTOM_BUNDLE'
  | 'MIX_AND_MATCH'
  | 'TIME_BASED'
  | 'MULTI_SESSION'
  | 'FAMILY_PACKAGE'
  | 'COUPLE_PACKAGE'
  | 'MEMBERSHIP_CREDIT'
  | 'CROSS_DEPARTMENT'
  | 'GIFT_VOUCHER';

export interface ServicePackageDefinition {
  id: string;
  code: string;
  venueId: string;
  name: string;
  kind: PackageKind;
  eligibleServiceIds: string[];
  totalSessions: number;
  priceVnd: number;
  retailValueVnd: number;
  validityDays: number;
  allowSubstitutions: boolean;
  active: boolean;
}

export interface PackageCreditTransaction {
  id: string;
  idempotencyKey: string;
  walletId: string;
  kind: 'PURCHASE' | 'REDEEM' | 'REVERSE' | 'EXPIRE';
  sessionsDelta: number;
  bookingItemId?: string;
  note: string;
  createdAt: string;
}

export interface CustomerPackageWallet {
  id: string;
  packageId: string;
  packageName: string;
  customerId: string;
  customerName: string;
  totalSessions: number;
  remainingSessions: number;
  expiresAt: string;
  status: 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'CANCELLED';
  createdAt: string;
}

export interface PrepHandoffTask {
  id: string;
  bookingId: string;
  bookingItemId: string;
  businessUnitId: string;
  kind: 'PREPARATION' | 'HANDOFF' | 'CLEAN_RESET';
  title: string;
  dueAt: string;
  acknowledgedBy?: string;
  completedAt?: string;
  status: 'PENDING' | 'ACKNOWLEDGED' | 'COMPLETED';
}

export interface StaffCommissionEntry {
  id: string;
  idempotencyKey: string;
  bookingId: string;
  bookingItemId?: string;
  staffId: string;
  staffName: string;
  businessUnitId: string;
  kind: 'SERVICE_FIXED' | 'SERVICE_PERCENT' | 'PRODUCT_SALES' | 'SHARED_SERVICE' | 'PACKAGE_ALLOCATION' | 'REFERRAL' | 'REVERSAL';
  amountVnd: number;
  note: string;
  createdAt: string;
}

export interface ConsumableDeductionLog {
  id: string;
  idempotencyKey: string;
  bookingItemId: string;
  skuId: string;
  skuName: string;
  quantity: number;
  unit: string;
  costVnd: number;
  policy: 'FULFILLMENT' | 'WASTE' | 'ADJUSTMENT';
  createdAt: string;
}

export interface MultiServiceDatabase {
  migrationVersion: number;
  venues: MultiServiceVenue[];
  businessUnits: BusinessUnit[];
  services: UniversalService[];
  resources: SharedPhysicalResource[];
  compatibilityRules: ServiceCompatibilityRule[];
  packages: ServicePackageDefinition[];
  packageWallets: CustomerPackageWallet[];
  packageTxns: PackageCreditTransaction[];
  bookings: MultiServiceBooking[];
  prepTasks: PrepHandoffTask[];
  commissionLedger: StaffCommissionEntry[];
  consumableLogs: ConsumableDeductionLog[];
  // Release 02 additions (optional on legacy snapshots, populated by migration 500)
  maintenanceAndLeave?: import('./release02').MaintenanceOrLeaveBlock[];
  stateAuditLog?: import('./release02').StateTransitionAuditEntry[];
  walkInQueue?: import('./release02').WalkInQueueEntry[];
  notifications?: import('./release02').LocalNotificationRecord[];
  cartItems?: import('./release02').UniversalCartItem[];
  checkoutOrders?: import('./release02').UniversalCheckoutOrder[];
  journal?: import('./release02').TransactionJournalEntry[];
  storefrontPublishedIds?: string[];
  // Release 03 additions (non-destructive migration 600)
  release03?: import('./release03').Release03DatabaseSlice;
  // Release 04 additions (non-destructive migration 700)
  release04?: import('./release04').Release04DatabaseSlice;
  // Release 05 additions (non-destructive migration 800)
  release05?: import('./release05').Release05DatabaseSlice;
}

export * from './release02';
export * from './release03';
export * from './release04';
export * from './release05';
