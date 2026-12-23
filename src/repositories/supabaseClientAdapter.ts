// ============================================================================
// NTRIP PRO — MEGA RELEASE 09 · SECTIONS 04 & 05
// Dependency-Free Typed Supabase GoTrue + PostgREST HTTP Transport
//
// Security notes:
// - Holds Bearer access/refresh tokens strictly in JS memory (never localStorage).
// - Uses only the public anon key + authenticated user Bearer token.
// - Never fakes success when the server is unreachable or returns an error.
// - Enforces request timeouts via AbortController and correlation request IDs.
// ============================================================================

import type { RuntimeModeConfig } from '../config/runtimeMode';
import { isLikelyServiceRoleKey, isNewOpaqueSupabaseKey } from '../config/runtimeMode';

export interface SupabaseAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  userId: string;
  email: string;
  activeTenantId: string | null;
  activeBranchId: string | null;
}

export class SupabaseAdapterError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  readonly requestId: string;

  constructor(params: {
    code: string;
    message: string;
    status?: number;
    retryable?: boolean;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'SupabaseAdapterError';
    this.code = params.code;
    this.status = params.status ?? 0;
    this.retryable = params.retryable ?? false;
    this.requestId = params.requestId ?? `sb-${Date.now().toString(36)}`;
  }
}

export interface SupabaseRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  prefer?: string;
  timeoutMs?: number;
  requestId?: string;
  requireAuth?: boolean;
}

export class SupabaseHttpTransport {
  private readonly baseUrl: string;
  private readonly anonKey: string;
  private readonly keySource: RuntimeModeConfig['supabaseKeySource'];
  private readonly fetchImpl: typeof fetch;
  private session: SupabaseAuthSession | null = null;

  constructor(config: RuntimeModeConfig, fetchImpl?: typeof fetch) {
    const publicKey = config.supabasePublishableKey ?? config.supabaseAnonKey;
    if (
      (config.mode !== 'CONNECTED_PILOT' && config.mode !== 'PRODUCTION') ||
      !config.valid ||
      !config.supabaseUrl ||
      !publicKey
    ) {
      throw new SupabaseAdapterError({
        code: 'CONFIG_INVALID',
        message: 'SupabaseHttpTransport requires a valid CONNECTED_PILOT or PRODUCTION configuration.',
        status: 500,
        retryable: false,
      });
    }
    if (isLikelyServiceRoleKey(publicKey)) {
      throw new SupabaseAdapterError({
        code: 'CONFIG_INVALID',
        message: 'Refusing to initialize browser transport with a privileged server key.',
        status: 500,
        retryable: false,
      });
    }
    this.baseUrl = config.supabaseUrl.replace(/\/+$/, '');
    this.anonKey = publicKey;
    this.keySource = config.supabaseKeySource ?? 'LEGACY_ANON';
    this.fetchImpl = fetchImpl ?? ((...args) => fetch(...args));
  }

  getKeySource(): RuntimeModeConfig['supabaseKeySource'] {
    return this.keySource;
  }

  getSession(): SupabaseAuthSession | null {
    return this.session ? { ...this.session } : null;
  }

  setTenantContext(tenantId: string, branchId?: string | null): void {
    if (!this.session) {
      throw new SupabaseAdapterError({
        code: 'AUTH_REQUIRED',
        message: 'Cannot switch tenant without an active authenticated session.',
        status: 401,
      });
    }
    this.session = {
      ...this.session,
      activeTenantId: tenantId,
      activeBranchId: branchId ?? null,
    };
  }

  clearSession(): void {
    this.session = null;
  }

  private async request<T>(path: string, options: SupabaseRequestOptions = {}): Promise<{ data: T; headers: Headers }> {
    const requestId = options.requestId ?? `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    if (options.requireAuth && !this.session) {
      throw new SupabaseAdapterError({
        code: 'AUTH_REQUIRED',
        message: 'An authenticated session is required for this request.',
        status: 401,
        requestId,
      });
    }

    const url = new URL(`${this.baseUrl}${path}`);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }

    // Always send public key via `apikey`; NEVER place sb_publishable_*/sb_secret_* in Authorization Bearer
    const headers: Record<string, string> = {
      apikey: this.anonKey,
      'Content-Type': 'application/json',
      'x-request-id': requestId,
    };
    if (this.session?.accessToken && !isNewOpaqueSupabaseKey(this.session.accessToken)) {
      headers.Authorization = `Bearer ${this.session.accessToken}`;
    }
    if (options.prefer) {
      headers.Prefer = options.prefer;
    }

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? 10_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetchImpl(url.toString(), {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        const code =
          response.status === 401
            ? 'AUTH_REQUIRED'
            : response.status === 403
              ? 'FORBIDDEN'
              : response.status === 404
                ? 'NOT_FOUND'
                : response.status === 409
                  ? 'CONFLICT'
                  : response.status === 429
                    ? 'RATE_LIMITED'
                    : 'HTTP_ERROR';
        throw new SupabaseAdapterError({
          code,
          message: `Supabase request failed (${response.status}).`,
          status: response.status,
          retryable: response.status === 429 || response.status >= 500,
          requestId,
        });
      }

      if (response.status === 204) {
        return { data: undefined as T, headers: response.headers };
      }
      const data = (await response.json()) as T;
      return { data, headers: response.headers };
    } catch (err) {
      if (err instanceof SupabaseAdapterError) throw err;
      throw new SupabaseAdapterError({
        code: 'NETWORK',
        message: 'Unable to reach hosted Supabase endpoint.',
        status: 0,
        retryable: true,
        requestId,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- GoTrue Auth Operations (tokens remain in JS memory only) ----

  async signInWithPassword(email: string, password: string): Promise<SupabaseAuthSession> {
    const { data } = await this.request<{
      access_token: string;
      refresh_token: string;
      expires_in: number;
      user: { id: string; email?: string };
    }>('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), password },
    });

    this.session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
      userId: data.user.id,
      email: data.user.email ?? email.trim().toLowerCase(),
      activeTenantId: null,
      activeBranchId: null,
    };
    return { ...this.session };
  }

  async signUpWithPassword(
    email: string,
    password: string,
    options?: { redirectTo?: string; fullName?: string }
  ): Promise<{ userId: string | null; confirmationRequired: boolean }> {
    const { data } = await this.request<{
      user?: { id?: string; email_confirmed_at?: string | null };
      id?: string;
      session?: { access_token?: string; refresh_token?: string; expires_in?: number } | null;
    }>('/auth/v1/signup', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        password,
        data: options?.fullName ? { full_name: options.fullName.trim() } : undefined,
      },
      query: options?.redirectTo ? { redirect_to: options.redirectTo } : undefined,
    });

    if (data.session?.access_token && data.session.refresh_token && (data.user?.id || data.id)) {
      this.session = {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAtMs: Date.now() + (data.session.expires_in ?? 3600) * 1000,
        userId: (data.user?.id ?? data.id) as string,
        email: email.trim().toLowerCase(),
        activeTenantId: null,
        activeBranchId: null,
      };
      return { userId: this.session.userId, confirmationRequired: false };
    }
    return { userId: data.user?.id ?? data.id ?? null, confirmationRequired: true };
  }

  async sendPasswordRecovery(email: string, redirectTo?: string): Promise<void> {
    await this.request('/auth/v1/recover', {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
      query: redirectTo ? { redirect_to: redirectTo } : undefined,
    });
  }

  async enrollTotpMfa(friendlyName = 'NTrip Pro Admin'): Promise<{ factorId: string; qrCode?: string; secret?: string }> {
    const { data } = await this.request<{
      id: string;
      totp?: { qr_code?: string; secret?: string };
    }>('/auth/v1/factors', {
      method: 'POST',
      body: { factor_type: 'totp', friendly_name: friendlyName },
      requireAuth: true,
    });
    return {
      factorId: data.id,
      qrCode: data.totp?.qr_code,
      secret: data.totp?.secret,
    };
  }

  async verifyTotpMfa(factorId: string, code: string): Promise<{ verified: boolean }> {
    const { data: challenge } = await this.request<{ id: string }>(
      `/auth/v1/factors/${encodeURIComponent(factorId)}/challenge`,
      { method: 'POST', body: {}, requireAuth: true }
    );
    await this.request(`/auth/v1/factors/${encodeURIComponent(factorId)}/verify`, {
      method: 'POST',
      body: { challenge_id: challenge.id, code: code.trim() },
      requireAuth: true,
    });
    return { verified: true };
  }

  async refreshSession(): Promise<SupabaseAuthSession> {
    if (!this.session?.refreshToken) {
      throw new SupabaseAdapterError({
        code: 'AUTH_REQUIRED',
        message: 'No refresh token is held in memory.',
        status: 401,
      });
    }
    const { data } = await this.request<{
      access_token: string;
      refresh_token: string;
      expires_in: number;
      user: { id: string; email?: string };
    }>('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: this.session.refreshToken },
    });

    this.session = {
      ...this.session,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
      userId: data.user?.id ?? this.session.userId,
      email: data.user?.email ?? this.session.email,
    };
    return { ...this.session };
  }

  async signOut(): Promise<void> {
    try {
      if (this.session?.accessToken) {
        await this.request('/auth/v1/logout', { method: 'POST', requireAuth: true });
      }
    } finally {
      this.clearSession();
    }
  }

  // ---- PostgREST Table & RPC Helpers ----

  async selectTable<T>(
    table: string,
    query: Record<string, string | number | boolean | undefined> = {},
    options?: { includeCount?: boolean; requireAuth?: boolean }
  ): Promise<{ rows: T[]; total: number | null }> {
    const { data, headers } = await this.request<T[]>(`/rest/v1/${encodeURIComponent(table)}`, {
      method: 'GET',
      query,
      prefer: options?.includeCount ? 'count=exact' : undefined,
      requireAuth: options?.requireAuth ?? true,
    });
    const contentRange = headers.get('content-range');
    const totalMatch = contentRange?.split('/')[1];
    const parsedTotal = totalMatch && totalMatch !== '*' ? Number.parseInt(totalMatch, 10) : null;
    return {
      rows: Array.isArray(data) ? data : [],
      total: Number.isFinite(parsedTotal) ? parsedTotal : null,
    };
  }

  async insertRow<T>(table: string, payload: Record<string, unknown>, onConflict?: string): Promise<T> {
    const prefer = onConflict ? 'resolution=ignore-duplicates,return=representation' : 'return=representation';
    const { data } = await this.request<T[]>(`/rest/v1/${encodeURIComponent(table)}`, {
      method: 'POST',
      body: payload,
      query: onConflict ? { on_conflict: onConflict } : undefined,
      prefer,
      requireAuth: true,
    });
    if (!Array.isArray(data) || data.length === 0) {
      throw new SupabaseAdapterError({
        code: 'CONFLICT',
        message: `Row insert into "${table}" returned no persisted record.`,
        status: 409,
      });
    }
    return data[0];
  }

  async updateWhere<T>(
    table: string,
    filters: Record<string, string>,
    patch: Record<string, unknown>
  ): Promise<T[]> {
    const { data } = await this.request<T[]>(`/rest/v1/${encodeURIComponent(table)}`, {
      method: 'PATCH',
      body: patch,
      query: filters,
      prefer: 'return=representation',
      requireAuth: true,
    });
    return Array.isArray(data) ? data : [];
  }

  async callRpc<T>(fnName: string, args: Record<string, unknown>): Promise<T> {
    const { data } = await this.request<T>(`/rest/v1/rpc/${encodeURIComponent(fnName)}`, {
      method: 'POST',
      body: args,
      requireAuth: true,
    });
    return data;
  }

  async probeHealth(): Promise<{ ok: boolean; latencyMs: number; status: number }> {
    const start = Date.now();
    try {
      await this.request('/auth/v1/health', { method: 'GET', timeoutMs: 5000 });
      return { ok: true, latencyMs: Date.now() - start, status: 200 };
    } catch (err) {
      const status = err instanceof SupabaseAdapterError ? err.status : 0;
      return { ok: false, latencyMs: Date.now() - start, status };
    }
  }
}
