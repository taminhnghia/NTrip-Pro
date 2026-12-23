import React, { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { ACTIVE_RUNTIME_CONFIG, RELEASE13_MIGRATION } from '../../config/runtimeMode';

export type WizardReadinessStatus = 'NOT_CONFIGURED' | 'CONFIGURED' | 'VERIFIED' | 'ERROR';

interface SetupCheckItem {
  id: number;
  key: string;
  label: string;
  status: WizardReadinessStatus;
  detail: string;
  missingEnvVars: string[];
  officialUrl?: string;
}

interface WizardStepMeta {
  id: number;
  title: string;
  summary: string;
  envVars: string[];
  officialUrl?: string;
  officialLabel?: string;
  verificationHint: string;
}

const WIZARD_V3_STEPS: WizardStepMeta[] = [
  {
    id: 1,
    title: 'Supabase URL',
    summary: 'Tạo dự án Supabase PostgreSQL riêng biệt cho môi trường Pilot/Production (tách rời khỏi DEMO và NTrip).',
    envVars: ['VITE_SUPABASE_URL'],
    officialUrl: 'https://supabase.com/dashboard',
    officialLabel: 'Mở Supabase Dashboard',
    verificationHint: 'URL phải bắt đầu bằng https:// và kết thúc bằng .supabase.co.',
  },
  {
    id: 2,
    title: 'Publishable Key (Client)',
    summary: 'Ưu tiên khóa mới sb_publishable_* của Supabase. Chỉ khóa công khai này mới được phép dùng tiền tố VITE_.',
    envVars: ['VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    officialLabel: 'Lấy API Keys',
    verificationHint: 'Hỗ trợ fallback legacy VITE_SUPABASE_ANON_KEY nhưng khuyến nghị dùng khóa Publishable mới.',
  },
  {
    id: 3,
    title: 'Secret Key (Server Only)',
    summary: 'Lưu khóa bí mật mới sb_secret_* ở biến môi trường Vercel server-side. Tuyệt đối KHÔNG dùng tiền tố VITE_.',
    envVars: ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/settings/api-keys',
    officialLabel: 'Quản lý Secret Key',
    verificationHint: 'Backend tự gửi khóa mới qua header apikey và không bao giờ coi khóa này là JWT Bearer.',
  },
  {
    id: 4,
    title: 'Database Migrations (0001–0008)',
    summary: `Chạy tuần tự tất cả 8 file SQL forward-only từ 0001 đến 0008 trong SQL Editor hoặc CLI (đích: ${RELEASE13_MIGRATION}).`,
    envVars: ['SUPABASE_DB_URL'],
    officialUrl: 'https://supabase.com/dashboard/project/_/sql/new',
    officialLabel: 'Mở SQL Editor',
    verificationHint: 'Xác minh bảng public.schema_migrations có phiên bản 202612230008 và RPC allocate_payos_order_code đã tạo.',
  },
  {
    id: 5,
    title: 'Authentication & RLS',
    summary: 'Cấu hình Site URL & Redirect URLs cho /vi, /en, /zh, /ja và kiểm thử cách ly dữ liệu 2 tenant độc lập.',
    envVars: ['VITE_PUBLIC_APP_URL'],
    officialUrl: 'https://supabase.com/dashboard/project/_/auth/url-configuration',
    officialLabel: 'Cấu hình Auth URL',
    verificationHint: 'Tài khoản Tenant B tuyệt đối không đọc/sửa được booking hoặc payment của Tenant A.',
  },
  {
    id: 6,
    title: 'Storage Buckets',
    summary: 'Xác minh 2 bucket ntrip-public-media (ảnh công khai) và ntrip-private-docs (tài liệu riêng tư dùng signed URL).',
    envVars: ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'],
    officialUrl: 'https://supabase.com/dashboard/project/_/storage/buckets',
    officialLabel: 'Kiểm tra Storage',
    verificationHint: 'Truy cập ẩn danh vào ntrip-private-docs phải bị từ chối.',
  },
  {
    id: 7,
    title: 'payOS API v2',
    summary: 'Tạo kênh thanh toán merchant trên payOS và lưu 3 khóa server-only vào Vercel Environment Variables.',
    envVars: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
    officialUrl: 'https://my.payos.vn/',
    officialLabel: 'Mở cổng payOS',
    verificationHint: 'Số tiền luôn tính từ DB phía server. Hoàn tiền payOS v2 được ghi nhận thủ công (MANUAL_PENDING_BANK).',
  },
  {
    id: 8,
    title: 'Webhook payOS',
    summary: 'Đăng ký URL https://<domain>/api/payments/payos/webhook trên my.payos.vn và xác thực chữ ký HMAC-SHA256.',
    envVars: ['PAYOS_CHECKSUM_KEY'],
    officialUrl: 'https://my.payos.vn/',
    officialLabel: 'Đăng ký Webhook',
    verificationHint: 'Request sai chữ ký phải trả HTTP 401; webhook trùng lặp phải trả duplicate: true và không ghi sổ kép.',
  },
  {
    id: 9,
    title: 'Resend Email',
    summary: 'Xác minh tên miền gửi email (SPF, DKIM, DMARC) trong Resend để gửi thông báo đa ngôn ngữ VI/EN/ZH/JA.',
    envVars: ['RESEND_API_KEY', 'EMAIL_FROM'],
    officialUrl: 'https://resend.com/domains',
    officialLabel: 'Mở Resend Domains',
    verificationHint: 'Gửi thử email thực tế tới hộp thư kiểm tra ở đủ 4 ngôn ngữ.',
  },
  {
    id: 10,
    title: 'Cron & Background Workers',
    summary: 'Cấu hình CRON_SECRET cho /api/cron/operations (7 workers). Trên Vercel Hobby hãy bật thêm Supabase pg_cron.',
    envVars: ['CRON_SECRET'],
    officialUrl: 'https://vercel.com/dashboard',
    officialLabel: 'Cấu hình Vercel Cron',
    verificationHint: 'Dùng file supabase/cron/expire_holds_pg_cron.sql để hết hạn giữ chỗ mỗi phút thay vì chờ 1 lần/ngày.',
  },
  {
    id: 11,
    title: 'NTrip API v1.2',
    summary: 'Kết nối đồng bộ giữa NTrip Pro và NTrip Marketplace thông qua /api/ntrip/v1-2 với xác thực JWT và HMAC.',
    envVars: ['VITE_NTRIP_API_BASE_URL', 'NTRIP_WEBHOOK_URL', 'NTRIP_API_SIGNING_SECRET'],
    verificationHint: 'Kiểm thử thực tế giữa 2 repo: catalog công khai, booking-status và payment-status có kiểm tra chủ sở hữu.',
  },
  {
    id: 12,
    title: 'Domain & HTTPS',
    summary: 'Gắn tên miền HTTPS trên Vercel, kiểm tra /api/* không bị rewrite SPA, rồi mới bật VITE_OPERATING_MODE=PRODUCTION.',
    envVars: ['APP_URL', 'VITE_PUBLIC_APP_URL', 'VITE_API_BASE_URL', 'VITE_OPERATING_MODE'],
    officialUrl: 'https://vercel.com/dashboard',
    officialLabel: 'Quản lý Domain Vercel',
    verificationHint: 'Chỉ nâng phiên bản từ 1.8.0 lên 2.0.0 sau khi chủ sở hữu phê duyệt tất cả nghiệm thu thực tế.',
  },
];

function statusBadgeStyle(status: WizardReadinessStatus): string {
  switch (status) {
    case 'VERIFIED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    case 'CONFIGURED':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800';
    case 'ERROR':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
    case 'NOT_CONFIGURED':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function statusIcon(status: WizardReadinessStatus) {
  switch (status) {
    case 'VERIFIED':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'CONFIGURED':
      return <AlertTriangle className="w-4 h-4 text-sky-600 shrink-0" />;
    case 'ERROR':
      return <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
    case 'NOT_CONFIGURED':
    default:
      return <Circle className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

/**
 * Release 13 — System Setup Wizard V3 (Vietnamese, 12 real-check items).
 * Strictly guarded by PlatformAdminGuard in App.tsx.
 * Stores ZERO secrets in React state, localStorage, or IndexedDB.
 */
export const SystemSetupWizardPage: React.FC = () => {
  const { locale = 'vi' } = useParams<{ locale: string }>();
  const [checks, setChecks] = useState<Record<number, SetupCheckItem>>({});
  const [missingAll, setMissingAll] = useState<string[]>(ACTIVE_RUNTIME_CONFIG.missingEnvVars);
  const [keySources, setKeySources] = useState<{ publicKeySource?: string; secretKeySource?: string }>({
    publicKeySource: ACTIVE_RUNTIME_CONFIG.supabaseKeySource,
  });
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const runRealChecks = useCallback(async () => {
    setChecking(true);
    setProbeError(null);
    try {
      const base = ACTIVE_RUNTIME_CONFIG.apiBaseUrl
        ? ACTIVE_RUNTIME_CONFIG.apiBaseUrl.replace(/\/$/, '')
        : '';
      const res = await fetch(`${base}/api/health?probe=1`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        setProbeError(`Endpoint /api/health?probe=1 trả về HTTP ${res.status}.`);
        return;
      }
      const data = (await res.json()) as {
        checkedAt?: string;
        missingEnvVars?: string[];
        keySources?: { publicKeySource?: string; secretKeySource?: string };
        checks?: SetupCheckItem[];
      };
      const map: Record<number, SetupCheckItem> = {};
      for (const item of data.checks ?? []) {
        map[item.id] = item;
      }
      setChecks(map);
      setMissingAll(data.missingEnvVars ?? []);
      if (data.keySources) setKeySources(data.keySources);
      setLastCheckedAt(data.checkedAt ?? new Date().toISOString());
    } catch {
      setProbeError('Không thể gọi /api/health?probe=1. Kiểm tra deployment Vercel hoặc biến VITE_API_BASE_URL.');
    } finally {
      setChecking(false);
    }
  }, []);

  const verifiedCount = Object.values(checks).filter((c) => c.status === 'VERIFIED').length;
  const configuredCount = Object.values(checks).filter((c) => c.status === 'CONFIGURED').length;
  const errorCount = Object.values(checks).filter((c) => c.status === 'ERROR').length;
  const progressPct = Math.round((verifiedCount / WIZARD_V3_STEPS.length) * 100);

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
              title="Trình cấu hình hệ thống V3 (12 bước)"
              subtitle="Kiểm tra kết nối thực tế tới Supabase (Publishable/Secret keys), Migrations 0001–0008, Auth, Storage, payOS, Webhook, Resend, Cron, NTrip API và Domain HTTPS. Không bao giờ nhập hay lưu secret trên trình duyệt."
            />
          </div>
          <button
            type="button"
            onClick={runRealChecks}
            disabled={checking}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Đang kiểm tra thực tế...' : 'Kiểm tra kết nối thực tế'}
          </button>
        </div>

        {/* Summary Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Chế độ: {ACTIVE_RUNTIME_CONFIG.mode} · Public Key: {keySources.publicKeySource ?? 'NONE'} · Secret Key: {keySources.secretKeySource ?? 'NOT PROBED'}
            </span>
            <span className="font-mono font-bold tabular-nums">
              VERIFIED {verifiedCount}/{WIZARD_V3_STEPS.length} · CONFIGURED {configuredCount} · ERROR {errorCount}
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
          {missingAll.length > 0 && (
            <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
              <strong>Biến môi trường còn thiếu (không hiển thị giá trị):</strong>{' '}
              <span className="font-mono">{missingAll.join(', ')}</span>
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            {lastCheckedAt
              ? `Lần kiểm tra thực tế gần nhất: ${new Date(lastCheckedAt).toLocaleString('vi-VN')}.`
              : 'Trạng thái ban đầu là NOT CONFIGURED cho tới khi bạn nhấn "Kiểm tra kết nối thực tế".'}
          </p>
        </div>

        {/* 12 Steps */}
        <ol className="space-y-3">
          {WIZARD_V3_STEPS.map((step) => {
            const live = checks[step.id];
            const status: WizardReadinessStatus = live?.status ?? 'NOT_CONFIGURED';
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
                    {live?.detail && (
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        Kết quả kiểm tra: {live.detail}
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
