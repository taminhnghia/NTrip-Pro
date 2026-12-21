import { describe, expect, it } from 'vitest';
import { getCategoryMediaUrl } from '../config/mediaRegistry';
import { resolveStorefrontTheme, STOREFRONT_THEME_PRESETS } from '../config/storefrontThemes';
import { ALL_BUSINESS_SUBTYPES, INDUSTRY_TAXONOMY } from '../data/industryTaxonomy';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { applyV131Migration, V131_MIGRATION_VERSION } from '../data/seeds/v131Seed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import { en } from '../locales/en/common';
import { ja } from '../locales/ja/common';
import { vi } from '../locales/vi/common';
import { zh } from '../locales/zh/common';
import {
  resolveBackNavigation,
  resolveIndustryRoute,
  resolveListingRoute,
  resolveProductRoute,
} from '../services/marketplaceRouteService';
import { calculateConfiguredProductPrice } from '../services/productPricingService';
import {
  buildTemporaryHoldRecord,
  checkSharedResourceAvailability,
  filterActiveAllocations,
  getEligibleStaffForServiceUnit,
} from '../services/sharedResourceService';
import type { DemoDatabase } from '../types/domain';
import type { MarketplaceListing } from '../types/marketplace';
import type { OptionGroup, ProductMaster } from '../types/v13';

function createMigratedDb(mode?: 'LIGHT' | 'STANDARD' | 'FULL'): DemoDatabase {
  const base = generateDemoDatabase();
  const mkt = generateMarketplaceSeed(base);
  const v13 = generateV13Seed(base, mkt);
  const combined: DemoDatabase = {
    ...base,
    marketplace: { ...mkt, v13 },
  };
  return applyV131Migration(combined, mode);
}

describe('NTrip Pro v1.3.1 — Industry Diversity & Storefront Integrity', () => {
  it('defines at least 15 industry groups and 120 business subtypes', () => {
    expect(INDUSTRY_TAXONOMY.length).toBeGreaterThanOrEqual(15);
    expect(ALL_BUSINESS_SUBTYPES.length).toBeGreaterThanOrEqual(120);
    const uniqueCodes = new Set(ALL_BUSINESS_SUBTYPES.map((s) => s.code));
    expect(uniqueCodes.size).toBe(ALL_BUSINESS_SUBTYPES.length);
  });

  it('provides 24 distinct visual theme presets and maps legacy v1.3 theme IDs', () => {
    expect(STOREFRONT_THEME_PRESETS.length).toBe(24);
    const layoutFamilies = new Set(STOREFRONT_THEME_PRESETS.map((t) => t.layoutFamily));
    expect(layoutFamilies.size).toBe(7);

    const mappedRoyal = resolveStorefrontTheme('T01_ROYAL');
    expect(mappedRoyal.id).toBe('T01_LUXURY_GOLD');
    const mappedOcean = resolveStorefrontTheme('T03_OCEAN');
    expect(mappedOcean.id).toBe('T08_OCEAN_BLUE');
    const fallback = resolveStorefrontTheme('UNKNOWN_THEME_ID');
    expect(fallback.id).toBe('T09_MOUNTAIN_PINE');
  });

  it('serves distinct bundled real photographs for core hospitality categories and SVG fallback for unphotographed sports', () => {
    const coffee = getCategoryMediaUrl('COFFEE', 'shop-a');
    const spa = getCategoryMediaUrl('SPA', 'spa-a');
    const sports = getCategoryMediaUrl('PICKLEBALL', 'court-a');
    const restaurant = getCategoryMediaUrl('RESTAURANT', 'rest-a');

    expect(coffee.startsWith('/src/assets/images/')).toBe(true);
    expect(spa.startsWith('/src/assets/images/')).toBe(true);
    expect(restaurant.startsWith('/src/assets/images/')).toBe(true);
    expect(sports.startsWith('data:image/svg+xml')).toBe(true);
    expect(new Set([coffee, spa, sports, restaurant]).size).toBe(4);
  });

  it('runs idempotent V1.3.1 migration preserving existing ROAR Farm IDs', () => {
    const db = createMigratedDb('STANDARD');
    const v13 = db.marketplace!.v13!;
    expect(v13.migrationVersion).toBe(V131_MIGRATION_VERSION);
    expect(v13.venues.some((v) => v.id === 'venue-roar-farm')).toBe(true);

    const venueCountFirst = v13.venues.length;
    const prodCountFirst = v13.products.length;
    const remigrated = applyV131Migration(db, 'STANDARD');
    expect(remigrated.marketplace!.v13!.venues.length).toBe(venueCountFirst);
    expect(remigrated.marketplace!.v13!.products.length).toBe(prodCountFirst);
  });

  it('seeds diverse coffee, restaurant, spa, workshop, and sports businesses with real catalogs', () => {
    const db = createMigratedDb('STANDARD');
    const v13 = db.marketplace!.v13!;

    const coffeeUnits = v13.serviceUnits.filter((u) => u.unitType === 'COFFEE' && u.active);
    const restaurantUnits = v13.serviceUnits.filter((u) => u.unitType === 'RESTAURANT' && u.active);
    const spaUnits = v13.serviceUnits.filter((u) => u.unitType === 'SPA' && u.active);
    const workshopUnits = v13.serviceUnits.filter((u) => u.unitType === 'WORKSHOP' && u.active);
    const sportsUnits = v13.serviceUnits.filter((u) => u.unitType === 'SPORTS' && u.active);

    expect(coffeeUnits.length).toBeGreaterThanOrEqual(8);
    expect(restaurantUnits.length).toBeGreaterThanOrEqual(8);
    expect(spaUnits.length).toBeGreaterThanOrEqual(5);
    expect(workshopUnits.length).toBeGreaterThanOrEqual(5);
    expect(sportsUnits.length).toBeGreaterThanOrEqual(5);

    const diverseCoffee = coffeeUnits.filter((u) => u.venueId.startsWith('venue-coffee-'));
    expect(diverseCoffee.length).toBeGreaterThanOrEqual(8);
    for (const unit of diverseCoffee) {
      const items = v13.products.filter((p) => p.serviceUnitId === unit.id);
      expect(items.length).toBeGreaterThanOrEqual(15);
    }

    const diverseRest = restaurantUnits.filter((u) => u.venueId.startsWith('venue-rest-'));
    expect(diverseRest.length).toBeGreaterThanOrEqual(8);
    for (const unit of diverseRest) {
      const dishes = v13.products.filter((p) => p.serviceUnitId === unit.id);
      expect(dishes.length).toBeGreaterThanOrEqual(20);
    }

    const diverseSpa = spaUnits.filter((u) => u.venueId.startsWith('venue-spa-'));
    expect(diverseSpa.length).toBeGreaterThanOrEqual(5);
    for (const unit of diverseSpa) {
      const services = v13.products.filter((p) => p.serviceUnitId === unit.id);
      const staff = getEligibleStaffForServiceUnit(v13.sharedResources, unit.venueId, unit.id);
      expect(services.length).toBeGreaterThanOrEqual(8);
      expect(staff.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('expands venues in FULL dataset mode without deleting STANDARD venues', () => {
    const standard = createMigratedDb('STANDARD');
    const full = applyV131Migration(standard, 'FULL');
    expect(full.marketplace!.v13!.datasetMode).toBe('FULL');
    expect(full.marketplace!.v13!.venues.length).toBeGreaterThan(standard.marketplace!.v13!.venues.length);
  });

  it('resolves routes safely and keeps industry-aware back navigation accurate', () => {
    const db = createMigratedDb('STANDARD');
    expect(resolveIndustryRoute('vi', 'coffee')).toBe('/vi/coffee');
    expect(resolveIndustryRoute('en', 'restaurants', { city: 'Đà Lạt' })).toContain('/en/restaurants?city=');

    expect(resolveBackNavigation({ locale: 'vi', unitType: 'COFFEE' }).to).toBe('/vi/coffee');
    expect(resolveBackNavigation({ locale: 'vi', unitType: 'RESTAURANT' }).to).toBe('/vi/restaurants');
    expect(resolveBackNavigation({ locale: 'vi', unitType: 'SPA' }).to).toBe('/vi/spa');
    expect(resolveBackNavigation({ locale: 'vi', unitType: 'WORKSHOP' }).to).toBe('/vi/workshops');
    expect(resolveBackNavigation({ locale: 'vi', unitType: 'SPORTS' }).to).toBe('/vi/sports');

    const baseCoffeeListing = db.marketplace!.listings.find((l) => l.category === 'COFFEE')!;
    const unlinkedListing: MarketplaceListing = {
      ...baseCoffeeListing,
      id: 'lst-unrelated-demo',
      partnerId: 'ptr-unknown-999',
      venueId: undefined,
      serviceUnitId: undefined,
    };
    const route = resolveListingRoute('vi', unlinkedListing, db);
    expect(route).toBe('/vi/listing/lst-unrelated-demo');
    expect(route).not.toContain('roar-farm');

    const prodUrl = resolveProductRoute({
      locale: 'vi',
      venueSlug: 'dalat-phin-lab',
      serviceUnitSlug: 'coffee',
      product: { id: 'p-1', slug: 'ca-phe-muoi', productType: 'DRINK', name: 'Cà phê muối' },
    });
    expect(prodUrl).toBe('/vi/p/dalat-phin-lab/s/coffee/products/ca-phe-muoi');

    const spaUrl = resolveProductRoute({
      locale: 'vi',
      venueSlug: 'zen-spa',
      serviceUnitSlug: 'spa',
      product: { id: 's-1', slug: 'tri-lieu-vai-gay', productType: 'SPA_SERVICE', name: 'Trị liệu vai gáy' },
    });
    expect(spaUrl).toBe('/vi/p/zen-spa/s/spa/services/tri-lieu-vai-gay');
  });

  it('enforces venue-scoped therapists and temporary cart HOLD expiry logic', () => {
    const db = createMigratedDb('STANDARD');
    const v13 = db.marketplace!.v13!;
    const spaUnits = v13.serviceUnits.filter((u) => u.unitType === 'SPA' && u.venueId.startsWith('venue-spa-'));
    expect(spaUnits.length).toBeGreaterThanOrEqual(5);

    const staffA = getEligibleStaffForServiceUnit(v13.sharedResources, spaUnits[0].venueId, spaUnits[0].id);
    const staffB = getEligibleStaffForServiceUnit(v13.sharedResources, spaUnits[1].venueId, spaUnits[1].id);
    expect(staffA.length).toBeGreaterThanOrEqual(2);
    expect(staffB.length).toBeGreaterThanOrEqual(2);
    expect(staffA.some((s) => staffB.some((sb) => sb.id === s.id))).toBe(false);

    const activeHold = buildTemporaryHoldRecord({
      id: 'alloc-hold-test-1',
      resource: staffA[0],
      serviceUnitId: spaUnits[0].id,
      cartItemId: 'ci-hold-1',
      date: '2026-12-30',
      startTime: '14:00',
      endTime: '15:00',
      holdMinutes: 10,
      note: 'Temporary test hold',
    });
    expect(activeHold.status).toBe('HELD');
    expect(activeHold.cartItemId).toBe('ci-hold-1');

    const blocked = checkSharedResourceAvailability({
      resource: staffA[0],
      allocations: [activeHold],
      date: '2026-12-30',
      startTime: '14:00',
      endTime: '15:00',
    });
    expect(blocked.ok).toBe(false);

    const expiredHold = {
      ...activeHold,
      id: 'alloc-expired',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    };
    const stillActive = filterActiveAllocations([expiredHold]);
    expect(stillActive.length).toBe(0);

    const freed = checkSharedResourceAvailability({
      resource: staffA[0],
      allocations: [expiredHold],
      date: '2026-12-30',
      startTime: '14:00',
      endTime: '15:00',
    });
    expect(freed.ok).toBe(true);
  });

  it('calculates coffee customization prices accurately and validates required groups', () => {
    const prod: ProductMaster = {
      id: 'prod-coffee-math',
      sku: 'CF-MATH',
      venueId: 'v-1',
      serviceUnitId: 'u-1',
      menuSection: 'Cà phê phin',
      category: 'COFFEE',
      name: 'Cà phê sữa đá',
      localizedName: { vi: 'Cà phê sữa đá', en: 'Iced Milk Coffee', zh: '冰奶咖啡', ja: 'アイスミルクコーヒー' },
      description: 'Test',
      productType: 'DRINK',
      unit: 'ly',
      imageUrl: '',
      costPriceVnd: 15000,
      retailPriceVnd: 35000,
      taxPercent: 8,
      trackInventory: false,
      prepMinutes: 5,
      minOrder: 1,
      maxOrder: 10,
      bookingMethods: ['BM07_QUANTITY_BASED'],
      optionGroupIds: ['og-size-req', 'og-extras'],
      availableChannels: ['STOREFRONT'],
      soldOut: false,
      active: true,
      savedFavoriteCount: 0,
    };

    const groups: OptionGroup[] = [
      {
        id: 'og-size-req',
        name: 'Kích cỡ',
        localizedName: { vi: 'Kích cỡ', en: 'Size', zh: '杯型', ja: 'サイズ' },
        required: true,
        multiSelect: false,
        minSelect: 1,
        maxSelect: 1,
        displayOrder: 1,
        values: [
          { id: 'sz-m', label: 'Size M', localizedLabel: { vi: 'Size M', en: 'Size M', zh: '中杯', ja: 'Mサイズ' }, priceDeltaVnd: 0, isDefault: true, available: true },
          { id: 'sz-l', label: 'Size L', localizedLabel: { vi: 'Size L', en: 'Size L', zh: '大杯', ja: 'Lサイズ' }, priceDeltaVnd: 10000, isDefault: false, available: true },
        ],
      },
      {
        id: 'og-extras',
        name: 'Topping',
        localizedName: { vi: 'Topping', en: 'Extras', zh: '加料', ja: 'トッピング' },
        required: false,
        multiSelect: true,
        minSelect: 0,
        maxSelect: 3,
        displayOrder: 2,
        values: [
          { id: 'ex-shot', label: 'Extra Espresso Shot', localizedLabel: { vi: 'Thêm shot espresso', en: 'Extra Espresso Shot', zh: '加浓缩', ja: 'エスプレッソ追加' }, priceDeltaVnd: 15000, isDefault: false, available: true },
        ],
      },
    ];

    const missingReq = calculateConfiguredProductPrice({
      product: prod,
      optionGroups: groups,
      selectedValueIdsByGroup: {},
      quantity: 1,
    });
    expect(missingReq.ok).toBe(false);

    const validPriced = calculateConfiguredProductPrice({
      product: prod,
      optionGroups: groups,
      selectedValueIdsByGroup: {
        'og-size-req': ['sz-l'],
        'og-extras': ['ex-shot'],
      },
      quantity: 1,
    });
    expect(validPriced.ok).toBe(true);
    if (validPriced.ok) {
      expect(validPriced.lineTotalVnd).toBe(60000);
    }
  });

  it('keeps identical i18n key counts across vi, en, zh, and ja', () => {
    const viKeys = Object.keys(vi).sort();
    expect(Object.keys(en).sort()).toEqual(viKeys);
    expect(Object.keys(zh).sort()).toEqual(viKeys);
    expect(Object.keys(ja).sort()).toEqual(viKeys);
  });
});
