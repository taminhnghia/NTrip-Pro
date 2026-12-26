import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import { ALL_EXPECTED_MIGRATION_VERSIONS, ULTRA01_MIGRATION } from '../config/runtimeMode';
import {
  ALL_EMAIL_LOCALES,
  ALL_EMAIL_TEMPLATE_CODES,
  renderEmailTemplate,
} from '../../api/_lib/emailTemplates';
import { checkEndpointRateLimit } from '../../api/_lib/rateLimit';
import healthHandler from '../../api/health';
import setupDiagnosticsHandler from '../../api/admin/setup-diagnostics';
import ntripHandler from '../../api/ntrip/v1-2';
import refundHandler from '../../api/payments/payos/refund';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOOKING_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SERVICE_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const REFUND_A = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function makeRes() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: null as unknown,
    headers,
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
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

describe('Ultra Engineering Prompt 01 — Unified Ops, Security & Readiness', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function setupSupabaseEnv() {
    process.env.VITE_SUPABASE_URL = 'https://pilot-ultra01.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ultra01_key_123456';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_ultra01_key_123456';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';
  }

  it('holds version at 1.9.2 RC and audits forward-only migration 0009', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    expect(ULTRA01_MIGRATION).toBe('202612230009_ultra01_unified_ops_and_diagnostics');
    expect(ALL_EXPECTED_MIGRATION_VERSIONS).toHaveLength(9);

    const m9 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230009_ultra01_unified_ops_and_diagnostics.sql'),
      'utf8'
    );
    expect(m9).toContain('setup_verification_runs');
    expect(m9).toContain('FORCE ROW LEVEL SECURITY');
    expect(m9).toContain('payment_refunds_manual_evidence_check');
    expect(m9).toContain('complete_manual_refund_tx');
    expect(m9).toContain('create_booking_hold_v3_tx');
    expect(m9).not.toMatch(/\bDROP\s+TABLE\b/i);
  });

  it('keeps public /api/health minimal and rejects ?probe=1 without admin endpoint', async () => {
    setupSupabaseEnv();
    const res = makeRes();
    await healthHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(200);
    const body = res.body as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.version).toBe('1.9.2');
    expect(body).not.toHaveProperty('missingEnvVars');
    expect(body).not.toHaveProperty('keySources');

    const probeRes = makeRes();
    await healthHandler({ method: 'GET', query: { probe: '1' } }, probeRes);
    expect(probeRes.statusCode).toBe(401);
  });

  it('enforces PLATFORM_ADMIN gate and detects missing middle migration in setup-diagnostics', async () => {
    setupSupabaseEnv();

    // 401 when unauthenticated
    const unauth = makeRes();
    await setupDiagnosticsHandler({ method: 'GET', headers: {} }, unauth);
    expect(unauth.statusCode).toBe(401);

    let role = 'COMPANY_OWNER';
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'user@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: role, status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/auth/v1/health')) {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      if (u.includes('/rest/v1/schema_migrations')) {
        // Deliberately omit middle migration 202612230005 while keeping 0009!
        return new Response(
          JSON.stringify([
            { version: '202612230001' },
            { version: '202612230002' },
            { version: '202612230003' },
            { version: '202612230004' },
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
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    // 403 for non-PLATFORM_ADMIN
    const forbidden = makeRes();
    await setupDiagnosticsHandler(
      { method: 'GET', headers: { authorization: 'Bearer valid-staff-jwt-token-1234567890' } },
      forbidden
    );
    expect(forbidden.statusCode).toBe(403);

    // 200 for PLATFORM_ADMIN — MUST flag missing middle migration 202612230005 as ERROR
    role = 'PLATFORM_ADMIN';
    const adminRes = makeRes();
    await setupDiagnosticsHandler(
      { method: 'GET', headers: { authorization: 'Bearer valid-admin-jwt-token-1234567890' } },
      adminRes
    );
    expect(adminRes.statusCode).toBe(200);
    const body = adminRes.body as {
      missingMigrations: string[];
      checks: Array<{ key: string; status: string }>;
    };
    expect(body.checks).toHaveLength(17);
    expect(body.missingMigrations).toEqual(['202612230005']);
    expect(body.checks.find((c) => c.key === 'database_migrations')?.status).toBe('ERROR');
  });

  it('filters catalog to published/ACTIVE only, paginates, and sanitizes search query', async () => {
    setupSupabaseEnv();
    let capturedUrl = '';
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(JSON.stringify([{ id: SERVICE_A, name: 'Harbor Cruise' }]), { status: 200 });
    }) as unknown as typeof fetch;

    const res = makeRes();
    await ntripHandler(
      {
        method: 'GET',
        headers: { 'x-forwarded-for': '198.51.100.10' },
        query: {
          action: 'catalog',
          q: 'Harbor),or(id.eq.*%',
          limit: '10',
          offset: '5',
        },
      },
      res
    );
    expect(res.statusCode).toBe(200);
    expect(capturedUrl).toContain('venues.published=eq.true');
    expect(capturedUrl).toContain('organizations.status=eq.ACTIVE');
    expect(capturedUrl).toContain('limit=10');
    expect(capturedUrl).toContain('offset=5');
    expect(capturedUrl).not.toContain('),or(');
    expect(capturedUrl).not.toContain('%25');
  });

  it('returns honest 502 DB_ERROR instead of silent empty-200 on booking-status and payment-status failures', async () => {
    setupSupabaseEnv();
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'guest@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'PLATFORM_ADMIN', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/booking_groups')) {
        return new Response(
          JSON.stringify([
            {
              id: BOOKING_A,
              tenant_id: TENANT_A,
              customer_id: null,
              booking_number: 'NT-001',
              status: 'CONFIRMED',
              currency: 'VND',
              net_total_minor: 500000,
              hold_expires_at: null,
            },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/booking_vouchers') || u.includes('/rest/v1/payment_intents')) {
        return new Response('Internal DB Error', { status: 500 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const bRes = makeRes();
    await ntripHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-forwarded-for': '198.51.100.11' },
        query: { action: 'booking-status', bookingId: BOOKING_A },
      },
      bRes
    );
    expect(bRes.statusCode).toBe(502);
    expect((bRes.body as { code: string }).code).toBe('DB_ERROR');

    const pRes = makeRes();
    await ntripHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-forwarded-for': '198.51.100.11' },
        query: { action: 'payment-status', bookingId: BOOKING_A },
      },
      pRes
    );
    expect(pRes.statusCode).toBe(502);
    expect((pRes.body as { code: string }).code).toBe('DB_ERROR');
  });

  it('computes server-authoritative quote and delegates booking-initiate to atomic RPC', async () => {
    setupSupabaseEnv();
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'guest@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response('[]', { status: 200 });
      }
      if (u.includes('/rest/v1/services')) {
        return new Response(
          JSON.stringify([{ id: SERVICE_A, base_price_minor: 250000, currency: 'VND' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/rpc/create_booking_hold_v3_tx')) {
        return new Response(
          JSON.stringify({ ok: true, duplicate: false, bookingId: BOOKING_A, status: 'HELD' }),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const qRes = makeRes();
    await ntripHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.12' },
        query: { action: 'quote' },
        body: { serviceId: SERVICE_A, quantity: 3 },
      },
      qRes
    );
    expect(qRes.statusCode).toBe(200);
    expect((qRes.body as { quote: { netTotalMinor: number } }).quote.netTotalMinor).toBe(750000);

    const hRes = makeRes();
    await ntripHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-forwarded-for': '198.51.100.12' },
        query: { action: 'booking-initiate' },
        body: {
          serviceId: SERVICE_A,
          slotStart: '2026-12-27T08:00:00.000Z',
          slotEnd: '2026-12-27T10:00:00.000Z',
          quantity: 2,
          idempotencyKey: 'idem-ultra01-001',
        },
      },
      hRes
    );
    expect(hRes.statusCode).toBe(201);
  });

  it('enforces verified bank refundReference on PATCH /api/payments/payos/refund', async () => {
    setupSupabaseEnv();
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'acc@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'ACCOUNTANT', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/payment_refunds')) {
        return new Response(
          JSON.stringify([{ id: REFUND_A, tenant_id: TENANT_A, status: 'MANUAL_PENDING_BANK' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/rpc/complete_manual_refund_tx')) {
        return new Response(
          JSON.stringify({ ok: true, status: 'MANUAL_REFUNDED', refund_reference: 'VCB-20261226-991' }),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const badRes = makeRes();
    await refundHandler(
      {
        method: 'PATCH',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890' },
        body: { refundId: REFUND_A, refundReference: 'x' },
      },
      badRes
    );
    expect(badRes.statusCode).toBe(400);
    expect((badRes.body as { code: string }).code).toBe('REFUND_EVIDENCE_REQUIRED');

    const okRes = makeRes();
    await refundHandler(
      {
        method: 'PATCH',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890' },
        body: { refundId: REFUND_A, refundReference: 'VCB-20261226-991' },
      },
      okRes
    );
    expect(okRes.statusCode).toBe(200);
    expect((okRes.body as { status: string }).status).toBe('MANUAL_REFUNDED');
  });

  it('renders all 13 email templates across all 4 locales (vi, en, zh, ja) and rate-limits repeated hits', () => {
    expect(ALL_EMAIL_TEMPLATE_CODES).toHaveLength(13);
    expect(ALL_EMAIL_LOCALES).toEqual(['vi', 'en', 'zh', 'ja']);
    for (const code of ALL_EMAIL_TEMPLATE_CODES) {
      for (const locale of ALL_EMAIL_LOCALES) {
        const rendered = renderEmailTemplate(code, locale, {
          ref: 'NT-2026-001',
          voucher: 'VCH-7788',
          status: 'MANUAL_REFUNDED',
        });
        expect(rendered.subject.length).toBeGreaterThan(3);
        expect(rendered.body.length).toBeGreaterThan(5);
      }
    }

    const r1 = checkEndpointRateLimit('ultra01-unit-bucket', { 'x-real-ip': '203.0.113.5' }, { maxRequests: 2, windowMs: 60_000 });
    const r2 = checkEndpointRateLimit('ultra01-unit-bucket', { 'x-real-ip': '203.0.113.5' }, { maxRequests: 2, windowMs: 60_000 });
    const r3 = checkEndpointRateLimit('ultra01-unit-bucket', { 'x-real-ip': '203.0.113.5' }, { maxRequests: 2, windowMs: 60_000 });
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});
