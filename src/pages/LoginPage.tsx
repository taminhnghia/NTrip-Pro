import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { BRAND_CONFIG, HERO_ASSETS } from '../config/brand';
import { APP_CONFIG, SUPPORTED_LOCALES, type SupportedLocale } from '../config/app';
import { ACTIVE_RUNTIME_CONFIG } from '../config/runtimeMode';
import { useI18n } from '../hooks/useI18n';
import { ROLES } from '../permissions/rbac';
import { useAppStore } from '../stores/useAppStore';
import { BrandLogo } from '../components/common/BrandLogo';

type AuthFormMode = 'LOGIN' | 'SIGNUP' | 'FORGOT';

export const LoginPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setupRequested = searchParams.get('next') === 'setup';
  const db = useAppStore((s) => s.db);
  const setLocale = useAppStore((s) => s.setLocale);
  const loginAsEmployee = useAppStore((s) => s.loginAsEmployee);
  const setAuthSession = useAppStore((s) => s.setAuthSession);

  const isDemoMode = ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' && APP_CONFIG.mode === 'DEMO';

  const [authMode, setAuthMode] = useState<AuthFormMode>('LOGIN');
  const [email, setEmail] = useState(isDemoMode ? 'owner@ntrip-demo.vn' : '');
  const [password, setPassword] = useState(isDemoMode ? 'demo1234' : '');
  const [remember, setRemember] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const demoAccounts = isDemoMode ? (db?.employees.filter((e) => e.isDemoAccount) ?? []) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    if (isDemoMode) {
      if (authMode === 'FORGOT') {
        setAuthNotice('Chế độ DEMO không gửi email khôi phục thật. Chọn một tài khoản mẫu bên dưới để tiếp tục.');
        return;
      }
      const match =
        demoAccounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase()) ?? demoAccounts[0];
      if (match) {
        loginAsEmployee(match.id);
        navigate(`/${locale}/dashboard`);
      }
      return;
    }

    // CONNECTED_PILOT / PRODUCTION: strictly authenticate via Supabase GoTrue (no silent demo fallback).
    const supabaseUrl = ACTIVE_RUNTIME_CONFIG.supabaseUrl?.replace(/\/+$/, '');
    const publicKey = ACTIVE_RUNTIME_CONFIG.supabaseAnonKey;
    if (!supabaseUrl || !publicKey) {
      setAuthError('Chưa cấu hình Supabase Authentication (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).');
      return;
    }

    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      if (authMode === 'FORGOT') {
        const res = await fetch(`${supabaseUrl}/auth/v1/recover`, {
          method: 'POST',
          headers: { apikey: publicKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail }),
        });
        if (!res.ok) {
          setAuthError('Không thể gửi yêu cầu khôi phục mật khẩu. Vui lòng kiểm tra lại email.');
          return;
        }
        setAuthNotice('Nếu email tồn tại, hệ thống đã gửi liên kết đặt lại mật khẩu.');
        return;
      }

      if (authMode === 'SIGNUP') {
        const res = await fetch(`${supabaseUrl}/auth/v1/signup`, {
          method: 'POST',
          headers: { apikey: publicKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          access_token?: string;
          user?: { id?: string; email?: string };
          msg?: string;
          error_description?: string;
        };
        if (!res.ok) {
          setAuthError(payload.error_description || payload.msg || 'Đăng ký tài khoản thất bại.');
          return;
        }
        if (payload.access_token) {
          setAuthSession(payload.access_token, payload.user?.email ?? cleanEmail, payload.user?.id);
          navigate(setupRequested ? `/${locale}/admin/setup` : `/${locale}/app/dashboard`);
          return;
        }
        setAuthNotice('Đăng ký thành công. Vui lòng kiểm tra hộp thư để xác thực email trước khi đăng nhập.');
        setAuthMode('LOGIN');
        return;
      }

      const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: publicKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        access_token?: string;
        user?: { id?: string; email?: string };
        error_description?: string;
        msg?: string;
      };
      if (!res.ok || !payload.access_token) {
        setAuthError(payload.error_description || payload.msg || 'Email hoặc mật khẩu không đúng.');
        return;
      }
      // Keep Supabase access token strictly in JS memory (never written to web storage).
      setAuthSession(payload.access_token, payload.user?.email ?? cleanEmail, payload.user?.id);
      navigate(setupRequested ? `/${locale}/admin/setup` : `/${locale}/app/dashboard`);
    } catch {
      setAuthError('Không thể kết nối máy chủ xác thực. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = (empId: string) => {
    if (!isDemoMode) return;
    loginAsEmployee(empId);
    navigate(`/${locale}/dashboard`);
  };

  const handleLocale = (next: SupportedLocale) => {
    setLocale(next);
    navigate(`/${next}/login${setupRequested ? '?next=setup' : ''}`, { replace: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F6F8FC] dark:bg-[#0B1220]">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative bg-[#10233F] overflow-hidden flex-col justify-between p-10 text-white">
        {!imgError && (
          <img
            src={HERO_ASSETS.loginHero}
            alt="NTrip Pro Hospitality Resort"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#10233F]/95 via-[#10233F]/55 to-[#10233F]/40" />

        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo variant="login" theme="dark" />
          <span className="text-xs font-medium text-slate-200 tracking-wide">
            v{APP_CONFIG.version} · {isDemoMode ? 'Demo' : ACTIVE_RUNTIME_CONFIG.mode}
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-5">
          <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight" style={{ textWrap: 'balance' }}>
            {BRAND_CONFIG.taglines[locale]}
          </h1>
          <p className="text-sm xl:text-base text-slate-200 leading-relaxed">
            {t('login_subtitle')}
          </p>
          {isDemoMode ? (
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15">
              <div>
                <div className="text-xl font-semibold tabular-nums">10</div>
                <div className="text-xs text-slate-300">Cơ sở lưu trú mẫu</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums">173</div>
                <div className="text-xs text-slate-300">Phòng & villa vật lý</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums">4</div>
                <div className="text-xs text-slate-300">Ngôn ngữ & tiền tệ</div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-4 border-t border-white/15 text-xs text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Multi-tenant workspace · Verified authentication · Encrypted sessions</span>
            </div>
          )}
        </div>
      </div>

      {/* Right Login Workspace */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-md mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="lg:hidden">
              <BrandLogo variant="horizontal" theme="light" />
            </div>
            <div className="flex items-center gap-1 ml-auto bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg">
              {SUPPORTED_LOCALES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => handleLocale(l.code)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    locale === l.code
                      ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {l.code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#172B4D] dark:text-slate-100">
              {authMode === 'SIGNUP'
                ? 'Tạo tài khoản mới'
                : authMode === 'FORGOT'
                  ? t('login_forgot')
                  : t('login_title')}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isDemoMode
                ? t('login_demo_note')
                : 'Đăng nhập bằng tài khoản được xác thực qua Supabase Authentication.'}
            </p>
          </div>

          {!isDemoMode && (
            <div className="flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('LOGIN');
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className={`flex-1 py-1.5 rounded-md transition-colors ${
                  authMode === 'LOGIN' ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t('login_submit')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('SIGNUP');
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className={`flex-1 py-1.5 rounded-md transition-colors ${
                  authMode === 'SIGNUP' ? 'bg-white dark:bg-slate-900 text-[#10233F] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Đăng ký
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('login_email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>

            {authMode !== 'FORGOT' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('login_password')}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={authMode === 'SIGNUP' ? 8 : undefined}
                  autoComplete={authMode === 'SIGNUP' ? 'new-password' : 'current-password'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="rounded border-slate-300" />
                {t('login_remember')}
              </label>
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'FORGOT' ? 'LOGIN' : 'FORGOT');
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className="text-[#0066FF] hover:underline font-medium"
              >
                {authMode === 'FORGOT' ? t('login_submit') : t('login_forgot')}
              </button>
            </div>

            {authError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {authError}
              </div>
            )}
            {authNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {authNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0066FF] hover:bg-blue-700 disabled:opacity-50 text-white py-2.5 text-sm font-semibold transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {authMode === 'SIGNUP'
                      ? 'Đăng ký'
                      : authMode === 'FORGOT'
                        ? 'Gửi liên kết khôi phục'
                        : t('login_submit')}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {isDemoMode && (
              <button
                type="button"
                onClick={() => quickLogin('emp-demo-owner')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#0066FF] text-[#172B4D] dark:text-slate-200 py-2 text-xs font-semibold transition-colors"
              >
                {t('login_explore_demo')}
              </button>
            )}
          </form>

          {/* One-click Demo Accounts — strictly DEMO mode only */}
          {isDemoMode && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('login_demo_accounts')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => quickLogin(acc.id)}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0066FF] text-left transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#10233F] dark:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {acc.avatarInitials}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#172B4D] dark:text-slate-100 truncate">
                        {ROLES[acc.roleCode]?.name[locale]}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{acc.fullName}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              {isDemoMode
                ? 'Hoạt động ngay trên trình duyệt bằng IndexedDB · Không cần API key trả phí'
                : 'Xác thực an toàn qua Supabase · Phiên đăng nhập giữ trong bộ nhớ RAM'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
