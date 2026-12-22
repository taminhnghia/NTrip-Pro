// ============================================================================
// NTRIP PRO — PHASE 16: BACKEND READINESS ADAPTER INTERFACES
// Prepares clean repository/provider contracts for future production migration.
// Active runtime remains 100% local DEMO adapters — zero external credentials.
// ============================================================================

import { APP_CONFIG } from '../config/app';

export interface AuthProviderAdapter {
  readonly mode: 'DEMO' | 'PRODUCTION';
  getCurrentActor(): { id: string; role: string; tenantId: string } | null;
  verifyAccess(action: string, resourceTenantId: string): boolean;
}

export interface TenantIsolationAdapter {
  readonly mode: 'DEMO' | 'PRODUCTION';
  scopeQuery<T extends { companyId?: string; venueId?: string }>(rows: T[], tenantId: string): T[];
}

export interface ResourceLockAdapter {
  readonly mode: 'DEMO' | 'PRODUCTION';
  acquireLocks(resourceIds: string[], startAt: string, endAt: string, ttlMs: number): Promise<{ acquired: boolean; lockToken?: string; reason?: string }>;
  releaseLocks(lockToken: string): Promise<void>;
}

export interface PaymentGatewayAdapter {
  readonly mode: 'DEMO' | 'PRODUCTION';
  chargeSimulatedDeposit(bookingId: string, amountVnd: number, idempotencyKey: string): Promise<{ ok: boolean; reference: string; realMoneyMoved: boolean }>;
  refundSimulated(bookingId: string, amountVnd: number, idempotencyKey: string): Promise<{ ok: boolean; reference: string; realMoneyMoved: boolean }>;
}

export interface NotificationProviderAdapter {
  readonly mode: 'DEMO' | 'PRODUCTION';
  send(recipient: string, channel: 'SMS' | 'EMAIL' | 'ZALO', title: string, body: string): Promise<{ ok: boolean; demoSimulated: boolean }>;
}

export interface AiProviderAdapter {
  readonly mode: 'RULE_BASED_LOCAL' | 'REMOTE_LLM_DISABLED';
  answer(prompt: string): Promise<{ text: string; engine: string }>;
}

export interface BackendProviderRegistry {
  auth: AuthProviderAdapter;
  tenant: TenantIsolationAdapter;
  locks: ResourceLockAdapter;
  payments: PaymentGatewayAdapter;
  notifications: NotificationProviderAdapter;
  ai: AiProviderAdapter;
  metadata: {
    environment: typeof APP_CONFIG.mode;
    usesLocalRepositories: boolean;
    productionSecurityActive: boolean;
    storageBackend: 'INDEXED_DB_LOCAL' | 'POSTGRESQL_REQUIRED';
    auditBackend: 'LOCAL_JOURNAL' | 'IMMUTABLE_SERVER_AUDIT';
  };
}

// ==================================================
// ACTIVE LOCAL DEMO ADAPTERS (NO EXTERNAL SECRETS)
// ==================================================

const localHeldLocks = new Map<string, { resourceIds: string[]; startAt: string; endAt: string; expiresAt: number }>();

export const demoBackendAdapters: BackendProviderRegistry = {
  auth: {
    mode: 'DEMO',
    getCurrentActor: () => ({ id: 'demo-manager', role: 'BRANCH_MANAGER', tenantId: 'grp-01' }),
    verifyAccess: (_action, _tenantId) => true, // Clearly NOT production security
  },
  tenant: {
    mode: 'DEMO',
    scopeQuery: (rows, tenantId) => rows.filter((r) => !r.companyId || r.companyId === tenantId || tenantId === 'ALL'),
  },
  locks: {
    mode: 'DEMO',
    acquireLocks: async (resourceIds, startAt, endAt, ttlMs) => {
      const now = Date.now();
      for (const [token, info] of localHeldLocks.entries()) {
        if (info.expiresAt <= now) localHeldLocks.delete(token);
      }
      const overlaps = (aS: string, aE: string, bS: string, bE: string) =>
        new Date(aS).getTime() < new Date(bE).getTime() && new Date(bS).getTime() < new Date(aE).getTime();

      for (const info of localHeldLocks.values()) {
        if (!overlaps(startAt, endAt, info.startAt, info.endAt)) continue;
        const clash = resourceIds.find((id) => info.resourceIds.includes(id));
        if (clash) return { acquired: false, reason: `Resource ${clash} is temporarily locked in DEMO session.` };
      }
      const token = `lock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      localHeldLocks.set(token, { resourceIds, startAt, endAt, expiresAt: now + ttlMs });
      return { acquired: true, lockToken: token };
    },
    releaseLocks: async (lockToken) => {
      localHeldLocks.delete(lockToken);
    },
  },
  payments: {
    mode: 'DEMO',
    chargeSimulatedDeposit: async (bookingId, _amountVnd, idempotencyKey) => ({
      ok: true,
      reference: `DEMO-DEP-${bookingId.slice(-6)}-${idempotencyKey.slice(-4)}`,
      realMoneyMoved: false,
    }),
    refundSimulated: async (bookingId, _amountVnd, idempotencyKey) => ({
      ok: true,
      reference: `DEMO-REF-${bookingId.slice(-6)}-${idempotencyKey.slice(-4)}`,
      realMoneyMoved: false,
    }),
  },
  notifications: {
    mode: 'DEMO',
    send: async () => ({ ok: true, demoSimulated: true }),
  },
  ai: {
    mode: 'RULE_BASED_LOCAL',
    answer: async (prompt) => ({
      text: `Local deterministic assistant processed query (${prompt.slice(0, 40)}). Paid LLM providers remain disabled in DEMO mode.`,
      engine: 'RULE_BASED_LOCAL',
    }),
  },
  metadata: {
    environment: APP_CONFIG.mode,
    usesLocalRepositories: true,
    productionSecurityActive: false,
    storageBackend: 'INDEXED_DB_LOCAL',
    auditBackend: 'LOCAL_JOURNAL',
  },
};
