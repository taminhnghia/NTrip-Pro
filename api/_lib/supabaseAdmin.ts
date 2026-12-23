// ============================================================================
// NTRIP PRO — RELEASE 12 · SHARED SERVER-SIDE SUPABASE ADMIN REST CLIENT
// Runs exclusively in Vercel Serverless Functions using process.env.
// NEVER imported by frontend browser bundles.
// ============================================================================

export interface SupabaseAdminConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function getSupabaseAdminConfig(): SupabaseAdminConfig | null {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey || !anonKey) return null;
  return { url, anonKey, serviceRoleKey };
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
  const headers: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    Authorization: `Bearer ${cfg.serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) headers.Prefer = options.prefer;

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

export async function generateServerOrderCode(
  cfg: SupabaseAdminConfig,
  fetchImpl?: typeof fetch
): Promise<number> {
  // Prefer durable PostgreSQL sequence when available; fallback to high-entropy positive integer
  const rpcRes = await supabaseAdminFetch<number | Array<{ nextval?: number }>>(
    cfg,
    '/rest/v1/rpc/nextval',
    { method: 'POST', body: { sequence_name: 'public.payos_order_code_seq' }, fetchImpl }
  );
  if (rpcRes.ok && typeof rpcRes.data === 'number' && Number.isSafeInteger(rpcRes.data) && rpcRes.data > 0) {
    return rpcRes.data;
  }
  const ts = Date.now() % 1_000_000_000_000;
  const rand = Math.floor(Math.random() * 900 + 100);
  return ts * 1000 + rand;
}
