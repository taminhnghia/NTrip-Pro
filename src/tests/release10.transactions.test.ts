import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_CONFIG } from '../config/app';
import { EXPECTED_SCHEMA_MIGRATION } from '../config/runtimeMode';
import {
  advanceOutboxRetry,
  NTRIP_API_V1_2_VERSION,
  NTRIP_API_VERSION,
  NTRIP_CONTRACT_VERSION,
  NTRIP_V1_2_ENDPOINTS,
  verifyWebhookEnvelope,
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
  computeCapacityAlerts,
  createBookingHoldV2,
  createTransactionalBookingStore,
  rescheduleBookingItemV2,
  sweepExpiredHoldsV2,
  transitionBookingV2,
} from '../services/atomicBookingEngineV2';
import {
  calculateSafeRefundMinor,
  PAYMENT_PROVIDER_ADAPTERS,
  reconcileOrderPayments,
} from '../services/paymentOrchestrationService';
import {
  buildFinancialOpsSnapshot,
  buildSettlementSchedule,
  exportFinancialReportCsv,
} from '../services/financialOpsService';
import { createAffiliateAttributionStore } from '../services/affiliateCommissionService';
import {
  generateNaviProInsightsV41,
  generateNaviProInsightsV42,
  generateNaviProInsightsV43,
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

describe('Mega Release 10 — Secure Transaction Engine, Connected Pilot & Financial Ops', () => {
  it('retains version 1.9.2 RC and points expected migration to 202612230005', () => {
    expect(APP_CONFIG.version).toBe('1.9.2');
    expect(EXPECTED_SCHEMA_MIGRATION).toBe('202612230005_atomic_booking_v2_and_finance');
  });

  it('audits corrective migrations 0004 & 0005 for hardened SECURITY DEFINER, FK guards, and RPC privilege revokes', () => {
    const m4 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230004_security_hardening_and_tracking.sql'),
      'utf8'
    );
    const m5 = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql'),
      'utf8'
    );
    expect(m4).toContain('CREATE TABLE IF NOT EXISTS public.schema_migrations');
    expect(m4).toContain('SET search_path = public, pg_temp');
    expect(m4).toContain('FROM PUBLIC, anon');
    expect(m4).toContain('prevent_self_privilege_escalation');
    expect(m4).toContain('enforce_venue_partner_same_tenant');
    expect(m4).toContain('enforce_booking_item_same_tenant');
    expect(m4).toContain('auth_user_id = auth.uid()');
    expect(m4).toContain('idempotency_keys');
    expect(m4).not.toContain('cannot be %d.');
    expect(m4).not.toMatch(/\bDROP\s+TABLE\b/i);

    expect(m5).toContain('payment_refunds');
    expect(m5).toContain('affiliate_commissions');
    expect(m5).toContain('webhook_replay_guard');
    expect(m5).toContain('transition_booking_lifecycle_v2');
    expect(m5).toContain('release_expired_holds_v2');
    expect(m5).toContain('IDEMPOTENCY_PAYLOAD_MISMATCH');
    expect(m5).toContain('REVOKE ALL ON FUNCTION public.transition_booking_lifecycle_v2');
    expect(m5).toContain('real_money_moved = false');
  });

  it('prevents cross-tenant access, price tampering, overselling, and supports rollback on ALL_OR_NOTHING', () => {
    const store = createTransactionalBookingStore({
      catalog: [
        {
          serviceId: 'svc-room',
          tenantId: 't-a',
          partnerId: 'p-a',
          venueId: 'v-a',
          category: 'ACCOMMODATION',
          resourceKind: 'ROOM',
          name: 'Ocean Suite',
          unitPriceMinor: 1_000_000,
          currency: 'VND',
          maxDiscountBps: 1000,
          active: true,
        },
        {
          serviceId: 'svc-spa',
          tenantId: 't-a',
          partnerId: 'p-a',
          venueId: 'v-a',
          category: 'SPA_WELLNESS',
          resourceKind: 'SPA_ROOM',
          name: 'Herbal Spa',
          unitPriceMinor: 500_000,
          currency: 'VND',
          maxDiscountBps: 1000,
          active: true,
        },
        {
          serviceId: 'svc-other-tenant',
          tenantId: 't-b',
          partnerId: 'p-b',
          venueId: 'v-b',
          category: 'TOUR',
          resourceKind: 'TOUR_CAPACITY',
          name: 'Other Tenant Tour',
          unitPriceMinor: 400_000,
          currency: 'VND',
          maxDiscountBps: 0,
          active: true,
        },
      ],
      buckets: [
        {
          bucketId: 'b-room',
          tenantId: 't-a',
          resourceId: 'room-1',
          resourceKind: 'ROOM',
          slotStart: '2026-12-24T14:00:00Z',
          slotEnd: '2026-12-25T12:00:00Z',
          totalCapacity: 2,
          reservedCapacity: 0,
        },
        {
          bucketId: 'b-spa',
          tenantId: 't-a',
          resourceId: 'spa-1',
          resourceKind: 'SPA_ROOM',
          slotStart: '2026-12-24T16:00:00Z',
          slotEnd: '2026-12-24T17:00:00Z',
          totalCapacity: 1,
          reservedCapacity: 0,
        },
      ],
    });

    // Cross-tenant service rejected
    expect(
      createBookingHoldV2(store, {
        tenantId: 't-a',
        actorId: 'u1',
        actorRole: 'CUSTOMER',
        customerId: 'c1',
        bookingId: 'bg-x',
        policy: 'ALL_OR_NOTHING',
        idempotencyKey: 'idem-xtenant',
        requestedItems: [
          {
            itemId: 'i1',
            serviceId: 'svc-other-tenant',
            bucketId: 'b-room',
            quantity: 1,
            serviceStartAt: '2026-12-24T14:00:00Z',
            serviceEndAt: '2026-12-25T12:00:00Z',
          },
        ],
      })
    ).toMatchObject({ ok: false, code: 'CROSS_TENANT_DENIED' });

    // Price tampering rejected
    expect(
      createBookingHoldV2(store, {
        tenantId: 't-a',
        actorId: 'u1',
        actorRole: 'CUSTOMER',
        customerId: 'c1',
        bookingId: 'bg-tamper',
        policy: 'ALL_OR_NOTHING',
        idempotencyKey: 'idem-tamper',
        requestedItems: [
          {
            itemId: 'i1',
            serviceId: 'svc-room',
            bucketId: 'b-room',
            quantity: 1,
            clientSubmittedTotalMinor: 1, // tampered!
            serviceStartAt: '2026-12-24T14:00:00Z',
            serviceEndAt: '2026-12-25T12:00:00Z',
          },
        ],
      })
    ).toMatchObject({ ok: false, code: 'PRICE_TAMPERED' });

    // ALL_OR_NOTHING rolls back room reservation when spa capacity is exhausted
    expect(
      createBookingHoldV2(store, {
        tenantId: 't-a',
        actorId: 'u1',
        actorRole: 'CUSTOMER',
        customerId: 'c1',
        bookingId: 'bg-rollback',
        policy: 'ALL_OR_NOTHING',
        idempotencyKey: 'idem-rollback',
        requestedItems: [
          {
            itemId: 'i1',
            serviceId: 'svc-room',
            bucketId: 'b-room',
            quantity: 1,
            serviceStartAt: '2026-12-24T14:00:00Z',
            serviceEndAt: '2026-12-25T12:00:00Z',
          },
          {
            itemId: 'i2',
            serviceId: 'svc-spa',
            bucketId: 'b-spa',
            quantity: 2, // exceeds cap=1
            serviceStartAt: '2026-12-24T16:00:00Z',
            serviceEndAt: '2026-12-24T17:00:00Z',
          },
        ],
      })
    ).toMatchObject({ ok: false, code: 'CAPACITY_EXHAUSTED' });
    expect(store.buckets.get('b-room')?.reservedCapacity).toBe(0);

    // Valid hold succeeds & rejects reused idempotency key with changed payload
    const hold = createBookingHoldV2(store, {
      tenantId: 't-a',
      actorId: 'u1',
      actorRole: 'CUSTOMER',
      customerId: 'c1',
      bookingId: 'bg-ok',
      policy: 'ALL_OR_NOTHING',
      idempotencyKey: 'idem-ok-1',
      nowIso: '2026-12-23T10:00:00Z',
      holdMinutes: 10,
      requestedItems: [
        {
          itemId: 'i1',
          serviceId: 'svc-room',
          bucketId: 'b-room',
          quantity: 2,
          serviceStartAt: '2026-12-24T14:00:00Z',
          serviceEndAt: '2026-12-25T12:00:00Z',
        },
      ],
    });
    expect(hold.ok).toBe(true);
    expect(computeCapacityAlerts(store, 't-a', 85).length).toBe(1);

    expect(
      createBookingHoldV2(store, {
        tenantId: 't-a',
        actorId: 'u1',
        actorRole: 'CUSTOMER',
        customerId: 'c1',
        bookingId: 'bg-ok-diff',
        policy: 'ALL_OR_NOTHING',
        idempotencyKey: 'idem-ok-1',
        requestedItems: [
          {
            itemId: 'i1',
            serviceId: 'svc-room',
            bucketId: 'b-room',
            quantity: 1, // changed payload!
            serviceStartAt: '2026-12-24T14:00:00Z',
            serviceEndAt: '2026-12-25T12:00:00Z',
          },
        ],
      })
    ).toMatchObject({ ok: false, code: 'IDEMPOTENCY_PAYLOAD_MISMATCH' });

    // Unauthorized role cannot confirm booking
    expect(
      transitionBookingV2(store, {
        tenantId: 't-a',
        actorId: 'c1',
        actorRole: 'CUSTOMER',
        bookingId: 'bg-ok',
        targetStatus: 'CONFIRMED',
        expectedRevision: 1,
        idempotencyKey: 'idem-tx-unauth',
      })
    ).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    // Confirm -> Cancel emits compensating ledger entry & releases inventory
    const confirmed = transitionBookingV2(store, {
      tenantId: 't-a',
      actorId: 'mgr-1',
      actorRole: 'PROPERTY_MANAGER',
      bookingId: 'bg-ok',
      targetStatus: 'CONFIRMED',
      expectedRevision: 1,
      idempotencyKey: 'idem-tx-confirm',
      nowIso: '2026-12-23T10:05:00Z',
    });
    expect(confirmed.ok).toBe(true);
    expect(store.ledger.length).toBe(1);
    expect(store.ledger[0].realMoneyMoved).toBe(false);
    expect(store.outbox.length).toBe(1);

    // Duplicate confirm returns duplicate=true idempotently
    const dup = transitionBookingV2(store, {
      tenantId: 't-a',
      actorId: 'mgr-1',
      actorRole: 'PROPERTY_MANAGER',
      bookingId: 'bg-ok',
      targetStatus: 'CONFIRMED',
      expectedRevision: 1,
      idempotencyKey: 'idem-tx-confirm',
    });
    expect(dup).toMatchObject({ ok: true, duplicate: true });

    const cancelled = transitionBookingV2(store, {
      tenantId: 't-a',
      actorId: 'mgr-1',
      actorRole: 'PROPERTY_MANAGER',
      bookingId: 'bg-ok',
      targetStatus: 'CANCELLED',
      expectedRevision: 2,
      idempotencyKey: 'idem-tx-cancel',
      reason: 'Guest requested cancellation',
    });
    expect(cancelled.ok).toBe(true);
    expect(store.ledger.length).toBe(2); // append-only compensating DEBIT
    expect(store.ledger[1].side).toBe('DEBIT');
    expect(store.buckets.get('b-room')?.reservedCapacity).toBe(0);
  });

  it('sweeps expired holds and supports safe rescheduling', () => {
    const store = createTransactionalBookingStore({
      catalog: [
        {
          serviceId: 's1',
          tenantId: 't1',
          partnerId: 'p1',
          venueId: 'v1',
          category: 'WORKSHOP',
          resourceKind: 'WORKSHOP_SEAT',
          name: 'Pottery',
          unitPriceMinor: 300_000,
          currency: 'VND',
          maxDiscountBps: 500,
          active: true,
        },
      ],
      buckets: [
        { bucketId: 'b1', tenantId: 't1', resourceId: 'ws-1', resourceKind: 'WORKSHOP_SEAT', slotStart: '2026-12-24T09:00:00Z', slotEnd: '2026-12-24T11:00:00Z', totalCapacity: 5, reservedCapacity: 0 },
        { bucketId: 'b2', tenantId: 't1', resourceId: 'ws-2', resourceKind: 'WORKSHOP_SEAT', slotStart: '2026-12-24T14:00:00Z', slotEnd: '2026-12-24T16:00:00Z', totalCapacity: 5, reservedCapacity: 0 },
      ],
    });

    const hold = createBookingHoldV2(store, {
      tenantId: 't1',
      actorId: 'u1',
      actorRole: 'CUSTOMER',
      customerId: 'c1',
      bookingId: 'bg-ws',
      policy: 'PARTIAL_CONFIRMATION',
      idempotencyKey: 'idem-ws-1',
      holdMinutes: 5,
      nowIso: '2026-12-23T10:00:00Z',
      requestedItems: [
        { itemId: 'i1', serviceId: 's1', bucketId: 'b1', quantity: 2, serviceStartAt: '2026-12-24T09:00:00Z', serviceEndAt: '2026-12-24T11:00:00Z' },
      ],
    });
    expect(hold.ok).toBe(true);
    const moved = rescheduleBookingItemV2(store, {
      tenantId: 't1',
      actorId: 'mgr',
      actorRole: 'PROPERTY_MANAGER',
      bookingId: 'bg-ws',
      itemId: 'i1',
      newBucketId: 'b2',
      newStartAt: '2026-12-24T14:00:00Z',
      newEndAt: '2026-12-24T16:00:00Z',
      expectedRevision: 1,
    });
    expect(moved.ok).toBe(true);
    expect(store.buckets.get('b1')?.reservedCapacity).toBe(0);
    expect(store.buckets.get('b2')?.reservedCapacity).toBe(2);

    const swept = sweepExpiredHoldsV2(store, 't1', '2026-12-23T10:20:00Z');
    expect(swept).toEqual({ releasedBookings: 1, releasedUnits: 2 });
    expect(store.buckets.get('b2')?.reservedCapacity).toBe(0);
  });

  it('enforces simulated payments, safe refund math, commission rules, and formula-safe CSV export', () => {
    const pay = PAYMENT_PROVIDER_ADAPTERS.QR_SIMULATION.initiatePayment({
      tenantId: 't1',
      orderId: 'ord-1',
      idempotencyKey: 'pay-idem-1',
      kind: 'FULL_PAYMENT',
      amountMinor: 500_000,
      currency: 'VND',
    });
    expect(pay.realMoneyMoved).toBe(false);

    const refOk = calculateSafeRefundMinor({
      paidMinor: 500_000,
      alreadyRefundedMinor: 100_000,
      requestedMinor: 200_000,
      cancellationFeeBps: 1000,
    });
    expect(refOk).toMatchObject({ allowed: true, refundableMinor: 180_000, retainedFeeMinor: 20_000 });
    expect(
      calculateSafeRefundMinor({ paidMinor: 500_000, alreadyRefundedMinor: 400_000, requestedMinor: 200_000 }).allowed
    ).toBe(false);

    const recon = reconcileOrderPayments('ord-1', 500_000, [pay]);
    expect(recon.balanced).toBe(true);
    expect(recon.realMoneyMoved).toBe(false);

    const affStore = createAffiliateAttributionStore();
    const rule = { ruleId: 'r1', tenantId: 't1', rateBps: 500, attributionWindowDays: 30, active: true };
    const attr = affStore.attributeOrder({
      tenantId: 't1',
      orderId: 'ord-1',
      affiliatePartnerId: 'aff-1',
      referralCode: 'REF5',
      grossOrderMinor: 1_000_000,
      rule,
      referralClickedAtIso: '2026-12-10T00:00:00Z',
      orderCreatedAtIso: '2026-12-20T00:00:00Z',
    });
    expect(attr.ok).toBe(true);
    expect(
      affStore.attributeOrder({
        tenantId: 't1',
        orderId: 'ord-1',
        affiliatePartnerId: 'aff-1',
        referralCode: 'REF5',
        grossOrderMinor: 1_000_000,
        rule,
        referralClickedAtIso: '2026-12-10T00:00:00Z',
        orderCreatedAtIso: '2026-12-20T00:00:00Z',
      })
    ).toMatchObject({ ok: false, code: 'DUPLICATE_COMMISSION' });

    expect(
      affStore.approveCommission({ tenantId: 't1', commissionId: 'aff-ord-1-aff-1', actorRole: 'CUSTOMER' })
    ).toMatchObject({ ok: false, code: 'UNAUTHORIZED_PAYOUT' });
    expect(
      affStore.approveCommission({ tenantId: 't1', commissionId: 'aff-ord-1-aff-1', actorRole: 'ACCOUNTANT' }).ok
    ).toBe(true);

    const db = createSeedDatabase();
    const snapshot = buildFinancialOpsSnapshot(db.multiService!);
    expect(snapshot.realMoneyMoved).toBe(false);
    const csv = exportFinancialReportCsv(snapshot, [
      { partnerId: 'p1', partnerName: '=HYPERLINK("bad")', periodLabel: '2026-12', grossMinor: 1000, commissionMinor: 100, netPayoutMinor: 900, status: 'READY_FOR_REVIEW' },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""bad"")"`);
    expect(buildSettlementSchedule(db.multiService!).every((r) => r.netPayoutMinor >= 0)).toBe(true);
  });

  it('verifies NTrip API v1.2 webhooks, replay guard, dead-letter retries & preserves v1.0/v1.1/NaviPro V4.1–V4.3', () => {
    expect(NTRIP_CONTRACT_VERSION).toBe('1.0.0');
    expect(NTRIP_API_VERSION).toBe('1.1.0');
    expect(NTRIP_API_V1_2_VERSION).toBe('1.2.0');
    expect(NTRIP_V1_2_ENDPOINTS.length).toBe(12);

    const nonces = new Set<string>();
    const ok = verifyWebhookEnvelope({
      signature: 'sig-abc123',
      expectedSignature: 'sig-abc123',
      timestampEpochSec: 1_700_000_000,
      nonceKey: 'nonce-1',
      seenNonces: nonces,
      nowEpochSec: 1_700_000_030,
    });
    expect(ok.ok).toBe(true);
    expect(
      verifyWebhookEnvelope({
        signature: 'sig-abc123',
        expectedSignature: 'sig-abc123',
        timestampEpochSec: 1_700_000_000,
        nonceKey: 'nonce-1',
        seenNonces: nonces,
        nowEpochSec: 1_700_000_040,
      }).code
    ).toBe('REPLAY_DETECTED');
    expect(
      verifyWebhookEnvelope({
        signature: 'sig-abc123',
        expectedSignature: 'sig-abc123',
        timestampEpochSec: 1_699_000_000,
        nonceKey: 'nonce-2',
        seenNonces: nonces,
        nowEpochSec: 1_700_000_000,
      }).code
    ).toBe('TIMESTAMP_EXPIRED');

    const failed = advanceOutboxRetry(
      {
        apiVersion: '1.1.0',
        eventId: 'e1',
        eventType: 'booking.confirmed',
        tenantId: 't1',
        correlationId: 'corr-12345678',
        idempotencyKey: 'idem-out-1',
        payload: {},
        status: 'PENDING',
        attemptCount: 5,
        maxAttempts: 6,
        createdAt: new Date().toISOString(),
      },
      'TRANSIENT_FAILURE'
    );
    expect(failed.status).toBe('DEAD_LETTER');

    const db = createSeedDatabase();
    expect(generateNaviProInsightsV41(db.multiService!).engineVersion).toBe('4.1.0');
    expect(generateNaviProInsightsV42(db.multiService!).engineVersion).toBe('4.2.0');
    const v43 = generateNaviProInsightsV43(db.multiService!);
    expect(v43.engineVersion).toBe('4.3.0');
    expect(v43.externalAiEnabled).toBe(false);
    expect(v43.insights.some((i) => i.id === 'nv43-biz-commission-discrepancy')).toBe(true);
    expect(v43.insights.some((i) => i.id === 'nv43-biz-settlement-delay')).toBe(true);
  });
});
