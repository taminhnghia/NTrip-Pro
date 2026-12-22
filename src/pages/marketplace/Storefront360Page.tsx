import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Globe,
  Layers,
  MapPin,
  Package,
  ShoppingCart,
  Sparkles,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/app';
import { BUSINESS_TEMPLATES_32 } from '../../data/seeds/businessTemplates32';
import { useI18n } from '../../hooks/useI18n';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ₫`;
}

export default function Storefront360Page() {
  const { locale } = useI18n();
  const { venueId } = useParams<{ venueId?: string }>();
  const { ms, loading, hydrate, addToUniversalCart, addWalkInGuest } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState<string>(venueId ?? '');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [toast, setToast] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (venueId) setSelectedVenueId(venueId);
  }, [venueId]);

  const publishedVenues = useMemo(
    () => (ms ? ms.venues.filter((v) => v.published !== false && v.active) : []),
    [ms]
  );

  const activeVenue = useMemo(
    () => publishedVenues.find((v) => v.id === selectedVenueId) ?? publishedVenues[0],
    [publishedVenues, selectedVenueId]
  );

  const venueUnits = useMemo(
    () => (ms && activeVenue ? ms.businessUnits.filter((u) => u.venueId === activeVenue.id) : []),
    [ms, activeVenue]
  );

  const venueServices = useMemo(
    () =>
      ms && activeVenue
        ? ms.services.filter(
            (s) => s.venueId === activeVenue.id && (unitFilter === 'ALL' || s.businessUnitId === unitFilter)
          )
        : [],
    [ms, activeVenue, unitFilter]
  );

  const venuePackages = useMemo(
    () => (ms && activeVenue ? ms.packages.filter((p) => p.venueId === activeVenue.id) : []),
    [ms, activeVenue]
  );

  const venueStaff = useMemo(
    () => (ms && activeVenue ? ms.resources.filter((r) => r.venueId === activeVenue.id && r.kind === 'STAFF') : []),
    [ms, activeVenue]
  );

  const cartCount = ms?.cartItems?.length ?? 0;

  if (loading && !ms) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading Storefront 360...</div>;
  }

  if (!ms || !activeVenue) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">No published venues available.</div>;
  }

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
              to={`/${locale}/experience-planner`}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Plan Experience</span>
            </Link>
            <Link
              to={`/${locale}/universal-cart`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Cart ({cartCount})</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {toast && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast('')} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Venue Switcher */}
        <section className="flex overflow-x-auto gap-2 pb-1">
          {publishedVenues.map((v) => (
            <button
              key={v.id}
              type="button"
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
                {v.city} • {v.businessUnitIds.length} units • {v.openTime}–{v.closeTime}
              </div>
            </button>
          ))}
        </section>

        {/* Hero Profile Card */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0066FF] font-semibold">
              <Layers className="w-4 h-4" />
              <span>{activeVenue.activeTemplates.length} Active Business Capabilities</span>
              <span className="text-slate-400">•</span>
              <Globe className="w-3.5 h-3.5" />
              <span>{activeVenue.timeZone ?? 'Asia/Ho_Chi_Minh'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{activeVenue.name}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {activeVenue.description ??
                'Multi-department venue supporting unified bookings, shared resource scheduling, packages, and transparent policies.'}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {activeVenue.address}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num">
                <Clock className="w-3.5 h-3.5" /> {activeVenue.openTime}–{activeVenue.closeTime} ({activeVenue.timeZone ?? 'Asia/Ho_Chi_Minh'})
              </span>
              <span>VAT ref: {activeVenue.taxPercent ?? 8}%</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <Link
              to={`/${locale}/experience-planner`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-[#0052CC]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Book Multi-Service</span>
            </Link>
            <Link
              to={`/${locale}/universal-cart`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>View Cart ({cartCount})</span>
            </Link>
          </div>
        </section>

        {/* Units & Services Catalog */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-bold">Departments & Services</h2>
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
                All ({venueUnits.length})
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
            {venueServices.map((srv) => (
              <article
                key={srv.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0066FF]">{srv.category}</span>
                    <span className="text-xs font-mono-num text-slate-500">{srv.standardDurationMinutes} min</span>
                  </div>
                  <h3 className="font-bold text-sm">{srv.name}</h3>
                  <p className="text-xs text-slate-500">{srv.description}</p>
                  <div className="text-[11px] text-slate-400">
                    Policy: {srv.cancellationPolicy} • {srv.bookingPolicy}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-bold font-mono-num text-base">{formatVnd(srv.basePriceVnd)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await addToUniversalCart({
                        venueId: activeVenue.id,
                        venueName: activeVenue.name,
                        businessUnitId: srv.businessUnitId,
                        kind: 'SCHEDULED_SERVICE',
                        refId: srv.id,
                        title: srv.name,
                        quantity: 1,
                        unitPriceVnd: srv.basePriceVnd,
                      });
                      setToast(`Added "${srv.name}" to your Universal Cart.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
                  >
                    + Add to Cart
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Packages & Specialists */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 space-y-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Package className="w-5 h-5 text-[#0066FF]" />
              Service Packages & Bundles
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {venuePackages.map((pkg) => (
                <div key={pkg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="text-[11px] font-semibold text-[#00B8A9]">{pkg.kind}</div>
                  <div className="font-bold text-sm">{pkg.name}</div>
                  <div className="text-xs text-slate-500 font-mono-num">{pkg.totalSessions} sessions • {pkg.validityDays}d validity</div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="font-bold font-mono-num text-sm">{formatVnd(pkg.priceVnd)}</span>
                      <span className="ml-2 text-xs line-through text-slate-400 font-mono-num">{formatVnd(pkg.retailValueVnd)}</span>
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
                        setToast(`Added package "${pkg.name}" to cart.`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#10233F] text-white text-xs font-semibold"
                    >
                      Add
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
                Team & Specialists ({venueStaff.length})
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
              <h2 className="text-sm font-bold">Join Walk-In Waitlist (Live Queue)</h2>
              <input
                type="text"
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Your full name..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
              />
              <input
                type="text"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="Phone number..."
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
                  if (entry) setToast(`Joined waitlist! Est. wait: ${entry.estimatedWaitMinutes} min.`);
                }}
                className="w-full py-2 rounded-lg bg-[#00B8A9] text-white text-xs font-semibold hover:opacity-95"
              >
                Join Queue (DEMO)
              </button>
            </div>
          </section>
        </div>

        <footer className="border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
          <span>{BUSINESS_TEMPLATES_32.length} configurable business templates supported on NTrip Pro.</span>
          <span>Public URL: /{locale}/storefront-360/{activeVenue.id} • DEMO mode (no real payments)</span>
        </footer>
      </main>
    </div>
  );
}
