import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import healthHandler from '../../api/health';
import payosStatusHandler from '../../api/payments/payos/status';
import payosWebhookHandler from '../../api/payments/payos/webhook';
import emailHandler from '../../api/notifications/email';
import { computePayOsWebhookSignature } from '../services/payosServerService';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOOKING_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INTENT_A = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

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

describe('NTrip Pro V1.9.2 Commercial Release Candidate — Final QA Regression Suite', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function setupSupabaseAndPayos() {
    process.env.VITE_SUPABASE_URL = 'https://pilot-v192.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_v192_key_1234567890';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_v192_key_1234567890';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';
    process.env.PAYOS_CLIENT_ID = 'client-v192';
    process.env.PAYOS_API_KEY = 'api-v192';
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-v192-secret-123456';
  }

  it('aligns version 1.9.2 across config, /api/health, setup wizard, and /admin/setup routing', async () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe('1.9.2');
    expect(APP_CONFIG.version).toBe('1.9.2');

    const wizardSrc = readFileSync(
      resolve(process.cwd(), 'src/pages/admin/SystemSetupWizardPage.tsx'),
      'utf8'
    );
    expect(wizardSrc).not.toContain('HOLD 1.8.0');
    expect(wizardSrc).not.toContain('từ 1.8.0 lên 2.0.0');
    expect(wizardSrc).toContain('1.9.2');

    const diagSrc = readFileSync(resolve(process.cwd(), 'api/admin/setup-diagnostics.ts'), 'utf8');
    expect(diagSrc).toContain('${APP_CONFIG.version} Commercial Release Candidate');

    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('path="/admin/setup"');
    expect(appSrc).toMatch(/\/admin\/setup".*PlatformAdminGuard.*SystemSetupWizardPage/);

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      rewrites: Array<{ source: string; destination: string }>;
    };
    expect(vercel.rewrites.some((r) => r.source === '/admin/:path*' && r.destination === '/index.html')).toBe(true);
  });

  it('/api/health respects server-only OPERATING_MODE override before VITE_OPERATING_MODE', async () => {
    process.env.OPERATING_MODE = 'CONNECTED_PILOT';
    process.env.VITE_OPERATING_MODE = 'DEMO';

    const res = makeRes();
    await healthHandler({ method: 'GET', headers: { 'x-real-ip': '198.51.100.10' } }, res);
    expect(res.statusCode).toBe(200);
    const body = res.body as { version: string; mode: string; services: Record<string, string> };
    expect(body.version).toBe('1.9.2');
    expect(body.mode).toBe('CONNECTED_PILOT');
    expect(body.services.mapProvider).toBe('NOT_VERIFIED');
  });

  it('returns 502 DB_ERROR on payOS status POST cancel DB error and GET ownership lookup DB error', async () => {
    setupSupabaseAndPayos();

    // 1. POST cancel when payment_intents query returns 500 -> 502 DB_ERROR (never 404)
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'owner@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'COMPANY_OWNER', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/payment_intents')) {
        return new Response('DB Error', { status: 500 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const cancelRes = makeRes();
    await payosStatusHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '198.51.100.11' },
        body: { paymentIntentId: INTENT_A, cancellationReason: 'Guest requested cancel' },
      },
      cancelRes
    );
    expect(cancelRes.statusCode).toBe(502);
    expect((cancelRes.body as { code: string }).code).toBe('DB_ERROR');

    // 2. GET when booking_groups ownership query returns 500 -> 502 DB_ERROR (never 403)
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'guest@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response('[]', { status: 200 });
      }
      if (u.includes('/rest/v1/payment_intents')) {
        return new Response(
          JSON.stringify([
            {
              id: INTENT_A,
              tenant_id: TENANT_A,
              booking_group_id: BOOKING_A,
              provider_order_code: 900123,
              provider_payment_link_id: 'plink-123',
              status: 'AWAITING_PAYMENT',
              amount_minor: 500_000,
              paid_amount_minor: 0,
              currency: 'VND',
            },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/booking_groups')) {
        return new Response('DB Error', { status: 500 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const getRes = makeRes();
    await payosStatusHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '198.51.100.12' },
        query: { paymentIntentId: INTENT_A },
      },
      getRes
    );
    expect(getRes.statusCode).toBe(502);
    expect((getRes.body as { code: string }).code).toBe('DB_ERROR');
  });

  it('patches payos_webhook_events processing_status to INVALID_AMOUNT on zero settled webhook', async () => {
    setupSupabaseAndPayos();
    let patchedStatus: string | undefined;

    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/rest/v1/payos_webhook_events') && init?.method === 'POST') {
        return new Response(JSON.stringify([{ id: 'wh-evt-invalid' }]), { status: 201 });
      }
      if (u.includes('/rest/v1/payos_webhook_events') && init?.method === 'PATCH') {
        const parsed = JSON.parse(String(init.body ?? '{}')) as { processing_status?: string };
        patchedStatus = parsed.processing_status;
        return new Response(null, { status: 204 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const data = {
      orderCode: 900777,
      amount: 0,
      description: 'NT-V192',
      currency: 'VND',
      code: '00',
      paymentLinkId: 'plink-zero-v192',
      reference: 'ref-zero-v192',
    };
    const signature = computePayOsWebhookSignature(data, process.env.PAYOS_CHECKSUM_KEY!);
    const res = makeRes();
    await payosWebhookHandler(
      {
        method: 'POST',
        headers: { 'x-real-ip': '198.51.100.13' },
        body: { code: '00', desc: 'success', success: true, data, signature },
      },
      res
    );
    expect(res.statusCode).toBe(400);
    expect((res.body as { code: string }).code).toBe('INVALID_AMOUNT');
    expect(patchedStatus).toBe('INVALID_AMOUNT');
  });

  it('simulates email safely in DEMO when Resend is unset and fails closed 503 in PRODUCTION', async () => {
    setupSupabaseAndPayos();
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;

    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'admin@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'COMPANY_OWNER', status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('api.resend.com')) {
        throw new Error('Resend MUST NOT be called in DEMO simulation');
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    process.env.OPERATING_MODE = 'DEMO';
    const demoRes = makeRes();
    await emailHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '198.51.100.14' },
        body: {
          tenantId: TENANT_A,
          idempotencyKey: 'demo-email-v192-01',
          to: 'guest@example.com',
          locale: 'vi',
          template: 'booking_confirmation',
          templateVars: { ref: 'NT-V192' },
        },
      },
      demoRes
    );
    expect(demoRes.statusCode).toBe(200);
    const demoBody = demoRes.body as { ok: boolean; simulated: boolean; provider: string; recipientMasked: string };
    expect(demoBody.ok).toBe(true);
    expect(demoBody.simulated).toBe(true);
    expect(demoBody.provider).toBe('DEMO_SIMULATED');
    expect(demoBody.recipientMasked).toBe('gu***@example.com');

    process.env.OPERATING_MODE = 'PRODUCTION';
    const prodRes = makeRes();
    await emailHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '198.51.100.15' },
        body: {
          tenantId: TENANT_A,
          idempotencyKey: 'prod-email-v192-01',
          to: 'guest@example.com',
          locale: 'vi',
          template: 'booking_confirmation',
          templateVars: { ref: 'NT-V192' },
        },
      },
      prodRes
    );
    expect(prodRes.statusCode).toBe(503);
    expect((prodRes.body as { code: string }).code).toBe('NOT_CONFIGURED');
  });
});
