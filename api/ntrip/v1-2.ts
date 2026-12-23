import { z } from 'zod';
import { authenticateRequest, canAccessBooking } from '../_lib/serverAuth';
import {
  encodeFilterValue,
  getSupabaseAdminConfig,
  supabaseAdminFetch,
} from '../_lib/supabaseAdmin';

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

/**
 * NTrip Customer Integration API v1.2 (Shared Authoritative Backend).
 * Serves published services, booking status, and payment status strictly from
 * PostgreSQL with real authentication & ownership enforcement.
 * Cross-repo live sync remains NOT VERIFIED until exercised from NTrip repo.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, apiVersion: '1.2.0', code: 'METHOD_NOT_ALLOWED' });
  }

  const rawAction = req.query?.action;
  const action = Array.isArray(rawAction) ? rawAction[0] : rawAction;

  if (action === 'catalog') {
    const dbCfg = getSupabaseAdminConfig();
    if (!dbCfg) {
      return res.status(503).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_CONFIGURED' });
    }
    const servicesRes = await supabaseAdminFetch<
      Array<{ id: string; tenant_id: string; venue_id: string; name: string; base_price_minor: number; currency: string; active: boolean }>
    >(
      dbCfg,
      '/rest/v1/services?active=eq.true&limit=100&select=id,tenant_id,venue_id,name,base_price_minor,currency,active'
    );
    if (!servicesRes.ok) {
      return res.status(502).json({ ok: false, apiVersion: '1.2.0', code: 'DB_ERROR' });
    }
    return res.status(200).json({
      ok: true,
      apiVersion: '1.2.0',
      items: servicesRes.data ?? [],
    });
  }

  if (action === 'booking-status' || action === 'payment-status') {
    const auth = await authenticateRequest(req.headers);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, apiVersion: '1.2.0', code: auth.code, message: auth.message });
    }
    const rawBookingId = req.query?.bookingId;
    const bookingId = Array.isArray(rawBookingId) ? rawBookingId[0] : rawBookingId;
    if (!bookingId || !z.string().uuid().safeParse(bookingId).success) {
      return res.status(400).json({ ok: false, apiVersion: '1.2.0', code: 'VALIDATION_ERROR' });
    }

    const bRes = await supabaseAdminFetch<
      Array<{ id: string; tenant_id: string; customer_id: string | null; booking_number: string; status: string; currency: string; net_total_minor: number; hold_expires_at: string | null }>
    >(
      auth.cfg,
      `/rest/v1/booking_groups?id=eq.${encodeFilterValue(bookingId)}&select=id,tenant_id,customer_id,booking_number,status,currency,net_total_minor,hold_expires_at&limit=1`
    );
    const booking = bRes.data?.[0];
    if (!bRes.ok || !booking) {
      return res.status(404).json({ ok: false, apiVersion: '1.2.0', code: 'NOT_FOUND' });
    }

    const allowed = await canAccessBooking(auth.cfg, auth.principal, booking, [
      'PLATFORM_ADMIN',
      'COMPANY_OWNER',
      'PROPERTY_MANAGER',
      'RECEPTIONIST',
      'ACCOUNTANT',
    ]);
    if (!allowed) {
      return res.status(403).json({ ok: false, apiVersion: '1.2.0', code: 'FORBIDDEN' });
    }

    if (action === 'booking-status') {
      const voucherRes = await supabaseAdminFetch<Array<{ voucher_code: string; status: string }>>(
        auth.cfg,
        `/rest/v1/booking_vouchers?booking_group_id=eq.${encodeFilterValue(booking.id)}&select=voucher_code,status&limit=1`
      );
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

    const pRes = await supabaseAdminFetch<
      Array<{ id: string; status: string; amount_minor: number; paid_amount_minor: number; currency: string; provider_code: string }>
    >(
      auth.cfg,
      `/rest/v1/payment_intents?booking_group_id=eq.${encodeFilterValue(booking.id)}&select=id,status,amount_minor,paid_amount_minor,currency,provider_code`
    );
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
    supportedActions: ['catalog', 'booking-status', 'payment-status'],
  });
}
