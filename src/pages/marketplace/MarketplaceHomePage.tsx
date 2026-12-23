import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Bike,
  Car,
  Coffee,
  Compass,
  LocateFixed,
  MapPin,
  Package,
  Plane,
  Route,
  Search,
  Sparkles,
  Store,
  Ticket,
  Users,
  Utensils,
} from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { SafeImage } from '../../components/common/SafeImage';
import { getCategoryMediaUrl, mapUnitTypeToMediaCategory } from '../../config/mediaRegistry';
import { HERO_ASSETS } from '../../config/brand';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { resolveIndustryRoute } from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { addDaysIso, todayIso } from '../../utils/date';

const SEARCH_TABS = [
  { key: 'stays', label: 'Lưu trú', icon: Building2 },
  { key: 'tours', label: 'Tour', icon: Compass },
  { key: 'vehicles', label: 'Thuê xe', icon: Bike },
  { key: 'transfers', label: 'Đưa đón', icon: Plane },
  { key: 'tickets', label: 'Vé', icon: Ticket },
  { key: 'experiences', label: 'Trải nghiệm', icon: Sparkles },
  { key: 'packages', label: 'Combo', icon: Package },
] as const;

export function MarketplaceHomePage() {
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const { db, pushToast } = useAppStore();
  const mkt = db?.marketplace;

  const [tab, setTab] = useState<string>('stays');
  const [discoveryMode, setDiscoveryMode] = useState<'NEARBY' | 'DESTINATION'>('DESTINATION');
  const [selectedCity, setSelectedCity] = useState<string>('Tất cả');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [startDate, setStartDate] = useState(addDaysIso(todayIso(), 3));
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 5));
  const [guests, setGuests] = useState(2);

  if (!mkt) return null;

  const published = mkt.listings.filter((l) => l.status === 'PUBLISHED');
  const venues = mkt.v13?.venues.filter((v) => v.published) ?? [];
  const filteredVenues = selectedCity === 'Tất cả' ? venues : venues.filter((v) => v.city === selectedCity);
  const popularDests = mkt.destinations.filter((d) => d.popular).slice(0, 8);
  const featuredStays = published.filter((l) => l.category === 'STAY').slice(0, 4);
  const dealListings = published.filter((l) => l.isDeal).slice(0, 4);
  const localTours = published.filter((l) => l.category === 'TOUR').slice(0, 4);
  const mobilityListings = [
    ...published.filter((l) => l.category === 'MOTORBIKE').slice(0, 2),
    ...published.filter((l) => l.category === 'CAR').slice(0, 1),
    ...published.filter((l) => l.category === 'TRANSFER').slice(0, 1),
  ];
  const lifestyleListings = published.filter((l) => ['RESTAURANT', 'COFFEE', 'SPA'].includes(l.category)).slice(0, 4);

  const isSectionEnabled = (key: string) =>
    mkt.homepageSections.find((s) => s.key === key)?.enabled ?? true;

  const handleRequestLocation = () => {
    setDiscoveryMode('NEARBY');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSelectedCity('Đà Lạt');
      setGeoStatus('Trình duyệt không hỗ trợ định vị — đã chọn khu vực mẫu Đà Lạt.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setSelectedCity('Đà Lạt');
        setGeoStatus('Đã nhận vị trí gần bạn (mô phỏng khu vực Đà Lạt).');
        pushToast('info', 'Đã bật chế độ khám phá gần bạn.');
      },
      () => {
        setSelectedCity('Đà Lạt');
        setGeoStatus('Chưa cấp quyền vị trí — bạn có thể chọn thành phố thủ công bên cạnh.');
      },
      { timeout: 4000 },
    );
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    else if (selectedCity !== 'Tất cả') params.set('q', selectedCity);
    if (startDate) params.set('start', startDate);
    if (endDate) params.set('end', endDate);
    params.set('guests', String(guests));
    navigate(`/${locale}/${tab}?${params.toString()}`);
  };

  return (
    <MarketplaceLayout>
      {/* Hero with Full-Bleed Local Photography & One-Tap Lifestyle Search Console */}
      <section className="relative bg-[#10233F] overflow-hidden">
        <img
          src={HERO_ASSETS.marketplaceHero}
          alt="Cảnh quan vịnh biển và núi non Việt Nam"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#10233F]/92 via-[#10233F]/48 to-[#10233F]/30" />

        <div className="relative max-w-7xl mx-auto px-4 py-14 lg:py-22">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00B8A9] mb-3">
                NTrip Pro · v1.3 Multi-Service Ecosystem
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12]">
                Một chạm. Vạn trải nghiệm.
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-200 leading-relaxed">
                Hôm nay bạn muốn trải nghiệm gì? Đặt phòng, cà phê, nhà hàng, spa, workshop, thể thao, thuê xe và hành trình trọn gói trên cùng một nền tảng.
              </p>
            </div>

            {/* Discovery Mode Switcher */}
            <div className="flex flex-wrap items-center gap-2 bg-white/10 backdrop-blur border border-white/15 p-1.5 rounded-xl self-start lg:self-end">
              <button
                type="button"
                onClick={handleRequestLocation}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  discoveryMode === 'NEARBY' ? 'bg-white text-[#10233F]' : 'text-white hover:bg-white/10'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" /> Gần bạn
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscoveryMode('DESTINATION');
                  setGeoStatus(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  discoveryMode === 'DESTINATION' ? 'bg-white text-[#10233F]' : 'text-white hover:bg-white/10'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> Điểm đến
              </button>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                aria-label="Chọn thành phố"
                className="h-8 px-2.5 rounded-lg bg-white/95 text-[#10233F] text-xs font-semibold outline-none"
              >
                <option value="Tất cả">Toàn quốc</option>
                <option value="Đà Lạt">Đà Lạt</option>
                <option value="Nha Trang">Nha Trang</option>
                <option value="Hội An">Hội An</option>
                <option value="Phú Quốc">Phú Quốc</option>
                <option value="Đà Nẵng">Đà Nẵng</option>
              </select>
            </div>
          </div>

          {geoStatus && (
            <div className="mt-3 text-xs text-slate-200/90">{geoStatus}</div>
          )}

          {/* Search Bar Card */}
          <div className="mt-8 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-4 sm:p-5 border border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center gap-1 overflow-x-auto pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
              {SEARCH_TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#0066FF] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
              <Link
                to={`/${locale}/build-your-trip`}
                className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-[#FF681F] hover:bg-orange-50 dark:hover:bg-orange-950/30 whitespace-nowrap shrink-0"
              >
                <Route className="w-4 h-4" /> Tự thiết kế chuyến đi
              </Link>
            </div>

            <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Điểm đến / Dịch vụ</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('mkt_search_destination')}
                    className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-[#0066FF]"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Ngày bắt đầu</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-[#0066FF]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Kết thúc</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-[#0066FF]"
                />
              </div>

              <div className="md:col-span-1">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Số khách</label>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={guests}
                  onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none tabular-nums focus:border-[#0066FF]"
                />
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="submit"
                  className="w-full h-11 rounded-lg bg-[#FF681F] hover:bg-[#e55915] text-white text-sm font-semibold transition-colors"
                >
                  {t('mkt_search_cta')}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 space-y-16 mt-8">
        {/* Release 07 Fictional Demo Notice & Smart Map Entry */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-blue-50/70 dark:bg-slate-900 border border-blue-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <span>
            <strong className="text-[#10233F] dark:text-white">DEMO Environment:</strong> Fictional listings, illustrative media, and simulated local payments. No real charges or external bookings are made.
          </span>
          <Link
            to={`/${locale}/map`}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0066FF] hover:underline whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" /> Open Smart Map Discovery <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {/* Quick Category Strip — navigates to Industry Discovery pages (NEVER hardcoded single venue) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { to: resolveIndustryRoute(locale, 'coffee'), icon: Coffee, title: 'Cà phê', sub: `${venues.filter((v) => v.industryGroupId === 'IG02_COFFEE').length}+ quán riêng` },
            { to: resolveIndustryRoute(locale, 'restaurants'), icon: Utensils, title: 'Nhà hàng', sub: `${venues.filter((v) => v.industryGroupId === 'IG03_RESTAURANT').length}+ phong cách` },
            { to: resolveIndustryRoute(locale, 'spa'), icon: Sparkles, title: 'Spa', sub: `${venues.filter((v) => v.industryGroupId === 'IG05_SPA').length}+ spa trị liệu` },
            { to: resolveIndustryRoute(locale, 'workshops'), icon: Store, title: 'Workshop', sub: `${venues.filter((v) => v.industryGroupId === 'IG12_WORKSHOPS').length}+ xưởng nghề` },
            { to: resolveIndustryRoute(locale, 'stays'), icon: Building2, title: 'Lưu trú', sub: 'Khách sạn & Villa' },
            { to: resolveIndustryRoute(locale, 'sports'), icon: Compass, title: 'Thể thao', sub: `${venues.filter((v) => v.industryGroupId === 'IG07_SPORTS').length}+ cụm sân` },
            { to: resolveIndustryRoute(locale, 'vehicles', { cat: 'MOTORBIKE' }), icon: Bike, title: 'Thuê xe', sub: 'Xe máy & Ô tô' },
            { to: `/${locale}/showcase`, icon: Route, title: 'Showcase', sub: '15 ngành · 24 theme' },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                to={c.to}
                className="flex flex-col gap-1.5 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-[#0066FF] transition-colors bg-white dark:bg-slate-900"
              >
                <Icon className="w-4 h-4 text-[#0066FF] shrink-0" />
                <div className="text-xs font-semibold truncate">{c.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{c.sub}</div>
              </Link>
            );
          })}
        </section>

        {/* Industry Showcase Section */}
        <section>
          <div className="flex items-end justify-between mb-6 gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Khám phá theo ngành dịch vụ</h2>
              <p className="text-sm text-slate-500 mt-1">
                Mỗi ngành có trang khám phá, bộ lọc, thực đơn và quy trình đặt chỗ chuyên biệt riêng
              </p>
            </div>
            <Link to={`/${locale}/showcase`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1 whitespace-nowrap">
              Mở Showcase Center <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { key: 'coffee' as const, title: 'Cà phê & Roastery', desc: 'Phin Việt, Specialty, Coworking, Acoustic', media: 'COFFEE' as const },
              { key: 'restaurants' as const, title: 'Nhà hàng & Ẩm thực', desc: 'Hải sản, BBQ, Fine Dining, Lẩu, Chay', media: 'RESTAURANT' as const },
              { key: 'spa' as const, title: 'Spa & Trị liệu', desc: 'Herbal, Couple Spa, Head Spa, Wellness', media: 'SPA' as const },
              { key: 'workshops' as const, title: 'Workshop & Làng nghề', desc: 'Gốm, Đèn lồng, Nấu ăn, Rang cà phê', media: 'POTTERY' as const },
              { key: 'sports' as const, title: 'Sân thể thao', desc: 'Pickleball, Tennis, Cầu lông, Golf', media: 'PICKLEBALL' as const },
              { key: 'tours' as const, title: 'Tour & Trải nghiệm', desc: 'Tour ngày, Biển đảo, Văn hóa bản địa', media: 'TOUR' as const },
              { key: 'vehicles' as const, title: 'Thuê xe máy & Ô tô', desc: 'Xe tay ga, Tự lái & Đưa đón sân bay', media: 'VEHICLE' as const },
              { key: 'stays' as const, title: 'Lưu trú & Resort', desc: 'Khách sạn, Villa, Homestay đồng bộ PMS', media: 'STAY' as const },
            ].map((tile) => (
              <Link
                key={tile.key}
                to={resolveIndustryRoute(locale, tile.key)}
                className="group relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <SafeImage
                  src={getCategoryMediaUrl(tile.media, `home-tile-${tile.key}`, tile.title)}
                  alt={tile.title}
                  category={tile.media}
                  seedKey={`home-tile-${tile.key}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <div className="font-bold text-sm sm:text-base">{tile.title}</div>
                  <div className="text-[11px] text-slate-200 line-clamp-1">{tile.desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Multi-Service Venues Flagship Showcase (v1.3.0) */}
        {filteredVenues.length > 0 && (
          <section>
            <div className="flex items-end justify-between mb-6 gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Tổ hợp đa dịch vụ (Dynamic Storefronts)</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Một điểm đến — nhiều bộ phận dịch vụ đặt chỗ tức thì với giao diện thương hiệu riêng ({selectedCity})
                </p>
              </div>
              <Link to={`/${locale}/p/roar-farm`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1 whitespace-nowrap">
                Mở ROAR Farm <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredVenues.filter((v) => v.isMultiService !== false).slice(0, 6).map((v) => {
                const unitCount = mkt.v13?.serviceUnits.filter((u) => u.venueId === v.id).length ?? 0;
                const firstUnit = mkt.v13?.serviceUnits.find((u) => u.venueId === v.id);
                return (
                  <Link
                    key={v.id}
                    to={`/${locale}/p/${v.slug}`}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 hover:border-[#0066FF] transition-colors flex flex-col"
                  >
                    <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                      <SafeImage
                        src={v.coverImage}
                        alt={v.name}
                        category={mapUnitTypeToMediaCategory(firstUnit?.unitType ?? 'COFFEE')}
                        seedKey={v.id}
                        className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs">
                        <span className="font-semibold">{v.city}</span>
                        <span className="tabular-nums">{unitCount} bộ phận dịch vụ</span>
                      </div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <h3 className="font-bold text-base group-hover:text-[#0066FF] transition-colors">{v.name}</h3>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">{v.localizedDescription[locale] ?? v.description}</p>
                      <div className="mt-auto pt-3 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                        <span>{v.operatingSchedule.openTime}–{v.operatingSchedule.closeTime}</span>
                        <span className="text-[#0066FF] inline-flex items-center gap-1">Khám phá <ArrowRight className="w-3.5 h-3.5" /></span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Popular Destinations */}
        {isSectionEnabled('destinations') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Điểm đến nổi bật</h2>
                <p className="text-sm text-slate-500 mt-1">30 điểm đến từ Bắc vào Nam sẵn sàng đặt dịch vụ</p>
              </div>
              <Link to={`/${locale}/destinations`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {popularDests.map((d) => (
                <Link
                  key={d.id}
                  to={`/${locale}/stays?dest=${d.id}`}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-900"
                >
                  <img
                    src={d.coverImage}
                    alt={d.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <div className="text-base font-bold">{d.localizedName[locale]}</div>
                    <div className="text-xs text-slate-200 tabular-nums">{d.listingCount} dịch vụ · {d.bestMonths}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured Stays */}
        {isSectionEnabled('stays') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Lưu trú được yêu thích</h2>
                <p className="text-sm text-slate-500 mt-1">Khách sạn, resort, villa và homestay đồng bộ tồn kho trực tiếp</p>
              </div>
              <Link to={`/${locale}/stays`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredStays.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}

        {/* Build Your Trip + Deals Callout */}
        <section className="rounded-2xl bg-[#10233F] text-white p-8 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#00B8A9] uppercase tracking-wider mb-3">
              <Route className="w-4 h-4" /> Build Your Trip · Tự kiểm tra trùng giờ
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Lên lịch Đà Lạt 3N2Đ — tự tách lưu trú xuyên đêm và lịch hẹn theo giờ
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Phát hiện chồng lấn thời gian, cảnh báo khoảng cách di chuyển, ước tính tổng ngân sách và đẩy các dịch vụ phù hợp vào giỏ hàng một lần.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to={`/${locale}/build-your-trip`}
              className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#FF681F] hover:bg-[#e55915] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Mở trình lên lịch <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to={`/${locale}/request-quote`}
              className="inline-flex items-center gap-2 h-12 px-5 rounded-xl border border-white/25 hover:bg-white/10 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Users className="w-4 h-4" /> {t('mkt_nav_rfq')}
            </Link>
          </div>
        </section>

        {/* Deals & Packages */}
        {isSectionEnabled('deals') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Ưu đãi & Combo tiết kiệm</h2>
                <p className="text-sm text-slate-500 mt-1">Giảm giá trực tiếp khi đặt gói lưu trú + tour + đưa đón</p>
              </div>
              <Link to={`/${locale}/deals`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {dealListings.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}

        {/* Tours */}
        {isSectionEnabled('tours') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Tour & Trải nghiệm địa phương</h2>
                <p className="text-sm text-slate-500 mt-1">Kiểm tra chỗ trống theo ngày khởi hành thực tế</p>
              </div>
              <Link to={`/${locale}/tours`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {localTours.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}

        {/* Mobility */}
        {isSectionEnabled('mobility') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Thuê xe máy, ô tô & Đưa đón sân bay</h2>
                <p className="text-sm text-slate-500 mt-1">Kiểm tra trùng lịch từng xe vật lý và tách tiền cọc khỏi hoa hồng</p>
              </div>
              <Link to={`/${locale}/vehicles`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {mobilityListings.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}

        {/* Lifestyle */}
        {isSectionEnabled('lifestyle') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Ẩm thực, Cà phê & Spa</h2>
                <p className="text-sm text-slate-500 mt-1">Bao gồm ROAR Coffee và đối tác bản địa tuyển chọn</p>
              </div>
              <Link to={`/${locale}/restaurants`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {lifestyleListings.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}

        {/* Guides */}
        {isSectionEnabled('guides') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <h2 className="text-2xl font-bold tracking-tight">Cẩm nang du lịch</h2>
              <Link to={`/${locale}/guides`} className="text-sm font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                {t('mkt_view_all')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {mkt.guides.map((g) => (
                <article key={g.id} className="group border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                  <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                    <img src={g.coverImage} alt={g.title} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500" />
                  </div>
                  <div className="p-5">
                    <div className="text-xs text-slate-500">{g.category} · {g.readMinutes} phút đọc</div>
                    <h3 className="mt-2 font-semibold text-base group-hover:text-[#0066FF] transition-colors">{g.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-500 line-clamp-2">{g.excerpt}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Recently Viewed (from persisted IndexedDB history, never fabricated) */}
        {(db?.multiService?.release04?.recentlyViewed?.length ?? 0) > 0 && (
          <section>
            <div className="flex items-end justify-between mb-4">
              <h2 className="text-xl font-bold tracking-tight">Recently viewed venues</h2>
              <Link to={`/${locale}/super-app`} className="text-xs font-semibold text-[#0066FF] hover:underline inline-flex items-center gap-1">
                Open Super App <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {db!.multiService!.release04!.recentlyViewed.slice(0, 4).map((rv) => (
                <Link
                  key={rv.venueId}
                  to={`/${locale}/storefront-360/${rv.venueId}`}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0066FF] transition-colors"
                >
                  <div className="text-sm font-semibold truncate">{rv.venueName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{rv.city}</div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Become a Partner + SaaS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <h3 className="text-xl font-bold">Mở bán đa dịch vụ trên NTrip Pro</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Dành cho khách sạn, tổ hợp café–farm, nhà hàng, spa, workshop, sân thể thao và nhà xe. Tặng storefront riêng 10 giao diện, 0% hoa hồng đơn trực tiếp.
            </p>
            <Link to={`/${locale}/partner/register`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066FF] hover:underline">
              {t('mkt_become_partner')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <h3 className="text-xl font-bold">Bạn đang vận hành khách sạn hoặc chuỗi dịch vụ?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Khám phá PMS, KDS bếp/bar, lịch tài nguyên dùng chung, kế toán theo bộ phận, quản lý chủ sở hữu và AI Navi Pro tích hợp sẵn.
            </p>
            <Link to={`/${locale}/business`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066FF] hover:underline">
              {t('mkt_partner_software')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </div>
    </MarketplaceLayout>
  );
}
