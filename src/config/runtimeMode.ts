// ============================================================================
// NTRIP PRO — MEGA RELEASE 09 · SECTION 02
// Dual Backend Runtime Mode Configuration
// Supported modes:
//   - DEMO:            Local IndexedDB storage, simulated payments, demo roles.
//   - CONNECTED_PILOT: Hosted Supabase PostgreSQL + Auth (strict validation).
//
// CRITICAL: When CONNECTED_PILOT is explicitly selected and misconfigured or
// unreachable, the runtime MUST fail visibly and MUST NOT silently fall back
// to DEMO data.
// ============================================================================

import type { BackendRuntimePosture } from '../repositories/backendRepositoryInterfaces';

export type OperatingMode = 'DEMO' | 'CONNECTED_PILOT';

export interface RuntimeModeConfig {
  mode: OperatingMode;
  valid: boolean;
  errors: string[];
  warnings: string[];
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  apiBaseUrl: string | null;
  ntripApiBaseUrl: string | null;
  expectedSchemaMigration: string;
  externalAiEnabled: false;
  realPaymentsEnabled: false;
}

export const EXPECTED_SCHEMA_MIGRATION = '202612230003_pilot_constraints_and_triggers';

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

export function isLikelyServiceRoleKey(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().includes('service_role')) return true;
  if (trimmed.startsWith('sb_secret_')) return true;
  const jwtRole = decodeJwtRole(trimmed);
  return jwtRole === 'service_role' || jwtRole === 'supabase_admin';
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Pure validator for runtime mode environment variables. Accepts an explicit
 * env map for unit testing; defaults to Vite's `import.meta.env`.
 */
export function readRuntimeModeConfig(
  env?: Record<string, string | undefined>
): RuntimeModeConfig {
  const source: Record<string, string | undefined> =
    env ?? ((typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env) || {});

  const rawMode = (source.VITE_OPERATING_MODE ?? 'DEMO').trim().toUpperCase();
  const errors: string[] = [];
  const warnings: string[] = [];

  const mode: OperatingMode = rawMode === 'CONNECTED_PILOT' ? 'CONNECTED_PILOT' : 'DEMO';
  if (rawMode !== '' && rawMode !== 'DEMO' && rawMode !== 'CONNECTED_PILOT') {
    errors.push(`Unsupported VITE_OPERATING_MODE "${rawMode}". Expected "DEMO" or "CONNECTED_PILOT".`);
  }

  const supabaseUrl = (source.VITE_SUPABASE_URL ?? '').trim() || null;
  const supabaseAnonKey = (source.VITE_SUPABASE_ANON_KEY ?? '').trim() || null;
  const apiBaseUrl = (source.VITE_API_BASE_URL ?? '').trim() || null;
  const ntripApiBaseUrl = (source.VITE_NTRIP_API_BASE_URL ?? '').trim() || null;

  // Guard against leaking server-only credentials into public browser vars
  for (const [key, value] of Object.entries(source)) {
    if (!key.startsWith('VITE_') || !value) continue;
    if (key.includes('SERVICE_ROLE') || key.includes('SIGNING_SECRET') || key.includes('PRIVATE_KEY')) {
      errors.push(`Private credential name "${key}" must never use the public VITE_ prefix.`);
    }
  }

  if (supabaseAnonKey && isLikelyServiceRoleKey(supabaseAnonKey)) {
    errors.push('VITE_SUPABASE_ANON_KEY appears to be a privileged server key. Use only the public anon key.');
  }

  if (mode === 'CONNECTED_PILOT') {
    if (!supabaseUrl) {
      errors.push('CONNECTED_PILOT requires VITE_SUPABASE_URL to be configured.');
    } else if (!isValidHttpsUrl(supabaseUrl)) {
      errors.push('VITE_SUPABASE_URL must be an HTTPS URL (or localhost for isolated tests).');
    }
    if (!supabaseAnonKey) {
      errors.push('CONNECTED_PILOT requires VITE_SUPABASE_ANON_KEY to be configured.');
    } else if (supabaseAnonKey.length < 20) {
      errors.push('VITE_SUPABASE_ANON_KEY appears malformed (too short).');
    }
    if (!apiBaseUrl) {
      warnings.push('VITE_API_BASE_URL is unset; privileged server actions will remain disabled.');
    }
    if (!ntripApiBaseUrl) {
      warnings.push('VITE_NTRIP_API_BASE_URL is unset; live NTrip sync endpoints remain disabled.');
    }
  }

  return {
    mode,
    valid: errors.length === 0,
    errors,
    warnings,
    supabaseUrl,
    supabaseAnonKey,
    apiBaseUrl,
    ntripApiBaseUrl,
    expectedSchemaMigration: EXPECTED_SCHEMA_MIGRATION,
    externalAiEnabled: false,
    realPaymentsEnabled: false,
  };
}

export const ACTIVE_RUNTIME_CONFIG: RuntimeModeConfig = readRuntimeModeConfig();

export function getRuntimePosture(config: RuntimeModeConfig = ACTIVE_RUNTIME_CONFIG): BackendRuntimePosture {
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
  if (config.mode === 'CONNECTED_PILOT' && !config.valid) {
    throw new Error(
      `CONNECTED_PILOT configuration invalid (refusing silent fallback to DEMO): ${config.errors.join(' ')}`
    );
  }
}
