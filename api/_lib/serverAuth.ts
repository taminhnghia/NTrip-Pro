// ============================================================================
// NTRIP PRO — RELEASE 12 · REAL SERVER-SIDE AUTH & AUTHORIZATION MIDDLEWARE
// Verifies every Bearer JWT directly against Supabase GoTrue (/auth/v1/user),
// loads active organization memberships from PostgreSQL, and enforces tenant,
// role, and resource ownership checks. NEVER trusts client tenantId/role/userId.
// ============================================================================

import {
  encodeFilterValue,
  getSupabaseAdminConfig,
  getSupabaseKeyDiagnostics,
  isNewOpaqueSupabaseKey,
  supabaseAdminFetch,
  type SupabaseAdminConfig,
} from './supabaseAdmin.js';

export interface VerifiedMembership {
  tenantId: string;
  roleCode: string;
  status: string;
}

export interface AuthenticatedPrincipal {
  userId: string;
  email: string;
  memberships: VerifiedMembership[];
  isPlatformAdmin: boolean;
}

export type AuthFailure =
  | { ok: false; status: 503; code: 'NOT_CONFIGURED'; message: string; missingEnvVars?: string[] }
  | { ok: false; status: 401; code: 'UNAUTHORIZED' | 'TOKEN_INVALID_OR_EXPIRED'; message: string }
  | { ok: false; status: 500; code: 'AUTH_LOOKUP_FAILED'; message: string };

export type AuthSuccess = {
  ok: true;
  principal: AuthenticatedPrincipal;
  cfg: SupabaseAdminConfig;
};

export function extractBearerToken(
  headers: Record<string, string | string[] | undefined>
): string | null {
  const raw = headers.authorization ?? headers.Authorization;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  if (!value.startsWith('Bearer ')) return null;
  const token = value.slice(7).trim();
  if (!token || token.length < 20) return null;
  // NEVER treat Supabase API keys (sb_publishable_* or sb_secret_*) as user access JWTs
  if (isNewOpaqueSupabaseKey(token)) return null;
  return token;
}

/**
 * Verifies the caller's Bearer JWT with Supabase Auth and loads their ACTIVE
 * organization memberships from PostgreSQL. Rejects fabricated, malformed,
 * expired, revoked tokens, and opaque Supabase API keys with HTTP 401.
 */
export async function authenticateRequest(
  headers: Record<string, string | string[] | undefined>,
  options?: { fetchImpl?: typeof fetch; cfgOverride?: SupabaseAdminConfig | null }
): Promise<AuthSuccess | AuthFailure> {
  const cfg = options?.cfgOverride !== undefined ? options.cfgOverride : getSupabaseAdminConfig();
  if (!cfg) {
    const diag = getSupabaseKeyDiagnostics();
    return {
      ok: false,
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        diag.configError ??
        `Supabase authentication environment variables are missing: ${diag.missingEnvVars.join(', ')}.`,
      missingEnvVars: diag.missingEnvVars,
    };
  }

  const token = extractBearerToken(headers);
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing, malformed, or non-JWT Bearer access token.',
    };
  }

  const fetcher = options?.fetchImpl ?? fetch;
  let authUser: { id?: string; email?: string; banned_until?: string | null } | null = null;
  try {
    const authRes = await fetcher(`${cfg.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (authRes.status === 401 || authRes.status === 403) {
      return {
        ok: false,
        status: 401,
        code: 'TOKEN_INVALID_OR_EXPIRED',
        message: 'Access token is invalid, expired, or revoked.',
      };
    }
    if (!authRes.ok) {
      return {
        ok: false,
        status: 500,
        code: 'AUTH_LOOKUP_FAILED',
        message: 'Unable to verify session with identity provider.',
      };
    }
    authUser = (await authRes.json()) as { id?: string; email?: string; banned_until?: string | null };
  } catch {
    return {
      ok: false,
      status: 500,
      code: 'AUTH_LOOKUP_FAILED',
      message: 'Identity provider could not be reached.',
    };
  }

  if (!authUser?.id) {
    return {
      ok: false,
      status: 401,
      code: 'TOKEN_INVALID_OR_EXPIRED',
      message: 'Verified identity payload missing user ID.',
    };
  }

  if (authUser.banned_until && new Date(authUser.banned_until).getTime() > Date.now()) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Account is suspended.',
    };
  }

  const memberRes = await supabaseAdminFetch<
    Array<{ tenant_id: string; role_code: string; status: string }>
  >(
    cfg,
    `/rest/v1/organization_memberships?user_id=eq.${encodeFilterValue(authUser.id)}&status=eq.ACTIVE&select=tenant_id,role_code,status`,
    { fetchImpl: fetcher }
  );

  if (!memberRes.ok) {
    return {
      ok: false,
      status: 500,
      code: 'AUTH_LOOKUP_FAILED',
      message: 'Unable to verify organization memberships.',
    };
  }

  const memberships: VerifiedMembership[] = (memberRes.data ?? []).map((row) => ({
    tenantId: row.tenant_id,
    roleCode: row.role_code,
    status: row.status,
  }));

  return {
    ok: true,
    cfg,
    principal: {
      userId: authUser.id,
      email: (authUser.email ?? '').toLowerCase(),
      memberships,
      isPlatformAdmin: memberships.some((m) => m.roleCode === 'PLATFORM_ADMIN'),
    },
  };
}

export function hasTenantRole(
  principal: AuthenticatedPrincipal,
  tenantId: string,
  allowedRoles: readonly string[]
): boolean {
  if (principal.isPlatformAdmin) return true;
  return principal.memberships.some(
    (m) => m.tenantId === tenantId && m.status === 'ACTIVE' && allowedRoles.includes(m.roleCode)
  );
}

/**
 * Verifies whether the authenticated principal can access a specific booking
 * either as authorized tenant staff or as the owning customer (auth_user_id).
 */
export async function canAccessBooking(
  cfg: SupabaseAdminConfig,
  principal: AuthenticatedPrincipal,
  booking: { id: string; tenant_id: string; customer_id?: string | null },
  staffRoles: readonly string[],
  fetchImpl?: typeof fetch
): Promise<boolean> {
  if (hasTenantRole(principal, booking.tenant_id, staffRoles)) {
    return true;
  }
  if (!booking.customer_id) return false;
  const custRes = await supabaseAdminFetch<Array<{ id: string; auth_user_id: string | null }>>(
    cfg,
    `/rest/v1/customers?id=eq.${encodeFilterValue(booking.customer_id)}&tenant_id=eq.${encodeFilterValue(booking.tenant_id)}&select=id,auth_user_id&limit=1`,
    { fetchImpl }
  );
  if (!custRes.ok || !custRes.data?.length) return false;
  return custRes.data[0].auth_user_id === principal.userId;
}

export function getAllowedAppOrigin(): string | null {
  const raw = (process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
