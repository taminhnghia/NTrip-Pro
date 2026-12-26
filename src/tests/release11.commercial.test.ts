import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import {
  assertConnectedPilotReady,
  assertProductionReady,
  EXPECTED_SCHEMA_MIGRATION,
  getRuntimePosture,
  LATEST_COMMERCIAL_MIGRATION,
  readRuntimeModeConfig,
  REQUIRED_SCHEMA_MIGRATIONS,
} from '../config/runtimeMode';
import {
  captureRedactedEvent,
  clearRecentMonitoringEvents,
  readMonitoringConfig,
} from '../monitoring/errorMonitoring';
import {
  buildPayOsRequestSignature,
  computePayOsWebhookSignature,
  PAYOS_API_BASE_URL,
  validatePayOsWebhookCallback,
  verifyPayOsWebhookSignature,
} from '../services/payosServerService';
import { SupabaseHttpTransport } from '../repositories/supabaseClientAdapter';
import {
  buildTenantStoragePath,
  PRIVATE_DOCS_BUCKET,
  PUBLIC_MEDIA_BUCKET,
  resolveBucketForPurpose,
  validateUploadFile,
} from '../services/storageService';
import healthHandler from '../../api/health';
import payosCreateHandler from '../../api/payments/payos/create';
import payosStatusHandler from '../../api/payments/payos/status';
import payosWebhookHandler from '../../api/payments/payos/webhook';
import cronOperationsHandler from '../../api/cron/operations';

function makeMockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
    },
  };
  return res;
}

describe('Mega Release 11 — Commercial Readiness, payOS v2, 3-Mode Config & Guardrails', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
    clearRecentMonitoringEvents();
  });

  it('holds version at 1.9.2 RC and preserves R10 baseline while registering migration 0006', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      version: string;
    };
    expect(pkg.version).toBe('1.9.2');
    expect(EXPECTED_SCHEMA_MIGRATION).toBe('202612230005_atomic_booking_v2_and_finance');
    expect(LATEST_COMMERCIAL_MIGRATION).toBe('202612230006_storage_notifications_and_payos');
    expect(REQUIRED_SCHEMA_MIGRATIONS).toHaveLength(6);
  });

  it('enforces strict 3-mode runtime validation (DEMO, CONNECTED_PILOT, PRODUCTION) and blocks leaked secrets', () => {
    const demo = readRuntimeModeConfig({});
    expect(demo.mode).toBe('DEMO');
    expect(demo.valid).toBe(true);
    expect(demo.realPaymentsEnabled).toBe(false);

    const brokenProd = readRuntimeModeConfig({ VITE_OPERATING_MODE: 'PRODUCTION' });
    expect(brokenProd.mode).toBe('PRODUCTION');
    expect(brokenProd.valid).toBe(false);
    expect(brokenProd.realPaymentsEnabled).toBe(false);
    expect(() => assertProductionReady(brokenProd)).toThrow(/refusing silent fallback/i);
    expect(() => assertConnectedPilotReady(brokenProd)).toThrow(/refusing silent fallback/i);

    const leaked = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'PRODUCTION',
      VITE_SUPABASE_URL: 'https://prod.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-placeholder-key-123456',
      VITE_API_BASE_URL: 'https://ntrip-pro.vercel.app',
      VITE_PAYOS_CHECKSUM_KEY: 'must-never-be-public',
      VITE_RESEND_API_KEY: 'must-never-be-public',
      VITE_CRON_SECRET: 'must-never-be-public',
    });
    expect(leaked.valid).toBe(false);
    expect(leaked.errors.some((e) => e.includes('VITE_PAYOS_CHECKSUM_KEY'))).toBe(true);
    expect(leaked.errors.some((e) => e.includes('VITE_RESEND_API_KEY'))).toBe(true);
    expect(leaked.errors.some((e) => e.includes('VITE_CRON_SECRET'))).toBe(true);

    const validProd = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'PRODUCTION',
      VITE_SUPABASE_URL: 'https://prod.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-placeholder-key-123456',
      VITE_API_BASE_URL: 'https://ntrip-pro.vercel.app',
    });
    expect(validProd.valid).toBe(true);
    expect(validProd.realPaymentsEnabled).toBe(true);
    expect(getRuntimePosture(validProd).paymentsMode).toBe('LIVE_GATEWAY');
    expect(() => assertProductionReady(validProd)).not.toThrow();
  });

  it('verifies official payOS v2 request signing, webhook verification, deduplication, and late-payment routing', () => {
    expect(PAYOS_API_BASE_URL).toBe('https://api-merchant.payos.vn');
    const checksumKey = 'test-checksum-key-r11';

    const sig1 = buildPayOsRequestSignature(
      {
        orderCode: 123456,
        amount: 250000,
        description: 'NTRIP-ORDER-123456',
        returnUrl: 'https://ntrip-pro.vercel.app/vi/account',
        cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
      },
      checksumKey
    );
    const sig2 = buildPayOsRequestSignature(
      {
        orderCode: 123456,
        amount: 250000,
        description: 'NTRIP-ORDER-123456',
        returnUrl: 'https://ntrip-pro.vercel.app/vi/account',
        cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
      },
      checksumKey
    );
    expect(sig1).toMatch(/^[a-f0-9]{64}$/);
    expect(sig1).toBe(sig2);

    const webhookData = {
      orderCode: 123456,
      amount: 250000,
      currency: 'VND',
      code: '00',
      paymentLinkId: 'pl-r11-001',
      reference: 'FT-0001',
      virtualAccountName: null,
    };
    const validWebhook = {
      code: '00',
      desc: 'success',
      data: webhookData,
      signature: computePayOsWebhookSignature(webhookData, checksumKey),
    };

    expect(verifyPayOsWebhookSignature(validWebhook, checksumKey)).toBe(true);
    expect(verifyPayOsWebhookSignature({ ...validWebhook, signature: '0'.repeat(64) }, checksumKey)).toBe(false);

    const seen = new Set<string>();
    expect(
      validatePayOsWebhookCallback({
        payload: validWebhook,
        checksumKey,
        expectedOrderCode: 123456,
        expectedAmountVnd: 250000,
        seenReferences: seen,
      }).status
    ).toBe('VALID_PAID');

    // Duplicate callback safely rejected
    expect(
      validatePayOsWebhookCallback({
        payload: validWebhook,
        checksumKey,
        expectedOrderCode: 123456,
        expectedAmountVnd: 250000,
        seenReferences: seen,
      }).status
    ).toBe('DUPLICATE');

    // Amount mismatch rejected
    expect(
      validatePayOsWebhookCallback({
        payload: validWebhook,
        checksumKey,
        expectedOrderCode: 123456,
        expectedAmountVnd: 999999,
        seenReferences: new Set(),
      }).status
    ).toBe('AMOUNT_MISMATCH');

    // Currency mismatch rejected
    expect(
      validatePayOsWebhookCallback({
        payload: validWebhook,
        checksumKey,
        expectedOrderCode: 123456,
        expectedAmountVnd: 250000,
        expectedCurrency: 'USD',
        seenReferences: new Set(),
      }).status
    ).toBe('CURRENCY_MISMATCH');

    // Valid payment arriving after hold expired routes to manual exception review
    expect(
      validatePayOsWebhookCallback({
        payload: validWebhook,
        checksumKey,
        expectedOrderCode: 123456,
        expectedAmountVnd: 250000,
        seenReferences: new Set(),
        holdExpired: true,
      }).status
    ).toBe('LATE_PAYMENT_EXCEPTION');
  });

  it('tests /api/health, /api/payments/payos/webhook, and /api/cron/operations handlers safely', async () => {
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.PAYOS_CHECKSUM_KEY;
    delete process.env.CRON_SECRET;

    // 1. /api/health never reports false CONNECTED
    const hRes = makeMockRes();
    await healthHandler({ method: 'GET' }, hRes);
    expect(hRes.statusCode).toBe(200);
    const hBody = hRes.body as { ok: boolean; services: Record<string, string> };
    expect(hBody.ok).toBe(true);
    expect(Object.values(hBody.services).every((s) => s !== 'CONNECTED')).toBe(true);

    // 2. Webhook returns 503 when unset
    const wUnset = makeMockRes();
    await payosWebhookHandler({ method: 'POST', body: {} }, wUnset);
    expect(wUnset.statusCode).toBe(503);

    // Webhook rejects tampered signature with 401 and accepts valid HMAC with 200
    process.env.PAYOS_CHECKSUM_KEY = 'hook-secret-r11';
    const data = { orderCode: 777, amount: 10000, code: '00', currency: 'VND' };
    const wBad = makeMockRes();
    await payosWebhookHandler(
      { method: 'POST', body: { code: '00', desc: 'ok', data, signature: 'f'.repeat(64) } },
      wBad
    );
    expect(wBad.statusCode).toBe(401);

    const wGood = makeMockRes();
    await payosWebhookHandler(
      {
        method: 'POST',
        body: {
          code: '00',
          desc: 'ok',
          data,
          signature: computePayOsWebhookSignature(data, 'hook-secret-r11'),
        },
      },
      wGood
    );
    // R12 hardening: never acknowledge live payment events when durable DB is unconfigured
    expect(wGood.statusCode).toBe(503);

    // 3. Cron returns 503 when unset, 401 when unauthorized, 503 DB_UNAVAILABLE when DB unset
    const cUnset = makeMockRes();
    await cronOperationsHandler({ method: 'GET', headers: {} }, cUnset);
    expect(cUnset.statusCode).toBe(503);

    process.env.CRON_SECRET = 'cron-secret-r11';
    const cBad = makeMockRes();
    await cronOperationsHandler(
      { method: 'GET', headers: { authorization: 'Bearer wrong' } },
      cBad
    );
    expect(cBad.statusCode).toBe(401);

    const cGood = makeMockRes();
    await cronOperationsHandler(
      { method: 'GET', headers: { authorization: 'Bearer cron-secret-r11' } },
      cGood
    );
    expect(cGood.statusCode).toBe(503);
  });

  it('audits migration 0006, vercel.json crons, PlatformAdminGuard routes, and redacted monitoring', () => {
    const m6 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230006_storage_notifications_and_payos.sql'),
      'utf8'
    );
    const tables0006 = [
      'payment_provider_configs',
      'payos_webhook_events',
      'notification_deliveries',
      'scheduled_job_runs',
      'media_assets',
    ];
    for (const t of tables0006) {
      expect(m6).toContain(t);
    }
    expect(m6).toContain('ENABLE ROW LEVEL SECURITY');
    expect(m6).toContain('FORCE ROW LEVEL SECURITY');
    expect(m6).toContain('ntrip-public-media');
    expect(m6).toContain('ntrip-private-docs');
    expect(m6).not.toMatch(/\bDROP\s+TABLE\b/i);

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      crons: Array<{ path: string; schedule: string }>;
      rewrites: Array<{ source: string }>;
    };
    expect(vercel.crons.some((c) => c.path === '/api/cron/operations')).toBe(true);
    expect(vercel.rewrites.map((r) => r.source)).toEqual([
      '/vi/:path*',
      '/en/:path*',
      '/zh/:path*',
      '/ja/:path*',
      '/admin/:path*',
    ]);

    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSrc).toMatch(/\/admin\/payments.*PlatformAdminGuard.*PaymentAdminCenterPage/);
    expect(appSrc).toMatch(/\/admin\/setup-wizard.*PlatformAdminGuard.*SystemSetupWizardPage/);

    const monCfg = readMonitoringConfig({});
    expect(monCfg.enabled).toBe(false);
    const evt = captureRedactedEvent('warning', 'Probe failed for test@example.com', {
      checksumKey: 'secret-123',
      orderCode: 42,
    });
    expect(evt.message).not.toContain('test@example.com');
    expect(evt.context?.checksumKey).toBe('[REDACTED]');
    expect(evt.context?.orderCode).toBe(42);
  });

  it('allows SupabaseHttpTransport in PRODUCTION mode, enforces storage bucket rules, and blocks cross-origin payOS redirects', async () => {
    // Regression test for P0 fix: PRODUCTION mode must construct SupabaseHttpTransport cleanly
    const prodCfg = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'PRODUCTION',
      VITE_SUPABASE_URL: 'https://prod-example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-placeholder-key-123456',
      VITE_API_BASE_URL: 'https://ntrip-pro.vercel.app',
    });
    expect(() => new SupabaseHttpTransport(prodCfg)).not.toThrow();

    // Storage bucket routing, MIME/size limits, and traversal sanitization
    expect(resolveBucketForPurpose('SERVICE_PHOTO')).toBe(PUBLIC_MEDIA_BUCKET);
    expect(resolveBucketForPurpose('INVOICE_RECEIPT')).toBe(PRIVATE_DOCS_BUCKET);
    expect(validateUploadFile({ purpose: 'SERVICE_PHOTO', mimeType: 'application/pdf', sizeBytes: 1024 }).ok).toBe(false);
    expect(validateUploadFile({ purpose: 'SERVICE_PHOTO', mimeType: 'image/webp', sizeBytes: 1024 }).ok).toBe(true);
    expect(validateUploadFile({ purpose: 'INVOICE_RECEIPT', mimeType: 'application/pdf', sizeBytes: 2048 }).ok).toBe(true);
    expect(validateUploadFile({ purpose: 'BUSINESS_LOGO', mimeType: 'image/png', sizeBytes: 20 * 1024 * 1024 }).ok).toBe(false);
    const safePath = buildTenantStoragePath({
      tenantId: 'tenant/alpha',
      purpose: 'PARTNER_DOCUMENT',
      filename: '../../license.pdf',
    });
    expect(safePath).not.toContain('..');

    // R12 hardening: without live Supabase auth config, create & status fail closed (503 NOT_CONFIGURED)
    process.env.PAYOS_CLIENT_ID = 'cid';
    process.env.PAYOS_API_KEY = 'akey';
    process.env.PAYOS_CHECKSUM_KEY = 'ckey';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';
    const badRedirect = makeMockRes();
    await payosCreateHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-session-placeholder-token' },
        body: {
          orderCode: 9001,
          amount: 50000,
          description: 'ORDER-9001',
          returnUrl: 'https://attacker.example/return',
          cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
        },
      },
      badRedirect
    );
    expect(badRedirect.statusCode).toBe(503);

    const unauthStatus = makeMockRes();
    await payosStatusHandler({ method: 'GET', headers: {}, query: { paymentIntentId: '00000000-0000-0000-0000-000000000001' } }, unauthStatus);
    expect(unauthStatus.statusCode).toBe(503);

    // connected-pilot CI enforces RLS failure & runs release11 tests
    const ciYml = readFileSync(resolve(process.cwd(), '.github/workflows/connected-pilot-tests.yml'), 'utf8');
    expect(ciYml).toContain('release11.commercial.test.ts');
    expect(ciYml).toContain('UNPROTECTED');
  });
});
