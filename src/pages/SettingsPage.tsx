import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { APP_CONFIG, CURRENCY_CONFIG, SUPPORTED_LOCALES, type SupportedCurrency, type SupportedLocale } from '../config/app';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useAppStore } from '../stores/useAppStore';

export const SettingsPage: React.FC = () => {
  const { t, locale, currency } = useI18n();
  const navigate = useNavigate();
  const setLocale = useAppStore((s) => s.setLocale);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const density = useAppStore((s) => s.density);
  const setDensity = useAppStore((s) => s.setDensity);
  const resetDemoData = useAppStore((s) => s.resetDemoData);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title={t('nav_settings')} subtitle="Tùy chọn giao diện, ngôn ngữ, tiền tệ và trạng thái tích hợp Production." />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Ngôn ngữ, Tiền tệ & Giao diện</h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Ngôn ngữ giao diện</label>
            <select
              value={locale}
              onChange={(e) => {
                const next = e.target.value as SupportedLocale;
                setLocale(next);
                navigate(`/${next}/settings`, { replace: true });
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              {SUPPORTED_LOCALES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-medium mb-1">Tiền tệ hiển thị ({t('demo_rate_notice')})</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num"
            >
              {Object.entries(CURRENCY_CONFIG).map(([code, cfg]) => (
                <option key={code} value={code}>{code} — {cfg.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium mb-1">Chế độ màu</label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setTheme('light')} className={`flex-1 py-2 rounded-lg border ${theme === 'light' ? 'bg-[#10233F] text-white border-[#10233F]' : 'border-slate-300 dark:border-slate-700'}`}>
                {t('light_mode')}
              </button>
              <button type="button" onClick={() => setTheme('dark')} className={`flex-1 py-2 rounded-lg border ${theme === 'dark' ? 'bg-[#0066FF] text-white border-[#0066FF]' : 'border-slate-300 dark:border-slate-700'}`}>
                {t('dark_mode')}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Mật độ hiển thị</label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDensity('comfortable')} className={`flex-1 py-2 rounded-lg border ${density === 'comfortable' ? 'bg-[#10233F] text-white border-[#10233F]' : 'border-slate-300 dark:border-slate-700'}`}>
                {t('comfortable_density')}
              </button>
              <button type="button" onClick={() => setDensity('compact')} className={`flex-1 py-2 rounded-lg border ${density === 'compact' ? 'bg-[#0066FF] text-white border-[#0066FF]' : 'border-slate-300 dark:border-slate-700'}`}>
                {t('compact_density')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Trạng thái môi trường & Tích hợp Production</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {[
            ['Chế độ vận hành', APP_CONFIG.mode],
            ['PostgreSQL / Supabase Backend', APP_CONFIG.productionStatus.supabaseConfigured ? 'ACTIVE' : 'PENDING'],
            ['NTrip Marketplace Live API', APP_CONFIG.productionStatus.ntripApiConfigured ? 'ACTIVE' : 'DEMO_CONNECTED'],
            ['Server-side Gemini Proxy', APP_CONFIG.productionStatus.geminiConfigured ? 'ACTIVE' : 'PENDING'],
            ['NEXO ERP Integration', 'DRAFT'],
            ['VinaOffice Integration', 'DRAFT'],
          ].map(([label, st]) => (
            <div key={label} className="py-2.5 flex items-center justify-between">
              <span className="font-medium">{label}</span>
              <StatusBadge status={st} compact />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">{t('reset_demo_data')}</h2>
        <p className="text-xs text-slate-500">{t('reset_demo_confirm')}</p>
        {!confirmReset ? (
          <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 text-red-600 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30">
            <RotateCcw className="w-3.5 h-3.5" /> {t('reset_demo_data')}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await resetDemoData();
                setConfirmReset(false);
              }}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
            >
              Xác nhận khôi phục dữ liệu mặc định
            </button>
            <button type="button" onClick={() => setConfirmReset(false)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs">
              {t('cancel')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
