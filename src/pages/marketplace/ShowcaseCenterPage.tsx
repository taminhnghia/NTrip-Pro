import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database, ExternalLink, Layers, Palette, Search, Settings2 } from 'lucide-react';
import { SafeImage } from '../../components/common/SafeImage';
import { mapUnitTypeToMediaCategory } from '../../config/mediaRegistry';
import { resolveStorefrontTheme, STOREFRONT_THEME_PRESETS } from '../../config/storefrontThemes';
import {
  ALL_BUSINESS_SUBTYPES,
  getIndustryGroupById,
  getSubtypeByCode,
  INDUSTRY_TAXONOMY,
} from '../../data/industryTaxonomy';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { resolveServiceUnitRoute, resolveVenueRoute } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';

export function ShowcaseCenterPage() {
  const { locale } = useI18n();
  const { db, pushToast } = useAppStore();
  const { setDatasetMode } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  const [industryFilter, setIndustryFilter] = useState<string>('ALL');
  const [themeFilter, setThemeFilter] = useState<string>('ALL');
  const [serviceMode, setServiceMode] = useState<'ALL' | 'SINGLE' | 'MULTI'>('ALL');
  const [query, setQuery] = useState('');

  // Exclude showcase pages from search engine indexing
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const filteredVenues = useMemo(() => {
    if (!v13) return [];
    const q = query.trim().toLowerCase();
    return v13.venues.filter((v) => {
      if (industryFilter !== 'ALL' && v.industryGroupId !== industryFilter) return false;
      if (themeFilter !== 'ALL') {
        const th = resolveStorefrontTheme(v.themeId);
        if (th.id !== themeFilter && v.themeId !== themeFilter) return false;
      }
      const isMulti = Boolean(v.isMultiService);
      if (serviceMode === 'SINGLE' && isMulti) return false;
      if (serviceMode === 'MULTI' && !isMulti) return false;
      if (q && !v.name.toLowerCase().includes(q) && !v.city.toLowerCase().includes(q) && !(v.subtypeCode ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [v13, industryFilter, themeFilter, serviceMode, query]);

  if (!v13) return null;

  const currentMode = v13.datasetMode ?? 'STANDARD';

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10 space-y-10">
        {/* Header & Demo Notice */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-400 mb-2">
              DEMO SHOWCASE CENTER · KHÔNG LẬP CHỈ MỤC SEO
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Trung tâm Trưng bày Đa ngành & Theme
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Kiểm tra nhanh toàn bộ ngành nghề, subtype, bố cục storefront và chế độ dữ liệu mô phỏng (chạy độc lập ngoại tuyến, không yêu cầu API ngoài).
            </p>
          </div>

          {/* Dataset Mode Switcher */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
              <Database className="w-4 h-4" /> Dataset:
            </span>
            {(['LIGHT', 'STANDARD', 'FULL'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  const res = setDatasetMode(mode);
                  pushToast(res.ok ? 'success' : 'error', res.message);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  currentMode === mode ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Live Actual Metrics */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {[
            { label: 'Nhóm ngành', value: INDUSTRY_TAXONOMY.length },
            { label: 'Subtypes', value: ALL_BUSINESS_SUBTYPES.length },
            { label: 'Theme presets', value: STOREFRONT_THEME_PRESETS.length },
            { label: 'Cơ sở (Venues)', value: v13.venues.length },
            { label: 'Bộ phận (Units)', value: v13.serviceUnits.length },
            { label: 'Sản phẩm / Menu', value: v13.products.length },
          ].map((stat) => (
            <div key={stat.label} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-2xl font-bold tabular-nums text-[#10233F] dark:text-white">{stat.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </section>

        {/* 15 Industry Groups Matrix */}
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0066FF]" /> 15 Nhóm ngành cấu hình ({ALL_BUSINESS_SUBTYPES.length} mô hình con)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {INDUSTRY_TAXONOMY.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setIndustryFilter(industryFilter === g.id ? 'ALL' : g.id)}
                className={`text-left p-4 rounded-xl border transition-colors ${
                  industryFilter === g.id
                    ? 'border-[#0066FF] bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">{g.code}</span>
                  <span className="tabular-nums">{g.subtypes.length} subtypes</span>
                </div>
                <div className="font-bold text-sm mt-1">{g.name[locale]}</div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{g.tagline[locale]}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Filters */}
        <section className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên cơ sở, thành phố, mã subtype..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Tất cả 15 ngành</option>
              {INDUSTRY_TAXONOMY.map((g) => <option key={g.id} value={g.id}>{g.name[locale]}</option>)}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={themeFilter}
              onChange={(e) => setThemeFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Tất cả 24 theme</option>
              {STOREFRONT_THEME_PRESETS.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.layoutFamily})</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={serviceMode}
              onChange={(e) => setServiceMode(e.target.value as typeof serviceMode)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Đơn & Đa DV</option>
              <option value="SINGLE">Đơn dịch vụ</option>
              <option value="MULTI">Tổ hợp đa DV</option>
            </select>
          </div>
        </section>

        {/* Venues Directory */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold tabular-nums">
              Danh sách cơ sở demo ({filteredVenues.length})
            </h2>
            <Link to={`/${locale}/app/website`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066FF] hover:underline">
              <Settings2 className="w-3.5 h-3.5" /> Mở Website Builder
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredVenues.map((venue) => {
              const units = v13.serviceUnits.filter((u) => u.venueId === venue.id && u.active);
              const firstUnit = units[0];
              const theme = resolveStorefrontTheme(venue.themeId);
              const group = venue.industryGroupId ? getIndustryGroupById(venue.industryGroupId as Parameters<typeof getIndustryGroupById>[0]) : undefined;
              const subtype = venue.subtypeCode ? getSubtypeByCode(venue.subtypeCode) : undefined;
              const storefrontHref = venue.isMultiService
                ? `/${locale}/p/${venue.slug}`
                : resolveVenueRoute(locale, venue.slug, firstUnit?.unitType);
              return (
                <article key={venue.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
                  <div className="relative aspect-[16/9] bg-slate-900 overflow-hidden">
                    <SafeImage
                      src={venue.coverImage}
                      alt={venue.name}
                      category={mapUnitTypeToMediaCategory(firstUnit?.unitType ?? 'COFFEE')}
                      seedKey={venue.id}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>{group?.name[locale] ?? 'Đa dịch vụ'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{venue.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{theme.name}</span>
                    </div>
                    <h3 className="font-bold text-base">{venue.name}</h3>
                    <div className="text-xs text-slate-500">
                      {subtype ? subtype.name[locale] : `${units.length} bộ phận dịch vụ`} · {venue.isMultiService ? 'Multi-service' : 'Single-service'}
                    </div>
                    <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                      <Link
                        to={storefrontHref}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs font-semibold"
                        style={{ backgroundColor: theme.primaryHex }}
                      >
                        Mở storefront <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      {firstUnit && (
                        <Link
                          to={resolveServiceUnitRoute(locale, venue.slug, firstUnit.slug)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Dịch vụ <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 24 Visual Theme Presets Gallery */}
        <section className="pt-8 border-t border-slate-200 dark:border-slate-800">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#0066FF]" /> 24 Theme Presets ({STOREFRONT_THEME_PRESETS.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {STOREFRONT_THEME_PRESETS.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => setThemeFilter(themeFilter === th.id ? 'ALL' : th.id)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  themeFilter === th.id ? 'border-[#0066FF] ring-1 ring-[#0066FF]' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="w-4 h-4 rounded-sm border border-black/10" style={{ backgroundColor: th.primaryHex }} />
                  <span className="w-4 h-4 rounded-sm border border-black/10" style={{ backgroundColor: th.accentHex }} />
                </div>
                <div className="font-bold text-xs truncate">{th.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{th.layoutFamily}</div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </MarketplaceLayout>
  );
}
