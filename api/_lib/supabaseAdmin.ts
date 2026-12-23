// ============================================================================
// NTRIP PRO — RELEASE 12–13 · SHARED SERVER-SIDE SUPABASE ADMIN REST CLIENT
// Supports both NEW Supabase API keys (sb_publishable_*, sb_secret_*) and
// legacy JWT keys (anon / service_role), prioritizing new keys when set.
//
// CRITICAL AUTH RULE:
// - NEVER sends `Authorization: Bearer sb_secret_...` or `sb_publishable_...`.
// - New opaque keys are passed strictly via the `apikey` header.
// - Legacy JWT keys (`eyJ...`) are passed via both `apikey` and `Authorization`.
// - Runs exclusively in server-side functions; NEVER imported by browser bundles.
// ============================================================================

export type SupabasePublicKeySource = 'PUBLISHABLE' | 'LEGACY_ANON';
export type SupabaseSecretKeySource = 'SECRET' | 'LEGACY_SERVICE_ROLE';

export interface SupabaseAdminConfig {
  url: string;
  /** Resolved public key (prioritizes VITE_SUPABASE_PUBLISHABLE_KEY over VITE_SUPABASE_ANON_KEY). */
  anonKey: string;
  /** Resolved privileged server key (prioritizes SUPABASE_SECRET_KEY over SUPABASE_SERVICE_ROLE_KEY). */
  serviceRoleKey: string;
  publicKeySource?: SupabasePublicKeySource;
  secretKeySource?: SupabaseSecretKeySource;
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

export function isSecretSupabaseKey(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  if (trimmed.toLowerCase().includes('service_role')) return true;
  if (isLegacyJwtKey(trimmed)) {
    try {
      const base64 = trimmed.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as { role?: unknown };
      return payload.role === 'service_role' || payload.role === 'supabase_admin';
    } catch {
      return false;
    }
  }
  return false;
}

export function getSupabaseKeyDiagnostics(): {
  hasUrl: boolean;
  publicKeySource: SupabasePublicKeySource | 'NONE';
  secretKeySource: SupabaseSecretKeySource | 'NONE';
  missingEnvVars: string[];
  configError: string | null;
} {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const publishable = (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const legacyAnon = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY || '').trim();
  const legacyServiceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  const missingEnvVars: string[] = [];
  if (!url) missingEnvVars.push('VITE_SUPABASE_URL');
  if (!publishable && !legacyAnon) missingEnvVars.push('VITE_SUPABASE_PUBLISHABLE_KEY (or legacy VITE_SUPABASE_ANON_KEY)');
  if (!secretKey && !legacyServiceRole) missingEnvVars.push('SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY)');

  const resolvedPublic = publishable || legacyAnon;
  const resolvedSecret = secretKey || legacyServiceRole;

  let configError: string | null = null;
  if (resolvedPublic && isSecretSupabaseKey(resolvedPublic)) {
    configError = 'Public Supabase key variable holds a secret/service_role key. Use VITE_SUPABASE_PUBLISHABLE_KEY instead.';
  } else if (resolvedSecret && resolvedSecret.startsWith('sb_publishable_')) {
    configError = 'Server secret key variable holds a publishable key. Use SUPABASE_SECRET_KEY instead.';
  }

  return {
    hasUrl: Boolean(url),
    publicKeySource: publishable ? 'PUBLISHABLE' : legacyAnon ? 'LEGACY_ANON' : 'NONE',
    secretKeySource: secretKey ? 'SECRET' : legacyServiceRole ? 'LEGACY_SERVICE_ROLE' : 'NONE',
    missingEnvVars,
    configError,
  };
}

export function getSupabaseAdminConfig(): SupabaseAdminConfig | null {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishable = (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const legacyAnon = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY || '').trim();
  const legacyServiceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  const anonKey = publishable || legacyAnon;
  const serviceRoleKey = secretKey || legacyServiceRole;

  if (!url || !anonKey || !serviceRoleKey) return null;
  if (isSecretSupabaseKey(anonKey)) return null;
  if (serviceRoleKey.startsWith('sb_publishable_')) return null;

  return {
    url,
    anonKey,
    serviceRoleKey,
    publicKeySource: publishable ? 'PUBLISHABLE' : 'LEGACY_ANON',
    secretKeySource: secretKey ? 'SECRET' : 'LEGACY_SERVICE_ROLE',
  };
}

/**
 * Builds documented Supabase HTTP headers for privileged server calls:
 * - Always sets `apikey: <secretKey>`.
 * - Only sets `Authorization: Bearer <secretKey>` for LEGACY JWT keys (`eyJ...`).
 * - Opaque `sb_secret_*` keys MUST NOT be sent in `Authorization: Bearer`.
 */
export function buildSupabaseAdminHeaders(
  cfg: SupabaseAdminConfig,
  prefer?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    'Content-Type': 'application/json',
  };
  if (isLegacyJwtKey(cfg.serviceRoleKey)) {
    headers.Authorization = `Bearer ${cfg.serviceRoleKey}`;
  }
  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

export interface AdminQueryResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export async function supabaseAdminFetch<T>(
  cfg: SupabaseAdminConfig,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    prefer?: string;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<AdminQueryResult<T>> {
  const fetcher = options.fetchImpl ?? fetch;
  const headers = buildSupabaseAdminHeaders(cfg, options.prefer);

  try {
    const response = await fetcher(`${cfg.url}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    if (response.status === 204) {
      return { ok: true, status: 204, data: null };
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: `DB_HTTP_${response.status}`,
      };
    }
    const text = await response.text();
    const data = text ? (JSON.parse(text) as T) : null;
    return { ok: true, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null, error: 'DB_UNREACHABLE' };
  }
}

export function encodeFilterValue(value: string | number): string {
  return encodeURIComponent(String(value));
}

/**
 * Allocates a durable, strictly unique positive integer orderCode directly from
 * PostgreSQL sequence `public.payos_order_code_seq` via RPC `allocate_payos_order_code`.
 * NEVER falls back to Date.now() / Math.random() — fails closed if DB sequence is unavailable.
 */
export async function generateServerOrderCode(
  cfg: SupabaseAdminConfig,
  fetchImpl?: typeof fetch
): Promise<number> {
  const rpcRes = await supabaseAdminFetch<number | string>(
    cfg,
    '/rest/v1/rpc/allocate_payos_order_code',
    { method: 'POST', body: {}, fetchImpl }
  );
  if (!rpcRes.ok) {
    throw new Error(
      `ORDER_CODE_SEQUENCE_UNAVAILABLE: Unable to allocate unique payOS order code (${rpcRes.error ?? 'RPC_FAILED'}). Apply migration 0008.`
    );
  }
  const numeric = typeof rpcRes.data === 'string' ? Number.parseInt(rpcRes.data, 10) : Number(rpcRes.data);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) {
    throw new Error('ORDER_CODE_SEQUENCE_INVALID: RPC returned an invalid order code.');
  }
  return numeric;
}
