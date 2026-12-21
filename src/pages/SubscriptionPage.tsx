import React from 'react';
import { Check } from 'lucide-react';
import { SAAS_PLANS } from '../config/app';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useAppStore } from '../stores/useAppStore';

export const SubscriptionPage: React.FC = () => {
  const { t, money } = useI18n();
  const db = useAppStore((s) => s.db);
  const upgradeSaasPlan = useAppStore((s) => s.upgradeSaasPlan);

  const currentPlan = db?.currentPlanCode ?? 'PREMIUM';
  const totalRooms = db?.physicalRooms.length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_subscription')}
        subtitle={`Gói hiện tại: ${currentPlan} · Đang quản lý ${totalRooms} phòng vật lý (không thu phí thật trong chế độ Demo)`}
      />

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {SAAS_PLANS.map((plan) => {
          const isCurrent = plan.code === currentPlan;
          return (
            <div
              key={plan.id}
              className={`rounded-xl border p-5 flex flex-col gap-3 bg-white dark:bg-slate-900 ${
                isCurrent ? 'border-[#0066FF] ring-1 ring-[#0066FF]' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#0066FF]">{plan.name}</div>
                <div className="text-xl font-bold mt-1 tabular-nums">
                  {plan.monthlyPriceVnd === null ? 'Liên hệ báo giá' : plan.monthlyPriceVnd === 0 ? 'Miễn phí' : `${money(plan.monthlyPriceVnd)}/tháng`}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {plan.maxRooms ? `${plan.minRooms}–${plan.maxRooms} phòng` : `Trên ${plan.minRooms - 1} phòng`}
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 flex-1">
                {plan.features.map((f) => (
                  <div key={f} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{f}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={isCurrent}
                onClick={() => upgradeSaasPlan(plan.code)}
                className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-default'
                    : 'bg-[#0066FF] text-white hover:bg-blue-700'
                }`}
              >
                {isCurrent ? 'Gói đang sử dụng' : 'Chuyển sang gói này (Demo)'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
