import React, { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  Lock,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useAppStore } from '../../stores/useAppStore';
import {
  ACTIVE_RUNTIME_CONFIG,
  ALL_EXPECTED_MIGRATION_VERSIONS,
  ULTRA01_MIGRATION,
} from '../../config/runtimeMode';

export type WizardV4Status =
  | 'NOT_CONFIGURED'
  | 'CONFIGURED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'ERROR'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

interface SetupDiagnosticItem {
  id: number;
  key: string;
  label: string;
  status: WizardV4Status;
  detail: string;
  missingEnvVars: string[];
  officialUrl?: string;
}

interface WizardStepMeta {
  id: number;
  key: string;
  title: string;
  summary: string;
  envVars: string[];
  officialUrl?: string;
  officialLabel?: string;
  verificationHint: string;
}

const WIZARD_V4_STEPS: WizardStepMeta[] = [
  {
    id: 1,
    key: 'runtime_mode',
    title: 'Chế độ vận hành (Runtime Mode)',
    summary: 'Xác định rõ môi trường DEMO, CONNECTED_PILOT hoặc PRODUCTION. Không bao giờ tự fallback âm thầm về DEMO.',
    envVars: ['VITE_OPERATING_MODE', 'OPERATING_MODE'],
    verificationHint: 'Phiên bản hệ thống giữ nguyên HOLD 1.9.2 Commercial Release Candidate cho tới khi chủ sở hữu phê duyệt nghiệm thu thực tế.',
  },
  {
    id: 2,
    key: 'supabase_url',
    title: 'Supabase Project URL',
    summary: 'Tạo dự án Supabase PostgreSQL riêng cho Pilot/Production (tách biệt hoàn toàn khỏi DEMO và NTrip consumer).',
    envVars: ['VITE_SUPABASE_URL'],
    officialUrl: 'https://supabase.com/dashboard',
    officialLabel: 'Mở Supabase Dashboard',
    verificationHint: 'URL bắt buộc dùng giao thức HTTPS.',
  },
  {
    id: 3,
    key: 'publishable_key',
    title: 'Publishable Key (Client)',
    summary: 'Ưu tiên khóa mới sb_publishable_* của Supabase. Chỉ khóa công khai này mới được phép có tiền tố VITE_.',
    envVars: ['VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    officialLabel: 'Lấy API Keys',
    verificationHint: 'Hỗ trợ fallback legacy VITE_SUPABASE_ANON_KEY nhưng khuyến nghị chuyển sang Publishable Key mới.',
  },
  {
    id: 4,
    key: 'secret_key',
    title: 'Secret Key (Server Only)',
    summary: 'Lưu khóa bí mật sb_secret_* ở biến môi trường server-side trên Vercel. Tuyệt đối KHÔNG dùng tiền tố VITE_.',
    envVars: ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    officialLabel: 'Quản lý Secret Key',
    verificationHint: 'Khóa mới được gửi riêng trong header apikey, không bao giờ gửi dưới dạng Authorization Bearer JWT.',
  },
  {
    id: 5,
    key: 'database_migrations',
    title: 'Database Migrations (0001–0009)',
    summary: `Chạy tuần tự đầy đủ 9 migration forward-only từ 202612230001 đến 202612230009 (mới nhất: ${ULTRA01_MIGRATION}).`,
    envVars: ['SUPABASE_DB_URL'],
    officialUrl: 'https://supabase.com/dashboard/project/_/sql/new',
    officialLabel: 'Mở SQL Editor',
    verificationHint: 'Diagnostics kiểm tra đủ cả 9 phiên bản trong public.schema_migrations — thiếu bất kỳ bản nào ở giữa sẽ báo ERROR.',
  },
  {
    id: 6,
    key: 'authentication',
    title: 'Authentication (Supabase GoTrue)',
    summary: 'Cấu hình Site URL & Redirect URLs cho cả 4 ngôn ngữ /vi, /en, /zh, /ja và bật xác thực email.',
    envVars: ['VITE_PUBLIC_APP_URL'],
    officialUrl: 'https://supabase.com/dashboard/project/_/auth/url-configuration',
    officialLabel: 'Cấu hình Auth URL',
    verificationHint: 'Server xác minh trực tiếp /auth/v1/user cho mọi API cần quyền; từ chối token giả và khóa sb_secret_*.',
  },
  {
    id: 7,
    key: 'storage',
    title: 'Storage Buckets',
    summary: 'Xác minh 2 bucket ntrip-public-media (ảnh công khai) và ntrip-private-docs (tài liệu riêng tư dùng signed URL).',
    envVars: ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/storage/buckets',
    officialLabel: 'Kiểm tra Storage',
    verificationHint: 'Truy cập ẩn danh vào ntrip-private-docs bắt buộc bị từ chối.',
  },
  {
    id: 8,
    key: 'rls_verification',
    title: 'Xác minh Row-Level Security (RLS)',
    summary: 'Kiểm tra cách ly dữ liệu đa tenant trên PostgreSQL và đảm bảo anon key không đọc được bảng quản trị.',
    envVars: ['SUPABASE_DB_URL'],
    verificationHint: 'Cần chạy bài kiểm thử thực tế với 2 tài khoản Tenant A và Tenant B trước khi đánh dấu VERIFIED.',
  },
  {
    id: 9,
    key: 'payos_connection',
    title: 'Kết nối payOS API v2',
    summary: 'Tạo kênh merchant payOS và lưu 3 khóa server-only vào Vercel Environment Variables.',
    envVars: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
    officialUrl: 'https://my.payos.vn/',
    officialLabel: 'Mở cổng payOS',
    verificationHint: 'Không bao giờ coi env var có mặt là VERIFIED — cần tạo đơn thử nghiệm giá trị nhỏ để xác minh thực tế.',
  },
  {
    id: 10,
    key: 'payos_webhook',
    title: 'Webhook payOS (HMAC-SHA256)',
    summary: 'Đăng ký URL https://<domain>/api/payments/payos/webhook trên my.payos.vn.',
    envVars: ['PAYOS_CHECKSUM_KEY'],
    officialUrl: 'https://my.payos.vn/',
    officialLabel: 'Đăng ký Webhook',
    verificationHint: 'Request sai chữ ký phải trả 401; webhook trùng lặp trả duplicate: true và không ghi sổ kép.',
  },
  {
    id: 11,
    key: 'transaction_acceptance',
    title: 'Nghiệm thu giao dịch End-to-End',
    summary: 'Kiểm thử toàn trình giữ chỗ -> thanh toán -> webhook -> sổ cái -> voucher -> hoàn tiền thủ công có mã tham chiếu ngân hàng.',
    envVars: [],
    verificationHint: 'Hoàn tiền payOS v2 yêu cầu đối soát thủ công (MANUAL_PENDING_BANK -> PATCH kèm refundReference tối thiểu 4 ký tự).',
  },
  {
    id: 12,
    key: 'email_resend',
    title: 'Email giao dịch Resend (4 ngôn ngữ)',
    summary: 'Xác minh SPF/DKIM/DMARC trong Resend cho 13 mẫu email VI/EN/ZH/JA.',
    envVars: ['RESEND_API_KEY', 'EMAIL_FROM'],
    officialUrl: 'https://resend.com/domains',
    officialLabel: 'Mở Resend Domains',
    verificationHint: 'Gửi thử email thực tế tới hộp thư kiểm tra ở đủ 4 ngôn ngữ.',
  },
  {
    id: 13,
    key: 'background_workers',
    title: 'Background Workers & pg_cron',
    summary: 'Cấu hình CRON_SECRET cho /api/cron/operations (7 worker có lease-lock) và bật pg_cron cho hết hạn giữ chỗ mỗi phút.',
    envVars: ['CRON_SECRET'],
    officialUrl: 'https://vercel.com/dashboard',
    officialLabel: 'Cấu hình Vercel Cron',
    verificationHint: 'Chạy file supabase/cron/expire_holds_pg_cron.sql trên Supabase SQL Editor nếu dùng gói Vercel Hobby.',
  },
  {
    id: 14,
    key: 'ntrip_integration',
    title: 'Tích hợp NTrip API v1.2',
    summary: 'Kết nối chia sẻ backend với ứng dụng tiêu dùng NTrip thông qua /api/ntrip/v1-2 và OpenAPI contract.',
    envVars: ['VITE_NTRIP_API_BASE_URL', 'NTRIP_WEBHOOK_URL', 'NTRIP_API_SIGNING_SECRET'],
    verificationHint: 'Catalog chỉ trả về venue đã xuất bản (published=true) và organization đang ACTIVE; lỗi DB trả HTTP 502 rõ ràng.',
  },
  {
    id: 15,
    key: 'hosting_https',
    title: 'Domain Vercel & Kiểm tra HTTPS thực tế',
    summary: 'Gắn tên miền HTTPS chính thức trên Vercel và đảm bảo /api/* không bị rewrite về SPA index.html.',
    envVars: ['APP_URL', 'VITE_PUBLIC_APP_URL', 'VITE_API_BASE_URL'],
    officialUrl: 'https://vercel.com/dashboard',
    officialLabel: 'Quản lý Domain Vercel',
    verificationHint: 'Chỉ đánh dấu VERIFIED khi fetch trực tiếp HTTPS tới /api/health trả về HTTP 200 kèm HSTS header và bản đồ OSM tải bình thường.',
  },
  {
    id: 16,
    key: 'backup_recovery',
    title: 'Sao lưu & Diễn tập khôi phục (Backup Drill)',
    summary: 'Xác nhận lịch sao lưu tự động trên Supabase và thực hiện ít nhất 1 lần diễn tập restore vào môi trường thử nghiệm.',
    envVars: ['SUPABASE_DB_URL'],
    officialUrl: 'https://supabase.com/dashboard/project/_/database/backups/scheduled',
    officialLabel: 'Quản lý Backups',
    verificationHint: 'Xem chi tiết quy trình trong docs/DATABASE_MIGRATION_GUIDE.md.',
  },
  {
    id: 17,
    key: 'commercial_readiness',
    title: 'Cổng phê duyệt thương mại (v2.0.0 HOLD)',
    summary: 'Tổng hợp toàn bộ điều kiện trước khi chủ sở hữu phê duyệt nâng phiên bản từ 1.9.2 RC lên 2.0.0 Commercial Ready.',
    envVars: [],
    verificationHint: 'Truy cập nhanh qua /admin/setup hoặc /:locale/admin/setup-wizard. Xem checklist cuối cùng tại PRODUCTION_CHECKLIST.md và GO_LIVE_RUNBOOK.md.',
  },
];

function statusBadgeStyle(status: WizardV4Status): string {
  switch (status) {
    case 'VERIFIED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    case 'CONFIGURED':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800';
    case 'VERIFYING':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800';
    case 'ERROR':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
    case 'BLOCKED':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
    case 'NOT_APPLICABLE':
      return 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700';
    case 'NOT_CONFIGURED':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function statusIcon(status: WizardV4Status) {
  switch (status) {
    case 'VERIFIED':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'CONFIGURED':
      return <AlertTriangle className="w-4 h-4 text-sky-600 shrink-0" />;
    case 'VERIFYING':
      return <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />;
    case 'ERROR':
      return <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
    case 'BLOCKED':
      return <Lock className="w-4 h-4 text-amber-600 shrink-0" />;
    case 'NOT_APPLICABLE':
      return <MinusCircle className="w-4 h-4 text-slate-400 shrink-0" />;
    case 'NOT_CONFIGURED':
    default:
      return <Circle className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

/**
 * Ultra Engineering Prompt 01 — System Setup Wizard V4 (Vietnamese, 17 steps).
 * Strictly guarded by PlatformAdminGuard in App.tsx AND calls the authenticated
 * PLATFORM_ADMIN-only /api/admin/setup-diagnostics endpoint.
 * Token stays strictly in React memory (never persisted to storage).
 */
export const SystemSetupWizardPage: React.FC = () => {
  const { locale = 'vi' } = useParams<{ locale: string }>();
  const [checks, setChecks] = useState<Record<string, SetupDiagnosticItem>>({});
  const [missingAll, setMissingAll] = useState<string[]>(ACTIVE_RUNTIME_CONFIG.missingEnvVars);
  const [missingMigrations, setMissingMigrations] = useState<string[]>([]);
  const [keySources, setKeySources] = useState<{ publicKeySource?: string; secretKeySource?: string }>({
    publicKeySource: ACTIVE_RUNTIME_CONFIG.supabaseKeySource,
  });
  const [adminToken, setAdminToken] = useState('');
  const sessionToken = useAppStore((s) => s.sessionAccessToken);
  const isDemoMode = ACTIVE_RUNTIME_CONFIG.mode === 'DEMO';
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [persistedRunId, setPersistedRunId] = useState<string | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const runRealChecks = useCallback(async () => {
    setChecking(true);
    setProbeError(null);
    try {
      const base = isDemoMode && ACTIVE_RUNTIME_CONFIG.apiBaseUrl
        ? ACTIVE_RUNTIME_CONFIG.apiBaseUrl.replace(/\/$/, '')
        : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      const trimmedToken = (isDemoMode ? adminToken : (sessionToken ?? '')).trim();
      if (trimmedToken) {
        headers.Authorization = `Bearer ${trimmedToken}`;
      }
      const res = await fetch(`${base}/api/admin/setup-diagnostics`, { headers });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        checkedAt?: string;
        missingEnvVars?: string[];
        missingMigrations?: string[];
        persistedRunId?: string | null;
        keySources?: { publicKeySource?: string; secretKeySource?: string };
        checks?: SetupDiagnosticItem[];
      };

      if (!res.ok) {
        setProbeError(
          `HTTP ${res.status} (${data.code ?? 'ERROR'}): ${
            data.error ?? 'Cần đăng nhập tài khoản PLATFORM_ADMIN và cung cấp Bearer JWT hợp lệ.'
          }`
        );
        if (data.missingEnvVars) setMissingAll(data.missingEnvVars);
        return;
      }

      const map: Record<string, SetupDiagnosticItem> = {};
      for (const item of data.checks ?? []) {
        map[item.key] = item;
      }
      setChecks(map);
      setMissingAll(data.missingEnvVars ?? []);
      setMissingMigrations(data.missingMigrations ?? []);
      if (data.keySources) setKeySources(data.keySources);
      setPersistedRunId(data.persistedRunId ?? null);
      setLastCheckedAt(data.checkedAt ?? new Date().toISOString());
    } catch {
      setProbeError(
        'Không thể kết nối /api/admin/setup-diagnostics. Kiểm tra deployment Vercel hoặc biến VITE_API_BASE_URL.'
      );
    } finally {
      setChecking(false);
    }
  }, [adminToken, sessionToken, isDemoMode]);

  const values = Object.values(checks);
  const verifiedCount = values.filter((c) => c.status === 'VERIFIED').length;
  const configuredCount = values.filter((c) => c.status === 'CONFIGURED').length;
  const blockedCount = values.filter((c) => c.status === 'BLOCKED').length;
  const errorCount = values.filter((c) => c.status === 'ERROR').length;
  const progressPct = Math.round((verifiedCount / WIZARD_V4_STEPS.length) * 100);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              to={`/${locale}/admin/system-health`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0066FF]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trung tâm sức khỏe hệ thống
            </Link>
            <PageHeader
              title="Trình cấu hình hệ thống V4 (17 bước)"
              subtitle="Kiểm tra bảo mật qua /api/admin/setup-diagnostics (yêu cầu PLATFORM_ADMIN JWT). Đủ 9 migrations (0001–0009), 7 trạng thái trung thực, không bao giờ rò rỉ secret ra public endpoint."
            />
          </div>
          <button
            type="button"
            onClick={runRealChecks}
            disabled={checking}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Đang chẩn đoán...' : 'Chạy chẩn đoán bảo mật'}
          </button>
        </div>

        {/* Manual token only for legacy demo diagnostics. Connected mode uses current login session. */}
        {isDemoMode && <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <label htmlFor="admin-jwt-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            Access Token tài khoản PLATFORM_ADMIN (chỉ giữ tạm trong bộ nhớ RAM — không lưu vào trình duyệt)
          </label>
          <input
            id="admin-jwt-input"
            type="password"
            autoComplete="off"
            value={adminToken}
            onChange={(e) => setAdminToken(e.target.value)}
            placeholder="Dán Supabase access token JWT (không dùng sb_secret_* hoặc sb_publishable_*)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <p className="text-[11px] text-slate-500">
            Endpoint công khai <code className="font-mono">/api/health</code> đã được thu gọn để không lộ thông tin cấu hình. Mọi phép kiểm tra thực tế đều chạy qua{' '}
            <code className="font-mono">/api/admin/setup-diagnostics</code> có xác thực quyền quản trị viên nền tảng.
          </p>
        </div>

        }
        {/* Summary Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Chế độ: {ACTIVE_RUNTIME_CONFIG.mode} · Public Key: {keySources.publicKeySource ?? 'NONE'} · Secret Key: {keySources.secretKeySource ?? 'NOT PROBED'}
            </span>
            <span className="font-mono font-bold tabular-nums">
              VERIFIED {verifiedCount}/{WIZARD_V4_STEPS.length} · CONFIGURED {configuredCount} · BLOCKED {blockedCount} · ERROR {errorCount}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {probeError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{probeError}</p>
          )}
          {missingMigrations.length > 0 && (
            <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg p-3">
              <strong>Thiếu phiên bản migration (yêu cầu đủ {ALL_EXPECTED_MIGRATION_VERSIONS.length} file):</strong>{' '}
              <span className="font-mono">{missingMigrations.join(', ')}</span>
            </div>
          )}
          {missingAll.length > 0 && (
            <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
              <strong>Biến môi trường còn thiếu (không hiển thị giá trị):</strong>{' '}
              <span className="font-mono">{missingAll.join(', ')}</span>
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            {lastCheckedAt
              ? `Lần chẩn đoán gần nhất: ${new Date(lastCheckedAt).toLocaleString('vi-VN')}${persistedRunId ? ` · Đã lưu mã phiên ${persistedRunId}` : ''}.`
              : 'Trạng thái ban đầu là NOT CONFIGURED cho tới khi quản trị viên nền tảng chạy chẩn đoán bảo mật.'}
          </p>
        </div>

        {/* 17 Steps */}
        <ol className="space-y-3">
          {WIZARD_V4_STEPS.map((step) => {
            const live = checks[step.key];
            const status: WizardV4Status = live?.status ?? 'NOT_CONFIGURED';
            return (
              <li
                key={step.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 bg-white dark:bg-slate-900"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">{statusIcon(status)}</div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold">
                        {step.id}. {step.title}
                      </h2>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold tracking-wide ${statusBadgeStyle(status)}`}
                        >
                          {status.replace('_', ' ')}
                        </span>
                        {step.officialUrl && (
                          <a
                            href={step.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0066FF] hover:underline"
                          >
                            {step.officialLabel ?? 'Mở trang quản trị'}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {step.summary}
                    </p>
                    {step.envVars.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {step.envVars.map((envVar) => (
                          <code
                            key={envVar}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                          >
                            {envVar}
                          </code>
                        ))}
                      </div>
                    )}
                    {live?.detail && (
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        Kết quả chẩn đoán: {live.detail}
                      </p>
                    )}
                    {live && live.missingEnvVars.length > 0 && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        Thiếu: <span className="font-mono">{live.missingEnvVars.join(', ')}</span>
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      <strong>Ghi chú xác minh:</strong> {step.verificationHint}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

export default SystemSetupWizardPage;
