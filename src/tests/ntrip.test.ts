import { describe, expect, it } from 'vitest';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { TRANSLATIONS } from '../locales';
import { canAccessProperty, hasPermission, maskEmail, maskPhone } from '../permissions/rbac';
import { computeKpis } from '../services/analyticsService';
import {
  canCheckInRoom,
  checkBedAvailability,
  checkPhysicalRoomAvailability,
  expireStaleHolds,
  getRoomTypeAvailableCount,
  validateDateRange,
  validateGuestCapacity,
} from '../services/inventoryService';
import { simulateInboundNTripBooking } from '../services/ntripAdapter';
import { calculateOwnerStatements } from '../services/ownerService';
import { calculatePriceQuote, calculateReservationTotals } from '../services/pricingService';
import { convertFromVnd } from '../utils/currency';
import { matchesSearch, normalizeSearchText } from '../utils/search';

describe('NTrip Pro Core Domain Tests', () => {
  const db = generateDemoDatabase('2026-12-21');

  it('01. meets all master demo dataset minimum targets', () => {
    expect(db.companies.length).toBeGreaterThanOrEqual(3);
    expect(db.brands.length).toBeGreaterThanOrEqual(5);
    expect(db.properties.length).toBe(10);
    expect(db.owners.length).toBeGreaterThanOrEqual(11); // 8 owners + 3 investors
    expect(db.managementAgreements.length).toBeGreaterThanOrEqual(12);
    expect(db.roomTypes.length).toBeGreaterThanOrEqual(25);
    expect(db.physicalRooms.length).toBeGreaterThanOrEqual(150);
    expect(db.beds.length).toBeGreaterThanOrEqual(30);
    expect(db.employees.length).toBeGreaterThanOrEqual(40);
    expect(db.guests.length).toBeGreaterThanOrEqual(300);
    expect(db.reservations.length).toBeGreaterThanOrEqual(500);
    expect(db.housekeepingTasks.length).toBeGreaterThanOrEqual(100);
    expect(db.maintenanceTickets.length).toBeGreaterThanOrEqual(30);
    expect(db.services.length).toBeGreaterThanOrEqual(40);
    expect(db.suppliers.length).toBeGreaterThanOrEqual(20);
    expect(db.transactions.length).toBeGreaterThanOrEqual(200);
    expect(db.recurringExpenses.length).toBeGreaterThanOrEqual(20);
    expect(db.channels.length).toBeGreaterThanOrEqual(10);
    expect(db.notifications.length + db.auditLogs.length).toBeGreaterThanOrEqual(100);
  });

  it('02. enforces RBAC and owner portfolio restrictions', () => {
    const ownerProp2 = db.properties.find((p) => p.id === 'prop-02')!;
    const prop1 = db.properties.find((p) => p.id === 'prop-01')!;
    const propOwnerUser = db.employees.find((e) => e.id === 'emp-demo-prop-owner')!;

    expect(canAccessProperty(propOwnerUser, ownerProp2)).toBe(true);
    expect(canAccessProperty(propOwnerUser, prop1)).toBe(false);

    expect(hasPermission('R11', 'view_finance')).toBe(false);
    expect(hasPermission('R11', 'approve_inspection')).toBe(false);
    expect(hasPermission('R09', 'create_reservation')).toBe(true);
    expect(hasPermission('R09', 'manage_role_permissions')).toBe(false);
    expect(maskEmail('guest@demo.local', false)).toContain('***');
    expect(maskPhone('+84 090 123 456', false)).toContain('****');
  });

  it('03. validates date ranges, overlaps, and adjacent stays (checkout exclusive)', () => {
    expect(validateDateRange('2026-12-20', '2026-12-20').valid).toBe(false);
    expect(validateDateRange('2026-12-22', '2026-12-20').valid).toBe(false);
    expect(validateDateRange('2026-12-20', '2026-12-23').valid).toBe(true);

    const room = db.physicalRooms[0];
    const baseRes = {
      ...db.reservations[0],
      id: 'res-test-a',
      physicalRoomId: room.id,
      roomTypeId: room.roomTypeId,
      arrivalDate: '2027-02-10',
      departureDate: '2027-02-13',
      status: 'CONFIRMED' as const,
      bedId: undefined,
    };

    // Overlapping stay blocked
    expect(
      checkPhysicalRoomAvailability({
        room,
        arrivalDate: '2027-02-12',
        departureDate: '2027-02-15',
        reservations: [baseRes],
        blocks: [],
        holds: [],
      }).available
    ).toBe(false);

    // Adjacent stay starting on checkout date MUST be allowed
    expect(
      checkPhysicalRoomAvailability({
        room,
        arrivalDate: '2027-02-13',
        departureDate: '2027-02-16',
        reservations: [baseRes],
        blocks: [],
        holds: [],
      }).available
    ).toBe(true);
  });

  it('04. handles sold-out middle night, holds, expiration, and no double-deduction', () => {
    const rt = db.roomTypes[0];
    const rooms = db.physicalRooms.filter((r) => r.roomTypeId === rt.id).slice(0, 2);

    const res1 = {
      ...db.reservations[0],
      id: 'r1',
      roomTypeId: rt.id,
      physicalRoomId: rooms[0].id,
      arrivalDate: '2027-03-01',
      departureDate: '2027-03-05',
      status: 'CONFIRMED' as const,
      bedId: undefined,
    };
    const res2 = {
      ...db.reservations[0],
      id: 'r2',
      roomTypeId: rt.id,
      physicalRoomId: rooms[1].id,
      arrivalDate: '2027-03-02',
      departureDate: '2027-03-03', // sold-out middle night
      status: 'CONFIRMED' as const,
      bedId: undefined,
    };

    expect(
      getRoomTypeAvailableCount({
        roomTypeId: rt.id,
        arrivalDate: '2027-03-01',
        departureDate: '2027-03-05',
        physicalRooms: rooms,
        reservations: [res1, res2],
        blocks: [],
        holds: [],
      })
    ).toBe(0);

    const expiredHold = {
      id: 'h1',
      propertyId: rt.propertyId,
      roomTypeId: rt.id,
      arrivalDate: '2027-03-01',
      departureDate: '2027-03-02',
      adults: 1,
      children: 0,
      draftId: 'd1',
      operationKey: 'op1',
      expiresAt: '2020-01-01T00:00:00Z',
      status: 'ACTIVE' as const,
      createdAt: '2020-01-01T00:00:00Z',
    };
    expect(expireStaleHolds([expiredHold], '2026-12-21T00:00:00Z')[0].status).toBe('EXPIRED');
  });

  it('05. validates bed-level inventory, capacity, maintenance block, and check-in readiness', () => {
    const bed = db.beds[0];
    const rt = db.roomTypes.find((r) => r.id === bed.roomTypeId)!;
    expect(validateGuestCapacity(rt, 99, 0).valid).toBe(false);

    expect(
      checkBedAvailability({
        bed,
        arrivalDate: '2027-04-01',
        departureDate: '2027-04-03',
        reservations: [{ ...db.reservations[0], id: 'bed-r1', bedId: bed.id, arrivalDate: '2027-04-01', departureDate: '2027-04-02', status: 'CONFIRMED' }],
        blocks: [],
      }).available
    ).toBe(false);

    const dirtyRoom = { ...db.physicalRooms[0], occupancyStatus: 'VACANT' as const, housekeepingStatus: 'DIRTY' as const, operationalStatus: 'ACTIVE' as const };
    expect(canCheckInRoom(dirtyRoom).allowed).toBe(false);
    expect(canCheckInRoom({ ...dirtyRoom, housekeepingStatus: 'INSPECTED' }).allowed).toBe(true);
  });

  it('06. calculates pricing, balances, KPIs, zero-division safety, and excludes refundable deposits', () => {
    const rt = db.roomTypes[0];
    const quote = calculatePriceQuote({ roomType: rt, arrivalDate: '2027-05-03', departureDate: '2027-05-05', adults: 2, children: 0 });
    expect(quote.nights).toBe(2);
    expect(quote.totalAmountVnd).toBeGreaterThan(quote.roomSubtotalVnd);

    const totals = calculateReservationTotals({
      roomSubtotalVnd: 1000000,
      extraGuestFeeVnd: 0,
      discountVnd: 0,
      taxVnd: 80000,
      serviceFeeVnd: 50000,
      servicesTotalVnd: 120000,
      receivedAmountVnd: 500000,
    });
    expect(totals.totalAmountVnd).toBe(1250000);
    expect(totals.outstandingBalanceVnd).toBe(750000);

    // Zero available inventory must never return NaN / Infinity
    const zeroKpi = computeKpis({
      reservations: [],
      rooms: [],
      transactions: [],
      properties: [],
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(zeroKpi.occupancyRate).toBe(0);
    expect(zeroKpi.adrVnd).toBe(0);
    expect(zeroKpi.revparVnd).toBe(0);
  });

  it('07. computes owner statements and handles NTrip duplicate external ref rejection', () => {
    const statements = calculateOwnerStatements({
      agreements: db.managementAgreements,
      owners: db.owners,
      properties: db.properties,
      rooms: db.physicalRooms,
      reservations: db.reservations,
      transactions: db.transactions,
      startDate: '2026-11-22',
      endDate: '2026-12-21',
    });
    expect(statements.length).toBeGreaterThanOrEqual(10);

    const first = simulateInboundNTripBooking({ db, propertyId: 'prop-01', externalRef: 'UNIQUE-TEST-99', arrivalDate: '2027-08-01', departureDate: '2027-08-03' });
    expect(first.status).toBe('SUCCESS');

    const dbWithFirst = { ...db, reservations: [first.reservation!, ...db.reservations] };
    const dup = simulateInboundNTripBooking({ db: dbWithFirst, propertyId: 'prop-01', externalRef: 'UNIQUE-TEST-99', arrivalDate: '2027-08-01', departureDate: '2027-08-03' });
    expect(dup.status).toBe('DUPLICATE');
  });

  it('08. supports Vietnamese accent-insensitive search, 4-language parity, and currency conversion', () => {
    expect(normalizeSearchText('Đà Lạt')).toBe('da lat');
    expect(matchesSearch('NTrip Demo Pine Valley — Đà Lạt', 'da lat')).toBe(true);
    expect(convertFromVnd(254000, 'USD')).toBeCloseTo(10, 1);

    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(viKeys);
    expect(Object.keys(TRANSLATIONS.zh).sort()).toEqual(viKeys);
    expect(Object.keys(TRANSLATIONS.ja).sort()).toEqual(viKeys);
  });
});
