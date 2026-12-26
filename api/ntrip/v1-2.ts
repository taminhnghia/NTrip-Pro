import { z } from 'zod';
import { authenticateRequest, canAccessBooking } from '../_lib/serverAuth.js';
import {
  encodeFilterValue,
  getSupabaseAdminConfig,
  supabaseAdminFetch,
} from '../_lib/supabaseAdmin.js';
import { checkEndpointRateLimit } from '../_lib/rateLimit.js';

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

const BOOKING_STAFF_ROLES = [
  'PLATFORM_ADMIN',
  'COMPANY_OWNER',
  'PROPERTY_MANAGER',
  'RECEPTIONIST',
  'ACCOUNTANT',
];

const QuoteSchema = z
  .object({
    serviceId: z.string().uuid(),
    variantId: z.string().uuid().optional(),
    quantity: z.number().int().min(1).max(100),
  })
  .strict();

const HoldSchema = z
  .object({
    serviceId: z.string().uuid(),
    variantId: z.string().uuid().optional(),
    slotStart: z.string().datetime(),
    slotEnd: z.string().datetime(),
    quantity: z.number().int().min(1).max(100),
    idempotencyKey: z.string().min(8).max(120),
    customerName: z.string().min(1).max(120).optional(),
    holdMinutes: z.number().int().min(5).max(60).optional(),
  })
  .strict();

const CancelRequestSchema = z
  .object({
    bookingId: z.string().uuid(),
    reason: z.string().min(3).max(300),
  })
  .strict();

function queryParam(req: ApiReq, key: string): string | undefined {
  const raw = req.query?.[key];
  return Array.isArray(raw) ? raw[0] : raw;
}

function sanitizeSearchTerm(raw: string): string {
  // Strip PostgREST logic/filter metacharacters to prevent filter injection
  return raw.replace(/[(),.*%\\"'`;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);
}

/**
 * NTrip Consumer Integration API v1.2 (Shared Authoritative Backend).
 * - Public catalog/discovery returns ONLY active services from explicitly published
 *   venues and ACTIVE organizations, with pagination, filtering, and safe search.
 * - Authenticated booking/payment/voucher/history routes verify real Supabase JWTs,
 *   customer ownership, and return honest HTTP 502/503 errors on DB failures.
 * - Server-authoritative quotes and atomic holds eliminate client price tampering
 *   and concurrent overselling via PostgreSQL RPC create_booking_hold_v3_tx.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  const limit = checkEndpointRateLimit('ntrip-v1-2', req.headers, {
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    res.setHeader?.('Retry-After', String(limit.retryAfterSec));
    return res.status(429).json({
      ok: false,
      apiVersion: '1.2.0',
      code: 'RATE_LIMITED',
      retryable: true,
      retryAfterSec: limit.retryAfterSec,
    });
  }

  const action = queryParam(req, 'action');

  // ---- GET endpoints ----
  if (req.method === 'GET') {
    if (action === 'catalog') {
      const dbCfg = getSupabaseAdminConfig();
      if (!dbCfg) {
        return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
      }

      const rawLimit = Number.parseInt(queryParam(req, 'limit') ?? '25', 10);
      const rawOffset = Number.parseInt(queryParam(req, 'offset') ?? '0', 10);
      const pageLimit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 25;
      const pageOffset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

      const filters: string[] = [
        'active=eq.true',
        'venues.published=eq.true',
        'organizations.status=eq.ACTIVE',
        'select=id,tenant_id,venue_id,category_id,name,description,base_price_minor,currency,max_capacity,active,venues!inner(id,name,city,published,latitude,longitude),organizations!inner(id,display_name,status)',
        `limit=${pageLimit}`,
        `offset=${pageOffset}`,
      ];

      const city = queryParam(req, 'city');
      if (city) {
        const cleanCity = sanitizeSearchTerm(city);
        if (cleanCity) filters.push(`venues.city=ilike.*${encodeURIComponent(cleanCity)}*`);
      }

      const categoryId = queryParam(req, 'categoryId');
      if (categoryId && z.string().uuid().safeParse(categoryId).success) {
        filters.push(`category_id=eq.${encodeFilterValue(categoryId)}`);
      }

      const venueId = queryParam(req, 'venueId');
      if (venueId && z.string().uuid().safeParse(venueId).success) {
        filters.push(`venue_id=eq.${encodeFilterValue(venueId)}`);
      }

      const minPrice = Number.parseInt(queryParam(req, 'minPrice') ?? '', 10);
      if (Number.isFinite(minPrice) && minPrice >= 0) {
        filters.push(`base_price_minor=gte.${minPrice}`);
      }

      const maxPrice = Number.parseInt(queryParam(req, 'maxPrice') ?? '', 10);
      if (Number.isFinite(maxPrice) && maxPrice >= 0) {
        filters.push(`base_price_minor=lte.${maxPrice}`);
      }

      const q = queryParam(req, 'q');
      if (q) {
        const cleanQ = sanitizeSearchTerm(q);
        if (cleanQ) {
          filters.push(`name=ilike.*${encodeURIComponent(cleanQ)}*`);
        }
      }

      const servicesRes = await supabaseAdminFetch<Array<Record<string, unknown>>>(
        dbCfg,
        `/rest/v1/services?${filters.join('&')}`
      );
      if (!servicesRes.ok) {
        return res.status(502).json({
          ok: false,
          apiVersion: '1.2.0',
          code: 'DB_ERROR',
          message: 'Unable to query published catalog from database.',
        });
      }

      const items = servicesRes.data ?? [];
      return res.status(200).json({
        ok: true,
        apiVersion: '1.2.0',
        items,
        pagination: {
          limit: pageLimit,
          offset: pageOffset,
          returned: items.length,
          hasMore: items.length === pageLimit,
        },
      });
    }

    if (action === 'service-detail') {
      const serviceId = queryParam(req, 'serviceId');
      if (!serviceId || !z.string().uuid().safeParse(serviceId).success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const dbCfg = getSupabaseAdminConfig();
      if (!dbCfg) {
        return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
      }

      const svcRes = await supabaseAdminFetch<Array<Record<string, unknown>>>(
        dbCfg,
        `/rest/v1/services?id=eq.${encodeFilterValue(serviceId)}&active=eq.true&venues.published=eq.true&organizations.status=eq.ACTIVE&select=id,tenant_id,venue_id,name,description,duration_minutes,base_price_minor,currency,max_capacity,venues!inner(id,name,city,address,latitude,longitude,open_time,close_time,published),organizations!inner(id,display_name,status)&limit=1`
      );
      if (!svcRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const service = svcRes.data?.[0];
      if (!service) {
        return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_FOUND' });
      }

      const variantsRes = await supabaseAdminFetch<Array<Record<string, unknown>>>(
        dbCfg,
        `/rest/v1/service_variants?service_id=eq.${encodeFilterValue(serviceId)}&active=eq.true&select=id,code,name,price_delta_minor,duration_minutes_override`
      );
      if (!variantsRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }

      return res.status(200).json({
        ok: true,
        apiVersion: '1.2.0',
        service,
        variants: variantsRes.data ?? [],
      });
    }

    if (action === 'business-profile') {
      const venueId = queryParam(req, 'venueId');
      if (!venueId || !z.string().uuid().safeParse(venueId).success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const dbCfg = getSupabaseAdminConfig();
      if (!dbCfg) {
        return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
      }

      const venueRes = await supabaseAdminFetch<Array<Record<string, unknown>>>(
        dbCfg,
        `/rest/v1/venues?id=eq.${encodeFilterValue(venueId)}&published=eq.true&organizations.status=eq.ACTIVE&select=id,tenant_id,slug,name,city,address,latitude,longitude,open_time,close_time,organizations!inner(id,display_name,default_locale,default_currency,status)&limit=1`
      );
      if (!venueRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const venue = venueRes.data?.[0];
      if (!venue) {
        return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_FOUND' });
      }
      return res.status(200).json({ ok: true, apiVersion: '1.2.0', business: venue });
    }

    if (action === 'availability') {
      const venueId = queryParam(req, 'venueId');
      if (!venueId || !z.string().uuid().safeParse(venueId).success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const dbCfg = getSupabaseAdminConfig();
      if (!dbCfg) {
        return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
      }

      const from = queryParam(req, 'from');
      const to = queryParam(req, 'to');
      const filters = [
        `venue_id=eq.${encodeFilterValue(venueId)}`,
        'venues.published=eq.true',
        'select=id,resource_id,resource_kind,slot_start,slot_end,total_capacity,reserved_capacity,venues!inner(id,published)',
        'order=slot_start.asc',
        'limit=50',
      ];
      if (from && z.string().datetime().safeParse(from).success) {
        filters.push(`slot_start=gte.${encodeFilterValue(from)}`);
      }
      if (to && z.string().datetime().safeParse(to).success) {
        filters.push(`slot_end=lte.${encodeFilterValue(to)}`);
      }

      const availRes = await supabaseAdminFetch<
        Array<{ id: string; resource_id: string; resource_kind: string; slot_start: string; slot_end: string; total_capacity: number; reserved_capacity: number }>
      >(dbCfg, `/rest/v1/inventory_buckets?${filters.join('&')}`);
      if (!availRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const slots = (availRes.data ?? []).map((b) => ({
        bucketId: b.id,
        resourceId: b.resource_id,
        resourceKind: b.resource_kind,
        slotStart: b.slot_start,
        slotEnd: b.slot_end,
        totalCapacity: b.total_capacity,
        reservedCapacity: b.reserved_capacity,
        remainingCapacity: Math.max(0, b.total_capacity - b.reserved_capacity),
      }));
      return res.status(200).json({ ok: true, apiVersion: '1.2.0', slots });
    }

    if (action === 'booking-history') {
      const auth = await authenticateRequest(req.headers);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, apiVersion: '1.2.0', code: auth.code, message: auth.message });
      }
      const custRes = await supabaseAdminFetch<Array<{ id: string }>>(
        auth.cfg,
        `/rest/v1/customers?auth_user_id=eq.${encodeFilterValue(auth.principal.userId)}&select=id`
      );
      if (!custRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const custIds = (custRes.data ?? []).map((c) => c.id);
      if (custIds.length === 0) {
        return res.status(200).json({ ok: true, apiVersion: '1.2.0', bookings: [] });
      }
      const bgRes = await supabaseAdminFetch<Array<Record<string, unknown>>>(
        auth.cfg,
        `/rest/v1/booking_groups?customer_id=in.(${custIds.map(encodeFilterValue).join(',')})&order=created_at.desc&limit=50&select=id,booking_number,status,currency,net_total_minor,hold_expires_at,created_at`
      );
      if (!bgRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      return res.status(200).json({ ok: true, apiVersion: '1.2.0', bookings: bgRes.data ?? [] });
    }

    if (action === 'booking-status' || action === 'payment-status' || action === 'voucher') {
      const auth = await authenticateRequest(req.headers);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, apiVersion: '1.2.0', code: auth.code, message: auth.message });
      }
      const bookingId = queryParam(req, 'bookingId');
      if (!bookingId || !z.string().uuid().safeParse(bookingId).success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }

      const bRes = await supabaseAdminFetch<
        Array<{ id: string; tenant_id: string; customer_id: string | null; booking_number: string; status: string; currency: string; net_total_minor: number; hold_expires_at: string | null }>
      >(
        auth.cfg,
        `/rest/v1/booking_groups?id=eq.${encodeFilterValue(bookingId)}&select=id,tenant_id,customer_id,booking_number,status,currency,net_total_minor,hold_expires_at&limit=1`
      );
      if (!bRes.ok) {
        return res.status(502).json({
          ok: false,
          apiVersion: '1.2.0',
          code: 'DB_ERROR',
          message: 'Unable to load booking record from database.',
        });
      }
      const booking = bRes.data?.[0];
      if (!booking) {
        return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_FOUND' });
      }

      const allowed = await canAccessBooking(auth.cfg, auth.principal, booking, BOOKING_STAFF_ROLES);
      if (!allowed) {
        return res.status(403).json({ ok: false, apiVersion: '1.2.0', code: 'FORBIDDEN' });
      }

      if (action === 'booking-status') {
        const voucherRes = await supabaseAdminFetch<Array<{ voucher_code: string; status: string }>>(
          auth.cfg,
          `/rest/v1/booking_vouchers?booking_group_id=eq.${encodeFilterValue(booking.id)}&select=voucher_code,status&limit=1`
        );
        if (!voucherRes.ok) {
          return res.status(502).json({
            ok: false,
            apiVersion: '1.2.0',
            code: 'DB_ERROR',
            message: 'Unable to load voucher status from database.',
          });
        }
        return res.status(200).json({
          ok: true,
          apiVersion: '1.2.0',
          booking: {
            id: booking.id,
            bookingNumber: booking.booking_number,
            status: booking.status,
            currency: booking.currency,
            netTotalMinor: booking.net_total_minor,
            holdExpiresAt: booking.hold_expires_at,
            voucher: voucherRes.data?.[0] ?? null,
          },
        });
      }

      if (action === 'voucher') {
        const voucherRes = await supabaseAdminFetch<Array<{ voucher_code: string; status: string; issued_at: string }>>(
          auth.cfg,
          `/rest/v1/booking_vouchers?booking_group_id=eq.${encodeFilterValue(booking.id)}&select=voucher_code,status,issued_at&limit=1`
        );
        if (!voucherRes.ok) {
          return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
        }
        const voucher = voucherRes.data?.[0];
        if (!voucher) {
          return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'VOUCHER_NOT_ISSUED' });
        }
        return res.status(200).json({ ok: true, apiVersion: '1.2.0', bookingId: booking.id, voucher });
      }

      // action === 'payment-status' — honest 502 on DB failure (never fake empty list)
      const pRes = await supabaseAdminFetch<
        Array<{ id: string; status: string; amount_minor: number; paid_amount_minor: number; currency: string; provider_code: string }>
      >(
        auth.cfg,
        `/rest/v1/payment_intents?booking_group_id=eq.${encodeFilterValue(booking.id)}&select=id,status,amount_minor,paid_amount_minor,currency,provider_code`
      );
      if (!pRes.ok) {
        return res.status(502).json({
          ok: false,
          apiVersion: '1.2.0',
          code: 'DB_ERROR',
          message: 'Unable to load payment records from database.',
        });
      }
      return res.status(200).json({
        ok: true,
        apiVersion: '1.2.0',
        bookingId: booking.id,
        payments: pRes.data ?? [],
      });
    }

    return res.status(400).json({
      ok: false,
      apiVersion: '1.2.0',
      code: 'UNSUPPORTED_ACTION',
      supportedActions: [
        'catalog',
        'service-detail',
        'business-profile',
        'availability',
        'booking-status',
        'payment-status',
        'voucher',
        'booking-history',
      ],
    });
  }

  // ---- POST endpoints ----
  if (req.method === 'POST') {
    if (action === 'quote') {
      const dbCfg = getSupabaseAdminConfig();
      if (!dbCfg) {
        return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
      }
      const parsed = QuoteSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const svcRes = await supabaseAdminFetch<
        Array<{ id: string; base_price_minor: number; currency: string }>
      >(
        dbCfg,
        `/rest/v1/services?id=eq.${encodeFilterValue(parsed.data.serviceId)}&active=eq.true&venues.published=eq.true&organizations.status=eq.ACTIVE&select=id,base_price_minor,currency,venues!inner(published),organizations!inner(status)&limit=1`
      );
      if (!svcRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const svc = svcRes.data?.[0];
      if (!svc) {
        return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'SERVICE_NOT_AVAILABLE' });
      }
      let delta = 0;
      if (parsed.data.variantId) {
        const vRes = await supabaseAdminFetch<Array<{ price_delta_minor: number }>>(
          dbCfg,
          `/rest/v1/service_variants?id=eq.${encodeFilterValue(parsed.data.variantId)}&service_id=eq.${encodeFilterValue(svc.id)}&active=eq.true&select=price_delta_minor&limit=1`
        );
        if (!vRes.ok) {
          return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
        }
        if (!vRes.data?.[0]) {
          return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'VARIANT_NOT_AVAILABLE' });
        }
        delta = Math.trunc(Number(vRes.data[0].price_delta_minor ?? 0));
      }
      const unitPriceMinor = Math.max(0, Math.trunc(Number(svc.base_price_minor)) + delta);
      const netTotalMinor = unitPriceMinor * parsed.data.quantity;
      return res.status(200).json({
        ok: true,
        apiVersion: '1.2.0',
        quote: {
          serviceId: svc.id,
          variantId: parsed.data.variantId ?? null,
          quantity: parsed.data.quantity,
          unitPriceMinor,
          netTotalMinor,
          currency: String(svc.currency).toUpperCase(),
          authoritative: true,
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        },
      });
    }

    if (action === 'booking-initiate') {
      const auth = await authenticateRequest(req.headers);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, apiVersion: '1.2.0', code: auth.code, message: auth.message });
      }
      const parsed = HoldSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const rpcRes = await supabaseAdminFetch<{ ok?: boolean; code?: string; [k: string]: unknown }>(
        auth.cfg,
        '/rest/v1/rpc/create_booking_hold_v3_tx',
        {
          method: 'POST',
          body: {
            p_service_id: parsed.data.serviceId,
            p_variant_id: parsed.data.variantId ?? null,
            p_auth_user_id: auth.principal.userId,
            p_customer_name: parsed.data.customerName ?? 'Customer',
            p_customer_email: auth.principal.email,
            p_slot_start: parsed.data.slotStart,
            p_slot_end: parsed.data.slotEnd,
            p_quantity: parsed.data.quantity,
            p_idempotency_key: parsed.data.idempotencyKey,
            p_hold_minutes: parsed.data.holdMinutes ?? 15,
          },
        }
      );
      if (!rpcRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      if (!rpcRes.data?.ok) {
        return res.status(409).json({ ok: false, apiVersion: '1.2.0', ...rpcRes.data });
      }
      return res.status(rpcRes.data.duplicate ? 200 : 201).json({
        ok: true,
        apiVersion: '1.2.0',
        ...rpcRes.data,
      });
    }

    if (action === 'cancel-request') {
      const auth = await authenticateRequest(req.headers);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, apiVersion: '1.2.0', code: auth.code, message: auth.message });
      }
      const parsed = CancelRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
      }
      const bRes = await supabaseAdminFetch<
        Array<{ id: string; tenant_id: string; customer_id: string | null; status: string }>
      >(
        auth.cfg,
        `/rest/v1/booking_groups?id=eq.${encodeFilterValue(parsed.data.bookingId)}&select=id,tenant_id,customer_id,status&limit=1`
      );
      if (!bRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      const booking = bRes.data?.[0];
      if (!booking) {
        return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_FOUND' });
      }
      const allowed = await canAccessBooking(auth.cfg, auth.principal, booking, BOOKING_STAFF_ROLES);
      if (!allowed) {
        return res.status(403).json({ ok: false, apiVersion: '1.2.0', code: 'FORBIDDEN' });
      }
      if (!['HELD', 'CONFIRMED'].includes(booking.status)) {
        return res.status(409).json({ ok: false, apiVersion: '1.2.0', code: 'INVALID_BOOKING_TRANSITION' });
      }
      const auditRes = await supabaseAdminFetch(auth.cfg, '/rest/v1/audit_events', {
        method: 'POST',
        body: {
          tenant_id: booking.tenant_id,
          actor_id: auth.principal.userId,
          actor_role: 'AUTHENTICATED_CALLER',
          action: 'CANCELLATION_REQUESTED',
          entity_type: 'booking_group',
          entity_id: booking.id,
          payload: { reason: parsed.data.reason, previousStatus: booking.status },
        },
      });
      if (!auditRes.ok) {
        return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
      }
      return res.status(202).json({
        ok: true,
        apiVersion: '1.2.0',
        bookingId: booking.id,
        status: 'CANCELLATION_REQUEST_RECORDED',
      });
    }

    return res.status(400).json({
      ok: false,
      apiVersion: '1.2.0',
      code: 'UNSUPPORTED_ACTION',
      supportedActions: ['quote', 'booking-initiate', 'cancel-request'],
    });
  }

  return res.status(405).json({ ok: false, apiVersion: '1.2.0', code: 'METHOD_NOT_ALLOWED' });
}
