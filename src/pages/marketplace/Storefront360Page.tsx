import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  Globe,
  Heart,
  Layers,
  MapPin,
  Package,
  ShoppingCart,
  Sparkles,
  Users,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/app';
import { BUSINESS_TEMPLATES_32 } from '../../data/seeds/businessTemplates32';
import { useI18n } from '../../hooks/useI18n';
import {
  INDUSTRY_LAYOUT_PROFILES_16,
  resolveStorefrontLayoutProfile,
} from '../../services/storefrontLayoutEngine';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';

export default function Storefront360Page() {
  const { t, locale, currency, money } = useI18n();
  const { venueId } = useParams<{ venueId?: string }>();
  const {
    ms,
    loading,
    hydrate,
    addToUniversalCart,
    addWalkInGuest,
    toggleSavedVenueV3,
    toggleFavoriteServiceV3,
    trackRecentlyViewedV4,
    submitReviewV4,
  } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState<string>(venueId ?? '');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [toast, setToast] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');

  // Expanded F&B / Restaurant options (Phase 08)
  const [diningMode, setDiningMode] = useState<'TABLE_ONLY' | 'PRE_ORDER' | 'TAKEAWAY' | 'SCHEDULED_PICKUP' | 'GROUP_DINING'>('PRE_ORDER');
  const [drinkSize, setDrinkSize] = useState<'M' | 'L'>('M');
  const [iceLevel, setIceLevel] = useState<'NORMAL' | 'LESS' | 'HOT'>('NORMAL');
  const [sweetness, setSweetness] = useState<'100%' | '70%' | '30%'>('70%');
  const [dietaryNote, setDietaryNote] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewRating, setReviewRating] = useState(5);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (venueId) setSelectedVenueId(venueId);
  }, [venueId]);

  useEffect(() => {
    if (ms && activeVenueIdRef(venueId, selectedVenueId)) {
      const target = activeVenueIdRef(venueId, selectedVenueId);
      if (target && ms.venues.some((v) => v.id === target)) {
        void trackRecentlyViewedV4(target);
      }
    }
  }, [venueId]);

  function activeVenueIdRef(param?: string, sel?: string): string {
    return param || sel || '';
  }

  const publishedVenues = useMemo(
    () => (ms ? ms.venues.filter((v) => v.published !== false && v.active) : []),
    [ms]
  );

  // CRITICAL: When :venueId param is supplied, resolve strictly by id or custom slug.
  // NEVER silently fall back/redirect to another business if missing, inactive, or unpublished!
  const matchedByParam = useMemo(() => {
    if (!ms || !venueId) return null;
    const cfgMatch = ms.release03?.storefrontConfigs.find((c) => c.slug === venueId);
    const targetId = cfgMatch?.venueId ?? venueId;
    const venue = ms.venues.find((v) => v.id === targetId);
    if (!venue || !venue.active || venue.published === false) return null;
    return venue;
  }, [ms, venueId]);

  const activeVenue = useMemo(() => {
    if (venueId) return matchedByParam;
    return publishedVenues.find((v) => v.id === selectedVenueId) ?? publishedVenues[0] ?? null;
  }, [venueId, matchedByParam, publishedVenues, selectedVenueId]);

  const studioConfig = useMemo(
    () => (ms && activeVenue ? ms.release03?.storefrontConfigs.find((c) => c.venueId === activeVenue.id) : undefined),
    [ms, activeVenue]
  );

  const layoutProfile = useMemo(
    () => (activeVenue ? resolveStorefrontLayoutProfile(activeVenue) : INDUSTRY_LAYOUT_PROFILES_16[2]),
    [activeVenue]
  );

  const venueUnits = useMemo(
    () => (ms && activeVenue ? ms.businessUnits.filter((u) => u.venueId === activeVenue.id) : []),
    [ms, activeVenue]
  );

  const venueServices = useMemo(
    () =>
      ms && activeVenue
        ? ms.services.filter(
            (s) => s.venueId === activeVenue.id && s.active && (unitFilter === 'ALL' || s.businessUnitId === unitFilter)
          )
        : [],
    [ms, activeVenue, unitFilter]
  );

  const venuePackages = useMemo(
    () => (ms && activeVenue ? ms.packages.filter((p) => p.venueId === activeVenue.id && p.active) : []),
    [ms, activeVenue]
  );

  const venueStaff = useMemo(
    () => (ms && activeVenue ? ms.resources.filter((r) => r.venueId === activeVenue.id && r.kind === 'STAFF' && r.active) : []),
    [ms, activeVenue]
  );

  const cartCount = ms?.cartItems?.length ?? 0;
  const savedVenueIds = ms?.release03?.savedVenueIds ?? [];
  const favoriteServiceIds = ms?.release03?.favoriteServiceIds ?? [];
  const hasFnbCapability = activeVenue?.activeTemplates.some((tp) => tp.includes('COFFEE') || tp.includes('RESTAURANT'));

  if (loading && !ms) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">{t('r3_loading')}</div>;
  }

  // Honest 404 / Unpublished view — zero silent cross-tenant redirect
  if (!ms || !activeVenue) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] flex flex-col items-center justify-center px-4 text-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-bold text-[#10233F] dark:text-white">{t('r3_not_found_title')}</h1>
          <p className="text-sm text-slate-500">
            {t('r3_not_found_desc', { slug: venueId ?? 'none' })}
          </p>
          <Link
            to={`/${locale}/storefront-360`}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0066FF] text-white text-sm font-semibold hover:bg-[#0052CC]"
          >
            {t('r3_back_to_list')}
          </Link>
        </div>
      </div>
    );
  }

  const isSaved = savedVenueIds.includes(activeVenue.id);

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100">
      {/* Public Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={`/${locale}`} className="font-bold text-base tracking-tight text-[#10233F] dark:text-white">
              NTrip Pro
            </Link>
            <span className="hidden sm:inline text-xs text-slate-400">/ Storefront 360</span>
            <span className="text-[11px] font-mono-num px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-[#0066FF]">
              DEMO v{APP_CONFIG.version}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/${locale}/super-app`}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <span>{t('nav_super_app')}</span>
            </Link>
            <Link
              to={`/${locale}/experience-planner`}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{t('r3_plan_experience')}</span>
            </Link>
            <Link
              to={`/${locale}/universal-cart`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('r3_cart_label', { count: cartCount })}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {studioConfig?.promoBanner && (
          <div className="rounded-lg bg-[#10233F] text-white px-4 py-2 text-xs font-medium flex items-center justify-between gap-2">
            <span>{studioConfig.promoBanner}</span>
            <span className="text-[11px] text-blue-200">{t('r3_demo_fx_note', { currency })}</span>
          </div>
        )}

        {toast && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast('')} className="underline">
              {t('r3_dismiss')}
            </button>
          </div>
        )}

        {/* Venue Switcher */}
        <section className="flex overflow-x-auto gap-2 pb-1">
          {publishedVenues.map((v) => (
            <Link
              key={v.id}
              to={`/${locale}/storefront-360/${v.id}`}
              onClick={() => {
                setSelectedVenueId(v.id);
                setUnitFilter('ALL');
              }}
              className={`px-3.5 py-2 rounded-xl border text-left shrink-0 transition-colors ${
                v.id === activeVenue.id
                  ? 'border-[#0066FF] bg-[#10233F] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0066FF]'
              }`}
            >
              <div className="text-sm font-bold">{v.name}</div>
              <div className={`text-[11px] ${v.id === activeVenue.id ? 'text-blue-200' : 'text-slate-500'}`}>
                {v.city} • {v.businessUnitIds.length} • {v.openTime}–{v.closeTime}
              </div>
            </Link>
          ))}
        </section>

        {/* Capability-Driven Hero Card */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0066FF] font-semibold">
              <Layers className="w-4 h-4" />
              <span>{locale === 'vi' ? layoutProfile.labelVi : layoutProfile.labelEn}</span>
              <span className="text-slate-400">•</span>
              <Globe className="w-3.5 h-3.5" />
              <span>{activeVenue.timeZone ?? 'Asia/Ho_Chi_Minh'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{activeVenue.name}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {studioConfig?.brandTagline ?? activeVenue.description}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {activeVenue.address}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num">
                <Clock className="w-3.5 h-3.5" /> {activeVenue.openTime}–{activeVenue.closeTime}
              </span>
              <span>VAT: {activeVenue.taxPercent ?? 8}%</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {layoutProfile.highlights.map((h) => (
                <span key={h} className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {h}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleSavedVenueV3(activeVenue.id)}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-semibold ${
                isSaved ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300' : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
            <Link
              to={`/${locale}/experience-planner`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-[#0052CC]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{locale === 'vi' ? layoutProfile.primaryCtaVi : layoutProfile.primaryCtaEn}</span>
            </Link>
          </div>
        </section>

        {/* Quick F&B / Coffee Modifier Bar when venue supports Food/Beverage */}
        {hasFnbCapability && (
          <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
              <Coffee className="w-4 h-4" />
              <span>F&amp;B / Café Order Options</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={diningMode} onChange={(e) => setDiningMode(e.target.value as typeof diningMode)} className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2 py-1">
                <option value="TABLE_ONLY">Table Only</option>
                <option value="PRE_ORDER">Table + Pre-order</option>
                <option value="TAKEAWAY">Takeaway</option>
                <option value="SCHEDULED_PICKUP">Scheduled Pickup</option>
                <option value="GROUP_DINING">Group Dining</option>
              </select>
              <select value={drinkSize} onChange={(e) => setDrinkSize(e.target.value as 'M' | 'L')} className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2 py-1">
                <option value="M">Size M</option>
                <option value="L">Size L</option>
              </select>
              <select value={iceLevel} onChange={(e) => setIceLevel(e.target.value as 'NORMAL' | 'LESS' | 'HOT')} className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2 py-1">
                <option value="NORMAL">Normal Ice</option>
                <option value="LESS">Less Ice</option>
                <option value="HOT">Hot</option>
              </select>
              <select value={sweetness} onChange={(e) => setSweetness(e.target.value as '100%' | '70%' | '30%')} className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2 py-1">
                <option value="100%">100% Sugar</option>
                <option value="70%">70% Sugar</option>
                <option value="30%">30% Sugar</option>
              </select>
              <input
                type="text"
                value={dietaryNote}
                onChange={(e) => setDietaryNote(e.target.value)}
                placeholder="Dietary / instructions..."
                className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
              />
            </div>
          </section>
        )}

        {/* Units & Services Catalog */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-bold">{t('r3_departments_services')}</h2>
            <div className="flex overflow-x-auto gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setUnitFilter('ALL')}
                className={`px-3 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                  unitFilter === 'ALL'
                    ? 'bg-[#10233F] text-white border-[#10233F]'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                {t('r3_all_units', { count: venueUnits.length })}
              </button>
              {venueUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUnitFilter(u.id)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                    unitFilter === u.id
                      ? 'bg-[#10233F] text-white border-[#10233F]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  {u.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {venueServices.map((srv) => {
              const isFav = favoriteServiceIds.includes(srv.id);
              const isBev = srv.businessUnitId === 'bu-bev';
              return (
                <article
                  key={srv.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0066FF]">{srv.category}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono-num text-slate-500">{srv.standardDurationMinutes}m</span>
                        <button
                          type="button"
                          aria-label={`Favorite ${srv.name}`}
                          onClick={() => void toggleFavoriteServiceV3(srv.id)}
                          className={isFav ? 'text-rose-500' : 'text-slate-300 hover:text-rose-400'}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                    <h3 className="font-bold text-sm">{srv.name}</h3>
                    <p className="text-xs text-slate-500">{srv.description}</p>
                    <div className="text-[11px] text-slate-400">
                      {srv.cancellationPolicy} • {srv.bookingPolicy}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="font-bold font-mono-num text-base">{money(srv.basePriceVnd)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await addToUniversalCart({
                          venueId: activeVenue.id,
                          venueName: activeVenue.name,
                          businessUnitId: srv.businessUnitId,
                          kind: isBev ? 'FOOD_BEVERAGE' : 'SCHEDULED_SERVICE',
                          refId: srv.id,
                          title: srv.name,
                          quantity: 1,
                          unitPriceVnd: srv.basePriceVnd,
                          notes: isBev ? `${diningMode} | ${drinkSize} | ${iceLevel} | ${sweetness}` : undefined,
                        });
                        setToast(t('r3_added_toast', { name: srv.name }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
                    >
                      {t('r3_add_to_cart')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Packages & Specialists */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 space-y-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Package className="w-5 h-5 text-[#0066FF]" />
              {t('r3_packages_title')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {venuePackages.map((pkg) => (
                <div key={pkg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="text-[11px] font-semibold text-[#00B8A9]">{pkg.kind}</div>
                  <div className="font-bold text-sm">{pkg.name}</div>
                  <div className="text-xs text-slate-500 font-mono-num">{pkg.totalSessions} • {pkg.validityDays}d</div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="font-bold font-mono-num text-sm">{money(pkg.priceVnd)}</span>
                      <span className="ml-2 text-xs line-through text-slate-400 font-mono-num">{money(pkg.retailValueVnd)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await addToUniversalCart({
                          venueId: activeVenue.id,
                          venueName: activeVenue.name,
                          businessUnitId: venueUnits[0]?.id ?? 'default',
                          kind: 'SERVICE_PACKAGE',
                          refId: pkg.id,
                          title: pkg.name,
                          quantity: 1,
                          unitPriceVnd: pkg.priceVnd,
                        });
                        setToast(t('r3_added_toast', { name: pkg.name }));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#10233F] text-white text-xs font-semibold"
                    >
                      {t('r3_add_to_cart')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0066FF]" />
                {t('r3_staff_title', { count: venueStaff.length })}
              </h2>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {venueStaff.map((st) => (
                  <div key={st.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between gap-2">
                    <span className="font-semibold">{st.name}</span>
                    <span className="text-slate-500">{st.qualifications.join(', ')}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <h2 className="text-sm font-bold">{t('r3_waitlist_title')}</h2>
              <input
                type="text"
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder={t('r3_name_placeholder')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
              />
              <input
                type="text"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder={t('r3_phone_placeholder')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!walkInName.trim()) return;
                  const entry = await addWalkInGuest({
                    venueId: activeVenue.id,
                    customerName: walkInName,
                    customerPhone: walkInPhone || '0900000000',
                    requestedServiceIds: venueServices.slice(0, 1).map((s) => s.id),
                    channel: 'STOREFRONT',
                    partySize: 1,
                  });
                  setWalkInName('');
                  setWalkInPhone('');
                  if (entry) setToast(`Waitlist #${entry.id.slice(-4)} (~${entry.estimatedWaitMinutes}m).`);
                }}
                className="w-full py-2 rounded-lg bg-[#00B8A9] text-white text-xs font-semibold hover:opacity-95"
              >
                {t('r3_join_queue')}
              </button>
            </div>
          </section>
        </div>

        {/* Policies & Customer Reviews (Phase 06) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <h2 className="text-sm font-bold">Policies &amp; Contact</h2>
            <p className="text-slate-600 dark:text-slate-300">{studioConfig?.policiesSummary ?? 'Standard flexible cancellation policy applies in DEMO mode.'}</p>
            <div className="text-slate-500">Phone: {studioConfig?.contactPhone ?? '0900 123 456 (DEMO)'}</div>
            <div className="text-slate-500">Email: {studioConfig?.contactEmail ?? 'hello@demo.ntrip.local'}</div>
          </div>
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold">Customer Reviews (DEMO)</h2>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {(ms.release04?.reviews ?? []).filter((r) => r.venueId === activeVenue.id).map((rev) => (
                <div key={rev.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60">
                  <div className="font-semibold flex justify-between">
                    <span>{rev.customerName}</span>
                    <span className="text-amber-500">{'★'.repeat(rev.rating)}</span>
                  </div>
                  <p className="text-slate-500 mt-0.5">{rev.comment}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} className="rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1">
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}★</option>)}
              </select>
              <input value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Share a demo review..." className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1" />
              <button
                type="button"
                onClick={async () => {
                  const r = await submitReviewV4({ venueId: activeVenue.id, customerName: 'Guest Reviewer (DEMO)', rating: reviewRating, comment: reviewComment });
                  if (r.ok) {
                    setReviewComment('');
                    setToast('Review submitted (DEMO).');
                  }
                }}
                className="px-3 py-1 rounded bg-[#0066FF] text-white font-semibold"
              >
                Post
              </button>
            </div>
          </div>
        </section>

        <footer className="border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
          <span>
            {BUSINESS_TEMPLATES_32.length} templates • {INDUSTRY_LAYOUT_PROFILES_16.length} layout profiles (NTrip Pro DEMO)
          </span>
          <span>
            /{locale}/storefront-360/{studioConfig?.slug ?? activeVenue.id} • {t('r3_demo_fx_note', { currency })}
          </span>
        </footer>
      </main>
    </div>
  );
}
