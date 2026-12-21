import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { BRAND_CONFIG, HERO_ASSETS } from '../config/brand';
import { APP_CONFIG, SUPPORTED_LOCALES, type SupportedLocale } from '../config/app';
import { useI18n } from '../hooks/useI18n';
import { ROLES } from '../permissions/rbac';
import { useAppStore } from '../stores/useAppStore';
import { BrandLogo } from '../components/common/BrandLogo';

export const LoginPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const setLocale = useAppStore((s) => s.setLocale);
  const loginAsEmployee = useAppStore((s) => s.loginAsEmployee);

  const [email, setEmail] = useState('owner@ntrip-demo.vn');
  const [password, setPassword] = useState('demo1234');
  const [remember, setRemember] = useState(true);
  const [imgError, setImgError] = useState(false);

  const demoAccounts = db?.employees.filter((e) => e.isDemoAccount) ?? [];

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const match = demoAccounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase()) ?? demoAccounts[0];
    if (match) {
      loginAsEmployee(match.id);
      navigate(`/${locale}/dashboard`);
    }
  };

  const quickLogin = (empId: string) => {
    loginAsEmployee(empId);
    navigate(`/${locale}/dashboard`);
  };

  const handleLocale = (next: SupportedLocale) => {
    setLocale(next);
    navigate(`/${next}/login`, { replace: true });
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
          <span className="text-xs font-medium text-slate-200 tracking-wide">v{APP_CONFIG.version} · Demo</span>
        </div>

        <div className="relative z-10 max-w-xl space-y-5">
          <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight" style={{ textWrap: 'balance' }}>
            {BRAND_CONFIG.taglines[locale]}
          </h1>
          <p className="text-sm xl:text-base text-slate-200 leading-relaxed">
            {t('login_subtitle')}
          </p>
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
              {t('login_title')}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t('login_demo_note')}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('login_email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('login_password')}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="rounded border-slate-300" />
                {t('login_remember')}
              </label>
              <span className="text-[#0066FF]">{t('login_forgot')}</span>
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0066FF] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold transition-colors"
            >
              <span>{t('login_submit')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => quickLogin('emp-demo-owner')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#0066FF] text-[#172B4D] dark:text-slate-200 py-2 text-xs font-semibold transition-colors"
            >
              {t('login_explore_demo')}
            </button>
          </form>

          {/* One-click Demo Accounts */}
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

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Hoạt động ngay trên trình duyệt bằng IndexedDB · Không cần API key trả phí</span>
          </div>
        </div>
      </div>
    </div>
  );
};
