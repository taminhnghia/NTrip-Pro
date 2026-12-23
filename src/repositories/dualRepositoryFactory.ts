// ============================================================================
// NTRIP PRO — MEGA RELEASE 09 · SECTIONS 02 & 05
// Dual Repository Factory (DEMO IndexedDB <-> CONNECTED_PILOT Supabase)
// Provides paginated, filtered, sorted, optimistic-locked repositories across
// all 10 core domains without fake successes or silent fallback to DEMO.
// ============================================================================

import type { DemoDatabase } from '../types/domain';
import type { MultiServiceBooking } from '../types/multiService';
import type { OperatingMode, RuntimeModeConfig } from '../config/runtimeMode';
import {
  type AuditLogRepository,
  type BookingRepository,
  type FinancialLedgerRepository,
  type IntegrityAuditResult,
  type TenantContext,
  validateTenantAndFinancialIntegrity,
} from './backendRepositoryInterfaces';
import { SupabaseAdapterError, SupabaseHttpTransport } from './supabaseClientAdapter';

export type RepositoryErrorCode =
  | 'CONFIG_INVALID'
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'NETWORK'
  | 'VALIDATION'
  | 'NOT_IMPLEMENTED';

export class RepositoryError extends Error {
  readonly code: RepositoryErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(code: RepositoryErrorCode, message: string, status = 500, retryable = false) {
    super(message);
    this.name = 'RepositoryError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export interface ListQueryOptions {
  limit?: number;
  offset?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface EntityRecord {
  id: string;
  tenantId?: string;
  status?: string;
  revision?: number;
  [key: string]: unknown;
}

export interface PaginatedTenantRepository<T extends EntityRecord> {
  list(ctx: TenantContext, query?: ListQueryOptions): Promise<PaginatedResult<T>>;
  findById(ctx: TenantContext, id: string): Promise<T | null>;
  upsert(ctx: TenantContext, entity: T, expectedRevision?: number): Promise<T>;
}

export interface OperationalTaskRepository extends PaginatedTenantRepository<EntityRecord> {
  updateStatus(
    ctx: TenantContext,
    taskId: string,
    status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED',
    note?: string
  ): Promise<EntityRecord>;
}

export interface AtomicConfirmInput {
  bookingGroupId: string;
  idempotencyKey: string;
  venueId: string;
  expectedRevision: number;
}

export interface RepositoryHealthReport {
  mode: OperatingMode;
  connected: boolean;
  checkedAt: string;
  schemaMigrationTarget: string;
  latencyMs: number | null;
  integrity?: IntegrityAuditResult;
  errors: string[];
}

export interface PlatformRepositoryBundle {
  readonly mode: OperatingMode;
  organizations: PaginatedTenantRepository<EntityRecord>;
  partners: PaginatedTenantRepository<EntityRecord>;
  venues: PaginatedTenantRepository<EntityRecord>;
  services: PaginatedTenantRepository<EntityRecord>;
  inventory: PaginatedTenantRepository<EntityRecord>;
  bookings: BookingRepository & {
    confirmAtomic(ctx: TenantContext, input: AtomicConfirmInput): Promise<{ ok: boolean; revision?: number; duplicate?: boolean; error?: string }>;
  };
  orders: PaginatedTenantRepository<EntityRecord>;
  operationalTasks: OperationalTaskRepository;
  financialLedger: FinancialLedgerRepository;
  auditLogs: AuditLogRepository;
  healthCheck(): Promise<RepositoryHealthReport>;
}

function paginateArray<T extends EntityRecord>(rows: T[], query: ListQueryOptions = {}): PaginatedResult<T> {
  const limit = Math.min(Math.max(query.limit ?? 25, 1), 200);
  const offset = Math.max(query.offset ?? 0, 0);
  let filtered = rows;

  if (query.status) {
    const target = query.status.toUpperCase();
    filtered = filtered.filter((r) => String(r.status ?? '').toUpperCase() === target);
  }
  if (query.search) {
    const needle = query.search.trim().toLowerCase();
    filtered = filtered.filter((r) => JSON.stringify(r).toLowerCase().includes(needle));
  }
  if (query.sortBy) {
    const key = query.sortBy;
    const dir = query.sortDir === 'desc' ? -1 : 1;
    filtered = [...filtered].sort((a, b) => {
      const av = String(a[key] ?? '');
      const bv = String(b[key] ?? '');
      return av.localeCompare(bv) * dir;
    });
  }

  const total = filtered.length;
  const items = filtered.slice(offset, offset + limit);
  return {
    items,
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
  };
}

function makeDemoPaginatedRepo(
  getRows: () => EntityRecord[],
  onUpsert?: (record: EntityRecord) => void
): PaginatedTenantRepository<EntityRecord> {
  const revisions = new Map<string, number>();

  return {
    async list(_ctx, query) {
      return paginateArray(getRows(), query);
    },
    async findById(_ctx, id) {
      return getRows().find((r) => r.id === id) ?? null;
    },
    async upsert(_ctx, entity, expectedRevision) {
      if (expectedRevision !== undefined) {
        const current = revisions.get(entity.id) ?? Number(entity.revision ?? 1);
        if (current !== expectedRevision) {
          throw new RepositoryError(
            'CONFLICT',
            `Optimistic concurrency conflict on ${entity.id}: expected revision ${expectedRevision}, got ${current}.`,
            409,
            true
          );
        }
      }
      const nextRev = (revisions.get(entity.id) ?? Number(entity.revision ?? 0)) + 1;
      const saved: EntityRecord = { ...entity, revision: nextRev };
      revisions.set(entity.id, nextRev);
      onUpsert?.(saved);
      return saved;
    },
  };
}

export function createDemoRepositoryBundle(
  getDb: () => DemoDatabase,
  config: RuntimeModeConfig
): PlatformRepositoryBundle {
  const seenLedgerKeys = new Set<string>();
  const localAuditEvents: Array<Record<string, unknown>> = [];
  const taskOverrides = new Map<string, EntityRecord>();
  const bookingRevisions = new Map<string, number>();

  return {
    mode: 'DEMO',
    organizations: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.companies ?? []).map((c) => ({ ...c, id: c.id, status: 'ACTIVE' }));
    }),
    partners: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.marketplace?.partners ?? []).map((p) => ({ ...p, id: p.id }));
    }),
    venues: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.multiService?.venues ?? []).map((v) => ({ ...v, id: v.id, status: v.active ? 'ACTIVE' : 'INACTIVE' }));
    }),
    services: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.multiService?.services ?? []).map((s) => ({ ...s, id: s.id, status: s.active ? 'ACTIVE' : 'INACTIVE' }));
    }),
    inventory: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.multiService?.resources ?? []).map((r) => ({ ...r, id: r.id, status: r.active ? 'ACTIVE' : 'INACTIVE' }));
    }),
    bookings: {
      async listByVenue(_ctx, venueId) {
        return (getDb().multiService?.bookings ?? []).filter((b) => b.venueId === venueId);
      },
      async findByIdempotencyKey(_ctx, idempotencyKey) {
        return (getDb().multiService?.bookings ?? []).find((b) => b.idempotencyKey === idempotencyKey) ?? null;
      },
      async saveWithOptimisticLock(_ctx, booking: MultiServiceBooking, expectedRevision: number) {
        const current = bookingRevisions.get(booking.id) ?? 1;
        if (current !== expectedRevision) {
          return {
            ok: false,
            error: `Revision conflict: expected ${expectedRevision}, current ${current}`,
          };
        }
        bookingRevisions.set(booking.id, current + 1);
        return { ok: true };
      },
      async confirmAtomic(ctx, input) {
        const existing = await this.findByIdempotencyKey(ctx, input.idempotencyKey);
        if (existing) {
          return { ok: true, duplicate: true, revision: bookingRevisions.get(existing.id) ?? 1 };
        }
        const current = bookingRevisions.get(input.bookingGroupId) ?? 1;
        if (current !== input.expectedRevision) {
          return { ok: false, error: `Revision mismatch: expected ${input.expectedRevision}, got ${current}` };
        }
        bookingRevisions.set(input.bookingGroupId, current + 1);
        return { ok: true, revision: current + 1, duplicate: false };
      },
    },
    orders: makeDemoPaginatedRepo(() => {
      const db = getDb();
      return (db.multiService?.release03?.v3Orders ?? []).map((o) => ({ ...o, id: o.id }));
    }),
    operationalTasks: {
      ...makeDemoPaginatedRepo(() => Array.from(taskOverrides.values()), (rec) => {
        taskOverrides.set(rec.id, rec);
      }),
      async updateStatus(ctx, taskId, status, note) {
        const next: EntityRecord = {
          ...(taskOverrides.get(taskId) ?? { id: taskId }),
          id: taskId,
          tenantId: ctx.tenantId,
          status,
          note: note ?? '',
          updatedAt: new Date().toISOString(),
        };
        taskOverrides.set(taskId, next);
        return next;
      },
    },
    financialLedger: {
      async appendIdempotentEntry(_ctx, entry) {
        if (entry.realMoneyMoved) {
          throw new RepositoryError(
            'VALIDATION',
            'DEMO mode forbids realMoneyMoved=true ledger postings.',
            400,
            false
          );
        }
        const dbLedger = getDb().multiService?.release03?.canonicalLedger ?? [];
        if (
          seenLedgerKeys.has(entry.idempotencyKey) ||
          dbLedger.some((l) => l.idempotencyKey === entry.idempotencyKey)
        ) {
          return { ok: true, duplicate: true };
        }
        seenLedgerKeys.add(entry.idempotencyKey);
        return { ok: true, duplicate: false };
      },
    },
    auditLogs: {
      async record(ctx, event) {
        localAuditEvents.push({
          ...event,
          tenantId: ctx.tenantId,
          actorId: ctx.actorId,
          actorRole: ctx.actorRole,
          recordedAt: new Date().toISOString(),
        });
      },
    },
    async healthCheck() {
      const integrity = validateTenantAndFinancialIntegrity(getDb());
      return {
        mode: 'DEMO',
        connected: true,
        checkedAt: new Date().toISOString(),
        schemaMigrationTarget: config.expectedSchemaMigration,
        latencyMs: 0,
        integrity,
        errors: integrity.issues,
      };
    },
  };
}

function mapAdapterError(err: unknown): RepositoryError {
  if (err instanceof RepositoryError) return err;
  if (err instanceof SupabaseAdapterError) {
    const code: RepositoryErrorCode =
      err.code === 'CONFIG_INVALID'
        ? 'CONFIG_INVALID'
        : err.code === 'AUTH_REQUIRED'
          ? 'AUTH_REQUIRED'
          : err.code === 'FORBIDDEN'
            ? 'FORBIDDEN'
            : err.code === 'CONFLICT'
              ? 'CONFLICT'
              : err.code === 'NOT_FOUND'
                ? 'NOT_FOUND'
                : 'NETWORK';
    return new RepositoryError(code, err.message, err.status, err.retryable);
  }
  return new RepositoryError('NETWORK', 'Unexpected repository transport failure.', 500, true);
}

function makeSupabasePaginatedRepo(
  transport: SupabaseHttpTransport,
  table: string
): PaginatedTenantRepository<EntityRecord> {
  return {
    async list(ctx, query = {}) {
      try {
        const limit = Math.min(Math.max(query.limit ?? 25, 1), 200);
        const offset = Math.max(query.offset ?? 0, 0);
        const params: Record<string, string | number | boolean | undefined> = {
          select: '*',
          tenant_id: `eq.${ctx.tenantId}`,
          limit,
          offset,
        };
        if (query.status) params.status = `eq.${query.status}`;
        if (query.sortBy) params.order = `${query.sortBy}.${query.sortDir === 'desc' ? 'desc' : 'asc'}`;

        const { rows, total } = await transport.selectTable<EntityRecord>(table, params, { includeCount: true });
        const finalTotal = total ?? offset + rows.length;
        return {
          items: rows,
          total: finalTotal,
          limit,
          offset,
          hasMore: offset + rows.length < finalTotal,
        };
      } catch (err) {
        throw mapAdapterError(err);
      }
    },
    async findById(ctx, id) {
      try {
        const { rows } = await transport.selectTable<EntityRecord>(table, {
          select: '*',
          tenant_id: `eq.${ctx.tenantId}`,
          id: `eq.${id}`,
          limit: 1,
        });
        return rows[0] ?? null;
      } catch (err) {
        throw mapAdapterError(err);
      }
    },
    async upsert(ctx, entity, expectedRevision) {
      try {
        if (expectedRevision !== undefined && entity.id) {
          const updated = await transport.updateWhere<EntityRecord>(
            table,
            {
              tenant_id: `eq.${ctx.tenantId}`,
              id: `eq.${entity.id}`,
              revision: `eq.${expectedRevision}`,
            },
            { ...entity, tenant_id: ctx.tenantId }
          );
          if (updated.length === 0) {
            throw new RepositoryError(
              'CONFLICT',
              `Optimistic concurrency conflict on "${table}" (${entity.id}).`,
              409,
              true
            );
          }
          return updated[0];
        }
        return await transport.insertRow<EntityRecord>(table, {
          ...entity,
          tenant_id: ctx.tenantId,
        });
      } catch (err) {
        throw mapAdapterError(err);
      }
    },
  };
}

export function createConnectedPilotRepositoryBundle(
  config: RuntimeModeConfig,
  fetchImpl?: typeof fetch
): PlatformRepositoryBundle {
  if (!config.valid) {
    throw new RepositoryError(
      'CONFIG_INVALID',
      `CONNECTED_PILOT configuration invalid (refusing silent fallback to DEMO): ${config.errors.join(' ')}`,
      500,
      false
    );
  }
  const transport = new SupabaseHttpTransport(config, fetchImpl);

  return {
    mode: 'CONNECTED_PILOT',
    organizations: makeSupabasePaginatedRepo(transport, 'organizations'),
    partners: makeSupabasePaginatedRepo(transport, 'partners'),
    venues: makeSupabasePaginatedRepo(transport, 'venues'),
    services: makeSupabasePaginatedRepo(transport, 'services'),
    inventory: makeSupabasePaginatedRepo(transport, 'inventory_buckets'),
    bookings: {
      async listByVenue(ctx, venueId) {
        try {
          const { rows } = await transport.selectTable<MultiServiceBooking>('booking_groups', {
            select: '*',
            tenant_id: `eq.${ctx.tenantId}`,
            venue_id: `eq.${venueId}`,
          });
          return rows;
        } catch (err) {
          throw mapAdapterError(err);
        }
      },
      async findByIdempotencyKey(ctx, idempotencyKey) {
        try {
          const { rows } = await transport.selectTable<MultiServiceBooking>('booking_groups', {
            select: '*',
            tenant_id: `eq.${ctx.tenantId}`,
            idempotency_key: `eq.${idempotencyKey}`,
            limit: 1,
          });
          return rows[0] ?? null;
        } catch (err) {
          throw mapAdapterError(err);
        }
      },
      async saveWithOptimisticLock(ctx, booking, expectedRevision) {
        try {
          const updated = await transport.updateWhere<EntityRecord>(
            'booking_groups',
            {
              tenant_id: `eq.${ctx.tenantId}`,
              id: `eq.${booking.id}`,
              revision: `eq.${expectedRevision}`,
            },
            { status: booking.status, metadata: booking }
          );
          if (updated.length === 0) {
            return { ok: false, error: 'Optimistic lock conflict: booking was modified concurrently.' };
          }
          return { ok: true };
        } catch (err) {
          const mapped = mapAdapterError(err);
          return { ok: false, error: mapped.message };
        }
      },
      async confirmAtomic(_ctx, input) {
        try {
          const result = await transport.callRpc<{ ok: boolean; revision?: number; duplicate?: boolean; error?: string }>(
            'confirm_booking_atomic',
            {
              p_booking_group_id: input.bookingGroupId,
              p_expected_revision: input.expectedRevision,
              p_idempotency_key: input.idempotencyKey,
            }
          );
          return result;
        } catch (err) {
          const mapped = mapAdapterError(err);
          return { ok: false, error: mapped.message };
        }
      },
    },
    orders: makeSupabasePaginatedRepo(transport, 'orders'),
    operationalTasks: {
      ...makeSupabasePaginatedRepo(transport, 'operational_tasks'),
      async updateStatus(ctx, taskId, status, note) {
        try {
          const updated = await transport.updateWhere<EntityRecord>(
            'operational_tasks',
            { tenant_id: `eq.${ctx.tenantId}`, id: `eq.${taskId}` },
            { status, note: note ?? null, updated_at: new Date().toISOString() }
          );
          if (updated.length === 0) {
            throw new RepositoryError('NOT_FOUND', `Operational task ${taskId} not found.`, 404);
          }
          return updated[0];
        } catch (err) {
          throw mapAdapterError(err);
        }
      },
    },
    financialLedger: {
      async appendIdempotentEntry(ctx, entry) {
        try {
          await transport.insertRow(
            'financial_ledger_entries',
            {
              tenant_id: ctx.tenantId,
              order_id: entry.orderId,
              account_code: entry.accountCode,
              entry_side: entry.amountVnd >= 0 ? 'CREDIT' : 'DEBIT',
              amount_minor: Math.abs(entry.amountVnd),
              currency: entry.currency,
              idempotency_key: entry.idempotencyKey,
              real_money_moved: false,
            },
            'tenant_id,idempotency_key'
          );
          return { ok: true, duplicate: false };
        } catch (err) {
          if (err instanceof SupabaseAdapterError && err.status === 409) {
            return { ok: true, duplicate: true };
          }
          throw mapAdapterError(err);
        }
      },
    },
    auditLogs: {
      async record(ctx, event) {
        try {
          await transport.insertRow('audit_events', {
            tenant_id: ctx.tenantId,
            actor_id: ctx.actorId,
            actor_role: ctx.actorRole,
            action: event.action,
            entity_type: event.entityType,
            entity_id: event.entityId,
            payload: event.payload ?? {},
          });
        } catch (err) {
          throw mapAdapterError(err);
        }
      },
    },
    async healthCheck() {
      const probe = await transport.probeHealth();
      return {
        mode: 'CONNECTED_PILOT',
        connected: probe.ok,
        checkedAt: new Date().toISOString(),
        schemaMigrationTarget: config.expectedSchemaMigration,
        latencyMs: probe.latencyMs,
        errors: probe.ok ? [] : [`Supabase health endpoint returned HTTP ${probe.status || 'unreachable'}.`],
      };
    },
  };
}

/**
 * Primary factory selecting either DEMO IndexedDB repositories or
 * CONNECTED_PILOT Supabase repositories. Fails loudly if CONNECTED_PILOT
 * is misconfigured — NEVER silently falls back to DEMO.
 */
export function createRepositoryBundle(
  config: RuntimeModeConfig,
  deps: { getDb: () => DemoDatabase; fetchImpl?: typeof fetch }
): PlatformRepositoryBundle {
  if (config.mode === 'CONNECTED_PILOT' || config.mode === 'PRODUCTION') {
    const bundle = createConnectedPilotRepositoryBundle(config, deps.fetchImpl);
    return config.mode === 'PRODUCTION'
      ? {
          ...bundle,
          mode: 'PRODUCTION',
          async healthCheck() {
            const report = await bundle.healthCheck();
            return { ...report, mode: 'PRODUCTION' };
          },
        }
      : bundle;
  }
  return createDemoRepositoryBundle(deps.getDb, config);
}
