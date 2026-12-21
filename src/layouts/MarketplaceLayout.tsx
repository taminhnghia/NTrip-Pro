import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Compass,
  Globe,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { APP_CONFIG, SUPPORTED_LOCALES, type SupportedCurrency, type SupportedLocale } from '../config/app';
import { useI18n } from '../hooks/useI18n';
import { useAppStore } from '../stores/useAppStore';
import { DEMO_PERSONAS, useMarketplaceStore } from '../stores/useMarketplaceStore';

export function MarketplaceLayout({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const { db, currency, setCurrency, setLocale } = useAppStore();
  const { activePersona, switchPersona } = useMarketplaceStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cartCount = db?.marketplace?.cart.items.length ?? 0;

  const handleLocaleChange = (nextLocale: SupportedLocale) => {
    setLocale(nextLocale);
    const segments = location.pathname.split('/').filter(Boolean);
    if (segments.length > 0 && ['vi', 'en', 'zh', 'ja'].includes(segments[0])) {
      segments[0] = nextLocale;
      navigate(`/${segments.join('/')}${location.search}`);
    } else {
      navigate(`/${nextLocale}${location.search}`);
    }
  };

  const navItems = [
    { to: `/${locale}/stays`, label: t('mkt_nav_stays') },
    { to: `/${locale}/tours`, label: t('mkt_nav_tours') },
    { to: `/${locale}/vehicles`, label: t('mkt_nav_vehicles') },
    { to: `/${locale}/transfers`, label: t('mkt_nav_transfers') },
    { to: `/${locale}/tickets`, label: t('mkt_nav_tickets') },
    { to: `/${locale}/packages`, label: t('mkt_nav_packages') },
    { to: `/${locale}/deals`, label: t('mkt_nav_deals') },
  ];

  const moreItems = [
    { to: `/${locale}/experiences`, label: t('mkt_nav_experiences') },
    { to: `/${locale}/restaurants`, label: t('mkt_nav_food') },
    { to: `/${locale}/coffee`, label: t('mkt_nav_coffee') },
    { to: `/${locale}/spa`, label: t('mkt_nav_spa') },
    { to: `/${locale}/guides`, label: t('mkt_nav_guides') },
    { to: `/${locale}/videos`, label: t('mkt_nav_videos') },
    { to: `/${locale}/map`, label: t('mkt_nav_map') },
    { to: `/${locale}/request-quote`, label: t('mkt_nav_rfq') },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-[#172B4D] dark:text-slate-100">
      {/* Subtle Demo Bar */}
      <div className="bg-[#10233F] text-slate-200 text-xs">
        <div className="max-w-7xl mx-auto px-4 h-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 truncate">
            <span className="font-medium whitespace-nowrap">{t('demo_banner')}</span>
            <span className="text-slate-500 hidden sm:inline">·</span>
            <Link to={`/${locale}/business`} className="hidden sm:inline hover:text-white transition-colors whitespace-nowrap">
              {t('mkt_partner_software')}
            </Link>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link to={`/${locale}/guest/central-boutique-hotel`} className="hidden md:inline hover:text-white transition-colors whitespace-nowrap">
              Guest QR Demo
            </Link>
            <Link to={`/${locale}/p/central-boutique-hotel`} className="hidden md:inline hover:text-white transition-colors whitespace-nowrap">
              Partner Site Demo
            </Link>
            <Link to={`/${locale}/app/inbox`} className="hover:text-white transition-colors whitespace-nowrap">
              {t('mkt_partner_portal')}
            </Link>
            <Link to={`/${locale}/admin`} className="hover:text-white transition-colors whitespace-nowrap">
              {t('mkt_admin_portal')}
            </Link>
          </div>
        </div>
      </div>

      {/* Main Clean White Public Header */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link to={`/${locale}`} className="shrink-0">
              <BrandLogo variant="horizontal" />
            </Link>

            <nav className="hidden lg:flex items-center gap-4">
              {navItems.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'text-[#0066FF]' : 'text-slate-600 dark:text-slate-300 hover:text-[#10233F] dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#10233F] whitespace-nowrap shrink-0"
                >
                  {t('mkt_nav_more')}
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {moreOpen && (
                  <div
                    className="absolute left-0 top-full mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-50"
                    onMouseLeave={() => setMoreOpen(false)}
                  >
                    {moreItems.map((mi) => (
                      <Link
                        key={mi.to}
                        to={mi.to}
                        onClick={() => setMoreOpen(false)}
                        className="block px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {mi.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Locale & Currency Switcher */}
            <div className="hidden sm:flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Language"
                value={locale}
                onChange={(e) => handleLocaleChange(e.target.value as SupportedLocale)}
                className="text-xs font-medium bg-transparent outline-none cursor-pointer"
              >
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code} className="text-slate-900">
                    {loc.code.toUpperCase()}
                  </option>
                ))}
              </select>
              <span className="text-slate-300">|</span>
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="text-xs font-medium bg-transparent outline-none cursor-pointer"
              >
                {(['VND', 'USD', 'CNY', 'JPY'] as SupportedCurrency[]).map((c) => (
                  <option key={c} value={c} className="text-slate-900">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <Link
              to={`/${locale}/account?tab=wishlist`}
              aria-label={t('mkt_wishlist')}
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Heart className="w-4 h-4" />
            </Link>

            <Link
              to={`/${locale}/cart`}
              aria-label={t('mkt_cart')}
              className="relative inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#FF681F] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </Link>

            <Link
              to={`/${locale}/partner/register`}
              className="hidden xl:inline-flex text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0066FF] whitespace-nowrap shrink-0 px-2"
            >
              {t('mkt_become_partner')}
            </Link>

            {/* Demo Persona Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setPersonaOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{DEMO_PERSONAS.find((p) => p.role === activePersona)?.label.split(' (')[0] ?? t('mkt_sign_in')}</span>
              </button>
              {personaOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-2 z-50"
                  onMouseLeave={() => setPersonaOpen(false)}
                >
                  <div className="px-3 pb-2 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Chuyển nhanh vai trò (Demo)</span>
                    <button type="button" onClick={() => setPersonaOpen(false)} className="text-slate-400 hover:text-slate-700">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {DEMO_PERSONAS.map((persona) => (
                      <button
                        key={persona.role}
                        type="button"
                        onClick={() => {
                          switchPersona(persona.role);
                          setPersonaOpen(false);
                          const dest = persona.defaultRoute.replace(/^\/vi/, `/${locale}`);
                          navigate(dest);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                          activePersona === persona.role ? 'bg-blue-50/70 dark:bg-blue-950/40' : ''
                        }`}
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">{persona.label}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">{persona.desc}</div>
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 mt-1 border-t border-slate-100 dark:border-slate-800 px-3 flex gap-2">
                    <Link
                      to={`/${locale}/account`}
                      onClick={() => setPersonaOpen(false)}
                      className="flex-1 text-center py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {t('mkt_account')}
                    </Link>
                    <Link
                      to={`/${locale}/login`}
                      onClick={() => setPersonaOpen(false)}
                      className="flex-1 text-center py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                    >
                      PMS Login
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 space-y-3 shadow-lg">
            <div className="grid grid-cols-2 gap-2">
              {[...navItems, ...moreItems].map((it) => (
                <Link
                  key={it.to}
                  to={it.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm font-medium py-1.5 text-slate-700 dark:text-slate-200 hover:text-[#0066FF]"
                >
                  {it.label}
                </Link>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-xs font-medium">
              <Link to={`/${locale}/partner/register`} onClick={() => setMobileMenuOpen(false)} className="text-[#0066FF]">
                {t('mkt_become_partner')}
              </Link>
              <Link to={`/${locale}/business`} onClick={() => setMobileMenuOpen(false)} className="text-slate-700 dark:text-slate-300">
                {t('mkt_partner_software')}
              </Link>
              <Link to={`/${locale}/admin`} onClick={() => setMobileMenuOpen(false)} className="text-slate-700 dark:text-slate-300">
                {t('mkt_admin_portal')}
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 pb-16 lg:pb-0">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#10233F] text-slate-300 pt-14 pb-20 lg:pb-10 mt-16">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-slate-800">
          <div className="col-span-2 md:col-span-1 space-y-3">
            <BrandLogo variant="horizontal" theme="dark" />
            <p className="text-xs leading-relaxed text-slate-400">
              Nền tảng du lịch hai chiều độc lập: kết nối du khách với dịch vụ bản địa và cung cấp hệ thống quản trị cho đối tác lưu trú, lữ hành và vận chuyển.
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold text-white mb-2">Khám phá</h4>
            <Link to={`/${locale}/stays`} className="block hover:text-white">Lưu trú</Link>
            <Link to={`/${locale}/tours`} className="block hover:text-white">Tour địa phương</Link>
            <Link to={`/${locale}/vehicles`} className="block hover:text-white">Thuê xe máy & ô tô</Link>
            <Link to={`/${locale}/transfers`} className="block hover:text-white">Đưa đón sân bay</Link>
            <Link to={`/${locale}/packages`} className="block hover:text-white">Combo tiết kiệm</Link>
          </div>
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold text-white mb-2">Dành cho đối tác</h4>
            <Link to={`/${locale}/business`} className="block hover:text-white">Phần mềm quản lý NTrip Pro</Link>
            <Link to={`/${locale}/partner/register`} className="block hover:text-white">Đăng ký trở thành đối tác</Link>
            <Link to={`/${locale}/app/inbox`} className="block hover:text-white">Hộp thư đối tác</Link>
            <Link to={`/${locale}/app/website`} className="block hover:text-white">Tạo website riêng (0% phí sàn)</Link>
            <Link to={`/${locale}/p/central-boutique-hotel`} className="block hover:text-white">Xem website đối tác mẫu</Link>
          </div>
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold text-white mb-2">Hệ thống & Demo</h4>
            <Link to={`/${locale}/request-quote`} className="block hover:text-white">Yêu cầu báo giá đoàn</Link>
            <Link to={`/${locale}/guest/central-boutique-hotel`} className="block hover:text-white">Guest Portal QR (Demo)</Link>
            <Link to={`/${locale}/admin`} className="block hover:text-white">Quản trị nền tảng (Admin)</Link>
            <Link to={`/${locale}/admin/distribution`} className="block hover:text-white">Trung tâm điều phối</Link>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 NTrip Pro v{APP_CONFIG.version} · Sản phẩm độc lập.</span>
          <span>{t('demo_banner')} · {t('demo_rate_notice')}</span>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {[
          { to: `/${locale}`, icon: Compass, label: t('mkt_mobile_explore') },
          { to: `/${locale}/stays`, icon: Search, label: t('mkt_mobile_search') },
          { to: `/${locale}/account?tab=orders`, icon: ShoppingBag, label: t('mkt_mobile_orders') },
          { to: `/${locale}/account?tab=wishlist`, icon: Heart, label: t('mkt_wishlist') },
          { to: `/${locale}/account`, icon: User, label: t('mkt_account') },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = location.pathname === tab.to.split('?')[0];
          return (
            <Link
              key={tab.label}
              to={tab.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#0066FF]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
