import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHmac } from 'node:crypto';
import { APP_CONFIG } from '../config/app';
import { buildStructuredLogEntry, redactLogValue } from '../../api/_lib/structuredLogger';
import { isSafePublicWebhookUrl, runOperationalWorkers, signOutboundWebhook } from '../../api/cron/operations';
import healthHandler from '../../api/health';
import payosCreateHandler from '../../api/payments/payos/create';
import payosStatusHandler from '../../api/payments/payos/status';
import payosWebhookHandler from '../../api/payments/payos/webhook';
import emailHandler from '../../api/notifications/email';
import { computePayOsWebhookSignature } from '../services/payosServerService';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOOKING_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ORDER_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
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

describe('NTrip Pro V1.9.0 Release Candidate — Hardening, Security & Readiness Suite', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function setupServerEnv() {
    process.env.VITE_SUPABASE_URL = 'https://pilot-v190.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_v190_key_1234567890';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_v190_key_1234567890';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';
    process.env.PAYOS_CLIENT_ID = 'client-id-test';
    process.env.PAYOS_API_KEY = 'api-key-test';
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret-key-test-123456';
    process.env.RESEND_API_KEY = 're_test_1234567890';
    process.env.EMAIL_FROM = 'no-reply@ntrippro.example';
    process.env.OPERATING_MODE = 'PRODUCTION';
  }

  it('pins package.json, APP_CONFIG, /api/health, and HSTS header for V1.9.0 RC', async () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe('1.9.2');
    expect(APP_CONFIG.version).toBe('1.9.2');

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    const hsts = vercel.headers[0]?.headers.find((h) => h.key === 'Strict-Transport-Security');
    expect(hsts?.value).toContain('max-age=31536000');

    const res = makeRes();
    await healthHandler({ method: 'GET', headers: { 'x-real-ip': '203.0.113.90' } }, res);
    expect(res.statusCode).toBe(200);
    const body = res.body as { version: string; services: Record<string, string> };
    expect(body.version).toBe('1.9.2');
    expect(body.services.mapProvider).toBe('NOT_VERIFIED');
  });

  it('blocks SSRF webhook targets and signs outbound outbox webhooks with HMAC-SHA256', async () => {
    expect(isSafePublicWebhookUrl('http://ntrip.example.com/hook')).toBe(false);
    expect(isSafePublicWebhookUrl('https://localhost:3000/hook')).toBe(false);
    expect(isSafePublicWebhookUrl('https://127.0.0.1/hook')).toBe(false);
    expect(isSafePublicWebhookUrl('https://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isSafePublicWebhookUrl('https://10.0.0.8/internal')).toBe(false);
    expect(isSafePublicWebhookUrl('https://172.16.0.5/internal')).toBe(false);
    expect(isSafePublicWebhookUrl('https://192.168.1.1/router')).toBe(false);
    expect(isSafePublicWebhookUrl('https://api.ntrip.vn/webhooks/pro')).toBe(true);

    const body = JSON.stringify({ eventId: 'evt-1', eventType: 'BOOKING_CONFIRMED' });
    const ts = '1766700000';
    const sig = signOutboundWebhook(body, ts, 'signing-secret-v190');
    expect(sig).toBe(createHmac('sha256', 'signing-secret-v190').update(`${ts}.${body}`).digest('hex'));

    // Unsafe target is rejected without calling fetch
    process.env.NTRIP_WEBHOOK_URL = 'https://169.254.169.254/latest/meta-data/';
    process.env.NTRIP_API_SIGNING_SECRET = 'signing-secret-v190';
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      expect(u).not.toContain('169.254.169.254');
      if (u.includes('expire_holds_worker_tx')) {
        return new Response(JSON.stringify({ ok: true, released_count: 0 }), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    });
    const res = await runOperationalWorkers(
      { url: 'https://pilot-v190.supabase.co', anonKey: 'sb_publishable_x', serviceRoleKey: 'sb_secret_x' },
      mockFetch as unknown as typeof fetch
    );
    expect(res.errors).toContain('process_outbox:INVALID_WEBHOOK_TARGET');
    expect(warnSpy).toHaveBeenCalled();

    // Safe target receives HMAC signature & timestamp headers
    process.env.NTRIP_WEBHOOK_URL = 'https://api.ntrip.vn/webhooks/pro';
    let capturedHeaders: Record<string, string> = {};
    const signedFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('expire_holds_worker_tx')) {
        return new Response(JSON.stringify({ ok: true, released_count: 0 }), { status: 200 });
      }
      if (u.includes('integration_outbox_events') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify([{ id: 'ob-1', event_id: 'evt-1', event_type: 'BOOKING_CONFIRMED', payload: { ok: true }, attempts: 0 }]),
          { status: 200 }
        );
      }
      if (u.startsWith('https://api.ntrip.vn/')) {
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
        return new Response('{}', { status: 200 });
      }
      return new Response('[]', { status: 200 });
    });
    await runOperationalWorkers(
      { url: 'https://pilot-v190.supabase.co', anonKey: 'sb_publishable_x', serviceRoleKey: 'sb_secret_x' },
      signedFetch as unknown as typeof fetch
    );
    expect(capturedHeaders['x-ntrip-signature']).toMatch(/^[a-f0-9]{64}$/);
    expect(capturedHeaders['x-ntrip-timestamp']).toMatch(/^\d+$/);
  });

  it('fails closed in payOS create when paid-balance lookup errors (prevents double charge)', async () => {
    setupServerEnv();
    // Exercise the authorized commercial path with mocked fetch only; the separate
    // regression test covers the disabled/pilot live-payment gate.
    process.env.PAYOS_LIVE_ENABLED = 'true';
    process.env.PAYOS_LIVE_TEST_ONLY = 'false';
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_A, email: 'guest@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_A, role_code: 'COMPANY_OWNER', status: 'ACTIVE' }]),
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
              booking_number: 'NT-V190',
              status: 'HELD',
              currency: 'VND',
              net_total_minor: 500_000,
              deposit_required_minor: 200_000,
              hold_expires_at: new Date(Date.now() + 600_000).toISOString(),
            },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/orders')) {
        return new Response(JSON.stringify([{ id: ORDER_A, net_total_minor: 500_000, status: 'PENDING_PAYMENT' }]), { status: 200 });
      }
      if (u.includes('idempotency_key=eq.')) {
        return new Response('[]', { status: 200 });
      }
      if (u.includes('status=in.(PAID,PARTIALLY_PAID)')) {
        return new Response('DB Error', { status: 500 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const res = makeRes();
    await payosCreateHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '203.0.113.91' },
        body: {
          bookingId: BOOKING_A,
          intentType: 'FULL_PAYMENT',
          idempotencyKey: 'pay-v190-idem-001',
          returnUrl: 'https://ntrip-pro.vercel.app/vi/checkout/return',
          cancelUrl: 'https://ntrip-pro.vercel.app/vi/checkout/cancel',
          locale: 'vi',
        },
      },
      res
    );
    expect(res.statusCode).toBe(502);
    expect((res.body as { code: string }).code).toBe('DB_ERROR');
  });

  it('rejects settled non-probe payOS webhooks with zero or negative amount', async () => {
    setupServerEnv();
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify([{ id: 'wh-evt-1' }]), { status: 201 })
    ) as unknown as typeof fetch;

    const data = {
      orderCode: 900001,
      amount: 0,
      description: 'NT-V190',
      currency: 'VND',
      code: '00',
      paymentLinkId: 'plink-zero',
      reference: 'ref-zero-001',
    };
    const signature = computePayOsWebhookSignature(data, process.env.PAYOS_CHECKSUM_KEY!);
    const res = makeRes();
    await payosWebhookHandler(
      {
        method: 'POST',
        headers: { 'x-real-ip': '203.0.113.92' },
        body: { code: '00', desc: 'success', success: true, data, signature },
      },
      res
    );
    expect(res.statusCode).toBe(400);
    expect((res.body as { code: string }).code).toBe('INVALID_AMOUNT');
  });

  it('returns 502 on status DB error and fails closed before sending unlogged emails', async () => {
    setupServerEnv();
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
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
      if (u.includes('/rest/v1/payment_intents')) {
        return new Response('DB Error', { status: 500 });
      }
      if (u.includes('/rest/v1/notification_deliveries') && init?.method === 'POST') {
        return new Response('DB Error', { status: 500 });
      }
      if (u.includes('api.resend.com')) {
        throw new Error('Resend MUST NOT be called when delivery row cannot be persisted');
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const statusRes = makeRes();
    await payosStatusHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '203.0.113.93' },
        query: { paymentIntentId: INTENT_A },
      },
      statusRes
    );
    expect(statusRes.statusCode).toBe(502);
    expect((statusRes.body as { code: string }).code).toBe('DB_ERROR');

    const emailRes = makeRes();
    await emailHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt-token-1234567890', 'x-real-ip': '203.0.113.94' },
        body: {
          tenantId: TENANT_A,
          idempotencyKey: 'email-v190-001',
          to: 'guest@example.com',
          locale: 'vi',
          template: 'booking_confirmation',
          templateVars: { ref: 'NT-V190' },
        },
      },
      emailRes
    );
    expect(emailRes.statusCode).toBe(502);
    expect((emailRes.body as { code: string }).code).toBe('DB_ERROR');
  });

  it('redacts secrets, opaque keys, JWTs, and emails in structured logger and escapes map HTML attributes', () => {
    const entry = buildStructuredLogEntry('info', 'test.event', {
      apiKey: 'secret-value-123',
      note: 'User guest@example.com sent sb_secret_abc123def456',
      token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature',
    });
    const raw = JSON.stringify(entry);
    expect(raw).not.toContain('secret-value-123');
    expect(raw).not.toContain('sb_secret_abc123def456');
    expect(raw).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(raw).not.toContain('guest@example.com');
    expect(redactLogValue('hello@domain.com')).toBe('he***@domain.com');

    const mapSource = readFileSync(
      resolve(process.cwd(), 'src/components/marketplace/SmartDiscoveryMap.tsx'),
      'utf8'
    );
    expect(mapSource).toContain("replace(/</g, '&lt;')");
    expect(mapSource).toContain("replace(/>/g, '&gt;')");
    expect(mapSource).toContain("replace(/'/g, '&#39;')");
  });
});
