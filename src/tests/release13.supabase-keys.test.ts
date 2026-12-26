import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import {
  isLegacyJwtKey,
  isNewOpaqueSupabaseKey,
  readRuntimeModeConfig,
  RELEASE13_MIGRATION,
} from '../config/runtimeMode';
import { SupabaseHttpTransport } from '../repositories/supabaseClientAdapter';
import { createPrivateSignedUrl } from '../services/storageService';
import {
  buildSupabaseAdminHeaders,
  generateServerOrderCode,
  getSupabaseAdminConfig,
  getSupabaseKeyDiagnostics,
} from '../../api/_lib/supabaseAdmin';
import { authenticateRequest } from '../../api/_lib/serverAuth';
import healthHandler from '../../api/health';
import setupDiagnosticsHandler from '../../api/admin/setup-diagnostics';
import refundHandler from '../../api/payments/payos/refund';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const ORDER_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INTENT_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeRes() {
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

describe('Release 13 — New Supabase API Keys, Durable Order Codes, Manual Refunds & Wizard V3', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function clearSupabaseEnv() {
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.VITE_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }

  it('holds version at 1.9.2 RC and verifies forward-only migration 0008 and pg_cron script', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    expect(RELEASE13_MIGRATION).toBe('202612230008_release13_supabase_keys_and_go_live');

    const m8 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230008_release13_supabase_keys_and_go_live.sql'),
      'utf8'
    );
    expect(m8).toContain('allocate_payos_order_code');
    expect(m8).toContain('payos_order_code_seq');
    expect(m8).toContain('MANUAL_PENDING_BANK');
    expect(m8).toContain('MANUAL_BANK_TRANSFER_ONLY');
    expect(m8).toContain('reconcile_payos_webhook_tx');
    expect(m8).toContain('expire_holds_worker_tx');
    expect(m8).toContain('UPDATE public.orders SET status = \'EXPIRED\'');
    expect(m8).not.toMatch(/\bDROP\s+TABLE\b/i);

    const pgCron = readFileSync(
      resolve(process.cwd(), 'supabase/cron/expire_holds_pg_cron.sql'),
      'utf8'
    );
    expect(pgCron).toContain('expire_holds_worker_tx');
    expect(pgCron).toContain('* * * * *');
  });

  it('prioritizes new Supabase publishable & secret keys and never sends sb_secret_* as Authorization Bearer', () => {
    clearSupabaseEnv();
    process.env.VITE_SUPABASE_URL = 'https://pilot-r13.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_new_key_1234567890';
    process.env.VITE_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.legacy_sig';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_new_server_key_1234567890';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.legacy_sig';

    expect(isNewOpaqueSupabaseKey('sb_publishable_abc')).toBe(true);
    expect(isNewOpaqueSupabaseKey('sb_secret_abc')).toBe(true);
    expect(isLegacyJwtKey('sb_secret_abc')).toBe(false);
    expect(isLegacyJwtKey('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.sig')).toBe(true);

    const cfg = getSupabaseAdminConfig();
    expect(cfg).not.toBeNull();
    expect(cfg!.publicKeySource).toBe('PUBLISHABLE');
    expect(cfg!.secretKeySource).toBe('SECRET');
    expect(cfg!.anonKey).toBe('sb_publishable_new_key_1234567890');
    expect(cfg!.serviceRoleKey).toBe('sb_secret_new_server_key_1234567890');

    // CRITICAL: opaque sb_secret_* MUST NOT appear in Authorization Bearer header
    const newHeaders = buildSupabaseAdminHeaders(cfg!, 'return=representation');
    expect(newHeaders.apikey).toBe('sb_secret_new_server_key_1234567890');
    expect(newHeaders.Authorization).toBeUndefined();
    expect(newHeaders.Prefer).toBe('return=representation');

    // Legacy JWT fallback sends BOTH apikey and Authorization Bearer
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    const legacyCfg = getSupabaseAdminConfig();
    expect(legacyCfg).not.toBeNull();
    expect(legacyCfg!.publicKeySource).toBe('LEGACY_ANON');
    expect(legacyCfg!.secretKeySource).toBe('LEGACY_SERVICE_ROLE');
    const legacyHeaders = buildSupabaseAdminHeaders(legacyCfg!);
    expect(legacyHeaders.apikey).toBe(process.env.SUPABASE_SERVICE_ROLE_KEY);
    expect(legacyHeaders.Authorization).toBe(`Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`);

    // Browser runtime validator blocks VITE_SUPABASE_SECRET_KEY and misassigned keys
    const leakedSecret = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'PRODUCTION',
      VITE_SUPABASE_URL: 'https://prod.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_valid_key_1234567890',
      VITE_SUPABASE_SECRET_KEY: 'sb_secret_never_public_1234567890',
      VITE_API_BASE_URL: 'https://ntrip-pro.vercel.app',
    });
    expect(leakedSecret.valid).toBe(false);
    expect(leakedSecret.errors.some((e) => e.includes('VITE_SUPABASE_SECRET_KEY'))).toBe(true);

    const swapped = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'CONNECTED_PILOT',
      VITE_SUPABASE_URL: 'https://pilot.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_wrong_slot_1234567890',
    });
    expect(swapped.valid).toBe(false);

    // Valid new publishable key works with SupabaseHttpTransport
    const validNew = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'CONNECTED_PILOT',
      VITE_SUPABASE_URL: 'https://pilot.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_valid_key_1234567890',
    });
    expect(validNew.valid).toBe(true);
    expect(validNew.supabaseKeySource).toBe('PUBLISHABLE');
    expect(new SupabaseHttpTransport(validNew).getKeySource()).toBe('PUBLISHABLE');

    // Legacy fallback works with warning
    const validLegacy = readRuntimeModeConfig({
      VITE_OPERATING_MODE: 'CONNECTED_PILOT',
      VITE_SUPABASE_URL: 'https://pilot.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-legacy-anon-key-1234567890',
    });
    expect(validLegacy.valid).toBe(true);
    expect(validLegacy.supabaseKeySource).toBe('LEGACY_ANON');
    expect(validLegacy.warnings.some((w) => w.includes('VITE_SUPABASE_PUBLISHABLE_KEY'))).toBe(true);
  });

  it('rejects sb_publishable_* and sb_secret_* keys passed as user Bearer tokens', async () => {
    clearSupabaseEnv();
    process.env.VITE_SUPABASE_URL = 'https://pilot-r13.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_valid_key_1234567890';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_valid_server_key_1234567890';

    const secretAsBearer = await authenticateRequest({
      authorization: 'Bearer sb_secret_valid_server_key_1234567890',
    });
    expect(secretAsBearer.ok).toBe(false);
    if (!secretAsBearer.ok) expect(secretAsBearer.status).toBe(401);

    const pubAsBearer = await authenticateRequest({
      authorization: 'Bearer sb_publishable_valid_key_1234567890',
    });
    expect(pubAsBearer.ok).toBe(false);
    if (!pubAsBearer.ok) expect(pubAsBearer.status).toBe(401);

    await expect(
      createPrivateSignedUrl({
        supabaseUrl: 'https://pilot-r13.supabase.co',
        anonKey: 'sb_publishable_valid_key_1234567890',
        accessToken: 'sb_secret_not_a_jwt_1234567890',
        objectPath: 'tenant-a/INVOICE_RECEIPT/inv.pdf',
      })
    ).rejects.toThrow(/JWT/i);
  });

  it('allocates durable unique order codes from PostgreSQL RPC and fails closed if RPC is missing', async () => {
    const cfg = {
      url: 'https://pilot-r13.supabase.co',
      anonKey: 'sb_publishable_valid_key_1234567890',
      serviceRoleKey: 'sb_secret_valid_server_key_1234567890',
    };

    const okFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toContain('/rest/v1/rpc/allocate_payos_order_code');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.apikey).toBe('sb_secret_valid_server_key_1234567890');
      expect(headers.Authorization).toBeUndefined();
      return new Response('100000042', { status: 200 });
    });
    const code = await generateServerOrderCode(cfg, okFetch as unknown as typeof fetch);
    expect(code).toBe(100000042);

    const failFetch = vi.fn(async () => new Response('Not Found', { status: 404 }));
    await expect(generateServerOrderCode(cfg, failFetch as unknown as typeof fetch)).rejects.toThrow(
      /ORDER_CODE_SEQUENCE_UNAVAILABLE/
    );
  });

  it('moves sensitive probes from public /api/health?probe=1 to PLATFORM_ADMIN /api/admin/setup-diagnostics without leaking secrets', async () => {
    clearSupabaseEnv();
    process.env.VITE_SUPABASE_URL = 'https://pilot-r13.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_valid_key_1234567890';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_valid_server_key_1234567890';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';

    // Public /api/health?probe=1 MUST be rejected with 401
    const pubProbe = makeRes();
    await healthHandler({ method: 'GET', query: { probe: '1' } }, pubProbe);
    expect(pubProbe.statusCode).toBe(401);

    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'admin@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'PLATFORM_ADMIN', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/auth/v1/health')) {
        expect(headers.apikey).toBe('sb_publishable_valid_key_1234567890');
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      if (u.includes('/rest/v1/schema_migrations')) {
        expect(headers.apikey).toBe('sb_secret_valid_server_key_1234567890');
        expect(headers.Authorization).toBeUndefined();
        return new Response(
          JSON.stringify([
            { version: '202612230001' },
            { version: '202612230002' },
            { version: '202612230003' },
            { version: '202612230004' },
            { version: '202612230005' },
            { version: '202612230006' },
            { version: '202612230007' },
            { version: '202612230008' },
            { version: '202612230009' },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/storage/v1/bucket')) {
        return new Response(
          JSON.stringify([{ id: 'ntrip-public-media' }, { id: 'ntrip-private-docs' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/setup_verification_runs')) {
        return new Response(JSON.stringify([{ id: 'run-uuid-1' }]), { status: 201 });
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const res = makeRes();
    await setupDiagnosticsHandler(
      { method: 'GET', headers: { authorization: 'Bearer valid-admin-jwt-token-1234567890' } },
      res
    );
    expect(res.statusCode).toBe(200);

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('sb_secret_valid_server_key_1234567890');
    expect(raw).not.toContain('sb_publishable_valid_key_1234567890');

    const body = res.body as {
      keySources: { publicKeySource: string; secretKeySource: string };
      checks: Array<{ id: number; key: string; status: string }>;
    };
    expect(body.keySources.publicKeySource).toBe('PUBLISHABLE');
    expect(body.keySources.secretKeySource).toBe('SECRET');
    expect(body.checks).toHaveLength(17);
    expect(body.checks.find((c) => c.key === 'database_migrations')?.status).toBe('VERIFIED');
    expect(body.checks.find((c) => c.key === 'authentication')?.status).toBe('VERIFIED');
    expect(body.checks.find((c) => c.key === 'storage')?.status).toBe('VERIFIED');
    expect(body.checks.find((c) => c.key === 'payos_connection')?.status).toBe('NOT_APPLICABLE');

    // Missing keys diagnostic lists exact env var names without values
    clearSupabaseEnv();
    const diag = getSupabaseKeyDiagnostics();
    expect(diag.missingEnvVars.some((v) => v.includes('VITE_SUPABASE_URL'))).toBe(true);
    expect(diag.missingEnvVars.some((v) => v.includes('VITE_SUPABASE_PUBLISHABLE_KEY'))).toBe(true);
    expect(diag.missingEnvVars.some((v) => v.includes('SUPABASE_SECRET_KEY'))).toBe(true);
  });

  it('records honest MANUAL_PENDING_BANK payOS refund requests and enforces tenant & amount caps', async () => {
    clearSupabaseEnv();
    process.env.VITE_SUPABASE_URL = 'https://pilot-r13.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_valid_key_1234567890';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_valid_server_key_1234567890';

    let memberTenant = TENANT_B;
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'finance@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: memberTenant, role_code: 'ACCOUNTANT', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/payment_intents')) {
        return new Response(
          JSON.stringify([
            {
              id: INTENT_A,
              tenant_id: TENANT_A,
              order_id: ORDER_A,
              status: 'PAID',
              currency: 'VND',
              paid_amount_minor: 500_000,
              provider_mode: 'PAYOS_LIVE',
            },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/payment_refunds')) {
        return new Response(JSON.stringify([{ id: 'ref-uuid-1', status: 'MANUAL_PENDING_BANK' }]), { status: 201 });
      }
      return new Response('{}', { status: 201 });
    }) as unknown as typeof fetch;

    // Cross-tenant refund denied (403)
    const cross = makeRes();
    await refundHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-jwt-token-1234567890' },
        body: { paymentIntentId: INTENT_A, idempotencyKey: 'ref-idem-001', reason: 'Customer cancelled booking' },
      },
      cross
    );
    expect(cross.statusCode).toBe(403);

    // Over-refund denied (400)
    memberTenant = TENANT_A;
    const over = makeRes();
    await refundHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-jwt-token-1234567890' },
        body: {
          paymentIntentId: INTENT_A,
          idempotencyKey: 'ref-idem-002',
          reason: 'Customer cancelled booking',
          amountMinor: 999_999,
        },
      },
      over
    );
    expect(over.statusCode).toBe(400);

    // Valid refund records MANUAL_PENDING_BANK without pretending auto-refund occurred
    const ok = makeRes();
    await refundHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-jwt-token-1234567890' },
        body: {
          paymentIntentId: INTENT_A,
          idempotencyKey: 'ref-idem-003',
          reason: 'Customer cancelled booking',
          amountMinor: 500_000,
        },
      },
      ok
    );
    expect(ok.statusCode).toBe(201);
    const body = ok.body as { status: string; providerCapability: string; realMoneyMoved: boolean };
    expect(body.status).toBe('MANUAL_PENDING_BANK');
    expect(body.providerCapability).toBe('MANUAL_BANK_TRANSFER_ONLY');
    expect(body.realMoneyMoved).toBe(false);
  });
});
