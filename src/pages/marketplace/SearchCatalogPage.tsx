import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Grid3X3, Map as MapIcon, Search, SlidersHorizontal, X } from 'lucide-react';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { SmartDiscoveryMap } from '../../components/marketplace/SmartDiscoveryMap';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { useAppStore } from '../../stores/useAppStore';
import { resolveListingRoute } from '../../services/marketplaceRouteService';
import { calculateHaversineKm, isPointWithinBounds, type GeoBounds, type GeoPoint } from '../../services/geoProviderAdapters';
import type { MarketplaceCategory } from '../../types/marketplace';
import { matchesSearch } from '../../utils/search';
import { applySeoMetadataToDocument, buildSeoMetadata } from '../../utils/seo';

interface SearchCatalogPageProps {
  mode:
    | 'STAYS'
    | 'DESTINATIONS'
    | 'TOURS'
    | 'VEHICLES'
    | 'TRANSFERS'
    | 'TICKETS'
    | 'EXPERIENCES'
    | 'RESTAURANTS'
    | 'COFFEE'
    | 'SPA'
    | 'PACKAGES'
    | 'DEALS'
    | 'GUIDES'
    | 'VIDEOS'
    | 'MAP';
}

const MODE_META: Record<SearchCatalogPageProps['mode'], { title: string; subtitle: string; categories?: MarketplaceCategory[]; dealOnly?: boolean }> = {
  STAYS: { title: 'Lưu trú & Nghỉ dưỡng', subtitle: 'Khách sạn, resort, villa và homestay đã xác minh', categories: ['STAY'] },
  DESTINATIONS: { title: 'Điểm đến Việt Nam', subtitle: 'Khám phá 30 điểm đến du lịch nổi bật trên toàn quốc' },
  TOURS: { title: 'Tour & Hành trình', subtitle: 'Tour trong ngày, food tour và khám phá đảo', categories: ['TOUR'] },
  VEHICLES: { title: 'Thuê xe máy & Ô tô', subtitle: 'Tự lái hoặc giao tận nơi · Tiền cọc minh bạch', categories: ['MOTORBIKE', 'CAR'] },
  TRANSFERS: { title: 'Đưa đón sân bay', subtitle: 'Tài xế đón bảng tên, phản hồi nhanh 5 phút', categories: ['TRANSFER'] },
  TICKETS: { title: 'Vé tham quan & Show', subtitle: 'Nhận mã QR điện tử demo tức thì', categories: ['TICKET'] },
  EXPERIENCES: { title: 'Trải nghiệm bản địa', subtitle: 'Workshop, lớp nấu ăn, làm gốm & văn hóa', categories: ['EXPERIENCE'] },
  RESTAURANTS: { title: 'Nhà hàng & Ẩm thực', subtitle: 'Đặt bàn trước & ưu đãi set menu', categories: ['RESTAURANT'] },
  COFFEE: { title: 'Quán cà phê & Roastery', subtitle: 'ROAR Coffee và không gian cà phê bản địa', categories: ['COFFEE'] },
  SPA: { title: 'Spa & Wellness', subtitle: 'Liệu trình thảo mộc, massage & thư giãn', categories: ['SPA'] },
  PACKAGES: { title: 'Combo & Gói du lịch', subtitle: 'Kết hợp lưu trú + tour + đưa đón tiết kiệm 15%', categories: ['PACKAGE'] },
  DEALS: { title: 'Ưu đãi nổi bật', subtitle: 'Khuyến mãi chọn lọc từ đối tác trên NTrip Pro', dealOnly: true },
  GUIDES: { title: 'Cẩm nang du lịch', subtitle: 'Lịch trình, ẩm thực và mẹo di chuyển thực tế' },
  VIDEOS: { title: 'Video khám phá ngắn', subtitle: 'Góc nhìn thực tế từ các điểm đến tại Việt Nam' },
  MAP: { title: 'Bản đồ dịch vụ (Danh sách tọa độ)', subtitle: 'Xem nhanh vị trí điểm đến và các dịch vụ theo khu vực' },
};

export function SearchCatalogPage({ mode }: SearchCatalogPageProps) {
  const { locale, t, money } = useI18n();
  const { db } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const mkt = db?.marketplace;

  const q = searchParams.get('q') ?? '';
  const destId = searchParams.get('dest') ?? 'ALL';
  const catParam = searchParams.get('cat') ?? 'ALL';
  const maxPrice = Number(searchParams.get('maxPrice') ?? '0');
  const sort = searchParams.get('sort') ?? 'FEATURED';
  const [viewMode, setViewMode] = useState<'GRID' | 'MAP'>(mode === 'MAP' ? 'MAP' : 'GRID');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [areaBounds, setAreaBounds] = useState<GeoBounds | null>(null);
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);

  const meta = MODE_META[mode];

  useEffect(() => {
    const seo = buildSeoMetadata({
      locale,
      pathWithoutLocale: `/${mode.toLowerCase()}`,
      title: `${meta.title} — NTrip Pro`,
      description: meta.subtitle,
    });
    applySeoMetadataToDocument(seo);
  }, [locale, mode, meta.title, meta.subtitle]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL' || value === '0') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const filteredListings = useMemo(() => {
    if (!mkt) return [];
    let list = mkt.listings.filter((l) => l.status === 'PUBLISHED');
    if (meta.categories) list = list.filter((l) => meta.categories!.includes(l.category));
    if (meta.dealOnly) list = list.filter((l) => l.isDeal);
    if (catParam !== 'ALL') list = list.filter((l) => l.category === catParam);
    if (destId !== 'ALL') list = list.filter((l) => l.destinationId === destId);
    if (maxPrice > 0) list = list.filter((l) => l.priceVnd <= maxPrice);
    if (q.trim()) list = list.filter((l) => matchesSearch(`${l.title} ${l.city} ${l.subtitle}`, q));
    if (areaBounds && viewMode === 'MAP') {
      list = list.filter((l) => isPointWithinBounds({ lat: l.latitude, lng: l.longitude }, areaBounds));
    }

    if (sort === 'PRICE_ASC') list = [...list].sort((a, b) => a.priceVnd - b.priceVnd);
    else if (sort === 'PRICE_DESC') list = [...list].sort((a, b) => b.priceVnd - a.priceVnd);
    else if (sort === 'RATING') list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else list = [...list].sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));

    return list;
  }, [mkt, meta.categories, meta.dealOnly, catParam, destId, maxPrice, q, sort, areaBounds, viewMode]);

  if (!mkt) return null;

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{meta.title}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{meta.subtitle}</p>
          </div>
          {!['DESTINATIONS', 'GUIDES', 'VIDEOS'].includes(mode) && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('GRID')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${viewMode === 'GRID' ? 'border-[#0066FF] text-[#0066FF] bg-blue-50/60' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <Grid3X3 className="w-3.5 h-3.5" /> Lưới
              </button>
              <button
                type="button"
                onClick={() => setViewMode('MAP')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${viewMode === 'MAP' ? 'border-[#0066FF] text-[#0066FF] bg-blue-50/60' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <MapIcon className="w-3.5 h-3.5" /> Tọa độ
              </button>
            </div>
          )}
        </div>

        {/* Destinations View */}
        {mode === 'DESTINATIONS' && (
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {mkt.destinations.map((d) => (
              <a
                key={d.id}
                href={`/${locale}/stays?dest=${d.id}`}
                className="group flex flex-col border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 hover:border-[#0066FF] transition-colors"
              >
                <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                  <img src={d.coverImage} alt={d.name} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500" />
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-base">{d.localizedName[locale]}</h3>
                    <span className="text-xs text-slate-500 tabular-nums">{d.listingCount} dịch vụ</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{d.tagline}</p>
                </div>
              </a>
            ))}
          </div>
        )}

        {/* Guides View */}
        {mode === 'GUIDES' && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            {mkt.guides.map((g) => (
              <article key={g.id} className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                <div className="aspect-[16/10] bg-slate-100">
                  <img src={g.coverImage} alt={g.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">{g.category} · {g.readMinutes} phút đọc · {g.publishedAt}</div>
                  <h3 className="mt-2 font-semibold text-base">{g.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-500">{g.excerpt}</p>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Videos View */}
        {mode === 'VIDEOS' && (
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {mkt.videos.map((v) => {
              const target = mkt.listings.find((l) => l.id === v.linkedListingId);
              const href = target ? resolveListingRoute(locale, target, db) : `/${locale}/listing/${v.linkedListingId}`;
              return (
              <a key={v.id} href={href} className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-slate-900">
                <img src={v.coverImage} alt={v.title} referrerPolicy="no-referrer" className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <div className="text-xs text-slate-300">{v.creatorHandle} · {v.durationLabel} · {v.viewsLabel} lượt xem</div>
                  <div className="mt-1 font-semibold text-sm">{v.title}</div>
                </div>
              </a>
              );
            })}
          </div>
        )}

        {/* Listing Filter + Results */}
        {!['DESTINATIONS', 'GUIDES', 'VIDEOS'].includes(mode) && (
          <>
            <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => updateParam('q', e.target.value)}
                  placeholder="Tìm tên dịch vụ, điểm đến..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm outline-none focus:border-[#0066FF]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={destId}
                  onChange={(e) => updateParam('dest', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm outline-none"
                >
                  <option value="ALL">Tất cả điểm đến</option>
                  {mkt.destinations.map((d) => (
                    <option key={d.id} value={d.id}>{d.localizedName[locale]}</option>
                  ))}
                </select>
              </div>

              {mode === 'VEHICLES' && (
                <div className="md:col-span-2">
                  <select
                    value={catParam}
                    onChange={(e) => updateParam('cat', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm outline-none"
                  >
                    <option value="ALL">Tất cả loại xe</option>
                    <option value="MOTORBIKE">Xe máy</option>
                    <option value="CAR">Ô tô</option>
                  </select>
                </div>
              )}

              <div className={mode === 'VEHICLES' ? 'md:col-span-3' : 'md:col-span-3'}>
                <select
                  value={sort}
                  onChange={(e) => updateParam('sort', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm outline-none"
                >
                  <option value="FEATURED">Nổi bật nhất</option>
                  <option value="PRICE_ASC">Giá thấp đến cao</option>
                  <option value="PRICE_DESC">Giá cao đến thấp</option>
                  <option value="RATING">Đánh giá cao nhất</option>
                </select>
              </div>

              {mode !== 'VEHICLES' && (
                <div className="md:col-span-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSearchParams({}, { replace: true })}
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium hover:bg-slate-100"
                  >
                    <X className="w-3.5 h-3.5" /> {t('mkt_clear_filters')}
                  </button>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {t('mkt_results_count', { count: filteredListings.length })}
              </span>
              {(q || destId !== 'ALL' || maxPrice > 0) && (
                <button type="button" onClick={() => setSearchParams({}, { replace: true })} className="text-[#0066FF] hover:underline">
                  {t('mkt_clear_filters')}
                </button>
              )}
            </div>

            {viewMode === 'MAP' ? (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-3 max-h-[560px] overflow-y-auto pr-1">
                  {areaBounds && (
                    <button
                      type="button"
                      onClick={() => setAreaBounds(null)}
                      className="w-full py-1.5 px-3 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 text-[11px] font-semibold text-[#0066FF] hover:underline"
                    >
                      Clear map area filter
                    </button>
                  )}
                  {filteredListings.slice(0, 30).map((l) => {
                    const isSelected = l.id === selectedListingId;
                    const distKm = userLocation
                      ? calculateHaversineKm(userLocation, { lat: l.latitude, lng: l.longitude })
                      : null;
                    return (
                      <div
                        key={l.id}
                        onClick={() => setSelectedListingId(l.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedListingId(l.id);
                          }
                        }}
                        className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition-colors bg-white dark:bg-slate-900 ${
                          isSelected ? 'border-[#0066FF] ring-2 ring-blue-100 dark:ring-blue-900' : 'border-slate-200 dark:border-slate-800 hover:border-[#0066FF]'
                        }`}
                      >
                        <img src={l.imageUrl} alt={l.title} loading="lazy" referrerPolicy="no-referrer" className="w-20 h-20 rounded-lg object-cover shrink-0 bg-slate-100" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold truncate">{l.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {l.city}
                            {distKm !== null ? ` · ~${distKm} km straight-line est.` : ` · ${l.latitude.toFixed(3)}, ${l.longitude.toFixed(3)}`}
                          </div>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-sm font-bold text-[#0066FF] tabular-nums">{money(l.priceVnd)}</span>
                            <a
                              href={resolveListingRoute(locale, l, db)}
                              onClick={(e) => e.stopPropagation()}
                              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0066FF] underline"
                            >
                              Details
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="lg:col-span-7">
                  <SmartDiscoveryMap
                    listings={filteredListings}
                    selectedListingId={selectedListingId}
                    onSelectListing={setSelectedListingId}
                    onSearchVisibleArea={(bounds) => setAreaBounds(bounds)}
                    getListingHref={(l) => resolveListingRoute(locale, l, db)}
                    formatPrice={money}
                    userLocation={userLocation}
                    onUserLocationChange={setUserLocation}
                  />
                </div>
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="mt-12 text-center py-16 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <p className="text-sm text-slate-500">{t('no_data')}</p>
                <button
                  type="button"
                  onClick={() => setSearchParams({}, { replace: true })}
                  className="mt-3 text-sm font-semibold text-[#0066FF] hover:underline"
                >
                  {t('mkt_clear_filters')}
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredListings.map((l) => <ListingCard key={l.id} listing={l} />)}
              </div>
            )}
          </>
        )}
      </div>
    </MarketplaceLayout>
  );
}
