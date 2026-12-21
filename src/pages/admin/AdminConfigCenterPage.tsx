import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Layers, Palette, Settings2 } from 'lucide-react';
import { STOREFRONT_THEMES } from '../../data/seeds/v13Seed';
import { useI18n } from '../../hooks/useI18n';
import { BOOKING_METHOD_REGISTRY } from '../../services/bookingMethodRegistry';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';

type ConfigSection = 'INDUSTRIES' | 'BOOKING_METHODS' | 'TEMPLATES' | 'RESOURCES' | 'RULES';

export function AdminConfigCenterPage({ section }: { section: ConfigSection }) {
  const { locale } = useI18n();
  const { db, pushToast } = useAppStore();
  const { updateIndustryConfig } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  if (!v13) return null;

  const methods = Object.values(BOOKING_METHOD_REGISTRY);

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100">
      <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to={`/${locale}/admin`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4" /> Admin Portal
          </Link>
          <span className="text-slate-300">/</span>
          <h1 className="font-bold text-sm">Config Center v1.3</h1>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <Link to={`/${locale}/admin/industries`} className={section === 'INDUSTRIES' ? 'text-[#0066FF]' : 'text-slate-500'}>Ngành hàng</Link>
          <Link to={`/${locale}/admin/booking-methods`} className={section === 'BOOKING_METHODS' ? 'text-[#0066FF]' : 'text-slate-500'}>12 Booking Methods</Link>
          <Link to={`/${locale}/admin/storefront-templates`} className={section === 'TEMPLATES' ? 'text-[#0066FF]' : 'text-slate-500'}>10 Storefront Themes</Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {(section === 'INDUSTRIES' || section === 'RULES') && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold inline-flex items-center gap-2"><Settings2 className="w-5 h-5 text-[#0066FF]" /> Cấu hình Ngành hàng & Quy tắc Hoa hồng</h2>
              <p className="text-xs text-slate-500 mt-1">Bật/tắt ngành dịch vụ, phương thức đặt chỗ hỗ trợ và tỷ lệ hoa hồng mặc định trên toàn sàn.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left">
                    <th className="p-3 font-semibold">Mã</th>
                    <th className="p-3 font-semibold">Ngành hàng</th>
                    <th className="p-3 font-semibold">Booking Methods</th>
                    <th className="p-3 font-semibold">Giao diện gợi ý</th>
                    <th className="p-3 font-semibold text-right">Hoa hồng mặc định</th>
                    <th className="p-3 font-semibold text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {v13.industryConfigs.map((cfg) => (
                    <tr key={cfg.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="p-3 font-mono font-bold">{cfg.code}</td>
                      <td className="p-3 font-semibold">{cfg.localizedName[locale]}</td>
                      <td className="p-3 font-mono text-[11px]">{cfg.supportedBookingMethods.join(', ')}</td>
                      <td className="p-3">{cfg.recommendedTheme}</td>
                      <td className="p-3 text-right tabular-nums font-bold">{cfg.defaultCommissionPercent}%</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const res = updateIndustryConfig(cfg.id, { active: !cfg.active });
                            pushToast('info', res.message);
                          }}
                          className={`px-3 py-1 rounded-lg font-semibold ${cfg.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {cfg.active ? 'Đang mở' : 'Đã tắt'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {(section === 'BOOKING_METHODS' || section === 'RESOURCES') && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold inline-flex items-center gap-2"><Layers className="w-5 h-5 text-[#0066FF]" /> Universal Booking Engine — 12 Phương thức đặt chỗ</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {methods.map((m) => (
                <div key={m.code} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-mono text-xs font-bold text-[#0066FF]">{m.code}</div>
                  <div className="font-bold text-base">{m.label[locale]}</div>
                  <div className="text-xs text-slate-500">Hành động: {m.actionLabel[locale]} · Xác nhận: {m.defaultConfirmation}</div>
                  <div className="text-[11px] text-slate-500">Tài nguyên mặc định: {m.defaultResourceTypes.join(', ') || 'Không yêu cầu'}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {section === 'TEMPLATES' && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold inline-flex items-center gap-2"><Palette className="w-5 h-5 text-[#0066FF]" /> 10 Theme Presets cho Dynamic Storefront</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {STOREFRONT_THEMES.map((th) => (
                <div key={th.id} className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                  <div className="h-20 p-3 flex flex-col justify-between text-white" style={{ backgroundColor: th.primaryHex }}>
                    <span className="font-mono text-[10px] opacity-80">{th.id}</span>
                    <span className="font-bold text-sm">{th.name}</span>
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="text-xs text-slate-600">{th.desc}</div>
                    <div className="text-[11px] text-slate-400 inline-flex items-center gap-1"><Check className="w-3 h-3 text-emerald-600" /> {th.fontHint}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
