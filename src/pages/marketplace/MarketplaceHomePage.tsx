import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Bike,
  Car,
  Coffee,
  Compass,
  Package,
  Plane,
  Search,
  Sparkles,
  Ticket,
  Users,
  Utensils,
} from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { HERO_ASSETS } from '../../config/brand';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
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
  const { db } = useAppStore();
  const mkt = db?.marketplace;

  const [tab, setTab] = useState<string>('stays');
  const [query, setQuery] = useState('');
  const [startDate, setStartDate] = useState(addDaysIso(todayIso(), 3));
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 5));
  const [guests, setGuests] = useState(2);

  if (!mkt) return null;

  const published = mkt.listings.filter((l) => l.status === 'PUBLISHED');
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

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (startDate) params.set('start', startDate);
    if (endDate) params.set('end', endDate);
    params.set('guests', String(guests));
    navigate(`/${locale}/${tab}?${params.toString()}`);
  };

  return (
    <MarketplaceLayout>
      {/* Hero with Full-Bleed Local Photography & Search Console */}
      <section className="relative bg-[#10233F] overflow-hidden">
        <img
          src={HERO_ASSETS.marketplaceHero}
          alt="Cảnh quan vịnh biển và núi non Việt Nam"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#10233F]/90 via-[#10233F]/45 to-[#10233F]/30" />

        <div className="relative max-w-7xl mx-auto px-4 py-16 lg:py-24">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.15]">
              {t('mkt_hero_title')}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-200 leading-relaxed">
              {t('mkt_hero_subtitle')}
            </p>
          </div>

          {/* Search Bar Card */}
          <div className="mt-10 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-4 sm:p-5 border border-slate-200/70 dark:border-slate-800">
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

      <div className="max-w-7xl mx-auto px-4 space-y-16 mt-12">
        {/* Quick Category Strip */}
        <section className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {[
            { to: `/${locale}/stays`, icon: Building2, title: 'Lưu trú', sub: '100 chỗ ở' },
            { to: `/${locale}/tours`, icon: Compass, title: 'Tour', sub: '60 hành trình' },
            { to: `/${locale}/vehicles?cat=MOTORBIKE`, icon: Bike, title: 'Xe máy', sub: '100 xe' },
            { to: `/${locale}/vehicles?cat=CAR`, icon: Car, title: 'Ô tô', sub: '50 xe' },
            { to: `/${locale}/restaurants`, icon: Utensils, title: 'Ẩm thực', sub: 'Nhà hàng' },
            { to: `/${locale}/coffee`, icon: Coffee, title: 'Cà phê', sub: 'ROAR & Local' },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                to={c.to}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-[#0066FF] transition-colors bg-white dark:bg-slate-900"
              >
                <Icon className="w-5 h-5 text-[#0066FF] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{c.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{c.sub}</div>
                </div>
              </Link>
            );
          })}
        </section>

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

        {/* Mobility (Motorbike, Car, Transfer) */}
        {isSectionEnabled('mobility') && (
          <section>
            <div className="flex items-end justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Thuê xe máy, ô tô & Đưa đón sân bay</h2>
                <p className="text-sm text-slate-500 mt-1">Điều phối thông minh, tiền cọc hoàn lại tách biệt khỏi hoa hồng</p>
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

        {/* Group RFQ Callout */}
        <section className="rounded-2xl bg-[#10233F] text-white p-8 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#00B8A9] uppercase tracking-wider mb-3">
              <Users className="w-4 h-4" /> Đoàn khách & Doanh nghiệp
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Cần lịch trình riêng hoặc đặt dịch vụ cho đoàn 20–200 người?
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Gửi yêu cầu một lần để nhận báo giá cạnh tranh từ nhiều đơn vị lữ hành, khách sạn và nhà xe đã xác minh — so sánh trực quan và chuyển thẳng thành đơn hàng.
            </p>
          </div>
          <Link
            to={`/${locale}/request-quote`}
            className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#FF681F] hover:bg-[#e55915] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {t('mkt_nav_rfq')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>

        {/* Lifestyle: Restaurants, Coffee, Spa */}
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

        {/* Become a Partner + NTrip Pro Software CTA */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <h3 className="text-xl font-bold">Mở bán dịch vụ trên NTrip Pro</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Dành cho khách sạn, homestay, tour operator, nhà xe, quán cà phê và spa. Tặng website đặt trực tiếp 0% hoa hồng sàn.
            </p>
            <Link to={`/${locale}/partner/register`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066FF] hover:underline">
              {t('mkt_become_partner')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <h3 className="text-xl font-bold">Bạn đang vận hành khách sạn hoặc chuỗi lưu trú?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Khám phá phần mềm PMS, lịch phòng, buồng phòng, kế toán, quản lý chủ sở hữu và AI Navi Pro tích hợp sẵn.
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
