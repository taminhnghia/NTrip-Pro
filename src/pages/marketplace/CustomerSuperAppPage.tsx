import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  Calendar,
  Compass,
  Gift,
  Heart,
  Home,
  MapPin,
  Receipt,
  Search,
  ShoppingCart,
  Sparkles,
  Ticket,
  User,
  Wallet,
} from 'lucide-react';
import { DEMO_CUSTOMER_ACCOUNTS } from '../../data/seeds/release04Seed';
import { useI18n } from '../../hooks/useI18n';
import { generateNaviProInsightsV3 } from '../../services/naviProV3Service';
import { DEMO_VOUCHERS } from '../../services/pricingValidationV3';
import { INDUSTRY_LAYOUT_PROFILES_16 } from '../../services/storefrontLayoutEngine';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';

type TabId = 'HOME' | 'DISCOVER' | 'NEARBY' | 'EXPERIENCES' | 'BOOKINGS' | 'ACCOUNT';

export default function CustomerSuperAppPage() {
  const { t, locale, currency, money } = useI18n();
  const {
    ms,
    hydrate,
    addToUniversalCart,
    toggleSavedVenueV3,
    submitSupportRequestV3,
    markCustomerNotificationReadV4,
    switchDemoAccountV4,
  } = useMultiServiceStore();

  const [tab, setTab] = useState<TabId>('HOME');
  const [query, setQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportOrderId, setSupportOrderId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const publishedVenues = useMemo(
    () => (ms ? ms.venues.filter((v) => v.active && v.published !== false) : []),
    [ms]
  );

  const cities = useMemo(() => Array.from(new Set(publishedVenues.map((v) => v.city))), [publishedVenues]);

  const filteredServices = useMemo(() => {
    if (!ms) return [];
    const q = query.trim().toLowerCase();
    return ms.services.filter((s) => {
      const venue = publishedVenues.find((v) => v.id === s.venueId);
      if (!venue || !s.active) return false;
      if (cityFilter !== 'ALL' && venue.city !== cityFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.category} ${s.description} ${venue.name} ${venue.city}`.toLowerCase().includes(q);
    });
  }, [ms, publishedVenues, query, cityFilter]);

  const customerInsights = useMemo(
    () => (ms ? generateNaviProInsightsV3(ms).filter((i) => i.audience === 'CUSTOMER') : []),
    [ms]
  );

  if (!ms) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">{t('r3_loading')}</div>;
  }

  const r4 = ms.release04;
  const activeAcct = DEMO_CUSTOMER_ACCOUNTS.find((a) => a.id === r4?.activeDemoAccountId) ?? DEMO_CUSTOMER_ACCOUNTS[1];
  const savedIds = ms.release03?.savedVenueIds ?? [];
  const favIds = ms.release03?.favoriteServiceIds ?? [];
  const v3Orders = ms.release03?.v3Orders ?? [];
  const supportReqs = ms.release03?.supportRequests ?? [];
  const giftVouchers = r4?.giftVouchers ?? [];
  const memberships = r4?.memberships ?? [];
  const customerNotifs = r4?.customerNotifications ?? [];
  const recentlyViewed = r4?.recentlyViewed ?? [];
  const unreadCount = customerNotifs.filter((n) => !n.read).length;
  const cartCount = ms.cartItems?.length ?? 0;

  const navItems: Array<[TabId, React.ComponentType<{ className?: string }>, string]> = [
    ['HOME', Home, t('r4_home')],
    ['DISCOVER', Compass, t('r4_discover')],
    ['NEARBY', MapPin, t('r4_nearby')],
    ['EXPERIENCES', Sparkles, t('r4_experiences')],
    ['BOOKINGS', Receipt, `${t('r4_my_bookings')} (${v3Orders.length})`],
    ['ACCOUNT', User, `${t('r4_account')}${unreadCount > 0 ? ` •${unreadCount}` : ''}`],
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100 pb-20 md:pb-8">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link to={`/${locale}`} className="font-bold text-[#10233F] dark:text-white">NTrip Pro</Link>
            <span className="hidden sm:inline text-xs text-[#0066FF] font-semibold">{t('nav_super_app')}</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link to={`/${locale}/partners`} className="hidden lg:inline px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              {t('r4_partner_acquisition')}
            </Link>
            <Link to={`/${locale}/experience-planner`} className="hidden sm:inline px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              {t('r3_plan_experience')}
            </Link>
            <Link to={`/${locale}/universal-cart`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white">
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('r3_cart_label', { count: cartCount })}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Desktop Primary Tabs */}
        <div className="hidden md:flex flex-wrap gap-2">
          {navItems.map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border ${
                tab === id
                  ? 'bg-[#10233F] text-white border-[#10233F]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="underline">{t('r3_dismiss')}</button>
          </div>
        )}

        {tab === 'HOME' && (
          <div className="space-y-6">
            {/* Hero search */}
            <section className="rounded-2xl bg-[#10233F] text-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold">Welcome, {activeAcct.name}</h1>
                  <p className="text-xs text-blue-200 mt-0.5">
                    {activeAcct.group} • {t('r4_no_charge_badge')}
                  </p>
                </div>
                <Link to={`/${locale}/storefront-360`} className="px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">
                  {t('r3_browse_storefront')}
                </Link>
              </div>
              <div className="relative max-w-2xl">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value.trim()) setTab('DISCOVER');
                  }}
                  placeholder="Search venues, spa, coffee, tours, workshops..."
                  className="w-full rounded-lg bg-white text-slate-900 pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </section>

            {/* Popular Categories */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold">{t('r4_experiences')} (16)</h2>
              <div className="flex overflow-x-auto gap-2 pb-1">
                {INDUSTRY_LAYOUT_PROFILES_16.slice(0, 10).map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setTab('EXPERIENCES')}
                    className="shrink-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    {locale === 'vi' ? p.labelVi : p.labelEn}
                  </button>
                ))}
              </div>
            </section>

            {/* Featured Venues */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold">{t('r4_featured_venues')}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {publishedVenues.map((v) => (
                  <Link
                    key={v.id}
                    to={`/${locale}/storefront-360/${v.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 hover:border-[#0066FF] transition"
                  >
                    <div className="text-[11px] font-semibold text-[#0066FF]">{v.city} • {v.openTime}–{v.closeTime}</div>
                    <div className="font-bold text-sm">{v.name}</div>
                    <div className="text-xs text-slate-500 line-clamp-2">{v.description ?? v.address}</div>
                  </Link>
                ))}
              </div>
            </section>

            {/* Available Today & Recommended */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold">{t('r4_available_today')}</h2>
                <span className="text-[11px] text-slate-500">{t('r4_recommended_fictional')}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {ms.services.filter((s) => s.active).slice(0, 6).map((srv) => {
                  const v = publishedVenues.find((x) => x.id === srv.venueId);
                  if (!v) return null;
                  return (
                    <div key={srv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-slate-500">{v.name}</div>
                        <div className="font-semibold text-sm">{srv.name}</div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="font-mono-num font-bold text-xs">{money(srv.basePriceVnd)}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await addToUniversalCart({
                              venueId: v.id,
                              venueName: v.name,
                              businessUnitId: srv.businessUnitId,
                              kind: 'SCHEDULED_SERVICE',
                              refId: srv.id,
                              title: srv.name,
                              quantity: 1,
                              unitPriceVnd: srv.basePriceVnd,
                            });
                            setNotice(t('r3_added_toast', { name: srv.name }));
                          }}
                          className="px-2.5 py-1 rounded bg-[#0066FF] text-white text-xs font-semibold"
                        >
                          + Cart
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Offers, Recently Viewed & Upcoming */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Ticket className="w-4 h-4 text-[#00B8A9]" /> {t('r4_offers_title')}</h2>
                {Object.entries(DEMO_VOUCHERS).map(([code, v]) => (
                  <div key={code} className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between">
                    <span className="font-mono-num font-bold text-[#0066FF]">{code}</span>
                    <span className="text-slate-500">{v.label}</span>
                  </div>
                ))}
              </section>
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold">{t('r4_recently_viewed')}</h2>
                {recentlyViewed.length === 0 ? (
                  <div className="text-xs text-slate-500">Visit a storefront to see your history here.</div>
                ) : (
                  recentlyViewed.slice(0, 4).map((rv) => (
                    <Link key={rv.venueId} to={`/${locale}/storefront-360/${rv.venueId}`} className="block p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold hover:underline">
                      {rv.venueName} <span className="text-slate-400 font-normal">• {rv.city}</span>
                    </Link>
                  ))
                )}
              </section>
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Calendar className="w-4 h-4 text-[#0066FF]" /> {t('r4_upcoming_reservations')}</h2>
                {v3Orders.length === 0 ? (
                  <div className="text-xs text-slate-500">No upcoming reservations yet.</div>
                ) : (
                  v3Orders.slice(0, 3).map((o) => (
                    <div key={o.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between">
                      <span className="font-mono-num font-semibold">{o.orderNumber}</span>
                      <span className="text-[#0066FF]">{o.status}</span>
                    </div>
                  ))
                )}
              </section>
            </div>
          </div>
        )}

        {tab === 'DISCOVER' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search venues, spa, facial, dining, workshops, cities..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="ALL">All cities</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {customerInsights.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {customerInsights.map((ins) => (
                  <div key={ins.id} className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/20 p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-[#0066FF]">
                      <span>{ins.title}</span>
                      <span className="text-[10px]">Fictional Demo</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{ins.explanation}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServices.map((srv) => {
                const venue = publishedVenues.find((v) => v.id === srv.venueId)!;
                return (
                  <div key={srv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[#0066FF]">{venue.name} • {venue.city}</div>
                      <div className="font-bold text-sm mt-0.5">{srv.name}</div>
                      <div className="text-xs text-slate-500 mt-1">{srv.description}</div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="font-mono-num font-bold text-sm">{money(srv.basePriceVnd)}</span>
                      <div className="flex gap-2">
                        <Link to={`/${locale}/storefront-360/${venue.id}`} className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                          Visit
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            await addToUniversalCart({
                              venueId: venue.id,
                              venueName: venue.name,
                              businessUnitId: srv.businessUnitId,
                              kind: 'SCHEDULED_SERVICE',
                              refId: srv.id,
                              title: srv.name,
                              quantity: 1,
                              unitPriceVnd: srv.basePriceVnd,
                            });
                            setNotice(t('r3_added_toast', { name: srv.name }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
                        >
                          + Cart
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'NEARBY' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
              <div className="text-xs text-slate-700 dark:text-blue-200">
                Browse interactive OpenStreetMap pins with clustering, explicit-permission geolocation, and demo coordinates.
              </div>
              <Link to={`/${locale}/map`} className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold whitespace-nowrap">
                Open Live Map
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {publishedVenues.map((v, idx) => (
                <div key={v.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{v.name}</div>
                    <div className="text-xs text-slate-500">{v.address} • Est. {(idx + 1) * 1.4} km (simulated)</div>
                  </div>
                  <Link to={`/${locale}/storefront-360/${v.id}`} className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">
                    Open
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'EXPERIENCES' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {INDUSTRY_LAYOUT_PROFILES_16.map((p) => (
              <div key={p.key} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className={`w-8 h-1.5 rounded ${p.accentClass}`} />
                <div className="font-bold text-sm">{locale === 'vi' ? p.labelVi : p.labelEn}</div>
                <ul className="text-xs text-slate-500 space-y-0.5">
                  {p.highlights.map((h) => <li key={h}>• {h}</li>)}
                </ul>
              </div>
            ))}
          </div>
        )}

        {tab === 'BOOKINGS' && (
          <div className="space-y-4">
            {v3Orders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                No bookings yet. Explore Storefront 360 and check out via Universal Cart.
              </div>
            ) : (
              v3Orders.map((o) => (
                <div key={o.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap justify-between gap-2 font-bold">
                    <span className="font-mono-num">{o.orderNumber} — {o.status}</span>
                    <span className="font-mono-num">{money(o.grandNetTotalVnd)}</span>
                  </div>
                  <div className="text-slate-500">
                    {o.customerName} • {o.supplierOrders.length} venue(s) • Paid {money(o.grandCashCollectedVnd)} • Refunded {money(o.grandRefundedVnd)}
                  </div>
                </div>
              ))
            )}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-sm font-bold flex items-center gap-2"><Wallet className="w-4 h-4 text-[#0066FF]" /> Package Wallets ({ms.packageWallets.length})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {ms.packageWallets.map((w) => (
                  <div key={w.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <div className="font-semibold">{w.packageName}</div>
                    <div className="text-slate-500 font-mono-num">{w.customerName} • {w.remainingSessions}/{w.totalSessions} sessions</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'ACCOUNT' && (
          <div className="space-y-6">
            {/* DEMO Account Switcher */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h2 className="text-sm font-bold">DEMO Account Switcher</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {DEMO_CUSTOMER_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.id}
                    type="button"
                    onClick={() => void switchDemoAccountV4(acct.id)}
                    className={`p-3 rounded-lg border text-left text-xs ${
                      activeAcct.id === acct.id
                        ? 'border-[#0066FF] bg-blue-50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-bold">{acct.name}</div>
                    <div className="text-slate-500">{acct.group}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Memberships & Vouchers */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Gift className="w-4 h-4 text-[#00B8A9]" /> {t('r4_memberships_vouchers')}</h2>
                {memberships.map((m) => (
                  <div key={m.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 text-xs">
                    <div className="font-bold">{m.code} ({m.tier}) — {m.status}</div>
                    <div className="text-slate-500">{m.benefitSummary}</div>
                  </div>
                ))}
                {giftVouchers.map((g) => (
                  <div key={g.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between">
                    <span className="font-mono-num font-bold text-[#0066FF]">{g.code}</span>
                    <span className="font-mono-num">{money(g.remainingValueVnd)} • {g.status}</span>
                  </div>
                ))}
              </section>

              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Bell className="w-4 h-4 text-[#0066FF]" /> {t('r4_notifications_inbox')} ({unreadCount})</h2>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {customerNotifs.map((n) => (
                    <div key={n.id} className={`p-2.5 rounded text-xs ${n.read ? 'bg-slate-50 dark:bg-slate-800/30' : 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900'}`}>
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>{n.title}</span>
                        {!n.read && (
                          <button type="button" onClick={() => void markCustomerNotificationReadV4(n.id)} className="text-[#0066FF] underline text-[11px]">
                            Mark read
                          </button>
                        )}
                      </div>
                      <div className="text-slate-500 mt-0.5">{n.message}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Saved Venues & Favorites */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Bookmark className="w-4 h-4 text-amber-500" /> Saved Venues ({savedIds.length})</h2>
                {savedIds.map((vid) => {
                  const v = ms.venues.find((x) => x.id === vid);
                  if (!v) return null;
                  return (
                    <div key={vid} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center text-xs">
                      <Link to={`/${locale}/storefront-360/${v.id}`} className="font-semibold hover:underline">{v.name}</Link>
                      <button type="button" onClick={() => void toggleSavedVenueV3(vid)} className="text-slate-400 hover:text-red-500">Remove</button>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5"><Heart className="w-4 h-4 text-rose-500" /> Favorite Services ({favIds.length})</h2>
                {favIds.map((sid) => {
                  const s = ms.services.find((x) => x.id === sid);
                  if (!s) return null;
                  return (
                    <div key={sid} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 flex justify-between text-xs">
                      <span className="font-semibold">{s.name}</span>
                      <span className="font-mono-num">{money(s.basePriceVnd)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Support Request */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold">Support Inquiry (DEMO)</h2>
                <input value={supportOrderId} onChange={(e) => setSupportOrderId(e.target.value)} placeholder="Order ID (optional)" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
                <input value={supportSubject} onChange={(e) => setSupportSubject(e.target.value)} placeholder="Subject..." className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
                <textarea value={supportMessage} onChange={(e) => setSupportMessage(e.target.value)} placeholder="Describe your request..." rows={3} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!supportSubject.trim()) return;
                    await submitSupportRequestV3({
                      kind: 'SUPPORT_TICKET',
                      orderId: supportOrderId || undefined,
                      customerName: activeAcct.name,
                      subject: supportSubject,
                      message: supportMessage || 'Support inquiry',
                    });
                    setSupportSubject('');
                    setSupportMessage('');
                    setSupportOrderId('');
                    setNotice('Support request saved locally (DEMO).');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
                >
                  Submit Request
                </button>
              </section>
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h2 className="text-sm font-bold">Submitted Requests ({supportReqs.length})</h2>
                {supportReqs.map((r) => (
                  <div key={r.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs">
                    <div className="font-semibold flex justify-between"><span>{r.subject}</span><span className="text-[#0066FF]">{r.status}</span></div>
                    <div className="text-slate-500 mt-0.5">{r.message}</div>
                  </div>
                ))}
              </section>
            </div>
          </div>
        )}

        <footer className="text-xs text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-3">
          {t('r3_demo_fx_note', { currency })} • Guest checkout supported without any hotel stay prerequisite.
        </footer>
      </main>

      {/* Mobile Bottom Navigation (5 Core Tabs: Discover, Nearby, Experiences, Bookings, Account) */}
      <nav aria-label="Super App navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {navItems
          .filter(([id]) => id !== 'HOME')
          .map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2 flex flex-col items-center gap-0.5 text-[10px] font-semibold ${tab === id ? 'text-[#0066FF]' : 'text-slate-500'}`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{label.split(' ')[0]}</span>
            </button>
          ))}
      </nav>
    </div>
  );
}
