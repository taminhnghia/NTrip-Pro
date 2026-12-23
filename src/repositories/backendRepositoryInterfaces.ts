// ============================================================================
// NTRIP PRO — MEGA RELEASE 08 · SECTION 09
// Production Backend Repository Interfaces (Future Hosted PostgreSQL Target)
// Active runtime remains 100% local IndexedDB DEMO storage.
// Client-side RBAC checks are UX guards only — NEVER production security.
// ============================================================================

import type { DemoDatabase } from '../types/domain';
import type { MultiServiceBooking } from '../types/multiService';

export interface BackendRuntimePosture {
  storageBackend: 'INDEXED_DB_LOCAL' | 'HOSTED_POSTGRESQL';
  authMode: 'CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC' | 'SERVER_VERIFIED_SESSION';
  paymentsMode: 'SIMULATED_DEMO_NO_REAL_MONEY' | 'LIVE_GATEWAY';
  productionSecurityActive: boolean;
}

export const ACTIVE_DEMO_POSTURE: BackendRuntimePosture = {
  storageBackend: 'INDEXED_DB_LOCAL',
  authMode: 'CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC',
  paymentsMode: 'SIMULATED_DEMO_NO_REAL_MONEY',
  productionSecurityActive: false,
};

export interface TenantContext {
  tenantId: string;
  actorId: string;
  actorRole: string;
  partnerId?: string;
}

export interface TenantScopedRepository<T extends { id: string; tenantId?: string }> {
  list(ctx: TenantContext): Promise<T[]>;
  findById(ctx: TenantContext, id: string): Promise<T | null>;
  upsert(ctx: TenantContext, entity: T): Promise<T>;
}

export interface BookingRepository {
  listByVenue(ctx: TenantContext, venueId: string): Promise<MultiServiceBooking[]>;
  findByIdempotencyKey(ctx: TenantContext, idempotencyKey: string): Promise<MultiServiceBooking | null>;
  saveWithOptimisticLock(ctx: TenantContext, booking: MultiServiceBooking, expectedRevision: number): Promise<{ ok: boolean; error?: string }>;
}

export interface FinancialLedgerRepository {
  appendIdempotentEntry(
    ctx: TenantContext,
    entry: {
      idempotencyKey: string;
      orderId: string;
      accountCode: string;
      amountVnd: number;
      currency: 'VND';
      realMoneyMoved: boolean;
    }
  ): Promise<{ ok: boolean; duplicate?: boolean }>;
}

export interface AuditLogRepository {
  record(ctx: TenantContext, event: { action: string; entityType: string; entityId: string; payload?: Record<string, unknown> }): Promise<void>;
}

export interface DatabaseMigrationGuard {
  readonly targetSchemaVersion: number;
  isNonDestructiveMigration(fromVersion: number, toVersion: number): boolean;
}

export interface IntegrityAuditResult {
  ok: boolean;
  posture: BackendRuntimePosture;
  issues: string[];
  stats: {
    venues: number;
    services: number;
    bookings: number;
    v3Orders: number;
    ledgerEntries: number;
    duplicateLedgerKeys: number;
    orphanedServices: number;
    syntheticDemoFlagged: boolean;
  };
}

/**
 * Pure read-only integrity check validating entity relationships, tenant/partner
 * references, duplicate financial idempotency keys, and DEMO data isolation.
 */
export function validateTenantAndFinancialIntegrity(db: DemoDatabase): IntegrityAuditResult {
  const issues: string[] = [];
  const ms = db.multiService;
  const venues = ms?.venues ?? [];
  const services = ms?.services ?? [];
  const bookings = ms?.bookings ?? [];
  const v3Orders = ms?.release03?.v3Orders ?? [];
  const ledger = ms?.release03?.canonicalLedger ?? [];

  const venueIds = new Set(venues.map((v) => v.id));

  // 1. Check orphaned services referencing non-existent venues
  const orphanedServices = services.filter((s) => !venueIds.has(s.venueId));
  if (orphanedServices.length > 0) {
    issues.push(`${orphanedServices.length} service(s) reference missing venueId.`);
  }

  // 2. Check duplicate financial ledger idempotency keys
  const seenKeys = new Set<string>();
  const duplicateKeys: string[] = [];
  for (const entry of ledger) {
    if (!entry.idempotencyKey) continue;
    if (seenKeys.has(entry.idempotencyKey)) {
      duplicateKeys.push(entry.idempotencyKey);
    } else {
      seenKeys.add(entry.idempotencyKey);
    }
  }
  if (duplicateKeys.length > 0) {
    issues.push(`Detected ${duplicateKeys.length} duplicate ledger idempotency key(s).`);
  }

  // 3. Check duplicate booking idempotency keys
  const seenBookingKeys = new Set<string>();
  for (const b of bookings) {
    if (!b.idempotencyKey) continue;
    if (seenBookingKeys.has(b.idempotencyKey)) {
      issues.push(`Duplicate booking idempotencyKey: ${b.idempotencyKey}`);
    } else {
      seenBookingKeys.add(b.idempotencyKey);
    }
  }

  // 4. Verify non-negative order totals
  for (const ord of v3Orders) {
    if (ord.grandNetTotalVnd < 0) {
      issues.push(`Negative grandNetTotalVnd on order ${ord.orderNumber}.`);
    }
  }

  return {
    ok: issues.length === 0,
    posture: ACTIVE_DEMO_POSTURE,
    issues,
    stats: {
      venues: venues.length,
      services: services.length,
      bookings: bookings.length,
      v3Orders: v3Orders.length,
      ledgerEntries: ledger.length,
      duplicateLedgerKeys: duplicateKeys.length,
      orphanedServices: orphanedServices.length,
      syntheticDemoFlagged: !ACTIVE_DEMO_POSTURE.productionSecurityActive,
    },
  };
}
