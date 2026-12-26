// ============================================================================
// NTRIP PRO — MEGA RELEASE 09–11 · 3-MODE RUNTIME CONFIGURATION
// Supported modes:
//   - DEMO:            Local IndexedDB storage, simulated payments, demo roles.
//   - CONNECTED_PILOT: Hosted Supabase PostgreSQL + Auth (simulated payments).
//   - PRODUCTION:      Hosted Supabase + server-verified auth + live payOS API
//                      (strict validation; NEVER silently falls back to DEMO).
// ============================================================================

import type { BackendRuntimePosture } from '../repositories/backendRepositoryInterfaces';

export type OperatingMode = 'DEMO' | 'CONNECTED_PILOT' | 'PRODUCTION';

export interface RuntimeModeConfig {
  mode: OperatingMode;
  valid: boolean;
  errors: string[];
  warnings: string[];
  missingEnvVars: string[];
  supabaseUrl: string | null;
  /** Resolved public client key (prioritizes VITE_SUPABASE_PUBLISHABLE_KEY over VITE_SUPABASE_ANON_KEY). */
  supabaseAnonKey: string | null;
  supabasePublishableKey: string | null;
  supabaseKeySource: 'PUBLISHABLE' | 'LEGACY_ANON' | 'NONE';
  apiBaseUrl: string | null;
  ntripApiBaseUrl: string | null;
  expectedSchemaMigration: string;
  latestCommercialMigration: string;
  externalAiEnabled: false;
  realPaymentsEnabled: boolean;
}

/** Release 10 baseline schema migration (preserved for backwards checks). */
export const EXPECTED_SCHEMA_MIGRATION = '202612230005_atomic_booking_v2_and_finance';

/** Release 11 commercial schema migration adding storage, notifications, and payOS. */
export const LATEST_COMMERCIAL_MIGRATION = '202612230006_storage_notifications_and_payos';

export const REQUIRED_SCHEMA_MIGRATIONS = [
  '202612230001_ntrip_pro_foundation',
  '202612230002_rls_and_security',
  '202612230003_pilot_constraints_and_triggers',
  '202612230004_security_hardening_and_tracking',
  '202612230005_atomic_booking_v2_and_finance',
  '202612230006_storage_notifications_and_payos',
] as const;

/** Release 12 security hotfix migration unlocking live payment intents, vouchers, and workers. */
export const RELEASE12_MIGRATION = '202612230007_release12_security_and_workers';

/** Release 13 migration adding durable orderCode RPC, manual refund tracking, and RLS tightening. */
export const RELEASE13_MIGRATION = '202612230008_release13_supabase_keys_and_go_live';

/** Ultra Engineering Prompt 01 migration adding setup verification runs, refund evidence check, and atomic v3 hold RPC. */
export const ULTRA01_MIGRATION = '202612230009_ultra01_unified_ops_and_diagnostics';

/** Complete forward-only migration version history required for Ultra 01 acceptance. */
export const ALL_EXPECTED_MIGRATION_VERSIONS = [
  '202612230001',
  '202612230002',
  '202612230003',
  '202612230004',
  '202612230005',
  '202612230006',
  '202612230007',
  '202612230008',
  '202612230009',
] as const;

const FORBIDDEN_PUBLIC_KEY_FRAGMENTS = [
  'SERVICE_ROLE',
  'SECRET_KEY',
  'SUPABASE_SECRET',
  'SIGNING_SECRET',
  'PRIVATE_KEY',
  'PAYOS_CLIENT_ID',
  'PAYOS_API_KEY',
  'PAYOS_CHECKSUM_KEY',
  'RESEND_API_KEY',
  'CRON_SECRET',
  'SUPABASE_DB_URL',
  'GEMINI_API_KEY',
];

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
          ? Buffer.from(padded, 'base64').toString('utf8')
          : null;
    if (!json) return null;
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function isLegacyJwtKey(value: string): boolean {
  const trimmed = value.trim();
  const parts = trimmed.split('.');
  return parts.length === 3 && trimmed.startsWith('eyJ') && parts.every((p) => p.length > 0);
}

export function isNewOpaqueSupabaseKey(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('sb_publishable_') || trimmed.startsWith('sb_secret_');
}

export function isLikelyServiceRoleKey(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().includes('service_role')) return true;
  if (trimmed.startsWith('sb_secret_')) return true;
  const jwtRole = decodeJwtRole(trimmed);
  return jwtRole === 'service_role' || jwtRole === 'supabase_admin';
}

function isValidHttpsUrl(raw: string, allowLocalhost = true): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    return allowLocalhost && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

/**
 * Pure validator for runtime mode environment variables. Accepts an explicit
 * env map for unit testing; defaults to Vite's `import.meta.env`.
 * Prioritizes `VITE_SUPABASE_PUBLISHABLE_KEY` over legacy `VITE_SUPABASE_ANON_KEY`.
 */
export function readRuntimeModeConfig(
  env?: Record<string, string | undefined>
): RuntimeModeConfig {
  const source: Record<string, string | undefined> =
    env ?? ((typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env) || {});

  const rawMode = (source.VITE_OPERATING_MODE ?? 'DEMO').trim().toUpperCase();
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingEnvVars: string[] = [];

  let mode: OperatingMode = 'DEMO';
  if (rawMode === 'CONNECTED_PILOT') {
    mode = 'CONNECTED_PILOT';
  } else if (rawMode === 'PRODUCTION') {
    mode = 'PRODUCTION';
  } else if (rawMode !== '' && rawMode !== 'DEMO') {
    errors.push(
      `Unsupported VITE_OPERATING_MODE "${rawMode}". Expected "DEMO", "CONNECTED_PILOT", or "PRODUCTION".`
    );
  }

  const supabaseUrl = (source.VITE_SUPABASE_URL ?? '').trim() || null;
  const publishableKey = (source.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim() || null;
  const legacyAnonKey = (source.VITE_SUPABASE_ANON_KEY ?? '').trim() || null;
  const supabaseKeySource: RuntimeModeConfig['supabaseKeySource'] = publishableKey
    ? 'PUBLISHABLE'
    : legacyAnonKey
      ? 'LEGACY_ANON'
      : 'NONE';
  const supabaseAnonKey = publishableKey ?? legacyAnonKey;
  const activeKeyName = publishableKey ? 'VITE_SUPABASE_PUBLISHABLE_KEY' : 'VITE_SUPABASE_ANON_KEY';
  const apiBaseUrl = (source.VITE_API_BASE_URL ?? '').trim() || null;
  const ntripApiBaseUrl = (source.VITE_NTRIP_API_BASE_URL ?? '').trim() || null;

  // Guard against leaking server-only credentials into public browser vars
  for (const [key, value] of Object.entries(source)) {
    if (!key.startsWith('VITE_') || !value) continue;
    const upperKey = key.toUpperCase();
    if (FORBIDDEN_PUBLIC_KEY_FRAGMENTS.some((fragment) => upperKey.includes(fragment))) {
      errors.push(`Private credential name "${key}" must never use the public VITE_ prefix.`);
    }
  }

  if (publishableKey && isLikelyServiceRoleKey(publishableKey)) {
    errors.push('VITE_SUPABASE_PUBLISHABLE_KEY appears to be a privileged server key. Use only the public publishable key.');
  }
  if (legacyAnonKey && isLikelyServiceRoleKey(legacyAnonKey)) {
    errors.push('VITE_SUPABASE_ANON_KEY appears to be a privileged server key. Use only the public anon key.');
  }

  if (mode === 'CONNECTED_PILOT' || mode === 'PRODUCTION') {
    const allowLocalhost = mode === 'CONNECTED_PILOT';
    if (!supabaseUrl) {
      missingEnvVars.push('VITE_SUPABASE_URL');
      errors.push(`${mode} requires VITE_SUPABASE_URL to be configured.`);
    } else if (!isValidHttpsUrl(supabaseUrl, allowLocalhost)) {
      errors.push(
        mode === 'PRODUCTION'
          ? 'PRODUCTION requires VITE_SUPABASE_URL to use HTTPS.'
          : 'VITE_SUPABASE_URL must be an HTTPS URL (or localhost for isolated tests).'
      );
    }
    if (!supabaseAnonKey) {
      missingEnvVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');
      errors.push(
        `${mode} requires VITE_SUPABASE_PUBLISHABLE_KEY (or legacy VITE_SUPABASE_ANON_KEY) to be configured.`
      );
    } else if (supabaseAnonKey.length < 20) {
      errors.push(`${activeKeyName} appears malformed (too short).`);
    } else if (supabaseKeySource === 'LEGACY_ANON') {
      warnings.push('Using legacy VITE_SUPABASE_ANON_KEY fallback. Consider migrating to VITE_SUPABASE_PUBLISHABLE_KEY.');
    }
    if (mode === 'PRODUCTION') {
      if (!apiBaseUrl) {
        missingEnvVars.push('VITE_API_BASE_URL');
        errors.push('PRODUCTION requires VITE_API_BASE_URL to be configured for server-side payments and webhooks.');
      } else if (!isValidHttpsUrl(apiBaseUrl, false)) {
        errors.push('PRODUCTION requires VITE_API_BASE_URL to use HTTPS.');
      }
      if (!source.VITE_SENTRY_DSN) {
        warnings.push('VITE_SENTRY_DSN is unset; remote error alerting is not yet configured.');
      }
    } else if (!apiBaseUrl) {
      warnings.push('VITE_API_BASE_URL is unset; privileged server actions will remain disabled.');
    }
    if (!ntripApiBaseUrl) {
      warnings.push('VITE_NTRIP_API_BASE_URL is unset; live NTrip sync endpoints remain disabled.');
    }
  }

  const valid = errors.length === 0;
  const realPaymentsEnabled = mode === 'PRODUCTION' && valid;

  return {
    mode,
    valid,
    errors,
    warnings,
    missingEnvVars,
    supabaseUrl,
    supabaseAnonKey,
    supabasePublishableKey: supabaseAnonKey,
    supabaseKeySource,
    apiBaseUrl,
    ntripApiBaseUrl,
    expectedSchemaMigration: EXPECTED_SCHEMA_MIGRATION,
    latestCommercialMigration: LATEST_COMMERCIAL_MIGRATION,
    externalAiEnabled: false,
    realPaymentsEnabled,
  };
}

export const ACTIVE_RUNTIME_CONFIG: RuntimeModeConfig = readRuntimeModeConfig();

export function getRuntimePosture(config: RuntimeModeConfig = ACTIVE_RUNTIME_CONFIG): BackendRuntimePosture {
  if (config.mode === 'PRODUCTION') {
    return {
      storageBackend: 'HOSTED_POSTGRESQL',
      authMode: 'SERVER_VERIFIED_SESSION',
      paymentsMode: config.realPaymentsEnabled ? 'LIVE_GATEWAY' : 'SIMULATED_DEMO_NO_REAL_MONEY',
      productionSecurityActive: config.valid,
    };
  }
  if (config.mode === 'CONNECTED_PILOT') {
    return {
      storageBackend: 'HOSTED_POSTGRESQL',
      authMode: 'SERVER_VERIFIED_SESSION',
      paymentsMode: 'SIMULATED_DEMO_NO_REAL_MONEY',
      productionSecurityActive: config.valid,
    };
  }
  return {
    storageBackend: 'INDEXED_DB_LOCAL',
    authMode: 'CLIENT_DEMO_ONLY_NOT_PRODUCTION_RBAC',
    paymentsMode: 'SIMULATED_DEMO_NO_REAL_MONEY',
    productionSecurityActive: false,
  };
}

export function assertConnectedPilotReady(config: RuntimeModeConfig = ACTIVE_RUNTIME_CONFIG): void {
  if ((config.mode === 'CONNECTED_PILOT' || config.mode === 'PRODUCTION') && !config.valid) {
    throw new Error(
      `${config.mode} configuration invalid (refusing silent fallback to DEMO): ${config.errors.join(' ')}`
    );
  }
}

export function assertProductionReady(config: RuntimeModeConfig = ACTIVE_RUNTIME_CONFIG): void {
  if (config.mode !== 'PRODUCTION') {
    throw new Error(`Expected PRODUCTION mode, received ${config.mode}.`);
  }
  if (!config.valid) {
    throw new Error(
      `PRODUCTION configuration invalid (refusing silent fallback to DEMO): ${config.errors.join(' ')}`
    );
  }
}
