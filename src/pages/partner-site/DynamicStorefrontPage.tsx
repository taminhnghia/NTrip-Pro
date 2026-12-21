import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  MapPin,
  Phone,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { SafeImage } from '../../components/common/SafeImage';
import { CoffeeStorefront } from '../../components/storefront/CoffeeStorefront';
import { ProductCustomizerSheet } from '../../components/storefront/ProductCustomizerSheet';
import { RestaurantStorefront } from '../../components/storefront/RestaurantStorefront';
import { SpaStorefront } from '../../components/storefront/SpaStorefront';
import { SportsStorefront } from '../../components/storefront/SportsStorefront';
import { WorkshopStorefront } from '../../components/storefront/WorkshopStorefront';
import { BakeryStorefront } from '../../components/storefront/additional/BakeryStorefront';
import { EntertainmentStorefront } from '../../components/storefront/additional/EntertainmentStorefront';
import { EventSpaceStorefront } from '../../components/storefront/additional/EventSpaceStorefront';
import { FarmStorefront } from '../../components/storefront/additional/FarmStorefront';
import { FitnessStorefront } from '../../components/storefront/additional/FitnessStorefront';
import { HairSalonStorefront } from '../../components/storefront/additional/HairSalonStorefront';
import { KaraokeStorefront } from '../../components/storefront/additional/KaraokeStorefront';
import { NailStorefront } from '../../components/storefront/additional/NailStorefront';
import { PhotographyStorefront } from '../../components/storefront/additional/PhotographyStorefront';
import { RetailStorefront } from '../../components/storefront/additional/RetailStorefront';
import { mapProductTypeToMediaCategory, mapUnitTypeToMediaCategory } from '../../config/mediaRegistry';
import { resolveStorefrontTheme } from '../../config/storefrontThemes';
import { getIndustryGroupById, getSubtypeByCode } from '../../data/industryTaxonomy';
import { useI18n } from '../../hooks/useI18n';
import {
  resolveBackNavigation,
  resolveProductRoute,
  resolveServiceUnitRoute,
} from '../../services/marketplaceRouteService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnitType } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { PartnerWebsitePage } from './PartnerWebsitePage';

type ForcedIndustry = 'COFFEE' | 'RESTAURANT' | 'SPA' | 'WORKSHOP' | 'SPORTS';

export function DynamicStorefrontPage({
  defaultUnitSlug,
  forcedIndustry,
}: {
  defaultUnitSlug?: string;
  forcedIndustry?: ForcedIndustry;
}) {
  const {
    partnerSlug,
    venueSlug,
    serviceUnitSlug: paramUnitSlug,
    '*': splat,
  } = useParams<{
    partnerSlug?: string;
    venueSlug?: string;
    serviceUnitSlug?: string;
    '*'?: string;
  }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale } = useI18n();
  const { db, currency } = useAppStore();
  const { recordRecentlyVisitedVenue } = useMarketplaceStore();

  const [customizingProduct, setCustomizingProduct] = useState<ProductMaster | null>(null);

  const mkt = db?.marketplace;
  const v13 = mkt?.v13;
  const resolvedVenueSlug = venueSlug || partnerSlug || '';
  const venue = v13?.venues.find((v) => v.slug === resolvedVenueSlug);

  useEffect(() => {
    if (venue?.id) {
      recordRecentlyVisitedVenue(venue.id);
    }
  }, [venue?.id, recordRecentlyVisitedVenue]);

  const rawSub = (defaultUnitSlug || splat || '').split('/').filter(Boolean);
  const subUnitCandidate = paramUnitSlug || (rawSub[0] === 's' ? rawSub[1] : rawSub[0]);
  const isReservedView = subUnitCandidate === 'menu' || subUnitCandidate === 'book';
  const requestedUnitSlug = subUnitCandidate && !isReservedView ? subUnitCandidate : undefined;
  const tableFromQr = searchParams.get('table') ?? undefined;

  const venueUnits = useMemo(
    () => (venue && v13 ? v13.serviceUnits.filter((u) => u.venueId === venue.id && u.active) : []),
    [venue, v13],
  );

  // If slug is not a V1.3/V1.3.1 Venue, fall back cleanly to legacy PartnerWebsitePage only when not on forced industry route
  if (!mkt || !v13 || !venue) {
    if (!forcedIndustry) {
      return <PartnerWebsitePage />;
    }
    const back = resolveBackNavigation({
      locale,
      unitType: forcedIndustry as ServiceUnitType,
    });
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Không tìm thấy địa điểm</h1>
          <p className="text-sm text-slate-600">
            Địa điểm <span className="font-mono font-semibold">{resolvedVenueSlug}</span> không tồn tại hoặc đã ngừng hoạt động.
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <Link
              to={back.to}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Quay lại {back.label[locale]}
            </Link>
            <Link
              to={`/${locale}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold"
            >
              Trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const theme = resolveStorefrontTheme(venue.themeId);
  const industryGroup = venue.industryGroupId
    ? getIndustryGroupById(venue.industryGroupId as Parameters<typeof getIndustryGroupById>[0])
    : undefined;
  const subtype = venue.subtypeCode ? getSubtypeByCode(venue.subtypeCode) : undefined;

  const explicitlyRequestedUnit = requestedUnitSlug
    ? venueUnits.find((u) => u.slug === requestedUnitSlug)
    : undefined;
  const hasInvalidUnitSlug = Boolean(requestedUnitSlug && !explicitlyRequestedUnit);

  const activeUnit =
    explicitlyRequestedUnit ??
    (forcedIndustry ? venueUnits.find((u) => u.unitType === forcedIndustry) : undefined) ??
    (!requestedUnitSlug && venueUnits.length === 1 ? venueUnits[0] : undefined);

  const primaryUnitType: ServiceUnitType =
    activeUnit?.unitType ??
    (forcedIndustry as ServiceUnitType | undefined) ??
    venueUnits[0]?.unitType ??
    'STAY';
  const backNav = resolveBackNavigation({ locale, unitType: primaryUnitType });

  const cartCount = mkt.cart.items.length;

  const unitProducts = activeUnit
    ? v13.products.filter((p) => p.venueId === venue.id && p.serviceUnitId === activeUnit.id && p.active)
    : v13.products.filter((p) => p.venueId === venue.id && p.active);

  const venueTables = v13.restaurantTables.filter((tb) => tb.venueId === venue.id);
  const venueWorkshops = v13.workshopSessions.filter(
    (w) => w.venueId === venue.id && (!activeUnit || w.serviceUnitId === activeUnit.id),
  );
  const venueCourts = v13.sharedResources.filter(
    (r) =>
      r.venueId === venue.id &&
      r.type === 'COURT' &&
      (!activeUnit || r.serviceUnitIds.length === 0 || r.serviceUnitIds.includes(activeUnit.id)),
  );

  const activeTitle = activeUnit ? activeUnit.name : venue.name;
  const activeDescription = activeUnit
    ? activeUnit.description
    : venue.localizedDescription[locale] ?? venue.description;
  const heroMediaCategory = activeUnit
    ? mapUnitTypeToMediaCategory(activeUnit.unitType)
    : mapUnitTypeToMediaCategory(primaryUnitType);
  const heroImage = activeUnit?.imageUrl || venue.coverImage;

  const renderSpecializedBody = () => {
    if (hasInvalidUnitSlug) {
      return (
        <div className={`max-w-xl mx-auto p-8 border text-center space-y-4 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className={`text-xl font-bold ${theme.fontHeadingClass}`}>Bộ phận dịch vụ không tồn tại</h2>
          <p className={`text-sm ${theme.mutedClass}`}>
            Không tìm thấy dịch vụ <span className="font-mono font-semibold">{requestedUnitSlug}</span> tại {venue.name}.
            Vui lòng chọn một bộ phận đang hoạt động bên dưới.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {venueUnits.map((u) => (
              <Link
                key={u.id}
                to={resolveServiceUnitRoute(locale, venue.slug, u.slug)}
                className={`px-3.5 py-2 text-xs font-semibold text-white ${theme.buttonRadiusClass}`}
                style={{ backgroundColor: venue.primaryColor }}
              >
                {u.name}
              </Link>
            ))}
            <Link
              to={backNav.to}
              className={`px-3.5 py-2 text-xs font-semibold border ${theme.borderClass} ${theme.buttonRadiusClass}`}
            >
              Về danh mục {backNav.label[locale]}
            </Link>
          </div>
        </div>
      );
    }

    // Multi-service hub overview (only when venue has 2+ active units and none is selected)
    if (!activeUnit) {
      return (
        <div className="space-y-12">
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <h2 className={`text-2xl font-bold ${theme.fontHeadingClass}`}>
                  Các dịch vụ đang hoạt động tại {venue.name}
                </h2>
                <p className={`text-xs mt-1 ${theme.mutedClass}`}>
                  Mỗi bộ phận có menu, bảng giá và luồng đặt chỗ chuyên biệt riêng.
                </p>
              </div>
              <span className={`text-xs tabular-nums ${theme.mutedClass}`}>
                {venueUnits.length} bộ phận
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {venueUnits.map((u) => {
                const prods = v13.products.filter((p) => p.serviceUnitId === u.id && p.active);
                const minPrice = prods.length > 0 ? Math.min(...prods.map((p) => p.retailPriceVnd)) : undefined;
                return (
                  <Link
                    key={u.id}
                    to={resolveServiceUnitRoute(locale, venue.slug, u.slug)}
                    className={`group overflow-hidden border transition-all hover:shadow-md flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}
                  >
                    <div className={`relative ${theme.photoRatioClass} overflow-hidden bg-slate-100`}>
                      <SafeImage
                        src={u.imageUrl || venue.coverImage}
                        alt={u.name}
                        category={mapUnitTypeToMediaCategory(u.unitType)}
                        seedKey={u.id}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-1.5">
                      <div className={`flex items-center justify-between text-[11px] font-mono ${theme.mutedClass}`}>
                        <span>{u.unitType}</span>
                        <span>{u.operatingSchedule.openTime}–{u.operatingSchedule.closeTime}</span>
                      </div>
                      <h3 className={`font-bold text-base ${theme.fontHeadingClass}`}>{u.name}</h3>
                      <p className={`text-xs line-clamp-2 ${theme.mutedClass}`}>{u.description}</p>
                      <div className={`mt-auto pt-3 flex items-center justify-between border-t ${theme.borderClass}`}>
                        <span className="text-xs font-semibold tabular-nums">
                          {minPrice ? `Từ ${formatCurrency(minPrice, currency)}` : `${prods.length} mục`}
                        </span>
                        <span className="text-xs font-bold" style={{ color: venue.primaryColor }}>
                          Mở đặt chỗ →
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {unitProducts.length > 0 && (
            <section>
              <div className="flex items-end justify-between mb-4">
                <h2 className={`text-xl font-bold ${theme.fontHeadingClass}`}>Sản phẩm & Dịch vụ tiêu biểu</h2>
                <span className={`text-xs tabular-nums ${theme.mutedClass}`}>{Math.min(8, unitProducts.length)}/{unitProducts.length} mục</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {unitProducts.slice(0, 8).map((prod) => {
                  const parentUnit = venueUnits.find((u) => u.id === prod.serviceUnitId) ?? venueUnits[0];
                  if (!parentUnit) return null;
                  const detailHref = resolveProductRoute({
                    locale,
                    venueSlug: venue.slug,
                    serviceUnitSlug: parentUnit.slug,
                    product: prod,
                  });
                  return (
                    <Link
                      key={prod.id}
                      to={detailHref}
                      className={`overflow-hidden border flex flex-col hover:shadow-sm transition-shadow ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                        <SafeImage
                          src={prod.imageUrl}
                          alt={prod.name}
                          category={mapProductTypeToMediaCategory(prod.productType)}
                          seedKey={prod.id}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col">
                        <div className={`text-[11px] ${theme.mutedClass}`}>{parentUnit.name}</div>
                        <div className="font-semibold text-sm mt-0.5 line-clamp-1">
                          {prod.localizedName[locale] ?? prod.name}
                        </div>
                        <div className="mt-auto pt-2 font-bold text-sm tabular-nums" style={{ color: venue.primaryColor }}>
                          {formatCurrency(prod.retailPriceVnd, currency)}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      );
    }

    // Specialized Industry Templates
    if (activeUnit.unitType === 'COFFEE') {
      const isBakery =
        venue.industryGroupId === 'IG04_BAKERY' ||
        activeUnit.name.toLowerCase().includes('bakery') ||
        activeUnit.name.toLowerCase().includes('bánh');
      if (isBakery) {
        return (
          <BakeryStorefront
            venue={venue}
            unit={activeUnit}
            products={unitProducts}
            optionGroups={v13.optionGroups}
            theme={theme}
          />
        );
      }
      return (
        <CoffeeStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          optionGroups={v13.optionGroups}
          theme={theme}
          tableId={tableFromQr}
        />
      );
    }

    if (activeUnit.unitType === 'RESTAURANT') {
      return (
        <RestaurantStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          tables={venueTables}
          optionGroups={v13.optionGroups}
          theme={theme}
          tableFromQr={tableFromQr}
        />
      );
    }

    if (activeUnit.unitType === 'SPA') {
      return (
        <SpaStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          resources={v13.sharedResources}
          allocations={v13.resourceAllocations}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'YOGA') {
      return (
        <FitnessStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'WORKSHOP') {
      return (
        <WorkshopStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          sessions={venueWorkshops}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'SPORTS') {
      return (
        <SportsStorefront
          venue={venue}
          unit={activeUnit}
          courts={venueCourts}
          allocations={v13.resourceAllocations}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'SALON') {
      const isNail =
        activeUnit.name.toLowerCase().includes('nail') ||
        venue.name.toLowerCase().includes('nail') ||
        (venue.subtypeCode ?? '').includes('NAIL');
      if (isNail) {
        return (
          <NailStorefront
            venue={venue}
            unit={activeUnit}
            products={unitProducts}
            resources={v13.sharedResources}
            allocations={v13.resourceAllocations}
            theme={theme}
          />
        );
      }
      return (
        <HairSalonStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          resources={v13.sharedResources}
          allocations={v13.resourceAllocations}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'ENTERTAINMENT') {
      const hasKaraokeRooms = v13.sharedResources.some((r) => r.venueId === venue.id && r.type === 'ROOM');
      const isKaraoke =
        hasKaraokeRooms ||
        activeUnit.name.toLowerCase().includes('karaoke') ||
        venue.name.toLowerCase().includes('karaoke') ||
        (venue.subtypeCode ?? '').includes('KARAOKE');
      if (isKaraoke) {
        return (
          <KaraokeStorefront
            venue={venue}
            unit={activeUnit}
            products={unitProducts}
            resources={v13.sharedResources}
            allocations={v13.resourceAllocations}
            theme={theme}
          />
        );
      }
      return (
        <EntertainmentStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'FARM' || activeUnit.unitType === 'CAMPING') {
      return (
        <FarmStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'RETAIL') {
      return (
        <RetailStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          optionGroups={v13.optionGroups}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'PHOTOGRAPHY') {
      return (
        <PhotographyStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          theme={theme}
        />
      );
    }

    if (activeUnit.unitType === 'EVENT_SPACE') {
      return (
        <EventSpaceStorefront
          venue={venue}
          unit={activeUnit}
          products={unitProducts}
          theme={theme}
        />
      );
    }

    // Clean Fallback Storefront for Salon, Nail, Karaoke, Entertainment, Farm, Camping, Retail, Stay
    return (
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className={`text-2xl font-bold ${theme.fontHeadingClass}`}>
              Danh mục dịch vụ — {activeUnit.name}
            </h2>
            <p className={`text-xs mt-1 ${theme.mutedClass}`}>
              Chọn mục để xem chi tiết, tùy chỉnh hoặc thêm vào giỏ hàng đặt trực tiếp.
            </p>
          </div>
          <span className={`text-xs tabular-nums ${theme.mutedClass}`}>{unitProducts.length} mục</span>
        </div>

        {unitProducts.length === 0 ? (
          <div className={`p-8 border text-center text-sm ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass} ${theme.mutedClass}`}>
            Bộ phận này đang cập nhật bảng giá và lịch phục vụ mới.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {unitProducts.map((prod) => {
              const detailHref = resolveProductRoute({
                locale,
                venueSlug: venue.slug,
                serviceUnitSlug: activeUnit.slug,
                product: prod,
              });
              return (
                <div
                  key={prod.id}
                  className={`overflow-hidden border flex flex-col ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}
                >
                  <Link to={detailHref} className={`relative ${theme.photoRatioClass} overflow-hidden bg-slate-100 block`}>
                    <SafeImage
                      src={prod.imageUrl}
                      alt={prod.name}
                      category={mapProductTypeToMediaCategory(prod.productType)}
                      seedKey={prod.id}
                      className="w-full h-full object-cover"
                    />
                    {prod.soldOut && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider">
                        Tạm hết
                      </div>
                    )}
                  </Link>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className={`text-[11px] ${theme.mutedClass}`}>{prod.menuSection}</div>
                    <Link to={detailHref} className="font-semibold text-sm mt-0.5 hover:underline line-clamp-2">
                      {prod.localizedName[locale] ?? prod.name}
                    </Link>
                    {prod.trackInventory && typeof prod.stockQty === 'number' && (
                      <div className={`text-[11px] mt-1 tabular-nums ${theme.mutedClass}`}>
                        Còn {prod.stockQty} {prod.unit}
                      </div>
                    )}
                    <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-base tabular-nums">
                          {formatCurrency(prod.retailPriceVnd, currency)}
                        </span>
                        {prod.originalPriceVnd && prod.originalPriceVnd > prod.retailPriceVnd && (
                          <div className={`text-[11px] line-through tabular-nums ${theme.mutedClass}`}>
                            {formatCurrency(prod.originalPriceVnd, currency)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={prod.soldOut}
                        onClick={() => setCustomizingProduct(prod)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                        style={{ backgroundColor: venue.primaryColor }}
                      >
                        <Plus className="w-3.5 h-3.5" /> Chọn
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className={`min-h-screen pb-24 ${theme.bgClass} ${theme.textClass}`}>
      {/* Sticky Brand Header */}
      <header className={`sticky top-0 z-40 h-16 backdrop-blur border-b ${theme.headerClass} ${theme.borderClass}`}>
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={backNav.to}
              className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 px-2.5 py-1.5 border ${theme.borderClass} ${theme.buttonRadiusClass} hover:opacity-80`}
              title={`Quay lại ${backNav.label[locale]}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{backNav.label[locale]}</span>
            </Link>
            <Link
              to={`/${locale}/p/${venue.slug}`}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0"
              style={{ backgroundColor: venue.primaryColor }}
            >
              {venue.name.slice(0, 1)}
            </Link>
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{venue.name}</div>
              <div className={`text-[11px] truncate ${theme.mutedClass}`}>
                {venue.city} · {subtype ? subtype.name[locale] : theme.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {tableFromQr && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <QrCode className="w-3.5 h-3.5" /> Bàn {tableFromQr}
              </span>
            )}
            <Link
              to={`/${locale}/showcase`}
              className={`hidden md:inline-block px-2.5 py-1.5 text-xs font-medium hover:opacity-80 ${theme.mutedClass}`}
            >
              Showcase
            </Link>
            <Link
              to={`/${locale}/cart`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-white text-xs font-semibold ${theme.buttonRadiusClass}`}
              style={{ backgroundColor: venue.primaryColor }}
            >
              <ShoppingBag className="w-4 h-4" /> Giỏ ({cartCount})
            </Link>
          </div>
        </div>
      </header>

      {/* Theme-Aware Hero */}
      {theme.heroLayout === 'SPLIT_EDITORIAL' ? (
        <section className={`border-b ${theme.borderClass}`}>
          <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <div className={`inline-flex items-center gap-2 text-xs font-semibold ${theme.mutedClass}`}>
                <Sparkles className="w-3.5 h-3.5" style={{ color: venue.accentColor }} />
                <span>{industryGroup ? industryGroup.name[locale] : theme.name}</span>
                {venue.priceRangeLabel && <span>· {venue.priceRangeLabel}</span>}
              </div>
              <h1 className={`text-3xl sm:text-5xl font-bold leading-tight ${theme.fontHeadingClass}`}>
                {activeTitle}
              </h1>
              <p className={`text-sm sm:text-base max-w-xl ${theme.mutedClass}`}>{activeDescription}</p>
              <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-2 ${theme.mutedClass}`}>
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {venue.address}</span>
                <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {venue.operatingSchedule.openTime}–{venue.operatingSchedule.closeTime}</span>
                <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {venue.phone}</span>
              </div>
            </div>
            <div className={`lg:col-span-6 overflow-hidden ${theme.cardRadiusClass} border ${theme.borderClass} aspect-[16/10] bg-slate-100`}>
              <SafeImage
                src={heroImage}
                alt={activeTitle}
                category={heroMediaCategory}
                seedKey={activeUnit?.id ?? venue.id}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      ) : (
        <section className={`relative ${theme.heroLayout === 'COMPACT_BANNER' ? 'h-[210px] sm:h-[250px]' : 'h-[280px] sm:h-[360px]'} flex items-end overflow-hidden bg-slate-900`}>
          <SafeImage
            src={heroImage}
            alt={activeTitle}
            category={heroMediaCategory}
            seedKey={activeUnit?.id ?? venue.id}
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
          <div className="relative max-w-7xl mx-auto w-full px-4 pb-7 text-white">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-200 mb-2">
              <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {venue.address}</span>
              <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {venue.operatingSchedule.openTime}–{venue.operatingSchedule.closeTime}</span>
              <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {venue.phone}</span>
            </div>
            <h1 className={`text-3xl sm:text-5xl font-bold tracking-tight ${theme.fontHeadingClass}`}>
              {activeTitle}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-200 max-w-2xl">{activeDescription}</p>
          </div>
        </section>
      )}

      {/* Multi-Service Unit Switcher (only shown when venue has 2+ active units) */}
      {venueUnits.length > 1 && (
        <div className={`border-b sticky top-16 z-30 ${theme.surfaceClass} ${theme.borderClass}`}>
          <div className="max-w-7xl mx-auto px-4 flex items-center gap-1.5 overflow-x-auto py-2.5">
            <Link
              to={`/${locale}/p/${venue.slug}`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.buttonRadiusClass} ${
                !activeUnit && !hasInvalidUnitSlug ? 'text-white' : `${theme.mutedClass} hover:opacity-80`
              }`}
              style={!activeUnit && !hasInvalidUnitSlug ? { backgroundColor: venue.primaryColor } : undefined}
            >
              <Store className="w-3.5 h-3.5" /> Tất cả dịch vụ ({venueUnits.length})
            </Link>
            {venueUnits.map((u) => {
              const selected = activeUnit?.id === u.id;
              return (
                <Link
                  key={u.id}
                  to={`${resolveServiceUnitRoute(locale, venue.slug, u.slug)}${tableFromQr ? `?table=${tableFromQr}` : ''}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.buttonRadiusClass} ${
                    selected ? 'text-white' : `${theme.mutedClass} hover:opacity-80`
                  }`}
                  style={selected ? { backgroundColor: venue.primaryColor } : undefined}
                >
                  {u.name}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Storefront Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {venue.amenities && venue.amenities.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6 text-[11px]">
            {venue.amenities.map((am) => (
              <span
                key={am}
                className={`px-2.5 py-1 border ${theme.surfaceClass} ${theme.borderClass} ${theme.buttonRadiusClass} ${theme.mutedClass}`}
              >
                {am}
              </span>
            ))}
          </div>
        )}
        {renderSpecializedBody()}
      </main>

      {/* Product Customizer Modal for Generic / Fallback Unit */}
      {customizingProduct && activeUnit && (
        <ProductCustomizerSheet
          venue={venue}
          unit={activeUnit}
          product={customizingProduct}
          optionGroups={v13.optionGroups}
          tableId={tableFromQr}
          onClose={() => setCustomizingProduct(null)}
        />
      )}

      {/* Sticky Mobile Cart Bar */}
      <div className={`fixed bottom-0 inset-x-0 z-30 border-t px-4 py-3 flex items-center justify-between gap-3 sm:hidden ${theme.surfaceClass} ${theme.borderClass}`}>
        <div className="text-xs min-w-0">
          <div className="font-bold truncate">{venue.name}</div>
          <div className={`tabular-nums ${theme.mutedClass}`}>{cartCount} mục trong giỏ</div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/${locale}/cart`)}
          className={`h-10 px-5 text-white text-xs font-semibold shrink-0 ${theme.buttonRadiusClass}`}
          style={{ backgroundColor: venue.primaryColor }}
        >
          Xem giỏ & Đặt
        </button>
      </div>
    </div>
  );
}
