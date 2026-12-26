import { ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { APP_CONFIG } from '../../config/app';
import { ACTIVE_RUNTIME_CONFIG } from '../../config/runtimeMode';
import { useI18n } from '../../hooks/useI18n';
import type { DemoPersonaRole } from '../../types/marketplace';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';

interface AccessDeniedCardProps {
  title: string;
  description: string;
  suggestedRole?: DemoPersonaRole;
  suggestedRoleLabel?: string;
}

export function AccessDeniedCard({
  title,
  description,
  suggestedRole,
  suggestedRoleLabel,
}: AccessDeniedCardProps) {
  const { locale } = useI18n();
  const navigate = useNavigate();
  const switchPersona = useMarketplaceStore((s) => s.switchPersona);
  const isDemoMode = ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' && APP_CONFIG.mode === 'DEMO';

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-[#10233F] dark:text-white">{title}</h1>
          <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Link
            to={`/${locale}`}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Về trang chủ
          </Link>
          {isDemoMode && suggestedRole && (
            <button
              type="button"
              onClick={() => {
                switchPersona(suggestedRole);
                navigate(suggestedRole === 'PLATFORM_ADMIN' ? `/${locale}/admin` : `/${locale}/app/dashboard`);
              }}
              className="h-9 px-4 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold inline-flex items-center"
            >
              Chuyển sang {suggestedRoleLabel ?? suggestedRole} (Demo)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
