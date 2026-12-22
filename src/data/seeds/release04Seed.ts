import type { MultiServiceDatabase } from '../../types/multiService';
import type { Release04DatabaseSlice } from '../../types/release04';

export const RELEASE_04_MIGRATION_VERSION = 700;

export const DEMO_CUSTOMER_ACCOUNTS = [
  { id: 'cust-guest', name: 'Guest Traveler', email: 'guest@demo.ntrip.local', phone: '0900000001', group: 'STANDARD' as const },
  { id: 'cust-an', name: 'Nguyễn Minh An', email: 'an.nguyen@demo.ntrip.local', phone: '0901234567', group: 'MEMBER_GOLD' as const },
  { id: 'cust-corp', name: 'Trần Bảo Corp', email: 'corp@demo.ntrip.local', phone: '0908889999', group: 'CORPORATE' as const },
  { id: 'cust-vip', name: 'Lê Thảo VIP', email: 'vip@demo.ntrip.local', phone: '0912345678', group: 'VIP' as const },
];

export function buildDefaultRelease04Slice(): Release04DatabaseSlice {
  const now = new Date().toISOString();
  return {
    migrationVersion: RELEASE_04_MIGRATION_VERSION,
    adapterRecords: [],
    giftVouchers: [
      {
        id: 'gv-seed-1',
        code: 'NTRIP-GIFT-500K',
        orderId: 'seed',
        lineId: 'seed-l1',
        venueId: 'msv-lotus',
        recipientName: 'Nguyễn Minh An',
        faceValueVnd: 500000,
        remainingValueVnd: 500000,
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString(),
        createdAt: now,
      },
    ],
    memberships: [
      {
        id: 'mem-seed-1',
        code: 'GOLD-DALAT-2026',
        orderId: 'seed',
        lineId: 'seed-l2',
        venueId: 'msv-lotus',
        memberName: 'Nguyễn Minh An',
        tier: 'GOLD',
        benefitSummary: '7% off services & priority booking (DEMO)',
        status: 'ACTIVE',
        validUntil: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
        createdAt: now,
      },
    ],
    tableReservations: [],
    sportsReservations: [],
    eventReservations: [],
    equipmentContracts: [],
    retailOrders: [],
    refundRequests: [],
    customerNotifications: [
      {
        id: 'cn-seed-1',
        customerName: 'Nguyễn Minh An',
        title: 'Welcome to NTrip Pro DEMO',
        message: 'Simulated availability, vouchers, and local notifications are active for demonstration.',
        kind: 'SYSTEM_DEMO',
        read: false,
        createdAt: now,
      },
    ],
    partnerLeads: [],
    studioSnapshots: [],
    recentlyViewed: [],
    reviews: [
      {
        id: 'rev-seed-1',
        venueId: 'msv-lotus',
        customerName: 'Phạm Lan Anh (DEMO)',
        rating: 5,
        comment: 'Smooth back-to-back facial and herbal massage without waiting between rooms.',
        createdAt: now,
      },
      {
        id: 'rev-seed-2',
        venueId: 'msv-hotel',
        customerName: 'John Carter (DEMO)',
        rating: 5,
        comment: 'Easy check-in and convenient scooter rental arranged right from the stay.',
        createdAt: now,
      },
    ],
    activeDemoAccountId: 'cust-an',
    demoCustomerEmail: 'an.nguyen@demo.ntrip.local',
    studioMediaDataUrls: {},
  };
}

/**
 * Non-destructive Release 04 migration.
 * Preserves multiService.migrationVersion = 500 and release03.migrationVersion = 600
 * for 100% compatibility with existing regression tests.
 */
export function applyRelease04Migration(ms: MultiServiceDatabase): MultiServiceDatabase {
  const existing = ms.release04;
  if (existing && existing.migrationVersion === RELEASE_04_MIGRATION_VERSION) {
    return ms;
  }
  const defaults = buildDefaultRelease04Slice();
  if (!existing) {
    return {
      ...ms,
      release04: defaults,
    };
  }
  return {
    ...ms,
    release04: {
      ...defaults,
      ...existing,
      migrationVersion: RELEASE_04_MIGRATION_VERSION,
    },
  };
}
