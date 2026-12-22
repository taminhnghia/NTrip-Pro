import type { MultiServiceDatabase, MultiServiceVenue } from '../../types/multiService';
import type {
  AffiliateReferralLink,
  HierarchicalDepositRule,
  Release03DatabaseSlice,
  StorefrontCustomization,
} from '../../types/release03';

export const RELEASE_03_MIGRATION_VERSION = 600;

function defaultSectionsForVenue(venue: MultiServiceVenue): StorefrontCustomization['sections'] {
  const has = (t: string) => venue.activeTemplates.some((at) => at.includes(t));
  return [
    { id: 'HERO', visible: true, order: 1 },
    { id: 'MENU', visible: has('COFFEE') || has('RESTAURANT'), order: 2 },
    { id: 'SERVICES', visible: true, order: 3 },
    { id: 'ROOMS', visible: has('HOTEL') || has('RESORT') || has('HOMESTAY'), order: 4 },
    { id: 'RENTALS', visible: has('RENTAL') || has('CAMPING'), order: 5 },
    { id: 'PACKAGES', visible: true, order: 6 },
    { id: 'EVENTS', visible: has('EVENT') || has('WORKSHOP'), order: 7 },
    { id: 'STAFF', visible: true, order: 8 },
    { id: 'REVIEWS', visible: true, order: 9 },
    { id: 'GALLERY', visible: true, order: 10 },
    { id: 'WAITLIST', visible: true, order: 11 },
    { id: 'POLICIES', visible: true, order: 12 },
  ];
}

export function buildDefaultRelease03Slice(ms: MultiServiceDatabase): Release03DatabaseSlice {
  const now = '2026-12-22T03:00:00.000Z';

  const depositRules: HierarchicalDepositRule[] = [
    {
      id: 'dep-bu-bev',
      level: 'BUSINESS_UNIT',
      scopeId: 'bu-bev',
      policy: { mode: 'NONE', refundable: true, freeCancelHoursBefore: 1, refundPercentWithinWindow: 100 },
      securityDepositVnd: 0,
      active: true,
    },
    {
      id: 'dep-bu-event',
      level: 'BUSINESS_UNIT',
      scopeId: 'bu-event',
      policy: { mode: 'PERCENT', percent: 40, refundable: true, freeCancelHoursBefore: 72, refundPercentWithinWindow: 25 },
      securityDepositVnd: 2000000,
      active: true,
    },
    {
      id: 'dep-venue-hotel',
      level: 'VENUE',
      scopeId: 'msv-hotel',
      policy: { mode: 'PERCENT', percent: 30, refundable: true, freeCancelHoursBefore: 24, refundPercentWithinWindow: 50 },
      securityDepositVnd: 0,
      active: true,
    },
  ];

  const storefrontConfigs: StorefrontCustomization[] = ms.venues.map((v) => ({
    venueId: v.id,
    slug: v.id,
    brandTagline: v.description ?? 'Unified multi-service storefront on NTrip Pro DEMO.',
    primaryColor: v.id === 'msv-lotus' ? '#0F766E' : '#10233F',
    accentColor: '#0066FF',
    logoText: v.name.split(' ').slice(0, 2).join(' '),
    coverBannerText: `${v.name} — ${v.city}`,
    promoBanner: 'Use DEMO voucher NTRIP10 (10% off eligible orders ≥ 200,000 ₫)',
    contactPhone: '1900-0000 (DEMO)',
    contactEmail: `hello@${v.id}.demo.ntrip`,
    socialLinks: { facebook: '', instagram: '', zalo: '' },
    policiesSummary: `Standard hours ${v.openTime}–${v.closeTime} (${v.timeZone ?? 'Asia/Ho_Chi_Minh'}). VAT ref ${v.taxPercent ?? 8}%. Simulated DEMO policies only.`,
    customDomainPlaceholder: `${v.id}.example-partner.vn (pending DNS & commercial activation)`,
    embedWidgetCode: `<iframe src="https://ntrip-pro.vercel.app/vi/storefront-360/${v.id}" title="${v.name}" width="100%" height="720"></iframe>`,
    draft: false,
    published: v.published !== false,
    moderationStatus: 'APPROVED',
    sections: defaultSectionsForVenue(v),
    updatedAt: now,
  }));

  const affiliateLinks: AffiliateReferralLink[] = [
    {
      id: 'affl-dalat',
      code: 'DALATVIP',
      partnerName: 'Đà Lạt Travel Guide (DEMO)',
      tier: 'GOLD',
      commissionPercent: 8,
      clicks: 42,
      conversions: 0,
      active: true,
      createdAt: now,
    },
    {
      id: 'affl-coastal',
      code: 'COASTAL5',
      partnerName: 'Central Coast Concierge (DEMO)',
      tier: 'SILVER',
      commissionPercent: 5,
      clicks: 19,
      conversions: 0,
      active: true,
      createdAt: now,
    },
  ];

  return {
    migrationVersion: RELEASE_03_MIGRATION_VERSION,
    depositRules,
    v3Orders: [],
    canonicalLedger: [],
    storefrontConfigs,
    importBatches: [],
    affiliateLinks,
    affiliateAttributions: [],
    savedVenueIds: ['msv-lotus'],
    favoriteServiceIds: ['srv-facial'],
    supportRequests: [],
    subscription: {
      planCode: 'BUSINESS',
      status: 'ACTIVE_DEMO',
      billingCycle: 'MONTHLY',
      startedAt: now,
      renewalAt: '2027-01-22T03:00:00.000Z',
      enabledAddons: ['Universal Transaction V3 (DEMO)'],
    },
    featureFlags: {
      universalTransactionV3: true,
      storefrontStudio: true,
      affiliateNetwork: true,
      simulatedCommercialPlans: true,
      naviProRuleEngineV3: true,
      catalogImporterV2: true,
      realPaymentsLockedFalse: false,
      realNotificationsLockedFalse: false,
    },
    adminAuditLogs: [
      {
        id: 'adm-init-r03',
        at: now,
        actor: 'System Migration',
        role: 'MIGRATION',
        action: 'MIGRATE_600',
        target: 'release03',
        summary: 'Initialized Release 03 slice non-destructively while preserving all prior bookings and configs.',
      },
    ],
  };
}

/**
 * Non-destructive migration 500 -> 600.
 * Preserves ALL existing venues, bookings, wallets, cart items, orders, and user customizations.
 */
export function applyRelease03Migration(ms: MultiServiceDatabase): MultiServiceDatabase {
  const existing = ms.release03;
  if (existing && existing.migrationVersion === RELEASE_03_MIGRATION_VERSION) {
    return ms;
  }
  const defaults = buildDefaultRelease03Slice(ms);
  return {
    ...ms,
    release03: {
      ...defaults,
      ...(existing ?? {}),
      migrationVersion: RELEASE_03_MIGRATION_VERSION,
      depositRules: existing?.depositRules?.length ? existing.depositRules : defaults.depositRules,
      storefrontConfigs: existing?.storefrontConfigs?.length ? existing.storefrontConfigs : defaults.storefrontConfigs,
      affiliateLinks: existing?.affiliateLinks?.length ? existing.affiliateLinks : defaults.affiliateLinks,
      featureFlags: {
        ...defaults.featureFlags,
        ...(existing?.featureFlags ?? {}),
        realPaymentsLockedFalse: false,
        realNotificationsLockedFalse: false,
      },
    },
  };
}
