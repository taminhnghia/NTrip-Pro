import type { DemoDatabase, Property, Reservation, RoomType } from '../types/domain';
import { addDaysIso, todayIso } from '../utils/date';
import { checkPhysicalRoomAvailability } from './inventoryService';
import { calculatePriceQuote } from './pricingService';

/**
 * Provisional NTrip Marketplace Integration Adapter Interface.
 * All operations in DEMO mode execute against the local DemoDatabase
 * and strictly pass through inventoryService validation.
 */
export interface NTripIntegrationAdapter {
  getProperties(db: DemoDatabase): Property[];
  getRoomTypes(db: DemoDatabase, propertyId: string): RoomType[];
  getSyncStatus(): { connected: boolean; mode: 'DEMO' | 'PRODUCTION'; lastSyncAt: string };
}

export interface SimulatedNTripBookingResult {
  status: 'SUCCESS' | 'DUPLICATE' | 'REJECTED';
  message: string;
  reservation?: Reservation;
  externalRef: string;
}

export function simulateInboundNTripBooking(params: {
  db: DemoDatabase;
  propertyId: string;
  roomTypeId?: string;
  arrivalDate?: string;
  departureDate?: string;
  externalRef?: string;
  guestName?: string;
}): SimulatedNTripBookingResult {
  const { db, propertyId } = params;
  const arrivalDate = params.arrivalDate ?? addDaysIso(todayIso(), 2);
  const departureDate = params.departureDate ?? addDaysIso(arrivalDate, 2);
  const externalRef = params.externalRef ?? `NTRIP-DEMO-${Date.now().toString().slice(-6)}`;

  // 1. Idempotency / duplicate external reference check
  const dup = db.reservations.find((r) => r.externalRef === externalRef);
  if (dup) {
    return {
      status: 'DUPLICATE',
      externalRef,
      message: `Mã booking ngoài ${externalRef} đã tồn tại (${dup.reservationNumber}). Đã chặn trùng lặp.`,
    };
  }

  const property = db.properties.find((p) => p.id === propertyId);
  if (!property) {
    return { status: 'REJECTED', externalRef, message: 'Không tìm thấy cơ sở lưu trú.' };
  }

  // 2. Find an available physical room strictly through inventoryService
  const candidates = db.physicalRooms.filter(
    (r) => r.propertyId === propertyId && (!params.roomTypeId || r.roomTypeId === params.roomTypeId)
  );

  const availableRoom = candidates.find(
    (room) =>
      checkPhysicalRoomAvailability({
        room,
        arrivalDate,
        departureDate,
        reservations: db.reservations,
        blocks: db.inventoryBlocks,
        holds: db.holds,
      }).available
  );

  if (!availableRoom) {
    return {
      status: 'REJECTED',
      externalRef,
      message: `Từ chối đặt phòng NTrip: Không còn phòng trống từ ${arrivalDate} đến ${departureDate}.`,
    };
  }

  const roomType = db.roomTypes.find((rt) => rt.id === availableRoom.roomTypeId)!;
  const quote = calculatePriceQuote({
    roomType,
    arrivalDate,
    departureDate,
    adults: Math.min(2, roomType.maxAdults),
    children: 0,
  });

  const seq = db.reservations.length + 1;
  const resId = `res-ntrip-${Date.now()}`;
  const resNo = `NTP-MP-${String(seq).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();

  const reservation: Reservation = {
    id: resId,
    reservationNumber: resNo,
    externalRef,
    organizationId: property.organizationId,
    companyId: property.companyId,
    propertyId: property.id,
    roomTypeId: roomType.id,
    physicalRoomId: availableRoom.id,
    source: 'NTRIP',
    guestId: 'gst-001',
    guestName: params.guestName ?? 'Lê Minh Anh (NTrip Demo)',
    guestEmail: 'ntrip-guest@demo.local',
    guestPhone: '+84 000 888 999',
    guestNationality: 'VN',
    arrivalDate,
    departureDate,
    expectedArrivalTime: '14:00',
    adults: Math.min(2, roomType.maxAdults),
    children: 0,
    nights: quote.nights,
    nightlyRateVnd: quote.averageNightlyRateVnd,
    roomSubtotalVnd: quote.roomSubtotalVnd,
    extraGuestFeeVnd: quote.extraGuestFeeVnd,
    discountVnd: quote.discountVnd,
    taxVnd: quote.taxVnd,
    serviceFeeVnd: quote.serviceFeeVnd,
    servicesTotalVnd: 0,
    totalAmountVnd: quote.totalAmountVnd,
    requiredDepositVnd: quote.requiredDepositVnd,
    receivedAmountVnd: quote.requiredDepositVnd,
    refundableSecurityDepositVnd: 0,
    outstandingBalanceVnd: quote.totalAmountVnd - quote.requiredDepositVnd,
    paymentStatus: 'PARTIALLY_PAID',
    status: 'CONFIRMED',
    guestRequests: 'Đặt phòng mô phỏng từ NTrip Marketplace',
    internalNotes: `External Ref: ${externalRef}`,
    serviceLines: [],
    payments: [
      {
        id: `pay-ntrip-${Date.now()}`,
        amountVnd: quote.requiredDepositVnd,
        originalAmount: quote.requiredDepositVnd,
        originalCurrency: 'VND',
        exchangeRate: 1,
        method: 'OTA_COLLECT',
        type: 'DEPOSIT',
        recordedAt: nowIso,
        recordedBy: 'NTrip Marketplace Demo',
        note: 'Đặt cọc 30% qua NTrip (mô phỏng)',
      },
    ],
    timeline: [
      {
        id: `evt-ntrip-${Date.now()}`,
        timestamp: nowIso,
        actorName: 'NTrip Integration Adapter',
        type: 'CREATED',
        description: `Nhận đặt phòng thử nghiệm ${externalRef} (đã kiểm tra tồn kho phòng ${availableRoom.roomNumber})`,
      },
    ],
    createdBy: 'NTrip Adapter',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    status: 'SUCCESS',
    externalRef,
    reservation,
    message: `Đã nhận đặt phòng ${resNo} cho phòng ${availableRoom.roomNumber} (${arrivalDate} → ${departureDate}).`,
  };
}
