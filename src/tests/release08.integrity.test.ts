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
  NTRIP_CONTRACT_SCHEMAS,
  NTRIP_CONTRACT_VERSION,
  createDemoNTripContractAdapter,
  validateNTripContractPayload,
} from '../contracts/ntripIntegrationContract';
import {
  ACTIVE_DEMO_POSTURE,
  validateTenantAndFinancialIntegrity,
} from '../repositories/backendRepositoryInterfaces';
import { generateNaviProInsightsV41 } from '../services/naviProV4Service';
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

describe('Mega Release 08 — NTrip <-> NTrip Pro Contract v1.0.0', () => {
  it('exposes all 12 versioned Zod schemas', () => {
    const keys = Object.keys(NTRIP_CONTRACT_SCHEMAS);
    expect(keys).toEqual(
      expect.arrayContaining([
        'customerIdentity',
        'partnerIdentity',
        'serviceListing',
        'availability',
        'pricing',
        'booking',
        'paymentStatus',
        'fulfillment',
        'cancellation',
        'refund',
        'review',
        'affiliateAttribution',
      ])
    );
    expect(NTRIP_CONTRACT_VERSION).toBe('1.0.0');
  });

  it('validates compliant payloads and rejects invalid payloads', () => {
    const okCustomer = validateNTripContractPayload('customerIdentity', {
      contractVersion: '1.0.0',
      externalCustomerId: 'cus-01',
      fullName: 'Nguyen Van A',
      email: 'demo@example.com',
    });
    expect(okCustomer.ok).toBe(true);

    const badPricing = validateNTripContractPayload('pricing', {
      contractVersion: '1.0.0',
      listingId: 'lst-1',
      subtotalVnd: -100,
      netTotalVnd: 0,
      quoteExpiresAt: '2026-12-23T12:00:00Z',
    });
    expect(badPricing.ok).toBe(false);

    const badReview = validateNTripContractPayload('review', {
      contractVersion: '1.0.0',
      reviewId: 'rev-1',
      bookingExternalRef: 'EXT-1',
      listingId: 'lst-1',
      rating: 6,
      comment: 'Too high rating',
      verifiedBooking: true,
      createdAt: '2026-12-23T12:00:00Z',
    });
    expect(badReview.ok).toBe(false);
  });

  it('runs compatibility-preserving demo adapter with duplicate booking guard', () => {
    const db = createFullSeededDb();
    const adapter = createDemoNTripContractAdapter(db);
    expect(adapter.mode).toBe('DEMO_LOCAL');
    const published = adapter.listPublishedListings();
    expect(published.length).toBeGreaterThan(0);

    const firstValid = validateNTripContractPayload('serviceListing', published[0]);
    expect(firstValid.ok).toBe(true);

    const propId = db.properties[0]?.id;
    const first = adapter.submitInboundBooking({ propertyId: propId, externalRef: 'NTRIP-R8-DUP-001' });
    expect(first.status).toBe('SUCCESS');

    if (first.reservation) {
      const dbWithBooking = { ...db, reservations: [...db.reservations, first.reservation] };
      const dup = createDemoNTripContractAdapter(dbWithBooking).submitInboundBooking({
        propertyId: propId,
        externalRef: 'NTRIP-R8-DUP-001',
      });
      expect(dup.status).toBe('DUPLICATE');
    }
  });
});

describe('Mega Release 08 — NaviPro V4.1 & Production Readiness Posture', () => {
  it('provides calculationBasis, scope, recommendedAction and groundedSource on every V4.1 insight', () => {
    const db = createFullSeededDb();
    const report = generateNaviProInsightsV41(db.multiService!);
    expect(report.engineVersion).toBe('4.1.0');
    expect(report.engine).toBe('RULE_BASED_LOCAL');
    expect(report.externalAiEnabled).toBe(false);

    const categories = new Set(report.insights.map((i) => i.category));
    expect(categories.has('REVENUE_TREND')).toBe(true);
    expect(categories.has('CANCELLATION_RISK')).toBe(true);
    expect(categories.has('PARTNER_PERFORMANCE')).toBe(true);
    expect(categories.has('ITINERARY_FEASIBILITY')).toBe(true);

    for (const ins of report.insights) {
      expect(ins.calculationBasis.length).toBeGreaterThan(5);
      expect(ins.recommendedAction.length).toBeGreaterThan(5);
      expect(ins.groundedSource.length).toBeGreaterThan(3);
      expect(ins.scope).toBe('PLATFORM_ALL');
      expect(ins.externalAiEnabled).toBe(false);
    }

    const venueId = db.multiService!.venues[0]?.id;
    const scoped = generateNaviProInsightsV41(db.multiService!, { venueId });
    expect(scoped.scope).toBe('PARTNER_SCOPED');
  });

  it('keeps DEMO posture non-production and passes tenant & financial integrity audit', () => {
    expect(ACTIVE_DEMO_POSTURE.productionSecurityActive).toBe(false);
    expect(ACTIVE_DEMO_POSTURE.authMode).toBe('CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC');
    expect(ACTIVE_DEMO_POSTURE.paymentsMode).toBe('SIMULATED_DEMO_NO_REAL_MONEY');

    const db = createFullSeededDb();
    const audit = validateTenantAndFinancialIntegrity(db);
    expect(audit.ok).toBe(true);
    expect(audit.stats.duplicateLedgerKeys).toBe(0);
    expect(audit.stats.orphanedServices).toBe(0);
  });
});

describe('Mega Release 08 — Smart Map V2, Safe Studio QR, PWA & Version Gate', () => {
  it('verifies Smart Map V2 safety, configurable provider, retry tiles, and Escape fullscreen exit', () => {
    const mapSrc = readFileSync(resolve(process.cwd(), 'src/components/marketplace/SmartDiscoveryMap.tsx'), 'utf8');
    expect(mapSrc).toContain('tileProvider');
    expect(mapSrc).toContain('straight-line');
    expect(mapSrc).toContain('not driving routes');
    expect(mapSrc).toContain('Escape');
    expect(mapSrc).toContain('Retry tiles');
    expect(mapSrc).toContain('QUICK_MAP_CATEGORIES');
  });

  it('removes dangerouslySetInnerHTML from BusinessStudioPage QR preview and preserves Ops refresh()', () => {
    const studio = readFileSync(resolve(process.cwd(), 'src/pages/mega/BusinessStudioPage.tsx'), 'utf8');
    expect(studio).not.toContain('dangerouslySetInnerHTML');
    expect(studio).toContain('data:image/svg+xml;charset=utf-8,');
    expect(studio).toContain('role="progressbar"');

    const ops = readFileSync(resolve(process.cwd(), 'src/pages/mega/OperationsCommandCenterPage.tsx'), 'utf8');
    expect(ops).toContain('await refresh()');
    expect(ops).toContain('NaviPro V4.1');
  });

  it('ships LoadingSkeleton, preserves SW static-only safety, and holds version at 1.9.0 RC', () => {
    expect(existsSync(resolve(process.cwd(), 'src/components/common/LoadingSkeleton.tsx'))).toBe(true);
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain('__SW_BUILD_ID__');
    expect(sw).toContain('SKIP_WAITING');

    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.version).toBe('1.9.0');
    expect(APP_CONFIG.version).toBe('1.9.0');
  });
});
