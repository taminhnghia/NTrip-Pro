import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import { RELEASE12_MIGRATION } from '../config/runtimeMode';
import { computePayOsWebhookSignature } from '../services/payosServerService';
import { authenticateRequest } from '../../api/_lib/serverAuth';
import payosCreateHandler from '../../api/payments/payos/create';
import payosStatusHandler from '../../api/payments/payos/status';
import payosWebhookHandler from '../../api/payments/payos/webhook';
import emailHandler from '../../api/notifications/email';
import cronHandler, { runOperationalWorkers } from '../../api/cron/operations';
import ntripV12Handler from '../../api/ntrip/v1-2';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const BOOKING_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORDER_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INTENT_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const USER_B = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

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

describe('Release 12 — Final Security Hotfix, Auth Middleware, payOS Reconciliation & Real Workers', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function setLiveEnv() {
    process.env.VITE_SUPABASE_URL = 'https://prod-test.supabase.co';
    process.env.VITE_SUPABASE_ANON_KEY = 'anon-key-placeholder-1234567890';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv-key-placeholder-1234567890';
    process.env.PAYOS_CLIENT_ID = 'payos-cid';
    process.env.PAYOS_API_KEY = 'payos-api';
    process.env.PAYOS_CHECKSUM_KEY = 'payos-checksum-secret-r12';
    process.env.APP_URL = 'https://ntrip-pro.vercel.app';
    process.env.CRON_SECRET = 'cron-secret-r12';
    process.env.RESEND_API_KEY = 'resend-secret-r12';
    process.env.EMAIL_FROM = 'no-reply@ntrippro.example';
  }

  it('holds version at 1.9.2 RC and registers corrective migration 0007', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    expect(RELEASE12_MIGRATION).toBe('202612230007_release12_security_and_workers');
    const m7 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230007_release12_security_and_workers.sql'),
      'utf8'
    );
    expect(m7).toContain('reconcile_payos_webhook_tx');
    expect(m7).toContain('expire_holds_worker_tx');
    expect(m7).toContain('booking_vouchers');
    expect(m7).toContain('FROM PUBLIC, anon, authenticated');
    expect(m7).toContain('TO service_role');
    expect(m7).toContain('LATE_PAYMENT_EXCEPTION');
    expect(m7).not.toMatch(/\bDROP\s+TABLE\b/i);
  });

  it('rejects fabricated, expired, and suspended Bearer tokens via real Supabase Auth check', async () => {
    setLiveEnv();

    // Fabricated / expired token rejected by GoTrue with 401
    globalThis.fetch = vi.fn(async () => new Response('Unauthorized', { status: 401 })) as unknown as typeof fetch;
    const fakeRes = await authenticateRequest({ authorization: 'Bearer fabricated.jwt.token.value.12345' });
    expect(fakeRes.ok).toBe(false);
    if (!fakeRes.ok) {
      expect(fakeRes.status).toBe(401);
      expect(fakeRes.code).toBe('TOKEN_INVALID_OR_EXPIRED');
    }

    // Suspended account rejected with 401
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(
          JSON.stringify({ id: USER_B, email: 'banned@example.com', banned_until: '2099-01-01T00:00:00Z' }),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;
    const bannedRes = await authenticateRequest({ authorization: 'Bearer valid-looking-token-1234567890' });
    expect(bannedRes.ok).toBe(false);
    if (!bannedRes.ok) {
      expect(bannedRes.status).toBe(401);
    }
  });

  it('rejects client-submitted payment amounts, tenantIds, missing APP_URL, and cross-tenant booking access', async () => {
    setLiveEnv();
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_B, email: 'tenantb@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: TENANT_B, role_code: 'COMPANY_OWNER', status: 'ACTIVE' }]),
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
              booking_number: 'BK-A-001',
              status: 'HELD',
              currency: 'VND',
              net_total_minor: 1_500_000,
              deposit_required_minor: 500_000,
              hold_expires_at: '2099-01-01T00:00:00Z',
            },
          ]),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    // 1. Client amount manipulation rejected by strict Zod schema
    const tamperRes = makeRes();
    await payosCreateHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-b-token-1234567890' },
        body: {
          bookingId: BOOKING_A,
          amount: 1000, // tampered!
          intentType: 'FULL_PAYMENT',
          idempotencyKey: 'idem-tamper-r12',
          returnUrl: 'https://ntrip-pro.vercel.app/vi/account',
          cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
        },
      },
      tamperRes
    );
    expect(tamperRes.statusCode).toBe(400);

    // 2. Cross-tenant booking payment attempt rejected with 403
    const crossTenantRes = makeRes();
    await payosCreateHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-b-token-1234567890' },
        body: {
          bookingId: BOOKING_A,
          intentType: 'FULL_PAYMENT',
          idempotencyKey: 'idem-cross-r12',
          returnUrl: 'https://ntrip-pro.vercel.app/vi/account',
          cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
        },
      },
      crossTenantRes
    );
    expect(crossTenantRes.statusCode).toBe(403);

    // 3. Missing APP_URL fails closed with 503
    delete process.env.APP_URL;
    delete process.env.VITE_PUBLIC_APP_URL;
    const noOriginRes = makeRes();
    await payosCreateHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-b-token-1234567890' },
        body: {
          bookingId: BOOKING_A,
          intentType: 'FULL_PAYMENT',
          idempotencyKey: 'idem-noorigin-r12',
          returnUrl: 'https://ntrip-pro.vercel.app/vi/account',
          cancelUrl: 'https://ntrip-pro.vercel.app/vi/universal-cart',
        },
      },
      noOriginRes
    );
    expect(noOriginRes.statusCode).toBe(503);
  });

  it('requires explicit production live payment opt-in before any write or gateway request', async () => {
    setLiveEnv();
    process.env.OPERATING_MODE = 'CONNECTED_PILOT';
    process.env.PAYOS_LIVE_ENABLED = 'true';
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push(`${init?.method ?? 'GET'} ${u}`);
      if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: USER_B }), {status:200});
      if (u.includes('/rest/v1/organization_memberships')) return new Response(JSON.stringify([{ tenant_id: TENANT_A, role_code: 'PLATFORM_ADMIN', status: 'ACTIVE' }]), {status:200});
      if (u.includes('/rest/v1/booking_groups')) return new Response(JSON.stringify([{ id: BOOKING_A, tenant_id: TENANT_A, currency: 'VND', status:'HELD' }]), {status:200});
      throw new Error('Unexpected write or gateway request');
    }) as unknown as typeof fetch;
    const req = { method:'POST', headers:{ authorization:'Bearer valid-admin-token-1234567890' }, body:{ bookingId:BOOKING_A, idempotencyKey:'idem-live-gate-001', returnUrl:'https://ntrip-pro.vercel.app/vi/account', cancelUrl:'https://ntrip-pro.vercel.app/vi/account' } };
    const pilot = makeRes();
    await payosCreateHandler(req,pilot);
    expect(pilot.statusCode).toBe(503);
    expect(pilot.body).toMatchObject({code:'LIVE_PAYMENTS_DISABLED'});
    process.env.OPERATING_MODE = 'PRODUCTION';
    delete process.env.PAYOS_LIVE_ENABLED;
    const disabled = makeRes();
    await payosCreateHandler(req,disabled);
    expect(disabled.statusCode).toBe(503);
    expect(disabled.body).toMatchObject({code:'LIVE_PAYMENTS_DISABLED'});
    expect(calls.every(call => call.startsWith('GET ') && call.includes('supabase.co'))).toBe(true);
  });

  it('blocks cross-tenant payment lookup, unauthorized cancellation, and cancelling already-PAID intents', async () => {
    setLiveEnv();
    let activeIntentStatus = 'AWAITING_PAYMENT';
    let memberRole = 'COMPANY_OWNER';
    let memberTenant = TENANT_B;

    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_B, email: 'actor@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(
          JSON.stringify([{ tenant_id: memberTenant, role_code: memberRole, status: 'ACTIVE' }]),
          { status: 200 }
        );
      }
      if (u.includes('/rest/v1/payment_intents')) {
        return new Response(
          JSON.stringify([
            {
              id: INTENT_A,
              tenant_id: TENANT_A,
              booking_group_id: BOOKING_A,
              provider_order_code: 10000001,
              provider_payment_link_id: 'pl-a',
              status: activeIntentStatus,
              amount_minor: 500_000,
              paid_amount_minor: 0,
              currency: 'VND',
            },
          ]),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    // Cross-tenant GET denied (403)
    const crossGet = makeRes();
    await payosStatusHandler(
      { method: 'GET', headers: { authorization: 'Bearer valid-token-1234567890' }, query: { paymentIntentId: INTENT_A } },
      crossGet
    );
    expect(crossGet.statusCode).toBe(403);

    // Unauthorized role cancellation denied (403)
    memberTenant = TENANT_A;
    memberRole = 'SERVICE_EMPLOYEE';
    const unauthCancel = makeRes();
    await payosStatusHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-token-1234567890' },
        body: { paymentIntentId: INTENT_A, cancellationReason: 'Attempted unauthorized cancel' },
      },
      unauthCancel
    );
    expect(unauthCancel.statusCode).toBe(403);

    // Cancelling already-PAID intent denied (409)
    memberRole = 'COMPANY_OWNER';
    activeIntentStatus = 'PAID';
    const paidCancel = makeRes();
    await payosStatusHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-token-1234567890' },
        body: { paymentIntentId: INTENT_A, cancellationReason: 'Cannot cancel settled payment' },
      },
      paidCancel
    );
    expect(paidCancel.statusCode).toBe(409);
  });

  it('enforces durable webhook persistence, probe handling, duplicate suppression, and DB-failure 500/503 responses', async () => {
    setLiveEnv();
    const webhookData = {
      orderCode: 100000001,
      amount: 500000,
      currency: 'VND',
      code: '00',
      paymentLinkId: 'pl-live-001',
      reference: 'FT-R12-001',
    };
    const signedBody = {
      code: '00',
      desc: 'success',
      data: webhookData,
      signature: computePayOsWebhookSignature(webhookData, process.env.PAYOS_CHECKSUM_KEY!),
    };

    // 1. DB insert failure returns 500 (never silently acknowledges!)
    globalThis.fetch = vi.fn(async () => new Response('DB Error', { status: 500 })) as unknown as typeof fetch;
    const failRes = makeRes();
    await payosWebhookHandler({ method: 'POST', body: signedBody }, failRes);
    expect(failRes.statusCode).toBe(500);

    // 2. Duplicate webhook (409 unique key) returns 200 duplicate:true without re-running reconciliation
    globalThis.fetch = vi.fn(async () => new Response('Conflict', { status: 409 })) as unknown as typeof fetch;
    const dupRes = makeRes();
    await payosWebhookHandler({ method: 'POST', body: signedBody }, dupRes);
    expect(dupRes.statusCode).toBe(200);
    expect((dupRes.body as { duplicate?: boolean }).duplicate).toBe(true);

    // 3. Successful durable insert + atomic RPC returns 200 with voucher code
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/rest/v1/payos_webhook_events')) {
        return new Response(JSON.stringify([{ id: 'evt-uuid-1' }]), { status: 201 });
      }
      if (String(url).includes('/rpc/reconcile_payos_webhook_tx')) {
        return new Response(JSON.stringify({ ok: true, status: 'PROCESSED', voucher_code: 'NTV-ABC123' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    const okRes = makeRes();
    await payosWebhookHandler({ method: 'POST', body: signedBody }, okRes);
    expect(okRes.statusCode).toBe(200);
    expect((okRes.body as { reconciliation?: { status?: string } }).reconciliation?.status).toBe('PROCESSED');

    // 4. Official verification probe succeeds without invoking reconciliation RPC
    const probeData = { orderCode: 123, amount: 3000, description: 'VQRIO123', code: '00', paymentLinkId: 'test', reference: 'TF230204212323' };
    const rpcSpy = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/rpc/')) throw new Error('Probe must NEVER invoke reconciliation RPC');
      return new Response(JSON.stringify([{ id: 'probe-1' }]), { status: 201 });
    });
    globalThis.fetch = rpcSpy as unknown as typeof fetch;
    const probeRes = makeRes();
    await payosWebhookHandler(
      {
        method: 'POST',
        body: { code: '00', desc: 'probe', data: probeData, signature: computePayOsWebhookSignature(probeData, process.env.PAYOS_CHECKSUM_KEY!) },
      },
      probeRes
    );
    expect(probeRes.statusCode).toBe(200);
    expect((probeRes.body as { probe?: boolean }).probe).toBe(true);
  });

  it('executes all 7 real background workers and secures email & NTrip v1.2 endpoints', async () => {
    setLiveEnv();

    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/rpc/expire_holds_worker_tx')) {
        return new Response(JSON.stringify({ ok: true, released_count: 3 }), { status: 200 });
      }
      if (u.includes('/rest/v1/payment_intents')) return new Response('[]', { status: 200 });
      if (u.includes('/rest/v1/payos_webhook_events')) return new Response('[]', { status: 200 });
      if (u.includes('/rest/v1/booking_groups')) {
        return new Response(JSON.stringify([{ id: BOOKING_A, tenant_id: TENANT_A, booking_number: 'BK-1' }]), { status: 200 });
      }
      if (u.includes('/rest/v1/settlement_records')) {
        return new Response(JSON.stringify([{ id: ORDER_A, tenant_id: TENANT_A }]), { status: 200 });
      }
      if (u.includes('/rest/v1/notification_deliveries')) return new Response('[]', { status: 201 });
      if (u.includes('/rest/v1/media_assets') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([{ id: 'media-1' }]), { status: 200 });
      }
      if (u.includes('/rest/v1/media_assets') && init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response('[]', { status: 200 });
    });

    const { metrics, errors } = await runOperationalWorkers(
      {
        url: process.env.VITE_SUPABASE_URL!,
        anonKey: process.env.VITE_SUPABASE_ANON_KEY!,
        serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      },
      mockFetch as unknown as typeof fetch
    );
    expect(errors).toEqual([]);
    expect(metrics.expire_holds).toBe(3);
    expect(metrics.send_booking_reminders).toBe(1);
    expect(metrics.send_settlement_reminders).toBe(1);
    expect(metrics.cleanup_orphaned_files).toBe(1);

    // Email route rejects cross-tenant caller with 403
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: USER_B, email: 'user@example.com' }), { status: 200 });
      }
      if (u.includes('/rest/v1/organization_memberships')) {
        return new Response(JSON.stringify([{ tenant_id: TENANT_B, role_code: 'COMPANY_OWNER', status: 'ACTIVE' }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;

    const emailRes = makeRes();
    await emailHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user-token-1234567890' },
        body: {
          tenantId: TENANT_A,
          idempotencyKey: 'email-idem-001',
          to: 'guest@example.com',
          locale: 'vi',
          template: 'booking_confirmation',
          subject: 'Confirm',
          textBody: 'Your booking is confirmed',
        },
      },
      emailRes
    );
    expect(emailRes.statusCode).toBe(403);

    // NTrip API v1.2 requires verified Bearer auth on booking-status
    const ntripUnauth = makeRes();
    await ntripV12Handler({ method: 'GET', headers: {}, query: { action: 'booking-status', bookingId: BOOKING_A } }, ntripUnauth);
    expect(ntripUnauth.statusCode).toBe(401);

    // Cron route rejects missing CRON_SECRET token
    const cronUnauth = makeRes();
    await cronHandler({ method: 'GET', headers: { authorization: 'Bearer wrong' } }, cronUnauth);
    expect(cronUnauth.statusCode).toBe(401);
  });
});
