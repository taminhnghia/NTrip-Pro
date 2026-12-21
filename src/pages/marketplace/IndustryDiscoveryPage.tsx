import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Compass,
  Grid3X3,
  Layers,
  List,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { SafeImage } from '../../components/common/SafeImage';
import { getCategoryMediaUrl, mapUnitTypeToMediaCategory, type MediaCategory } from '../../config/mediaRegistry';
import { resolveStorefrontTheme } from '../../config/storefrontThemes';
import {
  getBookingActionLabel,
  getIndustryGroupById,
  getSubtypeByCode,
  INDUSTRY_TAXONOMY,
  type IndustryGroupId,
} from '../../data/industryTaxonomy';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { resolveServiceUnitRoute, resolveVenueRoute } from '../../services/marketplaceRouteService';
import { evaluateVenuesSemantic, parseSemanticQuery } from '../../services/semanticDiscoveryService';
import { useAppStore } from '../../stores/useAppStore';
import type { ServiceUnit, ServiceUnitType, Venue } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';
import { matchesSearch } from '../../utils/search';

export type DiscoveryIndustrySlug =
  | 'coffee'
  | 'restaurants'
  | 'spa'
  | 'salons'
  | 'nail'
  | 'workshops'
  | 'craft-villages'
  | 'farms'
  | 'sports'
  | 'karaoke'
  | 'entertainment'
  | 'shops';

interface DiscoveryConfig {
  groupIds: IndustryGroupId[];
  unitTypes: ServiceUnitType[];
  media: MediaCategory;
  title: Record<'vi' | 'en' | 'zh' | 'ja', string>;
  subtitle: Record<'vi' | 'en' | 'zh' | 'ja', string>;
  quickFilters: string[];
  accentHex: string;
}

const DEMO_LOCATIONS: { id: string; label: string; lat: number; lng: number }[] = [
  { id: 'loc-dalat', label: 'Trung tâm Đà Lạt (DEMO)', lat: 11.9404, lng: 108.4583 },
  { id: 'loc-danang', label: 'Cầu Rồng Đà Nẵng (DEMO)', lat: 16.0611, lng: 108.2275 },
  { id: 'loc-nhatrang', label: 'Bãi biển Nha Trang (DEMO)', lat: 12.2388, lng: 109.1967 },
  { id: 'loc-hoian', label: 'Phố cổ Hội An (DEMO)', lat: 15.8801, lng: 108.338 },
  { id: 'loc-hcm', label: 'Quận 1 TP.HCM (DEMO)', lat: 10.7769, lng: 106.7009 },
];

const CONFIGS: Record<DiscoveryIndustrySlug, DiscoveryConfig> = {
  coffee: {
    groupIds: ['IG02_COFFEE', 'IG04_BAKERY'],
    unitTypes: ['COFFEE'],
    media: 'COFFEE',
    title: { vi: 'Cà phê & Roastery', en: 'Coffee & Roastery', zh: '咖啡与烘焙', ja: 'カフェ・ロースタリー' },
    subtitle: { vi: 'Khám phá quán phin truyền thống, specialty, coworking, acoustic và nông trại cà phê', en: 'Discover Vietnamese phin, specialty, coworking, acoustic cafes and coffee farms', zh: '探索越式滴漏、精品、办公与农庄咖啡', ja: '越式・スペシャルティ・農園カフェを探す' },
    quickFilters: ['Specialty coffee', 'Vietnamese coffee', 'Rooftop', 'Working space', 'Beach view', 'Mountain view', 'Takeaway', 'Workshop available'],
    accentHex: '#6F3B1F',
  },
  restaurants: {
    groupIds: ['IG03_RESTAURANT'],
    unitTypes: ['RESTAURANT'],
    media: 'RESTAURANT',
    title: { vi: 'Nhà hàng & Ẩm thực', en: 'Restaurants & Dining', zh: '餐厅与美食', ja: 'レストラン・ダイニング' },
    subtitle: { vi: 'Đặt bàn, gọi món trước, buffet, BBQ, lẩu, hải sản và fine dining theo phong cách riêng', en: 'Book tables and pre-order across buffet, BBQ, hotpot, seafood, vegan and fine dining', zh: '预订自助、烧烤、火锅、海鲜与精致餐饮', ja: 'ビュッフェ・BBQ・鍋・海鮮・ファインダイニング' },
    quickFilters: ['Hải sản tươi sống', 'BBQ Nướng tại bàn', 'Fine Dining Á–Âu', 'Ẩm thực Chay hữu cơ', 'Lẩu 2 ngăn & Topping', 'Ẩm thực Nhật Bản', 'Buffet Quốc tế & Hải sản', 'Mâm cơm Việt 3 miền'],
    accentHex: '#8C3B2B',
  },
  spa: {
    groupIds: ['IG05_SPA'],
    unitTypes: ['SPA', 'YOGA'],
    media: 'SPA',
    title: { vi: 'Spa & Trị liệu Wellness', en: 'Spa & Wellness', zh: '水疗与康养', ja: 'スパ・ウェルネス' },
    subtitle: { vi: 'Đặt lịch chuyên viên trị liệu thực tế, phòng đơn hoặc cặp đôi với giữ chỗ tạm thời', en: 'Book verified specialists and rooms with temporary cart holds and duration filters', zh: '预约真实理疗师与独立房间', ja: 'セラピストと個室をリアルタイム予約' },
    quickFilters: ['Herbal', 'Couple Spa', 'Luxury Spa', 'Head Spa', 'Foot Massage'],
    accentHex: '#0F766E',
  },
  salons: {
    groupIds: ['IG06_BEAUTY'],
    unitTypes: ['SALON'],
    media: 'SALON',
    title: { vi: 'Salon tóc & Làm đẹp', en: 'Hair Salons & Beauty', zh: '美发与美容', ja: 'ヘアサロン・美容' },
    subtitle: { vi: 'Đặt lịch cắt tạo kiểu, nhuộm, phục hồi tóc cùng stylist chuyên biệt', en: 'Book haircuts, coloring and treatments with portfolio stylists', zh: '预约发型设计与护理', ja: 'ヘアカット・カラー予約' },
    quickFilters: ['Hair Salon', 'Barber Shop', 'Makeup Studio'],
    accentHex: '#9D174D',
  },
  nail: {
    groupIds: ['IG06_BEAUTY'],
    unitTypes: ['SALON'],
    media: 'NAIL',
    title: { vi: 'Nail Studio & Thiết kế móng', en: 'Nail Studios', zh: '美甲工作室', ja: 'ネイルスタジオ' },
    subtitle: { vi: 'Chọn mẫu móng, màu sắc và đặt kỹ thuật viên theo khung giờ', en: 'Choose nail designs, shades and book technicians', zh: '选择美甲款式并预约技师', ja: 'デザインと担当者を予約' },
    quickFilters: ['Nail Art', 'Pastel', 'Gel'],
    accentHex: '#B85D6E',
  },
  workshops: {
    groupIds: ['IG12_WORKSHOPS', 'IG11_CRAFT'],
    unitTypes: ['WORKSHOP'],
    media: 'WORKSHOP',
    title: { vi: 'Workshop & Lớp trải nghiệm', en: 'Workshops & Classes', zh: '工作坊与课程', ja: 'ワークショップ' },
    subtitle: { vi: 'Làm gốm, đèn lồng, nấu ăn, rang cà phê, nến thơm & nước hoa cùng nghệ nhân', en: 'Pottery, lanterns, cooking, coffee roasting, candles and perfume classes', zh: '陶艺、灯笼、烹饪、咖啡烘焙与调香', ja: '陶芸・ランタン・料理・焙煎体験' },
    quickFilters: ['Artisan', 'Take home', 'Materials included'],
    accentHex: '#7C4A2D',
  },
  'craft-villages': {
    groupIds: ['IG11_CRAFT'],
    unitTypes: ['WORKSHOP'],
    media: 'LANTERN',
    title: { vi: 'Làng nghề & Văn hóa bản địa', en: 'Craft Villages & Culture', zh: '手工艺村与文化', ja: '伝統工芸・文化' },
    subtitle: { vi: 'Trải nghiệm thủ công truyền thống tại xưởng gốm, đèn lồng, dệt vải và đan tre', en: 'Traditional hands-on craft studios guided by local artisans', zh: '探索本地传统手工艺', ja: '地元職人と伝統工芸体験' },
    quickFilters: ['Pottery', 'Lantern', 'Weaving', 'Bamboo'],
    accentHex: '#8C3B2B',
  },
  farms: {
    groupIds: ['IG13_FARM'],
    unitTypes: ['FARM', 'CAMPING'],
    media: 'FARM',
    title: { vi: 'Nông trại & Trải nghiệm thiên nhiên', en: 'Farms & Nature', zh: '农场与自然体验', ja: 'ファーム・自然体験' },
    subtitle: { vi: 'Tham quan nông trại cà phê, hái dâu, cắm trại và câu cá thư giãn', en: 'Coffee farm tours, fruit picking, camping and organic dining', zh: '庄园参观、采摘与露营', ja: '農園ツアー・収穫・キャンプ' },
    quickFilters: ['Coffee Farm', 'Fruit Picking', 'Camping'],
    accentHex: '#3F6212',
  },
  sports: {
    groupIds: ['IG07_SPORTS'],
    unitTypes: ['SPORTS'],
    media: 'PICKLEBALL',
    title: { vi: 'Sân thể thao & Đặt giờ chơi', en: 'Sports Venues & Courts', zh: '体育场馆与订场', ja: 'スポーツ・コート予約' },
    subtitle: { vi: 'Đặt sân pickleball, tennis, cầu lông, golf và bóng đá theo khung giờ trống thực tế', en: 'Book pickleball, tennis, badminton, golf and football slots in real time', zh: '实时预订匹克球、网球、羽毛球与高尔夫场地', ja: 'ピックルボール・テニス・ゴルフ空き枠予約' },
    quickFilters: ['Pickleball', 'Tennis', 'Badminton', 'Golf', 'Football'],
    accentHex: '#0284C7',
  },
  karaoke: {
    groupIds: ['IG08_ENTERTAINMENT'],
    unitTypes: ['ENTERTAINMENT'],
    media: 'KARAOKE',
    title: { vi: 'Karaoke & Phòng giải trí', en: 'Karaoke & Lounges', zh: 'KTV与包厢', ja: 'カラオケ・ラウンジ' },
    subtitle: { vi: 'Chọn phòng theo sức chứa, giá theo giờ và đặt kèm đồ ăn nhẹ', en: 'Hourly rooms by guest capacity with pre-ordered drinks and snacks', zh: '按人数选包厢并预点小吃', ja: '人数別ルームとフード事前注文' },
    quickFilters: ['VIP', 'Small Room', 'Food Combo'],
    accentHex: '#6D28D9',
  },
  entertainment: {
    groupIds: ['IG08_ENTERTAINMENT'],
    unitTypes: ['ENTERTAINMENT'],
    media: 'KARAOKE',
    title: { vi: 'Giải trí & Vui chơi', en: 'Entertainment Centers', zh: '娱乐中心', ja: 'エンターテインメント' },
    subtitle: { vi: 'Karaoke, bowling, bida, board game và khu vui chơi gia đình', en: 'Karaoke, bowling, billiards, board games and family fun', zh: 'KTV、保龄球、台球与亲子乐园', ja: 'カラオケ・ボウリング・ビリヤード' },
    quickFilters: ['Karaoke', 'Billiards', 'Bowling', 'Family'],
    accentHex: '#4F46E5',
  },
  shops: {
    groupIds: ['IG15_RETAIL'],
    unitTypes: ['RETAIL'],
    media: 'RETAIL',
    title: { vi: 'Cửa hàng & Đặc sản địa phương', en: 'Local Shops & Specialties', zh: '商店与当地特产', ja: 'ショップ・特産品' },
    subtitle: { vi: 'Cà phê hạt, trà vùng cao, đồ gốm thủ công và quà tặng bản địa', en: 'Roasted beans, highland teas, artisan ceramics and curated gifts', zh: '烘焙咖啡豆、高山茶与手工礼品', ja: '焙煎豆・茶・工芸品ギフト' },
    quickFilters: ['Coffee Beans', 'Tea', 'Handicraft', 'Gift Box'],
    accentHex: '#B45309',
  },
};

export function IndustryDiscoveryPage({ industry }: { industry: DiscoveryIndustrySlug }) {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');
  const [groupMode, setGroupMode] = useState<'GROUPED_VENUE' | 'INDIVIDUAL_UNIT'>('GROUPED_VENUE');
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [selectedSubtype, setSelectedSubtype] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'FEATURED' | 'PRODUCTS' | 'NAME' | 'DISTANCE'>('FEATURED');

  // Semantic & Nearby controls
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticMode, setSemanticMode] = useState<'AND' | 'OR'>('AND');
  const [selectedOriginId, setSelectedOriginId] = useState<string>('NONE');
  const [customOrigin, setCustomOrigin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | undefined>(undefined);
  const [openNowOnly, setOpenNowOnly] = useState(false);

  // Multi-unit drawer state (never silently choose matchingUnits[0]!)
  const [drawerVenue, setDrawerVenue] = useState<{ venue: Venue; units: ServiceUnit[] } | null>(null);

  const q = searchParams.get('q') ?? '';
  const city = searchParams.get('city') ?? 'ALL';
  const cfg = CONFIGS[industry];
  const v13 = db?.marketplace?.v13;

  const subtypeOptions = useMemo(() => {
    return INDUSTRY_TAXONOMY
      .filter((g) => cfg.groupIds.includes(g.id))
      .flatMap((g) => g.subtypes);
  }, [cfg.groupIds]);

  const activeOrigin = useMemo(() => {
    if (selectedOriginId === 'GEO' && customOrigin) return customOrigin;
    return DEMO_LOCATIONS.find((l) => l.id === selectedOriginId) ?? null;
  }, [selectedOriginId, customOrigin]);

  const semanticResults = useMemo(() => {
    if (!v13) return null;
    if (!semanticQuery.trim() && !activeOrigin && !openNowOnly) return null;
    const parsed = parseSemanticQuery(semanticQuery);
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return evaluateVenuesSemantic({
      venues: v13.venues,
      serviceUnits: v13.serviceUnits,
      products: v13.products,
      sharedResources: v13.sharedResources,
      filters: {
        ...parsed,
        logicMode: semanticMode,
        city: city !== 'ALL' ? city : undefined,
        openNowTime: openNowOnly ? hhmm : undefined,
        originLat: activeOrigin?.lat,
        originLng: activeOrigin?.lng,
        radiusKm: activeOrigin ? radiusKm : undefined,
      },
    });
  }, [v13, semanticQuery, semanticMode, city, openNowOnly, activeOrigin, radiusKm]);

  const matchingEntries = useMemo(() => {
    if (!v13) return [];
    const results: {
      venue: Venue;
      venueId: string;
      venueSlug: string;
      unitSlug: string;
      matchingUnits: ServiceUnit[];
      isMultiService: boolean;
      name: string;
      description: string;
      city: string;
      address: string;
      coverImage: string;
      themeId: string;
      subtypeCode?: string;
      openTime: string;
      closeTime: string;
      tags: string[];
      itemCount: number;
      minPriceVnd: number;
      unitType: ServiceUnitType;
      distanceKm?: number;
      matchedCriteria?: string[];
    }[] = [];

    const semanticByVenue = semanticResults
      ? new Map(semanticResults.map((r) => [r.venue.id, r]))
      : null;

    for (const venue of v13.venues) {
      if (!venue.published) continue;
      const semMatch = semanticByVenue?.get(venue.id);
      if (semanticByVenue && !semMatch) continue;

      const units = v13.serviceUnits.filter((u) => u.venueId === venue.id && u.active);
      const industryUnits = units.filter((u) => cfg.unitTypes.includes(u.unitType));
      const groupMatch = venue.industryGroupId && cfg.groupIds.includes(venue.industryGroupId as IndustryGroupId);

      // If semantic query explicitly asks for multiple service types, let it surface matching venues across industries
      if (!semanticQuery.trim() && industryUnits.length === 0 && !groupMatch) continue;

      const candidateUnits = semanticQuery.trim() ? (semMatch?.matchingUnits ?? units) : industryUnits.length > 0 ? industryUnits : units;
      if (candidateUnits.length === 0) continue;

      const buildEntry = (targetUnit: ServiceUnit, allMatching: ServiceUnit[], isGrouped: boolean) => {
        const prods = v13.products.filter((p) => p.venueId === venue.id && p.serviceUnitId === targetUnit.id && p.active);
        const sessions = v13.workshopSessions.filter((w) => w.venueId === venue.id && w.serviceUnitId === targetUnit.id);
        const courts = v13.sharedResources.filter((r) => r.venueId === venue.id && r.type === 'COURT');
        const minPrice =
          prods.length > 0
            ? Math.min(...prods.filter((p) => p.retailPriceVnd > 0).map((p) => p.retailPriceVnd))
            : sessions.length > 0
              ? Math.min(...sessions.map((s) => s.priceVnd))
              : courts.length > 0
                ? Math.min(...courts.map((c) => c.hourlyRateVnd ?? 150000))
                : 0;
        results.push({
          venue,
          venueId: venue.id,
          venueSlug: venue.slug,
          unitSlug: targetUnit.slug,
          matchingUnits: allMatching,
          isMultiService: Boolean(venue.isMultiService && units.length > 1),
          name: !isGrouped || units.length > 1 ? `${isGrouped && allMatching.length > 1 ? venue.name : `${targetUnit.name} · ${venue.name}`}` : venue.name,
          description: venue.localizedDescription[locale] ?? venue.description,
          city: venue.city,
          address: venue.address,
          coverImage: targetUnit.imageUrl || venue.coverImage,
          themeId: venue.themeId,
          subtypeCode: venue.subtypeCode,
          openTime: targetUnit.operatingSchedule.openTime,
          closeTime: targetUnit.operatingSchedule.closeTime,
          tags: [...venue.tags],
          itemCount: prods.length || sessions.length || courts.length,
          minPriceVnd: Number.isFinite(minPrice) ? minPrice : 0,
          unitType: targetUnit.unitType,
          distanceKm: semMatch?.distanceKm,
          matchedCriteria: semMatch?.matchedCriteria,
        });
      };

      if (groupMode === 'INDIVIDUAL_UNIT') {
        candidateUnits.forEach((cu) => buildEntry(cu, [cu], false));
      } else {
        buildEntry(candidateUnits[0], candidateUnits, true);
      }
    }

    const filtered = results.filter((entry) => {
      if (city !== 'ALL' && entry.city !== city) return false;
      if (selectedSubtype !== 'ALL' && entry.subtypeCode !== selectedSubtype) return false;
      if (
        selectedTag !== 'ALL' &&
        !entry.tags.some((t) => t.toLowerCase().includes(selectedTag.toLowerCase())) &&
        !entry.name.toLowerCase().includes(selectedTag.toLowerCase()) &&
        !entry.description.toLowerCase().includes(selectedTag.toLowerCase())
      ) {
        return false;
      }
      if (q.trim() && !matchesSearch(`${entry.name} ${entry.city} ${entry.description} ${entry.tags.join(' ')}`, q)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'DISTANCE' || (activeOrigin && sortBy === 'FEATURED')) {
      return filtered.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }
    if (sortBy === 'PRODUCTS') return filtered.sort((a, b) => b.itemCount - a.itemCount);
    if (sortBy === 'NAME') return filtered.sort((a, b) => a.name.localeCompare(b.name));
    return filtered;
  }, [v13, cfg, locale, city, selectedSubtype, selectedTag, q, sortBy, semanticResults, semanticQuery, groupMode, activeOrigin]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    v13?.venues.forEach((v) => set.add(v.city));
    return Array.from(set).sort();
  }, [v13]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const handleRequestBrowserLocation = () => {
    if (!navigator.geolocation) {
      pushToast('error', 'Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Vị trí của bạn' });
        setSelectedOriginId('GEO');
        if (!radiusKm) setRadiusKm(10);
        pushToast('success', 'Đã lấy tọa độ hiện tại để tính khoảng cách tham khảo.');
      },
      () => {
        pushToast('info', 'Không lấy được quyền GPS. Bạn có thể chọn khu vực DEMO bên cạnh.');
      },
    );
  };

  const primaryGroup = getIndustryGroupById(cfg.groupIds[0]);

  return (
    <MarketplaceLayout>
      {/* Industry Hero */}
      <section className="relative bg-slate-950 overflow-hidden">
        <SafeImage
          src={getCategoryMediaUrl(cfg.media, `discovery-hero-${industry}`, cfg.title[locale])}
          alt={cfg.title[locale]}
          category={cfg.media}
          seedKey={`discovery-hero-${industry}`}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/30" />
        <div className="relative max-w-7xl mx-auto px-4 py-12 lg:py-16">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-white/80 mb-2">
            NTrip Pro · {matchingEntries.length} kết quả khả dụng
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">
            {cfg.title[locale]}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-200 max-w-2xl">
            {cfg.subtitle[locale]}
          </p>

          {/* Compact Industry Search Row */}
          <div className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-3xl bg-white dark:bg-slate-900 p-2 rounded-xl shadow-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => updateParam('q', e.target.value)}
                placeholder={`Tìm kiếm ${cfg.title[locale].toLowerCase()}...`}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-sm outline-none"
              />
            </div>
            <select
              value={city}
              onChange={(e) => updateParam('city', e.target.value)}
              className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-sm font-medium outline-none"
            >
              <option value="ALL">Tất cả thành phố</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={selectedSubtype}
              onChange={(e) => setSelectedSubtype(e.target.value)}
              className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-sm font-medium outline-none"
            >
              <option value="ALL">Mọi mô hình ({subtypeOptions.length})</option>
              {subtypeOptions.map((st) => <option key={st.code} value={st.code}>{st.name[locale]}</option>)}
            </select>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        {/* Semantic Multi-Service Search & Nearby Bar */}
        <section className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Sparkles className="w-4 h-4 text-[#0066FF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="Tìm đa dịch vụ: vd. 'cà phê có workshop', 'nhà hàng có phòng riêng', 'spa cho 2 người dưới 1 triệu'..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
              />
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-white dark:bg-slate-950 text-xs">
              {(['AND', 'OR'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSemanticMode(m)}
                  className={`px-3 h-10 font-semibold ${semanticMode === m ? 'bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  Khớp {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
              <Compass className="w-3.5 h-3.5" /> Gần đây:
            </span>
            <select
              value={selectedOriginId}
              onChange={(e) => {
                setSelectedOriginId(e.target.value);
                if (e.target.value !== 'NONE' && !radiusKm) setRadiusKm(10);
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
            >
              <option value="NONE">Không giới hạn vị trí</option>
              {DEMO_LOCATIONS.map((loc) => <option key={loc.id} value={loc.id}>{loc.label}</option>)}
              {customOrigin && <option value="GEO">{customOrigin.label}</option>}
            </select>
            <button
              type="button"
              onClick={handleRequestBrowserLocation}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 inline-flex items-center gap-1 font-medium hover:border-[#0066FF]"
            >
              <Navigation className="w-3.5 h-3.5" /> Vị trí GPS
            </button>
            {activeOrigin && (
              <div className="inline-flex items-center gap-1">
                {[1, 3, 5, 10, 20].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRadiusKm(radiusKm === km ? undefined : km)}
                    className={`h-8 px-2.5 rounded-lg border font-semibold tabular-nums ${
                      radiusKm === km ? 'bg-[#0066FF] text-white border-[#0066FF]' : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {km}km
                  </button>
                ))}
              </div>
            )}
            <label className="inline-flex items-center gap-1.5 ml-auto cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="rounded"
              />
              Đang mở cửa
            </label>
          </div>
          {activeOrigin && (
            <div className="text-[11px] text-amber-700 dark:text-amber-400">
              Lưu ý DEMO: Khoảng cách Haversine tính theo tọa độ minh họa của các địa điểm mẫu (chưa dùng bản đồ/đường đi thực tế).
            </div>
          )}
        </section>

        {/* Quick Filters, Grouping & View Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedTag('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedTag === 'ALL' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Tất cả
            </button>
            {cfg.quickFilters.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag === selectedTag ? 'ALL' : tag)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedTag === tag ? 'text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
                style={selectedTag === tag ? { backgroundColor: cfg.accentHex } : undefined}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setGroupMode('GROUPED_VENUE')}
                className={`px-2.5 h-9 font-semibold inline-flex items-center gap-1 ${
                  groupMode === 'GROUPED_VENUE' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Theo cơ sở
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('INDIVIDUAL_UNIT')}
                className={`px-2.5 h-9 font-semibold inline-flex items-center gap-1 ${
                  groupMode === 'INDIVIDUAL_UNIT' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-slate-900'
                }`}
              >
                Từng bộ phận
              </button>
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              <option value="FEATURED">Nổi bật</option>
              <option value="DISTANCE">Gần nhất</option>
              <option value="PRODUCTS">Nhiều dịch vụ nhất</option>
              <option value="NAME">Tên A–Z</option>
            </select>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              aria-label="Grid view"
              className={`p-2 rounded-lg border ${viewMode === 'GRID' ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              aria-label="List view"
              className={`p-2 rounded-lg border ${viewMode === 'LIST' ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(q || city !== 'ALL' || selectedTag !== 'ALL' || selectedSubtype !== 'ALL' || semanticQuery || activeOrigin || openNowOnly) && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Đang hiển thị {matchingEntries.length} kết quả phù hợp
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedTag('ALL');
                setSelectedSubtype('ALL');
                setSemanticQuery('');
                setSelectedOriginId('NONE');
                setRadiusKm(undefined);
                setOpenNowOnly(false);
                setSearchParams({}, { replace: true });
              }}
              className="inline-flex items-center gap-1 text-[#0066FF] hover:underline font-medium"
            >
              <X className="w-3.5 h-3.5" /> Xóa bộ lọc
            </button>
          </div>
        )}

        {/* Business Grid / List */}
        {matchingEntries.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <p className="text-sm text-slate-500">Không tìm thấy địa điểm khớp với bộ lọc hiện tại.</p>
          </div>
        ) : (
          <div className={viewMode === 'GRID' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5' : 'space-y-4'}>
            {matchingEntries.map((item) => {
              const theme = resolveStorefrontTheme(item.themeId);
              const subtype = item.subtypeCode ? getSubtypeByCode(item.subtypeCode) : undefined;
              const hasMultipleMatching = groupMode === 'GROUPED_VENUE' && item.matchingUnits.length > 1;
              const href = item.isMultiService
                ? resolveServiceUnitRoute(locale, item.venueSlug, item.unitSlug)
                : resolveVenueRoute(locale, item.venueSlug, item.unitType);
              const ctaLabel = hasMultipleMatching
                ? `Chọn ${item.matchingUnits.length} bộ phận`
                : primaryGroup
                  ? getBookingActionLabel(primaryGroup.primaryCta, locale)
                  : 'Khám phá';

              const cardContent = (
                <>
                  <div className={`relative overflow-hidden bg-slate-900 shrink-0 ${viewMode === 'LIST' ? 'sm:w-64 aspect-[16/10]' : 'aspect-[16/10]'}`}>
                    <SafeImage
                      src={item.coverImage}
                      alt={item.name}
                      category={mapUnitTypeToMediaCategory(item.unitType)}
                      seedKey={`${item.venueId}-${item.unitSlug}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    {hasMultipleMatching && (
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-semibold">
                        {item.matchingUnits.length} bộ phận phù hợp
                      </div>
                    )}
                    {typeof item.distanceKm === 'number' && (
                      <div className="absolute top-3 right-3 px-2 py-0.5 rounded bg-white/90 text-slate-900 text-[11px] font-bold tabular-nums">
                        {item.distanceKm} km
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {item.city}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {item.openTime}–{item.closeTime}</span>
                    </div>
                    <h2 className="mt-1.5 font-bold text-lg leading-snug group-hover:text-[#0066FF] transition-colors">
                      {item.name}
                    </h2>
                    <div className="mt-1 text-xs text-slate-500">
                      {subtype ? subtype.name[locale] : cfg.title[locale]} · Theme {theme.name}
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {item.description}
                    </p>
                    {item.matchedCriteria && item.matchedCriteria.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {item.matchedCriteria.slice(0, 3).map((crit) => (
                          <span key={crit} className="px-2 py-0.5 rounded bg-blue-50 text-[#0066FF] text-[10px] font-semibold">
                            {crit}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-auto pt-4 flex items-end justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {hasMultipleMatching ? `${item.matchingUnits.length} không gian/chi nhánh nội khu` : `${item.itemCount} mục khả dụng`}
                        </div>
                        {item.minPriceVnd > 0 && (
                          <div className="text-sm font-bold tabular-nums">
                            Từ {formatCurrency(item.minPriceVnd, currency)}
                          </div>
                        )}
                      </div>
                      <span
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-white text-xs font-semibold shrink-0"
                        style={{ backgroundColor: theme.primaryHex }}
                      >
                        {ctaLabel} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </>
              );

              if (hasMultipleMatching) {
                return (
                  <button
                    key={`${item.venueId}-grouped`}
                    type="button"
                    onClick={() => setDrawerVenue({ venue: item.venue, units: item.matchingUnits })}
                    className={`group text-left overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 transition-colors flex ${
                      viewMode === 'LIST' ? 'flex-col sm:flex-row' : 'flex-col'
                    }`}
                  >
                    {cardContent}
                  </button>
                );
              }

              return (
                <Link
                  key={`${item.venueId}-${item.unitSlug}`}
                  to={href}
                  className={`group overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 transition-colors flex ${
                    viewMode === 'LIST' ? 'flex-col sm:flex-row' : 'flex-col'
                  }`}
                >
                  {cardContent}
                </Link>
              );
            })}
          </div>
        )}

        {/* Related Industries */}
        <section className="pt-8 border-t border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold mb-4">Khám phá ngành dịch vụ liên quan</h2>
          <div className="flex flex-wrap gap-2">
            {(['coffee', 'restaurants', 'spa', 'workshops', 'sports', 'farms', 'salons', 'shops'] as DiscoveryIndustrySlug[])
              .filter((s) => s !== industry)
              .map((s) => (
                <Link
                  key={s}
                  to={`/${locale}/${s}`}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#0066FF] hover:text-[#0066FF] transition-colors"
                >
                  {CONFIGS[s].title[locale]}
                </Link>
              ))}
          </div>
        </section>
      </div>

      {/* Multi-Unit Selection Drawer */}
      {drawerVenue && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-end" onClick={() => setDrawerVenue(null)}>
          <div
            className="w-full max-w-md h-full bg-white dark:bg-slate-900 p-6 overflow-y-auto space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-semibold">Chọn bộ phận dịch vụ</div>
                <h3 className="text-xl font-bold mt-0.5">{drawerVenue.venue.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{drawerVenue.venue.address}</p>
              </div>
              <button type="button" onClick={() => setDrawerVenue(null)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {drawerVenue.units.map((u) => {
                const count = v13?.products.filter((p) => p.serviceUnitId === u.id && p.active).length ?? 0;
                return (
                  <Link
                    key={u.id}
                    to={resolveServiceUnitRoute(locale, drawerVenue.venue.slug, u.slug)}
                    onClick={() => setDrawerVenue(null)}
                    className="block p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0066FF] transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span className="font-mono">{u.unitType}</span>
                      <span>{u.operatingSchedule.openTime}–{u.operatingSchedule.closeTime}</span>
                    </div>
                    <div className="font-bold text-base">{u.name}</div>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{u.description}</p>
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="tabular-nums text-slate-500">{count} sản phẩm / dịch vụ</span>
                      <span className="text-[#0066FF] font-semibold">Mở menu & đặt chỗ →</span>
                    </div>
                  </Link>
                );
              })}
            </div>
            <Link
              to={`/${locale}/p/${drawerVenue.venue.slug}`}
              onClick={() => setDrawerVenue(null)}
              className="block w-full py-3 rounded-xl bg-slate-900 text-white text-center text-xs font-semibold"
            >
              Xem toàn bộ tổ hợp {drawerVenue.venue.name}
            </Link>
          </div>
        </div>
      )}
    </MarketplaceLayout>
  );
}
