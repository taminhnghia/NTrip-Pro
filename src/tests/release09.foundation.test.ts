import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import {
  assertConnectedPilotReady,
  EXPECTED_SCHEMA_MIGRATION,
  getRuntimePosture,
  isLikelyServiceRoleKey,
  readRuntimeModeConfig,
} from '../config/runtimeMode';
import {
  computeRetryDelayMs,
  NTRIP_API_VERSION,
  NTRIP_CONTRACT_VERSION,
  NTripApiErrorSchema,
  NTripCorrelationHeadersSchema,
  NTripOutboxEventSchema,
  processIntegrationInboxEvent,
} from '../contracts/ntripIntegrationContract';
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
  createRepositoryBundle,
  RepositoryError,
} from '../repositories/dualRepositoryFactory';
import {
  buildSecurityHeadersPolicy,
  createRateLimiter,
  hasServerPermission,
  redactSensitiveData,
  ROLE_PERMISSION_MAP,
  sanitizeErrorResponse,
} from '../security/securityHardening';
import {
  generateNaviProInsightsV41,
  generateNaviProInsightsV42,
} from '../services/naviProV4Service';

function createSeedDatabase(): DemoDatabase {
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

const DEMO_CTX = {
  tenantId: 'tenant-demo-01',
  actorId: 'actor-demo-01',
  actorRole: 'PLATFORM_ADMIN',
};

describe('Mega Release 09 — Dual Backend Foundation, Security & API v1.1', () => {
  it('holds application version at 1.9.2 RC until external gates pass', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe('1.9.2');
  });

  it('defaults cleanly to DEMO mode with simulated payments posture', () => {
    const cfg = readRuntimeModeConfig({});
    expect(cfg.mode).toBe('DEMO');
    expect(cfg.valid).toBe(true);
    expect(cfg.realPaymentsEnabled).toBe(false);
    expect(cfg.externalAiEnabled).toBe(false);
    const posture = getRuntimePosture(cfg);
    expect(posture.storageBackend).toBe('INDEXED_DB_LOCAL');
    expect(posture.productionSecurityActive).toBe(false);
  });

  it('fails loudly in CONNECTED_PILOT when env vars are missing — NO silent fallback to DEMO', () => {
    const cfg = readRuntimeModeConfig({ VITE_OPERATING_MODE: 'CONNECTED_PILOT' });
    expect(cfg.mode).toBe('CONNECTED_PILOT');
    expect(cfg.valid).toBe(false);
    expect(cfg.errors.length).toBeGreaterThanOrEqual(2);
    expect(() => assertConnectedPilotReady(cfg)).toThrow(/refusing silent fallback/i);

    const db = createSeedDatabase();
    expect(() => createRepositoryBundle(cfg, { getDb: () => db })).toThrow(RepositoryError);
  });

  it('rejects privileged service_role keys accidentally exposed under VITE_*', () => {
    // Construct a synthetic unsigned JWT payload with role=service_role
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
    const fakeServiceJwt = `${header}.${payload}.signature`;

    expect(isLikelyServiceRoleKey(fakeServiceJwt)).toBe(true);
    expect(isLikelyServiceRoleKey('sb_secret_test_key_value_123456')).toBe(true);

    const cfg = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'CONNECTED_PILOT',
      VITE_SUPABASE_URL: 'https://example-pilot.supabase.co',
      VITE_SUPABASE_ANON_KEY: fakeServiceJwt,
    });
    expect(cfg.valid).toBe(false);
    expect(cfg.errors.some((e) => /privileged server key/i.test(e))).toBe(true);
  });

  it('DEMO repository bundle supports pagination, optimistic lock, idempotent ledger & health checks', async () => {
    const db = createSeedDatabase();
    const cfg = readRuntimeModeConfig({});
    const bundle = createRepositoryBundle(cfg, { getDb: () => db });

    expect(bundle.mode).toBe('DEMO');
    const venuesPage = await bundle.venues.list(DEMO_CTX, { limit: 2, offset: 0 });
    expect(venuesPage.limit).toBe(2);
    expect(venuesPage.items.length).toBeLessThanOrEqual(2);

    const firstLedger = await bundle.financialLedger.appendIdempotentEntry(DEMO_CTX, {
      idempotencyKey: 'idem-r09-001',
      orderId: 'ord-r09-001',
      accountCode: 'SALES_DEMO',
      amountVnd: 150000,
      currency: 'VND',
      realMoneyMoved: false,
    });
    expect(firstLedger).toEqual({ ok: true, duplicate: false });

    const dupLedger = await bundle.financialLedger.appendIdempotentEntry(DEMO_CTX, {
      idempotencyKey: 'idem-r09-001',
      orderId: 'ord-r09-001',
      accountCode: 'SALES_DEMO',
      amountVnd: 150000,
      currency: 'VND',
      realMoneyMoved: false,
    });
    expect(dupLedger).toEqual({ ok: true, duplicate: true });

    await expect(
      bundle.financialLedger.appendIdempotentEntry(DEMO_CTX, {
        idempotencyKey: 'idem-r09-bad',
        orderId: 'ord-r09-bad',
        accountCode: 'SALES_DEMO',
        amountVnd: 1000,
        currency: 'VND',
        realMoneyMoved: true,
      })
    ).rejects.toThrow(/realMoneyMoved=true/i);

    const health = await bundle.healthCheck();
    expect(health.connected).toBe(true);
    expect(health.schemaMigrationTarget).toBe(EXPECTED_SCHEMA_MIGRATION);

    const task = await bundle.operationalTasks.updateStatus(DEMO_CTX, 'task-01', 'IN_PROGRESS', 'Preparing room');
    expect(task.status).toBe('IN_PROGRESS');
  });

  it('CONNECTED_PILOT repository surfaces real transport failures instead of fake successes', async () => {
    const cfg = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'CONNECTED_PILOT',
      VITE_SUPABASE_URL: 'https://example-pilot.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-demo-placeholder-key-123456',
    });
    expect(cfg.valid).toBe(true);

    const failingFetch = async () => new Response('Unavailable', { status: 503 });
    const bundle = createRepositoryBundle(cfg, {
      getDb: () => createSeedDatabase(),
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    const health = await bundle.healthCheck();
    expect(health.connected).toBe(false);
    expect(health.errors.length).toBeGreaterThan(0);

    await expect(bundle.venues.list(DEMO_CTX)).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
  });

  it('audits all 3 Supabase SQL migrations for multi-tenant tables, FORCE RLS, auth.uid(), and zero DROP TABLE', () => {
    const m1 = readFileSync(resolve(process.cwd(), 'supabase/migrations/202612230001_ntrip_pro_foundation.sql'), 'utf8');
    const m2 = readFileSync(resolve(process.cwd(), 'supabase/migrations/202612230002_rls_and_security.sql'), 'utf8');
    const m3 = readFileSync(resolve(process.cwd(), 'supabase/migrations/202612230003_pilot_constraints_and_triggers.sql'), 'utf8');

    const requiredTables = [
      'organizations',
      'user_profiles',
      'organization_memberships',
      'partners',
      'business_branches',
      'venues',
      'service_categories',
      'services',
      'service_variants',
      'inventory_buckets',
      'inventory_reservations',
      'customers',
      'customer_consents',
      'booking_groups',
      'booking_items',
      'orders',
      'order_items',
      'payment_intents',
      'financial_ledger_entries',
      'commission_rules',
      'settlement_records',
      'reviews',
      'operational_tasks',
      'notifications',
      'audit_events',
      'integration_outbox_events',
      'integration_inbox_events',
    ];
    for (const table of requiredTables) {
      expect(m1).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(m2).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(m2).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(m1).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(m1).toContain('real_money_moved = false');
    expect(m2).toContain('auth.uid()');
    expect(m2).toContain('FROM anon;');
    expect(m3).toContain('prevent_immutable_mutation');
    expect(m3).toContain('confirm_booking_atomic');
  });

  it('enforces security hardening helpers, role alignment, and vercel.json security headers', () => {
    const redacted = redactSensitiveData({
      user: 'ops-check',
      password: 'secret-value',
      note: 'Authorization: Bearer abc.def.ghi contact admin@example.com',
    }) as Record<string, string>;
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.note).not.toContain('abc.def.ghi');
    expect(redacted.note).not.toContain('admin@example.com');

    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 1000 });
    expect(limiter.check('ip-1', 100).allowed).toBe(true);
    expect(limiter.check('ip-1', 200).allowed).toBe(true);
    expect(limiter.check('ip-1', 300).allowed).toBe(false);
    expect(limiter.check('ip-1', 1200).allowed).toBe(true);

    const safeErr = sanitizeErrorResponse({ code: 'CONFLICT', stack: 'secret SQL stack' }, 'req-test');
    expect(safeErr.code).toBe('CONFLICT');
    expect(JSON.stringify(safeErr)).not.toContain('SQL stack');

    // Verify all 9 role codes align with SQL CHECK constraint
    expect(Object.keys(ROLE_PERMISSION_MAP).sort()).toEqual([
      'ACCOUNTANT',
      'CASHIER',
      'COMPANY_OWNER',
      'CUSTOMER',
      'PARTNER',
      'PLATFORM_ADMIN',
      'PROPERTY_MANAGER',
      'RECEPTIONIST',
      'SERVICE_EMPLOYEE',
    ]);
    expect(hasServerPermission('PLATFORM_ADMIN', 'system:health:read')).toBe(true);
    expect(hasServerPermission('CUSTOMER', 'ledger:read')).toBe(false);

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
      rewrites: Array<{ source: string; destination: string }>;
    };
    const headerKeys = vercel.headers[0].headers.map((h) => h.key);
    for (const expected of buildSecurityHeadersPolicy()) {
      expect(headerKeys).toContain(expected.key);
    }
    const rewriteSources = vercel.rewrites.map((r) => r.source);
    expect(rewriteSources).toEqual(['/vi/:path*', '/en/:path*', '/zh/:path*', '/ja/:path*', '/admin/:path*']);
  });

  it('validates NTrip Integration API v1.1.0 envelopes, retry backoff, and idempotent inbox', () => {
    expect(NTRIP_CONTRACT_VERSION).toBe('1.0.0');
    expect(NTRIP_API_VERSION).toBe('1.1.0');

    expect(
      NTripCorrelationHeadersSchema.safeParse({
        'x-correlation-id': 'corr-12345678',
        'x-request-id': 'req-123456',
        'x-idempotency-key': 'idem-12345678',
        'x-source-system': 'NTRIP_PRO',
      }).success
    ).toBe(true);

    expect(
      NTripApiErrorSchema.safeParse({
        apiVersion: '1.1.0',
        code: 'RATE_LIMITED',
        message: 'Retry later',
        correlationId: 'corr-12345678',
        requestId: 'req-123456',
        retryable: true,
        retryAfterMs: 1500,
        occurredAt: new Date().toISOString(),
      }).success
    ).toBe(true);

    expect(
      NTripOutboxEventSchema.safeParse({
        apiVersion: '1.1.0',
        eventId: 'evt-01',
        eventType: 'booking.confirmed',
        tenantId: 'tenant-01',
        correlationId: 'corr-12345678',
        idempotencyKey: 'idem-evt-01',
        payload: { bookingId: 'bg-01' },
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      }).success
    ).toBe(true);

    expect(computeRetryDelayMs(0, { baseDelayMs: 1000, maxDelayMs: 10000, jitterFactor: 0.5 })).toBe(1000);
    expect(computeRetryDelayMs(10, { baseDelayMs: 1000, maxDelayMs: 10000, jitterFactor: 0.5 })).toBe(10000);

    const seen = new Set<string>();
    const inboxEvent = {
      apiVersion: '1.1.0',
      eventId: 'in-01',
      sourceSystem: 'NTRIP',
      eventType: 'booking.created',
      correlationId: 'corr-inbox-01',
      idempotencyKey: 'idem-inbox-01',
      payload: { externalRef: 'NT-100' },
      signatureVerified: true,
      receivedAt: new Date().toISOString(),
      status: 'RECEIVED',
    };
    expect(processIntegrationInboxEvent(inboxEvent, seen, { requireSignature: true }).status).toBe('PROCESSED');
    expect(processIntegrationInboxEvent(inboxEvent, seen, { requireSignature: true }).status).toBe('DUPLICATE');
    expect(
      processIntegrationInboxEvent({ ...inboxEvent, idempotencyKey: 'idem-unsigned', signatureVerified: false }, seen, {
        requireSignature: true,
      }).status
    ).toBe('REJECTED');
  });

  it('preserves NaviPro V4.1 and adds NaviPro V4.2 with periodLabel, tenantScope, tasks & recon alerts', () => {
    const db = createSeedDatabase();
    const v41 = generateNaviProInsightsV41(db.multiService!);
    expect(v41.engineVersion).toBe('4.1.0');
    expect(v41.externalAiEnabled).toBe(false);

    const v42 = generateNaviProInsightsV42(db.multiService!, {
      periodLabel: '2026-12 Pilot Check',
      tenantScope: 'TENANT:DEMO_ALPHA',
      preparationTaskOverrides: {
        't-1': { status: 'BLOCKED', label: 'Turnaround room 201' },
        't-2': { status: 'DONE', label: 'Check espresso bar' },
      },
    });
    expect(v42.engineVersion).toBe('4.2.0');
    expect(v42.externalAiEnabled).toBe(false);
    expect(v42.periodLabel).toBe('2026-12 Pilot Check');
    expect(v42.tenantScope).toBe('TENANT:DEMO_ALPHA');
    expect(v42.outstandingTasksCount).toBe(1);
    expect(v42.insights.some((i) => i.id === 'nv42-biz-ops-tasks' && i.severity === 'ALERT')).toBe(true);
    expect(v42.insights.some((i) => i.id === 'nv42-biz-fin-recon-alert')).toBe(true);
  });

  it('guards System Health Center behind PlatformAdminGuard in App.tsx', () => {
    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('path="/:locale/admin/system-health"');
    expect(appSrc).toMatch(/system-health.*PlatformAdminGuard.*SystemHealthCenterPage/);
  });
});
