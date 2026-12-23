import {
  buildSupabaseAdminHeaders,
  getSupabaseAdminConfig,
  getSupabaseKeyDiagnostics,
} from './_lib/supabaseAdmin';

interface ApiReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  status(code: number): ApiRes;
  json(payload: unknown): void;
}

export type WizardReadinessStatus = 'NOT_CONFIGURED' | 'CONFIGURED' | 'VERIFIED' | 'ERROR';
type IntegrationStatus = 'CONNECTED' | 'DEGRADED' | 'DISCONNECTED' | 'NOT_CONFIGURED' | 'BLOCKED' | 'NOT_VERIFIED';

export interface SetupCheckItem {
  id: number;
  key: string;
  label: string;
  status: WizardReadinessStatus;
  detail: string;
  missingEnvVars: string[];
  officialUrl?: string;
}

const TARGET_MIGRATION = '202612230008_release13_supabase_keys_and_go_live';

/**
 * Production System Health & Setup Wizard V3 Readiness Probe (Release 13).
 * - Supports NEW Supabase API keys (VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY)
 *   with legacy JWT fallbacks (VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).
 * - Never treats sb_secret_* or sb_publishable_* as JWT Bearer tokens.
 * - Never marks an unprobed external service as CONNECTED / VERIFIED solely from env vars.
 * - Pass ?probe=1 to execute real read-only connectivity checks against Supabase Auth, DB, and Storage.
 * - Exposes zero secrets, tokens, or personal data.
 */
export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const rawProbe = req.query?.probe;
  const runProbe = (Array.isArray(rawProbe) ? rawProbe[0] : rawProbe) === '1';

  const mode = (process.env.VITE_OPERATING_MODE || 'DEMO').toUpperCase();
  const keyDiag = getSupabaseKeyDiagnostics();
  const dbCfg = getSupabaseAdminConfig();

  const hasPayOs = Boolean(process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY);
  const payOsMissing = [
    !process.env.PAYOS_CLIENT_ID ? 'PAYOS_CLIENT_ID' : null,
    !process.env.PAYOS_API_KEY ? 'PAYOS_API_KEY' : null,
    !process.env.PAYOS_CHECKSUM_KEY ? 'PAYOS_CHECKSUM_KEY' : null,
  ].filter(Boolean) as string[];

  const hasResend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const resendMissing = [
    !process.env.RESEND_API_KEY ? 'RESEND_API_KEY' : null,
    !process.env.EMAIL_FROM ? 'EMAIL_FROM' : null,
  ].filter(Boolean) as string[];

  const hasCron = Boolean(process.env.CRON_SECRET);
  const hasNTrip = Boolean(process.env.VITE_NTRIP_API_BASE_URL || process.env.NTRIP_WEBHOOK_URL);
  const appOrigin = (process.env.APP_URL || process.env.VITE_PUBLIC_APP_URL || '').trim();
  const isHttpsDomain = appOrigin.startsWith('https://');
  const hasSentry = Boolean(process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN);

  // Real read-only probe statuses (only when ?probe=1 and config is valid)
  let authProbe: { status: WizardReadinessStatus; detail: string } = {
    status: keyDiag.hasUrl && keyDiag.publicKeySource !== 'NONE' ? 'CONFIGURED' : 'NOT_CONFIGURED',
    detail: keyDiag.hasUrl && keyDiag.publicKeySource !== 'NONE'
      ? 'Đã cấu hình — nhấn Kiểm tra kết nối để gọi /auth/v1/health.'
      : 'Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY.',
  };

  let dbProbe: { status: WizardReadinessStatus; detail: string } = {
    status: dbCfg ? 'CONFIGURED' : 'NOT_CONFIGURED',
    detail: dbCfg
      ? 'Đã cấu hình — nhấn Kiểm tra kết nối để xác minh bảng schema_migrations.'
      : keyDiag.configError ?? 'Thiếu cấu hình Supabase server key.',
  };

  let storageProbe: { status: WizardReadinessStatus; detail: string } = {
    status: dbCfg ? 'CONFIGURED' : 'NOT_CONFIGURED',
    detail: dbCfg
      ? 'Đã cấu hình — nhấn Kiểm tra kết nối để kiểm tra buckets.'
      : 'Chờ cấu hình Supabase.',
  };

  if (runProbe && dbCfg) {
    // 1. Real Auth Health Check (publishable key in apikey header only)
    try {
      const aRes = await fetch(`${dbCfg.url}/auth/v1/health`, {
        method: 'GET',
        headers: { apikey: dbCfg.anonKey },
      });
      if (aRes.ok) {
        authProbe = { status: 'VERIFIED', detail: `Supabase Auth phản hồi HTTP ${aRes.status}.` };
      } else {
        authProbe = { status: 'ERROR', detail: `Supabase Auth lỗi HTTP ${aRes.status}. Kiểm tra URL và Publishable Key.` };
      }
    } catch {
      authProbe = { status: 'ERROR', detail: 'Không thể kết nối tới Supabase Auth.' };
    }

    // 2. Real Database & Migration Tracking Check (new secret key via apikey ONLY, legacy JWT via Bearer too)
    try {
      const mRes = await fetch(
        `${dbCfg.url}/rest/v1/schema_migrations?select=version&order=version.desc&limit=10`,
        { method: 'GET', headers: buildSupabaseAdminHeaders(dbCfg) }
      );
      if (mRes.ok) {
        const rows = (await mRes.json()) as Array<{ version?: string }>;
        const latest = rows?.[0]?.version ?? '';
        if (latest >= '202612230008') {
          dbProbe = { status: 'VERIFIED', detail: `Đã áp dụng đầy đủ migrations (mới nhất: ${latest}).` };
        } else {
          dbProbe = {
            status: 'ERROR',
            detail: `Thiếu migration mới nhất (hiện tại: ${latest || 'trống'}, cần: 202612230008).`,
          };
        }
      } else {
        dbProbe = {
          status: 'ERROR',
          detail: `Truy vấn schema_migrations lỗi HTTP ${mRes.status}. Kiểm tra SUPABASE_SECRET_KEY và đã chạy migration 0001–0008.`,
        };
      }
    } catch {
      dbProbe = { status: 'ERROR', detail: 'Không thể kết nối tới Supabase PostgREST.' };
    }

    // 3. Real Storage Bucket Check
    try {
      const sRes = await fetch(`${dbCfg.url}/storage/v1/bucket`, {
        method: 'GET',
        headers: buildSupabaseAdminHeaders(dbCfg),
      });
      if (sRes.ok) {
        const buckets = (await sRes.json()) as Array<{ id?: string }>;
        const ids = new Set(buckets.map((b) => b.id ?? ''));
        const hasBoth = ids.has('ntrip-public-media') && ids.has('ntrip-private-docs');
        storageProbe = hasBoth
          ? { status: 'VERIFIED', detail: 'Đã xác minh 2 buckets: ntrip-public-media & ntrip-private-docs.' }
          : { status: 'ERROR', detail: 'Thiếu bucket ntrip-public-media hoặc ntrip-private-docs. Chạy migration 0006.' };
      } else {
        storageProbe = { status: 'ERROR', detail: `Kiểm tra Storage lỗi HTTP ${sRes.status}.` };
      }
    } catch {
      storageProbe = { status: 'ERROR', detail: 'Không thể kết nối tới Supabase Storage.' };
    }
  } else if (keyDiag.configError) {
    authProbe = { status: 'ERROR', detail: keyDiag.configError };
    dbProbe = { status: 'ERROR', detail: keyDiag.configError };
  }

  const supabaseUrlStatus: WizardReadinessStatus = !keyDiag.hasUrl
    ? 'NOT_CONFIGURED'
    : (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').startsWith('https://')
      ? authProbe.status === 'VERIFIED'
        ? 'VERIFIED'
        : 'CONFIGURED'
      : 'ERROR';

  const checks: SetupCheckItem[] = [
    {
      id: 1,
      key: 'supabase_url',
      label: 'Supabase URL',
      status: supabaseUrlStatus,
      detail: supabaseUrlStatus === 'ERROR'
        ? 'VITE_SUPABASE_URL phải dùng giao thức HTTPS.'
        : supabaseUrlStatus === 'VERIFIED'
          ? 'Đã xác minh kết nối HTTPS tới dự án Supabase.'
          : keyDiag.hasUrl ? 'Đã cấu hình URL HTTPS.' : 'Chưa cấu hình VITE_SUPABASE_URL.',
      missingEnvVars: keyDiag.hasUrl ? [] : ['VITE_SUPABASE_URL'],
      officialUrl: 'https://supabase.com/dashboard',
    },
    {
      id: 2,
      key: 'publishable_key',
      label: 'Publishable Key (Client)',
      status: keyDiag.configError && keyDiag.configError.includes('Public')
        ? 'ERROR'
        : keyDiag.publicKeySource === 'NONE'
          ? 'NOT_CONFIGURED'
          : authProbe.status === 'VERIFIED'
            ? 'VERIFIED'
            : 'CONFIGURED',
      detail: keyDiag.publicKeySource === 'PUBLISHABLE'
        ? 'Đang ưu tiên khóa mới VITE_SUPABASE_PUBLISHABLE_KEY.'
        : keyDiag.publicKeySource === 'LEGACY_ANON'
          ? 'Đang dùng khóa legacy VITE_SUPABASE_ANON_KEY (khuyến nghị chuyển sang Publishable Key).'
          : 'Thiếu VITE_SUPABASE_PUBLISHABLE_KEY.',
      missingEnvVars: keyDiag.publicKeySource === 'NONE' ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : [],
      officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    },
    {
      id: 3,
      key: 'secret_key',
      label: 'Secret Key (Server Only)',
      status: keyDiag.configError && keyDiag.configError.includes('Server')
        ? 'ERROR'
        : keyDiag.secretKeySource === 'NONE'
          ? 'NOT_CONFIGURED'
          : dbProbe.status === 'VERIFIED'
            ? 'VERIFIED'
            : 'CONFIGURED',
      detail: keyDiag.secretKeySource === 'SECRET'
        ? 'Đang ưu tiên khóa mới SUPABASE_SECRET_KEY (chỉ gửi qua header apikey).'
        : keyDiag.secretKeySource === 'LEGACY_SERVICE_ROLE'
          ? 'Đang dùng khóa legacy SUPABASE_SERVICE_ROLE_KEY (khuyến nghị chuyển sang Secret Key).'
          : 'Thiếu SUPABASE_SECRET_KEY (tuyệt đối không dùng tiền tố VITE_).',
      missingEnvVars: keyDiag.secretKeySource === 'NONE' ? ['SUPABASE_SECRET_KEY'] : [],
      officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    },
    {
      id: 4,
      key: 'database_migrations',
      label: 'Database Migrations (0001–0008)',
      status: dbProbe.status,
      detail: dbProbe.detail,
      missingEnvVars: dbCfg ? [] : ['SUPABASE_DB_URL'],
      officialUrl: 'https://supabase.com/dashboard/project/_/sql/new',
    },
    {
      id: 5,
      key: 'authentication',
      label: 'Supabase Authentication',
      status: authProbe.status,
      detail: authProbe.detail,
      missingEnvVars: keyDiag.hasUrl && keyDiag.publicKeySource !== 'NONE' ? [] : ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
      officialUrl: 'https://supabase.com/dashboard/project/_/auth/url-configuration',
    },
    {
      id: 6,
      key: 'storage',
      label: 'Supabase Storage Buckets',
      status: storageProbe.status,
      detail: storageProbe.detail,
      missingEnvVars: dbCfg ? [] : ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'],
      officialUrl: 'https://supabase.com/dashboard/project/_/storage/buckets',
    },
    {
      id: 7,
      key: 'payos',
      label: 'payOS API v2',
      status: hasPayOs && appOrigin ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: hasPayOs && appOrigin
        ? 'Đã cấu hình — cần test giao dịch thực tế VND 10.000 để xác minh (VERIFIED).'
        : 'Thiếu thông tin payOS hoặc APP_URL.',
      missingEnvVars: [...payOsMissing, !appOrigin ? 'APP_URL' : null].filter(Boolean) as string[],
      officialUrl: 'https://my.payos.vn/',
    },
    {
      id: 8,
      key: 'webhook',
      label: 'payOS Webhook',
      status: hasPayOs && dbCfg ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: hasPayOs && dbCfg
        ? 'Sẵn sàng tại /api/payments/payos/webhook — cần đăng ký và gửi probe từ my.payos.vn.'
        : 'Cần cấu hình payOS và Supabase DB để lưu webhook bền vững.',
      missingEnvVars: [...payOsMissing, ...keyDiag.missingEnvVars],
      officialUrl: 'https://my.payos.vn/',
    },
    {
      id: 9,
      key: 'resend',
      label: 'Resend Email',
      status: hasResend ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: hasResend
        ? 'Đã cấu hình — cần gửi email thử nghiệm VI/EN/ZH/JA để xác minh tên miền.'
        : 'Thiếu RESEND_API_KEY hoặc EMAIL_FROM.',
      missingEnvVars: resendMissing,
      officialUrl: 'https://resend.com/domains',
    },
    {
      id: 10,
      key: 'cron',
      label: 'Cron & Background Workers',
      status: hasCron && dbCfg ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: hasCron && dbCfg
        ? 'Sẵn sàng 7 workers tại /api/cron/operations. Trên Vercel Hobby hãy bật thêm supabase/cron/expire_holds_pg_cron.sql.'
        : 'Thiếu CRON_SECRET hoặc Supabase DB.',
      missingEnvVars: [!hasCron ? 'CRON_SECRET' : null, ...(!dbCfg ? ['SUPABASE_SECRET_KEY'] : [])].filter(Boolean) as string[],
      officialUrl: 'https://vercel.com/dashboard',
    },
    {
      id: 11,
      key: 'ntrip_api',
      label: 'NTrip API v1.2',
      status: hasNTrip ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: hasNTrip
        ? 'Đã cấu hình — kiểm thử đồng bộ chéo với kho mã nguồn NTrip để xác minh.'
        : 'Chưa cấu hình VITE_NTRIP_API_BASE_URL hoặc NTRIP_WEBHOOK_URL.',
      missingEnvVars: hasNTrip ? [] : ['VITE_NTRIP_API_BASE_URL', 'NTRIP_API_SIGNING_SECRET'],
    },
    {
      id: 12,
      key: 'domain_https',
      label: 'Domain & HTTPS',
      status: !appOrigin ? 'NOT_CONFIGURED' : isHttpsDomain ? 'VERIFIED' : 'ERROR',
      detail: !appOrigin
        ? 'Chưa cấu hình APP_URL / VITE_PUBLIC_APP_URL.'
        : isHttpsDomain
          ? 'Origin ứng dụng đã dùng HTTPS hợp lệ.'
          : 'Production bắt buộc sử dụng HTTPS cho APP_URL.',
      missingEnvVars: !appOrigin ? ['APP_URL', 'VITE_PUBLIC_APP_URL'] : [],
      officialUrl: 'https://vercel.com/dashboard',
    },
  ];

  // Legacy-compatible summary fields (never reports false CONNECTED without live verification)
  const services: Record<string, IntegrationStatus> = {
    database: dbProbe.status === 'ERROR' ? 'DISCONNECTED' : dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    auth: authProbe.status === 'ERROR' ? 'DISCONNECTED' : keyDiag.hasUrl && keyDiag.publicKeySource !== 'NONE' ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    storage: storageProbe.status === 'ERROR' ? 'DISCONNECTED' : dbCfg ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    paymentPayOs: hasPayOs && Boolean(appOrigin) ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    webhookDelivery: hasPayOs && Boolean(dbCfg) ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    emailResend: hasResend ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    scheduledJobs: hasCron && Boolean(dbCfg) ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
    errorMonitoring: hasSentry ? 'NOT_VERIFIED' : 'NOT_CONFIGURED',
  };

  return res.status(200).json({
    ok: true,
    version: '1.8.0',
    targetMigration: TARGET_MIGRATION,
    mode,
    probed: runProbe,
    checkedAt: new Date().toISOString(),
    keySources: {
      publicKeySource: keyDiag.publicKeySource,
      secretKeySource: keyDiag.secretKeySource,
    },
    missingEnvVars: Array.from(new Set(checks.flatMap((c) => c.missingEnvVars))),
    services,
    checks,
  });
}
