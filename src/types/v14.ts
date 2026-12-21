import type { SupportedCurrency } from '../config/app';

export type ServiceOwnershipModel = 'OWNED' | 'MANAGED' | 'PARTNER' | 'HYBRID';

export type HospitalityServiceCode =
  | 'ACCOMMODATION'
  | 'MOTORBIKE_RENTAL'
  | 'BICYCLE_RENTAL'
  | 'ELECTRIC_VEHICLE_RENTAL'
  | 'SELF_DRIVE_CAR'
  | 'CHAUFFEUR_CAR'
  | 'AIRPORT_TRANSFER'
  | 'LOCAL_TRANSPORT'
  | 'LOCAL_TOUR'
  | 'RESTAURANT'
  | 'COFFEE_SHOP'
  | 'MINIBAR'
  | 'LAUNDRY'
  | 'SPA_WELLNESS'
  | 'ATTRACTION_TICKET'
  | 'WORKSHOP'
  | 'SPORTS'
  | 'TRAVEL_EQUIPMENT';

export interface BusinessCapability {
  code: HospitalityServiceCode;
  nameVi: string;
  nameEn: string;
  defaultOwnership: ServiceOwnershipModel;
  description: string;
}

export interface ServiceAvailabilityRule {
  openTime: string;
  closeTime: string;
  daysOfWeek: number[];
  minLeadMinutes: number;
  allowAfterCheckout: boolean;
}

export interface ServiceProviderRelationship {
  id: string;
  propertyId: string;
  serviceCode: HospitalityServiceCode;
  partnerId: string;
  partnerName: string;
  ownershipModel: ServiceOwnershipModel;
  negotiatedCostRatePercent: number;
  commissionPercent: number;
  fixedServiceFeeVnd: number;
  deliveryEtaMinutes: number;
  distanceKm: number;
  rating: number;
  preferred: boolean;
  active: boolean;
}

export interface ServiceOperatingUnit {
  id: string;
  companyId: string;
  propertyId: string;
  serviceCode: HospitalityServiceCode;
  name: string;
  ownershipModel: ServiceOwnershipModel;
  revenueCenterCode: string;
  active: boolean;
}

export interface PropertyServiceConfiguration {
  id: string;
  companyId: string;
  propertyId: string;
  serviceCode: HospitalityServiceCode;
  enabled: boolean;
  ownershipModel: ServiceOwnershipModel;
  defaultPartnerId?: string;
  markupPercent: number;
  guestDiscountPercent: number;
  availabilityRule: ServiceAvailabilityRule;
  updatedAt: string;
}

export type FleetOwnershipType =
  | 'OWNED_FLEET'
  | 'MANAGED_FLEET'
  | 'PARTNER_FLEET'
  | 'HYBRID_FLEET';

export type ExtendedVehicleCategory =
  | 'BICYCLE'
  | 'E_BICYCLE'
  | 'SCOOTER'
  | 'MANUAL_MOTORBIKE'
  | 'ELECTRIC_MOTORBIKE'
  | 'PREMIUM_MOTORBIKE'
  | 'SELF_DRIVE_CAR'
  | 'CHAUFFEUR_CAR'
  | 'SUV'
  | 'MPV'
  | 'MINIVAN'
  | 'SHUTTLE_BUS'
  | 'OTHER';

export type ExtendedVehicleStatus =
  | 'AVAILABLE'
  | 'HELD'
  | 'RESERVED'
  | 'PREPARING'
  | 'RENTED'
  | 'RETURN_OVERDUE'
  | 'RETURN_INSPECTION'
  | 'MAINTENANCE'
  | 'DAMAGED'
  | 'OUT_OF_SERVICE'
  | 'INACTIVE';

export interface FleetVehicleRecord {
  id: string;
  companyId: string;
  propertyId: string;
  operatingPartnerId?: string;
  ownerId?: string;
  registrationPlate: string;
  brand: string;
  model: string;
  manufacturingYear: number;
  color: string;
  vehicleCategory: ExtendedVehicleCategory;
  transmission: 'AUTOMATIC' | 'MANUAL' | 'SEMI_AUTO' | 'NONE';
  fuelType: 'PETROL' | 'ELECTRIC' | 'HYBRID' | 'HUMAN';
  batteryLevel?: number;
  fuelLevel?: number;
  odometerKm: number;
  passengerCapacity: number;
  images: string[];
  hourlyRateVnd: number;
  halfDayRateVnd: number;
  dailyRateVnd: number;
  per24hRateVnd: number;
  overnightRateVnd: number;
  weeklyRateVnd: number;
  monthlyRateVnd: number;
  depositAmountVnd: number;
  deliveryFeeVnd: number;
  pickupFeeVnd: number;
  lateHourlyFeeVnd: number;
  extraKmRateVnd: number;
  includedKmPerDay: number;
  insuranceInfo: string;
  insuranceExpiry: string;
  registrationExpiry: string;
  nextMaintenanceKm: number;
  nextMaintenanceDate: string;
  ownershipType: FleetOwnershipType;
  revenueSharingAgreementId?: string;
  currentLocation: string;
  operationalStatus: ExtendedVehicleStatus;
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type RentalBillingMode =
  | 'HOURLY'
  | 'HALF_DAY'
  | 'CALENDAR_DAY'
  | 'PER_24H'
  | 'OVERNIGHT'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'CUSTOM';

export type RentalAddonCode =
  | 'DELIVERY_FEE'
  | 'PICKUP_FEE'
  | 'LATE_RETURN_FEE'
  | 'EXTRA_MILEAGE'
  | 'FUEL_SHORTAGE'
  | 'BATTERY_CHARGING'
  | 'EXTRA_HELMET'
  | 'CHILD_SEAT'
  | 'CLEANING_FEE'
  | 'DAMAGE_COMPENSATION'
  | 'ADDITIONAL_DRIVER';

export interface RentalAddonCharge {
  code: RentalAddonCode;
  label: string;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
  disputed?: boolean;
  evidenceNote?: string;
}

export interface RentalPricingRule {
  id: string;
  companyId: string;
  propertyId?: string;
  weekendMultiplier: number;
  holidayMultiplier: number;
  seasonalMultiplier: number;
  longTermDiscountPercent: number;
  longTermThresholdDays: number;
  inHouseGuestDiscountPercent: number;
  walkInSurchargePercent: number;
  active: boolean;
}

export interface RentalPricingSnapshot {
  billingMode: RentalBillingMode;
  billingModeExplanation: string;
  durationUnits: number;
  unitLabel: string;
  unitRateVnd: number;
  baseSubtotalVnd: number;
  multiplierApplied: number;
  multiplierReason?: string;
  longTermDiscountVnd: number;
  guestDiscountVnd: number;
  addonsTotalVnd: number;
  addons: RentalAddonCharge[];
  rentalRevenueSubtotalVnd: number;
  refundableDepositVnd: number;
  totalPayableVnd: number;
  currency: SupportedCurrency;
  capturedAt: string;
}

export type RentalLifecycleStatus =
  | 'DRAFT'
  | 'HELD'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'READY_FOR_HANDOVER'
  | 'HANDED_OVER'
  | 'IN_USE'
  | 'RETURN_OVERDUE'
  | 'RETURNED'
  | 'INSPECTED'
  | 'SETTLED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'DISPUTED'
  | 'NO_SHOW';

export interface HandoverChecklist {
  agreementRef: string;
  authorizedRenterName: string;
  driverEligibilityStatus: 'VERIFIED' | 'PENDING' | 'EXEMPT_BICYCLE';
  vehicleCondition: string;
  existingDamage: string;
  photoFront: string;
  photoRear: string;
  photoLeft: string;
  photoRight: string;
  odometerKm: number;
  fuelLevel?: number;
  batteryLevel?: number;
  helmetQuantity: number;
  keysCount: number;
  accessories: string[];
  handoverEmployeeId: string;
  handoverEmployeeName: string;
  handoverAt: string;
  customerAcknowledged: boolean;
}

export interface ReturnChecklist {
  actualReturnAt: string;
  odometerKm: number;
  fuelLevel?: number;
  batteryLevel?: number;
  newDamage: string;
  missingAccessories: string[];
  lateHours: number;
  cleaningRequired: boolean;
  additionalCharges: RentalAddonCharge[];
  refundableDepositVnd: number;
  depositDeductedVnd: number;
  depositRefundDueVnd: number;
  returnEmployeeId: string;
  returnEmployeeName: string;
  customerAcknowledged: boolean;
  staffReviewed: boolean;
  evidenceNote?: string;
}

export interface DamageDisputeRecord {
  id: string;
  rentalId: string;
  vehicleId: string;
  description: string;
  claimedAmountVnd: number;
  approvedAmountVnd?: number;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_APPROVED' | 'RESOLVED_WAIVED';
  evidenceSummary: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface RentalFulfillmentLeg {
  id: string;
  sourceType: 'INTERNAL' | 'EXTERNAL_PARTNER';
  vehicleId?: string;
  partnerId?: string;
  partnerName?: string;
  quantity: number;
  supplierUnitCostVnd: number;
  retailUnitPriceVnd: number;
  commissionVnd: number;
  status: 'PROPOSED' | 'WAITING_SUPPLIER' | 'ACCEPTED' | 'REJECTED' | 'TIMEOUT' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  responseDeadlineAt?: string;
}

export interface MobilityRentalRecord {
  id: string;
  rentalNumber: string;
  companyId: string;
  propertyId: string;
  vehicleId: string;
  additionalVehicleIds?: string[];
  customerType: 'IN_HOUSE_GUEST' | 'WALK_IN_CUSTOMER';
  guestId?: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  reservationId?: string;
  stayId?: string;
  roomId?: string;
  roomNumber?: string;
  checkInTime?: string;
  expectedCheckoutTime?: string;
  extendsBeyondCheckout: boolean;
  separateSettlementConfirmed: boolean;
  ownershipType: FleetOwnershipType;
  supplierPartnerId?: string;
  pickupAt: string;
  returnAt: string;
  pickupLocation: string;
  returnLocation: string;
  holdExpiresAt?: string;
  status: RentalLifecycleStatus;
  pricingSnapshot: RentalPricingSnapshot;
  paymentOption: FolioPaymentOption;
  depositCollectedVnd: number;
  depositRefundedVnd: number;
  depositStatus: 'UNPAID' | 'COLLECTED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'FORFEITED';
  fulfillmentLegs: RentalFulfillmentLeg[];
  handoverChecklist?: HandoverChecklist;
  returnChecklist?: ReturnChecklist;
  disputeId?: string;
  partnerCommissionVnd: number;
  commissionKey?: string;
  ownerRevenueShareVnd: number;
  linkedFolioChargeId?: string;
  extensionRequestedUntil?: string;
  extensionApproved?: boolean;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type FolioPaymentOption =
  | 'PAY_NOW'
  | 'CHARGE_TO_ROOM'
  | 'PAY_AT_CHECKOUT'
  | 'PAY_TO_PARTNER'
  | 'SPLIT_PAYMENT';

export interface GuestFolioCharge {
  id: string;
  idempotencyKey: string;
  companyId: string;
  propertyId: string;
  guestId?: string;
  guestName: string;
  reservationId: string;
  serviceOrderId?: string;
  serviceCode: HospitalityServiceCode;
  description: string;
  fulfillmentProvider: string;
  chargeSource: 'FRONT_DESK' | 'GUEST_PORTAL' | 'MARKETPLACE' | 'MOBILITY' | 'POS';
  employeeId: string;
  employeeName: string;
  currency: SupportedCurrency;
  amountVnd: number;
  paidAmountVnd: number;
  isDeposit: boolean;
  isReversed: boolean;
  reversalReason?: string;
  paymentOption: FolioPaymentOption;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED' | 'REVERSED';
  createdAt: string;
}

export interface FolioPaymentEntry {
  id: string;
  folioChargeId?: string;
  reservationId: string;
  propertyId: string;
  amountVnd: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'PARTNER_COLLECT';
  kind: 'PAYMENT' | 'DEPOSIT_COLLECTION' | 'DEPOSIT_REFUND' | 'REFUND' | 'REVERSAL';
  note: string;
  employeeName: string;
  createdAt: string;
}

export type OwnerRevenueModel =
  | 'FIXED_MANAGEMENT_FEE'
  | 'FIXED_LEASE'
  | 'REVENUE_PERCENT'
  | 'NOI_PERCENT'
  | 'PER_BOOKING_COMMISSION'
  | 'HYBRID';

export interface FleetOwner {
  id: string;
  companyId: string;
  name: string;
  ownerType: 'INDIVIDUAL' | 'COMPANY';
  email: string;
  phone: string;
  bankAccountLabel: string;
  active: boolean;
  createdAt: string;
}

export interface VehicleManagementAgreement {
  id: string;
  companyId: string;
  propertyId: string;
  ownerId: string;
  vehicleIds: string[];
  revenueModel: OwnerRevenueModel;
  fixedMonthlyFeeVnd: number;
  fixedMonthlyLeaseVnd: number;
  ownerSharePercent: number;
  hotelSharePercent: number;
  perBookingCommissionVnd: number;
  startDate: string;
  endDate: string;
  status: 'ACTIVE' | 'EXPIRED' | 'DRAFT';
}

export interface RevenueSharingRule {
  id: string;
  agreementId: string;
  label: string;
  revenueModel: OwnerRevenueModel;
  ownerSharePercent: number;
  deductMaintenance: boolean;
  deductFuel: boolean;
  deductCleaning: boolean;
}

export interface VehicleExpense {
  id: string;
  companyId: string;
  propertyId: string;
  vehicleId: string;
  category: 'MAINTENANCE' | 'FUEL' | 'CLEANING' | 'INSURANCE' | 'REGISTRATION' | 'REPAIR' | 'OTHER';
  amountVnd: number;
  description: string;
  incurredAt: string;
  recordedBy: string;
}

export interface VehicleMaintenanceRecord {
  id: string;
  companyId: string;
  propertyId: string;
  vehicleId: string;
  maintenanceType: 'SCHEDULED' | 'OIL_CHANGE' | 'TIRE' | 'BATTERY' | 'REPAIR' | 'INSPECTION' | 'INCIDENT';
  description: string;
  startDate: string;
  endDate: string;
  odometerAtServiceKm: number;
  costVnd: number;
  downtimeHours: number;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  hasRentalConflict: boolean;
  conflictRentalIds: string[];
  resolutionNote?: string;
  createdAt: string;
}

export interface OwnerSettlement {
  id: string;
  settlementNumber: string;
  companyId: string;
  propertyId: string;
  ownerId: string;
  vehicleIds: string[];
  periodLabel: string;
  grossRentalRevenueVnd: number;
  discountsVnd: number;
  refundsVnd: number;
  maintenanceExpenseVnd: number;
  fuelExpenseVnd: number;
  cleaningExpenseVnd: number;
  partnerCommissionVnd: number;
  hotelRevenueVnd: number;
  ownerPayableVnd: number;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  createdAt: string;
  paidAt?: string;
}

export interface PartnerSettlementRecord {
  id: string;
  settlementNumber: string;
  companyId: string;
  propertyId: string;
  partnerId: string;
  partnerName: string;
  rentalId: string;
  rentalNumber: string;
  grossAmountVnd: number;
  supplierPayableVnd: number;
  hotelCommissionVnd: number;
  status: 'PENDING' | 'APPROVED' | 'PAID';
  idempotencyKey: string;
  createdAt: string;
  paidAt?: string;
}

export interface HospitalityV14Database {
  migrationVersion: number;
  capabilities: BusinessCapability[];
  propertyServices: PropertyServiceConfiguration[];
  operatingUnits: ServiceOperatingUnit[];
  providerRelationships: ServiceProviderRelationship[];
  fleetVehicles: FleetVehicleRecord[];
  pricingRules: RentalPricingRule[];
  rentals: MobilityRentalRecord[];
  disputes: DamageDisputeRecord[];
  folioCharges: GuestFolioCharge[];
  folioPayments: FolioPaymentEntry[];
  fleetOwners: FleetOwner[];
  managementAgreements: VehicleManagementAgreement[];
  revenueSharingRules: RevenueSharingRule[];
  expenses: VehicleExpense[];
  maintenanceRecords: VehicleMaintenanceRecord[];
  ownerSettlements: OwnerSettlement[];
  partnerSettlements: PartnerSettlementRecord[];
}
