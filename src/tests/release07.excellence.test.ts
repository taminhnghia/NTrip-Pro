import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateDemoDatabase } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import { applyV132Migration } from '../data/seeds/v132Seed';
import { applyV140Migration } from '../data/seeds/v140Seed';
import { applyV180Migration } from '../data/seeds/v180Seed';
import { applyMultiServiceMigration } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration } from '../data/seeds/release03Seed';
import { applyRelease04Migration } from '../data/seeds/release04Seed';
import { applyRelease05Migration } from '../data/seeds/release05Seed';
import type { DemoDatabase } from '../types/domain';
import {
  DEFAULT_DEMO_OSM_TILE_CONFIG,
  DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES,
  calculateHaversineKm,
  defaultDemoGeocodingProvider,
  defaultDemoRoutingProvider,
  estimateTravelBufferMinutes,
  isPointWithinBounds,
} from '../services/geoProviderAdapters';
import { orchestrateMultiSupplierItinerary } from '../services/operationsAndVisitServiceV6';
import {
  MEDIA_CATEGORY_LIST,
  buildMediaAssetRegistrySnapshot,
  getMediaAssetMetadata,
} from '../config/mediaRegistry';
import {
  SUPPORTED_SEO_LOCALES,
  buildSeoMetadata,
  buildWebsiteJsonLd,
  isFictionalDemoRoute,
  isPrivateOrAdminRoute,
} from '../utils/seo';
import { generateNaviProInsightsV4 } from '../services/naviProV4Service';
import { APP_CONFIG } from '../config/app';

function createFullSeededDb(): DemoDatabase {
  let db = generateDemoDatabase();
  db = { ...db, marketplace: generateMarketplaceSeed(db) };
  db = { ...db, marketplace: { ...db.marketplace!, b2b: generateB2BSeed(db, db.marketplace!) } };
  db = { ...db, marketplace: { ...db.marketplace!, v13: generateV13Seed(db, db.marketplace!) } };
  db = applyV132Migration(db);
  db = applyV140Migration(db);
  db = applyV180Migration(db);
  db = applyMultiServiceMigration(db);
  db = { ...db, multiService: applyRelease03Migration(db.multiService!) };
  db = { ...db, multiService: applyRelease04Migration(db.multiService!) };
  db = { ...db, multiService: applyRelease05Migration(db.multiService!) };
  return db;
}

describe('Mega Release 07 — CI E2E Fixtures & IndexedDB Persistence Recovery', () => {
  it('defines all 9 Playwright role fixtures with valid CUSTOMER -> TRAVELLER persona', () => {
    const src = readFileSync(resolve(process.cwd(), 'e2e/fixtures/authFixtures.ts'), 'utf8');
    const roles = [
      'CUSTOMER',
      'COMPANY_OWNER',
      'PROPERTY_MANAGER',
      'RECEPTIONIST',
      'CASHIER',
      'ACCOUNTANT',
      'SERVICE_EMPLOYEE',
      'PARTNER',
      'PLATFORM_ADMIN',
    ];
    for (const r of roles) {
      expect(src).toContain(`${r}:`);
    }
    expect(src).toContain("personaRole: 'TRAVELLER'");
    expect(src).toContain('ntrip_pro_pref_');
  });

  it('authenticates protected routes and fixes stale paths in release05 & release06 specs', () => {
    const r5 = readFileSync(resolve(process.cwd(), 'e2e/release05.spec.ts'), 'utf8');
    const r6 = readFileSync(resolve(process.cwd(), 'e2e/release06.spec.ts'), 'utf8');
    expect(r5).toContain('gotoWithRole');
    expect(r6).toContain('gotoWithRole');
    expect(r5).not.toContain("'/en/marketplace'");
    expect(r6).not.toContain("'/en/storefront/hotel'");
  });

  it('persists OperationsCommandCenter preparation task overrides via IndexedDB', () => {
    const ops = readFileSync(resolve(process.cwd(), 'src/pages/mega/OperationsCommandCenterPage.tsx'), 'utf8');
    expect(ops).toContain('preparationTaskOverrides');
    expect(ops).toContain('saveDemoDatabase');
  });

  it('holds version at 1.9.2 RC until CI Chromium E2E & live Vercel deploy pass', () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.version).toBe('1.9.2');
    expect(APP_CONFIG.version).toBe('1.9.2');
  });
});

describe('Mega Release 07 — Smart Map, Geo Adapters & Dynamic Travel Buffers', () => {
  it('uses OpenStreetMap tiles with compliant attribution and zero paid API keys', () => {
    expect(DEFAULT_DEMO_OSM_TILE_CONFIG.requiresApiKey).toBe(false);
    expect(DEFAULT_DEMO_OSM_TILE_CONFIG.urlTemplate).toContain('openstreetmap.org');
    expect(DEFAULT_DEMO_OSM_TILE_CONFIG.attribution).toContain('OpenStreetMap');
  });

  it('calculates accurate Haversine distance and bounds membership', () => {
    const daLat = { lat: 11.9404, lng: 108.4583 };
    const nhaTrang = { lat: 12.2388, lng: 109.1967 };
    const km = calculateHaversineKm(daLat, nhaTrang);
    expect(km).toBeGreaterThan(75);
    expect(km).toBeLessThan(100);
    expect(isPointWithinBounds(daLat, { north: 13, south: 11, east: 109, west: 108 })).toBe(true);
    expect(isPointWithinBounds(nhaTrang, { north: 12.1, south: 11, east: 109, west: 108 })).toBe(false);
  });

  it('estimates distance-based, custom, and default fallback travel buffers', async () => {
    const nearA = { lat: 11.9404, lng: 108.4583 };
    const nearB = { lat: 11.945, lng: 108.462 };
    const farB = { lat: 12.05, lng: 108.58 };

    const nearEst = estimateTravelBufferMinutes({ fromCoords: nearA, toCoords: nearB });
    const farEst = estimateTravelBufferMinutes({ fromCoords: nearA, toCoords: farB });
    expect(nearEst.basis).toBe('DISTANCE_ESTIMATE');
    expect(farEst.basis).toBe('DISTANCE_ESTIMATE');
    expect(farEst.minutes).toBeGreaterThan(nearEst.minutes);

    const custom = estimateTravelBufferMinutes({ customMinutes: 40 });
    expect(custom.minutes).toBe(40);
    expect(custom.basis).toBe('CUSTOM_OVERRIDE');

    const fallback = estimateTravelBufferMinutes({});
    expect(fallback.minutes).toBe(DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES);
    expect(fallback.basis).toBe('DEFAULT_FALLBACK');

    const geocoded = await defaultDemoGeocodingProvider.geocode('Đà Lạt');
    expect(geocoded?.source).toBe('LOCAL_DEMO_INDEX');
    const routed = await defaultDemoRoutingProvider.estimateRoute(nearA, nearB, 'SCOOTER');
    expect(routed.source).toBe('HAVERSINE_DEMO_ESTIMATE');
  });

  it('applies distance-based buffers in orchestrateMultiSupplierItinerary', () => {
    const res = orchestrateMultiSupplierItinerary('ord-r7-1', [
      {
        lineId: 'l1',
        supplierId: 'sup-a',
        supplierName: 'ROAR Farm',
        itemType: 'FOOD_BEVERAGE',
        title: 'Morning Coffee',
        participantIds: ['p1'],
        startAt: '2026-12-23T08:00:00.000Z',
        endAt: '2026-12-23T09:00:00.000Z',
        priceVnd: 120000,
        status: 'CONFIRMED',
        coordinates: { lat: 11.9404, lng: 108.4583 },
      },
      {
        lineId: 'l2',
        supplierId: 'sup-b',
        supplierName: 'Highland Spa',
        itemType: 'SCHEDULED_SERVICE',
        title: 'Herbal Massage',
        participantIds: ['p1'],
        startAt: '2026-12-23T09:20:00.000Z',
        endAt: '2026-12-23T10:20:00.000Z',
        priceVnd: 450000,
        status: 'CONFIRMED',
        coordinates: { lat: 12.06, lng: 108.59 },
      },
    ]);
    expect(res.travelTimeAssumptions.length).toBe(1);
    expect(res.travelTimeAssumptions[0].basis).toBe('DISTANCE_ESTIMATE');
    expect(res.travelTimeAssumptions[0].distanceKm).toBeGreaterThan(10);
    expect(res.participantConflicts.length).toBe(1);
  });

  it('wires Leaflet SmartDiscoveryMap into SearchCatalogPage', () => {
    expect(existsSync(resolve(process.cwd(), 'src/components/marketplace/SmartDiscoveryMap.tsx'))).toBe(true);
    const page = readFileSync(resolve(process.cwd(), 'src/pages/marketplace/SearchCatalogPage.tsx'), 'utf8');
    expect(page).toContain('SmartDiscoveryMap');
  });
});

describe('Mega Release 07 — Design Tokens, Structured Media Registry & SEO', () => {
  it('defines semantic --nt-* design tokens and reduced-motion rules in src/index.css', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('--nt-shadow-card');
    expect(css).toContain('--nt-radius-lg');
    expect(css).toContain('--nt-focus-ring');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('provides complete structured metadata across all 28 media categories', () => {
    const snapshot = buildMediaAssetRegistrySnapshot();
    expect(snapshot.length).toBe(MEDIA_CATEGORY_LIST.length);
    for (const item of snapshot) {
      expect(item.url.length).toBeGreaterThan(0);
      expect(item.fallbackUrl).toContain('data:image/svg+xml');
      expect(item.altText.length).toBeGreaterThan(5);
      expect(item.license.length).toBeGreaterThan(5);
      expect(item.attribution.length).toBeGreaterThan(5);
      expect(item.isIllustrative).toBe(true);
    }
    const sample = getMediaAssetMetadata('SPA', 'spa-1', 'Herbal Spa');
    expect(sample.altText).toContain('Herbal Spa');
  });

  it('enforces hreflang, canonical, and noindex for private/admin/demo listing routes', () => {
    expect(isPrivateOrAdminRoute('/app/dashboard')).toBe(true);
    expect(isPrivateOrAdminRoute('/admin/overview')).toBe(true);
    expect(isFictionalDemoRoute('/listing/abc')).toBe(true);
    expect(isFictionalDemoRoute('/storefront-360/v1')).toBe(true);

    const publicMeta = buildSeoMetadata({
      locale: 'vi',
      pathWithoutLocale: '/map',
      title: 'Smart Map',
      description: 'Discovery map',
    });
    expect(publicMeta.robots).toBe('index, follow');
    expect(publicMeta.hreflangs.length).toBe(SUPPORTED_SEO_LOCALES.length + 1);

    const privateMeta = buildSeoMetadata({
      locale: 'en',
      pathWithoutLocale: '/app/operations',
      title: 'Ops',
      description: 'Internal',
    });
    expect(privateMeta.robots).toBe('noindex, nofollow');

    const jsonLd = buildWebsiteJsonLd();
    expect(jsonLd['@type']).toBe('WebSite');

    expect(existsSync(resolve(process.cwd(), 'public/robots.txt'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'public/sitemap.xml'))).toBe(true);
    const robots = readFileSync(resolve(process.cwd(), 'public/robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /en/app/');
    expect(robots).toContain('Disallow: /vi/listing/');
  });
});

describe('Mega Release 07 — Navi Pro Intelligence V4 (Deterministic Local)', () => {
  it('generates grounded DB insights with external AI explicitly disabled', () => {
    const db = createFullSeededDb();
    const report = generateNaviProInsightsV4(db.multiService!);
    expect(report.engine).toBe('RULE_BASED_LOCAL');
    expect(report.externalAiEnabled).toBe(false);
    expect(report.generatedFromRecords.services).toBeGreaterThan(0);

    const categories = new Set(report.insights.map((i) => i.category));
    expect(categories.has('IDLE_CAPACITY')).toBe(true);
    expect(categories.has('POPULAR_SERVICE')).toBe(true);
    expect(categories.has('RETENTION')).toBe(true);
    expect(categories.has('CROSS_SELL')).toBe(true);
    expect(categories.has('RECONCILIATION')).toBe(true);
    for (const ins of report.insights) {
      expect(ins.engine).toBe('RULE_BASED_LOCAL');
      expect(ins.externalAiEnabled).toBe(false);
      expect(ins.groundedSource.length).toBeGreaterThan(0);
    }
  });
});
